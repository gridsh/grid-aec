/**
 * SHT-66: the plans of the construction set: every floor at one true scale on the set's paper,
 * drawn by the drawing at a true scale (`drawingSheet.ts`, SHT-6 and SHT-20) in the set's look,
 * each with its scale bar, its north arrow (when the plan states north and the settings keep it)
 * and the set's title block. Each plan carries the marks the rest of the set reads it by: the
 * door, window and room marks of the schedules (ARE-15), the lines of the sections (SHT-23) and
 * SHT-72's interior elevation marks.
 * A floor too large for the paper at the scale goes on over pages at that scale.
 */
import { sheetSectionLines } from '../sideDrawings'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { scaleText } from '../drawingPapers'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { SET_BLOCK_WIDTH } from './titleBlock'
import { interiorMarksAsked, interiorViews } from './interiors'

async function plans(context: SetContext): Promise<SetPage[]> {
  const { drawingSheets } = await import('../drawingSheet')
  const { loaded, settings, measure, language, date } = context
  const { dimensions } = settings
  // SHT-72: each room drawn in interior elevation marked with its views' numbers, when the set prints them.
  const interiors = settings.list === null || settings.list.includes('interior-elevations') ? interiorMarksAsked(interiorViews(loaded.plan)) : []
  // SHT-68: the working plan's levels, each room's finished floor from ±0.00, and an elevation mark outside each side.
  const marks = { schedule: scheduleMarkLabels(surveyPlan(loaded.plan)), sections: sheetSectionLines(loaded.plan), levels: true, elevations: true, ...(interiors.length === 0 ? {} : { interiors }) }
  const set = drawingSheets(loaded, {
    paper: context.paper.name,
    split: true,
    roomSizes: dimensions.rooms,
    ...(settings.scales.plan === undefined ? {} : { scale: settings.scales.plan }),
  }, {
    project: context.project,
    date,
    language,
    measure,
    plain: true,
    north: settings.north,
    orientation: 'landscape',
    blockWidth: SET_BLOCK_WIDTH,
    block: (words, width, _floor, scale) => context.block(words.drawing, scaleText(scale), width),
    picture: { look: SET_LOOK, showDimensions: dimensions.overall || dimensions.rooms, marks },
  })
  return set.sheets.map((sheet) => ({
    family: 'plans',
    title: sheet.words.drawing,
    scale: scaleText(sheet.scale),
    ratio: sheet.scale,
    paper: sheet.paper,
    nodes: sheet.nodes,
    number: '',
    floor: sheet.floor,
    ...(sheet.part === null ? {} : { part: sheet.part }),
  }))
}

export const plansFamily: SetFamily = { pages: plans }
