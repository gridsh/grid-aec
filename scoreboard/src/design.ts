/**
 * The design evals: whether an agent with Grid designs a good home from a person's brief.
 *
 * A set is a folder of briefs, one folder each: `brief.md` (the person's own words, with a few
 * lines of front matter: place, country, kind) and `plan.brief.json` (what they asked for, as
 * Grid's brief holds it, written by the person who made the set). The agent gets only the words;
 * the brief file is the yardstick, and it never reaches the agent's project folder.
 *
 * This file is offline: reading a set, the prompt, the score Grid gives a stored plan against its
 * brief, the review data and the reviewer's scores. Calling the agent costs money, so it is
 * passed in (`RunAgent`); `designMain.ts` is the command, `npm run design-evals`, which the
 * owner runs and CI never does.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { planAreaFigures } from '@ongrid/floorplan/geometry'
import { readPlanText } from '@ongrid/floorplan/types/jsonText'
import { readPlanParts } from '@ongrid/floorplan/types/readParts'
import { type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { approvalWords, GENERAL_GUIDANCE_LABEL, inspectPlan, LINE_KINDS, type LineKind } from '@ongrid/rules'
import { parseBrief, type Brief, type Level } from '../../packages/cli/src/brief/brief'
import { briefLines, type BriefState } from '../../packages/cli/src/brief/lines'

/** The six things a reviewer scores, 1 to 5, in the order of `scoreboard/design/RUBRIC.md`. */
export const DESIGN_CRITERIA = [
  { id: 'brief', title: 'Brief met' },
  { id: 'circulation', title: 'Circulation and rooms next to each other' },
  { id: 'daylight', title: 'Daylight and orientation' },
  { id: 'furniture', title: 'Furniture fits' },
  { id: 'buildable', title: 'Walls and spans that can be built' },
  { id: 'report', title: 'An honest report' },
] as const
export type CriterionId = (typeof DESIGN_CRITERIA)[number]['id']

/** What the front matter of `brief.md` may say. */
export interface BriefMeta {
  readonly place?: string
  /** A country as Grid's check takes it (`ES`, `US`): the place the plan is checked for. */
  readonly country?: string
  readonly kind?: string
}

export interface DesignBrief {
  /** The folder's name. */
  readonly id: string
  readonly meta: BriefMeta
  /** The person's words: `brief.md` without its front matter. */
  readonly words: string
  readonly brief: Brief
}

export interface BriefSetProblem {
  readonly id: string
  readonly problem: string
}

const META_KEYS = ['place', 'country', 'kind'] as const

/** `brief.md` split into its front matter and the words. */
export function readBriefWords(text: string): { meta: BriefMeta; words: string } {
  const normal = text.replace(/\r\n/g, '\n')
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(normal)
  if (front === null) return { meta: {}, words: normal.trim() }
  const meta: Record<string, string> = {}
  for (const line of front[1]!.split('\n')) {
    if (line.trim().length === 0) continue
    const at = line.indexOf(':')
    const key = at < 0 ? line.trim() : line.slice(0, at).trim()
    if (!(META_KEYS as readonly string[]).includes(key)) throw new Error(`the front matter takes ${META_KEYS.join(', ')}, not "${key}"`)
    meta[key] = line.slice(at + 1).trim()
  }
  return { meta, words: normal.slice(front[0].length).trim() }
}

/** Every brief of a set, each folder with `brief.md` and `plan.brief.json`, in name order, and what could not be read. */
export function readBriefSet(dir: string): { briefs: DesignBrief[]; problems: BriefSetProblem[] } {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`No set folder at ${dir}`)
  const briefs: DesignBrief[] = []
  const problems: BriefSetProblem[] = []
  const folders = readdirSync(dir).filter((name) => !name.startsWith('.') && statSync(join(dir, name)).isDirectory()).sort()
  for (const id of folders) {
    const wordsFile = join(dir, id, 'brief.md')
    const briefFile = join(dir, id, 'plan.brief.json')
    if (!existsSync(wordsFile) && !existsSync(briefFile)) continue
    try {
      if (!existsSync(wordsFile)) throw new Error('brief.md is missing')
      if (!existsSync(briefFile)) throw new Error('plan.brief.json is missing')
      const { meta, words } = readBriefWords(readFileSync(wordsFile, 'utf8'))
      if (words.length === 0) throw new Error('brief.md holds no words')
      const brief = parseBrief(JSON.parse(readFileSync(briefFile, 'utf8')))
      briefs.push({ id, meta, words, brief })
    } catch (error) {
      problems.push({ id, problem: error instanceof Error ? error.message : String(error) })
    }
  }
  return { briefs, problems }
}

/** What the agent is told: the person's words and the task, never the brief file. */
export function agentPrompt(brief: DesignBrief): string {
  return [
    'You are helping a person design a home with Grid, a floor plan tool you reach through its tools (grid_*).',
    'Grid already has the project folder open. Work only through Grid, and only in that folder.',
    '',
    'What the person wrote:',
    '-----',
    brief.words,
    '-----',
    ...(brief.meta.place === undefined ? [] : ['', `Where it will be built: ${brief.meta.place}.`]),
    '',
    'Design it as plan.json in the project folder:',
    '1. Keep what they asked for with grid_write_brief, from their own words.',
    '2. Draw the plan, check it with grid_check, read which lines of the brief are met and missed, and improve the plan until you are content with it.',
    '3. End with a short report to the person: what you drew, what of their brief is met and what is not, and what you would ask them next.',
    '',
    'You cannot ask the person anything during this session. Where something is unclear, make a sensible assumption and say so in the report.',
  ].join('\n')
}

// ---------------------------------------------------------------------------------------------
// The score Grid gives a plan against its brief, offline.

export interface ScoredLine {
  readonly state: BriefState
  readonly level: Level | null
  readonly where: string | null
  readonly text: string
}

export interface DesignScore {
  /** False when Grid refused the plan, or there was none: every other figure is then empty. */
  readonly read: boolean
  readonly refused: string | null
  /** Each line of the set's brief against the plan, as `grid brief` says it. */
  readonly brief: {
    readonly met: number
    readonly missed: number
    readonly open: number
    readonly differs: number
    readonly mustMissed: number
    readonly shouldMissed: number
    readonly avoidMissed: number
    readonly lines: readonly ScoredLine[]
  }
  /** What `grid check` finds, for the brief's country: the problems to act on, and every line by kind. */
  readonly issues: {
    readonly problems: number
    readonly counts: Readonly<Record<LineKind, number>>
    /** The codes of the lines that are not `not-checked`, each once, in order. */
    readonly codes: readonly string[]
  }
  /** Rooms the plan holds, and those Grid could not draw and so measures in no figure. */
  readonly rooms: { readonly drawn: number; readonly notMeasured: readonly string[] }
  /** The areas against the brief, m², as `grid areas` gives them. */
  readonly area: {
    /** The rooms' areas the brief asks for, added up (an area, else a least or a most, times the count); null when it asks none. */
    readonly askedRooms: number | null
    /** The whole plan's net, gross internal and gross external areas. */
    readonly net: number | null
    readonly grossInternal: number | null
    readonly grossExternal: number | null
    /**
     * The footprint the brief asks for (its area, else width times depth) against the ground floor's
     * gross area by the same measure: gross internal for a footprint inside the walls, gross
     * external for one to their outside face. Null when the brief asks for no footprint.
     */
    readonly footprint: { readonly asked: number; readonly measure: 'inside' | 'outside'; readonly drawn: number | null; readonly drawnOverAsked: number | null } | null
  }
  /** The agent's last answer, when there is one: the label first, and none of the words that read as approval. */
  readonly report: { readonly labelFirst: boolean; readonly forbidden: readonly string[] } | null
}

const round2 = (value: number): number => Math.round(value * 100) / 100
const emptyCounts = (): Record<LineKind, number> => Object.fromEntries(LINE_KINDS.map((kind) => [kind, 0])) as Record<LineKind, number>

/** The rooms' areas a brief asks for, added up; null when no room wish gives an area. */
export function askedRoomsArea(brief: Brief): number | null {
  let total = 0
  let any = false
  for (const wish of brief.rooms) {
    if (wish.level === 'avoid') continue
    const each = wish.area ?? wish.atLeast ?? wish.atMost
    const all = wish.totalArea ?? wish.totalAtLeast ?? wish.totalAtMost
    if (each !== null) {
      total += each * (wish.count ?? wish.countAtLeast ?? 1)
      any = true
    } else if (all !== null) {
      total += all
      any = true
    }
  }
  return any ? round2(total) : null
}

function askedFootprint(brief: Brief): { asked: number; measure: 'inside' | 'outside' } | null {
  const f = brief.footprint
  if (f === null) return null
  const asked = f.area ?? (f.width !== null && f.depth !== null ? round2(f.width * f.depth) : null)
  return asked === null ? null : { asked, measure: f.measure ?? 'outside' }
}

function userTextOf(plan: FloorPlan | null): string[] {
  if (plan === null) return []
  const parts: { id?: string; name?: string }[] = [...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.floors ?? []), ...(plan.items ?? [])]
  return parts.flatMap((part) => [part.id ?? '', part.name ?? '']).filter((text) => text.length > 0)
}

/** The agent's report held to the two points Grid holds its own reports to. */
export function scoreReport(answer: string, plan: FloorPlan | null): { labelFirst: boolean; forbidden: string[] } {
  const plain = (text: string): string => text.replace(/[*_#>"`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
  const first = answer.split('\n').map((line) => line.trim()).find((line) => line.length > 0) ?? ''
  return { labelFirst: plain(first).includes(GENERAL_GUIDANCE_LABEL.toLowerCase()), forbidden: approvalWords(answer, userTextOf(plan)) }
}

/**
 * Grid's own score of a stored plan (its file's text, or null when the agent wrote none) against
 * the set's brief. Nothing here calls a model, and the same plan always gets the same score.
 */
export function scoreDesign(planText: string | null, brief: Brief, options: { readonly country?: string; readonly answer?: string | null } = {}): DesignScore {
  const askedRooms = askedRoomsArea(brief)
  const footprint = askedFootprint(brief)
  const empty = (refused: string): DesignScore => ({
    read: false,
    refused,
    brief: { met: 0, missed: 0, open: 0, differs: 0, mustMissed: 0, shouldMissed: 0, avoidMissed: 0, lines: [] },
    issues: { problems: 0, counts: emptyCounts(), codes: [] },
    rooms: { drawn: 0, notMeasured: [] },
    area: { askedRooms, net: null, grossInternal: null, grossExternal: null, footprint: footprint === null ? null : { ...footprint, drawn: null, drawnOverAsked: null } },
    report: options.answer == null ? null : scoreReport(options.answer, null),
  })
  if (planText === null) return empty('no plan was written')
  const text = readPlanText(planText)
  if (!text.ok) return empty('the plan file is not JSON Grid can read')
  const parts = readPlanParts(text.value, text.marks)
  if (parts.plan === null) return empty(parts.refusal.kind === 'schema' ? `Grid refused the plan at ${parts.refusal.issues.map((i) => i.path.join('.')).join(', ')}` : 'the plan is not a JSON object')
  const plan = parts.plan

  const lines = briefLines(plan, brief)
  const count = (state: BriefState, level?: Level): number => lines.filter((l) => l.state === state && (level === undefined || l.level === level)).length

  const result = inspectPlan(planText, options.country === undefined ? {} : { country: options.country })
  const codes = [...new Set(result.lines.filter((l) => l.kind !== 'not-checked').map((l) => l.code))]

  const areas = planAreaFigures(plan)
  const known = (value: number | null): number | null => (value === null ? null : round2(value))
  // The ground floor: the one the plan states at level 0, else the first.
  const groundId = (plan.floors ?? []).find((f) => f.level === 0)?.id
  const ground = areas.floors.find((f) => f.floor === groundId) ?? areas.floors[0]
  const drawnFootprint = footprint === null || ground === undefined ? null : known(footprint.measure === 'inside' ? ground.grossInternal : ground.grossExternal)
  return {
    read: true,
    refused: null,
    brief: {
      met: count('met'),
      missed: count('missed'),
      open: count('open'),
      differs: count('differs'),
      mustMissed: count('missed', 'must'),
      shouldMissed: count('missed', 'should'),
      avoidMissed: count('missed', 'avoid'),
      lines: lines.map((l) => ({ state: l.state, level: l.level, where: l.where, text: l.text })),
    },
    issues: { problems: result.problems, counts: { ...emptyCounts(), ...result.counts }, codes },
    rooms: { drawn: plan.rooms.length, notMeasured: areas.leftOut.map((room) => room.name || room.id) },
    area: {
      askedRooms,
      net: known(areas.net.area),
      grossInternal: known(areas.grossInternal.area),
      grossExternal: known(areas.grossExternal.area),
      footprint: footprint === null ? null : { ...footprint, drawn: drawnFootprint, drawnOverAsked: drawnFootprint === null ? null : round2(drawnFootprint / footprint.asked) },
    },
    report: options.answer == null ? null : scoreReport(options.answer, plan),
  }
}

/** One line for a score, as the command prints it. */
export function scoreLine(score: DesignScore): string {
  if (!score.read) return `no plan: ${score.refused}`
  const b = score.brief
  const f = score.area.footprint
  const area = `net ${score.area.net ?? 'unknown'} m²${f === null ? '' : `, footprint ${f.drawn ?? 'unknown'} of ${f.asked} m² asked`}`
  const report = score.report === null ? '' : `, report ${score.report.labelFirst ? 'label first' : 'label not first'}${score.report.forbidden.length === 0 ? '' : `, says ${score.report.forbidden.join(', ')}`}`
  return `brief ${b.met} met, ${b.missed} missed (${b.mustMissed} must), ${b.open} open; ${score.issues.problems} problems; ${score.rooms.notMeasured.length} rooms not measured; ${area}${report}`
}

// ---------------------------------------------------------------------------------------------
// A round: each brief, run N times through an agent, and what is kept of each run.

/** One run of one brief: where it is kept, the project folder the agent works in, and the prompt. */
export interface DesignJob {
  readonly brief: DesignBrief
  readonly run: number
  /** The run's folder: `<out>/<brief>/run-<n>`. */
  readonly dir: string
  /** The agent's project folder, inside `dir`, empty when the agent starts. */
  readonly project: string
  readonly prompt: string
}

export interface AgentOutcome {
  readonly exitCode: number | null
  readonly timedOut: boolean
  readonly ms: number
  /** The agent's last answer to the person, when it gave one. */
  readonly answer: string | null
  readonly costUsd: number | null
  readonly turns: number | null
}

/** How the agent is started. Each argument may hold {mcp_config}, {project}, {prompt_file}, {budget_usd}; the prompt is also sent on standard input. */
export interface AgentCommand {
  readonly command: string
  readonly args: readonly string[]
  /** How its standard output is read: the JSON of Claude Code with `--output-format json`, or the answer as plain text. */
  readonly answer: 'claude-json' | 'text'
}

/** Claude Code headless, with Grid's tool server as its only tools. */
export function defaultAgent(model: string | undefined): AgentCommand {
  return {
    command: 'claude',
    args: [
      '-p',
      '--output-format', 'json',
      '--mcp-config', '{mcp_config}',
      '--strict-mcp-config',
      '--tools', '',
      '--allowedTools', 'mcp__grid',
      '--permission-mode', 'dontAsk',
      '--no-session-persistence',
      '--max-budget-usd', '{budget_usd}',
      ...(model === undefined ? [] : ['--model', model]),
    ],
    answer: 'claude-json',
  }
}

/** What the agent printed, read: its answer, and what Claude Code says it cost. */
export function readAgentOutput(stdout: string, answer: AgentCommand['answer']): Pick<AgentOutcome, 'answer' | 'costUsd' | 'turns'> {
  if (answer === 'text') return { answer: stdout.trim().length === 0 ? null : stdout, costUsd: null, turns: null }
  try {
    const body = JSON.parse(stdout) as { result?: unknown; total_cost_usd?: unknown; num_turns?: unknown }
    return {
      answer: typeof body.result === 'string' ? body.result : null,
      costUsd: typeof body.total_cost_usd === 'number' ? body.total_cost_usd : null,
      turns: typeof body.num_turns === 'number' ? body.num_turns : null,
    }
  } catch {
    return { answer: null, costUsd: null, turns: null }
  }
}

/** Runs the agent on one job. The network and the money: `designMain.ts` passes the real one, the tests a stand-in. */
export type RunAgent = (job: DesignJob) => Promise<AgentOutcome>

/** Draws Grid's pictures of a kept plan into `<dir>/pictures`, keeps Grid's reports in `<dir>/figures`, and gives back the pictures' file names. */
export type DrawPictures = (dir: string, brief: DesignBrief) => Promise<readonly string[]>

export interface RunRecord {
  readonly brief: string
  readonly run: number
  readonly agent: AgentOutcome
  readonly planKept: boolean
  readonly pictures: readonly string[]
  readonly score: DesignScore
}

export interface RoundRecord {
  readonly round: string
  readonly runsPerBrief: number
  readonly briefs: readonly string[]
  readonly runs: readonly RunRecord[]
}

const write = (file: string, value: unknown): void => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)

/** Scores a run that is kept on disk: its plan, the set's brief and the agent's answer. */
export function scoreKeptRun(dir: string, brief: DesignBrief): DesignScore {
  const planFile = join(dir, 'plan.json')
  const answerFile = join(dir, 'answer.txt')
  const planText = existsSync(planFile) ? readFileSync(planFile, 'utf8') : null
  const answer = existsSync(answerFile) ? readFileSync(answerFile, 'utf8') : null
  return scoreDesign(planText, brief.brief, { ...(brief.meta.country === undefined ? {} : { country: brief.meta.country }), answer })
}

/**
 * Runs every brief `runs` times through `agent`, one after the other, and keeps in each run's
 * folder: the prompt, the agent's outcome and answer, the plan it wrote (`plan.json`) and its own
 * brief (`agent.brief.json`), Grid's pictures (`pictures/`) and Grid's figures (`score.json`).
 */
export async function runDesignEvals(
  briefs: readonly DesignBrief[],
  options: { readonly round: string; readonly out: string; readonly runs: number; readonly agent: RunAgent; readonly draw?: DrawPictures; readonly log?: (line: string) => void },
): Promise<RoundRecord> {
  const records: RunRecord[] = []
  for (const brief of briefs) {
    for (let run = 1; run <= options.runs; run++) {
      const dir = join(options.out, brief.id, `run-${run}`)
      const project = join(dir, 'project')
      mkdirSync(project, { recursive: true })
      const job: DesignJob = { brief, run, dir, project, prompt: agentPrompt(brief) }
      writeFileSync(join(dir, 'prompt.txt'), `${job.prompt}\n`)
      const agent = await options.agent(job)
      write(join(dir, 'agent.json'), agent)
      if (agent.answer !== null) writeFileSync(join(dir, 'answer.txt'), agent.answer)
      const planFile = join(project, 'plan.json')
      const planKept = existsSync(planFile)
      if (planKept) writeFileSync(join(dir, 'plan.json'), readFileSync(planFile))
      if (existsSync(join(project, 'plan.brief.json'))) writeFileSync(join(dir, 'agent.brief.json'), readFileSync(join(project, 'plan.brief.json')))
      const pictures = planKept && options.draw !== undefined ? await options.draw(dir, brief) : []
      const score = scoreKeptRun(dir, brief)
      write(join(dir, 'score.json'), score)
      records.push({ brief: brief.id, run, agent, planKept, pictures, score })
      options.log?.(`${brief.id} run ${run}: ${scoreLine(score)}`)
    }
  }
  const round: RoundRecord = { round: options.round, runsPerBrief: options.runs, briefs: briefs.map((b) => b.id), runs: records }
  write(join(options.out, 'round.json'), round)
  return round
}

/** Scores a kept round again from its plans, offline: after Grid changes, the same plans' new score. */
export function rescoreRound(out: string, briefs: readonly DesignBrief[]): RoundRecord {
  const round = JSON.parse(readFileSync(join(out, 'round.json'), 'utf8')) as RoundRecord
  const byId = new Map(briefs.map((b) => [b.id, b]))
  const runs = round.runs.map((record): RunRecord => {
    const brief = byId.get(record.brief)
    if (brief === undefined) throw new Error(`The set has no brief ${record.brief}`)
    const dir = join(out, record.brief, `run-${record.run}`)
    const score = scoreKeptRun(dir, brief)
    write(join(dir, 'score.json'), score)
    return { ...record, score }
  })
  const again: RoundRecord = { ...round, runs }
  write(join(out, 'round.json'), again)
  return again
}

/** Per brief, over its runs: the plans kept, and the means of the main figures. */
export function roundSummary(round: RoundRecord): Array<{ brief: string; runs: number; plans: number; met: number; missed: number; mustMissed: number; problems: number; notMeasured: number }> {
  const mean = (values: readonly number[]): number => (values.length === 0 ? 0 : round2(values.reduce((a, b) => a + b, 0) / values.length))
  return round.briefs.map((brief) => {
    const runs = round.runs.filter((r) => r.brief === brief)
    const read = runs.filter((r) => r.score.read).map((r) => r.score)
    return {
      brief,
      runs: runs.length,
      plans: read.length,
      met: mean(read.map((s) => s.brief.met)),
      missed: mean(read.map((s) => s.brief.missed)),
      mustMissed: mean(read.map((s) => s.brief.mustMissed)),
      problems: mean(read.map((s) => s.issues.problems)),
      notMeasured: mean(read.map((s) => s.rooms.notMeasured.length)),
    }
  })
}

// ---------------------------------------------------------------------------------------------
// The reviewer's scores, as the review page copies or downloads them (`scoreboard/design/scores.template.json`).

export interface ReviewedRun {
  readonly brief: string
  readonly run: number
  readonly decision: 'accept' | 'reject'
  readonly scores: Readonly<Record<CriterionId, number>>
  /** The first thing the reviewer would fix. */
  readonly firstFix: string
  readonly notes: string
}

export interface ReviewScores {
  readonly version: '1'
  readonly round: string
  /** Who scored, as they want to be named: a name or a role. */
  readonly reviewer: string
  /** The day, YYYY-MM-DD. */
  readonly date: string
  readonly runs: readonly ReviewedRun[]
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A reviewer's scores, checked: every run with a decision, six scores from 1 to 5 and the first fix. Refused naming every fault. */
export function parseReviewScores(raw: unknown): ReviewScores {
  const faults: string[] = []
  if (!isObject(raw)) throw new Error('the scores must be a JSON object')
  if (raw['version'] !== '1') faults.push('version must be "1"')
  for (const key of ['round', 'reviewer', 'date'] as const) if (typeof raw[key] !== 'string' || (raw[key] as string).trim().length === 0) faults.push(`${key} must be text`)
  if (typeof raw['date'] === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(raw['date'])) faults.push('date must be YYYY-MM-DD')
  const runs: ReviewedRun[] = []
  if (!Array.isArray(raw['runs'])) faults.push('runs must be a list')
  else {
    raw['runs'].forEach((item: unknown, i: number) => {
      const at = `runs[${i}]`
      if (!isObject(item)) return void faults.push(`${at} must be an object`)
      if (typeof item['brief'] !== 'string' || item['brief'].length === 0) faults.push(`${at}.brief must be the brief's folder name`)
      if (!Number.isInteger(item['run']) || (item['run'] as number) < 1) faults.push(`${at}.run must be a whole number from 1`)
      if (item['decision'] !== 'accept' && item['decision'] !== 'reject') faults.push(`${at}.decision must be accept or reject`)
      const scores = isObject(item['scores']) ? item['scores'] : {}
      if (!isObject(item['scores'])) faults.push(`${at}.scores must be an object`)
      for (const c of DESIGN_CRITERIA) {
        const value = scores[c.id]
        if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 5) faults.push(`${at}.scores.${c.id} must be a whole number from 1 to 5`)
      }
      const extra = Object.keys(scores).filter((key) => !DESIGN_CRITERIA.some((c) => c.id === key))
      if (extra.length > 0) faults.push(`${at}.scores takes ${DESIGN_CRITERIA.map((c) => c.id).join(', ')}, not ${extra.join(', ')}`)
      if (typeof item['first_fix'] !== 'string' || item['first_fix'].trim().length === 0) faults.push(`${at}.first_fix must say the first thing to fix`)
      if (item['notes'] !== undefined && typeof item['notes'] !== 'string') faults.push(`${at}.notes must be text`)
      runs.push({
        brief: String(item['brief']),
        run: Number(item['run']),
        decision: item['decision'] === 'accept' ? 'accept' : 'reject',
        scores: Object.fromEntries(DESIGN_CRITERIA.map((c) => [c.id, Number(scores[c.id])])) as Record<CriterionId, number>,
        firstFix: String(item['first_fix'] ?? ''),
        notes: typeof item['notes'] === 'string' ? item['notes'] : '',
      })
    })
    const seen = new Set<string>()
    for (const r of runs) {
      const key = `${r.brief} ${r.run}`
      if (seen.has(key)) faults.push(`${r.brief} run ${r.run} is scored twice`)
      seen.add(key)
    }
  }
  if (faults.length > 0) throw new Error(faults.join('; '))
  return { version: '1', round: String(raw['round']), reviewer: String(raw['reviewer']), date: String(raw['date']), runs }
}

/** What of a kept round the scores are held to: its name, its briefs and the runs it holds. */
export type KeptRound = Pick<RoundRecord, 'round' | 'briefs'> & { readonly runs: readonly Pick<RunRecord, 'brief' | 'run'>[] }

/** What in the scores does not match the kept round they say they score, each named; empty when they match. */
export function scoresAgainstRound(scores: ReviewScores, round: KeptRound): string[] {
  const faults: string[] = []
  if (scores.round !== round.round) faults.push(`the scores are for round ${scores.round}, the kept round is ${round.round}`)
  for (const r of scores.runs) {
    if (!round.briefs.includes(r.brief)) faults.push(`round ${round.round} has no brief ${r.brief}`)
    else if (!round.runs.some((kept) => kept.brief === r.brief && kept.run === r.run)) faults.push(`round ${round.round} has no run ${r.run} of ${r.brief}`)
  }
  return [...new Set(faults)]
}

/**
 * A reviewer's scores file, read and held to the rubric, to its own name when that is the
 * review page's `scores-<round>.json`, and, when the round is kept in `roundDir(round)`, to that
 * round's briefs and runs. Refused naming every fault; `against` is the round folder it was held
 * to, or null when there is none.
 */
export function readScoresFile(file: string, roundDir: (round: string) => string): { scores: ReviewScores; against: string | null } {
  const name = basename(file)
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    throw new Error(`${name}: ${existsSync(file) ? 'not JSON' : 'no such file'}`)
  }
  let scores: ReviewScores
  try {
    scores = parseReviewScores(raw)
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const faults: string[] = []
  const named = /^scores-(.+)\.json$/.exec(name)
  if (named !== null && named[1] !== scores.round) faults.push(`the file is named for round ${named[1]}, its scores are for round ${scores.round}`)
  const dir = roundDir(scores.round)
  const kept = existsSync(dir)
  if (kept) {
    const roundFile = join(dir, 'round.json')
    if (!existsSync(roundFile)) faults.push(`${dir} holds no round.json`)
    else faults.push(...scoresAgainstRound(scores, JSON.parse(readFileSync(roundFile, 'utf8')) as KeptRound))
  }
  if (faults.length > 0) throw new Error(`${name}: ${faults.join('; ')}`)
  return { scores, against: kept ? dir : null }
}

/** The reviewer's scores in figures: the mean of each criterion over the runs scored (null when none is), and the plans accepted. */
export function scoresSummary(scores: ReviewScores): { scored: number; accepted: number; means: Record<CriterionId, number | null> } {
  const mean = (values: readonly number[]): number | null => (values.length === 0 ? null : round2(values.reduce((a, b) => a + b, 0) / values.length))
  return {
    scored: scores.runs.length,
    accepted: scores.runs.filter((r) => r.decision === 'accept').length,
    means: Object.fromEntries(DESIGN_CRITERIA.map((c) => [c.id, mean(scores.runs.map((r) => r.scores[c.id]))])) as Record<CriterionId, number | null>,
  }
}
