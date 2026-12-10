/**
 * SHT-60: the guards along a plan's open edges: handrails, balustrades and solid upstands, as
 * sections and facades draw them.
 *
 * A guard is a line on the plan, on one floor, standing on a level, as high as it is, of a kind
 * (`GUARD_KINDS`: a rail on posts, glass, solid). There are two sources:
 *
 * - **stated**: a wall marked `railing` (C26, WRT-76) or stating `guard`. Its height is the wall's
 *   and its kind its `guard`, else a rail. Sections and facades draw it as this guard, never as a
 *   wall (`isGuardWall`);
 * - **taken**: where the plan states none and a floor stands open to a drop, Grid takes one,
 *   `guardHeight` high and a rail, so a section shows no bare slab edge:
 *   - an open edge (a virtual wall) with a room to stand in on one face and, on the other, a void
 *     (a gallery round it) or, on a floor standing above the ground, no room (a balcony's open
 *     side, a mezzanine's edge). An open edge between two rooms is no drop and has none, and
 *     SHT-71: nor has a deck's (`isDeck`), outdoor terrace on a floor on the ground: its guard is
 *     the plan's to state;
 *   - the edges of a stated stair's opening (LVL-3) in the floor it arrives at, less the edge it
 *     arrives over and less every stretch a wall already stands along.
 *
 * Pure, total and never throws: a part that cannot be worked out has no guard.
 */

import type { FloorPlan, Room, Wall } from './plan'
import { indexPlan } from './plan'
import { floorOf, planFloors, planForFloor } from './floors'
import { floorElevations, isFiniteWall, type BuildingElevations } from './elevations'
import { groundLevel } from './ground'
import { planEnvelope, type PlanEnvelope } from './envelope'
import { planWallSides } from './exposure'
import { brokenOnFloor } from './validate'
import { planStairs } from './stairs'
import { roomFloorOffset } from './steps'
import { piecesAsRings } from './polygons'
import { wallLength, wallPointAt, wallSegments } from './wall'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, dot, length, scale, sub } from './vec2'
import type { GuardKind } from '../types/floorplan'
import type { SectionFrame } from './section'
import { isDeck, type FacadeBalustrade } from './facadeBalconies'

/** Why a guard stands where it does. */
export type GuardSource = 'railing' | 'void' | 'edge' | 'stair'

/** One guard: a straight line on the plan, on a floor, `height` high from `level`. */
export interface Guard {
  /** The wall's id for a stated guard or one along an open edge; `<stair>:<n>` along a stair's opening. */
  readonly id: string
  readonly floor: string
  readonly kind: GuardKind
  /** Whether the plan states it (a railing); false where Grid takes it. */
  readonly stated: boolean
  readonly source: GuardSource
  /** The wall it is, or stands on: a railing, or the open edge it guards; null along a stair's opening. */
  readonly wall: string | null
  readonly from: Vec2
  readonly to: Vec2
  /** The level it stands on, in metres from the ground floor's floor level: its floor's, and its room's offset. */
  readonly level: number
  readonly height: number
  readonly thickness: number
}

export interface GuardOptions {
  readonly elevations?: BuildingElevations
  readonly envelope?: PlanEnvelope
}

/** Whether a wall is a guard (a railing, C26), drawn as one and never as a wall. */
export const isGuardWall = (wall: Pick<Wall, 'railing' | 'guard' | 'virtual'>): boolean => wall.virtual !== true && (wall.railing === true || wall.guard !== undefined)

/** Every guard of the plan, floor by floor, stated ones first on each. Never throws. */
export function planGuards(plan: FloorPlan, options: GuardOptions = {}): Guard[] {
  try {
    return workOutGuards(plan, options)
  } catch {
    return []
  }
}

function workOutGuards(plan: FloorPlan, options: GuardOptions): Guard[] {
  const elevations = options.elevations ?? floorElevations(plan)
  const found = groundLevel(plan, elevations)
  const ground = found.level
  // SHT-71: a deck on a floor on the ground takes no guard: it has one only where the plan states it.
  const onGround = new Set(found.groundFloors.map((f) => f.id))
  const rise = tolerance('sameFloorLevel')
  const none = tolerance('noLength')
  const out: Guard[] = []
  let envelope = options.envelope ?? null
  const stairs = (plan.stairs ?? []).length === 0 ? [] : planStairs(plan, brokenOnFloor).stairs

  for (const floor of planFloors(plan)) {
    const storey = elevations.floors.get(floor.id)
    if (storey === undefined) continue
    const slice = planForFloor(plan, floor.id)
    const broken = brokenOnFloor(slice)
    const walls = slice.walls.filter((w) => !broken.has(w.id) && floorOf(w) === floor.id && isFiniteWall(w))
    const rooms = new Map(slice.rooms.filter((r) => !broken.has(r.id) && floorOf(r) === floor.id).map((r) => [r.id, r]))
    const levelIn = (room: Room | undefined): number => storey.floorLevel + (room === undefined ? 0 : roomFloorOffset(room))

    // Stated: the railings.
    for (const wall of walls) {
      if (!isGuardWall(wall) || !(wall.height > none)) continue
      const room = [...rooms.values()].find((r) => r.boundary.includes(wall.id))
      for (const seg of wallSegments(wall)) {
        out.push({ id: wall.id, floor: floor.id, kind: wall.guard ?? 'rail', stated: true, source: 'railing', wall: wall.id, from: seg.start, to: pointAt(seg.start, seg.dir, seg.length), level: levelIn(room), height: wall.height, thickness: wall.thickness })
      }
    }

    // Taken: the open edges over a drop.
    const raised = storey.floorLevel > ground + rise
    const sides = planWallSides(indexPlan(slice))
    const standing = (id: string): Room | undefined => {
      const room = rooms.get(id)
      return room === undefined || room.void === true || room.partOf !== undefined ? undefined : room
    }
    const isVoid = (id: string): boolean => rooms.get(id)?.void === true
    for (const wall of walls) {
      if (wall.virtual !== true) continue
      const wallSides = sides.get(wall.id)
      if (wallSides === undefined) continue
      const runs: { from: number; to: number; room: Room; source: GuardSource }[] = []
      for (const stretch of wallSides.stretches) {
        const left = stretch.left.filter((id) => rooms.get(id)?.partOf === undefined)
        const right = stretch.right.filter((id) => rooms.get(id)?.partOf === undefined)
        const guarded = guardedSide(left, right, standing, isVoid, raised) ?? guardedSide(right, left, standing, isVoid, raised)
        if (guarded === null || !(stretch.to - stretch.from > none)) continue
        if (guarded.source === 'edge' && isDeck(guarded.room, onGround.has(floor.id))) continue
        const last = runs[runs.length - 1]
        if (last !== undefined && Math.abs(last.to - stretch.from) <= none && last.room.id === guarded.room.id && last.source === guarded.source) last.to = stretch.to
        else runs.push({ from: stretch.from, to: stretch.to, ...guarded })
      }
      const total = wallLength(wall)
      for (const run of runs) {
        out.push({ id: wall.id, floor: floor.id, kind: 'rail', stated: false, source: run.source, wall: wall.id, from: wallPointAt(wall, Math.max(0, run.from)), to: wallPointAt(wall, Math.min(total, run.to)), level: levelIn(run.room), height: limit('guardHeight'), thickness: limit('guardThickness') })
      }
    }

    // Taken: round a stated stair's opening in the floor it arrives at.
    const arriving = stairs.filter((s) => s.upper.floor === floor.id)
    if (arriving.length === 0) continue
    envelope ??= planEnvelope(plan, { elevations })
    const slab = envelope.floors.find((f) => f.floor === floor.id)?.slab
    if (slab == null) continue
    const solid = walls.filter((w) => w.virtual !== true && w.thickness > 0)
    for (const stair of arriving) {
      const opening = slab.openings.find((o) => o.kind === 'stair' && o.via === stair.id)
      if (opening === undefined) continue
      let n = 0
      for (const piece of piecesAsRings(opening.pieces)) {
        for (const ring of [piece.outline, ...piece.holes]) {
          for (let i = 0; i < ring.length; i++) {
            const a = ring[i]!
            const b = ring[(i + 1) % ring.length]!
            const len = length(sub(b, a))
            if (!(len > tolerance('lineInside'))) continue
            if (distanceToSegment(stair.upper.at, a, b) <= tolerance('lineInside')) continue
            for (const [s0, s1] of uncovered(a, b, solid)) {
              const dir = scale(sub(b, a), 1 / len)
              out.push({ id: `${stair.id}:${n++}`, floor: floor.id, kind: 'rail', stated: false, source: 'stair', wall: null, from: pointAt(a, dir, s0), to: pointAt(a, dir, s1), level: stair.upper.level, height: limit('guardHeight'), thickness: limit('guardThickness') })
            }
          }
        }
      }
    }
  }
  return out
}

/** The room a guard on `near`'s face stands in, when what lies on `far`'s face is a drop from it. */
function guardedSide(
  near: readonly string[],
  far: readonly string[],
  standing: (id: string) => Room | undefined,
  isVoid: (id: string) => boolean,
  raised: boolean
): { room: Room; source: GuardSource } | null {
  const room = near.map(standing).find((r) => r !== undefined)
  if (room === undefined) return null
  if (far.length === 0) return raised ? { room, source: 'edge' } : null
  return far.every(isVoid) ? { room, source: 'void' } : null
}

const pointAt = (start: Vec2, dir: Vec2, s: number): Vec2 => add(start, scale(dir, s))

function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a)
  const len2 = dot(ab, ab)
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / len2))
  return length(sub(p, add(a, scale(ab, t))))
}

/**
 * The stretches of the edge from `a` to `b`, as distances from `a`, that no solid wall stands
 * along: a wall whose body (its axis, half its thickness each side, and `lineInside` more) holds
 * the edge there and runs the same way.
 */
function uncovered(a: Vec2, b: Vec2, walls: readonly Wall[]): [number, number][] {
  const edge = sub(b, a)
  const len = length(edge)
  const dir = scale(edge, 1 / len)
  const near = tolerance('lineInside')
  const covered: [number, number][] = []
  for (const wall of walls) {
    for (const seg of wallSegments(wall)) {
      if (Math.abs(dot(seg.dir, dir)) < 1 - tolerance('facadeFacing')) continue
      const reach = wall.thickness / 2 + near
      const off = (p: Vec2): number => Math.abs(dot(sub(p, seg.start), { x: -seg.dir.y, y: seg.dir.x }))
      if (off(a) > reach || off(b) > reach) continue
      const s0 = dot(sub(seg.start, a), dir)
      const s1 = dot(sub(pointAt(seg.start, seg.dir, seg.length), a), dir)
      const lo = Math.max(0, Math.min(s0, s1) - near)
      const hi = Math.min(len, Math.max(s0, s1) + near)
      if (hi > lo) covered.push([lo, hi])
    }
  }
  covered.sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  let at = 0
  for (const [lo, hi] of covered) {
    if (lo > at + near) out.push([at, lo])
    at = Math.max(at, hi)
  }
  if (len - at > near) out.push([at, len])
  return out
}

/**
 * A guard as a section draws it: cut where the line crosses it (`depth` 0), else seen beyond the
 * cut, facing the person looking, at `depth`. `from` to `to` across, `bottom` to `top` up.
 */
export interface SectionGuard {
  readonly id: string
  readonly floor: string
  readonly kind: GuardKind
  readonly stated: boolean
  readonly cut: boolean
  readonly from: number
  readonly to: number
  readonly bottom: number
  readonly top: number
  readonly depth: number
}

/** The guards a section cuts and sees beyond its cut, farthest first, on the frame it is drawn in. */
export function sectionGuards(frame: SectionFrame, guards: readonly Guard[], snap: (v: number) => number): SectionGuard[] {
  const none = tolerance('noLength')
  const across = (p: Vec2): number => dot(sub(p, frame.start), frame.right)
  const beyond = (p: Vec2): number => dot(sub(p, frame.start), frame.look)
  const out: SectionGuard[] = []
  for (const guard of guards) {
    const run = sub(guard.to, guard.from)
    const len = length(run)
    if (!(len > none)) continue
    const dir = scale(run, 1 / len)
    const [da, db] = [beyond(guard.from), beyond(guard.to)]
    const [xa, xb] = [across(guard.from), across(guard.to)]
    const half = guard.thickness / 2
    const base = { id: guard.id, floor: guard.floor, kind: guard.kind, stated: guard.stated, bottom: snap(guard.level), top: snap(guard.level + guard.height) }
    const crosses = (da > 0) !== (db > 0)
    const along = Math.abs(da) <= half && Math.abs(db) <= half
    if (crosses || along) {
      // Cut: across the line its thickness, as far as its slant carries it; lying on the line, all of it.
      let x0: number
      let x1: number
      if (along) [x0, x1] = [Math.min(xa, xb), Math.max(xa, xb)]
      else {
        const x = xa + ((xb - xa) * da) / (da - db)
        const spread = Math.min(len, half / Math.max(Math.abs(dot(dir, frame.look)), tolerance('facadeFacing')))
        ;[x0, x1] = [x - spread, x + spread]
      }
      x0 = Math.max(0, x0)
      x1 = Math.min(frame.length, x1)
      if (x1 - x0 > none) out.push({ ...base, cut: true, from: snap(x0), to: snap(x1), depth: 0 })
      continue
    }
    if (da < 0) continue
    const x0 = Math.max(0, Math.min(xa, xb))
    const x1 = Math.min(frame.length, Math.max(xa, xb))
    if (x1 < x0) continue
    out.push({ ...base, cut: false, from: snap(x0), to: snap(x1), depth: Math.min(da, db) })
  }
  return out.sort((a, b) => b.depth - a.depth)
}

/** A guard as a facade sees it: `u0` to `u1` across, `bottom` to `top` up, `depth` behind the front. */
export interface FacadeGuard {
  readonly id: string
  readonly floor: string
  readonly kind: GuardKind
  readonly stated: boolean
  readonly u0: number
  readonly u1: number
  readonly bottom: number
  readonly top: number
  readonly depth: number
  /** SHT-37: for a glass guard, the balustrade it is drawn as (`balustradeOf`). */
  readonly balustrade?: FacadeBalustrade
}

/**
 * The guards a facade sees: those on a floor's outside edge that turn toward the side (nothing of
 * their floor just past them the side's way, their floor just behind them), farthest first. `front` is the facade's
 * nearest point the side's way. A guard is seen through and hides nothing.
 */
export function facadeGuards(guards: readonly Guard[], direction: Vec2, across: Vec2, front: number, insideFloor: (floor: string, p: Vec2) => boolean): FacadeGuard[] {
  const fine = (metres: number): number => Number(metres.toFixed(6)) + 0
  const out: FacadeGuard[] = []
  for (const guard of guards) {
    const run = sub(guard.to, guard.from)
    const len = length(run)
    if (!(len > tolerance('noLength'))) continue
    if (Math.abs(dot(run, across)) <= tolerance('facadeOnFace')) continue
    const middle = scale(add(guard.from, guard.to), 1 / 2)
    const reach = guard.thickness / 2 + tolerance('lineInside')
    if (insideFloor(guard.floor, add(middle, scale(direction, reach))) || !insideFloor(guard.floor, add(middle, scale(direction, -reach)))) continue
    const [ua, ub] = [dot(guard.from, across), dot(guard.to, across)]
    const depth = Math.max(0, front - dot(middle, direction))
    out.push({ id: guard.id, floor: guard.floor, kind: guard.kind, stated: guard.stated, u0: fine(Math.min(ua, ub)), u1: fine(Math.max(ua, ub)), bottom: fine(guard.level), top: fine(guard.level + guard.height), depth: fine(depth) })
  }
  return out.sort((a, b) => b.depth - a.depth)
}
