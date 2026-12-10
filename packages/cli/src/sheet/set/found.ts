/**
 * SHT-70: what the types and the details sheets find in a plan, apart from how they draw it: the
 * types the plan's parts take (`planTypeEntries`) and the places its parts meet
 * (`planJunctions`). Kept free of the drawing so `grid ci` can ask whether the set will hold a
 * sheet of either without loading the sheets. Pure.
 */
import {
  buildUpMaterial,
  buildUpTotal,
  floorOf,
  floorRoofShape,
  indexPlan,
  limit,
  planBuildUps,
  planFloors,
  planOpeningSetAt,
  planWallTypes,
  SLAB_THICKNESS,
  wallBuildUp,
  wallExposure,
  wallTypeHatchMaterial,
  wallTypeOf,
} from '@ongrid/floorplan/geometry'
import type { BuildUp, BuildUpLayer, FloorPlan, Opening, Wall, WallType } from '@ongrid/floorplan/types/floorplan'

// ---------------------------------------------------------------------------------------------
// The types the plan's parts take

export type TypeGroup = 'walls' | 'floors' | 'roofs'

/** One type as the sheet draws it. */
export interface TypeEntry {
  readonly group: TypeGroup
  /** Whether it is a named wall type (C24) or a build-up (C35). */
  readonly source: 'type' | 'buildUp'
  /** The wall type's or the build-up's id. */
  readonly id: string
  readonly name: string
  /** Its layers in order: a wall's from its outside face in, a slab's and a roof's from the top down. */
  readonly layers: readonly BuildUpLayer[]
  readonly total: number
  /** A wall's material the plans hatch it with, or null when they hatch it with none. */
  readonly hatched: string | null
  /** The wall types a build-up is the build-up of, by name. */
  readonly types: readonly string[]
  /** The floors whose slab or roof takes it, by name. */
  readonly floors: readonly string[]
}

/** The wall types the walls take, then the build-ups walls name as their own, the slabs' and the roofs', each once, in the plan's order. */
export function planTypeEntries(plan: FloorPlan): TypeEntry[] {
  const buildUps = planBuildUps(plan)
  const types = planWallTypes(plan)
  const walls = plan.walls.filter((wall) => wall.virtual !== true && wall.phase !== 'demolished')
  const taken = new Set(walls.flatMap((wall) => {
    const type = wallTypeOf(plan, wall)
    return type === null ? [] : [type.id]
  }))
  const out: TypeEntry[] = []
  const layersOf = (type: WallType): BuildUp['layers'] | null => {
    const buildUp = type.buildUp === undefined ? undefined : buildUps.get(type.buildUp)
    if (buildUp !== undefined) return buildUp.layers
    const thickness = type.thickness ?? walls.find((wall) => wallTypeOf(plan, wall)?.id === type.id)?.thickness
    return thickness === undefined || !(thickness > 0) ? null : [{ material: type.material ?? type.name, thickness }]
  }
  for (const type of types.values()) {
    if (!taken.has(type.id)) continue
    const layers = layersOf(type)
    if (layers === null) continue
    out.push({ group: 'walls', source: 'type', id: type.id, name: type.name, layers, total: layers.reduce((sum, l) => sum + l.thickness, 0), hatched: wallTypeHatchMaterial(plan, type), types: [], floors: [] })
  }
  const floors = planFloors(plan)
  const own = new Set(walls.flatMap((wall) => (wall.buildUp === undefined ? [] : [wall.buildUp])))
  const named = (field: 'slabBuildUp' | 'roofBuildUp', id: string): string[] => floors.filter((floor) => floor[field] === id).map((floor) => floor.name ?? floor.id)
  for (const buildUp of buildUps.values()) {
    const ofTypes = [...types.values()].filter((type) => type.buildUp === buildUp.id && taken.has(type.id)).map((type) => type.name)
    const entry = { source: 'buildUp' as const, id: buildUp.id, name: buildUp.name, layers: buildUp.layers, total: buildUpTotal(buildUp), types: ofTypes }
    if (own.has(buildUp.id)) out.push({ ...entry, group: 'walls', hatched: buildUpMaterial(buildUp), floors: [] })
    const slabs = named('slabBuildUp', buildUp.id)
    if (slabs.length > 0) out.push({ ...entry, group: 'floors', hatched: null, floors: slabs })
    const roofs = named('roofBuildUp', buildUp.id)
    if (roofs.length > 0) out.push({ ...entry, group: 'roofs', hatched: null, floors: roofs })
  }
  const order: Readonly<Record<TypeGroup, number>> = { walls: 0, floors: 1, roofs: 2 }
  return out.sort((a, b) => order[a.group] - order[b.group])
}

// ---------------------------------------------------------------------------------------------
// The places the plan's parts meet

export const DETAIL_KINDS = ['wall-base', 'eaves', 'window-head', 'window-sill', 'threshold'] as const
export type DetailKind = (typeof DETAIL_KINDS)[number]

/** A place the plan's parts meet, as the details draw it. */
export interface DetailJunction {
  readonly kind: DetailKind
  /** The outside wall's build-up. */
  readonly wall: BuildUp
  /** What it meets: the slab's build-up under a base or a threshold, the roof's over the eaves; null for a slab that states none. */
  readonly meets: BuildUp | null
  /** The slab's own thickness, in metres, for a base or a threshold on a slab with no build-up. */
  readonly slab: number
  /** The floors it is found on, by id, and the walls, by id, in the plan's order. */
  readonly floors: readonly string[]
  readonly walls: readonly string[]
  /** A head's, a sill's or a threshold's frame: metres from the wall's outside face to the frame, and its depth. */
  readonly frame?: { readonly from: number; readonly depth: number }
  /** The eaves' roof: its pitch in degrees (0 flat) and how far it runs past the wall's outside face, in metres. */
  readonly pitch?: number
  readonly overhang?: number
}

/** The most a roof states it runs past its walls on any side, in metres. */
function overhangOf(roof: NonNullable<FloorPlan['floors']>[number]['roof']): number {
  const stated = roof?.overhang
  if (stated === undefined) return 0
  if (typeof stated === 'number') return Math.max(0, stated)
  return Math.max(0, ...[stated.north, stated.east, stated.south, stated.west].filter((v): v is number => typeof v === 'number' && Number.isFinite(v)))
}

/** Where a door's or window's frame stands across its wall: from the outside face, and how deep. */
function frameOf(plan: FloorPlan, opening: Opening, wall: Wall, total: number): { from: number; depth: number } {
  const set = planOpeningSetAt(plan, opening, wall)
  const scale = wall.thickness > 0 ? total / wall.thickness : 1
  if (set === null) {
    // As the plan draws it: a door's frame through the whole wall, a window's in its middle.
    if (opening.type === 'door') return { from: 0, depth: total }
    const depth = Math.min(limit('frameDepth'), total)
    return { from: (total - depth) / 2, depth }
  }
  const fromOutside = set.outside === 'left' ? wall.thickness / 2 - set.centre - set.depth / 2 : wall.thickness / 2 + set.centre - set.depth / 2
  const depth = Math.min(set.depth, total)
  return { from: Math.max(0, Math.min(total - depth, fromOutside * scale)), depth }
}

/** The plan's junctions: each kind once a pair of build-ups, in the kinds' order, then the plan's. */
export function planJunctions(plan: FloorPlan): DetailJunction[] {
  const floors = planFloors(plan)
  if (floors.length === 0) return []
  const lowest = floors.reduce((a, b) => (b.level < a.level ? b : a))
  const buildUps = planBuildUps(plan)
  const index = indexPlan(plan)
  const found = new Map<string, { junction: DetailJunction; floors: string[]; walls: string[] }>()
  const add = (key: string, junction: Omit<DetailJunction, 'floors' | 'walls'>, floor: string, wall: string): void => {
    const seen = found.get(key) ?? { junction: { ...junction, floors: [], walls: [] }, floors: [], walls: [] }
    if (!seen.floors.includes(floor)) seen.floors.push(floor)
    if (!seen.walls.includes(wall)) seen.walls.push(wall)
    found.set(key, seen)
  }
  const slabOf = (floorId: string): { meets: BuildUp | null; slab: number } => {
    const floor = floors.find((f) => f.id === floorId)
    const meets = floor?.slabBuildUp === undefined ? null : buildUps.get(floor.slabBuildUp) ?? null
    const stated = floor?.slab
    return { meets, slab: stated !== undefined && Number.isFinite(stated) && stated > 0 ? stated : SLAB_THICKNESS }
  }
  for (const wall of plan.walls) {
    if (wall.virtual === true || wall.phase === 'demolished') continue
    const made = wallBuildUp(plan, wall)
    if (made === null || !(buildUpTotal(made) > 0)) continue
    if (wallExposure(index, wall.id) !== 'exterior') continue
    const floorId = floorOf(wall)
    const floor = floors.find((f) => f.id === floorId)
    const total = buildUpTotal(made)
    if (floorId === lowest.id) {
      const slab = slabOf(floorId)
      add(`wall-base|${made.id}|${slab.meets?.id ?? ''}`, { kind: 'wall-base', wall: made, ...slab }, floorId, wall.id)
    }
    const roof = floor?.roofBuildUp === undefined ? undefined : buildUps.get(floor.roofBuildUp)
    if (roof !== undefined) {
      const shape = floorRoofShape(plan, floorId)
      add(`eaves|${made.id}|${roof.id}`, { kind: 'eaves', wall: made, meets: roof, slab: 0, pitch: shape?.pitch ?? 0, overhang: overhangOf(floor?.roof) }, floorId, wall.id)
    }
    for (const opening of plan.openings) {
      if (opening.wall !== wall.id || opening.phase === 'demolished') continue
      if (opening.type === 'window') {
        const frame = frameOf(plan, opening, wall, total)
        add(`window-head|${made.id}`, { kind: 'window-head', wall: made, meets: null, slab: 0, frame }, floorId, wall.id)
        add(`window-sill|${made.id}`, { kind: 'window-sill', wall: made, meets: null, slab: 0, frame }, floorId, wall.id)
      } else if (opening.type === 'door') {
        const slab = slabOf(floorId)
        add(`threshold|${made.id}|${slab.meets?.id ?? ''}`, { kind: 'threshold', wall: made, ...slab, frame: frameOf(plan, opening, wall, total) }, floorId, wall.id)
      }
    }
  }
  const order = (kind: DetailKind): number => DETAIL_KINDS.indexOf(kind)
  return [...found.values()]
    .map((one) => ({ ...one.junction, floors: one.floors, walls: one.walls }))
    .sort((a, b) => order(a.kind) - order(b.kind))
}
