/**
 * WRT-122: a new wall that names the wall it replaces (C40, CMD-139) written in rooms text and
 * read back, one line each:
 *
 *   replace <old wall> with <new wall>
 *
 * Both walls by the plan's ids, as `mark wall` and `buildup ... walls` name them. A wall the plan
 * does not have is refused with the ids nearest, as is a new wall two lines name, so nothing is
 * dropped unseen. Whether the pair makes sense (the old wall demolished, the new one new) is the
 * plan check's to say (`wall/replaces`, `wall/replaces-standing`), so the text holds what the plan
 * holds.
 *
 * The two walls of a pair stand in different states of the work, the old one before it and the
 * new one after, so a phased text leaves these lines out of both states and sets them on the one
 * plan the two make (`phases.ts`); a text with no phase word sets them once it is written.
 *
 * A text that writes no replace line, written over a plan file whose walls state some, keeps each
 * on the wall of that id (`keptReplaces`).
 *
 * Pure: words in, each wall's `replaces` out; a plan in, its lines out.
 */
import type { FloorPlan, Wall } from '../types/floorplan'
import { likelyMeant } from '../types/nearest'
import { english, said, type Said } from '../messages/say'
import { quotedWordsOf, RoomsStop } from './words'

/** The first word of the lines this file reads. */
export const REPLACE_LINE_WORDS: readonly string[] = ['replace']

/** A replace line's form, as its refusals show it. */
export const REPLACE_LINE_FORM = 'replace <old wall> with <new wall>'

const stop = (code: string, at: number, sentence: Said): never => {
  throw new RoomsStop(code, english(sentence), at > 0 ? at : null)
}

/** One replace line read: the wall taken down and the new wall that takes its place, by id. */
export interface ReplaceLine {
  readonly old: string
  readonly wall: string
}

/** One replace line read, `replace` first. Refused with its form. */
export function replaceOfLine(line: string, at = 0): ReplaceLine {
  const words = quotedWordsOf(line, at, true)
  if (words.length !== 4 || words[0]!.text !== 'replace' || words[2]!.quoted || words[2]!.text !== 'with' || words[1]!.text === words[3]!.text) {
    return stop('rooms/syntax', at, said('rooms.replace.usage', { line: at, form: REPLACE_LINE_FORM }))
  }
  return { old: words[1]!.text, wall: words[3]!.text }
}

// ---------------------------------------------------------------------------------------------
// Read back

/** A wall id as the line writes it: bare, or in quotes when bare it would read as more than one word. */
const quoted = (text: string): string => (text.includes('"') ? `'${text}'` : `"${text}"`)
const idWord = (id: string): string => (id === '' || /[\s"'#]|,$/.test(id) ? quoted(id) : id)

/** The walls that state the wall they replace, as rooms text writes them: a line each, in the plan's order. */
export function replaceLines(plan: Pick<FloorPlan, 'walls'>): string[] {
  return plan.walls.flatMap((w) => (w.replaces === undefined ? [] : [`replace ${idWord(w.replaces)} with ${idWord(w.id)}`]))
}

/** Whether any wall of a plan states the wall it replaces. */
export const hasReplaces = (plan: Pick<FloorPlan, 'walls'>): boolean => plan.walls.some((w) => w.replaces !== undefined)

/** The plan with no wall stating the wall it replaces: what a text that writes no replace line holds of it. */
export function withoutReplaces<T extends Pick<FloorPlan, 'walls'>>(plan: T): T {
  return { ...plan, walls: plan.walls.map((w) => (w.replaces === undefined ? w : (Object.fromEntries(Object.entries(w).filter(([key]) => key !== 'replaces')) as Wall))) }
}

/**
 * A plan written from rooms text that writes no replace line, over a file whose walls state some:
 * each wall the text writes with the id of one that stated a `replaces` states it again. The plan
 * as it is when the text writes a replace line or the file states none.
 */
export function keptReplaces<T extends Pick<FloorPlan, 'walls'>>(before: Pick<FloorPlan, 'walls'>, plan: T): T {
  if (hasReplaces(plan) || !hasReplaces(before)) return plan
  const replaced = new Map(before.walls.flatMap((w) => (w.replaces === undefined ? [] : [[w.id, w.replaces] as const])))
  return { ...plan, walls: plan.walls.map((w) => (replaced.has(w.id) ? { ...w, replaces: replaced.get(w.id)! } : w)) }
}

// ---------------------------------------------------------------------------------------------
// The replace lines of one text

/** A note on the lines, as the compiler records its others. */
export interface ReplaceNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

/** The replace lines of one rooms text, set on the plan's walls once it is written (`finish`). */
export class ReplaceLines {
  private readonly entries: Array<ReplaceLine & { readonly line: number }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  /** A replace line, as written (its words with their quotes). */
  read(text: string, at: number): void {
    this.entries.push({ ...replaceOfLine(text, at), line: at })
  }

  /**
   * Each new wall a line names given the wall it replaces; a problem for each wall the plan does
   * not have, and for a new wall two lines name.
   */
  finish(plan: { walls: Array<{ id: string; replaces?: string }> }): ReplaceNote[] {
    const problems: ReplaceNote[] = []
    const walls = new Map(plan.walls.map((w) => [w.id, w]))
    const known = [...walls.keys()]
    const given = new Map<string, number>()
    for (const entry of this.entries) {
      const missing = [entry.old, entry.wall].find((id) => !walls.has(id))
      if (missing !== undefined) {
        const nearest = likelyMeant(missing, known)
        const values = { line: entry.line, wall: missing }
        problems.push({ code: 'rooms/syntax', line: entry.line, message: english(nearest === null ? said('rooms.replace.noWall', values) : said('rooms.replace.noWall.nearest', { ...values, nearest })) })
        continue
      }
      const first = given.get(entry.wall)
      if (first !== undefined) {
        problems.push({ code: 'rooms/syntax', line: entry.line, message: english(said('rooms.replace.twice', { line: entry.line, wall: entry.wall, first })) })
        continue
      }
      given.set(entry.wall, entry.line)
      walls.get(entry.wall)!.replaces = entry.old
    }
    return problems
  }
}
