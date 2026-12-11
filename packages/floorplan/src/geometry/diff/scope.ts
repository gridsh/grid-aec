/**
 * Did an edit stay inside the area the assistant said it was editing?
 *
 * Targets come from the assistant, not from parsing what the user typed: this
 * only checks a list. What may change is the named rooms, every wall on their
 * boundary in either version, the openings on those walls, the rooms that
 * share one of those walls (a bigger kitchen has to push into its neighbour),
 * and everything on a named floor. Everything else must stay as it was.
 *
 * Three refinements. A neighbour may change shape,
 * because the named room pushes into it, but not disappear or be renamed. An
 * entity outside the area that the edit broke is returned as an issue, since
 * it was fine before the turn. And an id that changed with nothing else is not
 * an edit the user should see: the pair's changes are dropped and the
 * `suspected_id_churn` issue stays, so the id can be logged or fixed.
 *
 * A wall outside the area that was only trimmed to stay joined to a wall inside
 * it is not an edit either: one end moved along its own
 * axis and sat on the same inside wall before and after, with nothing else
 * changed. A bigger study shortens the living room wall that meets it, and
 * putting that wall back would leave the living room open.
 *
 * Movements under a centimetre are not edits, so rounding noise does not raise
 * a warning. Nothing named means nothing checked: no area is guessed.
 */

import type { FloorPlan, Opening, PlanIndex, Room, Wall } from '../plan'
import { indexPlan, roomWallIds } from '../plan'
import { columnRoom } from '../columns'
import { itemRoom, roomShapes } from '../items'
import { DEFAULT_FLOOR, floorOf, planFloors } from '../floors'
import { floorElevations } from '../elevations'
import { openingMiddle } from '../floorFall'
import { withPatterns } from '../patterns'
import { roomFloorArea, tryRoomPolygon } from '../room'
import { openingFaces } from '../rules/doors'
import type { Vec2 } from '../vec2'
import { wallLength } from '../wall'
import { alignPlans } from './place'
import { compareIssues, compareRefs } from './order'
import { openingProps, roomProps, wallProps } from './props'
import { assess, assessmentIssues } from './validity'
import { TOLERANCES, tolerance } from '../tolerances'
import type {
  DiffIssue,
  EntityRef,
  PlanChange,
  PlanDiff,
  PropChange,
  PropValue,
  ScopeOptions,
  ScopeResult,
  ScopeTargets
} from './types'

/** A centimetre: below this, a movement is rounding, not an edit. */
export const MIN_MOVEMENT_M = TOLERANCES.diffMovement.value

/** How far a numeric property moved, or null if it is not a number or a point. */
function distanceOf(before: PropValue, after: PropValue): number | null {
  if (typeof before === 'number' && typeof after === 'number') return Math.abs(after - before)
  if (
    Array.isArray(before) &&
    Array.isArray(after) &&
    before.length === 2 &&
    after.length === 2 &&
    typeof before[0] === 'number' &&
    typeof after[0] === 'number'
  ) {
    return Math.max(
      Math.abs((after[0] as number) - (before[0] as number)),
      Math.abs((after[1] as number) - (before[1] as number))
    )
  }
  return null
}

/** True when every property moved less than `minMovement`; true for no properties. */
function allTiny(props: readonly PropChange[], minMovement: number): boolean {
  return props.every((prop) => {
    const moved = distanceOf(prop.before, prop.after)
    return moved !== null && moved < minMovement
  })
}

/** True when the change is nothing but small movements. */
function onlyTinyMovements(change: PlanChange, minMovement: number): boolean {
  if (change.kind !== 'modified' || change.props.length === 0) return false
  return allTiny(change.props, minMovement)
}

/** Whether `p` lies on the segment from `a` to `b`, within `tolerance`. */
function onSegment(
  p: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
  tolerance: number
): boolean {
  const ax = b[0] - a[0]
  const ay = b[1] - a[1]
  const lengthSquared = ax * ax + ay * ay
  const along = lengthSquared === 0 ? 0 : ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay) / lengthSquared
  const t = Math.min(1, Math.max(0, along))
  return Math.hypot(a[0] + t * ax - p[0], a[1] + t * ay - p[1]) <= tolerance
}

/**
 * A wall change that is only one end sliding along the wall's own axis while it
 * stays on the same wall from `area`, in both versions and on the same floor.
 */
function trimmedToStayJoined(
  change: PlanChange,
  base: FloorPlan,
  head: FloorPlan,
  area: ReadonlySet<string>,
  tolerance: number
): boolean {
  if (change.entity.type !== 'wall' || change.kind !== 'modified' || change.motion?.kind !== 'resized') return false
  const moved = change.motion.fixedEnd === 'start' ? 'end' : 'start'
  if (change.props.length !== 1 || change.props[0]!.key !== moved) return false
  const id = change.entity.id
  const was = base.walls.find((w) => w.id === id)
  const is = head.walls.find((w) => w.id === id)
  if (!was || !is) return false
  return [...area].some((joinedId) => {
    if (joinedId === id) return false
    const joinedWas = base.walls.find((w) => w.id === joinedId)
    const joinedIs = head.walls.find((w) => w.id === joinedId)
    if (!joinedWas || !joinedIs) return false
    if (floorOf(joinedWas) !== floorOf(was) || floorOf(joinedIs) !== floorOf(is)) return false
    return (
      onSegment(was[moved], joinedWas.start, joinedWas.end, tolerance) &&
      onSegment(is[moved], joinedIs.start, joinedIs.end, tolerance)
    )
  })
}

const reversed = (wall: Wall): Wall => ({ ...wall, start: wall.end, end: wall.start })

/**
 * The churn pairs that are the same entity apart from its id, as earlier id ->
 * later id. Walls first, so a door or a room on a renamed wall is read through
 * the new id. A wall may also be listed end to start.
 */
function idOnlyRenames(
  diff: PlanDiff,
  base: FloorPlan,
  head: FloorPlan,
  minMovement: number
): Map<string, string> {
  const renames = new Map<string, string>()
  const pairs = diff.issues
    .filter((issue) => issue.code === 'suspected_id_churn' && issue.entities.length === 2)
    .map((issue) => [issue.entities[0]!, issue.entities[1]!] as const)
  const find = <T extends { readonly id: string }>(items: readonly T[], id: string) =>
    items.find((item) => item.id === id)

  for (const [removed, added] of pairs) {
    if (removed.type !== 'wall') continue
    const was = find<Wall>(base.walls, removed.id)
    const is = find<Wall>(head.walls, added.id)
    if (!was || !is) continue
    const same =
      allTiny(wallProps(was, is, 0), minMovement) ||
      allTiny(wallProps(reversed(was), is, 0), minMovement)
    if (same) renames.set(removed.id, added.id)
  }
  for (const [removed, added] of pairs) {
    if (removed.type === 'opening') {
      const was = find<Opening>(base.openings, removed.id)
      const is = find<Opening>(head.openings, added.id)
      if (was && is && allTiny(residual(openingProps(was, is, 0), renames), minMovement)) {
        renames.set(removed.id, added.id)
      }
    } else if (removed.type === 'room') {
      const was = find<Room>(base.rooms, removed.id)
      const is = find<Room>(head.rooms, added.id)
      if (was && is && allTiny(residual(roomProps(was, is, 0), renames), minMovement)) {
        renames.set(removed.id, added.id)
      }
    }
  }
  return renames
}

/** The properties left once a host or a boundary that only changed ids is set aside. */
function residual(props: readonly PropChange[], renames: ReadonlyMap<string, string>): PropChange[] {
  const renamed = (id: string): string => renames.get(id) ?? id
  return props.filter((prop) => {
    if (prop.key === 'wall' && typeof prop.before === 'string') {
      return renamed(prop.before) !== prop.after
    }
    if (prop.key === 'boundary' && Array.isArray(prop.before) && Array.isArray(prop.after)) {
      const before = (prop.before as readonly string[]).map(renamed)
      const after = prop.after as readonly string[]
      return before.length !== after.length || before.some((id, i) => id !== after[i])
    }
    return true
  })
}

export function changesOutsideScope(
  diff: PlanDiff,
  base: FloorPlan,
  head: FloorPlan,
  targets: ScopeTargets,
  options: ScopeOptions = {}
): ScopeResult {
  const named = [...new Set(targets.rooms)]
  const floors = new Set(targets.floors ?? [])
  if (named.length === 0 && floors.size === 0) return { checked: false, changes: [], issues: [] }

  const minMovement = options.minMovement ?? tolerance('diffMovement')
  const issues: DiffIssue[] = []

  // The named rooms, as either version has them.
  const roomsIn = [...base.rooms, ...head.rooms]
  const known = new Set(roomsIn.map((r) => r.id))
  for (const id of named) {
    if (known.has(id)) continue
    issues.push({
      code: 'unknown_target',
      message: `The assistant named room ${id}, which is in neither plan`,
      entities: [{ type: 'room', id }]
    })
  }
  const namedRooms = new Set(named.filter((id) => known.has(id)))

  const walls = new Set<string>()
  for (const room of roomsIn) {
    if (namedRooms.has(room.id)) for (const id of roomWallIds(room)) walls.add(id)
  }
  const rooms = new Set(namedRooms)
  for (const room of roomsIn) {
    if (roomWallIds(room).some((id) => walls.has(id))) rooms.add(room.id)
  }
  const openings = new Set<string>()
  for (const opening of [...base.openings, ...head.openings]) {
    if (walls.has(opening.wall)) openings.add(opening.id)
  }

  const wallFloor = new Map<string, string>()
  for (const wall of [...base.walls, ...head.walls]) wallFloor.set(wall.id, floorOf(wall))
  const roomFloor = new Map<string, string>()
  for (const room of [...base.rooms, ...head.rooms]) roomFloor.set(room.id, floorOf(room))
  const openingFloor = new Map<string, string>()
  for (const opening of [...base.openings, ...head.openings]) {
    openingFloor.set(opening.id, wallFloor.get(opening.wall) ?? DEFAULT_FLOOR.id)
  }

  // CNT-74: a fixture or a column is in the area when it stands in a room that is, on either side.
  const standing = new Set<string>()
  const partFloor = new Map<string, string>()
  for (const plan of [base, head]) {
    const shapes = roomShapes(indexPlan(plan))
    for (const item of plan.items ?? []) {
      partFloor.set(item.id, floorOf(item))
      const room = itemRoom(item, shapes)
      if (room !== null && rooms.has(room.id)) standing.add(item.id)
    }
    for (const column of plan.columns ?? []) {
      partFloor.set(column.id, floorOf(column))
      const room = columnRoom(column, shapes)
      if (room !== null && rooms.has(room.id)) standing.add(column.id)
    }
  }

  /** Whether one entity, changed or not, is in the area the assistant named. */
  const inside = (ref: EntityRef): boolean => {
    switch (ref.type) {
      case 'wall':
        return walls.has(ref.id) || floors.has(wallFloor.get(ref.id) ?? '')
      case 'opening':
        return openings.has(ref.id) || floors.has(openingFloor.get(ref.id) ?? '')
      case 'room':
        return rooms.has(ref.id) || floors.has(roomFloor.get(ref.id) ?? '')
      case 'floor':
        return floors.has(ref.id)
      case 'item':
      case 'column':
        return standing.has(ref.id) || floors.has(partFloor.get(ref.id) ?? '')
    }
  }

  // An id that changed and nothing else: neither of the pair's changes is an edit.
  const renames = idOnlyRenames(diff, base, head, minMovement)
  const renamedIds = new Set([...renames.keys(), ...renames.values()])
  const onlyRenamed = (change: PlanChange): boolean =>
    renamedIds.has(change.entity.id) ||
    (change.kind === 'modified' &&
      change.props.length > 0 &&
      allTiny(residual(change.props, renames), minMovement))

  // A room in the area only because it borders a named one.
  const neighbourOnly = (change: PlanChange): boolean =>
    change.entity.type === 'room' &&
    !namedRooms.has(change.entity.id) &&
    !floors.has(roomFloor.get(change.entity.id) ?? '') &&
    !floors.has(change.floor)

  const returned = new Set<string>()
  for (const change of diff.changes) {
    if (change.derived || onlyRenamed(change)) continue
    const vanishedOrRenamed =
      change.kind === 'removed' || change.props.some((prop) => prop.key === 'name')
    if (neighbourOnly(change) && vanishedOrRenamed) {
      returned.add(change.id)
      continue
    }
    if (inside(change.entity) || floors.has(change.floor)) continue
    if (trimmedToStayJoined(change, base, head, walls, minMovement)) continue
    if (!onlyTinyMovements(change, minMovement)) returned.add(change.id)
  }
  // A derived change is only as loud as the change it follows.
  for (const change of diff.changes) {
    if (!change.derived || inside(change.entity) || floors.has(change.floor)) continue
    if (change.dependsOn.some((id) => returned.has(id))) returned.add(change.id)
  }

  // Issues that are about something the edit did: a possible id change, a room that broke.
  for (const issue of diff.issues) {
    if (issue.code !== 'suspected_id_churn' && issue.code !== 'room_unclosed') continue
    if (issue.entities.some((ref) => !inside(ref))) issues.push(issue)
  }

  // What the edit broke outside the area: fine in the earlier plan, not in the later one.
  const before = assess(base)
  const after = assess(head)
  const key = (ref: EntityRef): string => `${ref.type}:${ref.id}`
  const wasBroken = new Set([...before.invalid, ...before.dangling].map(key))
  const newlyBroken = (ref: EntityRef): boolean => !wasBroken.has(key(ref)) && !inside(ref)
  issues.push(
    ...assessmentIssues('head', {
      skipped: new Set(),
      invalid: after.invalid.filter(newlyBroken),
      dangling: after.dangling.filter(newlyBroken)
    })
  )

  return {
    checked: true,
    changes: diff.changes.filter((c) => returned.has(c.id)),
    issues: issues.sort(compareIssues)
  }
}

// ── QAR-25: the lock ────────────────────────────────────────────────────────────────────────────

/** What a lock found of one part outside the parts named: it moved, changed size, went or came. */
export type LockKind = 'moved' | 'resized' | 'removed' | 'added'

/** A figure of a part's size, as a lock compares it. */
export type LockFigure = 'length' | 'thickness' | 'width' | 'depth' | 'height' | 'slab' | 'area'

export interface LockBreak {
  readonly kind: LockKind
  readonly entity: EntityRef
  /** The floor it stands on: the later one, else the earlier. */
  readonly floor: string
  /**
   * How far it moved, or the most a length of its size changed, in metres. Null for one removed
   * or added, and for a room whose area alone changed.
   */
  readonly by: number | null
  /** One that moved: how far east and north on the drawing and how far up, in metres. Null otherwise. */
  readonly move: { readonly east: number; readonly north: number; readonly up: number } | null
  /** One that changed size: each figure that changed, before and after, in metres (an area in square metres). Empty otherwise. */
  readonly sizes: readonly { readonly figure: LockFigure; readonly before: number; readonly after: number }[]
}

export interface LockResult {
  /** The ids named that neither version has. Nothing is compared while there is one. */
  readonly unknown: readonly string[]
  /** How far the whole drawing moved, east and north, in metres; null when it stayed. */
  readonly shift: readonly [number, number] | null
  /** Each part outside the parts named that moved, changed size, went or came, by type and id. */
  readonly breaks: readonly LockBreak[]
}

type Point = readonly [number, number]

const apart = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1])

/** The box round a room's outline and its area; null for a room that does not close. */
function roomBox(room: Room, index: PlanIndex): { min: Vec2; max: Vec2; area: number } | null {
  const outline = tryRoomPolygon(room, index)
  if (outline === null || outline.length === 0) return null
  const xs = outline.map((p) => p.x)
  const ys = outline.map((p) => p.y)
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) }, area: roomFloorArea(room, index, outline) }
}

/** Each floor's level, as the building stacks it; empty when the plan's levels cannot be worked out. */
function levelsOf(plan: FloorPlan): ReadonlyMap<string, number> {
  try {
    return new Map([...floorElevations(plan).floors].map(([id, level]) => [id, level.floorLevel] as const))
  } catch {
    return new Map()
  }
}

/**
 * QAR-25: whether everything outside the parts named kept its place and size between `before`
 * and `after`. `ids` are the parts meant to change: rooms, walls, openings, fixtures, columns or
 * floors, by id in either version. Free to change are the parts named, the walls round a room
 * named, the openings into it, the fixtures and columns standing in it, and everything on a floor
 * named. Every other wall, opening, room, fixture, column and floor is compared, paired by place
 * as `grid diff` pairs them, and each that moved, changed size, went or came is returned with how
 * far.
 *
 * Unlike the scope check, a room that only borders one named is held too: widening one bedroom
 * into the next is a change to the next. In a plan written rooms first, a wall round a room
 * follows its rooms, so it is compared by its own figures (its thickness and height) and its
 * place is said by the rooms. A whole drawing moved is returned once, as `shift`, and the parts
 * are compared from there. Movements under `minMovement` are rounding, not changes.
 */
export function changesOutsideLock(before: FloorPlan, after: FloorPlan, ids: readonly string[], options: ScopeOptions = {}): LockResult {
  const least = options.minMovement ?? tolerance('diffMovement')
  const areaSlack = tolerance('areaReported')
  const earlier = withPatterns(before)
  const later = withPatterns(after)
  const roomsFirst = earlier.written?.from === 'rooms' && later.written?.from === 'rooms'

  const named = new Set(ids)
  const known = new Set<string>()
  for (const plan of [earlier, later]) {
    for (const part of [...plan.walls, ...plan.openings, ...plan.rooms, ...(plan.items ?? []), ...(plan.columns ?? []), ...planFloors(plan)]) known.add(part.id)
  }
  const unknown = [...named].filter((id) => !known.has(id))
  if (unknown.length > 0) return { unknown, shift: null, breaks: [] }

  const alignment = alignPlans(earlier, later, { idsFirst: roomsFirst })
  const base = alignment.aligned
  const head = later
  // An earlier id names the part it was paired with, so either version's id names it.
  for (const map of [alignment.walls, alignment.openings, alignment.rooms]) {
    for (const [was, is] of map) if (named.has(was)) named.add(is)
  }
  const floors = new Set([...planFloors(base), ...planFloors(head)].map((f) => f.id).filter((id) => named.has(id)))
  const onFloorNamed = (floor: string | undefined): boolean => floor !== undefined && floors.has(floor)

  // What may change: the parts named, the walls round a room named, the openings into it and the parts standing in it.
  const rooms = new Set([...base.rooms, ...head.rooms].map((r) => r.id).filter((id) => named.has(id)))
  const wallsNamed = new Set([...base.walls, ...head.walls].map((w) => w.id).filter((id) => named.has(id)))
  const walls = new Set(wallsNamed)
  for (const room of [...base.rooms, ...head.rooms]) if (rooms.has(room.id)) for (const id of roomWallIds(room)) walls.add(id)
  const openings = new Set<string>()
  const parts = new Set<string>()
  for (const plan of [base, head]) {
    for (const opening of plan.openings) if (named.has(opening.id) || wallsNamed.has(opening.wall)) openings.add(opening.id)
    for (const [id, faces] of openingFaces(plan, { windows: true })) {
      if (faces.sides.some((side) => 'room' in side && rooms.has(side.room))) openings.add(id)
    }
    const shapes = roomShapes(indexPlan(plan))
    for (const item of plan.items ?? []) {
      const room = itemRoom(item, shapes)
      if (named.has(item.id) || (room !== null && rooms.has(room.id))) parts.add(item.id)
    }
    for (const column of plan.columns ?? []) {
      const room = columnRoom(column, shapes)
      if (named.has(column.id) || (room !== null && rooms.has(room.id))) parts.add(column.id)
    }
  }
  const wallFloor = new Map<string, string>()
  for (const wall of [...base.walls, ...head.walls]) wallFloor.set(wall.id, floorOf(wall))
  const openingFloor = (opening: Opening): string => wallFloor.get(opening.wall) ?? DEFAULT_FLOOR.id

  const breaks: LockBreak[] = []
  const add = (kind: LockKind, entity: EntityRef, floor: string, found: Partial<Pick<LockBreak, 'by' | 'move' | 'sizes'>> = {}): void => {
    breaks.push({ kind, entity, floor, by: found.by ?? null, move: found.move ?? null, sizes: found.sizes ?? [] })
  }
  /** The figures that changed by `least` or more (an area by more than the area it is reported to). */
  const sized = (figures: readonly (readonly [LockFigure, number | undefined, number | undefined])[]): LockBreak['sizes'] =>
    figures.flatMap(([figure, was, is]) => {
      if (was === undefined || is === undefined) return []
      const changed = figure === 'area' ? Math.abs(is - was) > areaSlack : Math.abs(is - was) >= least
      return changed ? [{ figure, before: was, after: is }] : []
    })
  const moved = (east: number, north: number, up = 0): LockBreak['move'] => (Math.hypot(east, north, up) < least ? null : { east, north, up })
  /** One part in both versions: resized when a figure of its size changed, else moved when it moved. */
  const compare = (entity: EntityRef, floor: string, sizes: LockBreak['sizes'], move: LockBreak['move'], movedBy?: number): void => {
    if (sizes.length > 0) {
      const lengths = sizes.filter((s) => s.figure !== 'area').map((s) => Math.abs(s.after - s.before))
      add('resized', entity, floor, { by: lengths.length === 0 ? null : Math.max(...lengths), sizes })
    } else if (move !== null) add('moved', entity, floor, { by: movedBy ?? Math.hypot(move.east, move.north, move.up), move })
  }
  /** Each part of a kind, held when free in neither version: removed, added, or compared by `both`. */
  const pair = <T extends { readonly id: string }>(
    type: EntityRef['type'],
    was: readonly T[],
    is: readonly T[],
    free: (part: T) => boolean,
    floorOfPart: (part: T) => string,
    both: (a: T, b: T) => void
  ): void => {
    const now = new Map(is.map((part) => [part.id, part] as const))
    const then = new Set(was.map((part) => part.id))
    for (const part of was) {
      const kept = now.get(part.id)
      if (kept === undefined) {
        if (!free(part)) add('removed', { type, id: part.id }, floorOfPart(part))
      } else if (!free(part) && !free(kept)) both(part, kept)
    }
    for (const part of is) if (!then.has(part.id) && !free(part)) add('added', { type, id: part.id }, floorOfPart(part))
  }

  // The floors, as the building stacks them.
  const levelsBefore = levelsOf(base)
  const levelsAfter = levelsOf(head)
  pair('floor', planFloors(base), planFloors(head), (f) => floors.has(f.id), (f) => f.id, (was, is) => {
    const up = (levelsAfter.get(is.id) ?? 0) - (levelsBefore.get(was.id) ?? 0)
    compare({ type: 'floor', id: is.id }, is.id, sized([['height', was.height, is.height], ['slab', was.slab, is.slab]]), moved(0, 0, up))
  })

  // The rooms, by their outlines.
  const baseIndex = indexPlan(base)
  const headIndex = indexPlan(head)
  pair('room', base.rooms, head.rooms, (r) => rooms.has(r.id) || onFloorNamed(floorOf(r)), (r) => floorOf(r), (was, is) => {
    const a = roomBox(was, baseIndex)
    const b = roomBox(is, headIndex)
    // A room that no longer closes is the drawing check's to name.
    if (a === null || b === null) return
    const sizes = sized([
      ['width', a.max.x - a.min.x, b.max.x - b.min.x],
      ['depth', a.max.y - a.min.y, b.max.y - b.min.y],
      ['height', was.height, is.height],
      ['area', a.area, b.area]
    ])
    compare({ type: 'room', id: is.id }, floorOf(is), sizes, moved(b.min.x - a.min.x, b.min.y - a.min.y, (is.floorOffset ?? 0) - (was.floorOffset ?? 0)))
  })

  // The walls: their ends, length, thickness and height. Written rooms first, a wall round a room follows the room.
  const bounding = new Set([...base.rooms, ...head.rooms].flatMap((r) => roomWallIds(r)))
  const followsRooms = (wall: Wall): boolean => roomsFirst && bounding.has(wall.id)
  pair('wall', base.walls, head.walls, (w) => walls.has(w.id) || onFloorNamed(floorOf(w)), (w) => floorOf(w), (was, is) => {
    const own = sized([['thickness', was.thickness, is.thickness], ['height', was.height, is.height]])
    if (followsRooms(was) || followsRooms(is)) {
      compare({ type: 'wall', id: is.id }, floorOf(is), own, null)
      return
    }
    // Paired either way round: its ends' moves the nearer way.
    const ahead = Math.max(apart(was.start, is.start), apart(was.end, is.end))
    const back = Math.max(apart(was.start, is.end), apart(was.end, is.start))
    const [from, to] = ahead <= back ? [is.start, is.end] : [is.end, is.start]
    const east = (from[0] - was.start[0] + to[0] - was.end[0]) / 2
    const north = (from[1] - was.start[1] + to[1] - was.end[1]) / 2
    const ends = Math.min(ahead, back)
    compare({ type: 'wall', id: is.id }, floorOf(is), [...sized([['length', wallLength(was), wallLength(is)]]), ...own], ends < least ? null : { east, north, up: 0 }, ends)
  })
  // Written rooms first, a wall round a room that came or went is said by the room.
  const said = roomsFirst ? breaks.filter((b) => !(b.entity.type === 'wall' && (b.kind === 'added' || b.kind === 'removed') && bounding.has(b.entity.id))) : breaks
  breaks.splice(0, breaks.length, ...said)

  // The openings: where their middle stands and their sill, their width and height.
  pair('opening', base.openings, head.openings, (o) => openings.has(o.id) || onFloorNamed(wallFloor.get(o.wall)), openingFloor, (was, is) => {
    const a = openingMiddle(baseIndex, was)
    const b = openingMiddle(headIndex, is)
    const east = a === null || b === null ? 0 : b.x - a.x
    const north = a === null || b === null ? 0 : b.y - a.y
    compare({ type: 'opening', id: is.id }, openingFloor(is), sized([['width', was.width, is.width], ['height', was.height, is.height]]), moved(east, north, is.sill - was.sill))
  })

  // The fixtures and the columns: where they stand and their size.
  pair('item', base.items ?? [], head.items ?? [], (p) => parts.has(p.id) || onFloorNamed(floorOf(p)), (p) => floorOf(p), (was, is) => {
    const sizes = sized([['width', was.size[0], is.size[0]], ['depth', was.size[1], is.size[1]], ['height', was.height, is.height]])
    compare({ type: 'item', id: is.id }, floorOf(is), sizes, moved(is.at[0] - was.at[0], is.at[1] - was.at[1], (is.elevation ?? 0) - (was.elevation ?? 0)))
  })
  pair('column', base.columns ?? [], head.columns ?? [], (p) => parts.has(p.id) || onFloorNamed(floorOf(p)), (p) => floorOf(p), (was, is) => {
    const sizes = sized([['width', was.width, is.width], ['depth', was.depth, is.depth], ['height', was.height, is.height]])
    compare({ type: 'column', id: is.id }, floorOf(is), sizes, moved(is.at[0] - was.at[0], is.at[1] - was.at[1]))
  })

  const [sx, sy] = alignment.shift
  return {
    unknown: [],
    shift: Math.hypot(sx, sy) < least ? null : [sx, sy],
    breaks: breaks.sort((a, b) => compareRefs(a.entity, b.entity))
  }
}
