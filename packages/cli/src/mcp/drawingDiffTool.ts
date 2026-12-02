/**
 * CMD-86: `grid_diff_drawing`, the plan compared with a DXF or IFC drawing in the project: the
 * rooms, walls and openings that differ from it by more than `within`, in room words, and a
 * picture of both. The drawing is read as `grid_write_rooms` with `from` reads it, through the
 * project's one reader, and never run. The comparison is `versions/against.ts`.
 */
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { PATH_MAX } from '../fs/projectFiles'
import { RoomsRefused } from '../command/write'
import { againstData, againstPicture, compareAgainst, withinRefusal } from '../versions/againstFile'
import { asRefusal, BOOLEAN, FLOOR_ARG, floorArg, listSchema, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const drawingDiffTool: GridTool = {
  name: 'grid_diff_drawing',
  title: 'What differs from a drawing',
  hint: 'read',
  description:
    'Use this when the plan has to match a DXF or IFC drawing: after writing a plan from a survey or a CAD file ("is it the same as the drawing", "check the survey against the plan"), or when the drafter sends a changed drawing ("what did the drafter change"). '
    + `It reads the drawing the way grid_write_rooms reads from, and lists every room, wall and opening that differs by more than within (${tolerance('drawingApart')} m unless given), in room words with the plan's ids: a room whose outline is further from the drawing's (both areas) or that the drawing names otherwise, a wall standing apart from the drawn one (how far and which way) or with a face the drawing has no line along, a wall line of the drawing on no wall of the plan, a door, window or opening moved along its wall, of another width or kind, and a room, wall or opening only one of them has. `
    + 'Parts are paired by the handle or guid the plan keeps from the drawing it was written from, else by where they stand; nothing is moved or turned to fit, so a drawing at another origin is said to lie elsewhere. A DXF is compared with one floor (floor, else the plan\'s default one), an IFC storey by storey. Each difference is numbered; with picture true (the default) it returns the floor with the first difference, the plan pale, the drawing in blue, each difference ringed in red by its number. '
    + 'Do not use to compare the plan with an earlier version of itself (grid_diff), with another plan (grid_compare), or to write a plan from a drawing (grid_write_rooms with from). Units are metres.',
  args: {
    plan: PLAN_ARG,
    against: { type: 'string', maxLength: PATH_MAX, required: true, description: 'The drawing to compare with: a DXF or IFC file, as a path inside the project folder (ending in .dxf or .ifc).', examples: ['survey.dxf', 'drafter/plan-rev-c.dxf', 'model.ifc'] },
    within: { type: 'number', description: `How far apart, in metres, a wall face, room outline or opening may be and still agree. ${tolerance('drawingApart')} when left out; 0.05 for a survey taped to the centimetre.`, examples: [0.05, 0.01], minimum: 0.001, maximum: 1 },
    layers: { type: 'string', maxLength: 4000, description: 'A DXF only: what its layers hold, over what their names say, as grid_write_rooms takes it: <what>=<layer>,<layer>;... with what one of walls, doors, windows, openings, rooms, names and nothing.', examples: ['walls=A-WALL,A-WALL-EXT;doors=A-DOOR;rooms=A-AREA'] },
    units: { type: 'string', enum: ['m', 'cm', 'mm', 'in', 'ft'], description: 'A DXF that states no unit (or the wrong one): the unit it is drawn in.', examples: ['mm'] },
    floor: { ...FLOOR_ARG, description: 'The plan\'s floor: the one a DXF is compared with, or the one floor of an IFC to compare. The plan\'s default floor for a DXF, every floor for an IFC, when left out.' },
    picture: { type: 'boolean', description: 'false to leave the picture out. true when left out.', examples: [false] },
  },
  outputSchema: objectSchema({
    against: objectSchema({ file: STRING, format: STRING, unit: STRING }),
    within: NUMBER,
    floors: listSchema(objectSchema({ floor: STRING, name: STRING, storey: { type: ['string', 'null'] }, storeyName: { type: ['string', 'null'] } })),
    agree: BOOLEAN,
    differences: listSchema(objectSchema({ n: NUMBER, part: STRING, status: STRING, floor: STRING, id: { type: ['string', 'null'] }, source: { type: ['string', 'null'] }, at: { type: 'array' }, by: { type: ['number', 'null'] }, text: STRING })),
    alike: objectSchema({ rooms: NUMBER, walls: NUMBER, openings: NUMBER }),
    counted: { type: 'object' },
    elsewhere: BOOLEAN,
    notes: listSchema(STRING),
    picture: { type: ['object', 'null'] },
  }, ['against', 'within', 'floors', 'agree', 'differences', 'alike', 'counted', 'elsewhere', 'notes', 'picture']),
  async run(args, context) {
    const refusal = withinRefusal(args['within'])
    if (refusal !== null) throw new ToolRefusal(refusal)
    const { project, file, loaded } = readPlan(context, args['plan'])
    const floor = floorArg(loaded.plan, args['floor'])
    let done
    try {
      done = compareAgainst(project, file, {
        against: args['against'] as string,
        ...(args['within'] === undefined ? {} : { within: args['within'] as number }),
        ...(floor === undefined ? {} : { floor }),
        ...(args['layers'] === undefined ? {} : { layers: args['layers'] as string }),
        ...(args['units'] === undefined ? {} : { units: args['units'] as string }),
      }, loaded.plan)
    } catch (error) {
      if (error instanceof RoomsRefused) throw new ToolRefusal(error.message.replace(/--layers/g, 'layers').replace(/--units/g, 'units'), { cause: error })
      throw asRefusal(error)
    }
    const text = [...done.lines]
    let picture = null
    let image
    if (args['picture'] !== false) {
      const view = await againstPicture(done, floor)
      if (view !== null) {
        image = { data: view.png, mimeType: 'image/png' as const }
        picture = { floor: view.floor, width: view.width, height: view.height, pxPerMetre: view.pxPerMetre }
        text.push(`The picture: floor ${JSON.stringify(view.floor)}, the plan pale, the drawing's wall lines, room outlines and openings in blue, each difference ringed in red with its number as listed here; ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px. Look at it before you describe it.`)
      }
    }
    return { text: text.join('\n'), data: { ...againstData(done), picture }, ...(image ? { image } : {}) }
  },
}
