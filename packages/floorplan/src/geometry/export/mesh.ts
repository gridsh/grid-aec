/**
 * Triangle meshes for the 3D exporters.
 *
 * OBJ and glTF both write what Canvas3D draws, so the walls and floors are
 * built here once and each exporter only serialises them. Two writers over two
 * copies of this code could disagree about a hole, a winding or a name; over
 * one copy they cannot.
 *
 * Internal on purpose: `export/index.ts` re-exports the exporters and not this
 * module, so the public surface stays `toObj`, `toGlb` and the other formats.
 *
 * Points are in the model's own frame: metres, X and Y as on the plan, Z up
 * (C4). Faces wind counter-clockwise seen from outside the solid. An exporter
 * that changes frame has to change it as a rotation, never a mirror.
 */

import type { Vec2 } from '../vec2'
import type { SceneGround } from '../groundPlane'
import type { SiteBlock, SiteBlockKind } from '../siteScene'
import type { GuardMemberKind, SceneGuard } from '../guardScene'
import type { GlassMemberKind, SceneGlassWall } from '../glassScene'
import type { PartSolid } from '../facadeParts'
import type { Scene3D, SceneColumn, SceneVault, SceneFacadePart, SceneItem, SceneOpening, SceneRake, SceneShell, SceneSlab, SceneSolid, SceneStair, SceneStrip, SceneWall, ShellPart, Vec3, WallBasis, WallElevation, WallFaceU } from '../scene3d'
import type { OpeningPartKind } from '../openingParts'
import type { WalkablePatch } from '../walkable'
import type { SceneBay, SceneRamp } from '../parkingSolids'
import { alongFace, wallFaceUs } from '../scene3d'
import { triangulate } from '../triangulate'
import { planeAt } from '../roofs'
import { tolerance } from '../tolerances'
import { SQUARE_ENDS } from '../wall'
import { compareIds } from '../order'

export type Face = readonly [number, number, number]

/**
 * VEW-73: the materials the 3D files draw in, one per kind of part, in the order a file lists
 * them. Plain colours, not styling: they tell the kinds apart, and a person swaps a material once
 * in their program to change every part of its kind. Glass alone is seen through.
 */
export const MESH_MATERIALS = [
  { name: 'wall', colour: [0.86, 0.85, 0.82], opacity: 1 },
  { name: 'floor', colour: [0.72, 0.63, 0.5], opacity: 1 },
  { name: 'door', colour: [0.6, 0.45, 0.3], opacity: 1 },
  { name: 'frame', colour: [0.35, 0.35, 0.36], opacity: 1 },
  { name: 'glass', colour: [0.7, 0.82, 0.9], opacity: 0.35 },
  { name: 'slab', colour: [0.62, 0.62, 0.6], opacity: 1 },
  { name: 'roof', colour: [0.55, 0.3, 0.25], opacity: 1 },
  { name: 'stair', colour: [0.7, 0.7, 0.68], opacity: 1 },
  { name: 'column', colour: [0.75, 0.75, 0.73], opacity: 1 },
  { name: 'item', colour: [0.9, 0.9, 0.9], opacity: 1 },
  // VEW-101: a ramp between floors, and a parking bay's painted lines.
  { name: 'ramp', colour: [0.58, 0.58, 0.56], opacity: 1 },
  { name: 'bay', colour: [0.95, 0.95, 0.92], opacity: 1 },
  // CMD-55: a room's ceiling that names no finish.
  { name: 'ceiling', colour: [0.94, 0.93, 0.91], opacity: 1 },
  // CNT-60: a party wall, drawn as a cut; the site's ground, its fences, paths and paving, its
  // trees, its pools' water and the neighbours round it.
  { name: 'cut', colour: [0.25, 0.25, 0.27], opacity: 1 },
  { name: 'ground', colour: [0.6, 0.66, 0.5], opacity: 1 },
  { name: 'site', colour: [0.68, 0.66, 0.62], opacity: 1 },
  { name: 'planting', colour: [0.36, 0.5, 0.3], opacity: 1 },
  { name: 'water', colour: [0.3, 0.55, 0.75], opacity: 0.7 },
  { name: 'context', colour: [0.8, 0.8, 0.8], opacity: 1 },
  // MOD-2: each kind of site thing has a material of its own.
  { name: 'fence', colour: [0.54, 0.5, 0.44], opacity: 1 },
  { name: 'gate', colour: [0.44, 0.39, 0.34], opacity: 1 },
  { name: 'path', colour: [0.74, 0.71, 0.66], opacity: 1 },
  { name: 'paving', colour: [0.79, 0.76, 0.71], opacity: 1 },
  { name: 'courtyard', colour: [0.72, 0.68, 0.62], opacity: 1 },
  { name: 'grass', colour: [0.4, 0.62, 0.28], opacity: 1 },
  { name: 'hedge', colour: [0.2, 0.4, 0.18], opacity: 1 },
  { name: 'soil', colour: [0.3, 0.21, 0.14], opacity: 1 },
  { name: 'deck', colour: [0.62, 0.47, 0.32], opacity: 1 },
  { name: 'steps', colour: [0.7, 0.68, 0.64], opacity: 1 },
  { name: 'pergola', colour: [0.45, 0.33, 0.22], opacity: 1 },
  { name: 'road', colour: [0.28, 0.28, 0.3], opacity: 1 },
  { name: 'street', colour: [0.32, 0.32, 0.34], opacity: 1 },
  { name: 'lane', colour: [0.36, 0.36, 0.37], opacity: 1 },
  { name: 'marking', colour: [0.95, 0.95, 0.9], opacity: 1 },
  { name: 'parking', colour: [0.4, 0.4, 0.42], opacity: 1 },
  { name: 'bike-store', colour: [0.35, 0.4, 0.45], opacity: 1 },
  { name: 'retaining-wall', colour: [0.55, 0.52, 0.48], opacity: 1 },
  { name: 'kerb', colour: [0.72, 0.72, 0.7], opacity: 1 },
  { name: 'edging', colour: [0.5, 0.5, 0.48], opacity: 1 },
  { name: 'light', colour: [0.3, 0.3, 0.32], opacity: 1 },
  { name: 'lamp', colour: [0.98, 0.93, 0.7], opacity: 1 },
  { name: 'assembly-point', colour: [0.1, 0.55, 0.3], opacity: 1 },
  { name: 'pond', colour: [0.25, 0.5, 0.62], opacity: 0.7 },
  { name: 'trunk', colour: [0.42, 0.33, 0.25], opacity: 1 },
  // MOD-3: the posts, rails, uprights and shoes of a guard.
  { name: 'railing', colour: [0.3, 0.31, 0.33], opacity: 1 },
  // MOD-5: the units of a kitchen run and its worktop, and the joists and posts of a deck.
  { name: 'joinery', colour: [0.82, 0.78, 0.7], opacity: 1 },
  { name: 'worktop', colour: [0.45, 0.46, 0.48], opacity: 1 },
  { name: 'timber', colour: [0.5, 0.38, 0.26], opacity: 1 }
] as const satisfies readonly { readonly name: string; readonly colour: readonly [number, number, number]; readonly opacity: number }[]

export type MeshMaterial = (typeof MESH_MATERIALS)[number]['name']

/** The material for a part named by its prefix (`wall`, `leaf`, `parapet` ...): a parapet is wall, a door's leaf `door`. */
export function materialOf(prefix: string): MeshMaterial {
  if (prefix === 'parapet') return 'wall'
  if (prefix === 'leaf') return 'door'
  return MESH_MATERIALS.find((material) => material.name === prefix)?.name ?? 'wall'
}

const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z
const scale3 = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k })
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(a.x, a.y, a.z)
  return length > 0 ? scale3(a, 1 / length) : a
}

/** A texture coordinate in metres: u along the face, v up it. */
export type UV = readonly [number, number]

export interface Mesh {
  readonly points: readonly Vec3[]
  readonly faces: readonly Face[]
  /**
   * for each face, the texture coordinates of its three corners, in metres, each face on its
   * own axes: u along a wall from its start, v up from the floor it stands on; on a roof, u along the
   * eaves and v up the slope; on a floor, u along the room's longest side. Left out, a writer
   * projects the face along the world's axes (`boxUv`).
   */
  readonly uvs?: readonly (readonly [UV, UV, UV])[]
  /**
   * MOD-5: for each face, the material it is drawn in when that is not its part's: a name as the
   * file writes it, or null for the part's own. Left out, every face takes the part's.
   */
  readonly faceMaterials?: readonly (string | null)[]
}

/**
 * MOD-5: what a wall's faces are drawn in, from its build-up and its rooms (`wallBuild`): the
 * material of each face, which face is the outside and how thick its cladding is (a reveal is
 * split there), and the board a window's sill is covered with. A face left null keeps the wall's own.
 */
export interface WallFaceNames {
  readonly left: string | null
  readonly right: string | null
  readonly outer: 'left' | 'right' | null
  readonly cladding: number
  readonly board: string | null
  /** The heights of the sills of the windows in the wall: only a hole whose foot is that high gets the board. Absent: any hole's. */
  readonly sills?: readonly number[]
}

/**
 * Ids come from the plan file, which the assistant writes, and a name that
 * carries a newline would end the `o` statement and start a forged one.
 */
export function sanitize(id: string): string {
  const clean = id.replace(/[^A-Za-z0-9_.-]/g, '_')
  return clean.length > 0 ? clean : '_'
}

/**
 * A name allocator for one file: `prefix_id`, with a numeric suffix when the
 * sanitised name was already taken.
 */
export function makeNamer(): (prefix: string, id: string) => string {
  const taken = new Set<string>()
  return (prefix, id) => {
    const base = `${prefix}_${sanitize(id)}`
    let name = base
    for (let k = 2; taken.has(name); k++) name = `${base}_${k}`
    taken.add(name)
    return name
  }
}

/**
 * One wall as a closed solid: the elevation on both faces, and a band of
 * quads round every boundary edge — the ends, the top, and the jambs, sills
 * and lintels of every opening.
 *
 * The sides come from the triangulation's own rings, not from the outline and
 * holes that went in. Those differ exactly where it matters: a door's bottom
 * edge is also the wall's bottom edge, so it is no boundary, and a wall under
 * an open door must not get a face.
 */
/**
 * Whether every point can be written as a number: finite, and within what a 32-bit float (the
 * GLB's) holds. Validation refuses sizes that large before they get here; this is the last
 * guard, so that no export ever writes "Infinity" or a bound that is not a number.
 */
function storable(mesh: Mesh): Mesh | null {
  const fits = (v: number): boolean => Number.isFinite(Math.fround(v))
  return mesh.points.every((p) => fits(p.x) && fits(p.y) && fits(p.z)) ? mesh : null
}

export function wallMesh(wall: SceneWall, names?: WallFaceNames): Mesh | null {
  // each face's texture runs along it; a reveal carries on from the outside face, else from the right one.
  const faces = wallFaceUs(wall)
  const carry = wall.setOut?.outer ?? 'right'
  // CNT-18: a curved wall is its straight pieces, one mesh of them.
  if (wall.pieces !== undefined) return joined(wall.pieces.map((piece, k) => elevationMesh(piece.elevation, piece.basis, faces[k]!, carry, names)))
  return elevationMesh(wall.elevation, wall.basis, faces[0]!, carry, names)
}

/** strips as one mesh: each the outside face of a side, from its bottom to its top, its u the wall's. */
function stripsMesh(strips: readonly SceneStrip[]): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  const uvs: (readonly [UV, UV, UV])[] = []
  for (const strip of strips) {
    const base = points.length
    points.push(
      { x: strip.a.x, y: strip.a.y, z: strip.bottom[0] },
      { x: strip.b.x, y: strip.b.y, z: strip.bottom[1] },
      { x: strip.b.x, y: strip.b.y, z: strip.top[1] },
      { x: strip.a.x, y: strip.a.y, z: strip.top[0] }
    )
    // As the solids' own sides are wound: the outside is on the right of the edge.
    faces.push([base, base + 1, base + 2], [base, base + 2, base + 3])
    const [pb, qb, qt, pt]: UV[] = [[strip.u[0], strip.bottom[0]], [strip.u[1], strip.bottom[1]], [strip.u[1], strip.top[1]], [strip.u[0], strip.top[0]]]
    uvs.push([pb!, qb!, qt!], [pb!, qt!, pt!])
  }
  return faces.length === 0 ? null : storable({ points, faces, uvs })
}

/** Meshes one after the other as one: each face's points moved past the points before it. */
function joined(meshes: readonly (Mesh | null)[]): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  const uvs: (readonly [UV, UV, UV])[] = []
  const faceMaterials: (string | null)[] = []
  let textured = true
  let painted = false
  for (const mesh of meshes) {
    if (mesh === null) continue
    const base = points.length
    points.push(...mesh.points)
    for (const [a, b, c] of mesh.faces) faces.push([base + a, base + b, base + c])
    if (mesh.uvs === undefined) textured = false
    else uvs.push(...mesh.uvs)
    if (mesh.faceMaterials !== undefined) painted = true
    faceMaterials.push(...mesh.faces.map((_, k) => mesh.faceMaterials?.[k] ?? null))
  }
  const own = painted ? { faceMaterials } : {}
  return faces.length === 0 ? null : storable(textured ? { points, faces, uvs, ...own } : { points, faces, ...own })
}

function elevationMesh(elevation: WallElevation, basis: WallBasis, faceU: WallFaceU, carry: 'left' | 'right', names?: WallFaceNames): Mesh | null {
  const { vertices, triangles, rings } = triangulate(elevation.outline, elevation.holes)
  if (triangles.length === 0) return null

  const half = elevation.thickness / 2
  // `across` is the wall's right face (`−normal`): the front face is the right one. Each face's
  // ends go where the corners put them (SHT-2).
  const place = (p: Vec2, across: number): Vec3 => {
    const u = alongFace(elevation, p.x, across > 0 ? 'right' : 'left')
    return {
      x: basis.origin.x + basis.along.x * u + basis.up.x * p.y + basis.across.x * across,
      y: basis.origin.y + basis.along.y * u + basis.up.y * p.y + basis.across.y * across,
      z: basis.origin.z + basis.along.z * u + basis.up.z * p.y + basis.across.z * across
    }
  }

  // Vertex i is on the front face; vertex n + i is the same point on the back.
  const n = vertices.length
  const points = [...vertices.map((v) => place(v, half)), ...vertices.map((v) => place(v, -half))]

  // u along each face, v up from the floor. A face is seen from the side it faces.
  const along = (k: number, face: 'left' | 'right'): number => alongFace(elevation, vertices[k]!.x, face)
  const flat = (k: number, face: 'left' | 'right'): UV => [faceU[face].a + faceU[face].dir * along(k, face), vertices[k]!.y]
  // A reveal, a jamb, a sill, a lintel or an end carries the pattern on from the carrying face. The band is
  // a flat quad hung from the ring's edge p to q on that face (the region on the edge's left): laid flat
  // on its own axes, its corners keep their true distances, and the edge on the carrying face keeps the
  // face's coordinates, so the pattern runs on over the edge and away from the face.
  const otherFace = carry === 'right' ? 'left' : 'right'
  const at = (k: number, face: 'left' | 'right'): Vec3 => points[face === 'right' ? k : n + k]!
  const band = (k: number, face: 'left' | 'right', p: number, q: number): UV => {
    const [start, end, across] = [at(p, carry), at(q, carry), at(p, otherFace)]
    const e1 = unit(sub3(end, start))
    const lean = sub3(across, start)
    const e2 = unit(sub3(lean, scale3(e1, dot3(lean, e1))))
    const rel = sub3(at(k, face), start)
    const [slide, depth] = [dot3(rel, e1), dot3(rel, e2)]
    const [from, to] = [flat(p, carry), flat(q, carry)]
    const run = Math.hypot(to[0] - from[0], to[1] - from[1])
    if (!(run > 0)) return from
    // The carrying edge's direction in the texture, and away from the face's region, turned as u runs.
    const t: UV = [(to[0] - from[0]) / run, (to[1] - from[1]) / run]
    const w: UV = [faceU[carry].dir * t[1], -faceU[carry].dir * t[0]]
    return [from[0] + slide * t[0] + depth * w[0], from[1] + slide * t[1] + depth * w[1]]
  }

  const faces: Face[] = []
  const uvs: (readonly [UV, UV, UV])[] = []
  // MOD-5: the material of each face, when the wall's build-up gives them.
  const materials: (string | null)[] = []
  for (const [a, b, c] of triangles) {
    // `along × up = across`, so counter-clockwise on the elevation faces +across.
    faces.push([a, b, c])
    uvs.push([flat(a, 'right'), flat(b, 'right'), flat(c, 'right')])
    materials.push(names?.right ?? null)
    faces.push([n + a, n + c, n + b])
    uvs.push([flat(a, 'left'), flat(c, 'left'), flat(b, 'left')])
    materials.push(names?.left ?? null)
  }

  // The region is on the left of each ring edge, so its outside is on the right.
  const thickness = elevation.thickness
  const split = names !== undefined && names.outer !== null && names.cladding > 0 && names.cladding < thickness
  for (const ring of rings) {
    // A hole winds clockwise: its edges are the reveals of a window, its lowest level edge the sill.
    const hole =
      ring.reduce((sum, k, i) => {
        const [a, b] = [vertices[k]!, vertices[ring[(i + 1) % ring.length]!]!]
        return sum + (a.x * b.y - b.x * a.y)
      }, 0) < 0
    const low = Math.min(...ring.map((k) => vertices[k]!.y))
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      if (!hole || names === undefined) {
        faces.push([n + p, n + q, q])
        uvs.push([band(p, 'left', p, q), band(q, 'left', p, q), band(q, 'right', p, q)])
        faces.push([n + p, q, p])
        uvs.push([band(p, 'left', p, q), band(q, 'right', p, q), band(p, 'right', p, q)])
        materials.push(null, null)
        continue
      }
      // The board goes over a window's sill: the hole's lowest level edge, when the names say a window's sill is that high.
      const level = Math.abs(vertices[p]!.y - low) < tolerance('noLength') && Math.abs(vertices[q]!.y - low) < tolerance('noLength')
      const sill = level && (names.sills === undefined || names.sills.some((h) => Math.abs(h - low) < tolerance('noLength')))
      const [outerSide, innerSide] = names.outer === 'left' ? (['left', 'right'] as const) : (['right', 'left'] as const)
      const outerMaterial = names.outer === null ? null : names[outerSide]
      const innerMaterial = sill && names.board !== null ? names.board : names.outer === null ? null : names[innerSide]
      const [lp, lq, rq, rp] = [band(p, 'left', p, q), band(q, 'left', p, q), band(q, 'right', p, q), band(p, 'right', p, q)]
      if (!split) {
        faces.push([n + p, n + q, q])
        uvs.push([lp, lq, rq])
        faces.push([n + p, q, p])
        uvs.push([lp, rq, rp])
        const whole = sill && names.board !== null ? names.board : outerMaterial
        materials.push(whole, whole)
        continue
      }
      // Split at the cladding's depth from the outside face: the cladding's own reveal, and the wall's behind it.
      const share = names.cladding / thickness
      const from = (k: number): [Vec3, Vec3] => (names.outer === 'left' ? [points[n + k]!, points[k]!] : [points[k]!, points[n + k]!])
      const between = (k: number): Vec3 => {
        const [o, inner] = from(k)
        return { x: o.x + (inner.x - o.x) * share, y: o.y + (inner.y - o.y) * share, z: o.z + (inner.z - o.z) * share }
      }
      const mp = points.length
      points.push(between(p), between(q))
      const mq = mp + 1
      // The texture across the split lies between the two faces' coordinates.
      const rise = names.outer === 'left' ? share : 1 - share
      const mix = (a: UV, b: UV): UV => [a[0] + (b[0] - a[0]) * rise, a[1] + (b[1] - a[1]) * rise]
      const [up, uq] = [mix(lp, rp), mix(lq, rq)]
      // The left part, then the right one: each two triangles as the whole band's were wound.
      faces.push([n + p, n + q, mq], [n + p, mq, mp], [mp, mq, q], [mp, q, p])
      uvs.push([lp, lq, uq], [lp, uq, up], [up, uq, rq], [up, rq, rp])
      const [leftMaterial, rightMaterial] = names.outer === 'left' ? [outerMaterial, innerMaterial] : [innerMaterial, outerMaterial]
      materials.push(leftMaterial, leftMaterial, rightMaterial, rightMaterial)
    }
  }

  return storable({ points, faces, uvs, ...(names === undefined ? {} : { faceMaterials: materials }) })
}

/**
 * A room's floor: a flat surface at its height, facing up, open over its holes (ARE-6). That is
 * z = 0, or the room's `offset` when it is set off its storey (LVL-7), raised by `floorLift`
 * (VEW-73) off the slab. Then, for a room set off its storey, a band of quads runs
 * round its edge, and round each hole's, down (or up) to the storey's floor, so a stage is a
 * platform with sides and a sunken room has a sill round it, facing into the room. LVL-27: when
 * the floor is laid in `pieces` (open over a stair, a lift shaft or a void), each piece is laid so,
 * and a void, with none, has no floor.
 */
/**
 * ARE-117: a storey's walkable floor as one surface facing up, each patch at its level above the
 * storey's floor and `walkableLift` over the room floor under it, so the two never share a plane.
 * Null when nothing of it can be drawn.
 */
export function walkableMesh(patches: readonly WalkablePatch[]): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  const lift = tolerance('walkableLift')
  const ring = (pairs: readonly (readonly [number, number])[]): Vec2[] => {
    const last = pairs.length - 1
    const open = last > 0 && pairs[0]![0] === pairs[last]![0] && pairs[0]![1] === pairs[last]![1] ? pairs.slice(0, last) : pairs
    return open.map(([x, y]) => ({ x, y }))
  }
  for (const patch of patches) {
    for (const polygon of patch.pieces) {
      const { vertices, triangles } = triangulate(ring(polygon[0]!), polygon.slice(1).map(ring))
      if (triangles.length === 0) continue
      const first = points.length
      points.push(...vertices.map((v) => ({ x: v.x, y: v.y, z: patch.level + lift })))
      faces.push(...triangles.map(([a, b, c]): Face => [a + first, b + first, c + first]))
    }
  }
  if (faces.length === 0) return null
  return storable({ points, faces })
}

export function floorMesh(floor: SceneSlab, part: 'both' | 'top' | 'sides' = 'both'): Mesh | null {
  const pieces = floor.pieces ?? [{ outline: floor.polygon, holes: floor.holes }]
  // VEW-73: lifted off the slab under it, so the two never share a plane and flicker.
  const top = (floor.offset ?? 0) + tolerance('floorLift')
  const points: Vec3[] = []
  const faces: Face[] = []
  const uvs: (readonly [UV, UV, UV])[] = []
  // u along the room's longest side, from its set-out corner, the same on every piece.
  const onFloor = floorFrame(floor.polygon)
  for (const piece of pieces) {
    const { vertices, triangles } = triangulate(piece.outline, piece.holes)
    if (triangles.length === 0) continue
    // VEW-125: the top alone is the floor and the band round it the risers, in an OBJ by class.
    if (part !== 'sides') {
      const first = points.length
      points.push(...vertices.map((v) => ({ x: v.x, y: v.y, z: top })))
      faces.push(...triangles.map(([a, b, c]): Face => [a + first, b + first, c + first]))
      uvs.push(...triangles.map(([a, b, c]): readonly [UV, UV, UV] => [onFloor(vertices[a]!), onFloor(vertices[b]!), onFloor(vertices[c]!)]))
    }
    if (part !== 'top' && floor.offset !== undefined && floor.offset !== 0) {
      // The polygon winds counter-clockwise and each hole clockwise, so outside the floor lies to
      // the right of every edge. With the top above the base these faces point out of the platform,
      // with it below into the room.
      for (const ring of [piece.outline, ...piece.holes]) {
        const n = ring.length
        const base = points.length
        for (const p of ring) points.push({ x: p.x, y: p.y, z: 0 }, { x: p.x, y: p.y, z: top })
        const along = runAlong(ring)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          const [p0, p1, q0, q1] = [base + 2 * i, base + 2 * i + 1, base + 2 * j, base + 2 * j + 1]
          faces.push([p0, q0, q1], [p0, q1, p1])
          const [pu, qu] = [along[i]!, along[i + 1]!]
          uvs.push([[pu, 0], [qu, 0], [qu, top]], [[pu, 0], [qu, top], [pu, top]])
        }
      }
    }
  }
  if (faces.length === 0) return null
  return storable({ points, faces, uvs })
}

/**
 * a point on the grid of `samePoint`. A room's corners are worked out from its walls, and the order
 * its walls are listed in can leave their last digits a hair apart: on the grid they are one point,
 * so the floor's texture coordinates are the same whatever the order (a coordinate a hair off zero
 * would otherwise be stored in the file as a number of its own).
 */
function onPointGrid(p: Vec2): Vec2 {
  const steps = Math.round(1 / tolerance('samePoint'))
  return { x: Math.round(p.x * steps) / steps, y: Math.round(p.y * steps) / steps }
}

/**
 * a floor's texture coordinates: u along the room's longest side, v across it, counted
 * from the room's corner there, so a board runs along the room and a tile starts square to it.
 */
export function floorFrame(outline: readonly Vec2[]): (p: Vec2) => UV {
  const ring = outline.map(onPointGrid)
  let along: Vec2 = { x: 1, y: 0 }
  let longest = 0
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    const length = Math.hypot(q.x - p.x, q.y - p.y)
    if (length > longest) {
      longest = length
      along = { x: (q.x - p.x) / length, y: (q.y - p.y) / length }
    }
  }
  // Boards run the same way whichever way the room's outline is wound: to the right, or up when vertical.
  if (along.x < -tolerance('noLength') || (Math.abs(along.x) <= tolerance('noLength') && along.y < 0)) along = { x: -along.x, y: -along.y }
  return frameOn(ring, along, 1)
}

/**
 * Coordinates from the corner of `outline` lowest on both axes of `along` and its left: u on `along`, v across, v stretched by `scale`.
 * The corners and the points are taken on the grid of `samePoint` (`onPointGrid`).
 */
function frameOn(outline: readonly Vec2[], along: Vec2, scale: number): (p: Vec2) => UV {
  const ring = outline.map(onPointGrid)
  const across = { x: -along.y, y: along.x }
  const lowU = ring.length === 0 ? 0 : Math.min(...ring.map((p) => p.x * along.x + p.y * along.y))
  const lowV = ring.length === 0 ? 0 : Math.min(...ring.map((p) => p.x * across.x + p.y * across.y))
  return (point) => {
    const p = onPointGrid(point)
    return [p.x * along.x + p.y * along.y - lowU, (p.x * across.x + p.y * across.y - lowV) * scale]
  }
}

/** Distance along a ring from its first point to each point, and once round to the first again. */
function runAlong(ring: readonly Vec2[]): number[] {
  const out = [0]
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    out.push(out[i]! + Math.hypot(q.x - p.x, q.y - p.y))
  }
  return out
}

/**
 * A stair (LVL-3) as one mesh: every tread and landing a closed block, its top facing up, its
 * bottom down, and a band of faces round its sides. Blocks that touch keep their own faces, so
 * the mesh is a set of solids, not one skin.
 */
export function stairMesh(stair: SceneStair): Mesh | null {
  return blocksMesh(stair.blocks)
}

/** LVL-43: a raked room's rows as one mesh, each row's piece a closed block, as a stair's treads are. */
export function rakeMesh(rake: SceneRake): Mesh | null {
  return blocksMesh(rake.blocks)
}

/** CNT-16: a column as one closed solid, its footprint from its foot to its top. */
export function columnMesh(column: SceneColumn): Mesh | null {
  return blocksMesh([column])
}

/** CNT-42: a fixture or a piece of furniture as one mesh, each block its kind gives a closed solid. */
export function itemMesh(item: SceneItem): Mesh | null {
  // CNT-69: a hollow's water is a mesh of its own (`itemWaterMesh`), in the water's material.
  return blocksMesh(item.blocks.some((b) => b.water === true) ? item.blocks.filter((b) => b.water !== true) : item.blocks)
}

/** CNT-69: the water in a pool, a tank or a pit set into the floor, or null for an item with none. */
export function itemWaterMesh(item: SceneItem): Mesh | null {
  const water = item.blocks.filter((b) => b.water === true)
  return water.length === 0 ? null : blocksMesh(water)
}

/** VEW-101: a ramp's sloping slab, each stretch and turn a closed solid lying on its plane. */
export function rampMesh(ramp: SceneRamp): Mesh | null {
  return shellMesh([ramp.solid])
}

/** VEW-101: a parking bay's painted lines, a thin ring on the floor. */
export function bayMesh(bay: SceneBay): Mesh | null {
  return shellMesh([bay.solid])
}

/**
 * CNT-60: the material a block of the site is drawn in, by its kind. MOD-2: each kind has its own.
 */
const SITE_MATERIALS: Readonly<Record<SiteBlockKind, MeshMaterial>> = {
  neighbour: 'context',
  fence: 'fence',
  gate: 'gate',
  path: 'path',
  paving: 'paving',
  water: 'water',
  pond: 'pond',
  trunk: 'trunk',
  crown: 'planting',
  hedge: 'hedge',
  lawn: 'grass',
  planting: 'soil',
  courtyard: 'courtyard',
  deck: 'deck',
  steps: 'steps',
  pergola: 'pergola',
  road: 'road',
  street: 'street',
  lane: 'lane',
  marking: 'marking',
  parking: 'parking',
  bay: 'bay',
  'bike-store': 'bike-store',
  'retaining-wall': 'retaining-wall',
  kerb: 'kerb',
  edging: 'edging',
  light: 'light',
  lamp: 'lamp',
  'assembly-point': 'assembly-point'
}

export function siteMaterial(kind: SiteBlockKind): MeshMaterial {
  return SITE_MATERIALS[kind]
}

/** CNT-60: blocks of the site as one mesh of closed solids, in the floors' own datum. */
export function siteMesh(blocks: readonly SiteBlock[]): Mesh | null {
  return blocksMesh(blocks)
}

/**
 * CNT-60: the ground as a surface facing up, at its level, lifted on a slope to the ground at each
 * point (`SceneGround.tilt`), open over its holes. LVL-30: each of `facets` by its own tilt, when
 * the ground has them. Null when it has no piece.
 */
export function groundMesh(ground: Pick<SceneGround, 'level' | 'tilt' | 'pieces' | 'facets'>): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  const ring = (r: readonly (readonly [number, number])[]): Vec2[] => {
    const open = r.length > 1 && r[0]![0] === r.at(-1)![0] && r[0]![1] === r.at(-1)![1] ? r.slice(0, -1) : r
    return open.map(([x, y]) => ({ x, y }))
  }
  // LVL-30: through spot levels, breaklines or pads, each planar piece lifted by its own tilt.
  const sheets = ground.facets ?? [{ pieces: ground.pieces, tilt: ground.tilt }]
  for (const sheet of sheets) {
    const tilt = sheet.tilt
    const z = (p: Vec2): number => ground.level + (tilt === undefined ? 0 : tilt.at + tilt.x * p.x + tilt.y * p.y)
    for (const [outer, ...holes] of sheet.pieces) {
      if (outer === undefined) continue
      const { vertices, triangles } = triangulate(ring(outer), holes.map(ring))
      const base = points.length
      for (const v of vertices) points.push({ x: v.x, y: v.y, z: z(v) })
      for (const [a, b, c] of triangles) faces.push([base + a, base + b, base + c])
    }
  }
  return faces.length === 0 ? null : storable({ points, faces })
}

/**
 * Upright blocks, each its outline (counter-clockwise) solid from its bottom to its top, as one mesh of closed
 * solids. MOD-2: a block open where it has holes (VEW-93's paving round a pool) is open there, with a wall round each.
 */
function blocksMesh(blocks: readonly { readonly outline: readonly Vec2[]; readonly bottom: number; readonly top: number; readonly holes?: readonly (readonly Vec2[])[] }[]): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  for (const block of blocks) {
    const holes = block.holes ?? []
    const { vertices, triangles } = triangulate(block.outline, holes)
    if (triangles.length === 0) continue
    const top = points.length
    for (const v of vertices) points.push({ x: v.x, y: v.y, z: block.top })
    const bottom = points.length
    for (const v of vertices) points.push({ x: v.x, y: v.y, z: block.bottom })
    for (const [a, b, c] of triangles) faces.push([top + a, top + b, top + c], [bottom + a, bottom + c, bottom + b])
    // The outline winds counter-clockwise and a hole clockwise, so the outside of the solid lies to the right of each edge of both.
    for (const ring of [block.outline, ...holes]) {
      const n = ring.length
      const side = points.length
      for (const p of ring) points.push({ x: p.x, y: p.y, z: block.bottom }, { x: p.x, y: p.y, z: block.top })
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const [p0, p1, q0, q1] = [side + 2 * i, side + 2 * i + 1, side + 2 * j, side + 2 * j + 1]
        faces.push([p0, q0, q1], [p0, q1, p1])
      }
    }
  }
  return faces.length === 0 ? null : storable({ points, faces })
}

/**
 * CNT-14: the boxes of one part of a door or window (its frame, its leaves or its glass) as one
 * mesh, each a closed block like a stair's tread. Null when it has none of that part.
 */
export function openingPartMesh(opening: SceneOpening, part: OpeningPartKind): Mesh | null {
  return blocksMesh(opening.parts.filter((p) => p.part === part && p.top > p.bottom))
}

/**
 * MOD-5: the same as `openingPartMesh` for what is drawn in 3D: a window that follows the roof is
 * drawn from its exact glazing (`SceneOpening.shaped`) in place of the strips the drawings read.
 */
export function drawnOpeningPartMesh(opening: SceneOpening, part: OpeningPartKind): Mesh | null {
  if (opening.shaped === undefined) return openingPartMesh(opening, part)
  return solidsMesh(opening.shaped.filter((s) => s.part === part).map((s) => s.solid))
}

/** The parts of a door or window, in the order the exports write them. */
export const OPENING_PART_KINDS: readonly OpeningPartKind[] = ['frame', 'leaf', 'glass']

/**
 * Flat solids of the shell (LVL-4: a slab, a roof, a parapet) as one mesh: every piece a closed
 * prism from its bottom to its top, open through its holes, its top facing up, its bottom down, and
 * a band of faces round every ring of its edge, out of the solid. A piece of a sloped roof (LVL-6)
 * is the same prism with every point raised by its plane's height there, so it lies on the slope.
 */
export function shellMesh(solids: readonly SceneSolid[], strips: readonly SceneStrip[] = []): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  const uvs: (readonly [UV, UV, UV])[] = []
  for (const [index, solid] of solids.entries()) {
    if (!(solid.top > solid.bottom)) continue
    // the stretches of this solid's sides that lie on an outside wall are the wall's (`stripMeshes`).
    const cuts = strips.filter((strip) => strip.solid === index)
    for (const piece of solid.pieces) {
      const { vertices, triangles, rings } = triangulate(piece.outline, piece.holes)
      if (triangles.length === 0) continue
      const lift = (v: Vec2): number => (piece.rise === undefined ? 0 : planeAt(piece.rise, v))
      // a level piece's u runs along its longest side; a sloped one's along its eaves, v up the slope.
      const frame = shellFrame(piece)
      const top = points.length
      for (const v of vertices) points.push({ x: v.x, y: v.y, z: solid.top + lift(v) })
      const bottom = points.length
      for (const v of vertices) points.push({ x: v.x, y: v.y, z: solid.bottom + lift(v) })
      for (const [a, b, c] of triangles) {
        faces.push([top + a, top + b, top + c], [bottom + a, bottom + c, bottom + b])
        const [ua, ub, uc] = [frame(vertices[a]!), frame(vertices[b]!), frame(vertices[c]!)]
        uvs.push([ua, ub, uc], [mirrored(ua), mirrored(uc), mirrored(ub)])
      }
      // Outer rings wind counter-clockwise and holes clockwise: the solid lies on the left of every
      // edge, so its outside is on the right.
      for (const ring of rings) {
        const along = runAlong(ring.map((k) => vertices[k]!))
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i]!
          const q = ring[(i + 1) % ring.length]!
          const [from, to] = [vertices[p]!, vertices[q]!]
          const length = Math.hypot(to.x - from.x, to.y - from.y)
          const open = uncovered(from, to, cuts)
          const whole = open.length === 1 && open[0]![0] <= 0 && open[0]![1] >= length
          if (whole) {
            faces.push([bottom + p, bottom + q, top + q], [bottom + p, top + q, top + p])
            const [pu, qu] = [along[i]!, along[i + 1]!]
            const [pb, qb, pt, qt]: UV[] = [[pu, solid.bottom + lift(from)], [qu, solid.bottom + lift(to)], [pu, solid.top + lift(from)], [qu, solid.top + lift(to)]]
            uvs.push([pb!, qb!, qt!], [pb!, qt!, pt!])
            continue
          }
          for (const [t0, t1] of open) {
            const at = (t: number): Vec2 => ({ x: from.x + ((to.x - from.x) * t) / length, y: from.y + ((to.y - from.y) * t) / length })
            const [a, b] = [at(t0), at(t1)]
            const base = points.length
            points.push({ x: a.x, y: a.y, z: solid.bottom + lift(a) }, { x: b.x, y: b.y, z: solid.bottom + lift(b) }, { x: b.x, y: b.y, z: solid.top + lift(b) }, { x: a.x, y: a.y, z: solid.top + lift(a) })
            faces.push([base, base + 1, base + 2], [base, base + 2, base + 3])
            const [pu, qu] = [along[i]! + t0, along[i]! + t1]
            uvs.push([[pu, points[base]!.z], [qu, points[base + 1]!.z], [qu, points[base + 2]!.z]], [[pu, points[base]!.z], [qu, points[base + 2]!.z], [pu, points[base + 3]!.z]])
          }
        }
      }
    }
  }
  return faces.length === 0 ? null : storable({ points, faces, uvs })
}

/** A texture coordinate seen from the other side of its face. */
const mirrored = ([u, v]: UV): UV => [0 - u, v]

/** the texture coordinates of a point on a piece of a shell solid's top, seen from above. */
function shellFrame(piece: SceneSolid['pieces'][number]): (p: Vec2) => UV {
  const plane = piece.rise
  const grade = plane === undefined ? 0 : Math.hypot(plane.gx, plane.gy)
  if (plane === undefined || !(grade > 0)) return floorFrame(piece.outline)
  // Up the slope is the way the roof rises; u runs along the eaves, to the right looking up it.
  const uphill = { x: plane.gx / grade, y: plane.gy / grade }
  return frameOn(piece.outline, { x: uphill.y, y: -uphill.x }, Math.hypot(1, grade))
}

/**
 * The parts of the edge `from` to `to`, as distances along it, that no strip covers: a strip covers
 * the stretch of the edge it lies on, running the same way.
 */
function uncovered(from: Vec2, to: Vec2, strips: readonly SceneStrip[]): [number, number][] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (strips.length === 0) return [[0, length]]
  const grid = tolerance('shellGrid')
  const d = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
  const covered: [number, number][] = []
  for (const strip of strips) {
    const along = (v: Vec2): number => (v.x - from.x) * d.x + (v.y - from.y) * d.y
    const off = (v: Vec2): number => Math.abs((v.x - from.x) * d.y - (v.y - from.y) * d.x)
    const [ta, tb] = [along(strip.a), along(strip.b)]
    if (off(strip.a) > tolerance('stripMatch') || off(strip.b) > tolerance('stripMatch') || tb < ta) continue
    const [lo, hi] = [Math.max(0, ta), Math.min(length, tb)]
    if (hi - lo > grid) covered.push([lo, hi])
  }
  covered.sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  let cursor = 0
  for (const [lo, hi] of covered) {
    if (lo - cursor > grid) out.push([cursor, lo])
    cursor = Math.max(cursor, hi)
  }
  if (length - cursor > grid) out.push([cursor, length])
  return out
}

/** a part of a floor's shell: its solids' mesh, less the stretches of their sides that are strips. */
export function shellPartMesh(shell: SceneShell, part: ShellPart): Mesh | null {
  const solids = part === 'slab' ? shell.slab : part === 'roof' ? (shell.roof === null ? [] : [shell.roof]) : shell.parapet === null ? [] : [shell.parapet]
  return shellMesh(solids, (shell.strips ?? []).filter((strip) => strip.part === part))
}

/**
 * A vault as a mesh. A barrel vault carries its own texture coordinates: u along its length, v along
 * the arc of its cross-section, both in metres, so boards run the length of the vault and bend with
 * it. A dome and a tower keep the box-projected coordinates (the file's writer gives them).
 */
export function vaultMesh(vault: SceneVault): Mesh {
  const { points, faces } = vault.mesh
  const plain: Mesh = { points: points.map((p) => ({ x: p.x, y: p.y, z: p.z })), faces: faces.map((f) => [f[0], f[1], f[2]] as Face) }
  if (vault.kind !== 'barrel' || points.length === 0) return plain
  // The length axis is the principal direction of the points on the plan.
  const n = points.length
  const mx = points.reduce((sum, p) => sum + p.x, 0) / n
  const my = points.reduce((sum, p) => sum + p.y, 0) / n
  let [sxx, sxy, syy] = [0, 0, 0]
  for (const p of points) {
    sxx += (p.x - mx) ** 2
    sxy += (p.x - mx) * (p.y - my)
    syy += (p.y - my) ** 2
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const axis = { x: Math.cos(angle), y: Math.sin(angle) }
  const along = (p: Vec3): number => (p.x - mx) * axis.x + (p.y - my) * axis.y
  const across = (p: Vec3): number => -(p.x - mx) * axis.y + (p.y - my) * axis.x
  // The cross-section is an arch: a circle through the springing and the crown. A point's place along the arc is
  // its angle about the circle's centre, times its own radius; each face is then laid flat in its own plane, so its
  // edges keep their length, and starts where the arc says its first corner is.
  const acrosses = plain.points.map(across)
  const [low, high] = [Math.min(...acrosses), Math.max(...acrosses)]
  const [floorZ, topZ] = [Math.min(...plain.points.map((p) => p.z)), Math.max(...plain.points.map((p) => p.z))]
  const radius = ((high - low) ** 2 / 4 + (topZ - floorZ) ** 2) / (2 * (topZ - floorZ) || 1)
  const centre = { across: (low + high) / 2, z: topZ - radius }
  const arcAt = (p: Vec3): number => {
    const [da, dz] = [across(p) - centre.across, p.z - centre.z]
    return Math.hypot(da, dz) * Math.atan2(da, dz)
  }
  const uvs: (readonly [UV, UV, UV])[] = faces.map(([i, j, l]) => {
    const [a, b, c] = [plain.points[i]!, plain.points[j]!, plain.points[l]!]
    const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)
    const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
    const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    const size = Math.hypot(nx, ny, nz) || 1
    const lengthwise = Math.abs((nx * axis.x + ny * axis.y) / size)
    const three = (at: (p: Vec3) => UV): readonly [UV, UV, UV] => [at(a), at(b), at(c)]
    // An end of the vault, facing along its length: laid as it stands, across and up.
    if (lengthwise > 0.99) return three((p) => [across(p), p.z])
    // A side that stands upright: along it and up.
    if (Math.abs(nz) / size < 0.01) return three((p) => [along(p), p.z])
    // A level ledge: along it and across.
    if (Math.abs(nz) / size > 0.999) return three((p) => [along(p), across(p)])
    // Up the face's own slope, across the vault: the direction in its plane that is not along the vault.
    const [ex, ey] = [axis.x, axis.y]
    const t = { x: ny * 0 - nz * ey, y: nz * ex - nx * 0, z: nx * ey - ny * ex }
    const tl = Math.hypot(t.x, t.y, t.z) || 1
    // Pointing the way `across` grows.
    const turned = (t.x * -axis.y + t.y * axis.x) < 0 ? -1 : 1
    const v0 = arcAt(a)
    return three((p) => [along(p), v0 + (turned * ((p.x - a.x) * t.x + (p.y - a.y) * t.y + (p.z - a.z) * t.z)) / tl])
  })
  return { ...plain, uvs }
}

/**
 * the strips of a floor's shell, one mesh for each wall they lie on, to be drawn in that wall's
 * material (the frame's, where the wall is glass: a spandrel). A strip is the outside of the slab's,
 * the roof's or the parapet's side, from its bottom to its top, with the wall's texture coordinates
 * running on into it.
 */
export function stripMeshes(shell: SceneShell): readonly { readonly wall: string; readonly glazed: boolean; readonly mesh: Mesh }[] {
  const byWall = new Map<string, SceneStrip[]>()
  for (const strip of shell.strips ?? []) byWall.set(strip.wall, [...(byWall.get(strip.wall) ?? []), strip])
  const out: { wall: string; glazed: boolean; mesh: Mesh }[] = []
  for (const [wall, list] of [...byWall].sort((a, b) => compareIds(a[0], b[0]))) {
    const mesh = stripsMesh(list)
    if (mesh !== null) out.push({ wall, glazed: list[0]!.glazed === true, mesh })
  }
  return out
}

/**
 * SHT-63: a part of the facade (a chimney, a dormer, a fascia, a louvre's blades ...) as one mesh:
 * each of its convex solids closed, every face fanned into triangles from its first corner, which
 * keeps its winding, counter-clockwise from outside.
 */
export function facadePartMesh(part: SceneFacadePart): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  for (const solid of part.solids) {
    for (const face of solid) {
      if (face.length < 3) continue
      const first = points.length
      for (const p of face) points.push({ x: p.x, y: p.y, z: p.z })
      for (let i = 1; i + 1 < face.length; i++) faces.push([first, first + i, first + i + 1])
    }
  }
  return faces.length === 0 ? null : storable({ points, faces })
}

/** Convex solids as one mesh: each face fanned into triangles, as the facade's parts are. */
export function solidsMesh(solids: readonly PartSolid[]): Mesh | null {
  const points: Vec3[] = []
  const faces: Face[] = []
  for (const solid of solids) {
    for (const face of solid) {
      if (face.length < 3) continue
      const first = points.length
      for (const p of face) points.push({ x: p.x, y: p.y, z: p.z })
      for (let i = 1; i + 1 < face.length; i++) faces.push([first, first + i, first + i + 1])
    }
  }
  return faces.length === 0 ? null : storable({ points, faces })
}

/** MOD-3: the material each part of a guard is drawn in: its posts, rails, uprights and shoe in `railing`, its glass in `glass`, a solid upstand as a wall. */
export const GUARD_MEMBER_MATERIAL: Readonly<Record<GuardMemberKind, MeshMaterial>> = {
  post: 'railing',
  rail: 'railing',
  upright: 'railing',
  shoe: 'railing',
  pane: 'glass',
  solid: 'wall'
}

/** MOD-3: a guard's parts in one material, as one mesh; null when it has none. */
export function guardMesh(guard: Pick<SceneGuard, 'members'>, material: MeshMaterial): Mesh | null {
  return solidsMesh(guard.members.filter((m) => GUARD_MEMBER_MATERIAL[m.kind] === material).map((m) => m.solid))
}

/** MOD-3: the materials a guard is drawn in, in the order its parts are written. */
export function guardMaterials(guard: Pick<SceneGuard, 'members'>): MeshMaterial[] {
  const used = new Set(guard.members.map((m) => GUARD_MEMBER_MATERIAL[m.kind]))
  return (['railing', 'wall', 'glass'] as const).filter((name) => used.has(name))
}

/** MOD-3: a glass wall's mullions or its transoms as one mesh; null when it has none. */
export function glassMembersMesh(glass: Pick<SceneGlassWall, 'members'>, kind: GlassMemberKind): Mesh | null {
  return solidsMesh(glass.members.filter((m) => m.kind === kind).map((m) => m.solid))
}

/**
 * MOD-3: a glass wall's panes as one mesh, each a closed pane: its glass's two faces, as thick as
 * `glass.thickness` and no more, centred on the wall's middle line, and a band of faces round its
 * edge and every hole in it.
 */
export function paneMesh(glass: Pick<SceneGlassWall, 'panes' | 'thickness' | 'id'>): Mesh | null {
  const faceU: WallFaceU = { right: { a: 0, dir: 1 }, left: { a: 0, dir: -1 } }
  return joined(
    glass.panes.map((pane) =>
      elevationMesh({ wallId: glass.id, outline: pane.outline, holes: pane.holes, thickness: glass.thickness, length: pane.length, height: pane.height, ends: SQUARE_ENDS }, pane.basis, faceU, 'right')
    )
  )
}

/** MOD-3: a guard's or a glass wall's part as the files write it: its name's prefix, its id, its mesh, its material and what it is. */
export interface DrawnPiece {
  readonly prefix: string
  readonly id: string
  readonly mesh: Mesh
  readonly material: string
  readonly kind: 'guard' | 'glass-wall'
  readonly part: string
}

/** The prefix a guard's parts in a material are named by. */
const GUARD_PREFIX: Readonly<Partial<Record<MeshMaterial, string>>> = { railing: 'guard', glass: 'guardglass', wall: 'guardsolid' }

/**
 * MOD-3: what a scene's guards and glass walls are drawn as, in the order the files write them:
 * each guard in a mesh for each material it has, each glass wall as its mullions, its transoms and
 * its panes, the panes, and a stated solid guard, in the material `wallMaterialOf` gives the wall (its type's). A wall the plan states as a railing is not among the scene's walls: its guard is here.
 */
export function drawnPieces(scene: Pick<Scene3D, 'guards' | 'glassWalls'>, wallMaterialOf: (wall: string) => string | undefined = () => undefined): DrawnPiece[] {
  const out: DrawnPiece[] = []
  for (const guard of scene.guards ?? []) {
    for (const material of guardMaterials(guard)) {
      const mesh = guardMesh(guard, material)
      // A stated solid railing is drawn in its wall's material, as the wall was; Grid's own guards in `wall`.
      const drawn = material === 'wall' && guard.stated ? wallMaterialOf(guard.id) ?? material : material
      if (mesh !== null) out.push({ prefix: GUARD_PREFIX[material] ?? 'guard', id: guard.id, mesh, material: drawn, kind: 'guard', part: guard.kind })
    }
  }
  for (const glass of scene.glassWalls ?? []) {
    for (const kind of ['mullion', 'transom'] as const) {
      const mesh = glassMembersMesh(glass, kind)
      if (mesh !== null) out.push({ prefix: kind, id: glass.id, mesh, material: 'frame', kind: 'glass-wall', part: kind })
    }
    const panes = paneMesh(glass)
    if (panes !== null) out.push({ prefix: 'pane', id: glass.id, mesh: panes, material: wallMaterialOf(glass.id) ?? 'glass', kind: 'glass-wall', part: 'pane' })
  }
  return out
}

/** SHT-63: the material a part of the facade is drawn in: a louvre's blades as a frame, a dormer as roof, any other part as wall. */
export function facadePartMaterial(kind: SceneFacadePart['kind']): MeshMaterial {
  if (kind === 'louvre') return 'frame'
  if (kind === 'dormer') return 'roof'
  return 'wall'
}
