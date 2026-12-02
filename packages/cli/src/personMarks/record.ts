/**
 * CMD-133: the marks the person draws on the preview, kept beside the plan and never in it.
 *
 * A mark is the person's wish about a place rather than a part: a rough area, a line, an arrow
 * or a note pinned to the drawing ("bigger here", "door here?"). The page draws it
 * (`grid_preview_sync`'s `mark`), the agent reads, answers and clears it (`grid_marks`), and the
 * plan file is never written, so the agent stays the plan's only writer. The file is
 * `<plan>.marks.json` beside the plan, read and written only through `fs/projectFiles.ts`:
 *
 *   {
 *     "version": "1",
 *     "revision": 4,
 *     "next": 3,
 *     "marks": [
 *       { "id": "m2", "shape": "note", "floor": "ground", "points": [[2.1, 3.4]],
 *         "text": "door here?", "at": "2026-12-02T10:00:00.000Z",
 *         "room": "kitchen", "rooms": ["kitchen"], "parts": [{ "id": "w3", "kind": "wall" }],
 *         "answer": null }
 *     ]
 *   }
 *
 * `next` is the number the next mark's id takes, so an id cleared is never given again. Points
 * are plan metres, y up. What a mark touches is worked out once, when it is drawn (`touches.ts`).
 * A file that cannot be read is taken as empty and said to be, as the preview record is.
 */
import path from 'path'
import { planIdText } from '@ongrid/floorplan/types/floorplan'
import { PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { askOf, type MoveAsk } from './ask'

export const MARKS_SUFFIX = '.marks.json'
/** The largest marks file Grid reads. */
export const MARKS_FILE_MAX_BYTES = 2 * 1024 * 1024
/** The most marks kept at once: the agent clears the ones it has acted on. */
export const MARKS_MAX = 200
/** The most points one mark holds: a rough area drawn by hand is far less. */
export const MARK_POINTS_MAX = 400
/** The longest words a mark or an answer keeps, in characters. */
export const MARK_TEXT_MAX = 200
/** The farthest from the plan's origin a point may lie, in metres: a point past it is a slip of the pointer. */
const COORDINATE_MAX = 1e6
/** The most parts a mark lists as touched; an area over the whole floor says how many more. */
export const MARK_PARTS_MAX = 60

export const MARK_SHAPES = ['area', 'line', 'arrow', 'note'] as const
export type MarkShape = (typeof MARK_SHAPES)[number]

export interface TouchedPart {
  readonly id: string
  readonly kind: string
}

export interface PersonMark {
  readonly id: string
  readonly shape: MarkShape
  readonly floor: string
  /** Plan metres, y up: an area's outline, a line's or an arrow's run (the arrow points at the last), a note's one point. */
  readonly points: ReadonlyArray<readonly [number, number]>
  readonly text: string | null
  /** When the person drew it, as an ISO time. */
  readonly at: string
  /** The room it is about: the one holding the note, the arrow's head, or the middle of the line or area; else the first it touches. */
  readonly room: string | null
  readonly rooms: readonly string[]
  readonly parts: readonly TouchedPart[]
  /** How many more parts it touches than `parts` lists. */
  readonly more: number
  /** The agent's answer, shown under the mark on the page. */
  readonly answer: string | null
  /** CMD-134: a drag with the Move pen, an arrow carrying a request to move a part; absent on any other mark. */
  readonly ask?: MoveAsk
}

export interface MarksRecord {
  readonly version: '1'
  readonly revision: number
  readonly next: number
  readonly marks: readonly PersonMark[]
}

export const EMPTY_MARKS: MarksRecord = { version: '1', revision: 0, next: 1, marks: [] }

export interface MarksRead {
  /** The file, relative to the project folder. */
  readonly file: string
  readonly record: MarksRecord
  /** Why the file was taken as empty, or null. Never quotes the file. */
  readonly problem: string | null
}

/** A refusal of a mark the page sent, in one line. */
export class MarkRefused extends Error {}

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

/** Words as a mark keeps them: no control characters, trimmed, cut to `MARK_TEXT_MAX`; null when none are left. */
export function markWords(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, MARK_TEXT_MAX) || null
}

/** The marks file of a plan file: beside it, its name without `.json` and `.marks.json` after. */
export function marksFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${MARKS_SUFFIX}`)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const round = (n: number): number => Math.round(n * 1000) / 1000

/** A point as `[x, y]` in metres, or null. */
function pointOf(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null
  const [x, y] = value as unknown[]
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= COORDINATE_MAX
  return ok(x) && ok(y) ? [round(x), round(y)] : null
}

/** How many points each shape takes, at least. */
const LEAST: Readonly<Record<MarkShape, number>> = { area: 3, line: 2, arrow: 2, note: 1 }

/**
 * A shape and its points as the page sent them, checked: the shape one of `MARK_SHAPES`, the
 * points `[x, y]` in metres, as many as the shape takes (a note one), at most `MARK_POINTS_MAX`.
 * Points that repeat the one before are dropped. Throws `MarkRefused`.
 */
export function shapeOf(shape: unknown, points: unknown): { shape: MarkShape; points: Array<[number, number]> } {
  if (!(MARK_SHAPES as readonly unknown[]).includes(shape)) throw new MarkRefused(`A mark's shape is one of ${MARK_SHAPES.join(', ')}.`)
  const kind = shape as MarkShape
  if (!Array.isArray(points) || points.length > MARK_POINTS_MAX) throw new MarkRefused(`A mark's points are a list of at most ${MARK_POINTS_MAX} [x, y] pairs in metres.`)
  const read = points.map(pointOf)
  if (read.some((p) => p === null)) throw new MarkRefused(`Each point of a mark is [x, y] in metres, each a number within ${COORDINATE_MAX} of the plan's origin.`)
  const kept = (read as Array<[number, number]>).filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1])
  const used = kind === 'note' ? kept.slice(0, 1) : kept
  if (used.length < LEAST[kind]) throw new MarkRefused(`A mark drawn as ${kind === 'area' ? 'an area' : `a ${kind}`} takes at least ${LEAST[kind]} different point${LEAST[kind] === 1 ? '' : 's'}.`)
  return { shape: kind, points: used }
}

/** One mark as read from the file, or null when it has not the shape it should. */
function markOf(raw: unknown): PersonMark | null {
  if (!isObject(raw) || typeof raw['id'] !== 'string' || !/^m[1-9][0-9]*$/.test(raw['id']) || !planIdText(raw['floor'])) return null
  let shaped: ReturnType<typeof shapeOf>
  try {
    shaped = shapeOf(raw['shape'], raw['points'])
  } catch {
    return null
  }
  const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => planIdText(id)) : [])
  const parts = Array.isArray(raw['parts']) ? raw['parts'].filter((p): p is TouchedPart => isObject(p) && planIdText(p['id']) && typeof p['kind'] === 'string').map((p) => ({ id: p.id, kind: p.kind })) : []
  const more = raw['more']
  // CMD-134: a request read only on an arrow, and dropped when it has not the shape it should.
  const ask = shaped.shape === 'arrow' ? askOf(raw['ask']) : null
  return {
    id: raw['id'],
    ...shaped,
    floor: raw['floor'] as string,
    text: markWords(raw['text']),
    at: typeof raw['at'] === 'string' && !Number.isNaN(Date.parse(raw['at'])) ? raw['at'] : new Date(0).toISOString(),
    room: planIdText(raw['room']) ? (raw['room'] as string) : null,
    rooms: ids(raw['rooms']),
    parts: parts.slice(0, MARK_PARTS_MAX),
    more: typeof more === 'number' && Number.isSafeInteger(more) && more > 0 ? more : 0,
    answer: markWords(raw['answer']),
    ...(ask !== null ? { ask } : {}),
  }
}

/** The record's fields, each kept only when it has the shape it should. */
export function marksOf(raw: unknown): MarksRecord {
  if (!isObject(raw)) return EMPTY_MARKS
  const revision = raw['revision']
  const marks = (Array.isArray(raw['marks']) ? raw['marks'].map(markOf).filter((m): m is PersonMark => m !== null) : [])
    .filter((mark, at, all) => all.findIndex((other) => other.id === mark.id) === at)
    .slice(0, MARKS_MAX)
  const highest = marks.reduce((most, mark) => Math.max(most, Number(mark.id.slice(1))), 0)
  const next = raw['next']
  return {
    version: '1',
    revision: typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0 ? revision : 0,
    next: Math.max(typeof next === 'number' && Number.isSafeInteger(next) && next > 0 ? next : 1, highest + 1),
    marks,
  }
}

/** Reads a plan's marks; an absent file is no marks. */
export function readMarks(project: Project, planFile: string): MarksRead {
  const file = marksFileOf(planFile)
  const shown = path.basename(file)
  // A path the project refuses is refused here, before anything is read.
  const relative = project.relative(project.resolve(file))
  const empty = (problem: string | null): MarksRead => ({ file: relative, record: EMPTY_MARKS, problem })
  let text: string
  try {
    text = project.readText(file, MARKS_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    if (error instanceof TextNotDecoded) return empty(`${shown} could not be read as text`)
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return empty(null)
    if (code === 'EISDIR') return empty(`${shown} is a folder, not a marks file`)
    if (code === 'EFBIG') return empty(`${shown} is larger than ${MARKS_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a marks file`)
    if (code === 'EACCES' || code === 'EPERM') return empty(`${shown} can't be read: permission denied`)
    throw error
  }
  try {
    return { file: relative, record: marksOf(JSON.parse(text)), problem: null }
  } catch {
    // The parser's message quotes the text around the fault.
    return empty(`${shown} is not JSON`)
  }
}

/** Writes the marks given, one revision higher than the record they were read as. */
export function writeMarks(project: Project, planFile: string, read: MarksRead, marks: readonly PersonMark[], next = read.record.next): MarksRecord {
  const record: MarksRecord = { version: '1', revision: read.record.revision + 1, next, marks }
  project.writeFile(marksFileOf(planFile), `${JSON.stringify(record, null, 2)}\n`)
  return record
}
