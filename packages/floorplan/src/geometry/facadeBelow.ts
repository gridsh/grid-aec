/**
 * SHT-49: what an elevation shows of the parts below the ground, which the ground hides: the
 * outlines of the storeys and light wells under it, cut at the ground line, and each ramp that
 * goes down, as a line from its lower end up to the ground. A drawing draws them dashed.
 *
 * Pure: faces and the ground in, plain data out. It reads the facade's own faces and the plan's
 * ramps, so the dashed parts are the very parts the facade works out above the ground.
 */

import type { FloorPlan } from './plan'
import type { FacadeFace } from './facade'
import { cutOutline } from './polygons'
import { planRamps } from './parking'
import type { Vec2 } from './vec2'

/** One face's part under the ground: its rings, `[u, z]`, closed, cut at the ground line. */
export interface FacadeBelowFace {
  readonly kind: 'wall' | 'slab' | 'plinth'
  readonly floor: string
  readonly wall: string | null
  /** Its plane, front to back, as the face it comes from. */
  readonly tier: 0 | 1 | 2
  readonly rings: readonly (readonly (readonly [number, number])[])[]
}

/** A ramp seen from the side: its middle line from its lower end, `[u, z]`, up to the ground or its upper end. */
export interface FacadeBelowRamp {
  readonly id: string
  readonly from: readonly [number, number]
  readonly to: readonly [number, number]
}

export interface FacadeBelow {
  readonly faces: readonly FacadeBelowFace[]
  readonly ramps: readonly FacadeBelowRamp[]
}

const fine = (metres: number): number => Number(metres.toFixed(6)) + 0

/** The ground's cut: the region under the ground line over `[u0, u1]`, as a polygon to cut faces with. */
function underGround(line: readonly (readonly [number, number])[], lowest: number): [number, number][] {
  const first = line[0]!
  const last = line[line.length - 1]!
  return [...line.map(([u, z]): [number, number] => [u, z]), [last[0], lowest], [first[0], lowest]]
}

/**
 * The parts of `faces` under the ground, and the plan's ramps that go down to it. `groundAt` is
 * the ground's level at a point across the facade, `groundLine` its line between two points, and
 * `across` the way `u` runs on the plan.
 */
export function facadeBelow(
  plan: FloorPlan,
  faces: readonly FacadeFace[],
  groundAt: (u: number) => number,
  groundLine: (u0: number, u1: number) => [number, number][],
  across: Vec2
): FacadeBelow | null {
  const own = faces.filter((f) => f.kind === 'wall' || f.kind === 'slab' || f.kind === 'plinth')
  const buried = own.filter((f) => f.bottom < Math.min(groundAt(f.u0), groundAt(f.u1)) || f.bottom < groundAt((f.u0 + f.u1) / 2))
  const out: FacadeBelowFace[] = []
  if (buried.length > 0) {
    const [lo, hi] = [Math.min(...buried.map((f) => f.u0)), Math.max(...buried.map((f) => f.u1))]
    const bottom = Math.min(...buried.map((f) => f.bottom))
    const line = groundLine(lo, hi)
    const lowest = bottom - (Math.max(...line.map(([, z]) => z)) - bottom)
    const under = underGround(line, lowest)
    for (const face of buried) {
      const ring = face.outline.map(([u, z]): [number, number] => [u, z])
      const cut = cutOutline('intersection', [[ring]], [[under]])
      if (cut === null || cut.length === 0) continue
      const rings = cut.flatMap((polygon) => polygon.map((r) => r.map(([u, z]) => [fine(u), fine(z)] as const)))
      if (rings.length === 0) continue
      out.push({ kind: face.kind as FacadeBelowFace['kind'], floor: face.floor, wall: face.wall, tier: face.tier, rings })
    }
  }
  const ramps: FacadeBelowRamp[] = []
  for (const ramp of planRamps(plan).ramps) {
    const at = (end: { at: Vec2 }): number => end.at.x * across.x + end.at.y * across.y
    const from: [number, number] = [fine(at(ramp.lower)), fine(ramp.lower.level)]
    let to: [number, number] = [fine(at(ramp.upper)), fine(ramp.upper.level)]
    if (!(from[1] < groundAt(from[0]))) continue
    // Where it climbs through the ground, it stops: above that it is no longer buried.
    if (to[1] > groundAt(to[0])) {
      let [a, b] = [0, 1]
      const point = (t: number): [number, number] => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
      for (let i = 0; i < 40; i++) {
        const m = (a + b) / 2
        const [u, z] = point(m)
        if (z < groundAt(u)) a = m
        else b = m
      }
      const [u, z] = point(a)
      to = [fine(u), fine(z)]
    }
    ramps.push({ id: ramp.id, from, to })
  }
  return out.length === 0 && ramps.length === 0 ? null : { faces: out, ramps }
}
