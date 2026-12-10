/**
 * SHT-69: the roof plan of the construction set, as an office draws it: every roof seen from
 * above with its overhangs, its ridges, hips and valleys, an arrow down each slope with its pitch,
 * the gutters and downpipes its drainage states (C50), its eaves dimensions, and the outline of
 * the walls below dashed. Every line and figure is the core's (`roofPlan`, `roofDimensions`); the
 * drawing is the viewer's (`roofPlanNodes`, `roofPlanSheetNodes`); nothing is measured here.
 *
 * It is drawn at the plans' scale (or the plans' scale the settings give), else the next usual
 * one the set's paper holds it at, on one page laid out as the site plan's (`oneDrawingPage`).
 * A plan none of whose floors states its roof has no roof plan in the set: the flat roof Grid lays
 * on walls the plan leaves unroofed is no design of the person's to draw.
 *
 * Pure: a loaded plan in, pages out, the same pages for the same plan.
 */
import { computeBounds, planFloors, roofPlan } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { roofDimensionsReach, roofPlanNodes, roofPlanSheetNodes } from '@ongrid/viewer/src/picture/roofPlan'
import { scaleText } from '../drawingSheet'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { sideScales } from './sides'
import { drawingWordsOf, oneDrawingPage } from './site'

/** The paper the roof plan keeps round the roofs on the sides with no dimensions, in drawing pixels. */
const ROOF_REACH_PX = 16

function roofPages(context: SetContext): SetPage[] {
  const { plan } = context.loaded
  const drawn = roofPlan(plan)
  if (drawn.bounds === null || !drawn.roofs.some((roof) => roof.shape !== null)) return []
  const { words, units } = drawingWordsOf(context)
  const language = context.language
  const floors = planFloors(plan)
  const floorName = (id: string): string => floors.find((floor) => floor.id === id)?.name ?? id
  const notes = [
    ...(drawn.roofs.some((roof) => roof.walls.length > 0) ? [say(language, 'sheet.roof.walls')] : []),
    ...(drawn.gutters.length > 0 || drawn.downpipes.length > 0 ? [say(language, 'sheet.roof.drainage')] : []),
    ...drawn.noEaves.map((miss) => say(language, 'sheet.roof.noEaves', { floor: floorName(miss.floor), side: say(language, `describe.way.${miss.side}`) })),
  ]
  const points = [drawn.bounds.min, drawn.bounds.max, ...drawn.roofs.flatMap((roof) => roof.walls.flatMap((piece) => piece.outline)), ...drawn.downpipes.map((pipe) => pipe.at)]
  const reach = roofDimensionsReach(drawn) + ROOF_REACH_PX
  const scales = sideScales(context, context.settings.scales.plan)
  const north = typeof plan.north === 'number' && Number.isFinite(plan.north) ? (plan.north * Math.PI) / 180 : null
  return [oneDrawingPage(context, {
    family: 'roof',
    title: say(language, 'drawing.roof.title'),
    frame: computeBounds(points),
    reach: { left: reach, right: ROOF_REACH_PX, bottom: reach, top: ROOF_REACH_PX },
    scales,
    fallback: [],
    scaleUp: (asked, scale) => say(language, 'sheet.set.scaleUp', { asked: scaleText(asked), scale: scaleText(scale), paper: context.paper.name }),
    draw: (scale, mpp) => [...roofPlanNodes(drawn, SET_LOOK, mpp, words, scale), ...roofPlanSheetNodes(drawn, SET_LOOK, mpp, units, scale)],
    notes,
    north,
  })]
}

export const roofFamily: SetFamily = { pages: roofPages }
