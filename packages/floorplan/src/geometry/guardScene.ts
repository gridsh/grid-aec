/**
 * MOD-3: the guards in 3D, for the 3D views and the 3D files.
 *
 * A guard (`planGuards`) is a line on a floor: a railing wall the plan states, or one Grid takes
 * along an open edge over a drop (a void, a balcony, a stair's opening). Each is drawn as what it
 * is, never as a solid wall of its height:
 *
 * - a **rail** is posts (`guardPostSize`, no farther apart than `guardPostSpan`, one at each end),
 *   a top rail (`facadeHandrailDepth`) and uprights between the posts, as many as keep every gap
 *   within `guardUprightGap`;
 * - a **glass** guard is a shoe (`facadeBalustradeBase` high), panels `guardGlassThickness` thick
 *   with `guardGlassGap` between them and none wider than `facadeBalustradePanel`, and a handrail;
 * - a **solid** guard is its upstand: a box of its thickness and height.
 *
 * Where a door or an opening stands in a railing wall (a gate) the guard is left open there, and
 * each stretch that stands is drawn with its own end posts. A guard that stands on a stair's
 * flight rakes with it: its two ends take the height of the treads they stand on, and its rail,
 * panels and top follow the slope, the posts and uprights staying upright. A curved railing is
 * one guard for each of its straight pieces.
 *
 * Every member is a convex solid, its faces counter-clockwise seen from outside, in the storey's
 * own heights (metres above its floor level), with upright sides and a top and a foot that may
 * slope along the guard. The guard's ends are the ends of its rail, so the length of a guard's
 * part is the guard's.
 *
 * It only draws the model. Pure and never throws: a guard that cannot be drawn is left out.
 */

import type { FloorPlan, Opening, Wall } from './plan'
import type { GuardKind } from '../types/floorplan'
import { cutSolid, type PartPoint, type PartSolid } from './facadeParts'
import type { SceneStair } from './scene3d'
import type { Vec2 } from './vec2'
import { floorElevations } from './elevations'
import { wholePlan } from './floors'
import { planGuards, type Guard, type GuardSource } from './guards'
import { limit, tolerance } from './tolerances'
import { openingSpan, wallSegments } from './wall'

/** The parts a guard is drawn in. */
export type GuardMemberKind = 'post' | 'rail' | 'upright' | 'shoe' | 'pane' | 'solid'

/** One part of a guard: a convex solid. */
export interface GuardMember {
  readonly kind: GuardMemberKind
  readonly solid: PartSolid
}

/** What a renderer's scene needs to make a guard itself: its recipe's name, its style and the sizes the drawing took. */
export interface GuardRecipe {
  readonly name: 'railing'
  readonly style: GuardKind
  readonly params: Readonly<Record<string, number>>
}

/** One guard in 3D: the line it stands on, and the members it is drawn with. */
export interface SceneGuard {
  /** The wall it is, or stands on: a railing's, or the open edge's; `<stair>:<n>` along a stair's opening. */
  readonly id: string
  readonly floor: string
  readonly kind: GuardKind
  /** Whether the plan states it (a railing); false where Grid takes it. */
  readonly stated: boolean
  readonly source: GuardSource
  readonly from: Vec2
  readonly to: Vec2
  /** The length of its line, from `from` to `to`, gate gaps included. */
  readonly length: number
  /** Where it stands: metres above its storey's floor level at `from`, and how much higher at `to` (a guard up a stair). */
  readonly level: number
  readonly rise: number
  readonly height: number
  readonly thickness: number
  /** The stretches of its line that stand, as distances from `from`: all of it, or what a gate leaves. */
  readonly runs: readonly (readonly [number, number])[]
  readonly members: readonly GuardMember[]
  readonly recipe: GuardRecipe
}

const isPoint = (p: { readonly x: number; readonly y: number }): boolean => Number.isFinite(p.x) && Number.isFinite(p.y)

/** A point in the model. */
const at = (x: number, y: number, z: number): PartPoint => ({ x, y, z })

/**
 * A convex solid from the eight corners of a box with upright sides: corner `i` is at index
 * `ix + 2 iy + 4 iz`, each a 0 or a 1 along a first, second and third axis, the third a height.
 * Each face is wound counter-clockwise seen from outside, whichever way the axes turn.
 */
export function cornersSolid(p: readonly PartPoint[]): PartSolid {
  const corner = (ix: number, iy: number, iz: number): PartPoint => p[ix + 2 * iy + 4 * iz]!
  const faces: PartPoint[][] = [
    [corner(0, 0, 0), corner(0, 1, 0), corner(0, 1, 1), corner(0, 0, 1)],
    [corner(1, 0, 0), corner(1, 0, 1), corner(1, 1, 1), corner(1, 1, 0)],
    [corner(0, 0, 0), corner(0, 0, 1), corner(1, 0, 1), corner(1, 0, 0)],
    [corner(0, 1, 0), corner(1, 1, 0), corner(1, 1, 1), corner(0, 1, 1)],
    [corner(0, 0, 0), corner(1, 0, 0), corner(1, 1, 0), corner(0, 1, 0)],
    [corner(0, 0, 1), corner(0, 1, 1), corner(1, 1, 1), corner(1, 0, 1)]
  ]
  const centre = { x: p.reduce((s, c) => s + c.x, 0) / 8, y: p.reduce((s, c) => s + c.y, 0) / 8, z: p.reduce((s, c) => s + c.z, 0) / 8 }
  return faces.map((face) => {
    const [a, b, c] = [face[0]!, face[1]!, face[2]!]
    const n = { x: (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), y: (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z), z: (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) }
    const out = n.x * (a.x - centre.x) + n.y * (a.y - centre.y) + n.z * (a.z - centre.z)
    return out >= 0 ? face : [...face].reverse()
  })
}

/** The line a guard stands on: its start, its unit direction and the unit normal to its left. */
interface Line {
  readonly origin: Vec2
  readonly dir: Vec2
  readonly normal: Vec2
}

/** A height along a guard: its level at a distance from its start. */
type Along = (s: number) => number

/**
 * The box of a guard's member: from `s0` to `s1` along the line, from `c0` to `c1` across it
 * (to its left), standing on `bottom` and reaching `top`, each a height at a distance along.
 */
function member(line: Line, kind: GuardMemberKind, [s0, s1]: readonly [number, number], [c0, c1]: readonly [number, number], bottom: Along, top: Along): GuardMember {
  const corners: PartPoint[] = []
  for (const iz of [0, 1]) {
    for (const iy of [0, 1]) {
      for (const ix of [0, 1]) {
        const s = ix === 0 ? s0 : s1
        const c = iy === 0 ? c0 : c1
        corners.push(at(line.origin.x + line.dir.x * s + line.normal.x * c, line.origin.y + line.dir.y * s + line.normal.y * c, iz === 0 ? bottom(s) : top(s)))
      }
    }
  }
  return { kind, solid: cornersSolid(corners) }
}

/** How far a guard is drawn above its foot: the foot at a distance along, the height, and the sizes it takes. */
interface Standing {
  readonly foot: Along
  readonly height: number
  readonly thickness: number
}

/** The members of a rail on posts over the stretch `s0` to `s1`. */
function railMembers(line: Line, [s0, s1]: readonly [number, number], stand: Standing): GuardMember[] {
  const out: GuardMember[] = []
  const length = s1 - s0
  const depth = Math.min(limit('facadeHandrailDepth'), stand.height)
  const [foot, topOf] = [stand.foot, (s: number): number => stand.foot(s) + stand.height]
  const underRail: Along = (s) => topOf(s) - depth
  out.push(member(line, 'rail', [s0, s1], [-depth / 2, depth / 2], underRail, topOf))
  const post = Math.min(limit('guardPostSize'), length / 2)
  if (!(post > tolerance('noLength'))) return out
  // A post at each end, flush inside it, and as many between as keep each span within `guardPostSpan`.
  const spans = Math.max(1, Math.ceil((length - post) / limit('guardPostSpan') - tolerance('noLength')))
  const centres = Array.from({ length: spans + 1 }, (_, k) => s0 + post / 2 + ((length - post) * k) / spans)
  for (const centre of centres) {
    const bottom = foot(centre)
    out.push(member(line, 'post', [centre - post / 2, centre + post / 2], [-post / 2, post / 2], () => bottom, underRail))
  }
  // Uprights between the posts, evenly, as many as keep every gap within `guardUprightGap`.
  const bar = limit('guardUprightSize')
  const widest = limit('guardUprightGap')
  for (let k = 0; k < spans; k++) {
    const [from, to] = [centres[k]! + post / 2, centres[k + 1]! - post / 2]
    const clear = to - from
    const count = Math.max(0, Math.ceil((clear - widest) / (bar + widest) - tolerance('noLength')))
    if (count === 0) continue
    const gap = (clear - count * bar) / (count + 1)
    for (let j = 0; j < count; j++) {
      const start = from + gap + j * (bar + gap)
      const bottom = foot(start + bar / 2)
      out.push(member(line, 'upright', [start, start + bar], [-bar / 2, bar / 2], () => bottom, underRail))
    }
  }
  return out
}

/** The members of a glass balustrade over the stretch `s0` to `s1`: a shoe, panels with gaps, and a handrail. */
function glassMembers(line: Line, [s0, s1]: readonly [number, number], stand: Standing): GuardMember[] {
  const out: GuardMember[] = []
  const length = s1 - s0
  const depth = Math.min(limit('facadeHandrailDepth'), stand.height)
  const shoe = Math.min(limit('facadeBalustradeBase'), Math.max(0, stand.height - depth) / 2)
  const topOf: Along = (s) => stand.foot(s) + stand.height
  const underRail: Along = (s) => topOf(s) - depth
  const shoeTop: Along = (s) => stand.foot(s) + shoe
  out.push(member(line, 'rail', [s0, s1], [-depth / 2, depth / 2], underRail, topOf))
  if (shoe > tolerance('noLength')) out.push(member(line, 'shoe', [s0, s1], [-depth / 2, depth / 2], stand.foot, shoeTop))
  // Panels of one width, none wider than `facadeBalustradePanel`, `guardGlassGap` apart.
  const gap = limit('guardGlassGap')
  const count = Math.max(1, Math.ceil((length + gap) / (limit('facadeBalustradePanel') + gap) - tolerance('noLength')))
  const width = (length - (count - 1) * gap) / count
  if (!(width > tolerance('noLength'))) return out
  const half = limit('guardGlassThickness') / 2
  for (let k = 0; k < count; k++) {
    const start = s0 + k * (width + gap)
    out.push(member(line, 'pane', [start, start + width], [-half, half], shoeTop, underRail))
  }
  return out
}

/** The members of a solid guard over the stretch `s0` to `s1`: its upstand. */
function solidMembers(line: Line, [s0, s1]: readonly [number, number], stand: Standing): GuardMember[] {
  return [member(line, 'solid', [s0, s1], [-stand.thickness / 2, stand.thickness / 2], stand.foot, (s) => stand.foot(s) + stand.height)]
}

/** The distance from a point to a polygon's outline, or 0 inside it. */
function distanceToPolygon(p: Vec2, ring: readonly Vec2[]): number {
  let inside = false
  let best = Infinity
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)))
  }
  return inside ? 0 : best
}

/** The height of the highest tread or landing a point stands on, or within `reach` of, or null where it stands on none. */
function treadLevel(point: Vec2, stairs: readonly SceneStair[], reach: number): number | null {
  let best: number | null = null
  for (const stair of stairs) {
    for (const block of stair.blocks) {
      if (distanceToPolygon(point, block.outline) > reach) continue
      if (best === null || block.top > best) best = block.top
    }
  }
  return best
}

/** The distances along a guard's line a gate leaves open: the spans of the openings in its wall that fall on it. */
function gates(guard: Guard, wall: Wall | undefined, openings: readonly Opening[]): [number, number][] {
  if (wall === undefined || openings.length === 0) return []
  // Where this piece of the wall starts along it: a curved railing is a piece for each segment.
  let start = 0
  let found = false
  const near = tolerance('lineInside')
  for (const segment of wallSegments(wall)) {
    if (Math.hypot(segment.start.x - guard.from.x, segment.start.y - guard.from.y) <= near) {
      found = true
      break
    }
    start += segment.length
  }
  if (!found) return []
  const length = Math.hypot(guard.to.x - guard.from.x, guard.to.y - guard.from.y)
  return openings
    .map((opening) => openingSpan(opening))
    .map((span): [number, number] => [Math.max(0, span.from - start), Math.min(length, span.to - start)])
    .filter(([from, to]) => to - from > tolerance('noLength'))
    .sort((a, b) => a[0] - b[0])
}

/** The stretches of a line `length` long that stand once `gaps` are left open, joined where two gaps meet. */
function standing(length: number, gaps: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = []
  let cursor = 0
  for (const [from, to] of gaps) {
    if (from - cursor > tolerance('noLength')) out.push([cursor, from])
    cursor = Math.max(cursor, to)
  }
  if (length - cursor > tolerance('noLength')) out.push([cursor, length])
  return out
}

export interface GuardSceneOptions {
  /** The stairs of the floor's scene, whose treads a guard along a flight rakes with. */
  readonly stairs?: readonly SceneStair[]
}

/**
 * The guards of a floor's scene, each drawn as what it is. `plan` is the plan the scene is built
 * from: a floor's slice, which reads its whole plan, or a plan that is no slice, whose every guard
 * is drawn from its own floor's level.
 */
export function sceneGuards(plan: FloorPlan, options: GuardSceneOptions = {}): SceneGuard[] {
  try {
    return drawGuards(plan, options)
  } catch {
    return []
  }
}

/** Whether a plan can have a guard at all: a railing, an open edge or a stair to open over. */
const canHaveGuards = (whole: FloorPlan): boolean => whole.walls.some((w) => w.railing === true || w.guard !== undefined || w.virtual === true) || (whole.stairs ?? []).length > 0

/** The guards of a whole plan with the storeys' levels, worked out once for it and kept as long as the plan is. */
const KEPT_GUARDS = new WeakMap<FloorPlan, { readonly guards: readonly Guard[]; readonly levels: ReadonlyMap<string, number> }>()

/**
 * What decides the guards of a floor, as plain data to key a floor's scene by: each guard on it, its
 * level as the storey's own. Nothing for a plan that can have none, without working out any; the
 * guards of the whole plan once for all its floors, never again for each.
 */
export function floorGuardKey(plan: FloorPlan): readonly unknown[] {
  const { whole, floor } = wholePlan(plan)
  if (!canHaveGuards(whole)) return []
  let kept = KEPT_GUARDS.get(whole)
  if (kept === undefined) {
    const elevations = floorElevations(whole)
    kept = { guards: planGuards(whole, { elevations }), levels: new Map([...elevations.floors].map(([id, storey]) => [id, storey.floorLevel] as const)) }
    KEPT_GUARDS.set(whole, kept)
  }
  const { levels } = kept
  return kept.guards.filter((g) => floor === null || g.floor === floor).map((g) => ({ ...g, level: g.level - (levels.get(g.floor) ?? 0) }))
}

function drawGuards(plan: FloorPlan, options: GuardSceneOptions): SceneGuard[] {
  const { whole, floor } = wholePlan(plan)
  // A plan with nothing that can be a guard has none.
  if (!canHaveGuards(whole)) return []
  const elevations = floorElevations(whole)
  const walls = new Map(whole.walls.map((w) => [w.id, w] as const))
  const out: SceneGuard[] = []
  for (const guard of planGuards(whole, { elevations })) {
    if (floor !== null && guard.floor !== floor) continue
    const storey = elevations.floors.get(guard.floor)
    if (storey === undefined || !isPoint(guard.from) || !isPoint(guard.to)) continue
    const run = { x: guard.to.x - guard.from.x, y: guard.to.y - guard.from.y }
    const length = Math.hypot(run.x, run.y)
    if (!(length > tolerance('noLength')) || !(guard.height > tolerance('noLength'))) continue
    const line: Line = { origin: guard.from, dir: { x: run.x / length, y: run.y / length }, normal: { x: -run.y / length, y: run.x / length } }
    // Where it stands: on its floor, or, along a flight, on the treads its two ends stand on.
    const level = guard.level - storey.floorLevel
    const reach = guard.thickness / 2 + tolerance('lineInside')
    const lower = treadLevel(guard.from, options.stairs ?? [], reach)
    const upper = treadLevel(guard.to, options.stairs ?? [], reach)
    const raked = lower !== null && upper !== null && Math.abs(upper - lower) > tolerance('sameFloorLevel')
    const base = raked ? lower : level
    const rise = raked ? upper - lower : 0
    const stand: Standing = { foot: (s) => base + (rise * s) / length, height: guard.height, thickness: guard.thickness }
    const wall = guard.wall === null ? undefined : walls.get(guard.wall)
    const openings = guard.stated && wall !== undefined ? whole.openings.filter((o) => o.wall === wall.id) : []
    const runs = standing(length, gates(guard, wall, openings))
    const build = guard.kind === 'glass' ? glassMembers : guard.kind === 'solid' ? solidMembers : railMembers
    const members = runs.flatMap((r) => build(line, r, stand))
    if (members.length === 0) continue
    out.push({
      id: guard.id,
      floor: guard.floor,
      kind: guard.kind,
      stated: guard.stated,
      source: guard.source,
      from: guard.from,
      to: guard.to,
      length,
      level: base,
      rise,
      height: guard.height,
      thickness: guard.thickness,
      runs,
      members,
      recipe: {
        name: 'railing',
        style: guard.kind,
        params: {
          length,
          height: guard.height,
          thickness: guard.thickness,
          rise,
          postSize: limit('guardPostSize'),
          postSpan: limit('guardPostSpan'),
          railDepth: Math.min(limit('facadeHandrailDepth'), guard.height),
          uprightSize: limit('guardUprightSize'),
          uprightGap: limit('guardUprightGap'),
          glassThickness: limit('guardGlassThickness'),
          glassGap: limit('guardGlassGap'),
          shoeHeight: limit('facadeBalustradeBase'),
          panelWidth: limit('facadeBalustradePanel')
        }
      }
    })
  }
  return out
}

/** A convex solid cut at `top`, a height above its storey's floor: what stands below it, closed by its own face there; null when none of it stands above the floor it started at. */
export function solidBelow(solid: PartSolid, top: number): PartSolid | null {
  const cut = cutSolid(solid, { n: at(0, 0, -1), c: top })
  if (cut === null) return null
  const heights = cut.flat().map((p) => p.z)
  return Math.max(...heights) - Math.min(...heights) > tolerance('noLength') ? cut : null
}

/** A guard cut at `top`, a height above its storey's floor: each member kept as far as it stands below it; null when none does. */
export function guardBelow(guard: SceneGuard, top: number): SceneGuard | null {
  const members = guard.members.flatMap((m): GuardMember[] => {
    const solid = solidBelow(m.solid, top)
    return solid === null ? [] : [{ kind: m.kind, solid }]
  })
  return members.length === 0 ? null : { ...guard, members }
}
