/**
 * MOD-3: a glass wall in 3D, for the 3D views and the 3D files.
 *
 * A wall whose type is glazed (`wallGlazed`: a curtain wall, a glazed partition) is no longer one
 * solid of glass as thick as the wall. It is:
 *
 * - **panes**, each a flat piece of glass on the wall's middle line, as thick as a window's glass
 *   (`glassThickness`) in the 3D files, and a single sheet, with no thickness, where a picture is
 *   made of it (`GlassPane.thin`). A door, a window or an opening in the wall leaves a hole in the
 *   pane, and the part of the wall over it, as the wall's own elevation holds it;
 * - **mullions** (uprights) and **transoms** (cross members) at the spacing the wall's type states
 *   or `curtainGrid` takes (`curtainMullion`, `curtainTransom`), each as wide and as deep as the
 *   type states (`mullionWidth`, `mullionDepth`) or the table says, about the middle line. A
 *   member stops where a door or a window opens, and the panes stop at the members' faces;
 * - **transoms at the slab levels** a wall that rises through floors passes, the slab's middle;
 * - the doors' and windows' own frames, sashes and leaves stay the openings' (`SceneOpening`).
 *
 * A bay that repeats, the same width and height with nothing cut from it, is listed once with the
 * places it stands in (`GlassBay`), so a tower's facade can be one assembly placed many times.
 * A curved wall is drawn by the straight pieces it is raised in. Where a corner stops the glass
 * short of its axis's end, against a solid wall's face (FIX-6, `glassSpan`), the panes and members
 * stop there too.
 *
 * It only draws the model. Pure and never throws: a wall that cannot be drawn is left out.
 */

import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { FloorPlan } from './plan'
import type { PartPoint, PartSolid } from './facadeParts'
import type { SceneWall, WallBasis } from './scene3d'
import type { Vec2 } from './vec2'
import { SLAB_THICKNESS, floorElevations } from './elevations'
import { cornersSolid, solidBelow } from './guardScene'
import { floorOf, planFloors, wholePlan } from './floors'
import { curtainGrid, curtainWallOf } from './curtainWall'
import { wallTypeOf } from './partTypes'
import { cutOutline, piecesAsRings, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import { wallLength } from './wall'
import { glassSpan } from './glassWalls'

export type GlassMemberKind = 'mullion' | 'transom'

/** A mullion or a transom: a convex solid. */
export interface GlassMember {
  readonly kind: GlassMemberKind
  readonly solid: PartSolid
}

/**
 * One piece of glass, flat on the wall's middle line, in the wall's own frame: `u` along the wall
 * and `v` up it, in metres, its outline counter-clockwise and its holes clockwise. `basis` puts the
 * frame in the model; `length` and `height` are those of the face it lies in.
 */
export interface GlassPane {
  /** A single sheet: it has no thickness in a picture. The 3D files draw it as a closed pane `GlassWall.thickness` thick. */
  readonly thin: true
  readonly basis: WallBasis
  readonly length: number
  readonly height: number
  readonly outline: readonly Vec2[]
  readonly holes: readonly (readonly Vec2[])[]
}

/** A bay that repeats: `count` panes `width` wide and `height` high with nothing cut from them, at these places (`u`, `v` of a lower corner, along the wall). */
export interface GlassBay {
  readonly width: number
  readonly height: number
  readonly count: number
  readonly at: readonly (readonly [number, number])[]
}

/** What a renderer's scene needs to make a glass wall itself: its recipe's name, the glass it takes and the sizes the drawing took. */
export interface GlassWallRecipe {
  readonly name: 'glass-wall'
  /** The material the panes take: a sheet of one pane of glass. */
  readonly glass: { readonly thin: true; readonly panes: 1 }
  readonly params: Readonly<Record<string, number>>
}

export interface SceneGlassWall {
  /** The wall's id. */
  readonly id: string
  /** How thick a pane is drawn in the 3D files. */
  readonly thickness: number
  readonly panes: readonly GlassPane[]
  readonly members: readonly GlassMember[]
  readonly bays: readonly GlassBay[]
  readonly recipe: GlassWallRecipe
}

/** A face of the wall raised on its own basis: the whole of a straight wall, or one straight piece of a curved one. */
interface Face {
  readonly basis: WallBasis
  readonly outline: readonly Vec2[]
  readonly holes: readonly (readonly Vec2[])[]
  /** How far along the wall's length, in metres, this face starts. */
  readonly from: number
  readonly length: number
}

/** The box round a hole: where members must not stand. */
interface Hole {
  readonly u: readonly [number, number]
  readonly v: readonly [number, number]
}

const fine = (v: number): number => Number(v.toFixed(6)) + 0

/** What is left of `[from, to]` once every span in `cuts` is taken out of it. */
function without(from: number, to: number, cuts: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = []
  let cursor = from
  for (const [lo, hi] of [...cuts].sort((a, b) => a[0] - b[0])) {
    if (hi <= cursor) continue
    if (lo - cursor > tolerance('noLength')) out.push([cursor, Math.min(lo, to)])
    cursor = Math.max(cursor, hi)
  }
  if (to - cursor > tolerance('noLength')) out.push([cursor, to])
  return out
}

/** The box of a member in a face's frame: `u` along, `a` across the wall about its middle line, `v` up. */
function frameBox(basis: WallBasis, [u0, u1]: readonly [number, number], [a0, a1]: readonly [number, number], [v0, v1]: readonly [number, number]): PartSolid {
  const corners: PartPoint[] = []
  for (const v of [v0, v1]) {
    for (const a of [a0, a1]) {
      for (const u of [u0, u1]) {
        corners.push({
          x: basis.origin.x + basis.along.x * u + basis.across.x * a + basis.up.x * v,
          y: basis.origin.y + basis.along.y * u + basis.across.y * a + basis.up.y * v,
          z: basis.origin.z + basis.along.z * u + basis.across.z * a + basis.up.z * v
        })
      }
    }
  }
  return cornersSolid(corners)
}

/** The faces a wall is raised in: its one elevation, or the pieces of its curve. */
function facesOf(wall: SceneWall): Face[] {
  if (wall.pieces !== undefined) {
    return wall.pieces.map((piece) => ({ basis: piece.basis, outline: piece.elevation.outline, holes: piece.elevation.holes, from: piece.from ?? 0, length: piece.elevation.length }))
  }
  return [{ basis: wall.basis, outline: wall.elevation.outline, holes: wall.elevation.holes, from: 0, length: wall.elevation.length }]
}

/** A face's outline kept between `first` and `last` along the wall (FIX-6): null where none of it is. */
function faceWithin(face: Face, first: number, last: number): Face | null {
  const [lo, hi] = [Math.max(0, first - face.from), Math.min(face.length, last - face.from)]
  if (!(hi - lo > tolerance('noLength'))) return null
  if (lo <= tolerance('noLength') && hi >= face.length - tolerance('noLength')) return face
  const strip: Polygon = [[[lo, -1e6], [hi, -1e6], [hi, 1e6], [lo, 1e6]]]
  const cut = cutOutline('intersection', strip, [[ringOf(face.outline)]] as MultiPolygon)
  const piece = cut === null ? undefined : piecesAsRings(cut).find((p) => p.outline.length >= 3)
  return piece === undefined ? null : { ...face, outline: piece.outline }
}

/** Where a face's outline runs along it, from its own start. */
const spanOf = (face: Face): readonly [number, number] => [Math.min(...face.outline.map((p) => p.x)), Math.max(...face.outline.map((p) => p.x))]

const box = (ring: readonly Vec2[]): Hole => ({
  u: [Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x))],
  v: [Math.min(...ring.map((p) => p.y)), Math.max(...ring.map((p) => p.y))]
})

/** The heights of the slabs a wall passes, as the middle of each, above its own floor's level: none for a wall that rises through no floor. */
function slabLevels(plan: FloorPlan, wallFloor: string, height: number): { readonly at: number; readonly slab: number }[] {
  const { whole } = wholePlan(plan)
  const elevations = floorElevations(whole)
  const base = elevations.floors.get(wallFloor)?.floorLevel
  if (base === undefined) return []
  const out: { at: number; slab: number }[] = []
  for (const floor of planFloors(whole)) {
    const level = elevations.floors.get(floor.id)?.floorLevel
    if (level === undefined || floor.id === wallFloor) continue
    const slab = floor.slab ?? SLAB_THICKNESS
    const top = level - base
    if (top > tolerance('sameFloorLevel') && top - slab > tolerance('noLength') && top <= height + tolerance('noLength')) out.push({ at: fine(top - slab / 2), slab })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** A glass wall in 3D: its panes, its members and its repeated bays. */
function drawWall(plan: FloorPlan, scene: SceneWall): SceneGlassWall | null {
  const wall = plan.walls.find((w) => w.id === scene.id)
  if (wall === undefined) return null
  const spacing = curtainWallOf(plan, wall)
  if (spacing === null) return null
  // FIX-6: the glass runs between the ends its corners leave it.
  const [first, last] = glassSpan(wall, scene.elevation.ends)
  const faces = facesOf(scene).flatMap((face) => faceWithin(face, first, last) ?? [])
  if (faces.length === 0) return null
  const type = wallTypeOf(plan, wall)
  const width = type?.mullionWidth ?? limit('mullionWidth')
  const depth = type?.mullionDepth ?? limit('mullionDepth')
  const none = tolerance('noLength')
  const height = Math.max(...faces.flatMap((f) => f.outline.map((p) => p.y)))
  const total = scene.pieces === undefined ? scene.elevation.length : wallLength(wall)
  // The wall's own grid, from its start, as an elevation draws it; a curve's faces take theirs from the same line.
  const [u0, u1] = [Math.max(0, first), Math.min(total, last)]
  const whole = scene.pieces === undefined ? faces[0]!.outline : [{ x: u0, y: 0 }, { x: u1, y: 0 }, { x: u1, y: height }, { x: u0, y: height }]
  const grid = curtainGrid({ u0, u1, bottom: 0, top: height, outline: whole.map((p) => [p.x, p.y] as const) }, spacing)
  const slabs = slabLevels(plan, floorOf(wall), height)
  // The spacing's cross members, but none where a slab's own stands.
  const spaced = grid.transoms.map((t) => t.at).filter((z) => !slabs.some((s) => Math.abs(z - s.at) <= s.slab / 2 + width / 2))
  const levels = [...spaced, ...slabs.map((s) => s.at)].sort((a, b) => a - b)
  const band = (z: number): [number, number] => [fine(z - width / 2), fine(z + width / 2)]

  const panes: GlassPane[] = []
  const members: GlassMember[] = []
  const plain: { width: number; height: number; at: [number, number] }[] = []
  for (const face of faces) {
    const [lo, hi] = spanOf(face)
    const [f0, f1] = [face.from + lo, face.from + hi]
    const holes = face.holes.map(box)
    const vLow = Math.min(...face.outline.map((p) => p.y))
    const vHigh = Math.max(...face.outline.map((p) => p.y))
    // Where this face's members stand, in its own frame; one at a piece's start belongs to the piece it starts.
    const mullions = grid.mullions.filter((m) => m.at >= f0 - none && m.at < f1 - none).map((m) => ({ at: m.at - face.from, from: Math.max(m.from, vLow), to: Math.min(m.to, vHigh) }))
    for (const m of mullions) {
      const cuts = holes.filter((h) => m.at + width / 2 > h.u[0] && m.at - width / 2 < h.u[1]).map((h) => h.v)
      for (const [from, to] of without(m.from, m.to, cuts)) members.push({ kind: 'mullion', solid: frameBox(face.basis, [m.at - width / 2, m.at + width / 2], [-depth / 2, depth / 2], [from, to]) })
    }
    const crosses = levels.filter((z) => z > vLow + none && z < vHigh - none)
    for (const z of crosses) {
      const cuts = holes.filter((h) => z + width / 2 > h.v[0] && z - width / 2 < h.v[1]).map((h) => h.u)
      for (const [from, to] of without(lo, hi, cuts)) members.push({ kind: 'transom', solid: frameBox(face.basis, [from, to], [-depth / 2, depth / 2], band(z)) })
    }
    // The panes: each bay between the members' faces, cut to the face's outline less its holes.
    const region = cutOutline('difference', [ringOf(face.outline)] as Polygon, face.holes.map((h) => [ringOf(h)] as Polygon)) ?? ([[ringOf(face.outline)]] as MultiPolygon)
    const across = [lo, ...mullions.map((m) => m.at), hi]
    const up = [vLow, ...crosses, vHigh]
    for (let i = 0; i + 1 < across.length; i++) {
      for (let j = 0; j + 1 < up.length; j++) {
        const [a0, a1] = [i === 0 ? across[i]! : across[i]! + width / 2, i + 2 === across.length ? across[i + 1]! : across[i + 1]! - width / 2]
        const [b0, b1] = [j === 0 ? up[j]! : up[j]! + width / 2, j + 2 === up.length ? up[j + 1]! : up[j + 1]! - width / 2]
        if (!(a1 - a0 > none) || !(b1 - b0 > none)) continue
        const cell: Polygon = [[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]]
        const cut = cutOutline('intersection', cell, [region])
        if (cut === null) continue
        for (const piece of piecesAsRings(cut)) {
          if (piece.outline.length < 3) continue
          panes.push({ thin: true, basis: face.basis, length: face.length, height: vHigh, outline: piece.outline, holes: piece.holes })
          const [w, h] = [Math.max(...piece.outline.map((p) => p.x)) - Math.min(...piece.outline.map((p) => p.x)), Math.max(...piece.outline.map((p) => p.y)) - Math.min(...piece.outline.map((p) => p.y))]
          const [x0, y0] = [Math.min(...piece.outline.map((p) => p.x)), Math.min(...piece.outline.map((p) => p.y))]
          const rectangle = piece.holes.length === 0 && piece.outline.length === 4 && piece.outline.every((p) => (Math.abs(p.x - x0) <= tolerance('noLength') || Math.abs(p.x - x0 - w) <= tolerance('noLength')) && (Math.abs(p.y - y0) <= tolerance('noLength') || Math.abs(p.y - y0 - h) <= tolerance('noLength')))
          if (rectangle) plain.push({ width: fine(w), height: fine(h), at: [fine(face.from + Math.min(...piece.outline.map((p) => p.x))), fine(Math.min(...piece.outline.map((p) => p.y)))] })
        }
      }
    }
  }
  if (panes.length === 0 && members.length === 0) return null

  const bays: GlassBay[] = []
  for (const bay of plain) {
    const same = bays.findIndex((b) => Math.abs(b.width - bay.width) <= tolerance('noLength') && Math.abs(b.height - bay.height) <= tolerance('noLength'))
    if (same < 0) bays.push({ width: bay.width, height: bay.height, count: 1, at: [bay.at] })
    else bays[same] = { ...bays[same]!, count: bays[same]!.count + 1, at: [...bays[same]!.at, bay.at] }
  }
  return {
    id: wall.id,
    thickness: Math.min(limit('glassThickness'), wall.thickness),
    panes,
    members,
    bays,
    recipe: {
      name: 'glass-wall',
      glass: { thin: true, panes: 1 },
      params: {
        length: total,
        height,
        mullionSpacing: spacing.mullion,
        transomSpacing: spacing.transom,
        mullionWidth: width,
        mullionDepth: depth,
        glassThickness: Math.min(limit('glassThickness'), wall.thickness)
      }
    }
  }
}

/**
 * The glass walls of a floor's scene, each drawn as what it is. `plan` is the plan the scene was
 * built from, and `walls` its walls, of which the glazed ones are drawn.
 */
export function sceneGlassWalls(plan: FloorPlan, walls: readonly SceneWall[]): SceneGlassWall[] {
  const out: SceneGlassWall[] = []
  for (const wall of walls) {
    if (wall.glazed !== true) continue
    try {
      const drawn = drawWall(plan, wall)
      if (drawn !== null) out.push(drawn)
    } catch {
      // A wall that cannot be drawn is left out.
    }
  }
  return out
}

/** The pane's outline and holes in the model, on the wall's middle line: the single sheet a picture is made of. */
export function paneSheet(pane: GlassPane): { readonly outline: readonly PartPoint[]; readonly holes: readonly (readonly PartPoint[])[] } {
  const { basis } = pane
  const place = (p: Vec2): PartPoint => ({
    x: basis.origin.x + basis.along.x * p.x + basis.up.x * p.y,
    y: basis.origin.y + basis.along.y * p.x + basis.up.y * p.y,
    z: basis.origin.z + basis.along.z * p.x + basis.up.z * p.y
  })
  return { outline: pane.outline.map(place), holes: pane.holes.map((h) => h.map(place)) }
}

/** A glass wall cut at `top`, a height above its storey's floor: each pane and member kept as far as it stands below it; null when none does. */
export function glassWallBelow(glass: SceneGlassWall, top: number): SceneGlassWall | null {
  const panes: GlassPane[] = []
  for (const pane of glass.panes) {
    const whole = [[ringOf(pane.outline), ...pane.holes.map(ringOf)]] as MultiPolygon
    const strip: Polygon = [[[-1e6, -1e6], [1e6, -1e6], [1e6, top], [-1e6, top]]]
    const cut = cutOutline('intersection', strip, whole)
    if (cut === null) continue
    for (const piece of piecesAsRings(cut)) if (piece.outline.length >= 3) panes.push({ ...pane, outline: piece.outline, holes: piece.holes })
  }
  const members = glass.members.flatMap((m): GlassMember[] => {
    const solid = solidBelow(m.solid, top)
    return solid === null ? [] : [{ kind: m.kind, solid }]
  })
  return panes.length === 0 && members.length === 0 ? null : { ...glass, panes, members, bays: [] }
}

