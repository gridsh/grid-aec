/**
 * CMD-118: review notes, numbered, beside the plan.
 *
 * Agents and people reviewing one plan keep their notes in a file of its own beside it,
 * `<plan>.review.json` (`plan.review.json` beside `plan.json`), read and written only through
 * `fs/projectFiles.ts`. The plan knows nothing of it, and no export, sheet or drawing reads it:
 * who raised a note is a name the person or agent gave, and it stays beside the plan.
 *
 *   {
 *     "version": "1",
 *     "notes": [
 *       {
 *         "number": 1,
 *         "text": "The hall is too narrow for a wheelchair to turn",
 *         "by": "reviewer-2",
 *         "at": "2026-12-02T10:00:00.000Z",
 *         "status": "open",
 *         "about": ["hall"],
 *         "parts": [{ "kind": "room", "id": "hall", "hash": "…" }, { "kind": "wall", "id": "spine", "hash": "…" }],
 *         "raisedAt": { "revision": "3f9a0c12be47", "marker": "start", "change": 4 },
 *         "thread": [{ "by": "lead", "at": "…", "text": "Widened to 1.2 m", "status": "answered" }]
 *       }
 *     ]
 *   }
 *
 * A note is numbered from 1, in the order raised, and a number is never given twice: the next is
 * one more than the highest the file has held (`next`). It is about the parts it names by id
 * (`about`), each hashed with what it rests on as the seen marks hash a note's parts
 * (`seen/marks.ts` `partsOf`: a room with its outline walls, an opening with its wall), so a
 * listing says which of them changed since. `raisedAt` is the plan's revision then
 * (`edit/revision.ts`), the start marker it was raised at (`versions/markers.ts`) and the change
 * in the plan's log that made that revision (`versions/history.ts`), each left out when there is
 * none. A reply or a new status is added to the note's `thread` with who and when; the note's own
 * text and who raised it never change.
 *
 * Every write holds the plan file's lock (`withPlanLock`), so two agents raising notes at once
 * each get a number and neither note is lost. A file that is there and can't be read is refused,
 * never replaced: it may hold notes.
 */
import path from 'path'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { partsOf, reasonProblem, type MarkedPart, type SeenSource } from '../seen/marks'
import { revisionOfText, withPlanLock } from '../edit/revision'
import { readMarkers, findMarker } from '../versions/markers'
import { readHistory } from '../versions/history'

/** What the file name adds to the plan's name. */
export const REVIEW_SUFFIX = '.review.json'
/** The largest review file Grid reads. */
export const REVIEW_FILE_MAX_BYTES = 16 * 1024 * 1024
/** The most notes a file holds. */
export const NOTES_MAX = 10_000
/** The most replies and status steps one note keeps. */
export const THREAD_MAX = 200
/** The longest note or reply: a paragraph. */
export const TEXT_MAX = 2000
/** The longest name given for who raised or answered a note: a name's limit in a plan (MSG-9). */
export const BY_MAX = 120
/** The most parts one note names. */
export const ABOUT_MAX = 50

export const STATUSES = ['open', 'answered', 'closed'] as const
export type Status = (typeof STATUSES)[number]

/** Why a review file or a note was refused. One line, and it never repeats a note's text or a name. */
export class ReviewRefused extends Error {
  override readonly name = 'ReviewRefused'
}

/** The version of the plan a note was raised at. */
export interface RaisedAt {
  /** The plan file's revision. */
  readonly revision: string
  /** The start marker named, or the newest one set at this revision. */
  readonly marker?: string
  /** The change in the plan's log that made this revision. */
  readonly change?: number
}

/** A reply, a new status, or both, with who gave it and when. */
export interface ThreadStep {
  readonly by: string
  readonly at: string
  readonly text?: string
  readonly status?: Status
}

export interface ReviewNote {
  readonly number: number
  readonly text: string
  /** Who raised it: the name or role given, never one Grid works out. */
  readonly by: string
  readonly at: string
  readonly status: Status
  /** The ids of the parts it is about, as named. */
  readonly about: readonly string[]
  /** Those parts and what they rest on, with a hash of each when it was raised. */
  readonly parts: readonly MarkedPart[]
  readonly raisedAt: RaisedAt
  readonly thread: readonly ThreadStep[]
}

export interface ReviewFile {
  readonly version: '1'
  /** The number the next note takes. */
  readonly next: number
  readonly notes: readonly ReviewNote[]
}

/** The review file of a plan file: beside it, its name without `.json` and `.review.json` after. */
export function reviewFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${REVIEW_SUFFIX}`)
}

// ---------------------------------------------------------------------------------------------
// Reading the file

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bad(where: string, why: string): ReviewRefused {
  return new ReviewRefused(`${where} ${why}`)
}

function textOf(value: unknown, where: string, max: number): string {
  if (typeof value !== 'string') throw bad(where, 'is not text')
  const problem = reasonProblem(value, max)
  if (problem !== null) throw bad(where, problem)
  return value
}

function statusOf(value: unknown, where: string): Status {
  if (typeof value !== 'string' || !(STATUSES as readonly string[]).includes(value)) throw bad(where, `is not one of ${STATUSES.join(', ')}`)
  return value as Status
}

function whenOf(value: unknown, where: string): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw bad(where, 'is not a date and time')
  return value
}

function partOf(value: unknown, where: string): MarkedPart {
  if (!isObject(value) || typeof value['kind'] !== 'string' || typeof value['id'] !== 'string' || typeof value['hash'] !== 'string') throw bad(where, 'is not a part with kind, id and hash')
  return { kind: value['kind'] as MarkedPart['kind'], id: value['id'], hash: value['hash'] }
}

function raisedAtOf(value: unknown, where: string): RaisedAt {
  if (!isObject(value) || typeof value['revision'] !== 'string') throw bad(where, 'has no revision')
  const marker = value['marker']
  const change = value['change']
  if (marker !== undefined && typeof marker !== 'string') throw bad(`${where}.marker`, 'is not text')
  if (change !== undefined && (typeof change !== 'number' || !Number.isInteger(change) || change < 1)) throw bad(`${where}.change`, 'is not a change number')
  return { revision: value['revision'], ...(marker === undefined ? {} : { marker }), ...(change === undefined ? {} : { change }) }
}

function stepOf(value: unknown, where: string): ThreadStep {
  if (!isObject(value)) throw bad(where, 'is not an object')
  const text = value['text'] === undefined ? undefined : textOf(value['text'], `${where}.text`, TEXT_MAX)
  const status = value['status'] === undefined ? undefined : statusOf(value['status'], `${where}.status`)
  if (text === undefined && status === undefined) throw bad(where, 'has neither text nor status')
  return { by: textOf(value['by'], `${where}.by`, BY_MAX), at: whenOf(value['at'], `${where}.at`), ...(text === undefined ? {} : { text }), ...(status === undefined ? {} : { status }) }
}

function noteOf(value: unknown, i: number): ReviewNote {
  const where = `notes[${i}]`
  if (!isObject(value)) throw bad(where, 'is not an object')
  const number = value['number']
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 1) throw bad(`${where}.number`, 'is not a whole number from 1')
  const about = value['about']
  const parts = value['parts']
  const thread = value['thread']
  if (!Array.isArray(about) || about.length > ABOUT_MAX || !about.every((id) => typeof id === 'string')) throw bad(`${where}.about`, 'is not a list of ids')
  if (!Array.isArray(parts)) throw bad(`${where}.parts`, 'is not a list')
  if (!Array.isArray(thread) || thread.length > THREAD_MAX) throw bad(`${where}.thread`, `is not a list of at most ${THREAD_MAX}`)
  return {
    number,
    text: textOf(value['text'], `${where}.text`, TEXT_MAX),
    by: textOf(value['by'], `${where}.by`, BY_MAX),
    at: whenOf(value['at'], `${where}.at`),
    status: statusOf(value['status'], `${where}.status`),
    about: about as string[],
    parts: parts.map((p, j) => partOf(p, `${where}.parts[${j}]`)),
    raisedAt: raisedAtOf(value['raisedAt'], `${where}.raisedAt`),
    thread: thread.map((s, j) => stepOf(s, `${where}.thread[${j}]`)),
  }
}

/** A review file as read from JSON. Throws `ReviewRefused` naming the first thing wrong. */
export function parseReview(raw: unknown): ReviewFile {
  if (!isObject(raw)) throw new ReviewRefused('it is not a JSON object')
  if (raw['version'] !== '1') throw new ReviewRefused('its version is not "1"')
  const list = raw['notes']
  if (!Array.isArray(list) || list.length > NOTES_MAX) throw new ReviewRefused(`notes is not a list of at most ${NOTES_MAX}`)
  const notes = list.map(noteOf)
  const numbers = new Set<number>()
  for (const note of notes) {
    if (numbers.has(note.number)) throw new ReviewRefused(`it holds note ${note.number} twice`)
    numbers.add(note.number)
  }
  const highest = Math.max(0, ...numbers)
  const next = raw['next']
  if (next !== undefined && (typeof next !== 'number' || !Number.isInteger(next) || next < 1)) throw new ReviewRefused('next is not a whole number from 1')
  return { version: '1', next: Math.max(highest + 1, (next as number | undefined) ?? 1), notes }
}

/** The review file as read: its path in the project and its notes. */
export interface ReviewRead {
  /** The review file, relative to the project folder. */
  readonly file: string
  readonly review: ReviewFile
}

const EMPTY: ReviewFile = { version: '1', next: 1, notes: [] }

/**
 * Reads the review file beside `planFile`, inside the project. No file is no notes. A file that
 * can't be read is refused by name, so it is never written over. A path the project refuses
 * throws `PathRefused`.
 */
export function readReview(project: Project, planFile: string): ReviewRead {
  const file = reviewFileOf(planFile)
  const shown = path.basename(file)
  const relative = project.relative(project.resolve(file))
  let text: string
  try {
    text = project.readText(file, REVIEW_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    if (error instanceof TextNotDecoded) throw new ReviewRefused(`${shown} can't be read: ${error.message.replace(/\s+/g, ' ').trim()}`)
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return { file: relative, review: EMPTY }
    if (code === 'EISDIR') throw new ReviewRefused(`${shown} is a folder, not a review file.`)
    if (code === 'EFBIG') throw new ReviewRefused(`${shown} is larger than ${REVIEW_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a review file.`)
    if (code === 'EACCES' || code === 'EPERM') throw new ReviewRefused(`${shown} can't be read: permission denied.`)
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    // The parser's message quotes the text around the fault, and the text holds notes and names.
    throw new ReviewRefused(`${shown} is not JSON. Correct it, or take it out to start again.`)
  }
  try {
    return { file: relative, review: parseReview(raw) }
  } catch (error) {
    if (error instanceof ReviewRefused) throw new ReviewRefused(`${shown} is not a review file: ${error.message}. Correct it, or take it out to start again.`)
    throw error
  }
}

function writeReview(project: Project, planFile: string, review: ReviewFile): void {
  const file = reviewFileOf(planFile)
  try {
    project.writeFile(file, `${JSON.stringify(review, null, 2)}\n`)
  } catch (error) {
    if (error instanceof PathRefused) throw error
    const code = (error as NodeJS.ErrnoException).code
    throw new ReviewRefused(`Can't write ${path.basename(file)}${code === 'EACCES' || code === 'EPERM' ? ': permission denied' : code === 'EISDIR' ? ': it is a folder' : ''}.`)
  }
}

// ---------------------------------------------------------------------------------------------
// Raising and answering

/** Every id the plan holds, in any list of parts: walls, rooms, openings, floors and the rest. */
export function planIds(plan: FloorPlan): Set<string> {
  const ids = new Set<string>()
  for (const value of Object.values(plan as unknown as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue
    for (const entry of value) if (isObject(entry) && typeof entry['id'] === 'string') ids.add(entry['id'])
  }
  for (const wall of plan.walls) if (typeof wall.floor === 'string') ids.add(wall.floor)
  return ids
}

/** The plan a note is raised on: as read, its file's text, and its file. */
export interface ReviewedPlan {
  readonly plan: FloorPlan
  /** The plan file's text as it is on disk. */
  readonly text: string
}

function source(reviewed: ReviewedPlan): SeenSource {
  return { plan: reviewed.plan, text: reviewed.text }
}

/** The parts a note about these ids rests on, hashed now. None for a note about the whole plan. */
function partsAbout(reviewed: ReviewedPlan, about: readonly string[]): MarkedPart[] {
  if (about.length === 0) return []
  return partsOf(source(reviewed), { thing: { kind: 'plan', id: '' }, also: [...about] })
}

/** Where a note is raised: the revision, the marker named or set at it, and the change that made it. */
export function raisedAtNow(project: Project, planFile: string, text: string, marker?: string): RaisedAt {
  const revision = revisionOfText(text)
  let named = marker
  if (named !== undefined) findMarker(project, planFile, named)
  else {
    // The newest marker set at this revision, when there is one: a marker that can't be read is no marker.
    let markers: ReturnType<typeof readMarkers> = []
    try {
      markers = readMarkers(project, planFile)
    } catch {
      markers = []
    }
    named = [...markers].reverse().find((m) => revisionOfText(m.text) === revision)?.name
  }
  let change: number | undefined
  try {
    change = [...readHistory(project, planFile)].reverse().find((entry) => entry.after === revision)?.seq
  } catch {
    change = undefined
  }
  return { revision, ...(named === undefined ? {} : { marker: named }), ...(change === undefined ? {} : { change }) }
}

export interface RaiseRequest {
  readonly text: string
  readonly by: string
  readonly about: readonly string[]
  /** The start marker the note is raised at; the newest set at this revision when left out. */
  readonly marker?: string
  /** When; now when left out. */
  readonly at?: string
}

function checkText(value: string, what: string, max: number): void {
  const problem = reasonProblem(value, max)
  if (problem !== null) throw new ReviewRefused(`${what} ${problem}.`)
}

/** Raises a new note and writes the file. The ids in `about` must be the plan's: the caller checks them. */
export function raiseNote(project: Project, planFile: string, reviewed: ReviewedPlan, request: RaiseRequest): { readonly file: string; readonly note: ReviewNote } {
  checkText(request.text, 'The note', TEXT_MAX)
  checkText(request.by, 'Who raised it', BY_MAX)
  if (request.about.length > ABOUT_MAX) throw new ReviewRefused(`A note names at most ${ABOUT_MAX} parts.`)
  const raisedAt = raisedAtNow(project, planFile, reviewed.text, request.marker)
  return withPlanLock(project, planFile, () => {
    const read = readReview(project, planFile)
    if (read.review.notes.length >= NOTES_MAX) throw new ReviewRefused(`${path.basename(reviewFileOf(planFile))} holds ${NOTES_MAX} notes, the most it keeps.`)
    const note: ReviewNote = {
      number: read.review.next,
      text: request.text,
      by: request.by,
      at: request.at ?? new Date().toISOString(),
      status: 'open',
      about: [...new Set(request.about)],
      parts: partsAbout(reviewed, [...new Set(request.about)]),
      raisedAt,
      thread: [],
    }
    writeReview(project, planFile, { version: '1', next: note.number + 1, notes: [...read.review.notes, note] })
    return { file: read.file, note }
  })
}

export interface AnswerRequest {
  readonly number: number
  readonly by: string
  readonly text?: string
  readonly status?: Status
  readonly at?: string
}

/** Adds a reply, a new status or both to a note's thread, and writes the file. */
export function answerNote(project: Project, planFile: string, request: AnswerRequest): { readonly file: string; readonly note: ReviewNote } {
  checkText(request.by, 'Who answered', BY_MAX)
  if (request.text !== undefined) checkText(request.text, 'The reply', TEXT_MAX)
  if (request.text === undefined && request.status === undefined) throw new ReviewRefused('Give a reply, a status, or both.')
  return withPlanLock(project, planFile, () => {
    const read = readReview(project, planFile)
    const found = read.review.notes.find((n) => n.number === request.number)
    if (found === undefined) {
      const numbers = read.review.notes.map((n) => n.number)
      throw new ReviewRefused(numbers.length === 0 ? `There is no note ${request.number}: the plan has no review notes yet.` : `There is no note ${request.number}: the notes are numbered ${numbers[0]} to ${numbers[numbers.length - 1]}.`)
    }
    if (found.thread.length >= THREAD_MAX) throw new ReviewRefused(`Note ${request.number} holds ${THREAD_MAX} replies, the most a note keeps: raise a new note.`)
    const step: ThreadStep = {
      by: request.by,
      at: request.at ?? new Date().toISOString(),
      ...(request.text === undefined ? {} : { text: request.text }),
      ...(request.status === undefined ? {} : { status: request.status }),
    }
    const note: ReviewNote = { ...found, status: request.status ?? found.status, thread: [...found.thread, step] }
    writeReview(project, planFile, { ...read.review, notes: read.review.notes.map((n) => (n === found ? note : n)) })
    return { file: read.file, note }
  })
}

// ---------------------------------------------------------------------------------------------
// How a note stands against the plan now

export interface NoteState {
  readonly note: ReviewNote
  /** Whether the plan file has changed since the note was raised. */
  readonly planChanged: boolean
  /** The parts the note rests on that changed since, as `kind id`. */
  readonly changed: readonly MarkedPart[]
  /** The ids the note names that the plan no longer has. */
  readonly gone: readonly string[]
}

/** Each note against the plan as it is now. */
export function noteStates(reviewed: ReviewedPlan, notes: readonly ReviewNote[]): NoteState[] {
  const revision = revisionOfText(reviewed.text)
  const ids = planIds(reviewed.plan)
  return notes.map((note) => {
    const now = partsAbout(reviewed, note.about)
    const nowByKey = new Map(now.map((p) => [`${p.kind}\u0000${p.id}`, p.hash]))
    const changed = note.parts.filter((p) => nowByKey.get(`${p.kind}\u0000${p.id}`) !== p.hash)
    return { note, planChanged: revision !== note.raisedAt.revision, changed, gone: note.about.filter((id) => !ids.has(id)) }
  })
}
