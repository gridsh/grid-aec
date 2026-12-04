/**
 * WRT-122: a plan's stages of the work (C39, CMD-138) written in rooms text and read back, one
 * line each, in the order the work is done:
 *
 *   stage <id> ["<name>"] [start <YYYY-MM-DD>] [end <YYYY-MM-DD>] [builds <id> ...] [removes <id> ...]
 *
 * With no name, the id is the name. `builds` and `removes` name walls, openings and rooms by the
 * plan's ids; an id that names no part is kept as written and said by the stage reading, never
 * refused here (C39). The schema's own rules (a day that is no day, an end before its start) refuse
 * through its words; a stage written twice is refused. The words are read as written, so an id
 * keeps its capitals.
 *
 * A text that writes no stage line leaves a plan file's stages as they are when written over it,
 * as a text with no stair line leaves the file's stairs.
 *
 * Pure: words in, the plan's `stages` out; a plan in, its lines out.
 */
import { WorkStageSchema, type FloorPlan, type WorkStage } from '../types/floorplan'
import { english, said, type Said } from '../messages/say'
import { quotedWordsOf, RoomsStop } from './words'

/** The first word of the lines this file reads. */
export const STAGE_LINE_WORDS: readonly string[] = ['stage']

/** A stage line's form, as its refusals show it. */
export const STAGE_LINE_FORM = 'stage <id> ["<name>"] [start <YYYY-MM-DD>] [end <YYYY-MM-DD>] [builds <id> ...] [removes <id> ...]'

const LISTS = ['builds', 'removes'] as const
type List = (typeof LISTS)[number]
const DAYS = ['start', 'end'] as const
type Day = (typeof DAYS)[number]
/** The words a stage line gives a meaning, which an id written so must be quoted. */
const STAGE_WORDS: ReadonlySet<string> = new Set([...LISTS, ...DAYS])

const stop = (code: string, at: number, sentence: Said): never => {
  throw new RoomsStop(code, english(sentence), at > 0 ? at : null)
}

/** One stage line read, `stage` first. Refused with its form, or with the schema's reason. */
export function stageOfLine(line: string, at = 0): WorkStage {
  const usage = (): never => stop('rooms/syntax', at, said('rooms.stage.usage', { line: at, form: STAGE_LINE_FORM }))
  const words = quotedWordsOf(line, at, true)
  if (words.length < 2 || words[0]!.text !== 'stage' || (!words[1]!.quoted && STAGE_WORDS.has(words[1]!.text))) return usage()
  const id = words[1]!.text
  let k = 2
  const name = words[k]?.quoted === true ? words[k++]!.text : id
  const days: Partial<Record<Day, string>> = {}
  // The days first, each once and in order, then the lists, each once and in order.
  for (const day of DAYS) {
    const w = words[k]
    if (w === undefined || w.quoted || w.text !== day) continue
    const value = words[k + 1]
    if (value === undefined || value.quoted) return usage()
    days[day] = value.text
    k += 2
  }
  const lists: Partial<Record<List, string[]>> = {}
  let open: List | null = null
  for (; k < words.length; k++) {
    const w = words[k]!
    const next = LISTS.findIndex((list) => list === w.text)
    if (!w.quoted && next >= 0 && (open === null || LISTS.indexOf(open) < next) && lists[LISTS[next]!] === undefined) {
      open = LISTS[next]!
      lists[open] = []
    } else if (open === null) return usage()
    else lists[open]!.push(w.text)
  }
  if (LISTS.some((list) => lists[list]?.length === 0)) return usage()
  const read = WorkStageSchema.safeParse({ id, name, ...days, ...lists })
  if (!read.success) {
    const issue = read.error.issues[0]!
    return stop('rooms/syntax', at, said('rooms.stage.schema', { line: at, id, why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` }))
  }
  return read.data
}

// ---------------------------------------------------------------------------------------------
// Read back

/** A name as the line writes it: always in quotes, so its capitals and spaces stay. */
const quoted = (text: string): string => (text.includes('"') ? `'${text}'` : `"${text}"`)

/** An id as the line writes it: bare, or in quotes when bare it would read as another word or as more than one. */
const idWord = (id: string): string => (STAGE_WORDS.has(id) || id === '' || /[\s"'#]|,$/.test(id) ? quoted(id) : id)

/** The plan's stages as rooms text writes them: a line each, in order; nothing when it has none. */
export function stageLines(plan: Pick<FloorPlan, 'stages'>): string[] {
  return (plan.stages ?? []).map((s) =>
    [
      'stage',
      idWord(s.id),
      quoted(s.name),
      ...(s.start === undefined ? [] : ['start', s.start]),
      ...(s.end === undefined ? [] : ['end', s.end]),
      ...(s.builds === undefined || s.builds.length === 0 ? [] : ['builds', ...s.builds.map(idWord)]),
      ...(s.removes === undefined || s.removes.length === 0 ? [] : ['removes', ...s.removes.map(idWord)]),
    ].join(' ')
  )
}

// ---------------------------------------------------------------------------------------------
// The stages of one text

/** The stage lines of one rooms text, set on the plan in the order written once it is written (`finish`). */
export class StageLines {
  private readonly entries: Array<{ readonly stage: WorkStage; readonly line: number }> = []

  /** A stage line, as written (its words with their quotes). */
  read(text: string, at: number): void {
    const stage = stageOfLine(text, at)
    const first = this.entries.find((e) => e.stage.id === stage.id)
    if (first !== undefined) stop('rooms/duplicate-id', at, said('rooms.stage.twice', { line: at, id: stage.id, first: first.line }))
    this.entries.push({ stage, line: at })
  }

  /** The plan's `stages`, in the order written; the plan as it is when the text writes none. */
  finish(plan: { stages?: WorkStage[] }): void {
    if (this.entries.length > 0) plan.stages = this.entries.map((e) => e.stage)
  }
}
