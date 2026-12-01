/**
 * CMD-89: what two options change in their mix and lettable area, and which rows of one name are
 * not one room.
 *
 * - The mix: the lettable rooms of each plan (the rule `lettableFigures` uses, and CNT-27's one
 *   counting: no zone, void or outdoor space, a shaft once) grouped by type, each type's count
 *   before and after, the rooms in all and the lettable area. A room's type is the firm's own
 *   `roomType` where the plan states one, else its use and its inside size (the smaller side
 *   first), else its use and its net area for a room that is no rectangle.
 * - Rows by place: `grid_compare` lists rooms by name, since two plans written apart share no ids.
 *   A name whose room changed in size by more than `compareResize` of the larger is the same room
 *   only when it stands where the other stood: their boxes overlap by at least `comparePlace` of
 *   the two together. Otherwise it is a room taken out and a new room of the same name: 62 lockers
 *   swapped for 16 large units are never 16 lockers that grew. Boxes, not exact outlines, judge
 *   the place: the rooms this is for are rectangles, and a box needs no polygon cut.
 *
 * Pure: surveys in, figures out. The words are in the message files.
 */
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { english, num, said, type Said } from '@ongrid/floorplan/messages'
import { notCounted, planAreas, type RoomArea } from './areas'
import { isLettable, lettableFigures, type LettableChoice } from './lettable'
import type { Survey } from './survey'

/** A row of the rooms by name, as `comparePlans` lists them. */
export interface NamedRow {
  readonly name: string
  readonly before: number | null
  readonly after: number | null
}

/** A figure before and after, and the change, after less before. */
export interface Change {
  readonly before: number
  readonly after: number
  readonly change: number
}

export interface MixChange {
  /** The types whose count changed, the largest change first. */
  readonly types: readonly ({ readonly type: string } & Change)[]
  /** The lettable rooms in all. */
  readonly rooms: Change
  /** The lettable area, in m², as the options table gives it. */
  readonly lettable: Change
}

/** The name a room's row is listed by: LVL-25, with its floor where another floor has the name. */
export function rowName(room: Survey['rooms'][number]): string {
  return room.facts.nameFloor === undefined ? room.facts.name : `${room.facts.name} (${room.facts.nameFloor})`
}

interface Box { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }

function boxOf(polygon: readonly Vec2[]): Box {
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

/** The share two boxes have in common: their overlap over their union, 0 to 1. */
function boxLikeness(a: Box, b: Box): number {
  const across = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX))
  const up = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY))
  const both = across * up
  const union = (a.maxX - a.minX) * (a.maxY - a.minY) + (b.maxX - b.minX) * (b.maxY - b.minY) - both
  return union > 0 ? both / union : 0
}

/**
 * The rows of one name whose room changed by more than `compareResize` of the larger and stands
 * somewhere else, each made two: the room taken out and the new one, marked `notSameRoom`. A name
 * held by more than one room in either plan sums its rooms and is left as it is.
 */
export function splitByPlace<T extends NamedRow>(a: Survey, b: Survey, rows: readonly T[]): (T | (T & { readonly notSameRoom: true }))[] {
  const resize = tolerance('compareResize')
  const place = tolerance('comparePlace')
  const only = (s: Survey): Map<string, Survey['rooms'][number] | null> => {
    const out = new Map<string, Survey['rooms'][number] | null>()
    for (const room of s.rooms) out.set(rowName(room), out.has(rowName(room)) ? null : room)
    return out
  }
  const [was, now] = [only(a), only(b)]
  return rows.flatMap((row) => {
    if (row.before === null || row.after === null) return [row]
    const larger = Math.max(row.before, row.after)
    if (!(larger > 0) || Math.abs(row.after - row.before) <= resize * larger) return [row]
    const [ra, rb] = [was.get(row.name), now.get(row.name)]
    if (!ra || !rb || ra.polygon.length < 3 || rb.polygon.length < 3) return [row]
    if (ra.facts.floor === rb.facts.floor && boxLikeness(boxOf(ra.polygon), boxOf(rb.polygon)) >= place) return [row]
    return [{ ...row, after: null, notSameRoom: true as const }, { ...row, before: null, notSameRoom: true as const }]
  })
}

/** A room's type in the mix: the firm's type, else its use and inside size, else its use and net. */
function typeOf(room: RoomArea): string {
  if (room.roomType !== undefined) return room.roomType
  const use = room.use ?? english(said('compare.mix.noUse'))
  if (room.size !== null) {
    const [small, large] = [...room.size].sort((x, y) => x - y)
    return english(said('compare.mix.sized', { use, small: num(small!.toFixed(2)), large: num(large!.toFixed(2)) }))
  }
  return english(said('compare.mix.area', { use, area: num((room.net ?? 0).toFixed(1)) }))
}

function counts(s: Survey, choice: LettableChoice | undefined): Map<string, number> {
  const out = new Map<string, number>()
  for (const floor of planAreas(s).floors) {
    for (const room of floor.rooms) {
      if (notCounted(room) !== null || !isLettable(room, choice).lettable) continue
      out.set(typeOf(room), (out.get(typeOf(room)) ?? 0) + 1)
    }
  }
  return out
}

const change = (before: number, after: number): Change => ({ before, after, change: after - before })
const total = (map: ReadonlyMap<string, number>): number => [...map.values()].reduce((x, y) => x + y, 0)

/** The change in the lettable rooms' mix by type, the rooms in all and the lettable area, `a` before and `b` after. */
export function mixChange(a: Survey, b: Survey, choice?: LettableChoice): MixChange {
  const [before, after] = [counts(a, choice), counts(b, choice)]
  const types = [...new Set([...before.keys(), ...after.keys()])]
    .map((type) => ({ type, ...change(before.get(type) ?? 0, after.get(type) ?? 0) }))
    .filter((row) => row.change !== 0)
    .sort((x, y) => Math.abs(y.change) - Math.abs(x.change) || x.type.localeCompare(y.type))
  const lettable = (s: Survey): number => lettableFigures(planAreas(s), choice).lettable
  return { types, rooms: change(total(before), total(after)), lettable: change(lettable(a), lettable(b)) }
}

/** CMD-89: at most this many types are named in the line; the rest are in the data. */
const MIX_TYPES_NAMED = 4
/**
 * CMD-89: the line names the types whose count changed by at least this many rooms, and is left
 * out when none did: a home whose rooms each took another size is told by its rooms' rows, and
 * the answer stays short. Every type is in the data.
 */
const MIX_SAID_LEAST = 2

const signed = (value: number): string => `${value > 0 ? '+' : value < 0 ? '-' : '±'}${Math.abs(value)}`

/** The comparison's line for the mix and the lettable area, or null when no type changed by two rooms; `area` writes an area as the answer does. */
export function mixLine(mix: MixChange, area: (m2: number) => string): string | null {
  const named = mix.types.filter((row) => Math.abs(row.change) >= MIX_SAID_LEAST)
  if (named.length === 0) return null
  const types: Said[] = named.slice(0, MIX_TYPES_NAMED).map((row) => said('compare.mix.type', { type: row.type, before: row.before, after: row.after, change: signed(row.change) }))
  const more = mix.types.length - types.length
  const lettable = said('compare.mix.lettable', { before: area(mix.lettable.before), after: area(mix.lettable.after), change: `${mix.lettable.change < 0 ? '-' : '+'}${area(Math.abs(mix.lettable.change))}` })
  const shown = types.map((one) => english(one)).join('; ')
  return english(said('compare.mix', { types: more > 0 ? english(said('compare.mix.more', { shown, more })) : shown, before: mix.rooms.before, after: mix.rooms.after, change: signed(mix.rooms.change), lettable }))
}
