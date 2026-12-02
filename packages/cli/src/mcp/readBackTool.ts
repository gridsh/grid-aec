/**
 * CMD-131: `grid_read_back` (and `grid edit read-back`): a DXF or IFC Grid exported, changed by a
 * drafter, read back into the plan by the ids Grid wrote into it, through `writeChange` as every
 * change is. The reading is `readBack/`.
 */
import { DxfProfileRefused } from '../export/dxfProfile'
import { PATH_MAX, PathRefused } from '../fs/projectFiles'
import { PlanRefused, type LoadedPlan } from '../command/plan'
import { EditRefused } from '../edit/edits'
import { readBackPatch } from '../readBack/apply'
import { readBackFile } from '../readBack/readBack'
import { ReadBackRefused } from '../readBack/refused'
import { listSchema, PLAN_ARG, planFileOf, projectOf, STRING, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const READ_BACK_TOOL_NAME = 'grid_read_back'

export const readBackTool: GridTool = {
  name: READ_BACK_TOOL_NAME,
  title: 'Read a drafter\'s changes to an exported DXF or IFC back into the plan',
  hint: 'change-plan',
  description:
    'Use this when a DXF or IFC that Grid exported (grid_export) comes back changed by a drafter or a BIM tool, and the changes should become the plan\'s: "the drafter moved the partition in plan.dxf", "bring the IFC changes back". '
    + 'Each part is matched by the id Grid wrote into the file (the DXF\'s GRID extended data, the IFC\'s GlobalIds), and the file is compared with the same file as Grid writes it from the plan now. Read back: a wall moved square to itself (the walls that end on it follow), a door, window or opening slid along its wall or given a new width, height or sill, an item moved or turned, a column moved, a room renamed or renumbered, and a door, window, opening or item deleted. Anything else the file changes, and lines drawn with no Grid id, are listed as not read, never guessed. '
    + 'Do not use for a drawing Grid did not export (grid_write_rooms with from reads one as a new plan), or to export (grid_export). It replaces the plan file unless out is given; grid_undo takes the whole read back. The file\'s lengths are read in its own unit and written in metres.',
  args: {
    plan: PLAN_ARG,
    from: { type: 'string', maxLength: PATH_MAX, required: true, description: 'The DXF or IFC Grid exported from this plan and a drafter changed, as a path inside the project folder.', examples: ['plan.dxf', 'plan.ifc'] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), readBack: { type: 'object', properties: { file: STRING, format: STRING, notRead: listSchema(STRING), unnamed: { type: 'object' } } } } },
  run(args, context) {
    const project = projectOf(context)
    const planFile = planFileOf(project, args['plan'])
    return writeChange(context, args, (survey) => {
      const loaded = { file: planFile, plan: survey.plan, issues: [], broken: new Set<string>() } satisfies LoadedPlan
      try {
        return readBackPatch(survey, readBackFile(project, loaded, planFile, args['from'] as string))
      } catch (error) {
        if (error instanceof ReadBackRefused || error instanceof PlanRefused || error instanceof DxfProfileRefused || error instanceof PathRefused) throw new EditRefused(error.message.replace(/\s*Nothing was written\.$/, ''))
        throw error
      }
    })
  },
}
