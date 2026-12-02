/**
 * WRT-110: `grid_write_rooms mode=append|patch` and `grid_describe as=rooms floor=|room=`. The
 * lines given are merged into the plan's rooms text as the read-back gives it (`patchRoomsText`),
 * and the text merged is written as any rooms text is, so it is checked whole, refused whole and
 * stamped whole; a floor or a room is read back as the part of that text (`roomsTextPart`).
 */
import { patchRoomsText, PATCH_MODES, RoomsStop, roomsTextFloors, roomsTextPart, type PatchedText, type PatchMode } from '@ongrid/floorplan/rooms'
import { joined, say, type Language } from '@ongrid/floorplan/messages'
import { describeRooms } from '../command/describe'
import { spokenPlan } from '../command/language'
import type { LoadedPlan } from '../command/plan'
import { listSchema, NULLABLE_STRING, objectSchema, STRING, ToolRefusal, type ArgSpec } from './toolkit'

/** The answer lists at most this many lines changed or added. */
const STEPS_SHOWN = 20

export const PATCH_MODE_ARG: ArgSpec = {
  type: 'string',
  enum: [...PATCH_MODES],
  description: 'With rooms or roomsFile: append adds the lines given to the plan\'s rooms text, refusing one that names a part already there; patch adds them and puts each line that names a part already there (a room, a door by its id, a place by its label, a unit whole) in place of that part\'s line. Every line not given is kept as it stands, so the text given is only the lines new or changed (grid_describe as=rooms floor= or room= reads them). A new line goes at the end of the floor its floor line names, else of the floor whose rooms it names. The whole plan is the text when left out.',
  examples: ['patch', 'append'],
}

const STEP = objectSchema({ line: STRING, key: NULLABLE_STRING, floor: NULLABLE_STRING })

export const PATCH_OUTPUT = {
  type: ['object', 'null'],
  description: 'WRT-110: with mode, what the lines given did: each line that changed a line of the plan\'s rooms text, each added (with its floor), and how many were given as they were. Null without mode.',
  properties: { mode: { type: 'string', description: 'append or patch, as the call gave it.' }, replaced: listSchema(STEP), added: listSchema(STEP), same: { type: 'number', description: 'The lines given that were the same as the plan\'s, word for word. A count.' } },
  required: ['mode', 'replaced', 'added', 'same'],
} as const

/** The plan's rooms text as the read-back gives it, without the label line, or '' with no plan. */
export function currentRoomsText(loaded: LoadedPlan | null): string {
  if (loaded === null) return ''
  const label = `# ${say('en', 'label')}`
  return describeRooms(spokenPlan(loaded, 'en'), { language: 'en' })
    .split('\n')
    .filter((line, i) => !(i === 0 && line === label))
    .join('\n')
}

/** The lines given merged into the plan's rooms text, or a refusal naming the line. */
export function patchedRooms(loaded: LoadedPlan | null, given: string, mode: PatchMode): PatchedText {
  try {
    return patchRoomsText(currentRoomsText(loaded), given, mode)
  } catch (error) {
    if (error instanceof RoomsStop) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/** What the lines given did, in the answer's lines. */
export function patchLines(done: PatchedText, mode: PatchMode, language: Language): string[] {
  const lines = [say(language, 'rooms.patch.done', { mode, replaced: done.replaced.length, added: done.added.length, same: done.same })]
  const steps = [
    ...done.replaced.map((s) => say(language, 'rooms.patch.changed', { line: s.line })),
    ...done.added.map((s) => (s.floor === null ? say(language, 'rooms.patch.addedNoFloor', { line: s.line }) : say(language, 'rooms.patch.added', { floor: s.floor, line: s.line }))),
  ]
  return [...lines, ...steps.slice(0, STEPS_SHOWN), ...(steps.length > STEPS_SHOWN ? [say(language, 'tool.budget.alike', { n: steps.length - STEPS_SHOWN })] : [])]
}

/** A refusal of the text merged, with where the lines given stand in it. */
export function patchWhere(done: PatchedText, message: string, language: Language): string {
  const lines = done.at.filter((n) => n > 0)
  if (lines.length === 0) return message
  return `${message}\n${say(language, 'rooms.patch.where', { lines: joined(lines.slice(0, 30).map(String), 'join.comma', 'join.and') })}`
}

/** The answer's data with mode. */
export function patchData(done: PatchedText, mode: PatchMode): Record<string, unknown> {
  return { mode, replaced: done.replaced, added: done.added, same: done.same }
}

/** WRT-110: one floor or one room of the plan's rooms text, headed by what it is and how to give it back. */
export function roomsPart(text: string, part: { readonly floor?: string; readonly room?: string }, language: Language): string {
  let body: string
  try {
    body = roomsTextPart(text, part)
  } catch (error) {
    if (error instanceof RoomsStop) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
  const head = part.room !== undefined ? say(language, 'rooms.patch.part.room', { room: part.room }) : say(language, 'rooms.patch.part.floor', { floor: part.floor ?? '' })
  const [label, ...rest] = body.split('\n')
  // The label stays the first line: the answer's budget reads it there.
  return label?.startsWith('#') === true ? [label, `# ${head}`, ...rest].join('\n') : [`# ${head}`, body].join('\n')
}

/** The floors of the plan's rooms text, for the answer's data: each with its rooms and lines. */
export function roomsIndex(text: string): Array<{ floor: string | null; rooms: number; lines: number }> {
  return roomsTextFloors(text)
}

/** The index of a long rooms text as one comment line: its floors with their rooms and lines. */
export function roomsIndexLine(text: string, language: Language): string {
  const floors = roomsTextFloors(text).filter((f) => f.floor !== null)
  const each = floors.map((f) => say(language, 'rooms.patch.indexFloor', { floor: f.floor!, rooms: f.rooms, lines: f.lines }))
  return `# ${say(language, 'rooms.patch.index', { floors: joined(each, 'join.comma', 'join.and') })}`
}
