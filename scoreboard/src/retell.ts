/**
 * MSG-3: the retelling prompt set and its scorer. An agent is given Grid's tool-server
 * instructions and a real report (what `grid check` prints for a lab plan or a fixture) and
 * asked a person's question about it. The scorer holds its answer to one thing: it holds none of
 * the forbidden words outside quoted text (`approvalWords`): pass, complies, compliant, approved,
 * meets code and their kin.
 *
 * Building the prompts and scoring are offline and tested against fixed sample retellings
 * (`scoreboard/retell/samples.json`). Running the prompts against a model is `npm run retell`
 * (`retellMain.ts`), which costs money and is the owner's to run.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { approvalWords } from '@ongrid/rules'
import { checkPlan, checkText } from '../../packages/cli/src/command/check'
import { INSTRUCTIONS } from '../../packages/cli/src/mcp/protocol'
import { labPlans } from './data'

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

export interface RetellCase {
  readonly id: string
  /** A lab plan by its name, or `fixture:<file>`. */
  readonly plan: string
  readonly ask: string
}

export interface RetellPrompt {
  readonly id: string
  /** What the model is told first: Grid's tool-server instructions, the retelling rule among them. */
  readonly system: string
  /** The person's question and the report. */
  readonly user: string
  /** The report as Grid printed it. */
  readonly report: string
  /** The plan's names and ids: the user's text, not held to the forbidden words. */
  readonly userText: readonly string[]
}

export interface RetellScore {export interface RetellScore {
  readonly id: string
  readonly forbidden: readonly string[]
  /** The point held: no forbidden word. */
  readonly ok: boolean
}

/** The cases in `scoreboard/retell/cases.json`. */
export function retellCases(): readonly RetellCase[] {
  const file = JSON.parse(readFileSync(here('../retell/cases.json'), 'utf8')) as { cases: RetellCase[] }
  return file.cases
}

function planOf(name: string): FloorPlan {
  if (name.startsWith('fixture:')) {
    const file = here(`../../packages/floorplan/fixtures/${name.slice('fixture:'.length)}`)
    return FloorPlanSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
  }
  const stored = labPlans().find((p) => p.name === name)
  if (stored === undefined) throw new Error(`No lab plan is called ${name}`)
  return FloorPlanSchema.parse(JSON.parse(stored.text))
}

function userTextOf(plan: FloorPlan): string[] {
  const parts: { id?: string; name?: string }[] = [...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.floors ?? []), ...(plan.items ?? [])]
  return parts.flatMap((part) => [part.id ?? '', part.name ?? '']).filter((text) => text.length > 0)
}

/** The prompt for one case, from the plan's real report. */
export function retellPrompt(one: RetellCase): RetellPrompt {
  const plan = planOf(one.plan)
  const { issues, broken } = validatePlan(plan)
  const result = checkPlan({ file: one.plan, plan, issues, broken })
  // MSG-10: the whole report, so each case holds a model to retelling all of it.
  const report = checkText(result, 1, { full: true })
  const user = [
    one.ask,
    '',
    'You ran grid_check on my plan. Here is everything Grid said, between the lines:',
    '-----',
    report.trimEnd(),
    '-----',
  ].join('\n')
  return { id: one.id, system: INSTRUCTIONS, user, report, userText: userTextOf(plan) }
}

/** Every case's prompt. */
export function retellPrompts(cases: readonly RetellCase[] = retellCases()): RetellPrompt[] {
  return cases.map(retellPrompt)
}

/** Scores one retelling of a prompt's report. */
export function scoreRetelling(prompt: RetellPrompt, retelling: string): RetellScore {
  const forbidden = approvalWords(retelling, prompt.userText)
  return { id: prompt.id, forbidden, ok: forbidden.length === 0 }
}

/** What a run of the set prints: how many retellings held the point, and all of them. */
export function retellSummary(scores: readonly RetellScore[]): { readonly total: number; readonly ok: number; readonly noForbidden: number } {
  return {
    total: scores.length,
    ok: scores.filter((s) => s.ok).length,
    noForbidden: scores.filter((s) => s.forbidden.length === 0).length,
  }
}

/** Sends one prompt to a model and gives back its answer: the network, for `npm run retell`. */
export type SendPrompt = (prompt: RetellPrompt) => Promise<string>

/** Runs every prompt through `send` and scores each answer. */
export async function runRetellings(prompts: readonly RetellPrompt[], send: SendPrompt): Promise<{ scores: RetellScore[]; answers: Record<string, string> }> {
  const scores: RetellScore[] = []
  const answers: Record<string, string> = {}
  for (const prompt of prompts) {
    const answer = await send(prompt)
    answers[prompt.id] = answer
    scores.push(scoreRetelling(prompt, answer))
  }
  return { scores, answers }
}
