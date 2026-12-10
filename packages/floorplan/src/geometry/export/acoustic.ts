/**
 * VEW-125: an OBJ grouped by surface class, for acoustic and render tools.
 *
 * The plain OBJ (`toBuildingObj`) names each part by what it is in the plan, in the plan's order.
 * An acoustic program or a renderer wants the surfaces by what they are as surfaces, so it can give
 * every floor, riser, wall and ceiling its absorption or its shader in one step. This writes the
 * same parts, from the same scenes and meshes, class by class (`SURFACE_CLASSES`), each part an
 * `o` with its class as its group (`g`) and its material from the plan (`usemtl`):
 *
 * - `floor`: each room's floor, its top only; `riser`: the band round a raised or sunk room's
 *   floor (LVL-7), so the tiers of a raked hall come out as steps. Both in the room's floor finish.
 * - `wall`: each wall, a closed solid in its type's material, and each finished wall face's lining
 *   in its finish; `ceiling`: each room's ceiling in its ceiling finish.
 * - `seating`: the seats and pews, each as its blocks (`seats: 'blocks'`), or one closed volume per
 *   block of seats (`seats: 'volumes'`, `seatingBlocks`), as an acoustic model takes an audience.
 * - `opening` (doors' and windows' frames, leaves and glass), `stair`, `column`, `furniture` (every
 *   other item) and `structure` (the slab, the roof and the parapet), so each is hidden at once.
 *
 * Each class is written floor by floor, lowest first, each floor's run after its
 * `# grid-floor "<id>" elevation=<metres>` comment, at its height in the building, as the plain
 * OBJ stacks them. The header says the profile and how many objects each class holds. The same
 * scenes give the same text every time. Pure: scenes in, text out.
 */

import type { Vec2 } from '../vec2'
import type { SceneItem } from '../scene3d'
import { convexHull } from '../polygons'
import { tolerance, limit } from '../tolerances'
import { english, said } from '../../messages/say'
import { OPENING_PART_KINDS, columnMesh, drawnPieces, floorMesh, itemMesh, makeNamer, materialOf, openingPartMesh, shellMesh, stairMesh, wallMesh, type Mesh } from './mesh'
import { NO_SURFACES, floorMaterial, openingPartMaterial, wallMaterial } from './surfaces'
import { headerOf, num, objComment, wallMaterialOf, type ObjOptions, type StoreyScene } from './obj'

/** The classes, in the order the file writes them. */
export const SURFACE_CLASSES = ['floor', 'riser', 'wall', 'ceiling', 'seating', 'opening', 'stair', 'column', 'furniture', 'structure'] as const
export type SurfaceClass = (typeof SURFACE_CLASSES)[number]

/** What an OBJ is written as: by part, as the plan names them (the plain OBJ), or by surface class. */
export const OBJ_PROFILES = ['parts', 'acoustic'] as const
export type ObjProfile = (typeof OBJ_PROFILES)[number]

/** What the seats are in an OBJ by class: each seat its blocks, or one volume per block of seats. */
export const SEATING_MODES = ['blocks', 'volumes'] as const
export type SeatingMode = (typeof SEATING_MODES)[number]

/** The item kinds an audience sits on, written as `seating`; every other item is `furniture`. */
export const SEATING_KINDS: readonly string[] = ['seat', 'pew']

/** The material the seating is drawn in, written into the materials file beside the OBJ. */
export const ACOUSTIC_MATERIALS = [{ name: 'seating', colour: [0.55, 0.18, 0.2] as const, opacity: 1 }] as const

export interface AcousticObjOptions extends ObjOptions {
  /** The seats as their blocks, or one volume per block of seats; `blocks` when left out. */
  readonly seats?: SeatingMode
}

/** One part of the file before it is written: its class, its name's prefix and id, its material and mesh. */
interface ClassedPart {
  readonly cls: SurfaceClass
  readonly prefix: string
  readonly id: string
  readonly material: string
  readonly mesh: Mesh
  /** A comment written before it. */
  readonly note?: string
}

/** A block of seats: the seats in it, in id order, and its volume. */
export interface SeatingBlock {
  readonly seats: readonly string[]
  /** The block's outline, counter-clockwise: the convex hull of its seats' footprints. */
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
}

/** Distance from a point to a segment. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const t = length2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Whether a point lies inside a convex outline, counter-clockwise, or on its edge. */
function insideConvex(p: Vec2, ring: readonly Vec2[]): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < 0) return false
  }
  return ring.length >= 3
}

/** The gap between two convex footprints: 0 when one holds a corner of the other. */
function gapBetween(a: readonly Vec2[], b: readonly Vec2[]): number {
  if (a.some((p) => insideConvex(p, b)) || b.some((p) => insideConvex(p, a))) return 0
  let least = Infinity
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const p of from) for (let i = 0; i < to.length; i++) least = Math.min(least, toSegment(p, to[i]!, to[(i + 1) % to.length]!))
  }
  return least
}

/**
 * The blocks of seats in one scene: the seats (`SEATING_KINDS`) whose footprints stand nearer than
 * `seatBlockGap` at one level, joined as far as they reach, so the aisles part the blocks. Each
 * block's volume runs from its seats' lowest underside to their highest top over the convex hull
 * of their footprints. Blocks in the order of their first seat's id.
 */
export function seatingBlocks(items: readonly SceneItem[]): SeatingBlock[] {
  const seats = items
    .filter((item) => SEATING_KINDS.includes(item.kind) && item.blocks.length > 0)
    .map((item) => {
      const footprint = convexHull(item.blocks.flatMap((block) => block.outline))
      const middle = footprint.reduce((sum, p) => ({ x: sum.x + p.x / footprint.length, y: sum.y + p.y / footprint.length }), { x: 0, y: 0 })
      const reach = Math.max(0, ...footprint.map((p) => Math.hypot(p.x - middle.x, p.y - middle.y)))
      return { id: item.id, footprint, middle, reach, bottom: Math.min(...item.blocks.map((b) => b.bottom)), top: Math.max(...item.blocks.map((b) => b.top)) }
    })
    .filter((seat) => seat.footprint.length >= 3)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  if (seats.length === 0) return []

  const gap = limit('seatBlockGap')
  const level = tolerance('gap')
  // A grid of cells as wide as two seats can stand apart, middle to middle, and still be one block.
  const cell = 2 * Math.max(...seats.map((seat) => seat.reach)) + gap
  const key = (i: number, j: number): string => `${i},${j}`
  const cells = new Map<string, number[]>()
  const at = seats.map((seat) => [Math.floor(seat.middle.x / cell), Math.floor(seat.middle.y / cell)] as const)
  at.forEach(([i, j], n) => cells.set(key(i, j), [...(cells.get(key(i, j)) ?? []), n]))

  const parent = seats.map((_, n) => n)
  const root = (n: number): number => {
    while (parent[n] !== n) {
      parent[n] = parent[parent[n]!]!
      n = parent[n]!
    }
    return n
  }
  seats.forEach((seat, n) => {
    const [i, j] = at[n]!
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const m of cells.get(key(i + di, j + dj)) ?? []) {
          if (m <= n) continue
          const other = seats[m]!
          if (Math.abs(other.bottom - seat.bottom) > level) continue
          if (gapBetween(seat.footprint, other.footprint) < gap) parent[root(m)] = root(n)
        }
      }
    }
  })

  const groups = new Map<number, number[]>()
  seats.forEach((_, n) => groups.set(root(n), [...(groups.get(root(n)) ?? []), n]))
  return [...groups.values()].map((members) => {
    const own = members.map((n) => seats[n]!)
    return {
      seats: own.map((seat) => seat.id),
      outline: convexHull(own.flatMap((seat) => seat.footprint)),
      bottom: Math.min(...own.map((seat) => seat.bottom)),
      top: Math.max(...own.map((seat) => seat.top))
    }
  })
}

/** A block of seats as one closed solid: its outline from its bottom to its top. */
function blockMesh(block: SeatingBlock): Mesh | null {
  return itemMesh({ id: block.seats[0]!, kind: 'seat', blocks: [{ outline: block.outline, bottom: block.bottom, top: block.top }] })
}

/** One floor's parts, each with its class, in the order the plain OBJ walks them. */
function classedParts(storey: StoreyScene, seats: SeatingMode): ClassedPart[] {
  const { scene } = storey
  const surfaces = storey.surfaces ?? NO_SURFACES
  const parts: ClassedPart[] = []
  const add = (cls: SurfaceClass, prefix: string, id: string, mesh: Mesh | null, material: string = materialOf(prefix), note?: string): void => {
    if (mesh !== null) parts.push({ cls, prefix, id, material, mesh, ...(note === undefined ? {} : { note }) })
  }
  for (const wall of scene.walls) add('wall', 'wall', wall.id, wallMesh(wall), wallMaterial(wall, surfaces))
  // MOD-3: a solid railing is no wall of the scene, and keeps its place among the walls here. A rail and a
  // balustrade stop no sound worth a surface; a glass wall stays a block in this file.
  for (const piece of drawnPieces(scene, wallMaterialOf(scene, surfaces))) if (piece.prefix === 'guardsolid') add('wall', piece.prefix, piece.id, piece.mesh, piece.material)
  for (const slab of scene.slabs) {
    const material = floorMaterial(slab.roomId, surfaces)
    // CNT-7 (C26): an outdoor space's floor says so, as the plain OBJ does.
    const note = slab.outdoor === undefined ? undefined : `grid-outdoor ${slab.outdoor.kind} roofed=${slab.outdoor.roofed}`
    add('floor', 'floor', slab.roomId, floorMesh(slab, 'top'), material, note)
    add('riser', 'riser', slab.roomId, floorMesh(slab, 'sides'), material)
  }
  for (const lining of surfaces.linings) add('wall', 'lining', lining.room, lining.mesh, lining.material)
  for (const ceiling of surfaces.ceilings) add('ceiling', 'ceiling', ceiling.room, ceiling.mesh, ceiling.material)
  for (const stair of scene.stairs) add('stair', 'stair', stair.id, stairMesh(stair))
  for (const column of scene.columns ?? []) add('column', 'column', column.id, columnMesh(column))
  const items = scene.items ?? []
  for (const item of items) {
    const seat = SEATING_KINDS.includes(item.kind)
    if (seat && seats === 'volumes') continue
    add(seat ? 'seating' : 'furniture', 'item', item.id, itemMesh(item), seat ? 'seating' : 'item')
  }
  if (seats === 'volumes') {
    for (const block of seatingBlocks(items)) add('seating', 'seating', block.seats[0]!, blockMesh(block), 'seating', `grid-seating-block seats=${block.seats.length} first=${JSON.stringify(block.seats[0])}`)
  }
  for (const opening of scene.openings) for (const part of OPENING_PART_KINDS) add('opening', part, opening.id, openingPartMesh(opening, part), openingPartMaterial(opening, part, surfaces))
  const shell = scene.shell
  if (shell !== null) {
    add('structure', 'slab', shell.floor, shellMesh(shell.slab))
    if (shell.roof) add('structure', 'roof', shell.floor, shellMesh([shell.roof]))
    if (shell.parapet) add('structure', 'parapet', shell.floor, shellMesh([shell.parapet]))
  }
  return parts
}

/**
 * The floors stacked into one OBJ grouped by surface class: each class's parts, floor by floor, an
 * `o` each with its class as its group and its material. Never throws: what the scenes could not
 * build is already absent from them.
 */
export function toAcousticObj(storeys: readonly StoreyScene[], options: AcousticObjOptions = {}): string {
  const seats = options.seats ?? 'blocks'
  const byFloor = storeys.map((storey) => ({ storey, parts: classedParts(storey, seats) }))
  const counts = SURFACE_CLASSES.map((cls) => `${cls}=${byFloor.reduce((sum, floor) => sum + floor.parts.filter((part) => part.cls === cls).length, 0)}`)
  const lines = headerOf(options)
  // MSG-11: a file's own words are the English of their keys.
  lines.push(objComment(english(said('drawing.obj.stacked'))), objComment(english(said('drawing.obj.classes'))))
  lines.push(`# grid-profile acoustic seats=${seats}`, `# grid-classes ${counts.join(' ')}`)
  const nameOf = makeNamer()
  let offset = 0
  for (const cls of SURFACE_CLASSES) {
    for (const { storey, parts } of byFloor) {
      const own = parts.filter((part) => part.cls === cls)
      if (own.length === 0) continue
      lines.push(objComment(`grid-floor ${JSON.stringify(storey.id)} elevation=${num(storey.elevation)}`))
      for (const part of own) {
        if (part.note !== undefined) lines.push(objComment(part.note))
        lines.push(`o ${nameOf(part.prefix, part.id)}`, `g ${cls}`, `usemtl ${part.material}`)
        for (const p of part.mesh.points) lines.push(`v ${num(p.x)} ${num(p.y)} ${num(p.z + storey.elevation)}`)
        // OBJ indices are 1-based and global across the whole file.
        for (const [a, b, c] of part.mesh.faces) lines.push(`f ${offset + a + 1} ${offset + b + 1} ${offset + c + 1}`)
        offset += part.mesh.points.length
      }
    }
  }
  return `${lines.join('\n')}\n`
}
