/**
 * SHT-65 (C35): the build-ups a plan states, layer by layer, as the readers ask for them: the one a
 * wall, a slab or a roof takes, its total thickness, and what the drawing's check says about them.
 *
 * Nothing is filled in from a build-up when the plan is read: a part keeps its own thickness, the
 * section draws the layers as their shares of it (`sectionBuildUp`) and the take-off measures each
 * layer at its own thickness. The check says where the two disagree. Pure: a plan in, plain data out.
 */
import type { BuildUp, FloorPlan, Wall } from '../types/floorplan'
import { likelyId } from '../types/nearest'
import { english, joined, name, num, said, type Said } from '../messages/say'
import { SLAB_THICKNESS } from './elevations'
import { planFloors, isFloorSlice } from './floors'
import { withSaid } from './issueWords'
import { wallTypeOf } from './partTypes'
import { metresText } from './rounding'
import { tolerance } from './tolerances'
import type { Issue } from './validate'

/**
 * SHT-70 (C35): the build-ups Grid ships, three neutral examples of the format and no more: a
 * timber stud wall, a masonry cavity wall and a concrete slab, each named as an example. They
 * carry no country, code or standard: a project's own types are the person's to write, and these
 * are there to copy from (`grid_set_buildups` with `examples`). The slab is as thick as the slab
 * Grid lays when a floor states none, so a floor may take it as it stands.
 */
/** Millimetres, in metres: how a build-up's layers are written. */
const mm = (millimetres: number): number => millimetres / 1000

export const EXAMPLE_BUILD_UPS: readonly BuildUp[] = [
  {
    id: 'example-timber-stud-wall',
    name: 'Example: timber stud wall',
    layers: [
      { material: 'Board', thickness: mm(12.5) },
      { material: 'Timber stud', thickness: mm(90) },
      { material: 'Board', thickness: mm(12.5) },
    ],
  },
  {
    id: 'example-masonry-cavity-wall',
    name: 'Example: masonry cavity wall',
    layers: [
      { material: 'Facing masonry', thickness: mm(100) },
      { material: 'Air', thickness: mm(50), kind: 'cavity' },
      { material: 'Insulation board', thickness: mm(100), kind: 'insulation' },
      { material: 'Masonry block', thickness: mm(100) },
    ],
  },
  {
    id: 'example-concrete-slab',
    name: 'Example: concrete slab',
    layers: [
      { material: 'Screed', thickness: mm(50), kind: 'screed' },
      { material: 'Insulation board', thickness: mm(50), kind: 'insulation' },
      { material: 'Damp-proof membrane', thickness: 0, kind: 'membrane' },
      { material: 'Concrete', thickness: mm(150) },
    ],
  },
]

/** The plan's build-ups by id; the first of an id is the one read. */
export function planBuildUps(plan: Pick<FloorPlan, 'buildUps'>): ReadonlyMap<string, BuildUp> {
  const out = new Map<string, BuildUp>()
  for (const buildUp of plan.buildUps ?? []) if (!out.has(buildUp.id)) out.set(buildUp.id, buildUp)
  return out
}

/** A build-up's total thickness, in metres: every layer's. */
export const buildUpTotal = (buildUp: Pick<BuildUp, 'layers'>): number => buildUp.layers.reduce((sum, layer) => sum + layer.thickness, 0)

/** The id a wall names, its own else its type's, or undefined. A dividing line takes none. */
function wallBuildUpId(plan: Pick<FloorPlan, 'types'>, wall: Pick<Wall, 'buildUp' | 'wallType' | 'virtual'>): string | undefined {
  if (wall.virtual === true) return undefined
  return wall.buildUp ?? wallTypeOf(plan, wall)?.buildUp
}

/** The build-up a wall is made of: its own, else its wall type's; null when it names none the plan holds. */
export function wallBuildUp(plan: Pick<FloorPlan, 'types' | 'buildUps'>, wall: Pick<Wall, 'buildUp' | 'wallType' | 'virtual'>): BuildUp | null {
  const id = wallBuildUpId(plan, wall)
  return id === undefined ? null : planBuildUps(plan).get(id) ?? null
}

/** The build-up of the slab a floor stands on, or null. */
export function slabBuildUp(plan: FloorPlan, floor: string): BuildUp | null {
  const id = planFloors(plan).find((f) => f.id === floor)?.slabBuildUp
  return id === undefined ? null : planBuildUps(plan).get(id) ?? null
}

/** The build-up of the roof over a floor, or null. */
export function roofBuildUp(plan: FloorPlan, floor: string): BuildUp | null {
  const id = planFloors(plan).find((f) => f.id === floor)?.roofBuildUp
  return id === undefined ? null : planBuildUps(plan).get(id) ?? null
}

/** Whether the plan holds a build-up or any part names one. */
export function planHasBuildUps(plan: FloorPlan): boolean {
  return (plan.buildUps?.length ?? 0) > 0
}

// ---------------------------------------------------------------------------------------------
// What the drawing's check says (MSG-11: `issue.plan/build-up-*`)

const issue = (entity: Issue['entity'], id: string, code: string, sentence: Said): Issue =>
  withSaid({ entity, id, code, message: english(sentence), severity: 'warning' }, sentence)

/** What follows the sentence: the build-ups the plan holds, or the one most likely meant. */
function moreSaid(id: string, known: readonly string[]): Said {
  if (known.length === 0) return said('issue.part.buildUps.none')
  const meant = likelyId(id, known)
  return meant === null ? said('issue.part.buildUps.list', { buildUps: joined(known.map(name), 'join.comma') }) : said('issue.part.buildUps.meant', { meant: name(meant) })
}

const metres = (value: number) => num(metresText(value, 3))

/**
 * The build-ups' own faults (C35): one listed twice, a part that names one the plan does not
 * hold, and a part whose own thickness is not its build-up's total (a floor's slab, stated or
 * Grid's). Each is worth a look; a part naming an unknown build-up is read as naming none. Run on
 * the whole plan only, as the types are.
 */
export function buildUpIssues(plan: FloorPlan): Issue[] {
  if (isFloorSlice(plan)) return []
  const issues: Issue[] = []
  const known: string[] = []
  const seen = new Set<string>()
  for (const buildUp of plan.buildUps ?? []) {
    if (seen.has(buildUp.id)) issues.push(issue('plan', buildUp.id, 'plan/build-up-duplicate-id', said('issue.plan/build-up-duplicate-id', { buildUp: name(buildUp.id) })))
    else known.push(buildUp.id)
    seen.add(buildUp.id)
  }
  const byId = planBuildUps(plan)
  const agree = tolerance('buildUpAgree')
  for (const wall of plan.walls) {
    const id = wallBuildUpId(plan, wall)
    if (id === undefined) continue
    const buildUp = byId.get(id)
    if (buildUp === undefined) {
      issues.push(issue('wall', wall.id, 'plan/build-up-unknown', said('issue.plan/build-up-unknown', { part: name(wall.id), buildUp: name(id), more: moreSaid(id, known) })))
      continue
    }
    const total = buildUpTotal(buildUp)
    if (Math.abs(total - wall.thickness) > agree) {
      issues.push(issue('wall', wall.id, 'plan/build-up-thickness', said('issue.plan/build-up-thickness', { part: name(wall.id), thickness: metres(wall.thickness), buildUp: name(id), total: metres(total) })))
    }
  }
  for (const floor of planFloors(plan)) {
    for (const [field, part] of [['slabBuildUp', 'slab'], ['roofBuildUp', 'roof']] as const) {
      const id = floor[field]
      if (id === undefined) continue
      const buildUp = byId.get(id)
      if (buildUp === undefined) {
        issues.push(issue('floor', floor.id, 'plan/build-up-unknown', said(`issue.plan/build-up-unknown.${part}`, { part: name(floor.id), buildUp: name(id), more: moreSaid(id, known) })))
        continue
      }
      // A roof states no thickness of its own, so its build-up agrees with nothing.
      if (part === 'roof') continue
      const total = buildUpTotal(buildUp)
      const stated = floor.slab !== undefined && Number.isFinite(floor.slab) && floor.slab >= 0
      const thickness = stated ? floor.slab! : SLAB_THICKNESS
      if (Math.abs(total - thickness) <= agree) continue
      const key = stated ? 'issue.plan/build-up-thickness.slab' : 'issue.plan/build-up-thickness.slabUnstated'
      issues.push(issue('floor', floor.id, 'plan/build-up-thickness', said(key, { part: name(floor.id), thickness: metres(thickness), buildUp: name(id), total: metres(total) })))
    }
  }
  return issues
}
