/**
 * WRT-110: rooms text added to, or changed a line at a time, without the whole text sent again,
 * and a plan's rooms text read a floor or a room at a time.
 *
 * A plan's rooms text (as the read-back gives it) is read as statements: a line, or a unit from
 * its `unit` line to its `end`, each on the floor the `floor` line above it opens (none before the
 * first). A statement that names a part has a key: its first word and the part's id (`room
 * kitchen`; a door, window, opening or hatch share `opening <id>`; a place or repeat line its label
 * after `as`), a setting line its word (`walls`, `display`). The lines given are read the same
 * way and merged in, in order:
 *
 * - `append`: each line is added; one whose key the text already holds is refused, naming the line
 *   it would write over;
 * - `patch`: a line whose key the text holds replaces that statement where it stands; any other
 *   is added.
 *
 * A line is added at the end of its floor: the floor the `floor <id>` line before it names (a floor
 * the text has not is added after the last), else the one floor whose rooms it names, else the one
 * floor the text has. A `floor <id>` line alone only says the floor; written with more words it
 * changes that floor's line (`patch`). A `based on` line given stands in place of the text's own,
 * so a change made from a reading of another version is still refused as one. Comments and blank
 * lines given are left out.
 *
 * Pure: text in, text out, or a refusal naming the line.
 */
import { english, joined, said } from '../messages/say'
import { quotedWordsOf, RoomsStop } from './words'

/** How the lines given are merged in. */
export const PATCH_MODES = ['append', 'patch'] as const
export type PatchMode = (typeof PATCH_MODES)[number]

/** One statement of rooms text: its lines (a unit's are many), its key, and the floor it is on. */
interface Statement {
  lines: string[]
  readonly key: string | null
  readonly floor: string | null
  /** For a `floor` line: the floor it opens. */
  readonly opens?: string
  /** For a `based on` line. */
  readonly based?: true
}

/** One line given, and what became of it. */
export interface PatchStep {
  /** The first line of the statement as given. */
  readonly line: string
  readonly key: string | null
  /** The floor it is on; null before the first floor line, or in a text with none. */
  readonly floor: string | null
}

/** The text merged, and what each statement given did. */
export interface PatchedText {
  readonly text: string
  readonly replaced: readonly PatchStep[]
  readonly added: readonly PatchStep[]
  /** Statements given that are the same as the text's, word for word: left as they are. */
  readonly same: number
  /** Where each statement given stands in the text merged: its first line, from 1. */
  readonly at: readonly number[]
}

/** The words of the lines that hold an opening, which share one name space. */
const OPENING_WORDS: readonly string[] = ['door', 'window', 'opening', 'hatch']

/** The words of the lines that name their part by the word after them. */
const ID_WORDS: readonly string[] = ['room', 'rooms', 'stair', 'ramp', 'rooflight', 'projection', 'pattern', 'column', 'columns', 'bay', 'bays', 'item', 'row', 'flat', 'grid', 'canopy', 'brise-soleil', 'unit', 'rename', 'remove', 'walltype', 'building']

/** The setting lines: one of each on a floor (or before the first), keyed by their word. */
const SETTING_WORDS: readonly string[] = ['plan', 'display', 'walls', 'sizes', 'doors', 'windows', 'module', 'plinth', 'ground', 'north', 'plot', 'roof', 'base', 'copy', 'street', 'rough']

/** The site lines that set one thing of the site, keyed by their second word. */
const SITE_SETTINGS: readonly string[] = ['name', 'address', 'origin', 'location', 'elevation', 'ground', 'country', 'boundary']

/** A line's words, or its plain words when they cannot be read (the compiler says why). */
function wordsOfLine(line: string): string[] {
  try {
    return quotedWordsOf(line, 0, true).map((w) => w.text)
  } catch {
    return line.trim().split(/\s+/).map((w) => w.replace(/,$/, ''))
  }
}

/** The key of a statement by its first line's words, or null for one that names no part. */
export function statementKey(words: readonly string[]): string | null {
  const first = words[0]?.toLowerCase()
  if (first === undefined) return null
  const second = words[1]
  if (OPENING_WORDS.includes(first)) return second === undefined ? null : `opening ${second}`
  if (first === 'room' || first === 'rooms') return second === undefined ? null : `room ${second}`
  if (first === 'place' || first === 'repeat') {
    const as = words.indexOf('as')
    return as < 0 || words[as + 1] === undefined ? null : `place ${words[as + 1]}`
  }
  if (first === 'wall') {
    const id = words.indexOf('id')
    if (id > 0 && words[id + 1] !== undefined) return `wall id ${words[id + 1]}`
    if (second === 'between') return words[2] === undefined || words[4] === undefined ? null : `wall between ${[words[2], words[4]].sort().join(' ')}`
    return second === undefined || words[2] === undefined ? null : `wall ${second} ${words[2]}`
  }
  if (first === 'raw') {
    const json = /\{.*\}/.exec(words.slice(2).join(' '))
    try {
      const id = json === null ? undefined : (JSON.parse(json[0]) as { id?: unknown }).id
      return typeof id === 'string' ? `raw ${second ?? ''} ${id}` : null
    } catch {
      return null
    }
  }
  // A mark names its part by its kind and id; a bay window by its room's side.
  if (first === 'mark') return second === undefined || words[2] === undefined ? null : `mark ${second} ${words[2]}`
  if (first === 'bay' && second === 'in') return words[2] === undefined || words[3] === undefined ? null : `bay in ${words[2]} ${words[3]}`
  if (first === 'site') return second !== undefined && SITE_SETTINGS.includes(second) ? `site ${second}` : null
  if (first === 'building' && words.length === 2) return 'building'
  // WRT-111: a row of stands or booths by its row's label.
  if (first === 'stands' || first === 'booths') {
    const row = words.indexOf('row')
    return row < 0 || words[row + 1] === undefined ? null : `${first} row ${words[row + 1]}`
  }
  if (ID_WORDS.includes(first)) return second === undefined ? null : `${first} ${second}`
  if (SETTING_WORDS.includes(first)) return first
  const id = words.indexOf('id')
  return id > 0 && words[id + 1] !== undefined ? `${first} id ${words[id + 1]}` : null
}

/** Rooms text read as statements, in order. Blank lines and comments are kept as statements of no key. */
function statementsOf(text: string, keepBlank: boolean): Statement[] {
  const lines = text.split(/\r\n|\r|\n/)
  const out: Statement[] = []
  let floor: string | null = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) {
      if (keepBlank) out.push({ lines: [line], key: null, floor })
      continue
    }
    const words = wordsOfLine(line)
    const first = words[0]?.toLowerCase()
    if (first === 'floor' && words[1] !== undefined) {
      floor = words[1]
      out.push({ lines: [line], key: `floor ${floor}`, floor, opens: floor })
      continue
    }
    if (first === 'based' && words[1] === 'on') {
      out.push({ lines: [line], key: 'based on', floor, based: true })
      continue
    }
    if (first === 'unit' || first === 'survey') {
      // A unit is one statement, from its line to its `end`; WRT-115: so is a survey, the room it writes.
      const body = [line]
      let j = i + 1
      while (j < lines.length && wordsOfLine(lines[j]!)[0]?.toLowerCase() !== 'end') body.push(lines[j++]!)
      if (j < lines.length) body.push(lines[j]!)
      i = j
      out.push({ lines: body, key: first === 'survey' && words[1] !== undefined ? `room ${words[1]}` : statementKey(words), floor })
      continue
    }
    out.push({ lines: [line], key: statementKey(words), floor })
  }
  return out
}

/** The words a statement names, for finding the floor a line goes on by the rooms it names. */
function namedWords(statement: Statement): Set<string> {
  return new Set(statement.lines.flatMap(wordsOfLine))
}

const refuse = (key: Parameters<typeof said>[0], values: Parameters<typeof said>[1]): never => {
  throw new RoomsStop('rooms/patch', english(said(key, values)), null)
}

/** The first line of a statement, as a refusal quotes it. */
const firstLine = (statement: Statement): string => statement.lines[0]!.trim()

/**
 * The lines `given` merged into the rooms text `current`, by `mode`. Refused (`RoomsStop`, code
 * `rooms/patch`) when a line given in `append` names a part the text holds, when a line names one
 * the text holds on several floors and its floor is not said, or when a line to add goes on no one
 * floor.
 */
export function patchRoomsText(current: string, given: string, mode: PatchMode): PatchedText {
  const text = statementsOf(current, true)
  const lines = statementsOf(given, false)
  if (lines.length === 0) refuse('rooms.patch.nothing', {})
  const floors = (): string[] => text.filter((s) => s.opens !== undefined).map((s) => s.opens!)
  /** The rooms and labels each floor's statements write, for a line that names them. */
  const roomsOn = (floor: string): Set<string> => new Set(text.filter((s) => s.floor === floor && s.key !== null && (s.key.startsWith('room ') || s.key.startsWith('place '))).map((s) => s.key!.split(' ')[1]!))
  const replaced: PatchStep[] = []
  const added: PatchStep[] = []
  const placed: Statement[] = []
  let same = 0
  let target: string | null = null
  // Where the next line added on each floor goes: after the last one added there.
  const lastAdded = new Map<string | null, Statement>()

  const endOf = (floor: string | null): number => {
    const before = lastAdded.get(floor)
    if (before !== undefined) return text.indexOf(before) + 1
    if (floor === null) {
      // No floor: after the text's last statement before its first floor line, or at its end.
      const first = text.findIndex((s) => s.opens !== undefined)
      let end = first < 0 ? text.length : first
      while (end > 0 && text[end - 1]!.key === null && text[end - 1]!.lines.every((l) => l.trim() === '')) end--
      return end
    }
    let end = text.length
    const at = text.findIndex((s) => s.opens === floor)
    const next = text.findIndex((s, i) => i > at && s.opens !== undefined)
    end = next < 0 ? text.length : next
    while (end > at + 1 && text[end - 1]!.key === null && text[end - 1]!.lines.every((l) => l.trim() === '')) end--
    return end
  }
  const add = (statement: Statement, floor: string | null): void => {
    const at = endOf(floor)
    const put: Statement = { ...statement, floor }
    text.splice(at, 0, put)
    lastAdded.set(floor, put)
    placed.push(put)
    added.push({ line: firstLine(statement), key: statement.key, floor })
  }

  for (const line of lines) {
    if (line.based === true) {
      const was = text.find((s) => s.based === true)
      if (was === undefined) text.unshift({ ...line, floor: null })
      else was.lines = line.lines
      placed.push(was ?? text[0]!)
      continue
    }
    if (line.opens !== undefined) {
      const floor = line.opens
      const was = text.find((s) => s.opens === floor)
      target = floor
      if (was === undefined) {
        // A floor the text has not: added after the last floor, with its lines after it.
        const blank: Statement = { lines: [''], key: null, floor: null }
        const put: Statement = { ...line, floor }
        if (text.length > 0) text.push(blank)
        text.push(put)
        lastAdded.set(floor, put)
        placed.push(put)
        added.push({ line: firstLine(line), key: line.key, floor })
        continue
      }
      placed.push(was)
      const more = wordsOfLine(line.lines[0]!).length > 2
      if (!more || firstLine(was) === firstLine(line)) continue
      if (mode === 'append') refuse('rooms.patch.held', { line: firstLine(line), held: firstLine(was) })
      replaced.push({ line: firstLine(line), key: line.key, floor })
      was.lines = line.lines
      continue
    }
    const key = line.key
    const inScope = (s: Statement): boolean => s.opens === undefined && s.key === key && (target === null || s.floor === target)
    let found = key === null ? [] : text.filter(inScope)
    // Before any floor line given: the statements before the text's first floor, else anywhere.
    if (target === null && found.length > 1) {
      const head = found.filter((s) => s.floor === null)
      if (head.length === 1) found = head
    }
    if (found.length > 1) {
      refuse('rooms.patch.several', { line: firstLine(line), floors: joined(found.map((s) => `'floor ${s.floor ?? ''}'`), 'join.comma', 'join.or') })
    }
    const was = found[0]
    if (was !== undefined) {
      if (mode === 'append') refuse('rooms.patch.held', { line: firstLine(line), held: firstLine(was) })
      placed.push(was)
      if (was.lines.join('\n').trim() === line.lines.join('\n').trim()) {
        same++
        continue
      }
      was.lines = line.lines
      replaced.push({ line: firstLine(line), key, floor: was.floor })
      continue
    }
    // A line to add: on the floor said, else the one whose rooms it names, else the one floor.
    let floor = target
    const all = floors()
    if (floor === null && all.length > 1) {
      const named = namedWords(line)
      const on = all.filter((f) => [...roomsOn(f)].some((room) => named.has(room)))
      if (on.length === 1) floor = on[0]!
      else refuse('rooms.patch.whichFloor', { line: firstLine(line), floors: joined(all.map((f) => `'floor ${f}'`), 'join.comma', 'join.or') })
    } else if (floor === null && all.length === 1) {
      floor = all[0]!
    }
    add(line, floor)
  }
  const out: string[] = []
  const starts = new Map<Statement, number>()
  for (const s of text) {
    starts.set(s, out.length + 1)
    out.push(...s.lines)
  }
  return { text: `${out.join('\n').replace(/\n+$/, '')}\n`, replaced, added, same, at: placed.map((s) => starts.get(s) ?? 0) }
}

/** One floor of a plan's rooms text, for an answer's index: its id, its rooms and its lines. */
export interface RoomsTextFloor {
  /** Null for the lines before the first floor line. */
  readonly floor: string | null
  readonly rooms: number
  readonly lines: number
}

/** The floors of a rooms text, each with how many rooms it writes and how many lines it takes. */
export function roomsTextFloors(text: string): RoomsTextFloor[] {
  const out = new Map<string | null, { rooms: number; lines: number }>()
  for (const s of statementsOf(text, true)) {
    const floor = s.floor
    const now = out.get(floor) ?? { rooms: 0, lines: 0 }
    now.lines += s.lines.length
    if (s.key?.startsWith('room ') === true) now.rooms++
    out.set(floor, now)
  }
  return [...out].map(([floor, n]) => ({ floor, ...n }))
}

/** What part of a rooms text to give: one floor's, one room's. */
export interface RoomsTextPart {
  readonly floor?: string
  readonly room?: string
}

/**
 * Part of a plan's rooms text, to read and change and give back with `patch`: the lines before the
 * first floor (the settings, the units placed) and, with `floor`, that floor's line and its lines;
 * with `room`, the floor line it is on and the lines that name it (its room line, the doors and
 * windows in it, the walls between). Refused naming the floors or the rooms the text has when the
 * one asked for is not there.
 */
export function roomsTextPart(text: string, part: RoomsTextPart): string {
  const statements = statementsOf(text, true)
  const floors = statements.filter((s) => s.opens !== undefined).map((s) => s.opens!)
  if (part.floor !== undefined && floors.length > 0 && !floors.includes(part.floor)) {
    refuse('rooms.patch.noFloor', { floor: part.floor, floors: joined(floors.map((f) => `'${f}'`), 'join.comma', 'join.and') })
  }
  let keep: (s: Statement) => boolean = (s) => s.floor === null || part.floor === undefined || s.floor === part.floor
  if (part.room !== undefined) {
    const room = part.room
    const own = statements.filter((s) => s.key === `room ${room}` && (part.floor === undefined || s.floor === part.floor))
    if (own.length === 0) {
      const rooms = statements.filter((s) => s.key?.startsWith('room ') === true).map((s) => s.key!.slice(5))
      refuse('rooms.patch.noRoom', { room, rooms: joined([...new Set(rooms)].slice(0, 20).map((r) => `'${r}'`), 'join.comma', 'join.and') })
    }
    const on = new Set(own.map((s) => s.floor))
    keep = (s) =>
      s.based === true ||
      (s.opens !== undefined && on.has(s.opens)) ||
      (s.floor === null && s.key !== null && SETTING_WORDS.includes(s.key)) ||
      (on.has(s.floor) && s.opens === undefined && s.lines.length === 1 && namedWords(s).has(room))
  }
  const kept = statements.filter((s) => keep(s) && !(s.key === null && s.lines.every((l) => l.trim() === '')))
  return `${kept.flatMap((s) => s.lines).join('\n')}\n`
}
