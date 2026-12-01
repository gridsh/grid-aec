/**
 * CMD-86: `grid diff --against` and `grid_diff_drawing` share this: the plan and the drawing read
 * from the project (the drawing as `grid write --from` reads it, `readDrawingFile`), compared
 * (`against.ts`), worded, and the picture of one floor drawn when asked (`againstPicture.ts`).
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import type { Project } from '../fs/projectFiles'
import { readDrawingFile } from '../drawing/fromDrawing'
import type { DxfOptions } from '../drawing/dxf'
import type { Drawing } from '../drawing/model'
import { loadPlan } from '../command/plan'
import { againstLines, compareWithDrawing, type DrawingComparison } from './against'
import type { AgainstView } from './againstPicture'

/** The widest `within` a call may ask: past it, every part of a plan agrees with any drawing. */
const WITHIN_MOST = 1

export interface AgainstRequest extends DxfOptions {
  /** The drawing, a path in the project. */
  readonly against: string
  /** How far apart counts as differing, in metres. */
  readonly within?: number
  /** The plan's floor, already checked to be one of it. */
  readonly floor?: string
}

export interface AgainstDone {
  readonly plan: FloorPlan
  readonly drawing: Drawing
  readonly drawingShown: string
  readonly comparison: DrawingComparison
  readonly lines: readonly string[]
}

/** Why a `within` is refused, or null when it is one. */
export function withinRefusal(within: unknown): string | null {
  if (within === undefined) return null
  if (typeof within !== 'number' || !Number.isFinite(within) || within <= 0 || within > WITHIN_MOST) return `within is a distance in metres above 0 and at most ${WITHIN_MOST}, such as ${tolerance('drawingApart')} (the default) or 0.05 for a survey taped to the centimetre.`
  return null
}

/** Reads the plan and the drawing and compares them. Refuses as `readDrawingFile` and `loadPlan` do. */
export function compareAgainst(project: Project, planFile: string, request: AgainstRequest, plan: FloorPlan = loadPlan(project, planFile).plan): AgainstDone {
  const options: DxfOptions = { ...(request.layers === undefined ? {} : { layers: request.layers }), ...(request.units === undefined ? {} : { units: request.units }) }
  const { drawing, shown } = readDrawingFile(project, request.against, options, '', 'against')
  const comparison = compareWithDrawing(plan, drawing, { ...(request.within === undefined ? {} : { within: request.within }), ...(request.floor === undefined ? {} : { floor: request.floor }) })
  const lines = againstLines(comparison, project.shown(project.resolve(planFile)), shown, drawing)
  return { plan, drawing, drawingShown: shown, comparison, lines }
}

/** The data both answers give: the comparison as it is, the drawing named. */
export function againstData(done: AgainstDone): Record<string, unknown> {
  const c = done.comparison
  return {
    against: { file: done.drawingShown, format: done.drawing.format, unit: done.drawing.unit.name },
    within: c.within,
    floors: c.floors,
    agree: c.differences.length === 0,
    differences: c.differences,
    alike: c.alike,
    counted: c.counted,
    elsewhere: c.elsewhere,
    notes: c.notes,
  }
}

/** The picture of the floor asked, else the first with a difference, else the first compared. */
export async function againstPicture(done: AgainstDone, floor: string | undefined): Promise<AgainstView | null> {
  const c = done.comparison
  const pair = c.floors.find((f) => f.floor === floor) ?? c.floors.find((f) => c.differences.some((d) => d.floor === f.floor)) ?? c.floors[0]
  if (pair === undefined) return null
  const { againstView } = await import('./againstPicture')
  return againstView(done.plan, done.drawing, c, pair, `${done.plan.name ?? 'The plan'} against ${done.drawingShown}, floor ${pair.name}`)
}
