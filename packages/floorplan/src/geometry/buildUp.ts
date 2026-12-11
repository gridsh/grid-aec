/**
 * MOD-5: what each face of the model is made of, from the build-ups the plan states.
 *
 * - A wall's outside face is its build-up's first layer (a wall's layers run from its outside face
 *   in); its inside face is the finish of the room it faces, else the last layer. Which face is
 *   which comes from the rooms on its sides (the wall's left and right, `planWallSides`) and the
 *   wall's exposure: a wall with no room on a side shows its outside there, and a wall standing
 *   apart from the building (a garden wall) has its outside on both.
 * - A roof's top is the first layer of its floor's roof build-up (a roof's layers run from the top
 *   down); a room's floor is the first layer of its floor's slab build-up, the covering, unless the
 *   room states a floor finish, which is then drawn.
 * - A window's reveal is split where the cladding ends: the outside layer's thickness from the
 *   outside face, the rest in the inside face's material; a board covers the window's sill on the
 *   inside.
 *
 * A material here is a name as the plan writes it: `{ from: 'layer', name }` is a layer's material
 * and `{ from: 'finish', name }` a room's finish. A file gives each its own material (`surfaceMaterials`,
 * the name `layer_<material>`, its colour read from the words like any finish). A wall that
 * names no build-up keeps its type's material, and a plan that states none changes nothing: no
 * entry here is made for it. Pure: a plan in, plain data out.
 */
import type { BuildUp, FloorPlan, Room } from '../types/floorplan'
import { finishTint } from './finishTint'
import { planWallSides, type WallSides } from './exposure'
import { indexPlan } from './plan'
import { isOutdoor } from './outdoor'
import { planInState } from './phases'
import { roofBuildUp, slabBuildUp, wallBuildUp } from './buildUps'
import type { PlanMaterial } from './export/surfaces'
import { MESH_MATERIALS, makeNamer, type MeshMaterial, type WallFaceNames } from './export/mesh'
import { tolerance } from './tolerances'

/** A material as the plan writes it: a build-up layer's, or a room's finish. */
export interface FaceSurface {
  readonly from: 'layer' | 'finish'
  readonly name: string
}

/** What a wall's two faces are made of. */
export interface WallBuild {
  readonly left: FaceSurface | null
  readonly right: FaceSurface | null
  /** The face that is the outside, or null when neither is (inside walls) or both are (a wall standing apart). */
  readonly outer: 'left' | 'right' | null
  /** The outside layer's thickness, in metres: where a reveal is split. */
  readonly cladding: number
  /** The height above the floor of each window's sill in the wall: the board covers those and no other hole's foot. */
  readonly sills: readonly number[]
}

/** One floor's faces: its walls, its roof's top and each room's floor. */
export interface StoreyBuilds {
  readonly walls: ReadonlyMap<string, WallBuild>
  /** The roof's top, or null when its floor states no roof build-up. */
  readonly roofTop: FaceSurface | null
  /** A room's floor where it has no floor finish of its own: the slab's covering. */
  readonly floors: ReadonlyMap<string, FaceSurface>
}

/** The layer a build-up lists first, as it is: what shows on its outside face, or on the top of a slab or a roof. */
function firstOf(layers: BuildUp['layers']): FaceSurface | null {
  const layer = layers[0]
  return layer === undefined ? null : { from: 'layer', name: layer.material }
}

function lastOf(layers: BuildUp['layers']): FaceSurface | null {
  const layer = layers[layers.length - 1]
  return layer === undefined ? null : { from: 'layer', name: layer.material }
}

/** The finish the first of these rooms states for its walls, or null. */
function wallFinish(rooms: readonly string[], byId: ReadonlyMap<string, Room>): FaceSurface | null {
  for (const id of rooms) {
    const finish = byId.get(id)?.finishes?.walls
    if (typeof finish === 'string') return { from: 'finish', name: finish }
  }
  return null
}

/** The rooms on one face of a wall, over all its stretches: indoor ones, since a porch, a terrace or a balcony is the outside. */
function roomsOn(sides: WallSides, face: 'left' | 'right', byId: ReadonlyMap<string, Room>): string[] {
  return [...new Set(sides.stretches.flatMap((s) => s[face]))].filter((id) => {
    const room = byId.get(id)
    return room === undefined || !isOutdoor(room)
  })
}

/**
 * What a wall's faces are made of, from its build-up and the rooms on its sides, or null for a wall
 * that names no build-up the plan holds (it keeps its type's material).
 */
export function wallBuild(sides: WallSides | null, buildUp: BuildUp | null, rooms: ReadonlyMap<string, Room>, sills: readonly number[] = []): WallBuild | null {
  if (buildUp === null || buildUp.layers.length === 0) return null
  const outside = firstOf(buildUp.layers)
  const inside = lastOf(buildUp.layers)
  const [left, right] = sides === null ? [[], []] : [roomsOn(sides, 'left', rooms), roomsOn(sides, 'right', rooms)]
  const faces = (roomsHere: readonly string[]): FaceSurface | null => wallFinish(roomsHere, rooms) ?? inside
  const apart = sides === null || sides.exposure === 'detached'
  const cladding = buildUp.layers[0]?.thickness ?? 0
  // A wall with rooms on neither side, or standing apart: its outside shows on both.
  if (apart || (left.length === 0 && right.length === 0)) return { left: outside, right: outside, outer: null, cladding, sills }
  // Rooms on both sides: an inside wall, both faces its inside.
  if (left.length > 0 && right.length > 0) return { left: faces(left), right: faces(right), outer: null, cladding, sills }
  return left.length > 0 ? { left: faces(left), right: outside, outer: 'right', cladding, sills } : { left: outside, right: faces(right), outer: 'left', cladding, sills }
}

/** Each wall of a floor, the roof's top and the rooms' floors, from the plan's build-ups; empty for a plan that states none. */
export function storeyBuilds(stated: FloorPlan, floor: string, wallIds: Iterable<string>): StoreyBuilds {
  const plan = planInState(stated, 'after')
  const walls = new Map<string, WallBuild>()
  if ((plan.buildUps?.length ?? 0) === 0) return { walls, roofTop: null, floors: new Map() }
  const index = indexPlan(plan)
  const sides = planWallSides(index)
  const rooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const drawn = new Set(wallIds)
  for (const wall of plan.walls) {
    if (!drawn.has(wall.id)) continue
    const sills = plan.openings.filter((o) => o.wall === wall.id && o.type === 'window').map((o) => o.sill)
    const build = wallBuild(sides.get(wall.id) ?? null, wallBuildUp(plan, wall), rooms, sills)
    if (build !== null) walls.set(wall.id, build)
  }
  const roof = roofBuildUp(plan, floor)
  const slab = slabBuildUp(plan, floor)
  const covering = slab === null ? null : firstOf(slab.layers)
  const floors = new Map<string, FaceSurface>()
  if (covering !== null) for (const room of plan.rooms) if (!isOutdoor(room) && typeof room.finishes?.floor !== 'string') floors.set(room.id, covering)
  return { walls, roofTop: roof === null ? null : firstOf(roof.layers), floors }
}

/** The name a plan's material takes in a file: `layer_<words>`, once for each. */
export function surfaceMaterials(plan: Pick<FloorPlan, 'buildUps'>): PlanMaterial[] {
  const nameOf = makeNamer()
  const seen = new Set<string>()
  const out: PlanMaterial[] = []
  const fallback = MESH_MATERIALS.find((m) => m.name === 'wall')!
  for (const buildUp of plan.buildUps ?? []) {
    for (const layer of buildUp.layers) {
      if (seen.has(layer.material)) continue
      seen.add(layer.material)
      const tint = finishTint(layer.material)
      const colour = tint === null ? fallback.colour : hexColour(tint)
      out.push({ name: nameOf('layer', layer.material), colour, opacity: 1, glass: false, source: { kind: 'finish', finish: layer.material } })
    }
  }
  return out
}

/** `#rrggbb` as three numbers from 0 to 1, to the thousandth. */
function hexColour(hex: string): readonly [number, number, number] {
  const channel = (k: number): number => Math.round((parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16) / 255) * 1000) / 1000
  return [channel(0), channel(1), channel(2)]
}

/** The material a surface is written in: a layer's from `surfaceMaterials`, a finish's from the plan's materials; null when the file holds none. */
export function surfaceName(surface: FaceSurface | null, layers: readonly PlanMaterial[], finishes: readonly PlanMaterial[]): string | null {
  if (surface === null) return null
  const list = surface.from === 'layer' ? layers : finishes
  return list.find((m) => m.source.kind === 'finish' && m.source.finish === surface.name)?.name ?? null
}

/** A wall's faces as the mesh is given them: each surface's material name, and the board a window's sill is covered with. */
export function wallFaceNames(build: WallBuild, name: (surface: FaceSurface | null) => string | null, board: MeshMaterial | null = 'joinery'): WallFaceNames {
  return { left: name(build.left), right: name(build.right), outer: build.outer, cladding: build.cladding, board, sills: build.sills }
}

/** The faces of a mesh that face up, in the material given: those whose normal rises more than it runs. */
export function topFaces<T extends { readonly points: readonly { x: number; y: number; z: number }[]; readonly faces: readonly (readonly [number, number, number])[] }>(mesh: T, material: string): T & { readonly faceMaterials: readonly (string | null)[] } {
  const room = tolerance('noArea')
  const faceMaterials = mesh.faces.map(([a, b, c]) => {
    const [p, q, r] = [mesh.points[a]!, mesh.points[b]!, mesh.points[c]!]
    const [ux, uy, uz, vx, vy, vz] = [q.x - p.x, q.y - p.y, q.z - p.z, r.x - p.x, r.y - p.y, r.z - p.z]
    const n = { x: uy * vz - uz * vy, y: uz * vx - ux * vz, z: ux * vy - uy * vx }
    const flat = Math.hypot(n.x, n.y)
    return n.z > room && n.z > flat ? material : null
  })
  return { ...mesh, faceMaterials }
}
