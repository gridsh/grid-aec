/**
 * SHT-65 (C35): the take-off of the build-ups a plan states. Each build-up is measured over the
 * parts that take it, as the named wall types are (`wallTypeRuns`): a wall's face on one side less
 * its openings, under the roof its floor states; a slab as built (`envelopeTakeoff`); a roof on its
 * slope. Each layer's volume is that area times the layer's own thickness, so the take-off uses the
 * build-up's thicknesses whatever thickness the part is drawn at (the check says when they differ).
 */
import { buildUpTotal, curveFault, planBuildUps, wallAxis, wallBuildUp, wallLength } from '@ongrid/floorplan/geometry'
import type { BuildUpLayer } from '@ongrid/floorplan/types/floorplan'
import { english, joined, name, num, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Survey } from './survey'
import { wallFaceCut, type EnvelopeTakeoff } from './takeoff'
import { areaText, lengthText } from './units'

export interface BuildUpLayerRun {
  readonly material: string
  readonly kind: NonNullable<BuildUpLayer['kind']>
  /** Metres, as the build-up states it. */
  readonly thickness: number
  /** Cubic metres: the build-up's area times the thickness. */
  readonly volume: number
}

export interface BuildUpRun {
  readonly buildUp: string
  readonly name: string
  /** Metres: every layer's thickness. */
  readonly total: number
  /** The walls that take it, by id. */
  readonly walls: readonly string[]
  /** The floors whose slab, and whose roof, take it. */
  readonly slabFloors: readonly string[]
  readonly roofFloors: readonly string[]
  /** Square metres: the walls' faces, the slabs and the roofs that take it. */
  readonly area: number
  readonly layers: readonly BuildUpLayerRun[]
}

/** How the build-ups are measured, in Grid's words. */
export const buildUpRule = (): string => english(said('takeoff.rule.buildUps'))

/** Each build-up the plan holds, in its order, over the parts on the floors given that take it. */
export function buildUpRuns(survey: Survey, envelope: EnvelopeTakeoff, floors?: readonly string[]): BuildUpRun[] {
  const plan = survey.plan
  const byId = planBuildUps(plan)
  if (byId.size === 0) return []
  const onFloor = (floor: string): boolean => floors === undefined || floors.includes(floor)
  const wallFloor = new Map(survey.facts.floors.flatMap((f) => f.walls.map((w) => [w.id, f.id] as const)))
  const holes = new Map<string, number>()
  for (const o of plan.openings) {
    const wall = plan.walls.find((w) => w.id === o.wall)
    const height = wall === undefined ? o.height : Math.max(0, Math.min(o.sill + o.height, wall.height) - o.sill)
    holes.set(o.wall, (holes.get(o.wall) ?? 0) + o.width * height)
  }
  const runs = new Map<string, { walls: string[]; slabFloors: string[]; roofFloors: string[]; area: number }>()
  const runOf = (id: string) => {
    const run = runs.get(id) ?? { walls: [], slabFloors: [], roofFloors: [], area: 0 }
    runs.set(id, run)
    return run
  }
  for (const wall of plan.walls) {
    if (wall.virtual === true || !wallFloor.has(wall.id) || !onFloor(wallFloor.get(wall.id)!)) continue
    const buildUp = wallBuildUp(plan, wall)
    if (buildUp === null) continue
    const length = wall.arc !== undefined ? (curveFault(wall) === null ? wallLength(wall) : 0) : wallAxis(wall).length
    const face = wall.arc !== undefined ? length * wall.height : wallFaceCut(plan, wall, 0, length).face
    const run = runOf(buildUp.id)
    run.walls.push(wall.id)
    run.area += Math.max(0, face - (holes.get(wall.id) ?? 0))
  }
  const floorsById = new Map((plan.floors ?? []).map((f) => [f.id, f] as const))
  for (const line of envelope.floors) {
    const floor = floorsById.get(line.floor)
    if (floor === undefined || !onFloor(line.floor)) continue
    if (line.slab !== null && floor.slabBuildUp !== undefined && byId.has(floor.slabBuildUp)) {
      const run = runOf(floor.slabBuildUp)
      run.slabFloors.push(line.floor)
      run.area += line.slab.area
    }
    if (line.roof !== null && floor.roofBuildUp !== undefined && byId.has(floor.roofBuildUp)) {
      const run = runOf(floor.roofBuildUp)
      run.roofFloors.push(line.floor)
      run.area += line.roof.slopeArea
    }
  }
  return [...byId.values()].map((buildUp) => {
    const run = runs.get(buildUp.id) ?? { walls: [], slabFloors: [], roofFloors: [], area: 0 }
    return {
      buildUp: buildUp.id,
      name: buildUp.name,
      total: buildUpTotal(buildUp),
      ...run,
      layers: buildUp.layers.map((layer) => ({ material: layer.material, kind: layer.kind ?? 'solid', thickness: layer.thickness, volume: run.area * layer.thickness })),
    }
  })
}

/** The take-off's lines for the build-ups, in English. */
export function buildUpLines(runs: readonly BuildUpRun[], units: Display): string[] {
  if (runs.length === 0) return []
  const lines = [english(said('takeoff.buildUps'))]
  for (const run of runs) {
    const parts: Said[] = [
      ...(run.walls.length === 0 ? [] : [said('takeoff.buildUps.walls', { count: run.walls.length })]),
      ...(run.slabFloors.length === 0 ? [] : [said('takeoff.buildUps.slabs', { floors: run.slabFloors.join(', ') })]),
      ...(run.roofFloors.length === 0 ? [] : [said('takeoff.buildUps.roofs', { floors: run.roofFloors.join(', ') })]),
    ]
    lines.push(english(said('takeoff.buildUps.line', {
      name: name(run.name),
      total: num(lengthText(run.total, units)),
      parts: parts.length === 0 ? said('takeoff.buildUps.unused') : joined(parts, 'join.comma'),
      area: num(areaText(run.area, units)),
    })))
    for (const layer of run.layers) {
      lines.push(english(said('takeoff.buildUps.layer', { material: layer.material, kind: layer.kind, thickness: num(lengthText(layer.thickness, units)), volume: num(layer.volume.toFixed(2)) })))
    }
  }
  return lines
}

/** The take-off's CSV rows for the build-ups: the build-up's area, then each layer, its volume in the what. */
export function buildUpRows(runs: readonly BuildUpRun[]): (string | number | null)[][] {
  return runs.flatMap((run) => [
    ['build-up', `${run.name} (${run.total.toFixed(3)} m)`, null, null, null, run.area, null, null, null],
    ...run.layers.map((layer) => ['layer', `${run.name}: ${layer.material}, ${layer.thickness.toFixed(3)} m, ${layer.volume.toFixed(2)} m3`, null, null, null, null, null, null, null]),
  ])
}
