/**
 * VEW-122: `grid_save_view` with `floor`: a floor view saved beside the plan, or taken out. The
 * view is kept in `<plan>.floor-views.json` (`draw/floorViews.ts`), never in the plan, so the plan
 * file is not written and the answer carries no change's fields.
 */
import { findView, planFloors } from '@ongrid/floorplan/geometry'
import { FLOOR_VIEW_IDS_MAX, FLOOR_VIEWS_MAX, findFloorView, floorViewProblem, readFloorViews, writeFloorViews, type FloorView } from '../draw/floorViews'
import { turnDegrees } from '@ongrid/viewer/src/picture/turned'
import { floorArg, FLOOR_ARG, listSchema, readPlan, STRING, NUMBER, ToolRefusal, projectOf, planFileOf, type ArgSpec, type ToolContext } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The arguments a floor view adds to `grid_save_view`. */
export const FLOOR_VIEW_ARGS: Readonly<Record<string, ArgSpec>> = {
  floor: { ...FLOOR_ARG, description: 'Instead of camera: save a floor view of this floor, a plan drawing kept with its own annotations and turn. ' + FLOOR_ARG.description.split('. ')[0] + '.' },
  annotations: { type: 'array', items: { id: true }, minItems: 0, maxItems: FLOOR_VIEW_IDS_MAX, description: 'With floor: the ids of the annotations and sketch items (grid_annotate) the view shows; [] for none. Every one when left out.', examples: [['here-a', 'exit-route']] },
  turn: { type: 'number', minimum: -360, maximum: 360, description: 'With floor: degrees counter-clockwise to turn the drawing, so it faces the reader (90 puts the plan\'s right side at the top). 0 when left out.', examples: [90, -45] },
}

/** What a floor view's answer adds. */
export const FLOOR_VIEW_OUTPUT: Readonly<Record<string, unknown>> = {
  floorView: { type: ['object', 'null'], properties: { name: STRING, floor: STRING, annotations: { type: ['array', 'null'], items: STRING }, turn: NUMBER } },
  floorViews: listSchema(STRING),
  file: STRING,
}

/** Whether the plan keeps a floor view of that name beside it. */
export function floorViewNamed(context: ToolContext, args: Record<string, unknown>, name: string): boolean {
  const project = projectOf(context)
  return findFloorView(readFloorViews(project, planFileOf(project, args['plan'])).views, name) !== null
}

/** Saves or takes out a floor view, and answers. */
export function floorViewAnswer(context: ToolContext, args: Record<string, unknown>, name: string): { text: string; data: Record<string, unknown> } {
  if (args['camera'] !== undefined) throw new ToolRefusal('Pass camera for a 3D view, or floor for a floor view, not both.')
  if (args['out'] !== undefined) throw new ToolRefusal('out is for a camera view, saved in the plan; a floor view is kept beside the plan: leave out out.')
  const remove = args['remove'] === true
  const { project, file, loaded } = readPlan(context, args['plan'])
  const read = readFloorViews(project, file)
  // A file that cannot be read is never written over: the views in it would be lost.
  if (read.problem !== null) throw new ToolRefusal(`The floor views beside the plan were not changed: ${read.problem}. Mend or remove ${read.file} first.`)
  const views = [...read.views]
  const same = findFloorView(views, name)
  const answer = (lines: string[], view: FloorView | null, left: readonly FloorView[], removed: boolean): { text: string; data: Record<string, unknown> } => {
    const written = writeFloorViews(project, file, left)
    return {
      text: lines.join('\n'),
      data: {
        view: view?.name ?? name,
        removed,
        views: (loaded.plan.views ?? []).map((v) => v.name),
        floorView: removed || view === null ? null : { name: view.name, floor: view.floor, annotations: view.annotations ?? null, turn: view.turn },
        floorViews: left.map((v) => v.name),
        file: project.relative(project.resolve(written)),
      },
    }
  }
  if (remove) {
    for (const extra of ['floor', 'annotations', 'turn'] as const) if (args[extra] !== undefined) throw new ToolRefusal(`remove=true takes a floor view out by its name: leave ${extra} out.`)
    if (same === null) throw new ToolRefusal(`The plan keeps no floor view of that name, so nothing was written. ${views.length === 0 ? 'It has no floor views.' : `Its floor views: ${views.slice(0, 20).map((v) => q(v.name)).join(', ')}.`}`)
    const left = views.filter((v) => v !== same)
    return answer([`Took the floor view ${q(same.name)} out.`], same, left, true)
  }
  if (args['floor'] === undefined) throw new ToolRefusal('annotations and turn belong to a floor view: pass floor, the floor it draws, too.')
  const floor = floorArg(loaded.plan, args['floor'])!
  if (findView(loaded.plan.views, name) !== null) throw new ToolRefusal(`The plan already has a camera view saved as ${q(name)}, so nothing was written: give the floor view another name.`)
  if (same !== null && args['replace'] !== true) throw new ToolRefusal(`A floor view is already saved as ${q(same.name)}, so nothing was written: pass replace=true to save over it, or another name.`)
  if (same === null && views.length >= FLOOR_VIEWS_MAX) throw new ToolRefusal(`The plan keeps ${FLOOR_VIEWS_MAX} floor views, the most it keeps: take one out (remove=true) first.`)
  const annotations = args['annotations'] === undefined ? undefined : [...new Set(args['annotations'] as string[])]
  const problem = floorViewProblem(loaded.plan, { floor, ...(annotations === undefined ? {} : { annotations }) }, planFloors(loaded.plan).map((f) => f.id))
  if (problem !== null) throw new ToolRefusal(`The floor view was not saved: ${problem}.`)
  const turn = turnDegrees(typeof args['turn'] === 'number' ? args['turn'] : 0)
  const view: FloorView = { name, floor, ...(annotations === undefined ? {} : { annotations }), turn }
  const left = same === null ? [...views, view] : views.map((v) => (v === same ? view : v))
  const shows = annotations === undefined ? 'every annotation' : annotations.length === 0 ? 'no annotations' : `${annotations.length} annotation${annotations.length === 1 ? '' : 's'}`
  const lines = [
    `${same === null ? 'Saved' : 'Saved over'} the floor view ${q(name)} beside the plan: floor ${q(floor)}, ${shows}, turned ${turn}° counter-clockwise.`,
    `grid draw --view ${q(name)} draws it, and grid_sheet layout=drawing view=${q(name)} prints it.`,
  ]
  return answer(lines, view, left, false)
}
