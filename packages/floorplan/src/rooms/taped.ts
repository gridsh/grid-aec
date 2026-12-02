/**
 * Lengths taped on site (C15, HND-11) written in rooms text and through `grid_record_taped`
 * (WRT-97): one reading of their words, so a line and the tool record the same thing.
 *
 *   taped <room> <side> <length> [within <m>] [id <id>]
 *   taped <room> <corner> to <corner> <length> [within <m>] [id <id>]
 *   taped <room> <side> outside <length> ...           WRT-107: the wall's outside face, past every room on it
 *   taped <room> height <length> ...                  WRT-107: the room's height, floor to ceiling
 *   taped <room> angle <corner> <degrees> ...          WRT-107: the room's inside angle at that corner
 *   taped overall <room> <side> [outside] to <room> <side> [outside] <length> ...
 *                                                      WRT-107: across two faces, of one room or two
 *   raw taped { ...Grid's own JSON for one... }
 *
 * A side is a compass word, or `<side>.<k>` when more than one of the room's sides faces that
 * way, counted from the west, then the south, as an opening line counts them. A corner is `ne`,
 * `nw`, `se` or `sw` (the one corner where a side facing north, or south, meets one facing east,
 * or west), or two side words with a slash, `north.2/east`. `within` is the entry's own
 * tolerance; the length may carry its unit.
 *
 * The words are set on the plan as drawn: the room's outline (along its inside faces, C3) is cut
 * into its straight sides, each named as above, each with the walls its stretches lie along. A
 * side is recorded as its first wall, counter-clockwise (the check measures the whole outline
 * along that wall's face); a corner as the two walls that meet there, in the order written. A
 * side along a curved wall has no word: such a length is written `raw taped`.
 *
 * WRT-107: a length written with its unit (`4215mm`, `13ft9in`), or under a display that is not
 * metres, keeps the unit it was read in (`unit`), and the read-back writes it in that unit again.
 * An angle is in degrees (`90`, `90deg`, `90°`).
 *
 * Nothing is drawn or placed from a taped length: it is a check (`geometry/taped.ts`).
 *
 * Pure: words in, the plan's `taped` out, or the reason there is none.
 */
import { TapedSchema, type FloorPlan, type Room, type Taped, type TapedUnit } from '../types/floorplan'
import { indexPlan, type PlanIndex } from '../geometry/plan'
import { roomOutline } from '../geometry/room'
import { wallFaces } from '../geometry/wall'
import { tolerance } from '../geometry/tolerances'
import { floorOf } from '../geometry/floors'
import { phaseReading, planHasPhases } from '../geometry/phases'
import { english, said, type Said, type Values } from '../messages/say'
import type { MessageKey } from '../messages/en'
import { f2, hasUnit, metres, numberOf, PLAIN_METRES, RoomsStop, wordsOf, type PlainNumbers } from './words'

type P = readonly [number, number]

/** The first word of the lines this file reads. */
export const TAPED_LINE_WORDS: readonly string[] = ['taped']

/** What a line or a call says about one taped length: every field left out when not said. */
export interface TapedWords {
  readonly room: string
  /** A side's word, `north` or `north.2`. */
  readonly side?: string
  /** Two corners' words, `ne` or `north.2/east`. */
  readonly from?: string
  readonly to?: string
  readonly length: number
  /** The entry's own tolerance. */
  readonly within?: number
  readonly id?: string
  /** WRT-107: a height, an angle or an overall; unstated, a side's length or a diagonal. */
  readonly kind?: 'height' | 'angle' | 'overall'
  /** WRT-107: an angle's corner word. */
  readonly corner?: string
  /** WRT-107: a side on its wall's outside face. */
  readonly outside?: boolean
  /** WRT-107: an overall's two faces, each a room's side, toward the room or its outside face. */
  readonly faces?: readonly [TapedFaceWords, TapedFaceWords]
  /** WRT-107: the unit the length was read in, when it is not plain metres. */
  readonly unit?: TapedUnit
}

/** WRT-107: one face of an overall as words: a room, one of its sides, and whether its outside face. */
export interface TapedFaceWords {
  readonly room: string
  readonly side: string
  readonly outside?: boolean
}

/** Why words record nothing, in a sentence that names what to write instead. */
export class TapedRefused extends Error {
  override readonly name = 'TapedRefused'
  constructor(readonly sentence: Said) {
    super(english(sentence))
  }
}

/** A note on the lines, as the compiler records its others. */
export interface TapedNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

const S2 = Math.sqrt(0.5)
const COMPASS: Readonly<Record<string, P>> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0], ne: [S2, S2], nw: [-S2, S2], se: [S2, -S2], sw: [-S2, -S2] }
/** A corner word and the two ways its sides face, the first named first. */
const CORNER_WORDS: Readonly<Record<string, readonly [string, string]>> = { ne: ['north', 'east'], nw: ['north', 'west'], se: ['south', 'east'], sw: ['south', 'west'] }
/** How near a side's outward way is to a compass word for the side to face it, as the compiler reads one. */
const FACING = 0.9

const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
const cross = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0]
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const norm = (a: P): number => Math.hypot(a[0], a[1])
const unit = (a: P): P => {
  const n = norm(a)
  return n === 0 ? [0, 0] : [a[0] / n, a[1] / n]
}
const compassOf = (v: P): string => Object.keys(COMPASS).reduce((best, k) => (dot(v, COMPASS[k]!) > dot(v, COMPASS[best]!) ? k : best))

/** `line N: ` in front of a sentence, or the sentence alone when the words come from a tool (`at` 0). */
const atLine = (at: number, sentence: Said): Said => (at > 0 ? said('rooms.taped.atLine', { line: at, said: sentence }) : sentence)
const stop = (at: number, key: MessageKey, values?: Values): never => {
  throw new RoomsStop('rooms/taped', english(atLine(at, said(key, values))), at > 0 ? at : null)
}
const refuse = (key: MessageKey, values?: Values): never => {
  throw new TapedRefused(said(key, values))
}
const listed = (words: readonly string[]): string => `${words.slice(0, 20).join(', ')}${words.length > 20 ? ` (+${words.length - 20})` : ''}`

/** The words that take a value after them on a taped line. */
const VALUE_WORDS = new Set(['within', 'id'])

/** WRT-107: the unit a length word was read in: the one it carries, else the plain numbers'; none for plain metres. */
export function tapedUnitOf(word: string, plain: PlainNumbers): TapedUnit | undefined {
  if (hasUnit(word)) {
    const unit = /(mm|cm|km|m|ft|in|'|")$/.exec(word.trim())?.[1]
    return unit === 'mm' || unit === 'cm' ? unit : unit === 'm' || unit === 'km' ? 'm' : 'ft-in'
  }
  const read = plain.numbers ?? (plain.display === 'ft-in' ? 'ft' : plain.display)
  return read === 'm' ? undefined : read === 'ft' ? 'ft-in' : read
}

/** WRT-107: an angle in degrees, above 0 and below 360: `90`, `90deg`, `90°`. */
function degreesOf(word: string, at: number): number {
  const value = Number(word.replace(/(deg|°)$/, ''))
  return Number.isFinite(value) && value > 0 && value < 360 ? value : stop(at, 'rooms.taped.angle', { word })
}

/** One line's words, `taped` first, into what it says. Refused with its line (`rooms/taped`). */
export function tapedOfWords(t: readonly string[], at = 0, plain: PlainNumbers = PLAIN_METRES): TapedWords {
  const room = t[1]
  const first = t[2]
  if (t[0] !== 'taped' || room === undefined || first === undefined || VALUE_WORDS.has(room)) return stop(at, 'rooms.taped.usage')
  // WRT-107: the forms of a height, an angle, an outside face and an overall.
  let head: { -readonly [K in keyof TapedWords]?: TapedWords[K] }
  let i: number
  if (room === 'overall' && t[3] !== 'to') {
    const face = (k: number): { face: TapedFaceWords; next: number } => {
      const [r, side] = [t[k], t[k + 1]]
      if (r === undefined || side === undefined || r === 'to' || side === 'to') return stop(at, 'rooms.taped.usage')
      return t[k + 2] === 'outside' ? { face: { room: r, side, outside: true }, next: k + 3 } : { face: { room: r, side }, next: k + 2 }
    }
    const a = face(2)
    if (t[a.next] !== 'to') return stop(at, 'rooms.taped.usage')
    const b = face(a.next + 1)
    head = { room: a.face.room, kind: 'overall', faces: [a.face, b.face] }
    i = b.next
  } else if (first === 'height') {
    head = { room, kind: 'height' }
    i = 3
  } else if (first === 'angle') {
    if (t[3] === undefined || t[4] === undefined) return stop(at, 'rooms.taped.usage')
    head = { room, kind: 'angle', corner: t[3], length: degreesOf(t[4], at) }
    i = 5
  } else if (t[3] === 'to') {
    if (t[4] === undefined) return stop(at, 'rooms.taped.usage')
    head = { room, from: first, to: t[4] }
    i = 5
  } else {
    head = { room, side: first, ...(t[3] === 'outside' ? { outside: true } : {}) }
    i = t[3] === 'outside' ? 4 : 3
  }
  if (head.kind !== 'angle') {
    const lengthWord = t[i]
    if (lengthWord === undefined || VALUE_WORDS.has(lengthWord)) return stop(at, 'rooms.taped.length')
    const length = numberOf(lengthWord, at, plain)
    if (!(length > 0)) return stop(at, 'rooms.taped.length')
    const unit = tapedUnitOf(lengthWord, plain)
    head = { ...head, length, ...(unit === undefined ? {} : { unit }) }
    i++
  }
  const out = head as { -readonly [K in keyof TapedWords]: TapedWords[K] }
  while (i < t.length) {
    const word = t[i]!
    const value = t[i + 1]
    if (!VALUE_WORDS.has(word) || value === undefined) return stop(at, 'rooms.taped.word', { word })
    if (word === 'within') {
      if (out.within !== undefined) stop(at, 'rooms.taped.twice', { word })
      out.within = numberOf(value, at, plain)
      if (!(out.within > 0)) stop(at, 'rooms.taped.word', { word: value })
    } else {
      if (out.id !== undefined) stop(at, 'rooms.taped.twice', { word })
      out.id = value
    }
    i += 2
  }
  return out
}

/** One line of rooms text into what it says: for a tool that takes lines (`at` 0). */
export function tapedOfLine(line: string, at = 0, plain: PlainNumbers = PLAIN_METRES): TapedWords {
  return tapedOfWords(wordsOf(line, at), at, plain)
}

/** `raw taped {...}`: the plan file's own record, read by its schema. Refused with its line. */
export function rawTapedOf(json: string, at = 0): Taped {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return stop(at, 'rooms.taped.rawJson')
  }
  const read = TapedSchema.safeParse(value)
  if (read.success) return read.data
  const issue = read.error.issues[0]!
  return stop(at, 'rooms.taped.raw', { why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` })
}

// ---------------------------------------------------------------------------------------------
// The room's sides and corners, as the words name them

/** One straight side of a room's outline, counter-clockwise from `p` to `q`, with its word. */
interface SideRun {
  readonly p: P
  readonly q: P
  /** The outward way, across it. */
  readonly n: P
  /** The walls its stretches lie along, from `p` to `q`; none for a piece of a curve. */
  readonly walls: readonly string[]
  /** `north`, or `north.2`; null for a piece of a curve, which has no word. */
  word: string | null
}

/** What the words are set against: the plan, its index and each room's sides, worked out once. */
export interface TapedPlace {
  readonly plan: FloorPlan
  readonly index: PlanIndex
  readonly sides: Map<string, SideRun[] | null>
}

/** The plan the words of a line or a call are set on. */
export function tapedPlaceOf(plan: FloorPlan): TapedPlace {
  return { plan, index: indexPlan(plan), sides: new Map() }
}

/** The wall of the room's boundary whose face toward the room the edge lies along, or null (a piece of a curve). */
function edgeWall(a: P, b: P, faces: ReadonlyArray<{ readonly id: string; readonly point: P; readonly dir: P; readonly from: number; readonly to: number }>): string | null {
  const near = tolerance('chainPoint')
  let best: string | null = null
  let most = -Infinity
  for (const f of faces) {
    if (Math.abs(cross(f.dir, sub(a, f.point))) > near || Math.abs(cross(f.dir, sub(b, f.point))) > near) continue
    const [ta, tb] = [dot(sub(a, f.point), f.dir), dot(sub(b, f.point), f.dir)]
    const overlap = Math.min(Math.max(ta, tb), f.to) - Math.max(Math.min(ta, tb), f.from)
    if (overlap > most) [best, most] = [f.id, overlap]
  }
  return best
}

/** A room's straight sides, each with its word, counter-clockwise; null when the room cannot be drawn. */
function sidesOf(room: Room, place: TapedPlace): SideRun[] | null {
  if (place.sides.has(room.id)) return place.sides.get(room.id)!
  let runs: SideRun[] | null = null
  try {
    const outline = roomOutline(room, place.index)
    if (outline.fault === null && outline.polygon.length >= 3) runs = runsOf(outline.polygon.map((v) => [v.x, v.y] as P), outline.sides, place.index)
  } catch {
    runs = null
  }
  place.sides.set(room.id, runs)
  return runs
}

function runsOf(poly: readonly P[], sides: ReadonlyArray<{ readonly wallId: string; readonly face: 'left' | 'right' }>, index: PlanIndex): SideRun[] | null {
  const faces = sides.flatMap((side) => {
    const wall = index.wallsById.get(side.wallId)
    if (wall === undefined || wall.arc !== undefined) return []
    const line = wallFaces(wall)[side.face]
    const point: P = [line.point.x, line.point.y]
    const dir = unit([line.dir.x, line.dir.y])
    const ends = [dot(sub(wall.start as P, point), dir), dot(sub(wall.end as P, point), dir)]
    return [{ id: wall.id, point, dir, from: Math.min(...ends), to: Math.max(...ends) }]
  })
  const n = poly.length
  const edges = poly.map((a, k) => {
    const b = poly[(k + 1) % n]!
    return { a, b, u: unit(sub(b, a)), wall: edgeWall(a, b, faces) }
  })
  // Two edges one after the other make one side when they run on in one line along straight walls.
  const joins = (x: (typeof edges)[number], y: (typeof edges)[number]): boolean => x.wall !== null && y.wall !== null && Math.abs(cross(x.u, y.u)) <= tolerance('noTurn') && dot(x.u, y.u) > 0
  const start = edges.findIndex((e, k) => !joins(edges[(k + n - 1) % n]!, e))
  if (start < 0) return null
  const runs: SideRun[] = []
  for (let k = 0; k < n; ) {
    const first = edges[(start + k) % n]!
    const walls = first.wall === null ? [] : [first.wall]
    let last = first
    k++
    while (k < n && joins(last, edges[(start + k) % n]!)) {
      last = edges[(start + k) % n]!
      if (last.wall !== null && walls.at(-1) !== last.wall) walls.push(last.wall)
      k++
    }
    const u = unit(sub(last.b, first.a))
    runs.push({ p: first.a, q: last.b, n: [u[1], -u[0]], walls, word: null })
  }
  for (const run of runs) {
    if (run.walls.length === 0) continue
    const side = compassOf(run.n)
    const hits = facing(runs, side)
    run.word = hits.length > 1 ? `${side}.${hits.indexOf(run) + 1}` : side
  }
  return runs
}

/** A room's straight sides facing one way, in the order `<side>.<k>` counts them: from the west, then the south. */
function facing(runs: readonly SideRun[], side: string): SideRun[] {
  const way = COMPASS[side]
  if (way === undefined) return []
  return runs.filter((r) => r.walls.length > 0 && dot(r.n, way) > FACING).sort((a, b) => a.p[0] + a.q[0] - (b.p[0] + b.q[0]) || a.p[1] + a.q[1] - (b.p[1] + b.q[1]))
}

const sidesSaid = (runs: readonly SideRun[]): string => listed(runs.filter((r) => r.word !== null).map((r) => `${r.word} (${f2(norm(sub(r.q, r.p)))} m)`))

/** Each corner of the room between two named sides, the side before it first: `north/east` and its walls. */
function cornersOf(runs: readonly SideRun[]): Array<{ readonly a: SideRun; readonly b: SideRun; readonly walls: readonly [string, string] }> {
  return runs.flatMap((a, k) => {
    const b = runs[(k + 1) % runs.length]!
    return a.word === null || b.word === null || a === b ? [] : [{ a, b, walls: [a.walls.at(-1)!, b.walls[0]!] as const }]
  })
}
const cornersSaid = (runs: readonly SideRun[]): string => listed(cornersOf(runs).map((c) => `${c.a.word}/${c.b.word}`))

/** The room a line names: by its id in the plan, or as written on the floor of the block it is under. */
function roomNamed(word: string, place: TapedPlace, blockFloor: string | null): Room {
  const byId = (id: string): Room | undefined => place.plan.rooms.find((r) => r.id === id)
  const own = byId(word)
  if (blockFloor !== null && (own === undefined || floorOf(own) !== blockFloor)) {
    const onFloor = byId(`${blockFloor}-${word}`)
    if (onFloor !== undefined) return onFloor
  }
  if (own !== undefined) return own
  return refuse('rooms.taped.noRoom', { room: word, rooms: listed(place.plan.rooms.map((r) => r.id)) })
}

/** The side a word names. */
function sideNamed(word: string, runs: readonly SideRun[], room: string): SideRun {
  const [side, ks] = word.includes('.') ? (word.split('.', 2) as [string, string]) : [word, null]
  const hits = facing(runs, side)
  if (hits.length === 0) return refuse('rooms.taped.noSide', { room, side: word, sides: sidesSaid(runs) })
  if (ks === null) return hits.length === 1 ? hits[0]! : refuse('rooms.taped.whichSide', { room, count: hits.length, side, sides: listed(hits.map((h) => h.word!)) })
  const k = Number(ks)
  return Number.isInteger(k) && k >= 1 && k <= hits.length ? hits[k - 1]! : refuse('rooms.taped.noSide', { room, side: word, sides: sidesSaid(runs) })
}

/** The two walls a corner word names, in its order. */
function cornerNamed(word: string, runs: readonly SideRun[], room: string): readonly [string, string] {
  const short = CORNER_WORDS[word]
  if (short !== undefined) {
    const [first, second] = short
    const faces = (run: SideRun, side: string): boolean => dot(run.n, COMPASS[side]!) > FACING
    const found = cornersOf(runs).flatMap((c) => (faces(c.a, first) && faces(c.b, second) ? [c.walls] : faces(c.b, first) && faces(c.a, second) ? [[c.walls[1], c.walls[0]] as const] : []))
    if (found.length === 1) return found[0]!
    if (found.length === 0) return refuse('rooms.taped.noCorner', { room, corner: word, corners: cornersSaid(runs) })
    return refuse('rooms.taped.whichCorner', { room, count: found.length, corner: word, corners: cornersSaid(runs) })
  }
  const parts = word.split('/')
  if (parts.length !== 2 || parts.some((p) => p === '')) return refuse('rooms.taped.noCorner', { room, corner: word, corners: cornersSaid(runs) })
  const a = sideNamed(parts[0]!, runs, room)
  const b = sideNamed(parts[1]!, runs, room)
  const k = runs.indexOf(a)
  if (runs[(k + 1) % runs.length] === b && a !== b) return [a.walls.at(-1)!, b.walls[0]!]
  if (runs[(runs.indexOf(b) + 1) % runs.length] === a && a !== b) return [a.walls[0]!, b.walls.at(-1)!]
  return refuse('rooms.taped.apart', { room, a: parts[0]!, b: parts[1]!, corners: cornersSaid(runs) })
}

/**
 * One taped length as the plan file holds it, from its words set on the plan. `blockFloor` is the
 * floor a line is written under (null for a tool). Refused, naming what to write, when the words
 * name no room, side or corner of the plan as drawn.
 */
export function tapedEntry(words: TapedWords, place: TapedPlace, blockFloor: string | null = null): Taped {
  const room = roomNamed(words.room, place, blockFloor)
  const runs = sidesOf(room, place)
  if (runs === null) return refuse('rooms.taped.notDrawn', { room: room.id })
  const record: Record<string, unknown> = { ...(words.id === undefined ? {} : { id: words.id }), room: room.id, ...(words.kind === undefined ? {} : { kind: words.kind }) }
  if (words.kind === 'height') {
    // WRT-107: a height names its room only.
  } else if (words.kind === 'angle') record['corner'] = [...cornerNamed(words.corner!, runs, room.id)]
  else if (words.kind === 'overall') {
    record['faces'] = words.faces!.map((face, k) => {
      const own = k === 0 ? room : roomNamed(face.room, place, blockFloor)
      const ownRuns = k === 0 ? runs : sidesOf(own, place)
      if (ownRuns === null) return refuse('rooms.taped.notDrawn', { room: own.id })
      return { room: own.id, wall: sideNamed(face.side, ownRuns, own.id).walls[0], ...(face.outside === true ? { outside: true } : {}) }
    })
  } else if (words.side !== undefined) {
    record['wall'] = sideNamed(words.side, runs, room.id).walls[0]
    if (words.outside === true) record['outside'] = true
  } else {
    const from = cornerNamed(words.from!, runs, room.id)
    const to = cornerNamed(words.to!, runs, room.id)
    if (new Set([...from, ...to]).size === 2 && from.every((w) => to.includes(w))) refuse('rooms.taped.sameCorner', { corner: words.from! })
    record['from'] = [...from]
    record['to'] = [...to]
  }
  record['length'] = words.length
  if (words.within !== undefined) record['tolerance'] = words.within
  if (words.unit !== undefined) record['unit'] = words.unit
  const read = TapedSchema.safeParse(record)
  if (read.success) return read.data
  const issue = read.error.issues[0]!
  return refuse('rooms.taped.raw', { why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` })
}

/** What a taped length is of, as the taped table says it: the side along a wall, or corner to corner. */
export function tapedWhat(entry: Taped): Said {
  // WRT-107: a height, an angle, an outside face and an overall.
  if (entry.kind === 'height') return said('line.part.taped.height')
  if (entry.kind === 'angle') return said('line.part.taped.angle', { a: entry.corner?.[0] ?? '', b: entry.corner?.[1] ?? '' })
  if (entry.kind === 'overall') {
    const face = (k: number): Said => said(entry.faces?.[k]?.outside === true ? 'line.part.taped.faceOutside' : 'line.part.taped.face', { wall: entry.faces?.[k]?.wall ?? '' })
    return said('line.part.taped.faces', { a: face(0), b: face(1) })
  }
  if (entry.outside === true) return said('line.part.taped.outside', { wall: entry.wall ?? '' })
  if (entry.wall !== undefined) return said('line.part.taped.side', { wall: entry.wall })
  const [a, b] = entry.from ?? ['', '']
  const [c, d] = entry.to ?? ['', '']
  return said('line.part.taped.corners', { a, b, c, d })
}

/**
 * WRT-115: a survey's reading as the plan's taped length, set by the corners' points once its
 * room is drawn: a side by the two corners it runs between, a diagonal by its two corners, an
 * angle by its corner. Null when the drawing has no side or corner of the room there.
 */
export function tapedAtCorners(
  place: TapedPlace,
  roomId: string,
  what: { readonly kind: 'length'; readonly a: P; readonly b: P } | { readonly kind: 'angle'; readonly at: P },
  length: number,
  extra: { readonly id?: string; readonly within?: number; readonly unit?: TapedUnit } = {}
): Taped | null {
  const room = place.plan.rooms.find((r) => r.id === roomId)
  const runs = room === undefined ? null : sidesOf(room, place)
  if (runs === null || runs.some((r) => r.word === null)) return null
  const near = (p: P, q: P): boolean => norm(sub(p, q)) <= tolerance('chainPoint')
  const cornerAt = (p: P): readonly [string, string] | null => {
    const k = runs.findIndex((r) => near(r.p, p))
    if (k < 0) return null
    const before = runs[(k + runs.length - 1) % runs.length]!
    return [before.walls.at(-1)!, runs[k]!.walls[0]!]
  }
  const record: Record<string, unknown> = { ...(extra.id === undefined ? {} : { id: extra.id }), room: roomId }
  if (what.kind === 'angle') {
    const corner = cornerAt(what.at)
    if (corner === null) return null
    Object.assign(record, { kind: 'angle', corner: [...corner] })
  } else {
    const side = runs.find((r) => (near(r.p, what.a) && near(r.q, what.b)) || (near(r.p, what.b) && near(r.q, what.a)))
    if (side !== undefined) record['wall'] = side.walls[0]
    else {
      const from = cornerAt(what.a)
      const to = cornerAt(what.b)
      if (from === null || to === null) return null
      Object.assign(record, { from: [...from], to: [...to] })
    }
  }
  record['length'] = length
  if (extra.within !== undefined) record['tolerance'] = extra.within
  if (extra.unit !== undefined) record['unit'] = extra.unit
  const read = TapedSchema.safeParse(record)
  return read.success ? read.data : null
}

// ---------------------------------------------------------------------------------------------
// Read back

const sameEntry = (a: Taped, b: Taped): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The words that name a corner, by its two walls, the shortest first. */
function cornerWordsOf(pair: readonly [string, string], runs: readonly SideRun[]): string[] {
  const out: string[] = []
  for (const c of cornersOf(runs)) {
    if (c.walls[0] === pair[0] && c.walls[1] === pair[1]) out.push(`${c.a.word}/${c.b.word}`)
    if (c.walls[0] === pair[1] && c.walls[1] === pair[0]) out.push(`${c.b.word}/${c.a.word}`)
  }
  for (const [short, [first, second]] of Object.entries(CORNER_WORDS)) {
    for (const word of [...out]) {
      const [x, y] = word.split('/') as [string, string]
      if (x.split('.')[0] === first && y.split('.')[0] === second) out.unshift(short)
    }
  }
  return [...new Set(out)]
}

/** WRT-107: a length as its unit writes it: `4215mm`, `421.5cm`, `165.9in`; plain metres with none. */
function lengthWord(length: number, unit: Taped['unit']): string {
  const fixed = (value: number): string => String(Number(value.toPrecision(12)))
  if (unit === 'mm') return `${fixed(length * 1000)}mm`
  if (unit === 'cm') return `${fixed(length * 100)}cm`
  if (unit === 'ft-in') return `${fixed(length / 0.0254)}in`
  return unit === 'm' ? `${metres(length)}m` : metres(length)
}

/** The words that may give an entry back, the shortest first. */
function wordsFor(entry: Taped, place: TapedPlace): string[][] {
  const room = place.plan.rooms.find((r) => r.id === entry.room)
  const runs = room === undefined ? null : sidesOf(room, place)
  if (runs === null) return []
  const reading = entry.kind === 'angle' ? String(entry.length) : lengthWord(entry.length, entry.unit)
  const tail = [reading, ...(entry.tolerance === undefined ? [] : ['within', metres(entry.tolerance)]), ...(entry.id === undefined ? [] : ['id', entry.id])]
  const sideWord = (own: readonly SideRun[], wall: string): string | null => own.find((r) => r.word !== null && r.walls.includes(wall))?.word ?? null
  // WRT-107: a height, an angle and an overall.
  if (entry.kind === 'height') return [['taped', entry.room, 'height', ...tail]]
  if (entry.kind === 'overall') {
    const faces = (entry.faces ?? []).map((face) => {
      const own = place.plan.rooms.find((r) => r.id === face.room)
      const ownRuns = own === undefined ? null : sidesOf(own, place)
      const word = ownRuns === null ? null : sideWord(ownRuns, face.wall)
      return word === null ? null : [face.room, word, ...(face.outside === true ? ['outside'] : [])]
    })
    if (faces.length !== 2 || faces.some((f) => f === null)) return []
    return [['taped', 'overall', ...faces[0]!, 'to', ...faces[1]!, ...tail]]
  }
  if (entry.kind === 'angle') return cornerWordsOf(entry.corner!, runs).map((corner) => ['taped', entry.room, 'angle', corner, ...tail])
  if (entry.wall !== undefined) {
    const word = sideWord(runs, entry.wall)
    return word === null ? [] : [['taped', entry.room, word, ...(entry.outside === true ? ['outside'] : []), ...tail]]
  }
  const froms = cornerWordsOf(entry.from!, runs)
  const tos = cornerWordsOf(entry.to!, runs)
  return froms.flatMap((from) => tos.map((to) => ['taped', entry.room, from, 'to', to, ...tail]))
}

/**
 * The plan's taped lengths as rooms text writes them: nothing when it keeps none. Each line is
 * set on the plan again and given only when it gives back the very record; any other is given
 * raw, as the plan file holds it. In a plan with phases, a length taped in a room the work
 * demolishes is given raw, so it is kept whichever state the text is read in.
 */
export function tapedLines(plan: FloorPlan): string[] {
  const list = plan.taped ?? []
  if (list.length === 0) return []
  const place = tapedPlaceOf(plan)
  const read = planHasPhases(plan) ? phaseReading(plan) : null
  return list.map((entry) => {
    const room = plan.rooms.find((r) => r.id === entry.room)
    const gone = read !== null && room !== undefined && read.room(room) === 'demolished'
    if (!gone) {
      for (const words of wordsFor(entry, place)) {
        try {
          if (sameEntry(tapedEntry(tapedOfWords(words), place), entry)) return words.join(' ')
        } catch (error) {
          if (!(error instanceof TapedRefused) && !(error instanceof RoomsStop)) throw error
        }
      }
    }
    return `raw taped ${JSON.stringify(entry)}`
  })
}

// ---------------------------------------------------------------------------------------------
// The lines of one text

/**
 * The taped lines of one rooms text, read as they come and set on the plan once its rooms are
 * drawn (`finish`).
 */
export class TapedLines {
  private readonly entries: Array<{ readonly line: number; readonly words?: TapedWords; readonly raw?: Taped; readonly floor: string | null }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  /** One line's words; `floor` the block it is under. */
  read(t: readonly string[], at: number, plain: PlainNumbers, floor: string | null): void {
    this.entries.push({ line: at, words: tapedOfWords(t, at, plain), floor })
  }

  /** `raw taped {...}`. */
  raw(json: string, at: number): void {
    this.entries.push({ line: at, raw: rawTapedOf(json, at), floor: null })
  }

  /**
   * The plan's taped lengths, in the order of their lines, and a guess for each saying what it
   * was set on. `plan` is the plan as drawn, null when it cannot be read: the lines are then
   * refused for what else is wrong with it.
   */
  finish(plan: FloorPlan | null): { taped?: Taped[]; problems: TapedNote[]; guesses: string[] } {
    const problems: TapedNote[] = []
    const guesses: string[] = []
    if (this.entries.length === 0 || plan === null) return { problems, guesses }
    const place = tapedPlaceOf(plan)
    const seen = new Map<string, number>()
    const taped: Taped[] = []
    for (const entry of this.entries) {
      const id = entry.raw?.id ?? entry.words?.id
      if (id !== undefined) {
        const first = seen.get(id)
        if (first !== undefined) {
          problems.push({ code: 'rooms/taped', line: entry.line, message: english(atLine(entry.line, said('rooms.taped.duplicate', { id, first }))) })
          continue
        }
        seen.set(id, entry.line)
      }
      if (entry.raw !== undefined) {
        taped.push(entry.raw)
        continue
      }
      try {
        const made = tapedEntry(entry.words!, place, entry.floor)
        taped.push(made)
        guesses.push(english(said('rooms.taped.kept', { line: entry.line, room: made.room, what: tapedWhat(made) })))
      } catch (error) {
        if (!(error instanceof TapedRefused)) throw error
        problems.push({ code: 'rooms/taped', line: entry.line, message: english(atLine(entry.line, error.sentence)) })
      }
    }
    return { ...(taped.length === 0 ? {} : { taped }), problems, guesses: problems.length === 0 ? guesses : [] }
  }
}
