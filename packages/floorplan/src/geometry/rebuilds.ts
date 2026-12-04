/**
 * CMD-88 (C16): a wall taken down and rebuilt in its place, read from the phases alone.
 *
 * A wall to be demolished and a new wall in its place are one wall rebuilt (`wallRebuilds`): both
 * straight and solid, on one floor, their ends within `rebuiltEnds` of each other along one line,
 * either way round, and the thinner one's centre line inside the thicker one's thickness
 * (`rebuildsInPlace`). Each wall to be demolished pairs with one new wall at most, the first in the
 * plan's order. No field needs to say so: a plan states the two walls and their phases, as it
 * always did. CMD-139 (C40): a new wall may name the wall it replaces (`replaces.ts`), and a pair
 * it states in place is taken before the pairing by place.
 *
 * What stands against such a wall stands before and after the work: a room or a door that names
 * either wall of the pair is read, in each state, against the one that stands then
 * (`withRebuilds`, used by `planInState`), and is no clash with its wall (`phaseClashes`). So an
 * existing room on a rear wall rebuilt thicker is in every check, and stays existing.
 *
 * Imports nothing of `phases.ts`, which reads it: the phase of each wall is given. Pure.
 */
import type { FloorPlan, Opening, Room, Wall } from './plan'
import type { Phase } from '../types/floorplan'
import { floorOf } from './floors'
import { tolerance } from './tolerances'
import { wallReplacements, wallsStatedReplacing } from './replaces'

/** A wall to be demolished and the new wall that rebuilds it in its place. */
export interface WallRebuild {
  /** The wall to be demolished. */
  readonly old: string
  /** The new wall in its place. */
  readonly wall: string
  /** Whether the two run opposite ways, so a place along one is measured from the other's far end. */
  readonly reversed: boolean
}

/** What `rebuildsInPlace` reads of a wall: a plan's wall or a raw record of one. */
export interface PlacedWall {
  readonly start: readonly number[]
  readonly end: readonly number[]
  readonly thickness: number
  readonly arc?: unknown
  readonly virtual?: boolean
  readonly floor?: string
}

/**
 * Whether `wall` rebuilds `old` in its place (see the header): how the two run when it does, null
 * when it does not. A curved or virtual wall is never rebuilt in place.
 */
export function rebuildsInPlace(old: PlacedWall, wall: PlacedWall): { readonly reversed: boolean } | null {
  if (old.arc !== undefined || wall.arc !== undefined || old.virtual === true || wall.virtual === true) return null
  if (floorOf(old) !== floorOf(wall)) return null
  const slack = tolerance('rebuiltEnds')
  const reach = Math.max(old.thickness, wall.thickness) / 2 + slack
  for (const reversed of [false, true]) {
    const [a, b] = reversed ? [wall.end, wall.start] : [wall.start, wall.end]
    const dx = b[0]! - a[0]!
    const dy = b[1]! - a[1]!
    const length = Math.hypot(dx, dy)
    if (length < tolerance('noLength')) return null
    const at = (p: readonly number[]): { along: number; across: number } => {
      const px = p[0]! - a[0]!
      const py = p[1]! - a[1]!
      return { along: (px * dx + py * dy) / length, across: Math.abs(px * dy - py * dx) / length }
    }
    const s = at(old.start)
    const e = at(old.end)
    if (Math.abs(s.along) > slack || Math.abs(e.along - length) > slack) continue
    if (s.across > reach || e.across > reach) continue
    return { reversed }
  }
  return null
}

/**
 * Each wall to be demolished paired with the new wall that rebuilds it; none in a plan with no
 * phases. CMD-139 (C40): the pairs a plan states (`replaces`) and that stand in one place come
 * first; then the rest pair by place, in the plan's order, leaving out every wall a `replaces`
 * names or is stated on, so a stated pair is never split by the pairing by place.
 */
export function wallRebuilds(walls: readonly Wall[], phaseOf: (wall: Wall) => Phase): WallRebuild[] {
  const gone = walls.filter((w) => phaseOf(w) === 'demolished')
  if (gone.length === 0) return []
  const stated = wallsStatedReplacing(walls)
  const pairs: WallRebuild[] = wallReplacements(walls, phaseOf)
    .filter((pair) => pair.inPlace)
    .map((pair) => ({ old: pair.old, wall: pair.wall, reversed: pair.reversed }))
  const made = walls.filter((w) => phaseOf(w) === 'new' && !stated.has(w.id))
  const taken = new Set<string>()
  for (const old of gone.filter((w) => !stated.has(w.id))) {
    for (const wall of made) {
      if (taken.has(wall.id) || wall.id === old.id) continue
      const how = rebuildsInPlace(old, wall)
      if (how === null) continue
      taken.add(wall.id)
      pairs.push({ old: old.id, wall: wall.id, reversed: how.reversed })
      break
    }
  }
  return pairs
}

/** Each wall of a rebuild by id, with the other wall of its pair. */
export function rebuildPartners(rebuilds: readonly WallRebuild[]): Map<string, WallRebuild & { readonly other: string }> {
  const partners = new Map<string, WallRebuild & { readonly other: string }>()
  for (const pair of rebuilds) {
    partners.set(pair.old, { ...pair, other: pair.wall })
    partners.set(pair.wall, { ...pair, other: pair.old })
  }
  return partners
}

/**
 * The rebuilds a plan in one state was read with (`withRebuilds`): kept on the plan object under a
 * symbol, never in a file (JSON leaves it out, a spread copies it), so that plan's own check reads
 * the wall of a pair it holds as the wall rebuilt, standing before and after the work, though it
 * no longer holds the other.
 */
const READ_WITH = Symbol('rebuilds')

type Marked = { readonly [READ_WITH]?: readonly WallRebuild[] }

/**
 * The plan's rebuilds: the walls it pairs (`wallRebuilds`), and for a plan in one state the pairs
 * it was read with.
 */
export function rebuildsIn(plan: Pick<FloorPlan, 'walls'>, phaseOf: (wall: Wall) => Phase): WallRebuild[] {
  return [...wallRebuilds(plan.walls, phaseOf), ...((plan as Marked)[READ_WITH] ?? [])]
}

/**
 * The walls of the rebuilds a plan in one state was read with: each stands before and after the
 * work there, as the wall rebuilt, since the plan no longer holds the other wall of its pair. None
 * for a plan as written.
 */
export function wallsReadRebuilt(plan: Pick<FloorPlan, 'walls'>): ReadonlySet<string> {
  return new Set(((plan as Marked)[READ_WITH] ?? []).flatMap((pair) => [pair.old, pair.wall]))
}

/**
 * A plan in one state (`planInState`'s) with each room and opening that names a wall of a rebuild
 * that does not stand then pointed at the wall that does: the new wall after the work, the old one
 * before it. An opening's offset is measured from the other end when the two run opposite ways.
 * The plan carries the rebuilds it was read with (`rebuildsIn`). The same plan when there are none.
 */
export function withRebuilds<P extends FloorPlan>(plan: P, rebuilds: readonly WallRebuild[]): P {
  if (rebuilds.length === 0) return plan
  const standing = new Set(plan.walls.map((w) => w.id))
  const partners = rebuildPartners(rebuilds)
  const swap = new Map<string, WallRebuild & { readonly other: string }>()
  for (const [id, pair] of partners) if (!standing.has(id) && standing.has(pair.other)) swap.set(id, pair)
  if (swap.size === 0) return { ...plan, [READ_WITH]: rebuilds }
  const walls = new Map(plan.walls.map((w) => [w.id, w] as const))
  const named = (id: string): string => swap.get(id)?.other ?? id
  let changed = false
  const rooms = plan.rooms.map((room): Room => {
    const ids = [...room.boundary, ...(room.holes ?? []).flat()]
    if (!ids.some((id) => swap.has(id))) return room
    changed = true
    return { ...room, boundary: room.boundary.map(named), ...(room.holes === undefined ? {} : { holes: room.holes.map((hole) => hole.map(named)) }) }
  })
  const openings = plan.openings.map((opening): Opening => {
    const pair = swap.get(opening.wall)
    if (pair === undefined) return opening
    changed = true
    const to = walls.get(pair.other)!
    const length = Math.hypot(to.end[0] - to.start[0], to.end[1] - to.start[1])
    const offset = pair.reversed ? length - opening.offset - opening.width : opening.offset
    return { ...opening, wall: pair.other, offset }
  })
  return { ...plan, ...(changed ? { rooms, openings } : {}), [READ_WITH]: rebuilds }
}

/**
 * The building before the work with each wall a rebuild takes down under the id of the wall that
 * rebuilds it, and every room and opening that names it too, so comparing the two states reads one
 * wall taken down and rebuilt, not one wall removed and another added (as `roomsAsTheyStood` does
 * for a room kept as it stood). A wall is read under that id only when no wall before the work has it.
 */
export function wallsAsTheyStood<P extends FloorPlan>(before: P, rebuilds: readonly WallRebuild[]): P {
  const ids = new Set(before.walls.map((w) => w.id))
  const named = new Map(rebuilds.filter((pair) => ids.has(pair.old) && !ids.has(pair.wall)).map((pair) => [pair.old, pair.wall] as const))
  if (named.size === 0) return before
  const id = (wall: string): string => named.get(wall) ?? wall
  return {
    ...before,
    walls: before.walls.map((wall) => (named.has(wall.id) ? { ...wall, id: id(wall.id) } : wall)),
    rooms: before.rooms.map((room) => ({ ...room, boundary: room.boundary.map(id), ...(room.holes === undefined ? {} : { holes: room.holes.map((hole) => hole.map(id)) }) })),
    openings: before.openings.map((opening) => (named.has(opening.wall) ? { ...opening, wall: id(opening.wall) } : opening)),
  }
}
