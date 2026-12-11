/**
 * The line scene of a plan: the building as flat faces, every point in whole micrometres from a
 * local origin, for the line crate to draw.
 *
 * Every floor is built as the 3D view builds it (`buildScene`), at its own level, and stacked at
 * its elevation, with the parts the OBJ and the GLB carry: walls, floors, slabs, roofs and
 * parapets, stairs, columns, fixtures and furniture, ramps, parking lines, facade parts, and each
 * door's and window's frame, leaves and glass. Each part's triangles that lie in one plane are
 * joined into one face with its holes, so a wall's face with a window in it is one face, as the
 * line crate wants it: a seam between two triangles of one face is no line.
 *
 * The plan is moved near zero first (`nearOrigin`), so a plan at survey coordinates keeps its
 * micrometres; `origin` says where zero went. A part's id is its floor's, its kind's and its own:
 * `ground/wall/W3`, `ground/glass/D2`. Glass is its own kind, `glass`: it hides nothing, and what
 * lies behind it is drawn as seen through glass.
 *
 * The faces are made in metres first (`lineSceneFaces`), then laid on the micrometre grid. Left to
 * the plan's frame (the default), x and y are the plan's and each point is rounded on its own, as
 * made. Laid in the building's own frame (`frame: 'own'`) or a frame given, they conform
 * (`lay.ts`): turned so that the building's main walls lie along x and y, what touches in metres
 * touches exactly, and every face is exactly flat. A building turned on its site is then laid as
 * it would be on the axes, and a camera and a cut are turned into the same frame (`toFrame`).
 *
 * Curved walls and round columns are faceted here as in the 3D view; the line crate can draw
 * them as true curves once the plan hands them over as curves.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { FloorPlan } from '../types/floorplan'
import { buildScene, floorElevations, inIdOrder, nearOrigin, planFloors, planForFloor, withPatterns } from '../geometry'
import type { Scene3D } from '../geometry/scene3d'
import { DEFAULT_STOREY_HEIGHT } from '../geometry/elevations'
import { OPENING_PART_KINDS, bayMesh, columnMesh, facadePartMaterial, facadePartMesh, floorMesh, itemMesh, itemWaterMesh, materialOf, openingPartMesh, rampMesh, rakeMesh, shellPartMesh, stairMesh, stripMeshes, wallMesh } from '../geometry/export/mesh'
import type { Mesh } from '../geometry/export/mesh'
import { floorMaterial, openingPartMaterial, planMaterials, storeySurfaces, wallMaterial, type StoreySurfaces } from '../geometry/export/surfaces'
import { stripMaterial } from '../geometry/export/obj'
import { partPhases } from '../geometry/phases'
import { figureCards, type CardAsk } from '../figures/drawings'
import { LINE_SCENE_CONTRACT, LINE_SCENE_VERSION, checkLineScene, compareIds } from '../picture/contracts/scene'
import type { LineFace, LineScene, Phase, Vec3 } from '../picture/contracts/scene'
import { PLAN_FRAME, layFaces, ownFrame, type LineFrame, type MetreFace } from './lay'

/** What the line scene holds. */
export interface LineSceneOptions {
  /** The floors it holds, by id; every floor when left out. */
  readonly floors?: readonly string[]
  /** Figures stood as cards facing the camera, for a paraline or perspective view. */
  readonly figures?: Omit<CardAsk, 'origin'>
  /**
   * Where the faces are laid: the plan's frame (the default), each point rounded on its own; or,
   * to conform, the building's own (`'own'`, its main walls along the axes) or a frame given.
   */
  readonly frame?: 'plan' | 'own' | LineFrame
}

type P3 = readonly [number, number, number]

const MICROMETRES_PER_METRE = 1e6

/** The plan's floors, lowest level first; floors sharing a level keep the plan's order. */
function floorsUp(plan: FloorPlan): string[] {
  return planFloors(plan)
    .map((floor, order) => ({ floor, order }))
    .sort((a, b) => a.floor.level - b.floor.level || a.order - b.order)
    .map(({ floor }) => floor.id)
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: P3): P3 => {
  const l = Math.sqrt(dot(a, a))
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** The triangles of one plane of a mesh: the plane's unit normal and distance from zero. */
interface Sheet {
  readonly normal: P3
  readonly offset: number
  readonly triangles: (readonly [P3, P3, P3])[]
}

/**
 * Two triangles lie in one plane when their normals agree to this and their planes lie this near,
 * in metres: 2 µm, as a face is square in `lay.ts`. A building set out at an angle is worked out
 * in numbers that hold its points to about a micrometre, so the two halves of a turned gable's
 * end lie half a micrometre apart; they are still one face, as on the axes.
 */
const SAME_DIRECTION = 1e-9
const SAME_PLANE = 2e-6

/** A mesh's triangles, raised by `lift`, gathered by the plane they lie in. */
function sheetsOf(mesh: Mesh, lift: number): Sheet[] {
  const sheets: Sheet[] = []
  const at = (i: number): P3 => {
    const p = mesh.points[i]!
    return [p.x, p.y, p.z + lift]
  }
  for (const [i, j, k] of mesh.faces) {
    const [a, b, c] = [at(i), at(j), at(k)]
    const n = cross(sub(b, a), sub(c, a))
    if (dot(n, n) < 1e-24) continue
    const normal = unit(n)
    const offset = dot(normal, a)
    const sheet = sheets.find((s) => 1 - dot(s.normal, normal) < SAME_DIRECTION && Math.abs(s.offset - offset) < SAME_PLANE)
    if (sheet === undefined) sheets.push({ normal, offset, triangles: [[a, b, c]] })
    else sheet.triangles.push([a, b, c])
  }
  return sheets
}

/**
 * The faces of one plane: its triangles joined (`polygon-clipping`, MIT) in the plane's own
 * coordinates, then put back in space, in metres. Each face's outer ring runs anticlockwise seen
 * from the front, its holes clockwise.
 */
function facesOf(sheet: Sheet): P3[][][] {
  const n = sheet.normal
  const k = Math.abs(n[0]) <= Math.abs(n[1]) && Math.abs(n[0]) <= Math.abs(n[2]) ? 0 : Math.abs(n[1]) <= Math.abs(n[2]) ? 1 : 2
  const axis: P3 = [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]
  const u = unit(cross(n, axis))
  const v = cross(n, u)
  const base: P3 = [n[0] * sheet.offset, n[1] * sheet.offset, n[2] * sheet.offset]
  const flat = (p: P3): [number, number] => [dot(sub(p, base), u), dot(sub(p, base), v)]
  const triangles: Polygon[] = sheet.triangles.map(([a, b, c]) => [[flat(a), flat(b), flat(c), flat(a)]])
  let joined: MultiPolygon
  try {
    joined = polygonClipping.union(triangles[0]!, ...triangles.slice(1))
  } catch {
    // The joining failed on numbers too near to tell apart: each triangle is a face of its own.
    joined = triangles
  }
  const back = ([x, y]: readonly [number, number] | readonly number[]): P3 => [base[0] + u[0] * x! + v[0] * y!, base[1] + u[1] * x! + v[1] * y!, base[2] + u[2] * x! + v[2] * y!]
  return joined.map((polygon) => polygon.map((ring) => ring.slice(0, -1).map(back)))
}

/** One part's faces, from its mesh. */
interface Piece {
  readonly part: string
  readonly kind: string
  readonly material: string | null
  readonly phase: Phase
  readonly mesh: Mesh | null
  readonly lift: number
}

/** The pieces of one floor, as the OBJ writes them, less the rooms' linings and ceilings, which lie on the walls' and slabs' faces. */
function piecesOf(floor: string, scene: Scene3D, surfaces: StoreySurfaces, lift: number, phases: ReadonlyMap<string, Phase>): Piece[] {
  const pieces: Piece[] = []
  const add = (kind: string, id: string, mesh: Mesh | null, material: string, glass = false, partKind = kind): void => {
    if (mesh === null) return
    pieces.push({ part: `${floor}/${partKind}/${id}`, kind: glass ? 'glass' : kind, material, phase: phases.get(id) ?? 'new', mesh, lift })
  }
  for (const wall of scene.walls) add('wall', wall.id, wallMesh(wall), wallMaterial(wall, surfaces), wall.glazed === true)
  for (const slab of scene.slabs) add('floor', slab.roomId, floorMesh(slab), floorMaterial(slab.roomId, surfaces))
  for (const stair of scene.stairs) add('stair', stair.id, stairMesh(stair), materialOf('stair'))
  for (const rake of scene.rakes ?? []) add('floor', rake.roomId, rakeMesh(rake), floorMaterial(rake.roomId, surfaces), false, 'rake')
  for (const column of scene.columns ?? []) add('column', column.id, columnMesh(column), materialOf('column'))
  for (const item of scene.items ?? []) {
    add('item', item.id, itemMesh(item), materialOf('item'))
    add('water', item.id, itemWaterMesh(item), 'water')
  }
  for (const ramp of scene.ramps ?? []) add('ramp', ramp.id, rampMesh(ramp), materialOf('ramp'))
  for (const bay of scene.bays ?? []) add('marking', bay.id, bayMesh(bay), materialOf('bay'))
  for (const part of scene.facadeParts ?? []) add('facade', part.id, facadePartMesh(part), facadePartMaterial(part.kind))
  for (const opening of scene.openings) {
    for (const kind of OPENING_PART_KINDS) add(kind, opening.id, openingPartMesh(opening, kind), openingPartMaterial(opening, kind, surfaces), kind === 'glass')
  }
  const shell = scene.shell
  if (shell !== null) {
    add('slab', shell.floor, shellPartMesh(shell, 'slab'), materialOf('slab'))
    if (shell.roof) add('roof', shell.floor, shellPartMesh(shell, 'roof'), materialOf('roof'))
    if (shell.parapet) add('parapet', shell.floor, shellPartMesh(shell, 'parapet'), materialOf('parapet'))
    // A slab's, a roof's or a parapet's sides on an outside wall, in that wall's material, are its
    // own faces: each part stays a closed solid.
    for (const part of ['slab', 'roof', 'parapet'] as const) {
      const strips = (shell.strips ?? []).filter((strip) => strip.part === part)
      for (const strip of stripMeshes({ ...shell, strips })) add(part, shell.floor, strip.mesh, stripMaterial(scene, strip, surfaces))
    }
    for (const vault of shell.vaults ?? []) add('roof', vault.id, vault.mesh, materialOf('roof'))
  }
  return pieces
}

/** The building's faces in metres from the line scene's origin, and that origin: the plan's metres at it. */
export interface MetreScene {
  readonly origin: Vec3
  readonly faces: readonly MetreFace[]
}

/**
 * The plan's faces in metres, before they are laid on the grid: every floor asked for, stacked,
 * and figures when asked for, each figure's card a face of its own.
 */
export function lineSceneFaces(stated: FloorPlan, options: Pick<LineSceneOptions, 'floors' | 'figures'> = {}): MetreScene {
  const plan = inIdOrder(withPatterns(stated))
  const moved = nearOrigin(plan)
  const [ax, ay] = moved.at
  const levels = floorElevations(moved.plan).floors
  const materials = planMaterials(moved.plan)
  const phases = partPhases(moved.plan)
  const floors = options.floors ?? floorsUp(moved.plan)
  const faces: MetreFace[] = []
  for (const floor of floors) {
    const slice = planForFloor(moved.plan, floor)
    const level = levels.get(floor)
    const scene = buildScene(slice)
    const surfaces = storeySurfaces(slice, scene, level?.clearHeight ?? DEFAULT_STOREY_HEIGHT, materials)
    for (const piece of piecesOf(floor, scene, surfaces, level?.floorLevel ?? 0, phases)) {
      for (const sheet of sheetsOf(piece.mesh!, piece.lift)) {
        for (const rings of facesOf(sheet)) faces.push({ part: piece.part, kind: piece.kind, material: piece.material, phase: piece.phase, rings })
      }
    }
  }
  if (options.figures !== undefined) {
    const origin: Vec3 = [Math.round(ax * MICROMETRES_PER_METRE) + 0, Math.round(ay * MICROMETRES_PER_METRE) + 0, 0]
    for (const card of figureCards(plan, { ...options.figures, origin }).faces) {
      faces.push({ ...card, rings: card.rings.map((ring) => ring.map((p): P3 => [p[0] / MICROMETRES_PER_METRE, p[1] / MICROMETRES_PER_METRE, p[2] / MICROMETRES_PER_METRE])) })
    }
  }
  return { origin: [ax + 0, ay + 0, 0], faces }
}

/** A line scene and the frame its faces are laid in. */
export interface LaidLineScene {
  readonly scene: LineScene
  readonly frame: LineFrame
}

/** The plan's line scene and the frame it is laid in (`LineSceneOptions.frame`). */
export function laidLineScene(stated: FloorPlan, options: LineSceneOptions = {}): LaidLineScene {
  const made = lineSceneFaces(stated, options)
  const asMade = options.frame === undefined || options.frame === 'plan'
  const frame = asMade ? PLAN_FRAME : options.frame === 'own' ? ownFrame(made.faces) : options.frame
  const faces = layFaces(made.faces, frame, !asMade)
  // In order of part, as the contract keeps them; a part's own faces keep the order they were made in.
  const ordered = faces.map((face, i) => ({ face, i })).sort((a, b) => compareIds(a.face.part, b.face.part) || a.i - b.i)
  const scene = checkLineScene({
    contract: LINE_SCENE_CONTRACT,
    version: LINE_SCENE_VERSION,
    origin: made.origin,
    faces: ordered.map(({ face }): LineFace => face),
    curves: [],
  })
  return { scene, frame }
}

/**
 * The plan's line scene: every floor asked for, stacked, and figures when asked for, laid on the
 * grid in the frame asked for (`LineSceneOptions.frame`), and checked against the line scene's
 * contract.
 */
export function lineScene(stated: FloorPlan, options: LineSceneOptions = {}): LineScene {
  return laidLineScene(stated, options).scene
}
