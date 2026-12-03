/**
 * VEW-122: floor views: a named view of one floor, with the annotations and sketch items it
 * shows and a turn, drawn by `grid draw --view` and printed by `grid sheet --view` (and
 * `grid_sheet view=`), saved by `grid_save_view` with `floor`.
 *
 * A floor view is not part of the building, so it is kept beside the plan, in a file of its own,
 * `<plan>.floor-views.json` (`plan.floor-views.json` beside `plan.json`), read and written only
 * through `fs/projectFiles.ts`, as the preview record and the brief are:
 *
 *   {
 *     "version": "1",
 *     "views": [
 *       { "name": "Stair A", "floor": "ground", "annotations": ["here-a", "exit-1"], "turn": 90 }
 *     ]
 *   }
 *
 * `annotations` names the plan's annotations and sketch items the view shows, by id; left out,
 * the view shows every one, and an empty list shows none. `turn` is in degrees counter-clockwise
 * on the drawing, as a symbol's turn and the plan's north are: the floor is drawn turned by it
 * (`turnedPicture` in the viewer), its text upright. A view's name is matched as a camera view's
 * is, ignoring case and the spaces round it, and no floor view takes a camera view's name.
 *
 * Nothing here changes a plan: `viewedPlan` gives a new plan object with only the parts shown.
 */
import path from 'path'
import { findView, type FloorPlan } from '@ongrid/floorplan/geometry'
import { planIdText } from '@ongrid/floorplan/types/floorplan'
import { turnDegrees } from '@ongrid/viewer/src/picture/turned'
import { PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import type { PixelTransform } from './pictureTransform'
import { UsageError } from '../command/options'
import type { DrawRequest } from '../command/draw'
import { PlanRefused } from '../command/plan'
import type { DrawingRequest } from '../sheet/drawingSheet'

export const FLOOR_VIEWS_SUFFIX = '.floor-views.json'
/** The largest file Grid reads: a few hundred views of a few hundred ids are far less. */
export const FLOOR_VIEWS_FILE_MAX_BYTES = 1024 * 1024
/** The most floor views one plan keeps, and the most annotations one view names. */
export const FLOOR_VIEWS_MAX = 200
export const FLOOR_VIEW_IDS_MAX = 2000

export interface FloorView {
  readonly name: string
  /** The floor drawn, by id. */
  readonly floor: string
  /** The annotations and sketch items shown, by id; undefined for every one. */
  readonly annotations?: readonly string[]
  /** Degrees counter-clockwise, from 0 up to 360. */
  readonly turn: number
}

export interface FloorViewsRead {
  /** The file, relative to the project folder. */
  readonly file: string
  readonly views: readonly FloorView[]
  /** Why the file was taken as holding no views, or null. Never quotes the file. */
  readonly problem: string | null
}

/** The floor views file of a plan file: beside it, its name without `.json` and `.floor-views.json` after. */
export function floorViewsFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${FLOOR_VIEWS_SUFFIX}`)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** One view as the file holds it, or null when it is not one; a view's own fields are checked here, the plan's ids when it is drawn. */
export function floorViewOf(raw: unknown): FloorView | null {
  if (!isObject(raw)) return null
  const { name, floor, annotations, turn } = raw
  if (typeof name !== 'string' || name.trim() === '' || !planIdText(floor)) return null
  if (turn !== undefined && (typeof turn !== 'number' || !Number.isFinite(turn))) return null
  if (annotations !== undefined && (!Array.isArray(annotations) || annotations.length > FLOOR_VIEW_IDS_MAX || !annotations.every((id) => planIdText(id)))) return null
  return {
    name: name.trim(),
    floor,
    ...(annotations === undefined ? {} : { annotations: [...new Set(annotations as string[])] }),
    turn: turnDegrees(typeof turn === 'number' ? turn : 0),
  }
}

/** Reads a plan's floor views; an absent file holds none. A file that cannot be read holds none, and says why. */
export function readFloorViews(project: Project, planFile: string): FloorViewsRead {
  const file = floorViewsFileOf(planFile)
  const shown = path.basename(file)
  // A path the project refuses is refused here, before anything is read.
  const relative = project.relative(project.resolve(file))
  const none = (problem: string | null): FloorViewsRead => ({ file: relative, views: [], problem })
  let text: string
  try {
    text = project.readText(file, FLOOR_VIEWS_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    if (error instanceof TextNotDecoded) return none(`${shown} could not be read as text`)
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return none(null)
    if (code === 'EISDIR') return none(`${shown} is a folder, not a file of floor views`)
    if (code === 'EFBIG') return none(`${shown} is larger than ${FLOOR_VIEWS_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a file of floor views`)
    if (code === 'EACCES' || code === 'EPERM') return none(`${shown} can't be read: permission denied`)
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    // The parser's message quotes the text around the fault.
    return none(`${shown} is not JSON`)
  }
  if (!isObject(raw) || !Array.isArray(raw['views'])) return none(`${shown} holds no list of views`)
  const views: FloorView[] = []
  for (const entry of raw['views'].slice(0, FLOOR_VIEWS_MAX)) {
    const view = floorViewOf(entry)
    if (view !== null && findView(views, view.name) === null) views.push(view)
  }
  return { file: relative, views, problem: null }
}

/** Writes the plan's floor views, replacing the file; with none left, the file is taken away. */
export function writeFloorViews(project: Project, planFile: string, views: readonly FloorView[]): string {
  const file = floorViewsFileOf(planFile)
  if (views.length === 0) {
    if (project.exists(file)) project.removeFile(file)
    return project.relative(project.resolve(file))
  }
  return project.writeFile(file, `${JSON.stringify({ version: '1', views }, null, 2)}\n`)
}

/** The floor view of that name, matched as a camera view's name is, or null. */
export function findFloorView(views: readonly FloorView[], name: string): FloorView | null {
  return findView(views, name)
}

/** The ids a plan's annotations and sketch items go by, on every floor. */
export function annotationIds(plan: FloorPlan): Set<string> {
  return new Set([...(plan.annotations ?? []).map((note) => note.id), ...(plan.sketch ?? []).map((item) => item.id)])
}

/** What is wrong with a view against the plan, as one sentence's end, or null. */
export function floorViewProblem(plan: FloorPlan, view: Pick<FloorView, 'floor' | 'annotations'>, floorIds: readonly string[]): string | null {
  if (!floorIds.includes(view.floor)) return `floor ${JSON.stringify(view.floor)} is not a floor of the plan: its floors are ${floorIds.map((id) => JSON.stringify(id)).join(', ')}`
  const known = annotationIds(plan)
  const unknown = (view.annotations ?? []).filter((id) => !known.has(id))
  if (unknown.length === 0) return null
  const named = unknown.slice(0, 10).map((id) => JSON.stringify(id)).join(', ')
  return `annotations names ${unknown.length === 1 ? 'an id' : 'ids'} the plan has no annotation or sketch item for: ${named}${unknown.length > 10 ? ` and ${unknown.length - 10} more` : ''}`
}

/**
 * The plan as the view draws it: only the annotations and sketch items it names, every other
 * part as it is. A new object: the plan given, which may be frozen, is never changed.
 */
export function viewedPlan(plan: FloorPlan, view: Pick<FloorView, 'annotations'>): FloorPlan {
  if (view.annotations === undefined) return plan
  const shown = new Set(view.annotations)
  const annotations = (plan.annotations ?? []).filter((note) => shown.has(note.id))
  const sketch = (plan.sketch ?? []).filter((item) => shown.has(item.id))
  const viewed: { -readonly [K in keyof FloorPlan]: FloorPlan[K] } = { ...plan, annotations, sketch }
  if (annotations.length === 0) delete viewed.annotations
  if (sketch.length === 0) delete viewed.sketch
  return viewed
}

/**
 * A picture's pixels to plan metres when the picture was turned by `turn` degrees about the
 * middle of the view it had before (`centre`, in plan metres, y up): the turned picture's own
 * transform, turned back.
 */
export function turnedTransform(transform: PixelTransform, centre: { readonly x: number; readonly y: number }, turn: number): PixelTransform {
  const rad = (turnDegrees(turn) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const [a, b, c, d, e, f] = transform.coefficients
  // A point read off the turned picture is the plan's point turned by `turn` about the centre:
  // turned back by minus `turn`.
  const back = (x: number, y: number): [number, number] => [cos * x + sin * y, -sin * x + cos * y]
  const [a2, c2] = back(a, c)
  const [b2, d2] = back(b, d)
  const [e2, f2] = back(e - centre.x, f - centre.y)
  return { ...transform, coefficients: [a2, b2, c2, d2, e2 + centre.x, f2 + centre.y] }
}

/**
 * `grid draw --view` with a floor view: it draws its own floor as a floor plan, so what picks
 * another floor or another kind of picture is refused by name.
 */
export function checkFloorViewDraw(request: DrawRequest): void {
  const others: [unknown, string][] = [[request.floor, '--floor'], [request.threeD || undefined, '--3d'], [request.facade, '--facade'], [request.section, '--section'], [request.site || undefined, '--site']]
  for (const [given, flag] of others) {
    if (given !== undefined) throw new UsageError(`--view names a floor view, which draws its own floor as a floor plan: leave ${flag} out.`)
  }
}


/**
 * A drawing sheet's floor view, by the name asked, from the file beside the plan; refused, with
 * the names there are, when the plan keeps none of that name. A turned view is not split over
 * pages: its parts would be cut in the plan's own frame.
 */
export function sheetFloorView(project: Project, planFile: string, request: Pick<DrawingRequest, 'viewName' | 'split'>): FloorView {
  const read = readFloorViews(project, planFile)
  const view = findFloorView(read.views, request.viewName ?? '')
  if (view === null) {
    const names = read.views.slice(0, 20).map((one) => JSON.stringify(one.name))
    const why = read.problem === null ? '' : ` ${read.problem[0]!.toUpperCase()}${read.problem.slice(1)}.`
    throw new PlanRefused(`The plan keeps no floor view of that name.${why} ${names.length === 0 ? 'It has no floor views: grid_save_view with floor saves one.' : `Its floor views: ${names.join(', ')}.`}`)
  }
  if (view.turn !== 0 && request.split === true) throw new PlanRefused(`The floor view ${JSON.stringify(view.name)} is turned, and a turned drawing is not split over pages: leave split out, or give a larger paper or a smaller scale.`)
  return view
}
