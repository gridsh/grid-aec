/**
 * SHT-64: the plan's record of review on a sheet, when asked for it (`--include`, `include`).
 *
 * - `revisions`: a revision block, one row per start marker beside the plan (`versions/markers.ts`),
 *   oldest first, lettered A, B, C: the day it was set, who set it and its summary (its note,
 *   else its name).
 * - `brief`: the brief's lines against the plan (`brief/lines.ts`), each met, missed, open or
 *   differing, by the rules every change's answer uses; never a score.
 * - `seen`: the check's notes set aside as seen (`seen/marks.ts`), each with who set it aside, the
 *   day and the reason, and how many seen before are new again.
 *
 * `readReview` reads the files through the project; `reviewBodies` turns what it read into the
 * pages and reads nothing. A file that can't be read is said in one line on its page: the sheet is
 * made either way. Who set a marker or marked a note is a name a person typed, kept beside the
 * plan: it goes on a sheet only when the sheet is asked for it.
 */
import type { Language } from '@ongrid/floorplan/messages'
import type { Project } from '../fs/projectFiles'
import type { LoadedPlan } from '../command/plan'
import { checkPlan, withSeen } from '../command/check'
import { readBrief } from '../brief/brief'
import { briefLines, type BriefLine, type BriefState } from '../brief/lines'
import { readSeen, type SeenMark } from '../seen/marks'
import { MarkerRefused, readMarkers, type Marker } from '../versions/markers'
import type { Body, SheetRow, Words } from './pages'

/** What a sheet may be asked to add, in the order its pages come. */
export const REVIEW_PARTS = ['revisions', 'brief', 'seen'] as const
export type ReviewPart = (typeof REVIEW_PARTS)[number]

/** The parts asked for, checked: each a known word, each once. Null names the first word that is not. */
export function reviewPartsOf(words: readonly string[]): { readonly parts: readonly ReviewPart[]; readonly unknown: string | null } {
  const unknown = words.find((word) => !(REVIEW_PARTS as readonly string[]).includes(word)) ?? null
  return { parts: REVIEW_PARTS.filter((part) => words.includes(part)), unknown }
}

/** One seen note as the sheet prints it: its number in the check, its words and its mark. */
export interface SeenNote {
  readonly number: number
  readonly message: string
  readonly mark: SeenMark
}

/** What `readReview` read, one entry for each part asked for. */
export interface SheetReview {
  readonly revisions?: { readonly markers: readonly Marker[]; readonly problem: string | null }
  readonly brief?: { readonly given: boolean; readonly lines: readonly BriefLine[]; readonly problem: string | null }
  readonly seen?: { readonly notes: readonly SeenNote[]; readonly back: number; readonly problem: string | null }
}

/** The letter of the revision at `index` from 0: A to Z, then AA, AB and on. */
export function revisionLetter(index: number): string {
  let n = index
  let letters = ''
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return letters
}

/** Reads the parts asked for from the files beside the plan, through the project. Never throws on a file. */
export function readReview(project: Project, planFile: string, loaded: LoadedPlan, parts: readonly ReviewPart[], language?: Language): SheetReview {
  const out: { -readonly [K in keyof SheetReview]: SheetReview[K] } = {}
  if (parts.includes('revisions')) {
    try {
      out.revisions = { markers: readMarkers(project, planFile), problem: null }
    } catch (error) {
      if (!(error instanceof MarkerRefused)) throw error
      out.revisions = { markers: [], problem: error.message.replace(/\.$/, '') }
    }
  }
  if (parts.includes('brief')) {
    const read = readBrief(project, planFile)
    out.brief = read.problem !== null
      ? { given: false, lines: [], problem: read.problem }
      : { given: read.brief !== null, lines: briefLines(loaded.plan, read.brief), problem: null }
  }
  if (parts.includes('seen')) {
    const check = withSeen(checkPlan(loaded, language === undefined ? {} : { language }), loaded, readSeen(project, planFile))
    const states = check.seen?.states ?? []
    const lines = check.result.lines
    const notes = states.flatMap((state, i): SeenNote[] => (state.state === 'seen' ? [{ number: i + 1, message: lines[i]!.message, mark: state.mark }] : []))
    out.seen = { notes, back: states.filter((state) => state.state === 'back').length, problem: check.seen?.problem ?? null }
  }
  return out
}

const STATE_KEYS = { met: 'sheet.review.state.met', missed: 'sheet.review.state.missed', open: 'sheet.review.state.open', differs: 'sheet.review.state.differs' } as const

/**
 * The pages of what was read, in `REVIEW_PARTS`' order: none for a part not asked for. `day`
 * writes a date as every page of the sheet writes it.
 */
export function reviewBodies(review: SheetReview, title: string, w: Words, day: (date: Date) => string): Body[] {
  const page = (pageTitle: string, heading: string, rows: readonly SheetRow[], total: SheetRow | null, note: string, notes: readonly string[]): Body => ({
    kind: 'summary', floor: null, topLine: `${title} / ${pageTitle}`, title: pageTitle, subtitle: null,
    paragraphs: [], figures: [], picture: null, notes: [...notes],
    table: { heading, rows, total, note },
  })
  const unread = (problem: string | null): string[] => (problem === null ? [] : [w.say('sheet.review.unread', { problem })])
  const bodies: Body[] = []

  if (review.revisions !== undefined) {
    const { markers, problem } = review.revisions
    const rows = markers.map((marker, i): SheetRow => {
      const values = { date: day(new Date(marker.at)), summary: marker.note ?? marker.name }
      return { name: revisionLetter(i), detail: marker.by === undefined ? w.say('sheet.review.revision.unsigned', values) : w.say('sheet.review.revision.row', { ...values, by: marker.by }), area: '' }
    })
    bodies.push(page(w.say('sheet.review.revisions'), w.say('sheet.review.revisions.heading'), rows, null, w.say('sheet.review.revisions.rule'), [
      ...unread(problem),
      ...(markers.length === 0 && problem === null ? [w.say('sheet.review.revisions.none')] : []),
    ]))
  }

  if (review.brief !== undefined) {
    const { given, lines, problem } = review.brief
    const count = (state: BriefState): number => lines.filter((line) => line.state === state).length
    const rows = lines.map((line): SheetRow => ({ name: w.say(STATE_KEYS[line.state]), detail: line.text, area: '' }))
    const total: SheetRow | null = lines.length === 0 ? null : {
      name: w.say('sheet.inAll'),
      detail: w.say('sheet.review.brief.counts', { met: count('met'), missed: count('missed'), open: count('open'), differs: count('differs') }),
      area: String(lines.length),
    }
    bodies.push(page(w.say('sheet.review.brief'), w.say('sheet.review.brief.heading'), rows, total, w.say('sheet.review.brief.rule'), [
      ...unread(problem),
      ...(problem !== null || given ? [] : [w.say(lines.length === 0 ? 'sheet.review.brief.empty' : 'sheet.review.brief.none')]),
    ]))
  }

  if (review.seen !== undefined) {
    const { notes, back, problem } = review.seen
    const rows = notes.map((note): SheetRow => ({
      name: `${note.number}. ${note.message}`,
      detail: w.say('report.seenBy', { by: note.mark.by, day: day(new Date(note.mark.at)), reason: note.mark.reason }),
      area: '',
    }))
    bodies.push(page(w.say('sheet.review.seen'), w.say('sheet.review.seen.heading'), rows, null, w.say('sheet.review.seen.rule'), [
      ...unread(problem),
      ...(notes.length === 0 && problem === null ? [w.say('sheet.review.seen.none')] : []),
      ...(back === 0 ? [] : [w.say(back === 1 ? 'sheet.review.seen.back.one' : 'sheet.review.seen.back.many', { count: back })]),
    ]))
  }
  return bodies
}
