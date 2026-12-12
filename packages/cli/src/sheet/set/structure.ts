/**
 * SHT-73: the structure sheets of the construction set: each floor drawn for the engineer at the
 * plans' scale, with its structural grid, the walls that carry load hatched apart from the
 * partitions, the columns, the beams overhead dashed, the way each slab spans and the foundations
 * dashed (`geometry/structure.ts`, drawn by the viewer's `structureMarks.ts`), dimensioned
 * overall and along the grid. Furniture and fittings are left off, and the rooms are named
 * without their areas. Beside the title block, a note says what is drawn and that the sizes and
 * calculations are the engineer's: the sheet writes no size, load or calculation of its own.
 *
 * A plan that states no structure (no load-bearing wall, column, grid, beam, span or foundation)
 * has no structure sheet.
 */
import { planFloors, planHasStructure } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { lead, textNode, TEXT_MM, wrap } from '../drawingSheet'
import { scaleText } from '../drawingPapers'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { PANELLED_WIDTH, withPanel, type SetPanel } from './panel'
import { PLAN_TURNS } from './plans'

/** The plan as the structure sheet draws it: without its furniture and fittings. */
export function structurePlan(plan: FloorPlan): FloorPlan {
  if (plan.items === undefined) return plan
  const { items: _items, ...rest } = plan
  void _items
  return rest
}

/** The note beside the title block, wrapped to its width. */
function notePanel(context: SetContext): SetPanel {
  const words = say(context.language, 'sheet.set.structure.note')
  const lines = (width: number): string[] => wrap(context.measure, words, TEXT_MM.note, width)
  return {
    height: (width) => lines(width).length * lead(TEXT_MM.note) + 1,
    nodes: (x, y, width) => lines(width).map((line, i) => textNode(x, y + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'structure-note' })),
  }
}

async function structure(context: SetContext): Promise<SetPage[]> {
  const { loaded, settings, measure, language, date } = context
  if (!planHasStructure(loaded.plan)) return []
  const { drawingSheets } = await import('../drawingSheet')
  const floors = planFloors(loaded.plan)
  const title = (floor: string): string => say(language, 'sheet.set.structure.title', { floor: floors.find((one) => one.id === floor)?.name ?? floor })
  const panel = notePanel(context)
  const scale = settings.scales.plan ?? context.planScale ?? undefined
  const set = drawingSheets({ ...loaded, plan: structurePlan(loaded.plan) }, {
    paper: context.paper.name,
    split: true,
    roomSizes: false,
    ...(scale === undefined ? {} : { scale }),
    // SHT-88: turned a quarter, as the plans are, when it fits the paper at their scale only so.
    turns: PLAN_TURNS,
  }, {
    project: context.project,
    date,
    language,
    measure,
    plain: true,
    north: settings.north,
    orientation: 'landscape',
    blockWidth: PANELLED_WIDTH,
    block: (_words, width, floor, at) => withPanel(width, (own) => context.block(title(floor), scaleText(at), own), panel),
    // The rooms by name only: no area and no size of a room, as no figure but the setting out is the sheet's.
    picture: { look: SET_LOOK, showDimensions: true, labels: { sizes: false }, show: { title: false, key: false, areas: false } },
  })
  return set.sheets.map((sheet) => ({
    family: 'structure',
    title: title(sheet.floor),
    scale: scaleText(sheet.scale),
    ratio: sheet.scale,
    paper: sheet.paper,
    nodes: sheet.nodes,
    number: '',
    floor: sheet.floor,
    ...(sheet.part === null ? {} : { part: sheet.part }),
  }))
}

export const structureFamily: SetFamily = { pages: structure }
