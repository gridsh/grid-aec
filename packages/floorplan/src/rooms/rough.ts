/**
 * Rough sizes (WRT-115): sizes from a viewing or a quick tape, taken as near, not exact.
 *
 *   rough [within <m>] [front <north|south|east|west>] [unknown "<name>"]
 *
 * Under it, once a floor's rooms are placed and before its walls are worked out, its written
 * rectangles are reconciled in the order written, each later room moved to the ones before it,
 * never the other way:
 *
 *   1. a gap or an overlap up to `within` (Grid's own `roughWithin` unless written) between a
 *      room and the nearest room it faces is taken into the room, so the two meet on their wall;
 *   2. a side no room faces, within `within` of the same side of a room it meets, is lined up with it;
 *   3. a hall, landing or corridor is stretched along its length to reach every room off its long
 *      sides, up to the next room in its way;
 *   4. a space between the rooms no room fills (the box round them less each room and its wall, a
 *      piece touching the box on one side or none, wider than `within`) is written as an unknown
 *      area: a room with no use, named after `unknown`, never a room made up.
 *
 * Every change is said, the size drawn against the size written. A room that rises through floors
 * or came up from one, a polygon, a curved room, a room left over and a room under a stair are
 * never moved; they stand in the way of the rooms that are.
 *
 * Words estate agents place rooms by, read in any mode: `front of <room>` and `back of <room>`
 * (the front faces south unless the rough line says otherwise), `between <room> and <room>` (the
 * space between them along the way they stand apart) and `off <room>` (beside it on its long
 * sides, in the first place free along it).
 *
 * Pure: boxes in, boxes, changes and pieces out.
 */
import polygonClipping, { type Pair, type Polygon } from 'polygon-clipping'
import { english, said, type Values } from '../messages/say'
import type { MessageKey } from '../messages/en'
import { tolerance } from '../geometry/tolerances'
import { grownOutline } from './rest'
import { isNumberWord, numberOf, RoomsStop, type PlainNumbers } from './words'

type P = readonly [number, number]
/** West, south, east, north. */
export type Box = readonly [number, number, number, number]

/** The first word of the rough line. */
export const ROUGH_LINE_WORD = 'rough'

/** The rough line as written. */
export interface RoughWords {
  readonly line: number
  readonly within: number
  /** The way the front faces, for `front of` and `back of`. */
  readonly front: string
  readonly frontStated: boolean
  /** The unknown areas' name, when written. */
  readonly unknown: string | null
}

const SIDES = ['north', 'south', 'east', 'west'] as const
const OPPOSITE: Readonly<Record<string, string>> = { north: 'south', south: 'north', east: 'west', west: 'east' }

const stop = (at: number, key: MessageKey, values?: Values): never => {
  throw new RoomsStop('rooms/rough', english(said(key, { line: at, ...values })), at)
}

/** The rough line's words, `rough` first. Refused with its line (`rooms/rough`). */
export function readRoughLine(t: readonly string[], at: number, plain: PlainNumbers): RoughWords {
  let within: number | null = null
  let front: string | null = null
  let unknown: string | null = null
  for (let i = 1; i < t.length; i += 2) {
    const [w, v] = [t[i]!, t[i + 1]]
    if (v === undefined) return stop(at, 'rooms.rough.form')
    if (w === 'within' && within === null && isNumberWord(v)) {
      within = numberOf(v, at, plain)
      if (!(within > 0)) stop(at, 'rooms.rough.form')
    } else if (w === 'front' && front === null && (SIDES as readonly string[]).includes(v)) front = v
    else if (w === 'unknown' && unknown === null && v.trim() !== '') unknown = v
    else return stop(at, 'rooms.rough.form')
  }
  return { line: at, within: within ?? tolerance('roughWithin'), front: front ?? 'south', frontStated: front !== null, unknown }
}

/** The words that name a side by the front of the building. */
export const RELATIVE_SIDE_WORDS: readonly string[] = ['front', 'back']

/** The compass side `front` or `back` names, with the front facing `front`. */
export const relativeSide = (word: string, front: string): string => (word === 'back' ? OPPOSITE[front]! : front)

/** WRT-115: a room the rough mode stretches to reach the rooms off it: by its use, or by its name when it has no other. */
export function isHallRoom(use: string | undefined, name: string): boolean {
  if (use === 'corridor') return true
  return (use === undefined || use === 'other') && /\b(hall|hallway|landing|corridor|passage|entrance)\b/i.test(name)
}

// ---------------------------------------------------------------------------------------------
// Reconciling a floor's rooms

/** A room as the reconciling sees it. */
export interface RoughRoom {
  readonly id: string
  readonly line: number
  readonly box: Box
  /** A written rectangle the mode may move; the others stand in the way. */
  readonly movable: boolean
  readonly hall: boolean
}

/** One change to a room, said in the answer. */
export interface RoughChange {
  readonly room: string
  readonly line: number
  readonly axis: 'east-west' | 'north-south'
  /** Its size that way as written, and as drawn once changed. */
  readonly said: number
  readonly drawn: number
  readonly why: 'gap' | 'overlap' | 'flush' | 'hall'
  readonly side: string
  readonly other: string
  readonly by: number
}

/** A side of a box: the axis it moves on (0 east-west, 1 north-south) and whether it is the far one. */
const SIDE_OF: Readonly<Record<string, { readonly axis: 0 | 1; readonly hi: boolean }>> = {
  west: { axis: 0, hi: false },
  east: { axis: 0, hi: true },
  south: { axis: 1, hi: false },
  north: { axis: 1, hi: true },
}

const eps = (): number => tolerance('joint')
const centre = (b: Box, axis: 0 | 1): number => (b[axis] + b[axis + 2]!) / 2
/** How far two boxes overlap along an axis (negative when apart). */
const overlapAlong = (a: Box, b: Box, axis: 0 | 1): number => Math.min(a[axis + 2]!, b[axis + 2]!) - Math.max(a[axis]!, b[axis]!)
const withSide = (b: Box, side: string, at: number): Box => {
  const { axis, hi } = SIDE_OF[side]!
  const out = [...b] as [number, number, number, number]
  out[hi ? axis + 2 : axis] = at
  return out
}
const faceOf = (b: Box, side: string): number => {
  const { axis, hi } = SIDE_OF[side]!
  return hi ? b[axis + 2]! : b[axis]!
}

/** How far `other` stands off `box`'s side, when it lies on that side of it and faces it: negative for an overlap. */
function standOff(box: Box, other: Box, side: string): number | null {
  const { axis, hi } = SIDE_OF[side]!
  const across = (1 - axis) as 0 | 1
  if (overlapAlong(box, other, across) <= eps()) return null
  if (hi ? !(centre(other, axis) > centre(box, axis) && other[axis + 2]! > box[axis + 2]!) : !(centre(other, axis) < centre(box, axis) && other[axis]! < box[axis]!)) return null
  return hi ? other[axis]! - box[axis + 2]! : box[axis]! - other[axis + 2]!
}

/**
 * Reconciles a floor's rooms (passes 1 to 3 above). `gap(a, b)` is the wall the two rooms meet
 * by (0 when open to each other). Returns each room's box and the changes, in the order made.
 */
export function reconcileRooms(rooms: readonly RoughRoom[], gap: (a: string, b: string) => number, within: number): { boxes: Map<string, Box>; changes: RoughChange[] } {
  const boxes = new Map(rooms.map((r) => [r.id, r.box] as const))
  const changes: RoughChange[] = []
  const written = new Map(rooms.map((r) => [r.id, r.box] as const))
  const boxOf = (id: string): Box => boxes.get(id)!
  // A box clashes with a room when it comes nearer to it than their wall where it was not before.
  const clashes = (r: RoughRoom, next: Box): boolean =>
    rooms.some((o) => {
      if (o.id === r.id) return false
      const g = Math.max(0, gap(r.id, o.id) - 2 * eps())
      const hits = (b: Box): boolean => ([0, 1] as const).every((a) => Math.min(b[a + 2]! + g, boxOf(o.id)[a + 2]!) - Math.max(b[a]! - g, boxOf(o.id)[a]!) > eps())
      return hits(next) && !hits(boxOf(r.id))
    })
  const change = (r: RoughRoom, side: string, to: number, why: RoughChange['why'], other: string): void => {
    const now = boxOf(r.id)
    const next = withSide(now, side, to)
    const { axis } = SIDE_OF[side]!
    if (next[axis + 2]! - next[axis]! <= eps() || clashes(r, next)) return
    boxes.set(r.id, next)
    const was = written.get(r.id)!
    changes.push({ room: r.id, line: r.line, axis: axis === 0 ? 'east-west' : 'north-south', said: was[axis + 2]! - was[axis]!, drawn: next[axis + 2]! - next[axis]!, why, side, other, by: Math.abs(to - faceOf(now, side)) })
  }
  // 1. The gap or overlap to the nearest room written before it, on each side.
  rooms.forEach((r, k) => {
    if (!r.movable) return
    for (const side of SIDES) {
      let best: { other: RoughRoom; s: number; t: number } | null = null
      for (const other of rooms.slice(0, k)) {
        const s = standOff(boxOf(r.id), boxOf(other.id), side)
        if (s === null) continue
        const t = gap(r.id, other.id)
        if (Math.abs(s - t) > within + eps()) continue
        if (best === null || s < best.s) best = { other, s, t }
      }
      if (best === null || Math.abs(best.s - best.t) <= eps()) continue
      const { hi } = SIDE_OF[side]!
      const delta = best.s - best.t
      change(r, side, faceOf(boxOf(r.id), side) + (hi ? delta : -delta), delta > 0 ? 'gap' : 'overlap', best.other.id)
    }
  })
  // 2. A side no room faces lined up with the same side of a room it meets, written before it:
  // once now, and once more after the halls are stretched, for the rooms beside their new ends.
  const lineUp = (): void => rooms.forEach((r, k) => {
    if (!r.movable) return
    for (const side of SIDES) {
      const faced = rooms.some((o) => o.id !== r.id && (standOff(boxOf(r.id), boxOf(o.id), side) ?? Infinity) <= gap(r.id, o.id) + within + eps())
      if (faced) continue
      const { axis } = SIDE_OF[side]!
      const across = (1 - axis) as 0 | 1
      const meets = rooms.slice(0, k).find((o) => {
        const sides = across === 0 ? (['east', 'west'] as const) : (['north', 'south'] as const)
        const touching = sides.some((s) => {
          const off = standOff(boxOf(r.id), boxOf(o.id), s)
          return off !== null && Math.abs(off - gap(r.id, o.id)) <= eps()
        })
        const diff = Math.abs(faceOf(boxOf(o.id), side) - faceOf(boxOf(r.id), side))
        return touching && diff > eps() && diff <= within + eps()
      })
      if (meets !== undefined) change(r, side, faceOf(boxOf(meets.id), side), 'flush', meets.id)
    }
  })
  lineUp()
  // 3. A hall stretched along its length to reach the rooms off its long sides.
  for (const r of rooms) {
    if (!r.movable || !r.hall) continue
    const b = boxOf(r.id)
    const axis: 0 | 1 = b[2] - b[0] >= b[3] - b[1] ? 0 : 1
    const across = (1 - axis) as 0 | 1
    const off = rooms.filter((o) => {
      if (o.id === r.id) return false
      return (across === 0 ? (['east', 'west'] as const) : (['north', 'south'] as const)).some((s) => {
        const d = standOff(b, boxOf(o.id), s)
        return d !== null && Math.abs(d - gap(r.id, o.id)) <= eps()
      })
    })
    if (off.length === 0) continue
    const far = off.reduce((x, y) => (boxOf(y.id)[axis + 2]! > boxOf(x.id)[axis + 2]! ? y : x))
    const near = off.reduce((x, y) => (boxOf(y.id)[axis]! < boxOf(x.id)[axis]! ? y : x))
    for (const [side, to, other] of [[axis === 0 ? 'east' : 'north', boxOf(far.id)[axis + 2]!, far.id], [axis === 0 ? 'west' : 'south', boxOf(near.id)[axis]!, near.id]] as const) {
      const now = faceOf(boxOf(r.id), side)
      const { hi } = SIDE_OF[side]!
      if (hi ? to <= now + eps() : to >= now - eps()) continue
      // Up to the next room in its way, less the wall between.
      const way = rooms
        .filter((o) => o.id !== r.id && overlapAlong(boxOf(r.id), boxOf(o.id), across) > eps())
        .map((o) => (hi ? boxOf(o.id)[axis]! - gap(r.id, o.id) : boxOf(o.id)[axis + 2]! + gap(r.id, o.id)))
        .filter((v) => (hi ? v >= now - eps() : v <= now + eps()))
      const stopAt = way.length === 0 ? to : hi ? Math.min(to, ...way) : Math.max(to, ...way)
      if (hi ? stopAt > now + eps() : stopAt < now - eps()) change(r, side, stopAt, 'hall', other)
    }
  }
  lineUp()
  return { boxes, changes }
}

/** A space no room fills, as an unknown area takes it. */
export interface UnknownPiece {
  readonly poly: P[]
  readonly box: Box
  readonly area: number
}

const pair = (p: P): Pair => [Math.round(p[0] * 1e6) / 1e6 + 0, Math.round(p[1] * 1e6) / 1e6 + 0]

/**
 * The spaces between a floor's rooms that no room fills (pass 4): the box round them less each
 * room grown by its wall, each piece that touches the box on one side or none and is wider than
 * `within` both ways.
 */
export function unknownPieces(rooms: ReadonlyArray<{ readonly poly: readonly P[]; readonly grow: number }>, within: number): UnknownPiece[] {
  if (rooms.length < 2) return []
  const xs = rooms.flatMap((r) => r.poly.map((p) => p[0]))
  const ys = rooms.flatMap((r) => r.poly.map((p) => p[1]))
  const outer: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const corners: P[] = [[outer[0], outer[1]], [outer[2], outer[1]], [outer[2], outer[3]], [outer[0], outer[3]]]
  const subject: Polygon = [corners.map(pair)]
  const left = polygonClipping.difference(subject, ...rooms.map((r) => grownOutline(r.poly, r.grow)))
  const smallest = tolerance('areaReported')
  const pieces: UnknownPiece[] = []
  for (const polygon of left) {
    const ring = polygon[0]!.map((p) => [p[0], p[1]] as P)
    if (ring.length > 1 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1]) ring.pop()
    let area = 0
    for (let k = 0; k < ring.length; k++) area += ring[k]![0] * ring[(k + 1) % ring.length]![1] - ring[(k + 1) % ring.length]![0] * ring[k]![1]
    area = Math.abs(area) / 2
    const box: Box = [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))]
    if (area < smallest || box[2] - box[0] <= within || box[3] - box[1] <= within) continue
    const touches = [box[0] - outer[0], box[1] - outer[1], outer[2] - box[2], outer[3] - box[3]].filter((d) => Math.abs(d) <= eps()).length
    if (touches > 1) continue
    pieces.push({ poly: ring, box, area })
  }
  return pieces.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])
}

// ---------------------------------------------------------------------------------------------
// Between two rooms, and off one

/** The box a room `between` two others takes, and the space it fills along the way they stand apart. */
export function betweenBox(a: Box, b: Box, gapA: number, gapB: number, w: number | null, d: number | null, align: string | null): { box: Box; axis: 0 | 1; space: number } | { refused: 'apart' | 'none'; space?: number } {
  const axis = ([0, 1] as const).find((x) => overlapAlong(a, b, (1 - x) as 0 | 1) > eps() && overlapAlong(a, b, x) <= eps())
  if (axis === undefined) return { refused: 'apart' }
  const across = (1 - axis) as 0 | 1
  const [lo, hi, gLo, gHi] = centre(a, axis) < centre(b, axis) ? [a, b, gapA, gapB] : [b, a, gapB, gapA]
  const start = lo[axis + 2]! + gLo
  const space = hi[axis]! - gHi - start
  if (space <= eps()) return { refused: 'none', space }
  const from = Math.max(a[across]!, b[across]!)
  const to = Math.min(a[across + 2]!, b[across + 2]!)
  const size = (across === 0 ? w : d) ?? to - from
  const at = align === 'centre' ? (from + to - size) / 2 : align === 'north' || align === 'east' ? to - size : from
  const box = [0, 0, 0, 0] as [number, number, number, number]
  box[axis] = start
  box[axis + 2] = start + space
  box[across] = at
  box[across + 2] = at + size
  return { box, axis, space }
}

/**
 * The first place free beside `host` on its long sides (north then south, or east then west),
 * from its west or south end on, for a room `w` x `d`; `pastEnd` lets it run past the host's far
 * end. `gapOf` is the wall between the room and another. Null when none is free.
 */
export function offBox(host: { readonly id: string; readonly box: Box }, w: number, d: number, others: ReadonlyArray<{ readonly id: string; readonly box: Box }>, gapOf: (id: string) => number, pastEnd: boolean): { box: Box; side: string; from: number } | null {
  const h = host.box
  const axis: 0 | 1 = h[2] - h[0] >= h[3] - h[1] ? 0 : 1
  const across = (1 - axis) as 0 | 1
  const along = axis === 0 ? w : d
  const deep = axis === 0 ? d : w
  const g = gapOf(host.id)
  const starts = [h[axis]!, ...others.filter((o) => o.id !== host.id).map((o) => o.box[axis + 2]! + gapOf(o.id))]
    .filter((s) => s >= h[axis]! - eps() && s < h[axis + 2]! - eps())
    .sort((x, y) => x - y)
  const sides = axis === 0 ? (['north', 'south'] as const) : (['east', 'west'] as const)
  for (const side of sides) {
    const hi = side === 'north' || side === 'east'
    for (const s of starts) {
      const box = [0, 0, 0, 0] as [number, number, number, number]
      box[axis] = s
      box[axis + 2] = s + along
      box[across] = hi ? h[across + 2]! + g : h[across]! - g - deep
      box[across + 2] = box[across]! + deep
      if (!pastEnd && box[axis + 2]! > h[axis + 2]! + eps()) continue
      const free = others.every((o) => {
        if (o.id === host.id) return true
        const t = Math.max(0, gapOf(o.id) - 2 * eps())
        return !([0, 1] as const).every((a) => Math.min(box[a + 2]! + t, o.box[a + 2]!) - Math.max(box[a]! - t, o.box[a]!) > eps())
      })
      if (free) return { box, side, from: s - h[axis]! }
    }
  }
  return null
}
