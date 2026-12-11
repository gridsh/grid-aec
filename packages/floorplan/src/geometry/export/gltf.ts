/**
 * glTF export — the open 3D format SketchUp, Blender and the web read,
 * written as a binary GLB.
 *
 * Input is a `Scene3D`, the same as the OBJ exporter: exactly what Canvas3D
 * draws, with the doors and windows already cut out of the wall elevations and
 * the broken geometry already dropped, so the file cannot disagree with what the
 * user saw. The triangles come from the same mesh builder as OBJ's.
 *
 * glTF is metres and Y up. The model is Z up (C4), so each point is written as
 * `(x, y, z) → (x, z, -y)`: a rotation, not a mirror, so faces keep facing
 * outward and nothing needs re-winding.
 *
 * VEW-73: every primitive carries flat normals and box-projected UVs in metres, and is drawn in
 * the material of its kind (`MESH_MATERIALS`), named so; `docs/3d-files.md` says it all for a
 * person.
 *
 * CNT-70: a light item (a ceiling light, a pendant, a wall light) is written with its node at its
 * light's point and a point light of `KHR_lights_punctual` on it, so an engine opens the model lit;
 * a sun asked for is listed after those lights.
 *
 * GLB, not `.gltf`: one binary file with no base64 and no second file, which is
 * the form SketchUp documents. The result is bytes because a file is bytes; the
 * caller decides where they go.
 */

import type { Scene3D } from '../scene3d'
import { MESH_MATERIALS, OPENING_PART_KINDS, bayMesh, drawnPieces, rampMesh, columnMesh, facadePartMaterial, facadePartMesh, floorMesh, groundMesh, itemMesh, itemWaterMesh, makeNamer, materialOf, drawnOpeningPartMesh, rakeMesh, shellPartMesh, siteMaterial, siteMesh, solidsMesh, stairMesh, stripMeshes, vaultMesh, walkableMesh, wallMesh } from './mesh'
import type { WalkablePatch } from '../walkable'
import type { SceneGround } from '../groundPlane'
import type { SiteBlock } from '../siteScene'
import type { Mesh } from './mesh'
import type { SceneItem, Vec3 } from '../scene3d'
import { blocksInOwnFrame } from '../itemPlace'
import type { ItemBlock } from '../items'
import { tolerance } from '../tolerances'
import type { ItemLight } from '../lightKinds'
import { edgeLines, stripMaterial, wallMaterialOf, type StoreyScene } from './obj'
import { english, name, said } from '../../messages/say'
import { approximationLines, leftOutLines, leftOutSummary, NO_APPROXIMATIONS, type Approximations, type LeftOutPart } from './leftOut'
import type { GlbFacts, GlbPartFacts } from './glbFacts'
import { withContents } from './glbContents'
import { pieceLabel, wallPieces } from './wallPieces'
import { NO_SURFACES, floorMaterial, openingPartMaterial, wallMaterial, type PlanMaterial, type StoreySurfaces } from './surfaces'
import { surfaceName, topFaces, wallFaceNames, type FaceSurface, type StoreyBuilds } from '../buildUp'
import { doorMarker, leafMotion, turnAboutUp, type GlbDoorMode, type GlbWallMode, type ViewCamera } from './glbNodes'
import { colliderBoxes, colliderNodes } from './glbColliders'
import { doorLeaves } from './doorLeaves'
import { placementExtras, type Placement } from './placement'

export { GLB_DOOR_MODES, GLB_WALL_MODES, type GlbDoorMode, type GlbWallMode } from './glbNodes'

const MAGIC = 0x46546c67 // "glTF"
const VERSION = 2
const CHUNK_JSON = 0x4e4f534a // "JSON"
const CHUNK_BIN = 0x004e4942 // "BIN\0"

// glTF component and buffer-view target codes.
const FLOAT = 5126
const UNSIGNED_INT = 5125
const ARRAY_BUFFER = 34962
const ELEMENT_ARRAY_BUFFER = 34963

const HEADER_BYTES = 12
const CHUNK_HEADER_BYTES = 8

/** A constant, so the same scene always gives the same bytes. */
const GENERATOR = 'Grid'

/**
 * ARE-117: the walkable floor's material, a GLB's only (the OBJ writes no walkable floor): a
 * see-through green, so the floor under it shows and a person sees where the walkable floor is.
 */
const WALKABLE_MATERIAL = { name: 'walkable', colour: [0.3, 0.75, 0.4], opacity: 0.45 } as const

/**
 * VEW-73: a glTF material for each of the kinds (`MESH_MATERIALS`), named by its kind. Not
 * metallic: a primitive with no material gets glTF's default, which is fully metallic and renders
 * dark in several viewers. Not double-sided on purpose, so a winding mistake shows as a missing
 * face instead of being hidden; glass is double-sided and blended, as CNT-14 wrote it.
 *
 * CMD-55: one of the plan's own materials (`planMaterials`) the same way, rough as a finish, glass
 * as glass, its `extras` saying what it stands for.
 */
function gltfMaterial(name: string, own: readonly PlanMaterial[]): object {
  const kind = [...MESH_MATERIALS, WALKABLE_MATERIAL].find((m) => m.name === name)
  if (kind !== undefined) {
    const pbr = { baseColorFactor: [...kind.colour, kind.opacity], metallicFactor: 0, roughnessFactor: name === 'glass' ? 0.1 : 1 }
    return kind.opacity < 1 ? { name, pbrMetallicRoughness: pbr, alphaMode: 'BLEND', doubleSided: true } : { name, pbrMetallicRoughness: pbr }
  }
  const material = own.find((m) => m.name === name)!
  const pbr = { baseColorFactor: [...material.colour, material.opacity], metallicFactor: 0, roughnessFactor: material.glass ? 0.1 : 0.9 }
  const source = material.source
  const extras = source.kind === 'finish'
    ? { gridMaterial: 'finish', gridFinish: source.finish }
    : { gridMaterial: source.kind, gridType: source.id, gridTypeName: source.typeName, ...(source.stated === null ? {} : { gridStated: source.stated }) }
  return material.glass ? { name, pbrMetallicRoughness: pbr, alphaMode: 'BLEND', doubleSided: true, extras } : { name, pbrMetallicRoughness: pbr, extras }
}

/** Rounds up to a multiple of 4, which GLB chunks and glTF views need. */
const pad4 = (n: number): number => (n + 3) & ~3

/**
 * Wraps a glTF document and an optional binary buffer in the GLB container:
 * a header, a JSON chunk padded with spaces, and a binary chunk padded with
 * zeros. The total length is written after both paddings are known.
 */
function encodeGlb(document: object, binary: Uint8Array | null): Uint8Array {
  // VEW-102: the file says what it holds (`asset.extras.gridContents`), its own length included.
  return packGlb(withContents(document, (made) => packGlb(made, binary).byteLength), binary)
}

function packGlb(document: object, binary: Uint8Array | null): Uint8Array {
  // VEW-82: the nodes carry the plan's own text (room names, the person's facts). Markup and the
  // characters that turn text round are written as \u escapes: the same strings to any JSON
  // reader, never markup to a tool that reads the file's bytes as text.
  const json = new TextEncoder().encode(JSON.stringify(document).replace(/[<>&\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`))
  const jsonLength = pad4(json.byteLength)
  const binLength = binary ? pad4(binary.byteLength) : 0

  const total =
    HEADER_BYTES +
    CHUNK_HEADER_BYTES +
    jsonLength +
    (binary ? CHUNK_HEADER_BYTES + binLength : 0)

  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, MAGIC, true)
  view.setUint32(4, VERSION, true)
  view.setUint32(8, total, true)

  let at = HEADER_BYTES
  view.setUint32(at, jsonLength, true)
  view.setUint32(at + 4, CHUNK_JSON, true)
  out.set(json, at + CHUNK_HEADER_BYTES)
  out.fill(0x20, at + CHUNK_HEADER_BYTES + json.byteLength, at + CHUNK_HEADER_BYTES + jsonLength)
  at += CHUNK_HEADER_BYTES + jsonLength

  if (binary) {
    view.setUint32(at, binLength, true)
    view.setUint32(at + 4, CHUNK_BIN, true)
    out.set(binary, at + CHUNK_HEADER_BYTES)
  }

  return out
}

interface Part {
  readonly name: string
  readonly mesh: Mesh
  /** VEW-73: the material it is drawn in, by its kind; CMD-55: or one of the plan's own (`PlanMaterial.name`). */
  readonly material: string
  /** CNT-7 (C26): an outdoor space's floor says so in its node's `extras` (lab EL-18). */
  readonly outdoor?: { readonly kind: string; readonly roofed: boolean }
  /** VEW-82: what its node's `extras` say of it; the outdoor marks are then among them. */
  readonly extras?: Readonly<Record<string, unknown>>
  /** VEW-82: the kind its node is grouped under on its floor. */
  readonly group?: GroupKind
  /** VEW-82: the point its node stands at (a leaf's hinge), in the model's frame; its points are written from it. */
  readonly pivot?: Vec3
  /** VEW-82: its node's turn about that point (an open leaf), a unit quaternion. */
  readonly rotation?: readonly number[]
  /** VEW-106: how far its node stands past that point (a slid-open leaf), in the model's frame. */
  readonly shift?: Vec3
  /** CNT-70: the light a light item gives: its node stands at the light's point (its pivot) and carries a point light. */
  readonly light?: ItemLight
  /**
   * MOD-4: the mesh is in the part's own frame, and its node places it: it stands at `at`, in the
   * model's frame, turned `turn` radians counter-clockwise about up. Points are written as they are.
   */
  readonly frame?: { readonly at: Vec3; readonly turn: number }
  /** MOD-4: parts that name one `share`, in one material, hold one mesh, written once: their meshes are the same in their own frames. */
  readonly share?: string
}

/** VEW-82: the kinds a floor's parts are grouped by, in the order the groups are written, each with its node's word. */
const GROUPS = [
  ['wall', 'walls'],
  // MOD-3: the guards, each drawn as what it is.
  ['guard', 'guards'],
  ['room', 'rooms'],
  // CMD-55: the rooms' finished wall faces and their ceilings.
  ['lining', 'linings'],
  ['ceiling', 'ceilings'],
  ['stair', 'stairs'],
  ['column', 'columns'],
  ['item', 'items'],
  // VEW-101: the ramps that rise from the floor and its parking bays.
  ['ramp', 'ramps'],
  ['bay', 'bays'],
  ['door', 'doors'],
  ['window', 'windows'],
  ['shell', 'shell'],
  // ARE-117: the walkable floor, when it is asked for.
  ['walkable', 'walkable']
] as const
type GroupKind = (typeof GROUPS)[number][0]

/** VEW-82: a node with no mesh that stands for a door (`doors: 'markers'`). */
interface Marker {
  readonly name: string
  readonly at: Vec3
  readonly turn: number
  readonly extras: Readonly<Record<string, unknown>>
}

/** VEW-82: what a building's GLB writes of one floor's parts, past their meshes. */
interface GameAsk {
  readonly floor: string
  readonly facts?: GlbFacts
  readonly doors: GlbDoorMode
  readonly walls: GlbWallMode
  /** CMD-55: what the floor's parts are drawn in, past their kinds. */
  readonly surfaces: StoreySurfaces
  /** MOD-4: the meshes of the items made so far, in their own frames, by shape: one is made for all items of a shape, in every floor of the file. */
  readonly itemMeshes: ItemMeshes
  /** MOD-5: the decks, kitchen runs, rooflights and beams are written as themselves (`BuildingGlbOptions.detail`). */
  readonly detail?: boolean
  /** MOD-5: what the floor's faces are made of, from the plan's build-ups, and the name a file gives each: none draws every face in its part's material. */
  readonly builds?: { readonly storey: StoreyBuilds; readonly name: (surface: FaceSurface | null) => string | null }
}

/** VEW-82: a node's extras for a part: its id, kind and floor, then what the plan states of it. */
function extrasOf(kind: string, id: string, floor: string, facts: GlbPartFacts | undefined, more: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  const extras: Record<string, unknown> = { gridId: id, gridKind: kind, gridFloor: floor }
  if (facts?.rooms !== undefined) extras['gridRooms'] = facts.rooms
  if (facts?.name !== undefined) extras['gridName'] = facts.name
  if (facts?.number !== undefined) extras['gridNumber'] = facts.number
  if (facts?.use !== undefined) extras['gridUse'] = facts.use
  if (facts?.finish !== undefined) extras['gridFinish'] = facts.finish
  if (facts?.type !== undefined) extras['gridType'] = facts.type
  if (facts?.properties !== undefined) extras['gridProperties'] = facts.properties
  return { ...extras, ...more }
}

/** VEW-82: a wall's finishes kept to the rooms beside one piece of it. */
function finishFor(finish: unknown, rooms: readonly string[]): Record<string, string> | undefined {
  if (finish === undefined || finish === null || typeof finish !== 'object') return undefined
  const kept = Object.entries(finish as Record<string, string>).filter(([room]) => rooms.includes(room))
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

/**
 * VEW-82: a floor's parts for a building's GLB: as `partsOf` lists them, each with its extras and
 * its group, the walls whole or in pieces at their rooms, and the doors as `doors` asks.
 */
function gamePartsOf(scene: Scene3D, nameOf: (prefix: string, id: string) => string, ask: GameAsk): { parts: Part[]; markers: Marker[] } {
  const parts: Part[] = []
  const markers: Marker[] = []
  const { floor, facts, surfaces } = ask
  for (const wall of scene.walls) {
    // MOD-3: a glass wall is its panes and members (below), never a solid.
    if (wall.glazed === true) continue
    const own = facts?.walls.get(wall.id)
    const pieces = ask.walls === 'rooms' ? wallPieces(wall, facts?.stretches.get(wall.id) ?? []) : null
    // CNT-60: a party wall is drawn as a cut. CMD-55: else in its type's, glass when glazed.
    const material = wallMaterial(wall, surfaces)
    // MOD-5: the faces of a wall with a build-up, each in the material of its layer or of its room's finish.
    const build = ask.builds?.storey.walls.get(wall.id)
    const names = build === undefined || ask.builds === undefined ? undefined : wallFaceNames(build, ask.builds.name)
    if (pieces === null) {
      const mesh = wallMesh(wall, names)
      if (mesh) parts.push({ name: nameOf('wall', wall.id), mesh, material, group: 'wall', extras: extrasOf('wall', wall.id, floor, own) })
      continue
    }
    for (const piece of pieces) {
      const mesh = wallMesh({ ...wall, elevation: piece.elevation }, names)
      if (!mesh) continue
      const rooms = { left: piece.left, right: piece.right }
      const finish = finishFor(own?.finish, [...piece.left, ...piece.right])
      const facts = { ...own, rooms, finish }
      parts.push({ name: nameOf('wall', pieceLabel(wall.id, piece)), mesh, material, group: 'wall', extras: extrasOf('wall', wall.id, floor, facts, { gridPiece: { from: piece.from, to: piece.to } }) })
    }
  }
  // MOD-3: each guard in a part for each material it has, a glass wall's mullions, transoms and panes.
  for (const piece of drawnPieces(scene, wallMaterialOf(scene, surfaces))) {
    const own = piece.kind === 'guard' ? scene.guards?.find((g) => g.id === piece.id) : undefined
    const more = own === undefined ? { gridGlassWall: piece.part } : { gridGuard: own.kind, gridSource: own.source, gridStated: own.stated }
    // What the plan states of the wall it was drawn as (its type, its rooms): kept by a glass wall's parts and a stated railing's.
    const stated = own === undefined || own.stated ? facts?.walls.get(piece.id) : undefined
    parts.push({ name: nameOf(piece.prefix, piece.id), mesh: piece.mesh, material: piece.material, group: piece.kind === 'guard' ? 'guard' : 'wall', extras: extrasOf(piece.kind === 'guard' ? 'guard' : 'glass-wall', piece.id, floor, stated, more) })
  }
  for (const slab of scene.slabs) {
    const mesh = floorMesh(slab)
    const outdoor = slab.outdoor === undefined ? {} : { gridOutdoor: slab.outdoor.kind, gridRoofed: slab.outdoor.roofed }
    // MOD-5: a room with no floor finish is drawn in its slab's covering, where the plan states one.
    const covering = surfaces.floors.has(slab.roomId) || ask.builds === undefined ? null : ask.builds.name(ask.builds.storey.floors.get(slab.roomId) ?? null)
    if (mesh) parts.push({ name: nameOf('floor', slab.roomId), mesh, material: covering ?? floorMaterial(slab.roomId, surfaces), group: 'room', extras: extrasOf('room', slab.roomId, floor, facts?.rooms.get(slab.roomId), outdoor) })
  }
  // CMD-55: each room's finished wall faces and its ceiling, each kind grouped on its own.
  for (const part of [...surfaces.linings, ...surfaces.ceilings]) {
    const finish = part.finish === null ? {} : { finish: part.finish }
    parts.push({ name: nameOf(part.kind, part.room), mesh: part.mesh, material: part.material, group: part.kind, extras: extrasOf(part.kind, part.room, floor, { rooms: [part.room], ...finish }) })
  }
  for (const stair of scene.stairs) {
    const mesh = stairMesh(stair)
    if (mesh) parts.push({ name: nameOf('stair', stair.id), mesh, material: 'stair', group: 'stair', extras: extrasOf('stair', stair.id, floor, undefined, { gridName: stair.name }) })
  }
  // LVL-43: a raked room's rows, with its floor.
  for (const rake of scene.rakes ?? []) {
    const mesh = rakeMesh(rake)
    if (mesh) parts.push({ name: nameOf('rake', rake.roomId), mesh, material: floorMaterial(rake.roomId, surfaces), group: 'room', extras: extrasOf('room', rake.roomId, floor, facts?.rooms.get(rake.roomId), { gridRake: true }) })
  }
  for (const column of scene.columns ?? []) {
    const mesh = columnMesh(column)
    if (mesh) parts.push({ name: nameOf('column', column.id), mesh, material: 'column', group: 'column', extras: extrasOf('column', column.id, floor, facts?.columns.get(column.id)) })
  }
  for (const item of scene.items ?? []) {
    // MOD-5: an item drawn as itself (a deck, a kitchen run) is its fitting's parts, not its blocks.
    if (ask.detail === true && item.detailed === true) continue
    const part = itemPart(item, nameOf('item', item.id), ask.itemMeshes, extrasOf('item', item.id, floor, facts?.items.get(item.id), itemExtras(item)))
    if (part) parts.push(part)
  }
  if (ask.detail === true) parts.push(...fittingParts(scene, nameOf, floor, facts))
  parts.push(...parkingParts(scene, nameOf, floor))
  // SHT-63: the facade's parts and the roof's dormers, with the shell.
  for (const part of scene.facadeParts ?? []) {
    const mesh = facadePartMesh(part)
    if (mesh) parts.push({ name: nameOf('facade', part.id), mesh, material: facadePartMaterial(part.kind), group: 'shell', extras: extrasOf('facade', part.id, floor, undefined, { gridFacadePart: part.kind }) })
  }
  for (const opening of scene.openings) {
    const own = facts?.openings.get(opening.id)
    const door = opening.type === 'door'
    const doorFacts = door ? { ...(own?.swing === undefined ? {} : { gridSwing: own.swing }), ...(opening.kind === null ? {} : { gridDoorKind: opening.kind }) } : {}
    if (door && ask.doors === 'markers') {
      const marker = doorMarker(opening)
      if (marker !== null) {
        markers.push({ name: nameOf('door', opening.id), at: marker.at, turn: marker.turn, extras: extrasOf('door', opening.id, floor, own, { ...doorFacts, gridWidth: marker.width, gridHeight: marker.height }) })
      }
      continue
    }
    const motion = door ? leafMotion(opening) : null
    for (const kind of OPENING_PART_KINDS) {
      if (door && ask.doors === 'gaps' && kind !== 'frame') continue
      const extras = (more: Readonly<Record<string, unknown>> = {}): Record<string, unknown> => extrasOf(opening.type, opening.id, floor, own, { ...doorFacts, gridPart: kind, ...more })
      // VEW-106: each swinging or sliding leaf a node of its own, on its hinge or at its foot.
      const leaves = door && kind === 'leaf' ? doorLeaves(opening, own, ask.doors) : null
      if (leaves !== null) {
        for (const leaf of leaves) {
          const moved = { ...(leaf.rotation === undefined ? {} : { rotation: leaf.rotation }), ...(leaf.shift === undefined ? {} : { shift: leaf.shift }) }
          parts.push({ name: nameOf('leaf', opening.id), mesh: leaf.mesh, material: openingPartMaterial(opening, 'leaf', surfaces), group: 'door', pivot: leaf.pivot, ...moved, extras: extras(leaf.extras) })
        }
        continue
      }
      const mesh = drawnOpeningPartMesh(opening, kind)
      const moves = kind === 'leaf' && motion !== null ? { gridMotion: motion } : {}
      if (mesh) parts.push({ name: nameOf(kind, opening.id), mesh, material: openingPartMaterial(opening, kind, surfaces), group: opening.type, extras: extras(moves) })
    }
  }
  const shell = scene.shell
  if (shell !== null) {
    const add = (prefix: string, mesh: Mesh | null): void => {
      if (mesh) parts.push({ name: nameOf(prefix, shell.floor), mesh, material: materialOf(prefix), group: 'shell', extras: extrasOf(prefix, shell.floor, floor, undefined) })
    }
    add('slab', shellPartMesh(shell, 'slab'))
    // MOD-5: the roof's top in its build-up's first layer.
    const top = ask.builds === undefined ? null : ask.builds.name(ask.builds.storey.roofTop)
    const roofMesh = shell.roof ? shellPartMesh(shell, 'roof') : null
    if (shell.roof) add('roof', roofMesh !== null && top !== null ? topFaces(roofMesh, top) : roofMesh)
    if (shell.parapet) add('parapet', shellPartMesh(shell, 'parapet'))
    // the sides flush with an outside wall, each wall's a part of its own in that wall's material
    // (a glass wall's: the frame's).
    for (const strip of stripMeshes(shell)) parts.push({ name: nameOf('strip', strip.wall), mesh: strip.mesh, material: stripMaterial(scene, strip, surfaces), group: 'shell', extras: extrasOf('strip', strip.wall, floor, undefined) })
    // LVL-47: each dome, barrel vault and tower on the roof, a part of its own.
    for (const vault of shell.vaults ?? []) parts.push({ name: nameOf('roof', vault.id), mesh: vaultMesh(vault), material: 'roof', group: 'shell', extras: extrasOf('roof', vault.id, floor, undefined, { gridVault: vault.kind }) })
  }
  return { parts, markers }
}

/**
 * MOD-5: the scene's fittings as parts: each material of each one a part of its own, named for the
 * fitting, its extras saying what it stands for (its element, the sizes it was drawn at that the plan
 * does not state, a rooflight's portal at its glass).
 */
function fittingParts(scene: Scene3D, nameOf: (prefix: string, id: string) => string, floor: string, facts: GlbFacts | undefined): Part[] {
  const parts: Part[] = []
  for (const fitting of scene.fittings ?? []) {
    const own = fitting.part === 'deck' || fitting.part === 'kitchen-run' ? facts?.items.get(fitting.source) : undefined
    const more: Record<string, unknown> = {
      gridFitting: fitting.part,
      gridLod: fitting.lod,
      ...(fitting.fallbacks.length === 0 ? {} : { gridFallbacks: fitting.fallbacks.map((u) => ({ name: u.name, metres: u.metres })) }),
      ...(fitting.portal === undefined ? {} : { gridPortal: fitting.portal.map((p) => [p.x, p.y, p.z]) })
    }
    for (const material of new Set(fitting.members.map((m) => m.material))) {
      const mesh = solidsMesh(fitting.members.filter((m) => m.material === material).map((m) => m.solid))
      if (mesh) parts.push({ name: nameOf(fitting.part, fitting.source), mesh, material, group: fitting.part === 'deck' || fitting.part === 'kitchen-run' ? 'item' : 'shell', extras: extrasOf(fitting.part, fitting.source, floor, own, more) })
    }
  }
  return parts
}

/**
 * VEW-101: the scene's ramps and parking bays as parts; with a floor, each with its extras (its
 * id, kind and floor, a ramp's name and the floors it joins, a bay's number and kind) and group.
 */
function parkingParts(scene: Scene3D, nameOf: (prefix: string, id: string) => string, floor: string | null): Part[] {
  const parts: Part[] = []
  for (const ramp of scene.ramps ?? []) {
    const mesh = rampMesh(ramp)
    if (mesh === null) continue
    const more = floor === null ? {} : { group: 'ramp' as const, extras: extrasOf('ramp', ramp.id, floor, { name: ramp.name }, { gridFloors: [...ramp.floors] }) }
    parts.push({ name: nameOf('ramp', ramp.id), mesh, material: 'ramp', ...more })
  }
  for (const bay of scene.bays ?? []) {
    const mesh = bayMesh(bay)
    if (mesh === null) continue
    const facts = { ...(bay.number === null ? {} : { number: bay.number }), ...(bay.kind === null ? {} : { type: bay.kind }) }
    const more = floor === null ? {} : { group: 'bay' as const, extras: extrasOf('bay', bay.id, floor, facts) }
    parts.push({ name: nameOf('bay', bay.id), mesh, material: 'bay', ...more })
  }
  return parts
}

/**
 * Everything the scene could build, walls first, then room floors, stairs, columns (CNT-16), items
 * (CNT-42), the doors' and windows' parts (CNT-14) and the shell (LVL-4), as OBJ lists them. VEW-64: one namer
 * serves a whole file, so the parts of every floor keep names of their own.
 */
function partsOf(scene: Scene3D, nameOf: (prefix: string, id: string) => string = makeNamer()): Part[] {
  const parts: Part[] = []
  const itemMeshes = new Map() as ItemMeshes
  for (const wall of scene.walls) {
    // MOD-3: a glass wall is its panes and members (below), never a solid.
    if (wall.glazed === true) continue
    const mesh = wallMesh(wall)
    // CNT-60: a party wall is drawn as a cut.
    if (mesh) parts.push({ name: nameOf('wall', wall.id), mesh, material: wallMaterial(wall, NO_SURFACES) })
  }
  for (const piece of drawnPieces(scene, wallMaterialOf(scene, NO_SURFACES))) parts.push({ name: nameOf(piece.prefix, piece.id), mesh: piece.mesh, material: piece.material })
  for (const slab of scene.slabs) {
    const mesh = floorMesh(slab)
    if (mesh) parts.push({ name: nameOf('floor', slab.roomId), mesh, material: 'floor', ...(slab.outdoor === undefined ? {} : { outdoor: slab.outdoor }) })
  }
  for (const stair of scene.stairs) {
    const mesh = stairMesh(stair)
    if (mesh) parts.push({ name: nameOf('stair', stair.id), mesh, material: 'stair' })
  }
  for (const rake of scene.rakes ?? []) {
    const mesh = rakeMesh(rake)
    if (mesh) parts.push({ name: nameOf('rake', rake.roomId), mesh, material: 'floor' })
  }
  // CNT-16: each column, once, whole.
  for (const column of scene.columns ?? []) {
    const mesh = columnMesh(column)
    if (mesh) parts.push({ name: nameOf('column', column.id), mesh, material: 'column' })
  }
  // CNT-42: each fixture and piece of furniture, as its kind's blocks.
  for (const item of scene.items ?? []) {
    const part = itemPart(item, nameOf('item', item.id), itemMeshes)
    if (part) parts.push(part)
    const water = itemWaterMesh(item)
    if (water) parts.push({ name: nameOf('water', item.id), mesh: water, material: 'water' })
  }
  // VEW-101: each ramp's sloping slab and each parking bay's painted lines.
  parts.push(...parkingParts(scene, nameOf, null))
  // SHT-63: the facade's parts and the roof's dormers.
  for (const part of scene.facadeParts ?? []) {
    const mesh = facadePartMesh(part)
    if (mesh) parts.push({ name: nameOf('facade', part.id), mesh, material: facadePartMaterial(part.kind) })
  }
  // CNT-14: each door's and window's frame, leaves and glass, each in its kind's material.
  for (const opening of scene.openings) {
    for (const kind of OPENING_PART_KINDS) {
      const mesh = drawnOpeningPartMesh(opening, kind)
      if (mesh) parts.push({ name: nameOf(kind, opening.id), mesh, material: openingPartMaterial(opening, kind, NO_SURFACES) })
    }
  }
  // LVL-4: the slab the floor stands on, its roof and its parapet.
  const shell = scene.shell
  if (shell !== null) {
    const add = (prefix: string, mesh: Mesh | null): void => {
      if (mesh) parts.push({ name: nameOf(prefix, shell.floor), mesh, material: materialOf(prefix) })
    }
    add('slab', shellPartMesh(shell, 'slab'))
    if (shell.roof) add('roof', shellPartMesh(shell, 'roof'))
    if (shell.parapet) add('parapet', shellPartMesh(shell, 'parapet'))
    // the sides flush with an outside wall, each wall's a part of its own in that wall's material
    // (a glass wall's: the frame's).
    for (const strip of stripMeshes(shell)) parts.push({ name: nameOf('strip', strip.wall), mesh: strip.mesh, material: stripMaterial(scene, strip, NO_SURFACES) })
    // LVL-47: each dome, barrel vault and tower on the roof.
    for (const vault of shell.vaults ?? []) parts.push({ name: nameOf('roof', vault.id), mesh: vaultMesh(vault), material: 'roof' })
  }
  return parts
}

export interface GlbOptions {
  /** HND-6: the parts of the plan this file leaves out, written into `asset.extras`. */
  readonly leftOut?: readonly LeftOutPart[]
  /** CNT-18: the curves it writes as flat facets and straight pieces, written beside them. */
  readonly approximations?: Approximations
  /**
   * HND-11 (lab MS-12): where the scene's zero is on the plan, when the scene was built near zero
   * from a plan far from it (`nearOrigin`). The model is then one node that holds every part,
   * moved there by its translation, and `asset.extras.gridOrigin` says so. A 32-bit point holds
   * about seven digits, so the points stay small and the offset, a JSON number, stays exact.
   */
  readonly origin?: readonly [number, number]
  /** CNT-58: the plan's north and where it is, written into `asset.extras.gridNorth`. */
  readonly north?: GlbNorth
  /** CNT-58: the sun at a moment, written as a directional light node named `sun` (`KHR_lights_punctual`). */
  readonly sun?: GlbSun
}

/** CNT-58: the north the plan states (degrees counter-clockwise from +y on the plan, null for none), which way its y runs, and its place on the earth. */
export interface GlbNorth {
  readonly north: number | null
  readonly yAxis: 'up' | 'down'
  readonly latitude?: number
  readonly longitude?: number
}

/** CNT-58: the sun: the way toward it in the file's axes (x, up, -y of the plan), a unit vector, and what it was worked out for. */
export interface GlbSun {
  readonly toward: readonly [number, number, number]
  readonly azimuth: number
  readonly elevation: number
  readonly date: string
  readonly time: string
  readonly utcOffset: number | null
}

/** CNT-58: the name of the sun's light node. */
export const GLB_SUN_NODE = 'sun'

/**
 * The sun's node: a directional light shines down its node's -Z, so the node is turned from -Z
 * onto the way the sun's rays run, away from the sun. Its intensity is in lux, as the extension
 * reads it, for a clear day's direct sun; none with the sun down.
 */
function sunNode(sun: GlbSun, light = 0): object {
  const r = [-sun.toward[0], -sun.toward[1], -sun.toward[2]]
  // The turn from (0, 0, -1) to r: its axis (0, 0, -1) × r, its half angle from 1 + (0, 0, -1) · r.
  const w = 1 - r[2]!
  const q = w <= 0 ? [1, 0, 0, 0] : [r[1]!, -r[0]!, 0, w]
  const length = Math.hypot(...q)
  const rotation = q.map((v) => Math.round((v / length) * 1e9) / 1e9 + 0)
  return {
    name: GLB_SUN_NODE,
    rotation,
    extensions: { KHR_lights_punctual: { light } },
    extras: { gridSun: { azimuth: sun.azimuth, elevation: sun.elevation, date: sun.date, time: sun.time, utcOffset: sun.utcOffset } },
  }
}

const SUN_LUX = 100000

/** The document's lights in `KHR_lights_punctual`, none when it has none. */
const lightsOf = (gltf: Record<string, unknown>): object[] =>
  ((gltf['extensions'] as { KHR_lights_punctual?: { lights?: object[] } } | undefined)?.KHR_lights_punctual?.lights ?? []).slice()

/** CNT-70: the document with its lights listed in `KHR_lights_punctual`, and the extension named as used; unchanged with none. */
function withLights(gltf: Record<string, unknown>, lights: readonly object[]): Record<string, unknown> {
  if (lights.length === 0) return gltf
  return { ...gltf, extensionsUsed: ['KHR_lights_punctual'], extensions: { KHR_lights_punctual: { lights: [...lights] } } }
}

/** The document with the sun's light, after the lights it has (CNT-70), its node a root of the scene. */
function withSun(gltf: Record<string, unknown>, sun: GlbSun | undefined): Record<string, unknown> {
  if (sun === undefined) return gltf
  const nodes = (gltf['nodes'] as object[] | undefined) ?? []
  const scenes = (gltf['scenes'] as { nodes?: number[] }[] | undefined) ?? [{}]
  const roots = scenes[0]?.nodes ?? []
  const lights = lightsOf(gltf)
  return {
    ...withLights(gltf, [...lights, { name: GLB_SUN_NODE, type: 'directional', color: [1, 1, 1], intensity: sun.elevation > 0 ? SUN_LUX : 0 }]),
    nodes: [...nodes, sunNode(sun, lights.length)],
    scenes: [{ ...scenes[0], nodes: [...roots, nodes.length] }],
  }
}

/**
 * CNT-70: a light item's point light, as `KHR_lights_punctual` reads it: its intensity in candela,
 * its output spread evenly all round (lumens over 4π), a warm white, and its output in its extras.
 */
function pointLight(name: string, light: ItemLight): object {
  return { name, type: 'point', color: LAMP_COLOUR, intensity: Math.round((light.lumens / (4 * Math.PI)) * 1e6) / 1e6, extras: { gridLumens: light.lumens } }
}

/** CNT-70: a lamp's colour, a warm white: Grid's own, so a lit model is not blue. */
const LAMP_COLOUR = [1, 0.9, 0.8]

/**
 * MOD-4: an item as a part. Where the scene says how the plan stands it, its node stands at the
 * middle of its footprint at its underside, turned as the plan turns it, and its mesh is in its own
 * frame, so a program can swap the node's mesh for a model of its own; items of one shape share one
 * mesh. A light's node stays at its point (below), and its mesh where it stood, the footprint in its extras.
 */
function itemPart(item: SceneItem, name: string, own: ItemMeshes, extras?: Readonly<Record<string, unknown>>): Part | null {
  const place = item.place
  const more = extras === undefined ? {} : { group: 'item' as const, extras }
  if (place === undefined || item.light !== undefined) {
    const mesh = itemMesh(item)
    return mesh === null ? null : { name, mesh, material: 'item', ...more, ...lit(item) }
  }
  // The item's front faces +z, as a glTF model's does: its own frame is the plan's turned half a circle, and its node the same.
  const turn = place.turn + 180
  const blocks = blocksInOwnFrame(item.blocks, { ...place, turn })
  // One mesh in its own frame for every item of the shape, made once, and shared only where the solids are the same:
  // a solid that does not turn or rise with its item (a counter's stools stand on the plan's axes) is its own.
  const variants = own.get(place.shape) ?? []
  own.set(place.shape, variants)
  let variant = variants.find((v) => sameBlocks(v.blocks, blocks))
  if (variant === undefined) {
    variant = { blocks, mesh: itemMesh({ ...item, blocks }), share: variants.length === 0 ? place.shape : `${place.shape}#${variants.length}` }
    variants.push(variant)
  }
  if (variant.mesh === null) return null
  return { name, mesh: variant.mesh, material: 'item', ...more, share: variant.share, frame: { at: { x: place.at[0], y: place.at[1], z: place.base }, turn: (turn * Math.PI) / 180 } }
}

/** MOD-4: the solids an item shape has been made as so far in a file, each in its own frame, with the key its mesh is shared under. */
type ItemMeshes = Map<string, { blocks: ItemBlock[]; mesh: Mesh | null; share: string }[]>

/** MOD-4: whether two lists of blocks are one solid, to the length below which two points are one. */
function sameBlocks(a: readonly ItemBlock[], b: readonly ItemBlock[]): boolean {
  const near = (x: number, y: number): boolean => Math.abs(x - y) <= tolerance('noLength')
  return a.length === b.length && a.every((block, i) => {
    const other = b[i]!
    return near(block.bottom, other.bottom) && near(block.top, other.top) && block.outline.length === other.outline.length &&
      block.outline.every((p, k) => near(p.x, other.outline[k]!.x) && near(p.y, other.outline[k]!.y))
  })
}

/** MOD-4: what an item's node says of where it is: its middle, its width, depth and height, its turn in degrees, how high its underside is above its room's floor (`gridAboveFloor`: a floor's own `gridElevation` is its height in the building), its kind and the library entry it came from. */
function itemExtras(item: SceneItem): Record<string, unknown> {
  const place = item.place
  if (place === undefined) return {}
  return {
    gridAt: [...place.at],
    gridSize: [place.size[0], place.size[1], place.height],
    gridTurn: place.turn,
    gridAboveFloor: place.elevation,
    gridItemKind: item.kind,
    ...(place.entry === undefined ? {} : { gridEntry: place.entry })
  }
}

/** CNT-70: a light item's part stands at its light's point, so the light its node carries shines from there. */
function lit(item: SceneItem): Pick<Part, 'light' | 'pivot'> {
  return item.light === undefined ? {} : { light: item.light, pivot: item.light.at }
}

/** The name of the node that holds the model when it is moved to where the plan's zero is. */
export const GLB_ORIGIN_NODE = 'origin'

/** VEW-64: the name of the root node of a whole building, the floors its children. */
export const GLB_BUILDING_NODE = 'building'

/** The site offset worth writing: none for (0, 0) or when none is given. */
const movedBy = (origin: readonly [number, number] | undefined): readonly [number, number] | null =>
  origin !== undefined && (origin[0] !== 0 || origin[1] !== 0) ? origin : null

/**
 * The asset block. HND-6: when the file leaves parts of the plan out, `asset.extras.gridLeftOut`
 * says so: a note in words, the count, and each part. `extras` is glTF's place for data of an
 * application's own, which every reader keeps and none acts on. JSON escapes the ids.
 */
function assetOf(leftOut: readonly LeftOutPart[], origin: readonly [number, number] | null, approximations: Approximations, holder: string = GLB_ORIGIN_NODE, north?: GlbNorth, placement?: Placement, edges: readonly string[] = []): object {
  const extras: Record<string, unknown> = {}
  // CNT-58: the plan's north and place, so a renderer can turn the model to the compass.
  if (north !== undefined) extras['gridNorth'] = north
  // VEW-97: a placed model says where its zero is and its scale; the offset note would no longer hold.
  if (placement !== undefined) extras['gridExport'] = placementExtras(placement)
  if (origin !== null && placement === undefined) {
    extras['gridOrigin'] = {
      x: origin[0],
      y: origin[1],
      // MSG-11: a file's own words are its English (`drawing.glb.origin`).
      note: english(said('drawing.glb.origin', { x: origin[0], y: origin[1], node: name(holder) }))
    }
  }
  if (leftOut.length > 0) {
    const note = [leftOutSummary(leftOut), ...leftOutLines(leftOut)]
    extras['gridLeftOut'] = { count: leftOut.length, note, parts: leftOut }
  }
  // The sides of the shell near an outside wall that keep their own colour.
  if (edges.length > 0) extras['gridEdgesLeft'] = { note: edges }
  // CNT-18: `asset.extras.gridApproximated`, the curves written as facets, beside what is left out.
  if (approximations.parts.length > 0) {
    extras['gridApproximated'] = { count: approximations.parts.length, note: approximationLines(approximations), parts: approximations.parts }
  }
  return { version: '2.0', generator: GENERATOR, extras }
}

/** The parts' meshes in one buffer, and a node for each part, in the parts' order. */
interface Written {
  readonly binary: Uint8Array
  readonly accessors: object[]
  readonly bufferViews: object[]
  readonly meshes: object[]
  readonly nodes: object[]
  /** VEW-73: the materials the parts use, in `MESH_MATERIALS` order, then CMD-55's own in theirs; a primitive's index is into these. */
  readonly materials: readonly object[]
  /** CNT-70: the lights the parts carry, in the parts' order; a node's light is an index into these. */
  readonly lights: readonly object[]
}

/** A mesh as glTF draws it: flat normals and box-projected UVs, each point once per normal it carries. */
interface FlatMesh {
  /** glTF's frame: Y up. */
  readonly positions: readonly (readonly [number, number, number])[]
  readonly normals: readonly (readonly [number, number, number])[]
  readonly uvs: readonly (readonly [number, number])[]
  readonly indices: readonly number[]
}

const UP: Vec3 = { x: 0, y: 0, z: 1 }

/** A face's unit normal in the model's frame, from its winding; up for a face of no area. */
function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z }
  const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x }
  const length = Math.hypot(n.x, n.y, n.z)
  return length > 0 && Number.isFinite(length) ? { x: n.x / length, y: n.y / length, z: n.z / length } : UP
}

/**
 * VEW-73: a point's texture coordinates on a face, in metres, projected along the axis the face's
 * normal is nearest to (box projection), in the model's frame. Seen from the side the face faces,
 * u runs to the right and v down the picture (glTF's v), so a texture stands upright on a wall and
 * is not mirrored; on a floor or roof north is up the picture. `0 - …` so no -0 is stored.
 */
export function boxUv(p: Vec3, n: Vec3): readonly [number, number] {
  const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
  if (az >= ax && az >= ay) return n.z >= 0 ? [p.x, 0 - p.y] : [0 - p.x, 0 - p.y]
  if (ax >= ay) return n.x >= 0 ? [p.y, 0 - p.z] : [0 - p.y, 0 - p.z]
  return n.y >= 0 ? [0 - p.x, 0 - p.z] : [p.x, 0 - p.z]
}

/** Z up to Y up: (x, y, z) → (x, z, -y). A rotation, so winding is kept; `0 - y` so y = 0 is not -0. */
const yUp = (p: Vec3): [number, number, number] => [p.x, p.z, 0 - p.y]

/**
 * The mesh with flat normals: each face's corners carry its normal and the UV it projects them
 * to, and a point is written once for each normal it carries, so the faces of one plane share
 * their points and an edge between two planes stays sharp.
 */
function flatMesh(mesh: Mesh, pivot?: Vec3): FlatMesh {
  const positions: [number, number, number][] = []
  const normals: [number, number, number][] = []
  const uvs: (readonly [number, number])[] = []
  const indices: number[] = []
  const seen = new Map<string, number>()
  // Normals and UVs are worked out from the points as stored, 32 bits each, so two meshes whose
  // stored points are the same give the same file, whatever their last digits were.
  const stored = mesh.points.map((p) => ({ x: Math.fround(p.x), y: Math.fround(p.y), z: Math.fround(p.z) }))
  for (const [faceIndex, face] of mesh.faces.entries()) {
    const [a, b, c] = face.map((i) => stored[i]!) as [Vec3, Vec3, Vec3]
    // a face that carries its own texture coordinates (in metres, v up) is written with them, v down as glTF has it.
    const own = mesh.uvs?.[faceIndex]
    const n = faceNormal(a, b, c)
    // Faces of one plane share their points: their normals agree to the ten-thousandth, whatever
    // the 32-bit rounding of their points gave each face.
    const key = yUp(n).map((c) => Math.round(c * 1e4)).join(',')
    for (const [corner, i] of face.entries()) {
      const given = own?.[corner]
      const at = given === undefined ? `${i}|${key}` : `${i}|${key}|${Math.fround(given[0])},${Math.fround(given[1])}`
      let k = seen.get(at)
      if (k === undefined) {
        k = positions.length
        seen.set(at, k)
        const p = stored[i]!
        // VEW-82: a part on a pivot is written from it; its texture stays where it lies in the world.
        positions.push(yUp(pivot === undefined ? p : { x: p.x - pivot.x, y: p.y - pivot.y, z: p.z - pivot.z }))
        normals.push(yUp(n))
        uvs.push(given === undefined ? boxUv(p, n) : [given[0], 0 - given[1]])
      }
      indices.push(k)
    }
  }
  return { positions, normals, uvs, indices }
}

function writeParts(parts: readonly Part[], own: readonly PlanMaterial[] = []): Written {
  // MOD-4: parts that share a mesh write it once: the first of each is written, the rest point at it.
  const shared = new Map<string, number>()
  const firstOf = parts.map((part, index) => {
    if (part.share === undefined) return index
    const key = `${part.material}\u0000${part.share}`
    const first = shared.get(key)
    if (first !== undefined) return first
    shared.set(key, index)
    return index
  })
  const flats = parts.map((part, index) => (firstOf[index] === index ? flatMesh(part.mesh, part.pivot) : null))
  // Per mesh: its positions, its normals, its UVs, then its indices. Every component is 4 bytes,
  // so every view and accessor stays 4-byte aligned with no padding in between.
  const size = flats.reduce((sum, f) => (f === null ? sum : sum + f.positions.length * (12 + 12 + 8) + f.indices.length * 4), 0)
  const binary = new Uint8Array(size)
  const view = new DataView(binary.buffer)
  // MOD-5: a face that names its own material is written in it, as a primitive of its part's mesh.
  const names = new Set(parts.flatMap((part) => [part.material, ...(part.mesh.faceMaterials ?? []).filter((m): m is string => m !== null)]))
  const used = [...MESH_MATERIALS.map((m): string => m.name), WALKABLE_MATERIAL.name, ...own.map((m) => m.name)].filter((name) => names.has(name))

  const accessors: object[] = []
  const bufferViews: object[] = []
  const meshes: object[] = []
  const nodes: object[] = []
  const lights: object[] = []
  let at = 0

  /** Writes rows of floats as one view and one accessor, the bounds when asked; returns the accessor's index. */
  const floats = (rows: readonly (readonly number[])[], type: 'VEC2' | 'VEC3', bounds: boolean): number => {
    const start = at
    const width = type === 'VEC2' ? 2 : 3
    const lo = Array<number>(width).fill(Infinity)
    const hi = Array<number>(width).fill(-Infinity)
    for (const row of rows) {
      for (const [k, value] of row.entries()) {
        // The bounds describe what is stored, which is the 32-bit value.
        const stored = Math.fround(value)
        view.setFloat32(at, stored, true)
        at += 4
        lo[k] = Math.min(lo[k]!, stored)
        hi[k] = Math.max(hi[k]!, stored)
      }
    }
    bufferViews.push({ buffer: 0, byteOffset: start, byteLength: at - start, target: ARRAY_BUFFER })
    accessors.push({ bufferView: bufferViews.length - 1, componentType: FLOAT, count: rows.length, type, ...(bounds ? { min: lo, max: hi } : {}) })
    return accessors.length - 1
  }

  /** The mesh of each part, in `meshes`: its own, or the first of those it shares one with. */
  const meshOf: number[] = []
  for (const [index, part] of parts.entries()) {
    const flat = flats[index]
    const name = part.name
    if (flat === null) {
      meshOf.push(meshOf[firstOf[index]!]!)
    } else {
      const position = floats(flat.positions, 'VEC3', true)
      const normal = floats(flat.normals, 'VEC3', false)
      const uv = floats(flat.uvs, 'VEC2', false)
      // The faces by the material they are drawn in: the part's own first, then each other in the order met.
      const own = part.mesh.faceMaterials
      const groups = new Map<string, number[]>([[part.material, []]])
      for (let f = 0; f < flat.indices.length / 3; f++) {
        const named = own?.[f]
        // A name the file holds no material for is drawn in the part's own.
        const material = named !== null && named !== undefined && used.includes(named) ? named : part.material
        const list = groups.get(material) ?? []
        groups.set(material, list)
        list.push(flat.indices[3 * f]!, flat.indices[3 * f + 1]!, flat.indices[3 * f + 2]!)
      }
      const primitives: object[] = []
      for (const [material, list] of groups) {
        if (list.length === 0) continue
        const indexStart = at
        for (const i of list) {
          view.setUint32(at, i, true)
          at += 4
        }
        bufferViews.push({ buffer: 0, byteOffset: indexStart, byteLength: at - indexStart, target: ELEMENT_ARRAY_BUFFER })
        accessors.push({ bufferView: bufferViews.length - 1, componentType: UNSIGNED_INT, count: list.length, type: 'SCALAR' })
        primitives.push({ attributes: { POSITION: position, NORMAL: normal, TEXCOORD_0: uv }, indices: accessors.length - 1, material: used.indexOf(material) })
      }
      meshes.push({ name, primitives })
      meshOf.push(meshes.length - 1)
    }
    const outdoor = part.outdoor
    const extras = part.extras ?? (outdoor === undefined ? undefined : { gridOutdoor: outdoor.kind, gridRoofed: outdoor.roofed })
    // CNT-70: a light item's node carries its point light.
    if (part.light !== undefined) lights.push(pointLight(name, part.light))
    nodes.push({
      name,
      mesh: meshOf[index],
      ...(part.pivot === undefined ? {} : { translation: yUp(part.shift === undefined ? part.pivot : { x: part.pivot.x + part.shift.x, y: part.pivot.y + part.shift.y, z: part.pivot.z + part.shift.z }) }),
      ...(part.rotation === undefined ? {} : { rotation: part.rotation }),
      // MOD-4: a part whose mesh is in its own frame is put where it stands and turned.
      ...(part.frame === undefined ? {} : { translation: yUp(part.frame.at), rotation: turnAboutUp(part.frame.turn) }),
      ...(part.light === undefined ? {} : { extensions: { KHR_lights_punctual: { light: lights.length - 1 } } }),
      ...(extras === undefined ? {} : { extras })
    })
  }
  return { binary, accessors, bufferViews, meshes, nodes, materials: used.map((name) => gltfMaterial(name, own)), lights }
}

/** The document around written parts, with `extra` nodes after the parts' and the scene's roots. */
function documentOf(asset: object, written: Written, extra: readonly object[], roots: readonly number[]): Record<string, unknown> {
  return withLights({
    asset,
    scene: 0,
    scenes: [{ nodes: roots }],
    nodes: [...written.nodes, ...extra],
    meshes: written.meshes,
    materials: written.materials,
    accessors: written.accessors,
    bufferViews: written.bufferViews,
    buffers: [{ byteLength: written.binary.byteLength }]
  }, written.lights)
}

/**
 * The scene as a GLB file.
 *
 * Pure and total: it never throws, never reads the clock or the filesystem, and
 * gives the same bytes for the same scene. Whatever the scene could not build is
 * already absent from it, so a broken plan exports the part that is sound — the
 * same graceful degradation the canvases apply.
 */
export function toGlb(scene: Scene3D, options: GlbOptions = {}): Uint8Array {
  const parts = partsOf(scene)
  const moved = movedBy(options.origin)
  const asset = assetOf(options.leftOut ?? [], moved, options.approximations ?? NO_APPROXIMATIONS, GLB_ORIGIN_NODE, options.north, undefined, edgeLines([scene]))
  if (parts.length === 0) return encodeGlb(withSun({ asset, scene: 0, scenes: [{}] }, options.sun), null)
  const written = writeParts(parts)
  const nodes = written.nodes
  // HND-11: a model built near zero is held by one node, moved to where the plan's zero is.
  // `0 - y`, as for the points, so y = 0 is not written as -0.
  const holder = moved === null ? [] : [{ name: GLB_ORIGIN_NODE, translation: [moved[0], 0, 0 - moved[1]], children: nodes.map((_, i) => i) }]
  return encodeGlb(withSun(documentOf(asset, written, holder, moved === null ? nodes.map((_, i) => i) : [nodes.length]), options.sun), written.binary)
}

export interface BuildingGlbOptions extends GlbOptions {
  /**
   * `building`: one root node (`GLB_BUILDING_NODE`) with a child node per floor, each moved up to
   * its elevation. `floor`: one floor asked for alone, its node the root, carrying its elevation.
   */
  readonly root: 'building' | 'floor'
  /** VEW-82: what the file writes for each door; `closed` when left out. */
  readonly doors?: GlbDoorMode
  /** VEW-82: whether a straight wall is one mesh or a piece per stretch between its rooms; `whole` when left out. */
  readonly walls?: GlbWallMode
  /** VEW-82: the plan's saved views, written as cameras, each a root of the scene. */
  readonly views?: readonly ViewCamera[]
  /**
   * CNT-60: the site, written as one node `site` (`GLB_SITE_NODE`), a child of the building's root:
   * the ground (null for none) and the site's blocks (`siteScene`), in the floors' own datum. A
   * file of one floor carries none.
   */
  readonly site?: { readonly ground: Pick<SceneGround, 'level' | 'tilt' | 'pieces' | 'facets'> | null; readonly blocks: readonly SiteBlock[] }
  /** CMD-55: the plan's own materials (`planMaterials`), which the storeys' surfaces name. */
  readonly materials?: readonly PlanMaterial[]
  /** MOD-5: the materials of the plan's build-up layers (`surfaceMaterials`), which the storeys' `builds` name. */
  readonly layerMaterials?: readonly PlanMaterial[]
  /** VEW-97: where the file's zero is and how big the model is (`resolvePlacement`); left out, the plan's own place and size. */
  readonly placement?: Placement
  /** VEW-107: true writes each floor's collider boxes (`glbColliders.ts`) as one more group, `colliders_<floor>`. */
  readonly colliders?: boolean
  /**
   * MOD-5: true writes a deck, a kitchen run, a rooflight and a downstand beam as themselves (their boards,
   * carcasses, glass and so on, each material a part) in place of the blocks an item has; left out, as before.
   */
  readonly detail?: boolean
}

/**
 * ARE-117: a floor's walkable floor (`walkableFloor`), for a GLB asked for it: its patches, each
 * at its level, its area and the rooms it reaches.
 */
export interface GlbWalkable {
  readonly patches: readonly WalkablePatch[]
  readonly area: number
  readonly rooms: readonly string[]
}

/** VEW-82: a floor of a building's GLB: its scene, and what its parts' extras say (`glbFacts`). */
export interface GlbStorey extends StoreyScene {
  /** MOD-5: what its faces are made of, from the plan's build-ups (`storeyBuilds`); each face is then drawn in it. */
  readonly builds?: StoreyBuilds
  readonly facts?: GlbFacts
  /** ARE-117: its walkable floor, written as `navmesh_<floor>` under `walkable_<floor>`; none when left out. */
  readonly walkable?: GlbWalkable
}

/** ARE-117: a floor's walkable floor as a part of its own, or none. */
function walkablePart(storey: GlbStorey, nameOf: (prefix: string, id: string) => string): Part[] {
  if (storey.walkable === undefined) return []
  const mesh = walkableMesh(storey.walkable.patches)
  if (mesh === null) return []
  const extras = { gridKind: 'walkable', gridFloor: storey.id, gridArea: Math.round(storey.walkable.area * 1000) / 1000, gridRooms: storey.walkable.rooms }
  return [{ name: nameOf('navmesh', storey.id), mesh, material: WALKABLE_MATERIAL.name, group: 'walkable', extras }]
}


/** VEW-82: the saved views' camera nodes, the n-th holding the n-th camera, and the cameras. */
function cameraNodes(views: readonly ViewCamera[], nameOf: (prefix: string, id: string) => string, placement?: Placement): { nodes: object[]; cameras: object[] } {
  const s = placement?.scale ?? 1
  // VEW-97: a camera stands in the plan's frame; a placed model moves and scales it with the model.
  const put = (t: readonly number[]): number[] => (placement === undefined ? [...t] : [(t[0]! - placement.at[0]) * s, (t[1]! - placement.up) * s, (t[2]! + placement.at[1]) * s])
  const cameras = views.map((view) => ({ name: view.name, type: 'perspective', perspective: { yfov: view.yfov, aspectRatio: view.aspectRatio, znear: view.znear * s } }))
  const nodes = views.map((view, k) => ({
    name: nameOf('view', view.name),
    camera: k,
    translation: put(view.translation),
    rotation: [...view.rotation],
    extras: { gridView: view.name, gridTarget: [...view.target], ...(view.room === undefined ? {} : { gridRoom: view.room }) }
  }))
  return { nodes, cameras }
}

/** CNT-60: the name of the site's node. */
export const GLB_SITE_NODE = 'site'

/** CNT-60: the site's parts: its ground, then its blocks, each thing's blocks of one material together. */
function siteParts(site: NonNullable<BuildingGlbOptions['site']>, nameOf: (prefix: string, id: string) => string): Part[] {
  const parts: Part[] = []
  const ground = site.ground === null ? null : groundMesh(site.ground)
  if (ground !== null) parts.push({ name: nameOf('ground', 'site'), mesh: ground, material: 'ground' })
  const groups = new Map<string, SiteBlock[]>()
  for (const block of site.blocks) {
    const key = `${block.kind}\u0000${block.id}`
    groups.set(key, [...(groups.get(key) ?? []), block])
  }
  for (const blocks of groups.values()) {
    const mesh = siteMesh(blocks)
    if (mesh) parts.push({ name: nameOf(blocks[0]!.kind, blocks[0]!.id), mesh, material: siteMaterial(blocks[0]!.kind) })
  }
  return parts
}

/** A translation, or none when it moves nothing. `0 - y`, as for the points, so y = 0 is not -0. */
function translation(x: number, up: number, y: number): { translation?: number[] } {
  return x === 0 && up === 0 && y === 0 ? {} : { translation: [x, up, 0 - y] }
}

/**
 * VEW-64: floors stacked into one GLB. Each floor is a node named by its floor id, moved up to its
 * elevation, that holds its parts, with `extras.gridFloor` and `extras.gridElevation`; the floors
 * are the children of one root (`building`), which carries the site offset (HND-11) when there is
 * one. With `root: 'floor'` a single floor is the root itself, carrying the offset and its
 * elevation, so a file of one floor lands where that floor stands in the building.
 *
 * VEW-82: under each floor's node its parts are grouped by kind (`walls_ground`, `doors_ground` ...,
 * `GROUPS`), each group with `gridFloor` and `gridKind`, and every part's node carries its extras
 * (`extrasOf`). A swinging leaf is a node on its hinge; `doors` and `walls` choose what a door and
 * a straight wall are written as, and each saved view is a camera, a root of the scene.
 *
 * Pure and total, as `toGlb`: the same storeys give the same bytes.
 */
export function toBuildingGlb(storeys: readonly GlbStorey[], options: BuildingGlbOptions): Uint8Array {
  const nameOf = makeNamer()
  const ask = { doors: options.doors ?? 'closed', walls: options.walls ?? 'whole', itemMeshes: new Map() as ItemMeshes, ...(options.detail === true ? { detail: true } : {}) } as const
  const perFloor = storeys.map((storey) => {
    const faces = storey.builds === undefined ? {} : { builds: { storey: storey.builds, name: (surface: FaceSurface | null) => surfaceName(surface, options.layerMaterials ?? [], options.materials ?? []) } }
    const own = gamePartsOf(storey.scene, nameOf, { ...ask, ...faces, floor: storey.id, surfaces: storey.surfaces ?? NO_SURFACES, ...(storey.facts === undefined ? {} : { facts: storey.facts }) })
    return { ...own, parts: [...own.parts, ...walkablePart(storey, nameOf)] }
  })
  const asOne = options.root === 'floor' && storeys.length === 1
  const ofSite = options.site === undefined || asOne ? [] : siteParts(options.site, nameOf)
  const parts = [...perFloor.flatMap((floor) => floor.parts), ...ofSite]
  const moved = movedBy(options.origin)
  const holderName = asOne ? storeys[0]!.id : GLB_BUILDING_NODE
  const asset = assetOf(options.leftOut ?? [], moved, options.approximations ?? NO_APPROXIMATIONS, holderName, options.north, options.placement, edgeLines(storeys.map((storey) => storey.scene)))
  const views = cameraNodes(options.views ?? [], nameOf, options.placement)
  const withViews = (gltf: Record<string, unknown>, first: number): Record<string, unknown> => {
    if (views.nodes.length === 0) return gltf
    const scenes = gltf['scenes'] as { nodes?: number[] }[]
    const roots = scenes[0]?.nodes ?? []
    return {
      ...gltf,
      scenes: [{ ...scenes[0], nodes: [...roots, ...views.nodes.map((_, k) => first + k)] }],
      nodes: [...((gltf['nodes'] as object[] | undefined) ?? []), ...views.nodes],
      cameras: views.cameras
    }
  }
  if (parts.length === 0) {
    return encodeGlb(withSun(withViews({ asset, scene: 0, scenes: [{}] }, 0), options.sun), null)
  }
  const written = writeParts(parts, [...(options.materials ?? []), ...(options.layerMaterials ?? [])])
  const [ox, oy] = moved ?? [0, 0]

  // After the parts' nodes: each floor's door markers, then its groups, then the floors, the site, the root.
  const extra: object[] = []
  const at = (): number => written.nodes.length + extra.length
  const groupsOf: number[][] = []
  let first = 0
  for (const [k, storey] of storeys.entries()) {
    const { parts: own, markers } = perFloor[k]!
    const markerAt = new Map<Marker, number>()
    for (const marker of markers) {
      markerAt.set(marker, at())
      extra.push({ name: marker.name, translation: yUp(marker.at), rotation: turnAboutUp(marker.turn), extras: marker.extras })
    }
    const groups: number[] = []
    for (const [kind, word] of GROUPS) {
      const children = [
        ...own.flatMap((part, i) => (part.group === kind ? [first + i] : [])),
        ...(kind === 'door' ? markers.map((marker) => markerAt.get(marker)!) : [])
      ]
      if (children.length === 0) continue
      groups.push(at())
      extra.push({ name: nameOf(word, storey.id), children, extras: { gridFloor: storey.id, gridKind: kind } })
    }
    // VEW-107: the floor's collider boxes, a group of their own after its kinds', when asked.
    const boxes = options.colliders === true ? colliderNodes(colliderBoxes(storey.scene, { ...ask, floor: storey.id, ...(storey.facts === undefined ? {} : { facts: storey.facts }) }), nameOf) : []
    if (boxes.length > 0) {
      const from = at()
      extra.push(...boxes)
      groups.push(at())
      extra.push({ name: nameOf('colliders', storey.id), children: boxes.map((_, i) => from + i), extras: { gridFloor: storey.id, gridKind: 'collider' } })
    }
    groupsOf.push(groups)
    first += own.length
  }
  // VEW-97: the root (a floor alone is its own root) is moved so the asked point is zero, and scaled.
  const put = options.placement
  const s = put?.scale ?? 1
  const placed = (x: number, up: number, y: number): { translation?: number[]; scale?: number[] } =>
    put === undefined ? translation(x, up, y) : { ...translation((x - put.at[0]) * s, (up - put.up) * s, (y - put.at[1]) * s), ...(s === 1 ? {} : { scale: [s, s, s] }) }
  const floorAt: number[] = []
  for (const [k, storey] of storeys.entries()) {
    const lift = asOne ? placed(ox, storey.elevation, oy) : translation(0, storey.elevation, 0)
    const children = groupsOf[k]!
    floorAt.push(at())
    extra.push({
      name: storey.id,
      ...lift,
      ...(children.length === 0 ? {} : { children }),
      extras: { gridFloor: storey.id, gridElevation: storey.elevation, ...(asOne && put !== undefined ? { gridExport: placementExtras(put) } : {}) }
    })
  }
  if (asOne) return encodeGlb(withSun(withViews(documentOf(asset, written, extra, [floorAt[0]!]), at()), options.sun), written.binary)
  // CNT-60: the site's parts, after every floor's, held by one node at the datum.
  const siteFrom = written.nodes.length - ofSite.length
  const siteAt: number[] = []
  if (ofSite.length > 0) {
    siteAt.push(at())
    extra.push({ name: GLB_SITE_NODE, children: ofSite.map((_, i) => siteFrom + i) })
  }
  const rootAt = at()
  extra.push({ name: GLB_BUILDING_NODE, ...placed(ox, 0, oy), children: [...floorAt, ...siteAt], ...(put === undefined ? {} : { extras: { gridExport: placementExtras(put) } }) })
  return encodeGlb(withSun(withViews(documentOf(asset, written, extra, [rootAt]), at()), options.sun), written.binary)
}
