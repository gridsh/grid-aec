/**
 * CMD-152: three versions of a plan file merged part by part, as git's merge driver merges them
 * (`grid merge-plan`, `command/mergePlan.ts`).
 *
 * Git hands over the common ancestor, ours and theirs. Each list of parts (walls, openings,
 * rooms, items, floors, stairs and every other list whose parts have ids; `views` and `library`
 * by name) is matched by id across the three; every other field by its name, and a field that
 * holds fields (`site`, `display`, `types`) field by field. Then, part by part:
 *
 * - changed on one side only: that side's;
 * - added on one side: added; removed on one side and untouched on the other: removed;
 * - changed on both sides the same way: kept once (numbers the same to a tenth of a millimetre,
 *   in any key order);
 * - changed both ways, removed on one side and changed on the other, or added on both sides
 *   with different values: a conflict.
 *
 * A change on one side that breaks the other is a conflict too: a part that names a wall or a
 * floor the other side removed (a door added on a wall taken out), a room whose walls no longer
 * close round it, and an error the merged plan's check finds that neither side has on its own.
 * Every conflict says both sides' changes in words (`mergeWords.ts`); its parts are left as
 * ours, the rest is merged again and checked again, until nothing new is found. A merge that
 * cannot be settled that way is ours, whole.
 *
 * Derived data is rebuilt, never merged. A room's boundary (the walls round it, in order) is not
 * compared: it is worked out again against the merged walls, from the boundaries the three
 * versions gave the room, each side's change to the list taken in, and the first that closes
 * round the room is kept. A removed wall another part still names is left as ours, with the
 * rooms round it.
 * The record of how a plan written rooms first was written (`written`) is the side's that
 * changed it (ours where both did), its boundary prints those of the boundaries kept, so a room
 * Grid's own edits drew is not read as edited by hand.
 *
 * Pure: the three plans' text in, the merged plan and the conflicts out. Nothing is read or
 * written here; the command does that.
 */
import { indexPlan, tryRoomShape, type FloorPlan, type Issue, type PlanIndex } from '@ongrid/floorplan/geometry'
import { readPlanText } from '@ongrid/floorplan/types/jsonText'
import { boundaryPrint } from '@ongrid/floorplan/rooms'
import type { Said } from '@ongrid/floorplan/messages'
import { loadPlanText, PlanRefused, type LoadedPlan } from '../command/plan'
import { derivedOf, isRecord, keysOf, partKey, partsBy, same, type Json } from './mergeParts'
import { breaksSaid, clashSaid, togetherSaid, unclosedSaid, unitsSaid, type Breaking } from './mergeWords'

export type MergeSide = 'ours' | 'theirs'

/** The three versions git hands over: the common ancestor (`base`), ours and theirs. */
export interface MergeVersions<T> {
  readonly base: T
  readonly ours: T
  readonly theirs: T
}

/** How a part or a field was changed both ways. */
export type ClashKind = 'both' | 'removedOurs' | 'removedTheirs' | 'addedBoth'

/** A part or a field the merge cannot settle, as the merge met it. */
export interface Clash {
  readonly kind: ClashKind
  /** Where the field is, or the list the part is in: `['walls']`, `['site', 'latitude']`. */
  readonly path: readonly string[]
  /** The part's id (or name, in a list matched by name); null for a field. */
  readonly id: string | null
  readonly base: unknown
  readonly ours: unknown
  readonly theirs: unknown
}

/** One conflict: the parts it is about, by where they are in the file, and the line that says it. */
export interface MergeConflict {
  /** `walls["W07"]`, `openings["D9"]`, `site.latitude`. */
  readonly parts: readonly string[]
  readonly said: Said
}

export type MergeOutcome =
  /** Ours or theirs is not a plan: nothing is merged, and the file is left as ours. */
  | { readonly kind: 'unread'; readonly side: MergeSide; readonly why: string }
  | {
      readonly kind: 'merged'
      /** The plan as merged, every conflict's parts left as ours. */
      readonly plan: Json
      /** Whether the plan is ours as it was, so the file need not be written. */
      readonly asOurs: boolean
      readonly conflicts: readonly MergeConflict[]
      /** How many of their changes were taken in. */
      readonly taken: number
    }

/** The versions as JSON, and as Grid reads them: the words need the walls in metres. */
export interface ReadVersions {
  readonly raw: MergeVersions<Json>
  readonly plans: MergeVersions<FloorPlan | null>
}

/** The record of how a plan written rooms first was written: rebuilt, never merged (`stampOf`). */
const STAMP = 'written'
/** How many times the merge is run again with more parts left as ours before it gives ours whole. */
const ROUNDS_MOST = 12

/** Each list's parts by id, read once: the merge looks parts up in the same lists many times. */
const PARTS = new WeakMap<object, Map<string, Json>>()

function partsOf(value: unknown): Map<string, Json> {
  if (!Array.isArray(value)) return new Map()
  let parts = PARTS.get(value)
  if (parts === undefined) {
    parts = partsBy(value)
    PARTS.set(value, parts)
  }
  return parts
}

/** Whether every entry of a list is a part with its own `by`, each once. */
function uniqueBy(list: readonly unknown[], by: 'id' | 'name'): boolean {
  const seen = new Set<string>()
  for (const entry of list) {
    if (!isRecord(entry)) return false
    const key = entry[by]
    if (typeof key !== 'string' || seen.has(key)) return false
    seen.add(key)
  }
  return true
}

/** What the parts of the three lists are matched by, or null when they are no lists of parts. */
function listKey(base: unknown, ours: unknown, theirs: unknown): 'id' | 'name' | null {
  if (!Array.isArray(ours) || !Array.isArray(theirs) || (base !== undefined && !Array.isArray(base))) return null
  const lists = [ours, theirs, ...(base === undefined ? [] : [base as unknown[]])]
  for (const by of ['id', 'name'] as const) if (lists.every((list) => uniqueBy(list, by))) return by
  return null
}

/** How many parts or fields differ between two values, counted as the merge counts them. */
function changesIn(base: unknown, side: unknown, path: readonly string[]): number {
  if (same(base, side, derivedOf(path))) return 0
  if (isRecord(base) && isRecord(side)) {
    const keys = new Set([...Object.keys(base), ...Object.keys(side)])
    let count = 0
    for (const key of keys) if (!(path.length === 0 && key === STAMP)) count += changesIn(base[key], side[key], [...path, key])
    return count
  }
  const by = listKey(base, side, side)
  if (by !== null) {
    const before = partsBy(base, by)
    const after = partsBy(side, by)
    let count = 0
    for (const id of new Set([...before.keys(), ...after.keys()])) if (!same(before.get(id), after.get(id), derivedOf(path))) count += 1
    return count
  }
  return 1
}

/** One merge of the three versions, with the parts named in `forced` left as ours. */
class Walk {
  readonly clashes: Clash[] = []
  taken = 0
  constructor(private readonly forced: ReadonlySet<string>) {}

  /** Whether the part or field is left as ours. */
  isForced(key: string): boolean {
    return this.forced.has(key)
  }

  /** Whether a part or field at or inside this one is left as ours, so it cannot be taken whole. */
  forcedInside(key: string): boolean {
    for (const forced of this.forced) if (forced === key || forced.startsWith(`${key}[`) || forced.startsWith(`${key}.`)) return true
    return false
  }

  record(base: Json, ours: Json, theirs: Json, path: readonly string[] = []): Json {
    const out: Json = {}
    const keys = keysOf(ours, theirs)
    for (const key of keys) {
      if (path.length === 0 && key === STAMP) {
        // Rebuilt once the parts are merged (`stampOf`); kept in ours' place till then.
        if (ours[key] !== undefined) out[key] = ours[key]
        continue
      }
      const value = this.value([...path, key], base[key], ours[key], theirs[key])
      if (value !== undefined) out[key] = value
    }
    return out
  }

  private value(path: readonly string[], base: unknown, ours: unknown, theirs: unknown): unknown {
    const key = partKey(path, null)
    if (this.isForced(key)) return ours
    if (same(ours, theirs)) return ours
    const inside = this.forcedInside(key)
    if (!inside && same(base, ours)) {
      this.taken += changesIn(base, theirs, path)
      return theirs
    }
    if (!inside && same(base, theirs)) return ours
    if (isRecord(ours) && isRecord(theirs) && (base === undefined || isRecord(base))) return this.record(base ?? {}, ours, theirs, path)
    const by = listKey(base, ours, theirs)
    if (by !== null) return this.list(path, by, (base ?? []) as unknown[], ours as unknown[], theirs as unknown[])
    if (same(base, ours)) {
      this.taken += 1
      return theirs
    }
    if (same(base, theirs)) return ours
    this.clashes.push({ kind: clashKind(base, ours, theirs), path, id: null, base, ours, theirs })
    return ours
  }

  private list(path: readonly string[], by: 'id' | 'name', base: readonly unknown[], ours: readonly unknown[], theirs: readonly unknown[]): unknown[] {
    const ignore = derivedOf(path)
    const before = partsBy(base, by)
    const mine = partsBy(ours, by)
    const other = partsBy(theirs, by)
    const out: { readonly id: string; readonly value: unknown }[] = []
    for (const [id, part] of mine) {
      const value = this.part(path, id, before.get(id), part, other.get(id), ignore)
      if (value !== undefined) out.push({ id, value })
    }
    // Theirs' parts ours does not have: each added after the part theirs has before it, past
    // the parts ours added there, so ours' new parts come before theirs'.
    const order = [...other.keys()]
    order.forEach((id, i) => {
      if (mine.has(id)) return
      const value = this.part(path, id, before.get(id), undefined, other.get(id), ignore)
      if (value === undefined) return
      let at = 0
      for (let j = i - 1; j >= 0; j--) {
        const found = out.findIndex((entry) => entry.id === order[j])
        if (found >= 0) {
          at = found + 1
          break
        }
      }
      while (at < out.length && !before.has(out[at]!.id) && !other.has(out[at]!.id)) at += 1
      out.splice(at, 0, { id, value })
    })
    return out.map((entry) => entry.value)
  }

  private part(path: readonly string[], id: string, base: Json | undefined, ours: Json | undefined, theirs: Json | undefined, ignore: ReadonlySet<string> | undefined): unknown {
    if (this.isForced(partKey(path, id))) return ours
    if (same(ours, theirs, ignore)) return ours
    if (same(base, ours, ignore)) {
      this.taken += 1
      return theirs
    }
    if (same(base, theirs, ignore)) return ours
    this.clashes.push({ kind: clashKind(base, ours, theirs), path, id, base, ours, theirs })
    return ours
  }
}

function clashKind(base: unknown, ours: unknown, theirs: unknown): ClashKind {
  if (ours === undefined) return 'removedOurs'
  if (theirs === undefined) return 'removedTheirs'
  if (base === undefined) return 'addedBoth'
  return 'both'
}

// ---------------------------------------------------------------------------------------------
// A change on one side that breaks the other: a part that names a wall or a floor the other
// side removed.

/** The fields that name another part, and the list that part is in. */
const NAMES: ReadonlyArray<readonly [field: string, list: string, from: string | null]> = [
  ['wall', 'walls', null],
  ['floor', 'floors', null],
  ['through', 'floors', 'walls'],
]

/** Which side a merged part came from as a change of its own, or null when it is as it was. */
function changedBy(path: readonly string[], id: string, part: Json, raw: MergeVersions<Json>): MergeSide | null {
  const ignore = derivedOf(path)
  const of = (version: Json): Json | undefined => partsOf(version[path[0]!]).get(id)
  const base = of(raw.base)
  for (const side of ['theirs', 'ours'] as const) {
    const version = of(raw[side])
    if (same(part, version, ignore) && !same(version, base, ignore)) return side
  }
  return null
}

function brokenNames(plan: Json, raw: MergeVersions<Json>): Breaking[] {
  const found = new Map<string, { target: Breaking['target']; remover: MergeSide; by: MergeSide; parts: Breaking['parts'][number][] }>()
  for (const [list, value] of Object.entries(plan)) {
    if (!Array.isArray(value)) continue
    for (const part of value) {
      if (!isRecord(part) || typeof part['id'] !== 'string') continue
      for (const [field, target, from] of NAMES) {
        if (list === target || (from !== null && from !== list)) continue
        const named = part[field]
        if (typeof named !== 'string' || partsOf(plan[target]).has(named)) continue
        const by = changedBy([list], part['id'], part, raw)
        if (by === null) continue
        const remover: MergeSide = by === 'ours' ? 'theirs' : 'ours'
        const had = (version: Json): boolean => partsOf(version[target]).has(named)
        if (!had(raw.base) || had(raw[remover]) || !had(raw[by])) continue
        const key = `${target}\u0000${named}\u0000${remover}`
        const entry = found.get(key) ?? { target: { list: target, id: named, part: partsOf(raw.base[target]).get(named) }, remover, by, parts: [] }
        entry.parts.push({ list, id: part['id'], part, added: !partsOf(raw.base[list]).has(part['id']) })
        found.set(key, entry)
      }
    }
  }
  return [...found.values()]
}

/**
 * The rooms a removed wall stood round, in any version: the removal changed them with it (a room
 * taken out, or one run on past where the wall was), so they are left as ours with it.
 */
function roomsRound(target: Breaking['target'], raw: MergeVersions<Json>): string[] {
  if (target.list !== 'walls') return []
  const ids = new Set<string>()
  for (const version of [raw.base, raw.ours, raw.theirs]) {
    for (const [id, room] of partsOf(version['rooms'])) {
      const ring = ringOf(room)
      if (ring !== undefined && [...ring.boundary, ...(ring.holes ?? []).flat()].includes(target.id)) ids.add(id)
    }
  }
  return [...ids].sort().map((id) => partKey(['rooms'], id))
}

// ---------------------------------------------------------------------------------------------
// Rooms' boundaries, worked out again against the merged walls.

/** A room's walls in order, and the walls of its holes. */
interface Ring {
  readonly boundary: readonly string[]
  readonly holes: readonly (readonly string[])[] | undefined
}

function ringOf(room: Json | undefined): Ring | undefined {
  if (room === undefined || !Array.isArray(room['boundary'])) return undefined
  const holes = room['holes']
  return { boundary: room['boundary'] as string[], holes: Array.isArray(holes) ? (holes as string[][]) : undefined }
}

/** The longest run of ids two lists share, as pairs of places. */
function commonPairs(a: readonly string[], b: readonly string[]): Map<number, number> {
  const rows = a.length + 1
  const cols = b.length + 1
  const table = new Array<number>(rows * cols).fill(0)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] = a[i] === b[j] ? table[(i + 1) * cols + j + 1]! + 1 : Math.max(table[(i + 1) * cols + j]!, table[i * cols + j + 1]!)
    }
  }
  const pairs = new Map<number, number>()
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      pairs.set(i, j)
      i += 1
      j += 1
    } else if (table[(i + 1) * cols + j]! >= table[i * cols + j + 1]!) i += 1
    else j += 1
  }
  return pairs
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, i) => id === b[i])

/** Both sides' changes to a list taken in, where they change different stretches of it; null where they meet. */
export function mergeSequence(base: readonly string[], ours: readonly string[], theirs: readonly string[]): string[] | null {
  const toOurs = commonPairs(base, ours)
  const toTheirs = commonPairs(base, theirs)
  const out: string[] = []
  let b = 0
  let o = 0
  let t = 0
  const stable = [...base.keys()].filter((i) => toOurs.has(i) && toTheirs.has(i))
  for (const s of [...stable, base.length]) {
    const oEnd = s === base.length ? ours.length : toOurs.get(s)!
    const tEnd = s === base.length ? theirs.length : toTheirs.get(s)!
    const was = base.slice(b, s)
    const mine = ours.slice(o, oEnd)
    const other = theirs.slice(t, tEnd)
    if (sameList(mine, was)) out.push(...other)
    else if (sameList(other, was) || sameList(mine, other)) out.push(...mine)
    else return null
    if (s < base.length) out.push(base[s]!)
    b = s + 1
    o = oEnd + 1
    t = tEnd + 1
  }
  return out
}

/** A ring of walls with both sides' changes taken in, read from a wall all three share. */
function mergeRing(base: readonly string[], ours: readonly string[], theirs: readonly string[]): string[] | null {
  const anchor = base.find((id) => ours.includes(id) && theirs.includes(id))
  if (anchor === undefined) return null
  const from = (list: readonly string[]): string[] => {
    const at = list.indexOf(anchor)
    return [...list.slice(at), ...list.slice(0, at)]
  }
  return mergeSequence(from(base), from(ours), from(theirs))
}

/** The ring both sides' changes give, or undefined where they cannot both be taken in. */
function bothRings(base: Ring | undefined, ours: Ring | undefined, theirs: Ring | undefined): Ring | undefined {
  if (same(ours, theirs)) return ours
  if (same(base, ours)) return theirs
  if (same(base, theirs)) return ours
  if (base === undefined || ours === undefined || theirs === undefined) return undefined
  const boundary = mergeRing(base.boundary, ours.boundary, theirs.boundary)
  if (boundary === null) return undefined
  const holes = same(base.holes, ours.holes) ? theirs.holes : same(base.holes, theirs.holes) || same(ours.holes, theirs.holes) ? ours.holes : undefined
  if (holes === undefined && !(ours.holes === undefined && theirs.holes === undefined)) return undefined
  return { boundary, holes }
}

/** The rings a room may take in the merged plan, the first the one both sides' changes give. */
function ringsFor(id: string, raw: MergeVersions<Json>, oursFirst: boolean): Ring[] {
  const of = (version: Json): Ring | undefined => ringOf(partsOf(version['rooms']).get(id))
  const base = of(raw.base)
  const ours = of(raw.ours)
  const theirs = of(raw.theirs)
  const out: Ring[] = []
  for (const ring of [oursFirst ? ours : bothRings(base, ours, theirs), ours, theirs, base]) {
    if (ring !== undefined && !out.some((kept) => same(kept, ring))) out.push(ring)
  }
  return out
}

/** The room with this ring, as the plan file writes it: a new object, its fields in their order. */
function withRing(room: Json, ring: Ring): Json {
  const next: Json = { ...room, boundary: [...ring.boundary] }
  if (ring.holes === undefined) delete next['holes']
  else next['holes'] = ring.holes.map((hole) => [...hole])
  return next
}

/** Each room given the first ring whose walls the merged plan has. */
function placeRings(plan: Json, raw: MergeVersions<Json>, walk: Walk): void {
  if (!Array.isArray(plan['rooms'])) return
  const walls = partsOf(plan['walls'])
  const known = (ring: Ring): boolean => ring.boundary.every((id) => walls.has(id)) && (ring.holes ?? []).every((hole) => hole.every((id) => walls.has(id)))
  plan['rooms'] = (plan['rooms'] as unknown[]).map((room) => {
    if (!isRecord(room) || typeof room['id'] !== 'string') return room
    const ring = ringsFor(room['id'], raw, walk.isForced(partKey(['rooms'], room['id']))).find(known)
    return ring === undefined || same(ringOf(room), ring) ? room : withRing(room, ring)
  })
}

/** Whether a room closes round its floor with this ring, in a plan as Grid reads it. */
function closes(room: FloorPlan['rooms'][number], ring: Ring, index: PlanIndex): boolean {
  const next = { ...room, boundary: [...ring.boundary], ...(ring.holes === undefined ? { holes: undefined } : { holes: ring.holes.map((hole) => [...hole]) }) }
  return tryRoomShape(next, index) !== null
}

/** A room whose walls close round it in no ring, though they did in ours or theirs. */
interface Unclosed {
  readonly id: string
  readonly room: Json
  /** The walls of the rings it had in the three versions. */
  readonly walls: readonly string[]
}

/**
 * Each room whose ring does not close round it given the next ring that does. Returns the rooms
 * that close in none, though they closed in ours or theirs; `plan` is changed in place.
 */
function closeRings(plan: Json, read: LoadedPlan, raw: MergeVersions<Json>, sides: MergeVersions<LoadedPlan | null>, walk: Walk): { readonly changed: boolean; readonly unclosed: readonly Unclosed[] } {
  if (!Array.isArray(plan['rooms'])) return { changed: false, unclosed: [] }
  const index = indexPlan(read.plan)
  const parsed = new Map(read.plan.rooms.map((room) => [room.id, room] as const))
  const walls = new Set(read.plan.walls.map((wall) => wall.id))
  const indexes = new Map<LoadedPlan, PlanIndex>()
  const closedIn = (side: LoadedPlan | null, id: string): boolean => {
    const room = side?.plan.rooms.find((r) => r.id === id)
    if (side === null || room === undefined) return false
    const sideIndex = indexes.get(side) ?? indexPlan(side.plan)
    indexes.set(side, sideIndex)
    return tryRoomShape(room, sideIndex) !== null
  }
  let changed = false
  const unclosed: Unclosed[] = []
  plan['rooms'] = (plan['rooms'] as unknown[]).map((room) => {
    if (!isRecord(room) || typeof room['id'] !== 'string') return room
    const id = room['id']
    const reading = parsed.get(id)
    const now = ringOf(room)
    if (reading === undefined || now === undefined) return room
    if (now.boundary.every((wall) => walls.has(wall)) && closes(reading, now, index)) return room
    const rings = ringsFor(id, raw, walk.isForced(partKey(['rooms'], id)))
    const ring = rings.find((r) => r.boundary.every((wall) => walls.has(wall)) && closes(reading, r, index))
    if (ring !== undefined) {
      changed = true
      return withRing(room, ring)
    }
    if (closedIn(sides.ours, id) || closedIn(sides.theirs, id)) {
      unclosed.push({ id, room, walls: [...new Set(rings.flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()]))] })
    }
    return room
  })
  return { changed, unclosed }
}

// ---------------------------------------------------------------------------------------------
// The record of how the plan was written, rebuilt.

/**
 * The merged plan's `written`: the record of the side whose record was changed (ours where both
 * were), with a print for each room whose boundary is one of the three versions' (that
 * version's print), or one Grid worked out again (printed as Grid prints its own).
 */
function stampOf(plan: Json, raw: MergeVersions<Json>): Json | undefined {
  const stamps = { base: raw.base[STAMP], ours: raw.ours[STAMP], theirs: raw.theirs[STAMP] }
  const bare = (stamp: unknown): unknown => (isRecord(stamp) ? { ...stamp, boundaries: undefined } : stamp)
  const chosen = same(bare(stamps.base), bare(stamps.ours)) ? stamps.theirs : stamps.ours
  if (!isRecord(chosen)) return undefined
  if (!isRecord(chosen['boundaries']) || !Array.isArray(plan['rooms'])) return chosen
  const prints: Record<string, string> = {}
  for (const room of plan['rooms'] as unknown[]) {
    if (!isRecord(room) || typeof room['id'] !== 'string' || !Array.isArray(room['boundary'])) continue
    const id = room['id']
    const ring = ringOf(room)
    let matched = false
    let print: string | undefined
    for (const side of ['ours', 'theirs', 'base'] as const) {
      if (!same(ringOf(partsOf(raw[side]['rooms']).get(id)), ring)) continue
      matched = true
      const stamp = stamps[side]
      const kept = isRecord(stamp) && isRecord(stamp['boundaries']) ? stamp['boundaries'][id] : undefined
      if (typeof kept === 'string') {
        print = kept
        break
      }
    }
    if (!matched) print = boundaryPrint({ boundary: room['boundary'] as string[] })
    if (print !== undefined) prints[id] = print
  }
  return { ...chosen, boundaries: prints }
}

function withStamp(plan: Json, raw: MergeVersions<Json>): void {
  const stamp = stampOf(plan, raw)
  if (stamp === undefined) delete plan[STAMP]
  else plan[STAMP] = stamp
}

// ---------------------------------------------------------------------------------------------
// The merged plan read and checked.

const LIST_OF: Readonly<Record<Issue['entity'], string | null>> = {
  wall: 'walls',
  room: 'rooms',
  opening: 'openings',
  floor: 'floors',
  item: 'items',
  stair: 'stairs',
  pattern: 'patterns',
  flat: 'flats',
  plan: null,
}

const faultKey = (issue: Issue): string => `${issue.code}\u0000${issue.entity}\u0000${issue.id}`

/** The errors the check finds in a plan, by code and part. */
function errorsOf(plan: LoadedPlan | null): Set<string> {
  return new Set((plan?.issues ?? []).filter((issue) => issue.severity === 'error').map(faultKey))
}

/**
 * The parts an error is about, with what they stand on and what stands on them: an opening's wall
 * and the other openings in it (an error names one of two openings that overlap), a room's walls,
 * a wall's openings.
 */
function faultParts(issue: Issue, plan: Json): string[] {
  const list = LIST_OF[issue.entity]
  if (list === null) return []
  const keys = [partKey([list], issue.id)]
  const part = partsOf(plan[list]).get(issue.id)
  const openingsIn = (wall: string): string[] =>
    [...partsOf(plan['openings']).values()].flatMap((opening) => (opening['wall'] === wall && typeof opening['id'] === 'string' ? [partKey(['openings'], opening['id'])] : []))
  if (issue.entity === 'opening' && typeof part?.['wall'] === 'string') keys.push(partKey(['walls'], part['wall']), ...openingsIn(part['wall']))
  if (issue.entity === 'room') for (const wall of ringOf(part)?.boundary ?? []) keys.push(partKey(['walls'], wall))
  if (issue.entity === 'wall') keys.push(...openingsIn(issue.id))
  return [...new Set(keys)]
}

/** The value a part or field has at a key in a version, for the keys `partKey` writes. */
function valueAt(version: Json, key: string): unknown {
  const match = /^(.*?)\[("(?:[^"\\]|\\.)*")\]$/.exec(key)
  const [path, id] = match === null ? [key, null] : [match[1]!, JSON.parse(match[2]!) as string]
  let value: unknown = version
  for (const name of path.split('.')) value = isRecord(value) ? value[name] : undefined
  if (id === null) return value
  return partsOf(value).get(id) ?? partsBy(value, 'name').get(id)
}

function textOf(plan: Json): string {
  return `${JSON.stringify(plan, null, 2)}\n`
}

/** Reads a side of the merge, or says why it is no plan. */
function readSide(text: string, file: string): { readonly raw: Json; readonly loaded: LoadedPlan } {
  const loaded = loadPlanText(null, file, text, file)
  const read = readPlanText(text)
  return { raw: read.ok && isRecord(read.value) ? read.value : {}, loaded }
}

/** The ancestor: none (an empty file, as git gives one when both sides added the file) is no parts. */
function readBase(text: string, file: string): { readonly raw: Json; readonly loaded: LoadedPlan | null } {
  if (text.trim() === '') return { raw: {}, loaded: null }
  try {
    return readSide(text, file)
  } catch (error) {
    if (!(error instanceof PlanRefused)) throw error
    const read = readPlanText(text)
    return { raw: read.ok && isRecord(read.value) ? read.value : {}, loaded: null }
  }
}

/**
 * The three versions' texts merged part by part. `file` is the plan's path, as git names it, for
 * what is said of it.
 */
export function mergePlanTexts(texts: MergeVersions<string>, file: string): MergeOutcome {
  const base = readBase(texts.base, file)
  let ours: ReturnType<typeof readSide>
  let theirs: ReturnType<typeof readSide>
  try {
    ours = readSide(texts.ours, file)
  } catch (error) {
    if (error instanceof PlanRefused) return { kind: 'unread', side: 'ours', why: error.message }
    throw error
  }
  try {
    theirs = readSide(texts.theirs, file)
  } catch (error) {
    if (error instanceof PlanRefused) return { kind: 'unread', side: 'theirs', why: error.message }
    throw error
  }
  return mergePlans({ base: base.raw, ours: ours.raw, theirs: theirs.raw }, { base: base.loaded, ours: ours.loaded, theirs: theirs.loaded }, file)
}

/** The three plans merged part by part; `loaded` is each as Grid reads it (the ancestor may be null). */
export function mergePlans(raw: MergeVersions<Json>, loaded: MergeVersions<LoadedPlan | null>, file: string): Extract<MergeOutcome, { kind: 'merged' }> {
  const read: ReadVersions = { raw, plans: { base: loaded.base?.plan ?? null, ours: loaded.ours?.plan ?? null, theirs: loaded.theirs?.plan ?? null } }
  const asOurs = (conflicts: readonly MergeConflict[]): Extract<MergeOutcome, { kind: 'merged' }> => ({ kind: 'merged', plan: raw.ours, asOurs: true, conflicts, taken: 0 })
  const unitsOf = (plan: Json): string => (typeof plan['units'] === 'string' ? plan['units'] : 'm')
  if (unitsOf(raw.ours) !== unitsOf(raw.theirs)) {
    return asOurs([{ parts: ['units'], said: unitsSaid(unitsOf(raw.ours), unitsOf(raw.theirs)) }])
  }

  const forced = new Set<string>()
  const conflicts: MergeConflict[] = []
  const said = new Set<string>()
  const add = (conflict: MergeConflict): void => {
    const key = JSON.stringify(conflict.said)
    if (said.has(key)) return
    said.add(key)
    conflicts.push(conflict)
  }
  const known = new Set([...errorsOf(loaded.ours), ...errorsOf(loaded.theirs)])

  for (let round = 0; round < ROUNDS_MOST; round++) {
    const walk = new Walk(forced)
    const plan = walk.record(raw.base, raw.ours, raw.theirs)
    if (walk.taken === 0 && walk.clashes.length === 0 && conflicts.length === 0) return asOurs([])

    // Parts changed both ways.
    for (const clash of walk.clashes) {
      const key = partKey(clash.path, clash.id)
      add({ parts: [key], said: clashSaid(clash, read) })
      forced.add(key)
    }
    // A part that names a wall or a floor the other side removed.
    const broken = brokenNames(plan, raw)
    for (const breaking of broken) {
      const keys = [partKey([breaking.target.list], breaking.target.id), ...breaking.parts.map((part) => partKey([part.list], part.id)), ...roomsRound(breaking.target, raw)]
      add({ parts: keys, said: breaksSaid(breaking) })
      for (const key of keys) forced.add(key)
    }
    if (walk.clashes.length > 0 || broken.length > 0) continue

    // Derived data, worked out again; then the plan read and checked.
    placeRings(plan, raw, walk)
    withStamp(plan, raw)
    let merged: LoadedPlan
    try {
      merged = loadPlanText(null, file, textOf(plan), file)
      const rings = closeRings(plan, merged, raw, loaded, walk)
      if (rings.unclosed.length > 0) {
        // Each room left as ours with its walls, and the merge run again; ours whole when that leaves nothing new.
        const before = forced.size
        for (const room of rings.unclosed) {
          const keys = [partKey(['rooms'], room.id), ...room.walls.map((wall) => partKey(['walls'], wall))]
          add({ parts: keys, said: unclosedSaid(room.room, room.walls, read) })
          for (const key of keys) forced.add(key)
        }
        if (forced.size === before) break
        continue
      }
      if (rings.changed) {
        withStamp(plan, raw)
        merged = loadPlanText(null, file, textOf(plan), file)
      }
    } catch (error) {
      if (!(error instanceof PlanRefused)) throw error
      add({ parts: [], said: togetherSaid(error.message) })
      return asOurs(conflicts)
    }
    const faults = merged.issues.filter((issue) => issue.severity === 'error' && !known.has(faultKey(issue)))
    if (faults.length === 0) return { kind: 'merged', plan, asOurs: same(plan, raw.ours), conflicts, taken: walk.taken }
    // An error neither side has alone: its parts left as ours, and the merge run again.
    let more = false
    for (const fault of faults) {
      const keys = faultParts(fault, plan)
      add({ parts: keys, said: togetherSaid(fault.said) })
      for (const key of keys) {
        if (forced.has(key) || same(valueAt(plan, key), valueAt(raw.ours, key), derivedOf([key.replace(/\[.*$/, '')]))) continue
        forced.add(key)
        more = true
      }
    }
    if (!more) break
  }
  return asOurs(conflicts)
}

/** The plan as the file writes it. */
export function mergedText(plan: Json): string {
  return textOf(plan)
}
