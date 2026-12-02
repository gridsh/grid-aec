/**
 * VEW-101: a ramp and a parking bay made solid, for every view and file that is not the floor
 * plan: the section, the 3D view, the GLB, the OBJ and the IFC. The plan's figures are
 * `parking.ts`'s (`planRamps`, `soundBays`); this only gives them a body.
 *
 * A ramp is a sloping slab laid on its middle line: each straight stretch a band whose top rises
 * evenly with the distance walked along the line, from the lower floor's level to the upper's,
 * and each turn a level square at the height the line has reached there. The slab hangs
 * `rampDrawnThickness` under that top, measured upright: the plan states no thickness. A bay is
 * the ring of its painted lines, `bayLineDrawn` wide, inside its footprint, a hair thick on the
 * floor.
 *
 * Pure: a plan in, shapes out. Heights are in metres from the datum unless a `base` is given,
 * which they are then measured from.
 */

import type { Bay } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { floorOf, wholePlan } from './floors'
import { bayFootprint, planRamps, soundBays, type RampLayout } from './parking'
import type { RoofPlane } from './roofs'
import type { SceneSolid, ScenePiece } from './scene3d'
import type { SectionFace, SectionFrame, SectionPart, SectionPiece } from './section'
import { convexHull } from './polygons'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, distance, dot, normalize, scale, signedArea, sub } from './vec2'

/** How thick a ramp's slab is drawn under its top, upright. */
export function rampThickness(): number {
  return limit('rampDrawnThickness')
}

/** One straight stretch of a ramp: its band on plan and the levels of its top at either end. */
export interface RampStretch {
  readonly from: Vec2
  readonly to: Vec2
  /** The unit way from `from` to `to`. */
  readonly along: Vec2
  readonly length: number
  /** The band, counter-clockwise, as `planRamps` lays it. */
  readonly outline: readonly Vec2[]
  /** The level of its top at `from` and at `to`, in metres from the datum. */
  readonly bottomLevel: number
  readonly topLevel: number
}

/** A turn of a ramp: a level square at the height its middle line has reached there. */
export interface RampTurn {
  readonly outline: readonly Vec2[]
  readonly level: number
}

export interface RampBody {
  readonly stretches: readonly RampStretch[]
  readonly turns: readonly RampTurn[]
}

/**
 * WRT-114: a curved ramp's body: one stretch per step of its middle line, the band between its two
 * edges across that step, its levels by the length walked along the arc, and no level turns.
 */
function curvedRampBody(ramp: RampLayout, curve: NonNullable<RampLayout['curve']>): RampBody {
  const none = tolerance('noLength')
  const line = ramp.line
  const inner = Math.max(0, curve.radius - ramp.width / 2)
  const outer = curve.radius + ramp.width / 2
  const angleOf = (p: Vec2): number => Math.atan2(p.y - curve.centre.y, p.x - curve.centre.x)
  const at = (r: number, a: number): Vec2 => ({ x: curve.centre.x + r * Math.cos(a), y: curve.centre.y + r * Math.sin(a) })
  const levelAt = (walked: number): number => ramp.lower.level + (ramp.length > 0 ? (ramp.rise * walked) / ramp.length : 0)
  const stretches: RampStretch[] = []
  let walked = 0
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1]!
    const to = line[i]!
    const length = distance(from, to)
    if (length <= none) continue
    const a = angleOf(from)
    let turn = angleOf(to) - a
    if (turn > Math.PI) turn -= 2 * Math.PI
    if (turn < -Math.PI) turn += 2 * Math.PI
    const arc = curve.radius * Math.abs(turn)
    const band = [at(inner, a), at(outer, a), at(outer, a + turn), at(inner, a + turn)]
    const outline = signedArea(band) < 0 ? [...band].reverse() : band
    stretches.push({ from, to, along: normalize(sub(to, from)), length, outline, bottomLevel: levelAt(walked), topLevel: levelAt(walked + arc) })
    walked += arc
  }
  return { stretches, turns: [] }
}

/** A ramp's stretches and turns, with the level of its top along them. */
export function rampBody(ramp: RampLayout): RampBody {
  if (ramp.curve !== null) return curvedRampBody(ramp, ramp.curve)
  const none = tolerance('noLength')
  const line = ramp.line
  const levelAt = (walked: number): number => ramp.lower.level + (ramp.length > 0 ? (ramp.rise * walked) / ramp.length : 0)
  const stretches: RampStretch[] = []
  const reached: number[] = [0]
  let walked = 0
  let piece = 0
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1]!
    const to = line[i]!
    const length = distance(from, to)
    if (length > none) {
      const outline = ramp.pieces[piece++]
      if (outline !== undefined) stretches.push({ from, to, along: normalize(sub(to, from)), length, outline, bottomLevel: levelAt(walked), topLevel: levelAt(walked + length) })
      walked += length
    }
    reached.push(walked)
  }
  const turns: RampTurn[] = []
  for (let i = 1; i < line.length - 1; i++) {
    const outline = ramp.pieces[piece++]
    if (outline !== undefined) turns.push({ outline, level: levelAt(reached[i]!) })
  }
  return { stretches, turns }
}

/** The plane of a stretch's top, its heights measured from `base`. */
function stretchPlane(stretch: RampStretch, base: number): RoofPlane {
  const gradient = stretch.length > 0 ? (stretch.topLevel - stretch.bottomLevel) / stretch.length : 0
  return {
    z0: stretch.bottomLevel - base - gradient * dot(stretch.from, stretch.along),
    gx: gradient * stretch.along.x,
    gy: gradient * stretch.along.y
  }
}

const levelPlane = (level: number, base: number): RoofPlane => ({ z0: level - base, gx: 0, gy: 0 })

/** A ramp in the 3D scene: its slab as pieces raised onto their planes, its top at 0. */
export interface SceneRamp {
  readonly id: string
  readonly name: string
  /** The floors it joins, the lower first. */
  readonly floors: readonly [string, string]
  readonly solid: SceneSolid
}

/** A ramp's slab for the 3D scene, its heights measured from `base` (the level of the floor it is drawn on). */
export function sceneRamp(ramp: RampLayout, base: number): SceneRamp {
  const { stretches, turns } = rampBody(ramp)
  const pieces: ScenePiece[] = [
    ...stretches.map((s): ScenePiece => ({ outline: s.outline, holes: [], rise: stretchPlane(s, base) })),
    ...turns.map((t): ScenePiece => ({ outline: t.outline, holes: [], rise: levelPlane(t.level, base) }))
  ]
  return { id: ramp.id, name: ramp.name, floors: [ramp.lower.floor, ramp.upper.floor], solid: { pieces, bottom: -rampThickness(), top: 0 } }
}

/** A parking bay in the 3D scene: the ring of its painted lines on the floor. */
export interface SceneBay {
  readonly id: string
  readonly floor: string
  readonly number: string | null
  readonly kind: string | null
  readonly solid: SceneSolid
}

/** A bay's painted lines: its footprint less the same footprint `bayLineDrawn` smaller on every side. */
export function sceneBay(bay: Bay): SceneBay {
  const line = limit('bayLineDrawn')
  const outline = bayFootprint(bay)
  const inner = { ...bay, width: bay.width - 2 * line, length: bay.length - 2 * line }
  const holes = inner.width > tolerance('noLength') && inner.length > tolerance('noLength') ? [[...bayFootprint(inner)].reverse()] : []
  const lift = tolerance('floorLift')
  return { id: bay.id, floor: floorOf(bay), number: bay.number ?? null, kind: bay.kind ?? null, solid: { pieces: [{ outline, holes }], bottom: lift, top: 2 * lift } }
}

/**
 * The ramps and bays of the scene of `plan`: for a floor's slice, the ramps that rise from it and
 * its bays, its floor's level the base; for a plan that is no slice, every ramp from its lower
 * floor's z = 0, and every bay (C5).
 */
export function sceneParking(plan: FloorPlan): { readonly ramps: SceneRamp[]; readonly bays: SceneBay[] } {
  const bays = (plan.bays ?? []).length === 0 ? [] : soundBays(plan).map(sceneBay)
  const ramps: SceneRamp[] = []
  // A floor's slice keeps every ramp of the plan it was cut from (`planRamps`).
  if ((plan.ramps ?? []).length > 0) {
    const { floor } = wholePlan(plan)
    for (const ramp of planRamps(plan).ramps) {
      if (floor !== null && ramp.lower.floor !== floor) continue
      ramps.push(sceneRamp(ramp, ramp.lower.level))
    }
  }
  return { ramps, bays }
}

// ── In a section ─────────────────────────────────────────────────────────────────────────────

const acrossOf = (frame: SectionFrame, p: Vec2): number => dot(sub(p, frame.start), frame.right)
const beyondOf = (frame: SectionFrame, p: Vec2): number => dot(sub(p, frame.start), frame.look)

/** A convex outline kept where `side(p) >= 0`. */
function clipConvex(ring: readonly Vec2[], side: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const sa = side(a)
    const sb = side(b)
    if (sa >= 0) out.push(a)
    if (sa >= 0 !== sb >= 0) out.push(add(a, scale(sub(b, a), sa / (sa - sb))))
  }
  return out
}

/** Where the cut line runs inside a convex outline: one stretch of x, or null. */
function crossing(frame: SectionFrame, ring: readonly Vec2[]): [number, number] | null {
  const xs: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const da = beyondOf(frame, a)
    const db = beyondOf(frame, b)
    if (da > 0 === db > 0) continue
    xs.push(acrossOf(frame, a) + (acrossOf(frame, b) - acrossOf(frame, a)) * (da / (da - db)))
  }
  if (xs.length < 2) return null
  const x0 = Math.max(0, Math.min(...xs))
  const x1 = Math.min(frame.length, Math.max(...xs))
  return x1 - x0 > tolerance('noLength') ? [x0, x1] : null
}

/** What a section cuts and sees of the plan's ramps: their slabs cut, then each piece beyond. */
export interface RampSection {
  readonly parts: readonly SectionPart[]
  readonly faces: readonly SectionFace[]
  /** The ramps it draws, cut or seen, in the plan's order. */
  readonly drawn: readonly string[]
}

/**
 * The plan's ramps in the section along `frame`: where the line crosses a piece, the slab's cut,
 * its top following the slope; and every piece past the line, as its outline seen from the cut
 * (the shape its slab covers, kept within the line's length), at its middle's depth.
 */
export function rampSection(plan: FloorPlan, frame: SectionFrame, snap: (v: number) => number): RampSection {
  if ((plan.ramps ?? []).length === 0) return { parts: [], faces: [], drawn: [] }
  const thickness = rampThickness()
  const parts: SectionPart[] = []
  const faces: SectionFace[] = []
  const drawn: string[] = []
  const at = (x: number): Vec2 => add(frame.start, scale(frame.right, x))
  for (const ramp of planRamps(plan).ramps) {
    const { stretches, turns } = rampBody(ramp)
    const pieces = [
      ...stretches.map((s) => ({ outline: s.outline, plane: stretchPlane(s, 0) })),
      ...turns.map((t) => ({ outline: t.outline, plane: levelPlane(t.level, 0) }))
    ]
    const rings: Vec2[][] = []
    for (const piece of pieces) {
      const top = (p: Vec2): number => piece.plane.z0 + piece.plane.gx * p.x + piece.plane.gy * p.y
      const cut = crossing(frame, piece.outline)
      if (cut !== null) {
        const [x0, x1] = cut
        const [t0, t1] = [top(at(x0)), top(at(x1))]
        const ring = [
          { x: snap(x0), y: snap(t0 - thickness) },
          { x: snap(x1), y: snap(t1 - thickness) },
          { x: snap(x1), y: snap(t1) },
          { x: snap(x0), y: snap(t0) }
        ]
        if (Math.abs(signedArea(ring)) > 0) rings.push(ring)
      }
      // Beyond the cut: the piece past the line, within its length, seen as the outline of its slab.
      const kept = clipConvex(
        clipConvex(
          clipConvex(piece.outline, (p) => beyondOf(frame, p)),
          (p) => acrossOf(frame, p)
        ),
        (p) => frame.length - acrossOf(frame, p)
      )
      if (kept.length < 3) continue
      const seen = convexHull(kept.flatMap((p) => [{ x: snap(acrossOf(frame, p)), y: snap(top(p)) }, { x: snap(acrossOf(frame, p)), y: snap(top(p) - thickness) }]))
      if (seen.length < 3 || !(Math.abs(signedArea(seen)) > 0)) continue
      const depth = kept.reduce((sum, p) => sum + beyondOf(frame, p), 0) / kept.length
      const outline: SectionPiece = { outline: seen, holes: [] }
      faces.push({ kind: 'ramp', id: ramp.id, floor: ramp.lower.floor, depth, pieces: [outline], edge: null })
    }
    if (rings.length > 0) parts.push({ kind: 'ramp', id: ramp.id, floor: ramp.lower.floor, rings })
    if (rings.length > 0 || faces.some((f) => f.id === ramp.id)) drawn.push(ramp.id)
  }
  return { parts, faces, drawn }
}
