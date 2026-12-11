/**
 * VEW-110: the model the preview page draws itself, turned, zoomed, walked and cut away in the
 * page with no picture asked of the tool server. It is the building the OBJ and GLB write, from the
 * same meshes (`mesh.ts`), as plain numbers the page reads straight into WebGL: each part with the
 * plan id the 2D drawing writes as `data-id`, so a click on the model selects what a click on the
 * drawing does, its kind, its floor and its material.
 *
 * Points are whole millimetres in the model's frame (metres times 1000, X and Y as on the plan, Z
 * up, C4), every floor at its height as the 3D view and the camera record stack them
 * (`modelFloorLevels`), so a camera record looks at the model the page draws. Pure and total: a
 * part the scene could not build is not in it.
 */
import type { FloorPlan } from '../plan'
import { buildScene, type Scene3D } from '../scene3d'
import { fallbacksUsed, type SceneFitting } from '../fittings3d'
import { modelFloorLevels, shownFloors } from '../camera'
import { planFloors, planForFloor } from '../floors'
import { inIdOrder } from '../order'
import { withPatterns } from '../patterns'
import { siteScene } from '../siteScene'
import { sceneGround } from '../groundPlane'
import { MESH_MATERIALS, OPENING_PART_KINDS, drawnPieces, columnMesh, floorMesh, groundMesh, itemMesh, drawnOpeningPartMesh, shellMesh, siteMaterial, siteMesh, solidsMesh, stairMesh, wallMesh, type Mesh } from './mesh'
import { NO_SURFACES, openingPartMaterial, wallMaterial } from './surfaces'
import { wallMaterialOf } from './obj'

/** The model's points are whole millimetres. */
export const LIVE_MODEL_SCALE = 1000

export interface LivePart {
  /** The plan's id of the part (a wall's, a room's for its floor, a door's or window's for each of its parts, a stair's, a column's, an item's); a floor's id for its slab, roof and parapet; null for the site. */
  readonly id: string | null
  /** What it is: the mesh's word (`wall`, `floor`, `frame`, `leaf`, `glass`, `stair`, `column`, `item`, `slab`, `roof`, `parapet`, `guard`, `guardglass`, `guardsolid`, `mullion`, `transom`, `pane`, `deck`, `kitchen-run`, `rooflight`, `beam`, `ground` or a site thing's kind). */
  readonly kind: string
  /** The floor it stands on, or null for the site, which every cut shows. */
  readonly floor: string | null
  /** Its material, by its place in `LiveModel.materials`. */
  readonly material: number
  /** x, y, z of each point, in millimetres. */
  readonly points: readonly number[]
  /** Three points' places per triangle, wound counter-clockwise seen from outside. */
  readonly faces: readonly number[]
}

export interface LiveFloor {
  readonly id: string
  readonly name: string
  /** Metres: its floor level as the model stands it. */
  readonly elevation: number
  /** The floors a cut at this floor shows, lowest first (`shownFloors`). */
  readonly shows: readonly string[]
}

export interface LiveModel {
  readonly materials: readonly { readonly name: string; readonly colour: readonly [number, number, number]; readonly opacity: number }[]
  /** Lowest first, in the order the 3D view stacks them. */
  readonly floors: readonly LiveFloor[]
  readonly parts: readonly LivePart[]
  /** The model's extent in metres, every part's points within it; null when it has none. */
  readonly box: { readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] } | null
  /** MOD-5: the sizes Grid drew a part at because the plan states none; absent when there are none. */
  readonly fallbacks?: ReturnType<typeof fallbacksUsed>
}

const MATERIAL_INDEX = new Map<string, number>(MESH_MATERIALS.map((m, i) => [m.name, i]))
const materialIndex = (name: string): number => MATERIAL_INDEX.get(name) ?? 0

/** One floor's parts, raised by `lift` metres, appended to `out`. */
function floorParts(scene: Scene3D, floor: string, lift: number, out: LivePart[]): void {
  const add = (id: string | null, kind: string, mesh: Mesh | null, material: string): void => {
    if (mesh === null || mesh.faces.length === 0) return
    const points: number[] = []
    for (const p of mesh.points) points.push(Math.round(p.x * LIVE_MODEL_SCALE), Math.round(p.y * LIVE_MODEL_SCALE), Math.round((p.z + lift) * LIVE_MODEL_SCALE))
    out.push({ id, kind, floor, material: materialIndex(material), points, faces: mesh.faces.flat() })
  }
  for (const wall of scene.walls) if (wall.glazed !== true) add(wall.id, 'wall', wallMesh(wall), wallMaterial(wall, NO_SURFACES))
  for (const piece of drawnPieces(scene, wallMaterialOf(scene, NO_SURFACES))) add(piece.id, piece.prefix, piece.mesh, piece.material)
  for (const slab of scene.slabs) add(slab.roomId, 'floor', floorMesh(slab), 'floor')
  for (const stair of scene.stairs) add(stair.id, 'stair', stairMesh(stair), 'stair')
  for (const column of scene.columns ?? []) add(column.id, 'column', columnMesh(column), 'column')
  // MOD-5: a deck and a kitchen run are drawn as themselves, each material of theirs a part; the rooflights and beams too.
  for (const item of scene.items ?? []) if (item.detailed !== true) add(item.id, 'item', itemMesh(item), 'item')
  for (const fitting of scene.fittings ?? []) {
    for (const material of new Set(fitting.members.map((m) => m.material))) {
      add(fitting.source, fitting.part, solidsMesh(fitting.members.filter((m) => m.material === material).map((m) => m.solid)), material)
    }
  }
  for (const opening of scene.openings) {
    for (const kind of OPENING_PART_KINDS) add(opening.id, kind, drawnOpeningPartMesh(opening, kind), openingPartMaterial(opening, kind, NO_SURFACES))
  }
  const shell = scene.shell
  if (shell !== null) {
    add(floor, 'slab', shellMesh(shell.slab), 'slab')
    if (shell.roof) add(floor, 'roof', shellMesh([shell.roof]), 'roof')
    if (shell.parapet) add(floor, 'parapet', shellMesh([shell.parapet]), 'wall')
  }
}

/** The site's ground and blocks, which stand on no floor. */
function siteParts(plan: FloorPlan, out: LivePart[]): void {
  const add = (kind: string, mesh: Mesh | null, material: string): void => {
    if (mesh === null || mesh.faces.length === 0) return
    out.push({ id: null, kind, floor: null, material: materialIndex(material), points: mesh.points.flatMap((p) => [Math.round(p.x * LIVE_MODEL_SCALE), Math.round(p.y * LIVE_MODEL_SCALE), Math.round(p.z * LIVE_MODEL_SCALE)]), faces: mesh.faces.flat() })
  }
  if (plan.site?.boundary !== undefined) {
    const ground = sceneGround(plan, 0)
    if (ground !== null) add('ground', groundMesh(ground), 'ground')
  }
  const groups = new Map<string, ReturnType<typeof siteScene>['blocks'][number][]>()
  for (const block of siteScene(plan).blocks) {
    const key = `${block.kind}\u0000${block.id}`
    groups.set(key, [...(groups.get(key) ?? []), block])
  }
  for (const blocks of groups.values()) add(blocks[0]!.kind, siteMesh(blocks), siteMaterial(blocks[0]!.kind))
}

/** The box round every part's points, in metres. */
function boxOf(parts: readonly LivePart[]): LiveModel['box'] {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const part of parts) {
    for (let i = 0; i < part.points.length; i++) {
      const axis = i % 3
      const v = part.points[i]! / LIVE_MODEL_SCALE
      if (v < min[axis]!) min[axis] = v
      if (v > max[axis]!) max[axis] = v
    }
  }
  if (!Number.isFinite(min[0]!)) return null
  return { min: [min[0]!, min[1]!, min[2]!], max: [max[0]!, max[1]!, max[2]!] }
}

/** The plan as the preview page draws it in 3D: every floor at its height, then the site. */
export function liveModel(stated: FloorPlan): LiveModel {
  const plan = inIdOrder(withPatterns(stated))
  const levels = modelFloorLevels(plan)
  const floors = planFloors(plan)
  const lowestFirst = shownFloors(plan, null)
  const parts: LivePart[] = []
  const fittings: SceneFitting[] = []
  for (const id of lowestFirst) {
    const scene = buildScene(planForFloor(plan, id), { porch: true })
    fittings.push(...(scene.fittings ?? []))
    floorParts(scene, id, levels.get(id)?.base ?? 0, parts)
  }
  siteParts(plan, parts)
  const fallbacks = fallbacksUsed(fittings)
  return {
    materials: MESH_MATERIALS.map((m) => ({ name: m.name, colour: m.colour, opacity: m.opacity })),
    floors: lowestFirst.map((id) => ({ id, name: floors.find((f) => f.id === id)?.name ?? id, elevation: levels.get(id)?.base ?? 0, shows: shownFloors(plan, id) })),
    parts,
    box: boxOf(parts),
    ...(fallbacks.length === 0 ? {} : { fallbacks }),
  }
}
