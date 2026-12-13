/**
 * SHT-66: the plans of the construction set: every floor at one true scale on the set's paper,
 * drawn by the drawing at a true scale (`drawingSheet.ts`, SHT-6 and SHT-20) in the set's look,
 * each with its scale bar, its north arrow (when the plan states north and the settings keep it)
 * and the set's title block. Each plan carries the marks the rest of the set reads it by: the
 * door, window and room marks of the schedules (ARE-15), the lines of the sections (SHT-23) and
 * SHT-72's interior elevation marks.
 * A floor too large for the paper at the scale goes on over pages at that scale.
 *
 * SHT-88: the floors share one frame, the box round all of their drawings, so every floor is at
 * the same scale and in the same place on its sheet, and the plot frames none of them (the site
 * plan keeps it). The scale comes first: the largest usual one (1:50, 1:100, 1:200 …) at which
 * that frame fits the drawing area, upright or else turned a quarter, upright when both fit at the
 * same scale; then the paper is filled round it. A stated scale that does not fit falls to the
 * next usual one that does, and the set's notes say so; only a floor that fits at none is split.
 *
 * SHT-101: the paper is the set's choosing, with the scale, when none is stated (`paperChoice.ts`,
 * by `plansFit`); a stated paper that holds the plans only below 1:50 is said in the notes.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { sheetSectionLines } from '../sideDrawings'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { COMMON_SCALES, scaleText } from '../drawingPapers'
import { inFeet, type DrawingRequest, type DrawingSheetOptions } from '../drawingSheet'
import { IMPERIAL_COMMON } from '../usPapers'
import { say } from '@ongrid/floorplan/messages'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { SET_BLOCK_WIDTH } from './titleBlock'
import { interiorMarksAsked, interiorViews } from './interiors'
import { usualScales } from './sides'
import { heldRuns, heldScale } from './held'

/** SHT-88: the turns a set's floor plans are tried at, in degrees counter-clockwise: upright, then a quarter. */
export const PLAN_TURNS: readonly number[] = [0, 90]

/** SHT-88: the scales the plans are tried at, in turn: the stated one, then each usual one after it; else every usual one, the largest drawing first. */
export function planScales(context: SetContext, stated: number | undefined): number[] {
  if (stated === undefined) return usualScales(context)
  const ladder: readonly number[] = inFeet(context.loaded.plan) ? IMPERIAL_COMMON : COMMON_SCALES
  return [stated, ...ladder.filter((scale) => scale > stated)]
}

/** SHT-101: what the plans are drawn with, but for their scales: the set's look and marks, its title block, every floor in one frame. */
function plansLayout(context: SetContext): { request: Omit<DrawingRequest, 'scale' | 'scales'>; options: DrawingSheetOptions } {
  const { loaded, settings, measure, language, date } = context
  const { dimensions } = settings
  // SHT-72: each room drawn in interior elevation marked with its views' numbers, when the set prints them.
  const interiors = settings.list !== null && settings.list.includes('interior-elevations') ? interiorMarksAsked(interiorViews(loaded.plan)) : []
  // SHT-68: the working plan's levels, each room's finished floor from ±0.00, and an elevation mark outside each side.
  const marks = { schedule: scheduleMarkLabels(surveyPlan(loaded.plan)), sections: sheetSectionLines(loaded.plan), levels: true, elevations: true, ...(interiors.length === 0 ? {} : { interiors }) }
  return {
    request: { paper: context.paper.name, split: true, roomSizes: dimensions.rooms, turns: PLAN_TURNS, frame: 'floors' },
    options: {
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
    },
  }
}

/**
 * SHT-101: whether every floor fits the set's paper whole at the scale, upright or turned, in the
 * one frame the plans share: what the set's paper is chosen by.
 */
export async function plansFit(context: SetContext, scale: number): Promise<boolean> {
  const { drawingSheets, DrawingDoesNotFit } = await import('../drawingSheet')
  const { request, options } = plansLayout(context)
  try {
    drawingSheets(context.loaded, { ...request, split: false, scales: [scale] }, options)
    return true
  } catch (error) {
    if (error instanceof DrawingDoesNotFit) return false
    throw error
  }
}

async function plans(context: SetContext): Promise<SetPage[]> {
  const { drawingSheets } = await import('../drawingSheet')
  const { loaded, settings, language } = context
  const stated = settings.scales.plan
  // SHT-100: after an issue, the plans keep the scale they were printed at; a floor that no longer fits goes on over pages at it.
  const kept = stated === undefined && heldRuns(context.held, planFloors(loaded.plan).map((floor) => `plans:${floor.id}`)) !== null ? heldScale(context.held, 'plans') : undefined
  const { request, options } = plansLayout(context)
  const set = drawingSheets(loaded, {
    ...request,
    ...(stated === undefined ? {} : { scale: stated }),
    ...(kept === undefined ? {} : { scale: kept }),
    scales: kept === undefined ? planScales(context, stated) : [kept],
  }, options)
  // A stated scale that does not fit is said, with the one the plans are printed at.
  const fell = stated !== undefined && set.scale !== stated
  // SHT-101: and so is a stated paper that does not hold them at the working scale (1:50), which a paper of the set's choosing would.
  const working = usualScales(context)[0]!
  const paperFell = stated === undefined && kept === undefined && settings.paperStated === true && set.scale !== working
  const said = fell
    ? [say(language, 'sheet.set.plans.scaleFall', { paper: context.paper.name, from: scaleText(stated), to: scaleText(set.scale) })]
    : paperFell ? [say(language, 'sheet.set.plans.scaleFall', { paper: context.paper.name, from: scaleText(working), to: scaleText(set.scale) })] : []
  return set.sheets.map((sheet, i) => ({
    family: 'plans',
    title: sheet.words.drawing,
    scale: scaleText(sheet.scale),
    ratio: sheet.scale,
    paper: sheet.paper,
    nodes: sheet.nodes,
    number: '',
    floor: sheet.floor,
    ...(sheet.part === null ? {} : { part: sheet.part }),
    ...(i === 0 && said.length > 0 ? { said } : {}),
  }))
}

export const plansFamily: SetFamily = { pages: plans }
