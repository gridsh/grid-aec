/**
 * CMD-80: one brief for every option `grid_compare` compares, and each of its lines met or
 * missed in each option.
 *
 * Options copied from one plan each keep a brief of their own beside them, and the copies drift
 * apart: one gains wishes the other never hears of. Here one brief is found for all of them (the
 * one the call names, else the first option's when two or more keep one), each option's own brief is held against it
 * (the same, differs, none, not read), and every wish of the one brief is measured on every
 * option by `briefLines`, the same lines every change answers with.
 *
 * Reads the brief files through `readBrief` and nothing else; the words of the answer are the
 * tool's (`mcp/sharedBriefAnswer.ts`).
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import type { Project } from '../fs/projectFiles'
import { BRIEF_SUFFIX, readBrief, type Brief, type Level } from './brief'
import { briefLines, type BriefState } from './lines'

/** How an option's own brief, beside its plan, stands to the one brief. */
export type OwnBrief = 'same' | 'differs' | 'none' | 'unread'

export interface OptionBrief {
  readonly label: string
  /** Its own brief file, relative to the project folder. */
  readonly file: string
  readonly own: OwnBrief
  /** The one brief's wishes its own brief does not hold, by place in the one brief ("rooms[2]"). */
  readonly lacks: readonly string[]
  /** Its own brief's wishes the one brief does not hold, by place in its own brief. */
  readonly adds: readonly string[]
}

export interface SharedBrief {
  /** The one brief's file, relative to the project folder. */
  readonly file: string
  readonly brief: Brief
  /** `argument`: the call named it; `option`: the first option with a brief that reads. */
  readonly from: 'argument' | 'option'
  /** The option it is beside, when it is one's own. */
  readonly beside: string | null
  readonly options: readonly OptionBrief[]
}

/** Why the brief a call names can't be used; the tool words it. */
export type SharedBriefProblem =
  | { readonly kind: 'not-a-brief-file' }
  | { readonly kind: 'missing'; readonly file: string }
  | { readonly kind: 'unread'; readonly file: string; readonly problem: string }

/** A brief file named directly ("clinic.brief.json") as the plan path `readBrief` reads it beside. */
function planOfBriefFile(file: string): string | null {
  return file.endsWith(BRIEF_SUFFIX) && file.length > BRIEF_SUFFIX.length ? `${file.slice(0, -BRIEF_SUFFIX.length)}.json` : null
}

/** Each wish of a brief by its place in the brief, with what it says, to tell a copy from a changed one. */
function wishesOf(brief: Brief): Map<string, string> {
  const out = new Map<string, string>()
  brief.rooms.forEach((wish, i) => out.set(`rooms[${i}]`, JSON.stringify(wish)))
  if (brief.footprint !== null) out.set('footprint', JSON.stringify(brief.footprint))
  brief.touch.forEach((wish, i) => out.set(`touch[${i}]`, JSON.stringify(wish)))
  for (const wish of brief.figures) out.set(`figures.${wish.figure}`, JSON.stringify(wish))
  brief.open.forEach((wish, i) => out.set(`open[${i}]`, JSON.stringify(wish)))
  if (brief.people !== undefined) out.set('people', JSON.stringify(brief.people))
  return out
}

/** The places in `a` whose wish `b` holds nowhere. */
function missingFrom(a: Map<string, string>, b: Map<string, string>): string[] {
  const held = new Set(b.values())
  return [...a].filter(([, said]) => !held.has(said)).map(([where]) => where)
}

/**
 * The one brief for the options: the brief file `given` names, else the first option's own brief
 * that reads, when two or more options keep one. Null when the call names none and fewer than two
 * options keep one. A path the project refuses
 * throws `PathRefused` from `project.resolve`.
 */
export function findSharedBrief(project: Project, planFiles: readonly string[], labels: readonly string[], given: string | undefined): SharedBrief | SharedBriefProblem | null {
  const own = planFiles.map((file) => readBrief(project, file))
  let found: { file: string; brief: Brief; from: 'argument' | 'option'; beside: number | null }
  if (given !== undefined) {
    project.resolve(given)
    const plan = planOfBriefFile(given)
    if (plan === null) return { kind: 'not-a-brief-file' }
    const read = readBrief(project, plan)
    if (read.problem !== null) return { kind: 'unread', file: read.file, problem: read.problem }
    if (read.brief === null) return { kind: 'missing', file: read.file }
    found = { file: read.file, brief: read.brief, from: 'argument', beside: null }
  } else {
    // Options share a brief when two or more keep one; a plan with a brief against one without
    // (the building as it is, a plan from elsewhere) is the plain comparison.
    if (own.filter((read) => read.brief !== null).length < 2) return null
    const first = own.findIndex((read) => read.brief !== null)
    found = { file: own[first]!.file, brief: own[first]!.brief!, from: 'option', beside: first }
  }
  const wishes = wishesOf(found.brief)
  const options = own.map((read, i): OptionBrief => {
    const base = { label: labels[i]!, file: read.file }
    if (read.problem !== null) return { ...base, own: 'unread', lacks: [], adds: [] }
    if (read.brief === null) return { ...base, own: 'none', lacks: [], adds: [] }
    const theirs = wishesOf(read.brief)
    const lacks = missingFrom(wishes, theirs)
    const adds = missingFrom(theirs, wishes)
    return { ...base, own: lacks.length === 0 && adds.length === 0 ? 'same' : 'differs', lacks, adds }
  })
  return { file: found.file, brief: found.brief, from: found.from, beside: found.beside === null ? null : labels[found.beside]!, options }
}

/** One wish of the one brief, measured on every option. */
export interface SharedLine {
  /** Its place in the brief ("rooms[2]", "figures.door_width"). */
  readonly where: string
  readonly wish: string
  /** What the wish is about, from the brief: a room's name or use, two rooms, a figure, the person's words. */
  readonly about: string
  readonly level: Level | null
  readonly asked: string | null
  readonly unit: string | null
  /** The state in each option, by label: the worst of the wish's lines there. */
  readonly states: Readonly<Record<string, BriefState>>
  /** What each option draws for it, by label; null where nothing was measured. */
  readonly drawn: Readonly<Record<string, string | null>>
  /** The first option's line, in its words. */
  readonly text: string
}

export interface OptionScore {
  readonly label: string
  readonly met: number
  readonly missed: number
  readonly open: number
  readonly differs: number
}

/** The longest piece of the person's words a line's `about` keeps. */
const ABOUT_MAX = 40

/** What the wish at `where` is about, in the brief's own names. */
function aboutOf(brief: Brief, where: string, wish: string): string {
  const at = /^(rooms|touch|open)\[(\d+)\]$/.exec(where)
  const i = at === null ? -1 : Number(at[2])
  if (at?.[1] === 'rooms') {
    const room = brief.rooms[i]
    return room?.name ?? room?.use ?? wish
  }
  if (at?.[1] === 'touch') return brief.touch[i]?.rooms.join(' and ') ?? wish
  if (at?.[1] === 'open') {
    const quote = brief.open[i]?.quote ?? wish
    return quote.length > ABOUT_MAX ? `${quote.slice(0, ABOUT_MAX - 1)}…` : quote
  }
  return wish
}

/** Missed is worst: a wish with one room missed is missed. */
const WORST: Readonly<Record<BriefState, number>> = { missed: 0, differs: 1, open: 2, met: 3 }

/** Every wish of `brief` on every option's plan, one line a wish, and each option's count of lines by state. */
export function scoreSharedBrief(brief: Brief, options: ReadonlyArray<{ readonly label: string; readonly plan: FloorPlan }>): { readonly lines: readonly SharedLine[]; readonly scores: readonly OptionScore[] } {
  const byWhere = new Map<string, { wish: string; level: Level | null; asked: string | null; unit: string | null; text: string; states: Record<string, BriefState>; drawn: Record<string, string | null> }>()
  for (const { label, plan } of options) {
    for (const line of briefLines(plan, brief)) {
      if (line.where === null) continue
      let entry = byWhere.get(line.where)
      if (entry === undefined) {
        entry = { wish: line.wish, level: line.level, asked: line.asked, unit: line.unit, text: line.text, states: {}, drawn: {} }
        byWhere.set(line.where, entry)
      }
      // A room not drawn has no figure in its line; the asked figure comes from the option that has it.
      if (entry.asked === null && line.asked !== null) {
        entry.asked = line.asked
        entry.unit = line.unit
      }
      const was = entry.states[label]
      if (was === undefined || WORST[line.state] < WORST[was]) {
        entry.states[label] = line.state
        entry.drawn[label] = line.drawn
      }
    }
  }
  const lines = [...byWhere].map(([where, entry]): SharedLine => ({ where, about: aboutOf(brief, where, entry.wish), ...entry }))
  const scores = options.map(({ label }): OptionScore => {
    const count = (state: BriefState): number => lines.filter((line) => line.states[label] === state).length
    return { label, met: count('met'), missed: count('missed'), open: count('open'), differs: count('differs') }
  })
  return { lines, scores }
}
