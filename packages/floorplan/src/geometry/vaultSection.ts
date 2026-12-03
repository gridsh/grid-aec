/**
 * LVL-47: the domes, barrel vaults and towers on a floor's roof (`vaults.ts`) in a section.
 *
 * Each is cut true along the line: between the places its cut jumps (`VaultSolid.breaks`: its
 * walls' faces, the edges of a dome's opening and its drum, a vault's ends), its cut is sampled
 * twice `vaultPiecesUp` times, closer at the ends of each stretch, from the underside to the top
 * (`VaultSolid.span`), so a dome and a vault are cut on their curves and a tower's walls, cap and
 * spire as they stand. What lies beyond the cut is one face per solid: at each place across, from
 * its foot up to the highest point of it beyond the line, the way the section looks.
 *
 * Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import type { SectionFace, SectionFrame, SectionPart } from './section'
import { floorVaults, type VaultSolid } from './vaults'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, dot, scale, signedArea, sub } from './vec2'

export interface VaultSectionParts {
  readonly parts: readonly SectionPart[]
  readonly faces: readonly SectionFace[]
}

/**
 * The cuts and the faces beyond of the vaults and towers on `floor`'s roof, along a section's line.
 * `level` is the floor's level from the section's datum; `snap` puts a number on the section's grid.
 */
export function vaultSection(plan: FloorPlan, floor: string, level: number, frame: SectionFrame, snap: (v: number) => number): VaultSectionParts {
  const parts: SectionPart[] = []
  const faces: SectionFace[] = []
  for (const solid of floorVaults(plan, floor).solids) {
    const rings = cutOf(solid, level, frame, snap)
    if (rings.length > 0) parts.push({ kind: 'roof', id: solid.id, floor, rings })
    const seen = faceOf(solid, level, frame, snap)
    if (seen !== null) faces.push({ kind: 'roof', id: solid.id, floor, ...seen, edge: null })
  }
  return { parts, faces }
}

const pointAt = (frame: SectionFrame, x: number): Vec2 => add(frame.start, scale(frame.right, x))

/** The `k`th of `steps` places from 0 to 1, closer together at the ends, where a curve that springs upright is steepest. */
const spaced = (k: number, steps: number): number => (1 - Math.cos((Math.PI * k) / steps)) / 2

/** The stretch across the section the solid's circle reaches, within the line; null when it misses it. */
function reachAcross(solid: VaultSolid, frame: SectionFrame, beyondToo: boolean): readonly [number, number] | null {
  const off = sub(solid.reach.centre, frame.start)
  const d = dot(off, frame.look)
  const r = solid.reach.radius
  if (!beyondToo && Math.abs(d) >= r) return null
  if (beyondToo && d <= -r) return null
  const half = beyondToo ? r : Math.sqrt(r * r - d * d)
  const x = dot(off, frame.right)
  const from = Math.max(0, x - half)
  const to = Math.min(frame.length, x + half)
  return to - from > tolerance('noLength') ? [from, to] : null
}

/** The solid's cut along the line: one ring per stretch between the places its cut jumps. */
function cutOf(solid: VaultSolid, level: number, frame: SectionFrame, snap: (v: number) => number): Vec2[][] {
  const reach = reachAcross(solid, frame, false)
  if (reach === null) return []
  const [from, to] = reach
  const stops = [from, to, ...solid.breaks(frame.start, frame.right).filter((t) => t > from && t < to)].sort((a, b) => a - b)
  const steps = 2 * limit('vaultPiecesUp')
  const rings: Vec2[][] = []
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i]!
    const b = stops[i + 1]!
    if (b - a <= tolerance('noLength')) continue
    // Just inside the stretch at its ends, so a jump at either end is read from this side.
    const nudge = Math.min(tolerance('noLength'), (b - a) / 1000)
    const bottom: Vec2[] = []
    const top: Vec2[] = []
    for (let k = 0; k <= steps; k++) {
      const x = k === 0 ? a + nudge : k === steps ? b - nudge : a + (b - a) * spaced(k, steps)
      const span = solid.span(pointAt(frame, x))
      if (span === null) continue
      const across = k === 0 ? a : k === steps ? b : x
      bottom.push({ x: snap(across), y: snap(level + span[0]) })
      top.push({ x: snap(across), y: snap(level + span[1]) })
    }
    if (bottom.length < 2) continue
    const ring = [...bottom, ...top.reverse()]
    if (Math.abs(signedArea(ring)) > tolerance('noArea')) rings.push(ring)
  }
  return rings
}

/** The solid seen beyond the cut: its outline from its foot to its highest point beyond the line, and how far beyond it is. */
function faceOf(solid: VaultSolid, level: number, frame: SectionFrame, snap: (v: number) => number): Pick<SectionFace, 'depth' | 'pieces'> | null {
  const reach = reachAcross(solid, frame, true)
  if (reach === null) return null
  const [from, to] = reach
  const centre = dot(sub(solid.reach.centre, frame.start), frame.look)
  const r = solid.reach.radius
  const near = Math.max(0, centre - r)
  const far = centre + r
  const steps = 2 * limit('vaultPiecesUp')
  const pieces: { outline: Vec2[]; holes: Vec2[][] }[] = []
  let run: Vec2[] = []
  const close = (): void => {
    if (run.length >= 2) {
      const ring = [...run.map((p) => ({ x: p.x, y: snap(level + solid.foot) })), ...[...run].reverse()]
      if (Math.abs(signedArea(ring)) > tolerance('noArea')) pieces.push({ outline: ring, holes: [] })
    }
    run = []
  }
  for (let k = 0; k <= steps; k++) {
    const x = from + (to - from) * spaced(k, steps)
    const on = pointAt(frame, x)
    let high = -Infinity
    for (let j = 0; j <= steps; j++) {
      const span = solid.span(add(on, scale(frame.look, near + ((far - near) * j) / steps)))
      if (span !== null) high = Math.max(high, span[1])
    }
    if (high === -Infinity) close()
    else run.push({ x: snap(x), y: snap(level + high) })
  }
  close()
  return pieces.length === 0 ? null : { depth: Math.max(0, centre), pieces }
}
