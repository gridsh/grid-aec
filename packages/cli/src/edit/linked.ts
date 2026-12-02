/**
 * LVL-37: a change carried to the copies of what it changes, on the floors of a typical floor and
 * on the placements of a unit type (`floorTypes`, `unitTypes`; the copies are found by
 * `geometry/linked.ts`).
 *
 * Every edit works out its patch on the part it was asked to change. `carriedPatch` adds the same
 * change to each copy of each part the patch touches: a wall's ends and an item's place carried
 * into the copy's frame (moved, and mirrored for a mirrored unit), an opening's place along its
 * wall's copy and its handing turned with it, ids mapped to the copies' ids, and each part added
 * given an id of its own on each copy. A copy the change already touches, or that a type keeps as
 * its `own`, is left as the change makes it. A change of the whole plan is not carried.
 *
 * Pure: no file is read or written here.
 */
import { LinkedParts, type Carry, type CopyPlace, type LinkedList, type PartCopy } from '@ongrid/floorplan/geometry/linked'
import type { FloorPlan, Item, Opening, Wall } from '@ongrid/floorplan/geometry'
import { floorOf, tolerance } from '@ongrid/floorplan/geometry'
import { english, said as sentence, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { listed, type OpeningChange, type Patch, type RoomChange } from './edits'

type Pair = [number, number]
type RawRecord = Record<string, unknown>
type WallChange = Patch['walls'] extends ReadonlyMap<string, infer C> ? C : never
type ItemChange = NonNullable<Patch['items']> extends ReadonlyMap<string, infer C> ? C : never

const say = (key: MessageKey, values?: Record<string, Value>): string => english(sentence(key, values))
const isPair = (v: unknown): v is Pair => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number'
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6 + 0
const carried = (carry: Carry, p: Pair): Pair => {
  const [x, y] = carry.point(p)
  return [r6(x), r6(y)]
}

/** What carrying a change did: the copies it reached and those where no copy stood. */
export interface Carried {
  readonly patch: Patch
  readonly reached: readonly string[]
  readonly missed: readonly string[]
}

/** The ids every part of the plan holds, so a part added on a copy takes one no part has. */
function takenIds(plan: FloorPlan): Set<string> {
  const ids = new Set<string>()
  for (const part of [...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.items ?? [])]) ids.add(part.id)
  return ids
}

/** An id for a part added on a copy: the copy's floor or placement in place of the first's. */
function idIn(id: string, place: CopyPlace, taken: Set<string>): string {
  let next = id
  for (const step of place.steps) {
    if (step.kind === 'floor') next = next.startsWith(`${step.fromFloor}-`) ? `${step.toFloor}-${next.slice(step.fromFloor.length + 1)}` : `${step.toFloor}-${next}`
    else next = next.endsWith(`-${step.from}`) ? `${next.slice(0, -step.from.length - 1)}-${step.to}` : `${next}-${step.to}`
  }
  let unique = next
  for (let n = 2; taken.has(unique); n++) unique = `${next}-${n}`
  taken.add(unique)
  return unique
}

/** An item's turn carried: the way it faces, carried as a short line from its place. */
function turnIn(carry: Carry, at: Pair, turn: number): number {
  const a = carry.point(at)
  const rad = (turn * Math.PI) / 180
  const b = carry.point([at[0] + Math.cos(rad), at[1] + Math.sin(rad)])
  const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  return Math.round(((deg % 360) + 360) % 360 * 1e6) / 1e6
}

/**
 * The patch with its change made on every copy of what it touches. The copies are found on the
 * plan as it stood before the change.
 */
export function carriedPatch(plan: FloorPlan, patch: Patch): Carried {
  if (patch.whole === true || patch.notCarried === true || ((plan.floorTypes ?? []).length === 0 && (plan.unitTypes ?? []).length === 0)) return { patch, reached: [], missed: [] }
  const linked = new LinkedParts(plan)
  if (!linked.any) return { patch, reached: [], missed: [] }
  const taken = takenIds(plan)
  for (const record of [...(patch.addWalls ?? []), ...(patch.addRooms ?? []), ...(patch.addOpenings ?? []), ...(patch.addItems ?? [])]) {
    if (typeof record['id'] === 'string') taken.add(record['id'])
  }
  const walls = new Map(patch.walls)
  const openings = new Map(patch.openings)
  const rooms = new Map(patch.rooms)
  const items = new Map(patch.items ?? [])
  const removeWalls = new Set(patch.removeWalls ?? [])
  const removeOpenings = new Set(patch.removeOpenings)
  const removeRooms = new Set(patch.removeRooms ?? [])
  const removeItems = new Set(patch.removeItems ?? [])
  const addWalls = [...(patch.addWalls ?? [])]
  const addRooms = [...(patch.addRooms ?? [])]
  const addOpenings = [...(patch.addOpenings ?? [])]
  const addItems = [...(patch.addItems ?? [])]
  const reached = new Set<string>()
  const missed = new Set<string>()
  const touched = (id: string): boolean => walls.has(id) || openings.has(id) || rooms.has(id) || items.has(id) || removeWalls.has(id) || removeOpenings.has(id) || removeRooms.has(id) || removeItems.has(id)
  const asked = new Set<string>([...patch.walls.keys(), ...patch.openings.keys(), ...patch.rooms.keys(), ...(patch.items?.keys() ?? []), ...(patch.removeWalls ?? []), ...patch.removeOpenings, ...(patch.removeRooms ?? []), ...(patch.removeItems ?? [])])
  const byId = {
    walls: new Map(plan.walls.map((w) => [w.id, w])),
    openings: new Map(plan.openings.map((o) => [o.id, o])),
  }
  /** The copies of a part the change itself does not touch, noting those it could not reach. */
  const copiesOf = (list: LinkedList, id: string): PartCopy[] => {
    const found = linked.reach(list, id)
    for (const miss of linked.missedFor(list, id, found)) missed.add(miss.copy)
    return found.filter((copy) => !asked.has(copy.id))
  }
  // The ids of the parts a copy's records name, mapped to that copy's.
  const mapped = (list: LinkedList, id: string, place: CopyPlace, fresh: ReadonlyMap<string, string>): string | null => fresh.get(id) ?? linked.copyIn(list, id, place)?.id ?? null

  // Parts added: each goes to every place a copy of where it stands is, under an id of its own there.
  const placed: Array<{ place: CopyPlace; fresh: Map<string, string> }> = []
  const added = addedParts(plan, patch)
  if (added.length > 0) {
    const first = added[0]!
    // An opening added in a wall that stands already is in the copies its wall is in.
    const homes = first.list === 'openings' && byId.walls.has(first.record['wall'] as string) ? linked.homesOf('walls', first.record['wall'] as string) : null
    for (const place of linked.placesOf(first.floor, first.point, first.room, homes)) {
      const fresh = new Map<string, string>()
      for (const part of added) fresh.set(part.record['id'] as string, idIn(part.record['id'] as string, place, taken))
      placed.push({ place, fresh })
    }
  }
  /** The ids given to the parts added, on the copy a part's copy stands in. */
  const freshFor = (copy: PartCopy): ReadonlyMap<string, string> | null => {
    const probe = added[0]?.point
    if (probe === undefined || probe === null) return null
    const there = copy.point(probe)
    const within = tolerance('joint')
    return placed.find(({ place }) => place.floor === copy.floor && Math.hypot(place.point(probe)[0] - there[0], place.point(probe)[1] - there[1]) <= within)?.fresh ?? null
  }

  for (const [id, change] of patch.walls) {
    for (const copy of copiesOf('walls', id)) {
      if (touched(copy.id)) continue
      walls.set(copy.id, wallIn(change, copy))
      reached.add(copy.copy)
    }
  }
  for (const id of patch.removeWalls ?? []) {
    for (const copy of copiesOf('walls', id)) {
      if (touched(copy.id)) continue
      removeWalls.add(copy.id)
      reached.add(copy.copy)
    }
  }
  // A room's new boundary may name a wall the change adds: on a copy, that wall's id there.
  for (const [id, change] of patch.rooms) {
    for (const copy of copiesOf('rooms', id)) {
      if (touched(copy.id)) continue
      const fresh = freshFor(copy)
      const next = roomIn(change, copy.flip, (wall) => fresh?.get(wall) ?? linked.copyIn('walls', wall, copy)?.id ?? null, (room) => fresh?.get(room) ?? linked.copyIn('rooms', room, copy)?.id ?? null)
      if (next === null) {
        missed.add(copy.copy)
        continue
      }
      rooms.set(copy.id, next)
      reached.add(copy.copy)
    }
  }
  for (const id of patch.removeRooms ?? []) {
    for (const copy of copiesOf('rooms', id)) {
      if (touched(copy.id)) continue
      removeRooms.add(copy.id)
      reached.add(copy.copy)
    }
  }
  for (const [id, change] of patch.openings) {
    const opening = byId.openings.get(id)
    if (opening === undefined) continue
    for (const copy of copiesOf('openings', id)) {
      if (touched(copy.id)) continue
      const target = byId.openings.get(copy.id)
      if (target === undefined) continue
      openings.set(copy.id, openingIn(change, opening, target, copy, linked))
      reached.add(copy.copy)
    }
  }
  for (const id of patch.removeOpenings) {
    for (const copy of copiesOf('openings', id)) {
      if (touched(copy.id)) continue
      removeOpenings.add(copy.id)
      reached.add(copy.copy)
    }
  }
  for (const [id, change] of patch.items ?? []) {
    if (change.floor !== undefined) continue
    const item = (plan.items ?? []).find((it) => it.id === id)
    if (item === undefined) continue
    for (const copy of copiesOf('items', id)) {
      if (touched(copy.id)) continue
      items.set(copy.id, itemIn(change, copy))
      reached.add(copy.copy)
    }
  }
  for (const id of patch.removeItems ?? []) {
    for (const copy of copiesOf('items', id)) {
      if (touched(copy.id)) continue
      removeItems.add(copy.id)
      reached.add(copy.copy)
    }
  }

  for (const { place, fresh } of placed) {
    const made: Record<'walls' | 'rooms' | 'openings' | 'items', RawRecord[]> = { walls: [], rooms: [], openings: [], items: [] }
    let whole = true
    for (const part of added) {
      const record = addedIn(part, place, fresh, mapped, linked, byId.walls)
      if (record === null) {
        whole = false
        break
      }
      made[part.list].push(record)
    }
    const to = place.steps[place.steps.length - 1]!.to
    if (!whole) {
      missed.add(to)
      continue
    }
    addWalls.push(...made.walls)
    addRooms.push(...made.rooms)
    addOpenings.push(...made.openings)
    addItems.push(...made.items)
    reached.add(to)
  }

  for (const copy of reached) missed.delete(copy)
  if (reached.size === 0 && missed.size === 0) return { patch, reached: [], missed: [] }
  const said = [...patch.said]
  if (reached.size > 0) said.push(say('edit.linked.reached', { count: reached.size, copies: listed([...reached], 6) }))
  const notKept = [...(patch.notKept ?? [])]
  if (missed.size > 0) notKept.push(say('edit.linked.missed', { count: missed.size, copies: listed([...missed], 6) }))
  const next: Patch = {
    ...patch,
    walls,
    openings,
    rooms,
    removeOpenings,
    said,
    notKept,
    ...(items.size > 0 && { items }),
    ...(removeWalls.size > 0 && { removeWalls }),
    ...(removeRooms.size > 0 && { removeRooms }),
    ...(removeItems.size > 0 && { removeItems }),
    ...(addWalls.length > 0 && { addWalls }),
    ...(addRooms.length > 0 && { addRooms }),
    ...(addOpenings.length > 0 && { addOpenings }),
    ...(addItems.length > 0 && { addItems }),
  }
  return { patch: next, reached: [...reached], missed: [...missed] }
}

/** A wall's change on its copy: its new ends carried, the other way round when the copy runs so. */
function wallIn(change: WallChange, copy: PartCopy): WallChange {
  const { start, end, arc, ...rest } = change
  const next: { -readonly [K in keyof WallChange]: WallChange[K] } = { ...rest }
  const a = start === undefined ? undefined : carried(copy, start)
  const b = end === undefined ? undefined : carried(copy, end)
  if (copy.reversed) {
    if (b !== undefined) next.start = b
    if (a !== undefined) next.end = a
  } else {
    if (a !== undefined) next.start = a
    if (b !== undefined) next.end = b
  }
  // CMD-135: a curve taken out is taken out of every copy.
  if (arc === null) next.arc = null
  else if (arc !== undefined) next.arc = { centre: carried(copy, arc.centre), sweep: arc.sweep * (copy.flip !== copy.reversed ? -1 : 1) }
  return next
}

/** A room's change on its copy, its walls and the room it is part of mapped; null when one has no copy there. */
function roomIn(change: RoomChange, flip: boolean, wallCopy: (id: string) => string | null, roomCopy: (id: string) => string | null): RoomChange | null {
  const { number: _number, ...rest } = change
  void _number
  const next: RoomChange = { ...rest }
  if (change.boundary !== undefined) {
    const boundary = change.boundary.map(wallCopy)
    if (boundary.some((id) => id === null)) return null
    next.boundary = flip ? (boundary as string[]).reverse() : (boundary as string[])
  }
  if (typeof change.partOf === 'string') {
    const partOf = roomCopy(change.partOf)
    if (partOf === null) return null
    next.partOf = partOf
  }
  return next
}

/** An opening's change on its copy: its place along its wall's copy and its handing turned with it. */
function openingIn(change: OpeningChange, opening: Opening, target: Opening, copy: PartCopy, linked: LinkedParts): OpeningChange {
  const { anchor: _anchor, wall: _wall, ...rest } = change
  void _anchor
  void _wall
  const next: { -readonly [K in keyof OpeningChange]: OpeningChange[K] } = { ...rest }
  const width = typeof change.width === 'number' ? change.width : opening.width
  if (change.offset !== undefined || typeof change.width === 'number') {
    const offset = linked.offsetOn(opening.wall, change.offset ?? opening.offset, width, target.wall, copy)
    if (offset !== null) next.offset = r6(offset)
  }
  if (change.hinge !== undefined && copy.reversed) next.hinge = change.hinge === 'start' ? 'end' : 'start'
  if (change.swing !== undefined && copy.flip !== copy.reversed) next.swing = change.swing === 'left' ? 'right' : 'left'
  return next
}

/** An item's move on its copy: its place and turn carried. */
function itemIn(change: ItemChange, copy: PartCopy): ItemChange {
  return { ...change, at: carried(copy, change.at), turn: turnIn(copy, change.at, change.turn) }
}

/** A part the patch adds, with where it stands. */
interface AddedPart {
  readonly list: 'walls' | 'rooms' | 'openings' | 'items'
  readonly record: RawRecord
  readonly floor: string
  readonly point: Pair | null
  readonly room: string | null
}

/** The parts a patch adds, on one floor, with a point each stands at. */
function addedParts(plan: FloorPlan, patch: Patch): AddedPart[] {
  const newWalls = new Map((patch.addWalls ?? []).map((w) => [w['id'] as string, w]))
  const wallMiddle = (id: string): Pair | null => {
    const record = newWalls.get(id) ?? (plan.walls.find((w) => w.id === id) as unknown as RawRecord | undefined)
    if (record === undefined || !isPair(record['start']) || !isPair(record['end'])) return null
    return [(record['start'][0] + record['end'][0]) / 2, (record['start'][1] + record['end'][1]) / 2]
  }
  const floorOfWall = (id: string): string | null => {
    const record = newWalls.get(id) ?? (plan.walls.find((w) => w.id === id) as unknown as RawRecord | undefined)
    return record === undefined ? null : floorOf(record as { floor?: string })
  }
  const out: AddedPart[] = []
  for (const record of patch.addWalls ?? []) out.push({ list: 'walls', record, floor: floorOf(record as { floor?: string }), point: wallMiddle(record['id'] as string), room: null })
  for (const record of patch.addRooms ?? []) {
    const middles = (Array.isArray(record['boundary']) ? (record['boundary'] as string[]) : []).map(wallMiddle).filter((p): p is Pair => p !== null)
    const point: Pair | null = middles.length === 0 ? null : [middles.reduce((s, p) => s + p[0], 0) / middles.length, middles.reduce((s, p) => s + p[1], 0) / middles.length]
    out.push({ list: 'rooms', record, floor: floorOf(record as { floor?: string }), point, room: null })
  }
  for (const record of patch.addOpenings ?? []) {
    const wall = record['wall'] as string
    out.push({ list: 'openings', record, floor: floorOfWall(wall) ?? floorOf({}), point: wallMiddle(wall), room: null })
  }
  for (const record of patch.addItems ?? []) out.push({ list: 'items', record, floor: floorOf(record as { floor?: string }), point: isPair(record['at']) ? record['at'] : null, room: null })
  // Only parts added on one floor are carried, from the first part's place.
  const floor = out[0]?.floor
  return out.every((part) => part.floor === floor) ? out : []
}

/** A part added, as it is added on a copy; null when a part it names has no copy there. */
function addedIn(
  part: AddedPart,
  place: CopyPlace,
  fresh: ReadonlyMap<string, string>,
  mapped: (list: LinkedList, id: string, place: CopyPlace, fresh: ReadonlyMap<string, string>) => string | null,
  linked: LinkedParts,
  walls: ReadonlyMap<string, Wall>,
): RawRecord | null {
  const record: RawRecord = { ...part.record, id: fresh.get(part.record['id'] as string)! }
  if ('floor' in record || place.floor !== part.floor) record['floor'] = place.floor
  if (part.list === 'walls') {
    if (isPair(record['start'])) record['start'] = carried(place, record['start'])
    if (isPair(record['end'])) record['end'] = carried(place, record['end'])
    if (record['face'] !== undefined) delete record['face']
    const arc = record['arc'] as { centre?: unknown; sweep?: unknown } | undefined
    if (arc !== undefined && isPair(arc.centre) && typeof arc.sweep === 'number') record['arc'] = { ...arc, centre: carried(place, arc.centre), sweep: place.flip ? -arc.sweep : arc.sweep }
    return record
  }
  if (part.list === 'rooms') {
    for (const key of ['boundary'] as const) {
      if (!Array.isArray(record[key])) continue
      const ids = (record[key] as string[]).map((id) => mapped('walls', id, place, fresh))
      if (ids.some((id) => id === null)) return null
      record[key] = place.flip ? (ids as string[]).reverse() : ids
    }
    if (Array.isArray(record['holes'])) {
      const holes = (record['holes'] as string[][]).map((hole) => hole.map((id) => mapped('walls', id, place, fresh)))
      if (holes.some((hole) => hole.some((id) => id === null))) return null
      record['holes'] = place.flip ? (holes as string[][]).map((hole) => hole.reverse()) : holes
    }
    if (typeof record['partOf'] === 'string') {
      const partOf = mapped('rooms', record['partOf'], place, fresh)
      if (partOf === null) return null
      record['partOf'] = partOf
    }
    delete record['number']
    return record
  }
  if (part.list === 'openings') {
    const wallId = record['wall'] as string
    const wall = mapped('walls', wallId, place, fresh)
    if (wall === null) return null
    record['wall'] = wall
    delete record['anchor']
    const reversed = fresh.has(wallId) ? false : linked.copyIn('walls', wallId, place)?.reversed ?? false
    if (!fresh.has(wallId) && walls.has(wallId) && typeof record['offset'] === 'number' && typeof record['width'] === 'number') {
      const offset = linked.offsetOn(wallId, record['offset'], record['width'], wall, place)
      if (offset !== null) record['offset'] = r6(offset)
    }
    if (reversed && (record['hinge'] === 'start' || record['hinge'] === 'end')) record['hinge'] = record['hinge'] === 'start' ? 'end' : 'start'
    if (place.flip !== reversed && (record['swing'] === 'left' || record['swing'] === 'right')) record['swing'] = record['swing'] === 'left' ? 'right' : 'left'
    return record
  }
  const item = record as unknown as Item
  if (isPair(item.at)) {
    record['at'] = carried(place, item.at)
    record['turn'] = turnIn(place, item.at, item.turn ?? 0)
  }
  return record
}
