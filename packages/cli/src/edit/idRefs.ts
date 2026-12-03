/**
 * Where a plan names a part's id (WRT-102): `renameIdIn` gives a room's, wall's, opening's or
 * item's id another one in the plan as its file states it, in the part itself and in every place
 * that names it. The places are listed here by kind, so a field that comes to name a part is
 * added once, and the test that holds it to a plan naming every part everywhere fails until it is.
 *
 * Pure: the plan's JSON in, the plan's JSON out. It never changes what it was given.
 */

type RawRecord = Record<string, unknown>

/** The kinds of part an id can be changed on. */
export const ID_KINDS = ['room', 'wall', 'opening', 'item'] as const
export type IdKind = (typeof ID_KINDS)[number]

export interface IdRename {
  readonly kind: IdKind
  readonly from: string
  readonly to: string
}

export interface Renamed<T> {
  readonly plan: T
  /** How many places other than the part itself named the old id. */
  readonly moved: number
}

const isRecord = (value: unknown): value is RawRecord => typeof value === 'object' && value !== null && !Array.isArray(value)

export function renameIdIn<T extends RawRecord>(raw: T, rename: IdRename): Renamed<T> {
  const { kind, from, to } = rename
  let moved = 0
  /** The part's own id. */
  const own = (value: unknown): unknown => (value === from ? to : value)
  /** A place that names the part. */
  const ref = (value: unknown): unknown => {
    if (value !== from) return value
    moved++
    return to
  }
  const refs = (value: unknown): unknown => (Array.isArray(value) ? value.map(ref) : value)
  const nested = (value: unknown): unknown => (Array.isArray(value) ? value.map(refs) : value)
  const at = (record: RawRecord, key: string, change: (value: unknown) => unknown): RawRecord => (record[key] === undefined ? record : { ...record, [key]: change(record[key]) })
  const each = (value: unknown, change: (record: RawRecord) => RawRecord): unknown => (Array.isArray(value) ? value.map((item) => (isRecord(item) ? change(item) : item)) : value)
  const recordOf = (value: unknown, change: (record: RawRecord) => RawRecord): unknown => (isRecord(value) ? change(value) : value)

  const out: RawRecord = { ...raw }
  const put = (key: string, change: (value: unknown) => unknown): void => {
    if (out[key] !== undefined) out[key] = change(out[key])
  }

  // The parts themselves, and what a part's own fields name.
  if (kind === 'wall') {
    put('walls', (walls) => each(walls, (wall) => at(wall, 'id', own)))
    put('rooms', (rooms) => each(rooms, (room) => {
      let next = at(at(room, 'boundary', refs), 'holes', nested)
      next = at(next, 'finishes', (finishes) => recordOf(finishes, (f) => at(at(f, 'faces', (faces) => each(faces, (face) => at(face, 'wall', ref))), 'bands', (bands) => each(bands, (band) => at(band, 'wall', ref)))))
      return next
    }))
    put('openings', (openings) => each(openings, (opening) => at(opening, 'wall', ref)))
    put('patterns', (patterns) => each(patterns, (pattern) => at(pattern, 'wall', ref)))
    put('front', (front) => recordOf(front, (f) => at(f, 'wall', ref)))
    put('taped', (taped) => each(taped, (entry) => at(at(at(entry, 'wall', ref), 'from', refs), 'to', refs)))
  } else if (kind === 'room') {
    put('rooms', (rooms) => each(rooms, (room) => at(at(room, 'id', own), 'partOf', ref)))
    put('openings', (openings) => each(openings, (opening) => at(opening, 'anchor', (anchor) => recordOf(anchor, (a) => at(a, 'room', ref)))))
    put('floors', (floors) => each(floors, (floor) => at(floor, 'roof', (roof) => recordOf(roof, (r) => at(r, 'over', (over) => recordOf(over, (o) => at(o, 'rooms', refs)))))))
    put('annotations', (notes) => each(notes, (note) => at(note, 'room', ref)))
    put('views', (views) => each(views, (view) => at(view, 'target', (target) => recordOf(target, (t) => at(t, 'room', ref)))))
    put('taped', (taped) => each(taped, (entry) => at(entry, 'room', ref)))
    put('accessible', (accessible) => recordOf(accessible, (a) => at(at(a, 'rooms', refs), 'routes', (routes) => each(routes, (route) => at(at(route, 'from', ref), 'to', ref)))))
    put('flats', (flats) => each(flats, (flat) => at(flat, 'rooms', refs)))
    put('floorTypes', (types) => each(types, (type) => at(type, 'rooms', refs)))
    put('unitTypes', (types) => each(types, (type) => at(type, 'placements', (placements) => each(placements, (placement) => at(placement, 'rooms', refs)))))
    put('written', (written) => recordOf(written, (w) => at(w, 'boundaries', (boundaries) => recordOf(boundaries, (b) => {
      if (!Object.hasOwn(b, from) || Object.hasOwn(b, to)) return b
      return Object.fromEntries(Object.entries(b).map(([key, print]) => [key === from ? to : key, print]))
    }))))
  } else if (kind === 'opening') {
    put('openings', (openings) => each(openings, (opening) => at(opening, 'id', own)))
    put('front', (front) => recordOf(front, (f) => at(f, 'opening', ref)))
    put('items', (items) => each(items, (item) => at(item, 'pass', ref)))
  } else {
    put('items', (items) => each(items, (item) => at(item, 'id', own)))
    put('rooms', (rooms) => each(rooms, (room) => at(room, 'finishes', (finishes) => recordOf(finishes, (f) => at(f, 'bands', (bands) => each(bands, (band) => at(band, 'behind', ref)))))))
  }

  // Every kind: marks on the part, and the typical floors' and unit types' own parts.
  put('marks', (marks) => each(marks, (mark) => (mark['part'] === kind && mark['id'] === from ? (moved++, { ...mark, id: to }) : mark)))
  put('floorTypes', (types) => each(types, (type) => at(type, 'own', refs)))
  put('unitTypes', (types) => each(types, (type) => at(type, 'own', refs)))
  return { plan: out as T, moved }
}
