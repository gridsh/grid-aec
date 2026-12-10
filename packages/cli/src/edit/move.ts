/**
 * CMD-65: buildings, flats and rooms moved by an offset, or with a side of their walls on a line,
 * as one patch through `writeChange`: no id changes and nothing else in the plan moves.
 *
 * What moves: a building's walls, rooms, items and every other part on its floors (`buildingParts`),
 * its floors' outlines included; a flat's or a room's walls (the sides of its outline and holes),
 * with the items, columns, bays, notes, sketch lines, context shapes and stairs that stand wholly
 * inside the moved rooms on their floor. Openings and opening patterns are placed along their
 * wall, so they move with it as they are. The plot, north, the site's things, the types and the
 * saved views are the whole plan's and never move.
 *
 * A wall that is also a side of a room left where it is would tear that room, so the move is
 * refused naming both; so is a stair or ramp between a moved building and one left in place.
 */
import { floorOf, pointInPolygon, tolerance, wallPolygon, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, joined, said as sentence, type MessageKey, type Value, type Values } from '@ongrid/floorplan/messages'
import type { Survey } from '../quantities/survey'
import { buildingParts, movedBy, ON_A_FLOOR, POINT, POINTS, type RawRecord } from './buildingParts'
import { emptyPatch, listed, type PartList, type Patch, type RoomChange } from './edits'
import { EditRefused } from './refused'

/** How far a move goes on one axis: by an offset, or with one side of the moved walls' box on a line. */
export type MoveAxis = { readonly by: number } | { readonly side: 'west' | 'east' | 'south' | 'north'; readonly line: number }

export interface MoveRequest {
  /** Buildings, flats or rooms, by id. */
  readonly ids: readonly string[]
  readonly x?: MoveAxis
  readonly y?: MoveAxis
}

type Pair = [number, number]
const listOf = (plan: object, key: string): RawRecord[] => {
  const value = (plan as RawRecord)[key]
  return Array.isArray(value) ? (value as RawRecord[]) : []
}
const idOf = (part: RawRecord): string => part['id'] as string
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const M = (v: number): string => `${Math.round(v * 1000) / 1000 + 0} m`
const isPoint = (v: unknown): v is Pair => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number'

/** Every point a part's record holds, at any depth, by the keys `movedBy` moves; never its facts nor a size. */
function pointsOf(value: unknown): Pair[] {
  if (Array.isArray(value)) return value.flatMap(pointsOf)
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, item]) => {
    if (key === 'properties') return []
    if (POINT.has(key) && isPoint(item)) return [item]
    if (POINTS.has(key) && Array.isArray(item) && item.every(isPoint)) return item as Pair[]
    return pointsOf(item)
  })
}

/** The fields of a record that moving it changes, as their new values. */
function movedFields(record: RawRecord, by: Pair): Record<string, unknown> {
  const moved = movedBy(record, by)
  return Object.fromEntries(Object.entries(moved).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(record[key])))
}

/** The parts the ids name, each list by id. */
interface Moving {
  readonly walls: Set<string>
  readonly rooms: Set<string>
  readonly items: Set<string>
  readonly lists: Map<PartList, Set<string>>
  readonly buildings: string[]
  readonly flats: string[]
  readonly roomsAsked: string[]
}

/** A refusal said from the message files, in English as the edits answer. */
const refused = (key: MessageKey, values?: Values): EditRefused => new EditRefused(english(sentence(key, values)))

/** Ids or parts as `listed` lists them, said with the language's words: at most `max`, the rest counted. */
const listedIds = (ids: readonly Value[], max: number): Value =>
  joined(ids.length > max ? [...ids.slice(0, max - 1), sentence('edit.move.more', { n: ids.length - max + 1 })] : ids, 'join.comma', 'join.and')

/** The lists besides walls, rooms and items that a move reaches, by the patch's name for each. */
const MOVED_LISTS = ['floors', 'stairs', 'ramps', 'columns', 'bays', 'annotations', 'sketch', 'context'] as const satisfies readonly PartList[]

function partsNamed(survey: Survey, ids: readonly string[]): Moving {
  const plan = survey.plan
  const moving: Moving = { walls: new Set(), rooms: new Set(), items: new Set(), lists: new Map(MOVED_LISTS.map((key) => [key, new Set<string>()])), buildings: [], flats: [], roomsAsked: [] }
  const buildings = new Set((plan.buildings ?? []).map((b) => b.id))
  const flats = new Map((plan.flats ?? []).map((f) => [f.id, f]))
  const rooms = new Set(plan.rooms.map((r) => r.id))
  for (const id of new Set(ids)) {
    if (buildings.has(id)) {
      const parts = buildingParts(plan, id)
      const across = [...parts.touching].flatMap(([key, set]) => [...set].map((one) => sentence(key === 'stairs' ? 'edit.move.across.stair' : 'edit.move.across.ramp', { id: one })))
      if (across.length > 0) throw refused('edit.move.acrossBuildings', { id, parts: listedIds(across, 6) })
      moving.buildings.push(id)
      for (const w of parts.walls) moving.walls.add(w)
      for (const r of parts.rooms) moving.rooms.add(r)
      for (const i of parts.items) moving.items.add(i)
      for (const key of MOVED_LISTS) for (const one of parts.lists.get(key) ?? []) moving.lists.get(key)!.add(one)
      continue
    }
    const flat = flats.get(id)
    if (flat !== undefined) {
      moving.flats.push(id)
      for (const r of flat.rooms) if (rooms.has(r)) moving.rooms.add(r)
      continue
    }
    if (rooms.has(id)) {
      moving.roomsAsked.push(id)
      moving.rooms.add(id)
      continue
    }
    const kinds = [
      ...(buildings.size === 0 ? [] : [sentence('edit.move.kinds.buildings', { ids: listedIds([...buildings], 8) })]),
      ...(flats.size === 0 ? [] : [sentence('edit.move.kinds.flats', { ids: listedIds([...flats.keys()], 8) })]),
    ]
    throw kinds.length === 0 ? refused('edit.move.noPart.rooms', { id }) : refused('edit.move.noPart.kinds', { id, kinds: joined(kinds, 'join.semicolon') })
  }
  return moving
}

/** Adds the walls of the moved rooms and the parts that stand wholly in them; refuses a wall shared with a room left in place. */
function withRoomParts(survey: Survey, moving: Moving): void {
  const plan = survey.plan
  const asked = plan.rooms.filter((r) => moving.rooms.has(r.id))
  const before = new Set(moving.walls)
  for (const room of asked) for (const w of [...room.boundary, ...(room.holes ?? []).flat()]) moving.walls.add(w)
  const added = [...moving.walls].filter((w) => !before.has(w))
  if (added.length > 0) {
    const fresh = new Set(added)
    const torn = plan.rooms
      .filter((r) => !moving.rooms.has(r.id))
      .flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()].filter((w) => fresh.has(w)).map((w) => ({ wall: w, room: r.id })))
    if (torn.length > 0) {
      const walls = [...new Set(torn.map((t) => t.wall))]
      const others = [...new Set(torn.map((t) => t.room))]
      const shared = sentence(walls.length === 1 ? 'edit.move.torn.wall.one' : 'edit.move.torn.wall.many', { walls: listedIds(walls, 6) })
      throw refused(others.length === 1 ? 'edit.move.torn.one' : 'edit.move.torn.many', { walls: shared, rooms: listedIds(others, 6) })
    }
  }
  // The parts that stand wholly inside a moved room or a moved wall on their own floor go with it
  // (a column in a corner stands in the walls).
  const shapes = [
    ...asked.flatMap((room) => {
      const shape = survey.byId.get(room.id)
      return shape === undefined || shape.polygon.length < 3 ? [] : [{ floor: floorOf(room), polygon: shape.polygon, holes: shape.holes }]
    }),
    ...plan.walls.filter((w) => moving.walls.has(w.id)).map((w) => ({ floor: floorOf(w), polygon: wallPolygon(w), holes: [] })),
  ]
  const inside = (part: RawRecord, floor: string): boolean => {
    const points = pointsOf(part)
    return points.length > 0 && points.every((p) => shapes.some((s) => s.floor === floor && pointInPolygon({ x: p[0], y: p[1] }, s.polygon, s.holes)))
  }
  for (const item of plan.items ?? []) if (!moving.items.has(item.id) && inside({ at: item.at }, floorOf(item))) moving.items.add(item.id)
  for (const key of ON_A_FLOOR) {
    if (key === 'items') continue
    for (const part of listOf(plan, key)) if (inside(part, floorOf(part as { floor?: string }))) moving.lists.get(key)!.add(idOf(part))
  }
  for (const stair of listOf(plan, 'stairs')) if (typeof stair['from'] === 'string' && inside({ run: stair['run'] }, stair['from'])) moving.lists.get('stairs')!.add(idOf(stair))
}

/** The box round the moved walls' faces, or null when nothing with a face moves. */
function facesBox(plan: FloorPlan, walls: ReadonlySet<string>): { x0: number; y0: number; x1: number; y1: number } | null {
  const points = plan.walls.filter((w) => walls.has(w.id)).flatMap((w) => wallPolygon(w))
  if (points.length === 0) return null
  return { x0: Math.min(...points.map((p) => p.x)), y0: Math.min(...points.map((p) => p.y)), x1: Math.max(...points.map((p) => p.x)), y1: Math.max(...points.map((p) => p.y)) }
}

const AXIS_SIDES = { x: ['west', 'east'], y: ['south', 'north'] } as const

/** The offset on one axis, from an offset given or a side put on a line. */
function offsetOn(axis: 'x' | 'y', asked: MoveAxis | undefined, box: ReturnType<typeof facesBox>): number {
  if (asked === undefined) return 0
  if ('by' in asked) return asked.by
  if (!(AXIS_SIDES[axis] as readonly string[]).includes(asked.side)) throw refused(axis === 'x' ? 'edit.move.sideAxis.x' : 'edit.move.sideAxis.y', { side: sentence(`edit.side.word.${asked.side}` as MessageKey) })
  if (box === null) throw refused('edit.move.noWalls', { side: sentence(`edit.side.word.${asked.side}` as MessageKey) })
  const from = asked.side === 'west' ? box.x0 : asked.side === 'east' ? box.x1 : asked.side === 'south' ? box.y0 : box.y1
  return asked.line - from
}

/** The patch that moves the buildings, flats and rooms the request names. */
export function moveParts(survey: Survey, request: MoveRequest): Patch {
  const plan = survey.plan
  if (request.ids.length === 0) throw refused('edit.move.noIds')
  if (request.x === undefined && request.y === undefined) throw refused('edit.move.noOffset')
  const moving = partsNamed(survey, request.ids)
  withRoomParts(survey, moving)
  const box = facesBox(plan, moving.walls)
  const by: Pair = [offsetOn('x', request.x, box), offsetOn('y', request.y, box)]
  if (Math.hypot(by[0], by[1]) < tolerance('noLength')) throw refused(box === null ? 'edit.move.nothing.offset' : 'edit.move.nothing.there')

  const walls = new Map<string, NonNullable<ReturnType<Patch['walls']['get']>>>()
  for (const wall of plan.walls) {
    if (!moving.walls.has(wall.id)) continue
    const [start, end] = [movedBy({ at: wall.start }, by).at, movedBy({ at: wall.end }, by).at]
    walls.set(wall.id, { start, end, ...(wall.arc === undefined ? {} : { arc: { centre: movedBy({ at: wall.arc.centre }, by).at, sweep: wall.arc.sweep } }) })
  }
  const items = new Map<string, { at: Pair; turn: number }>()
  for (const item of plan.items ?? []) if (moving.items.has(item.id)) items.set(item.id, { at: movedBy({ at: item.at as Pair }, by).at, turn: item.turn ?? 0 })
  const rooms = new Map<string, RoomChange>()
  for (const room of plan.rooms) {
    if (!moving.rooms.has(room.id)) continue
    const change = movedFields(room as unknown as RawRecord, by)
    if (Object.keys(change).length > 0) rooms.set(room.id, change as RoomChange)
  }
  const parts = new Map<PartList, Map<string, Record<string, unknown>>>()
  const counts = new Map<string, number>()
  for (const key of MOVED_LISTS) {
    const ids = moving.lists.get(key)!
    if (ids.size === 0) continue
    const changes = new Map<string, Record<string, unknown>>()
    for (const part of listOf(plan, key)) {
      if (!ids.has(idOf(part))) continue
      const change = movedFields(part, by)
      if (Object.keys(change).length === 0) continue
      // A walking line moved is stated as one: ends a file gave in its place go.
      changes.set(idOf(part), key === 'stairs' || key === 'ramps' ? { ...change, start: null, end: null } : change)
    }
    if (changes.size > 0) parts.set(key, changes)
    if (key !== 'floors') counts.set(key, ids.size)
  }
  const openings = plan.openings.filter((o) => moving.walls.has(o.wall)).length

  const named = [
    ...(moving.buildings.length === 0 ? [] : [`${moving.buildings.length === 1 ? 'building' : 'buildings'} ${listed(moving.buildings, 6)}`]),
    ...(moving.flats.length === 0 ? [] : [`${moving.flats.length === 1 ? 'flat' : 'flats'} ${listed(moving.flats, 6)}`]),
    ...(moving.roomsAsked.length === 0 ? [] : [`${moving.roomsAsked.length === 1 ? 'room' : 'rooms'} ${listed(moving.roomsAsked, 6)}`]),
  ]
  const way = (v: number, plus: string, minus: string): string[] => (Math.abs(v) < tolerance('noLength') ? [] : [`${M(Math.abs(v))} ${v > 0 ? plus : minus}`])
  const how = [...way(by[0], 'east', 'west'), ...way(by[1], 'north', 'south')].join(' and ')
  const WORDS: Readonly<Record<string, readonly [string, string]>> = { stairs: ['stair', 'stairs'], ramps: ['ramp', 'ramps'], columns: ['column', 'columns'], bays: ['bay', 'bays'], annotations: ['note', 'notes'], sketch: ['sketch line', 'sketch lines'], context: ['context shape', 'context shapes'] }
  const also = [...counts].filter(([, n]) => n > 0).map(([key, n]) => plural(n, WORDS[key]![0], WORDS[key]![1]))
  const what = [plural(moving.rooms.size, 'room'), plural(moving.walls.size, 'wall'), plural(openings, 'opening'), ...(items.size === 0 ? [] : [plural(items.size, 'item')]), ...also]
  return {
    ...emptyPatch([
      `Moved ${named.join(', ')} ${how}: ${listed(what, what.length)}, each keeping its id. Nothing else in the plan moved.`,
    ]),
    walls,
    rooms,
    ...(items.size === 0 ? {} : { items }),
    ...(parts.size === 0 ? {} : { parts }),
    extra: { moved: [...by], buildings: moving.buildings, flats: moving.flats, rooms: [...moving.rooms] },
  }
}
