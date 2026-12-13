/**
 * SHT-101: the paper of a set no setting states a paper for, chosen with its scale. The working
 * scale comes first: 1:50 (1/4" = 1'-0" for a plan in feet) for the floor plans, the elevations
 * and the sections, as a working set draws them. The paper is the smallest of the template's
 * series (A3, A2, A1; or ANSI B, C, D) on which the largest of those drawings fits at that scale:
 * every floor whole in the plans' one frame, upright or turned, and each elevation and section
 * alone on a sheet with its title. Only when no paper up to A1 (ANSI D) holds them does the scale
 * fall to the next usual one (1:100), and the paper is chosen again for it. A scale a setting
 * states is the one its drawings are measured at; the elevations and sections are measured at the
 * plans' scale, as they are laid out from it (`sides.ts`).
 *
 * The whole set keeps the one paper. A set that fits at no usual scale on any of them keeps the
 * template's paper, and its floors go on over pages as before.
 */
import type { SetTemplate } from '@ongrid/floorplan/types/sheet'
import { say } from '@ongrid/floorplan/messages'
import type { PaperName } from '../drawingPapers'
import type { SetContext } from './context'
import { elevationItems } from './elevations'
import { setPaperOf, type SetPaper } from './page'
import { plansFit } from './plans'
import { sectionItems } from './sections'
import { sidesFit, usualScales } from './sides'

/** The papers a set of each template is chosen among, smallest first: from the template's own up to A1 or ANSI D. */
export const SET_PAPER_SERIES: Readonly<Record<SetTemplate, readonly PaperName[]>> = {
  iso: ['A3', 'A2', 'A1'],
  us: ['ANSI B', 'ANSI C', 'ANSI D'],
}

/** The paper chosen, and the plans' scale it was chosen for. */
export interface PaperChoice {
  readonly paper: PaperName
  readonly scale: number
}

/**
 * The paper and the plans' scale a set is printed at: the largest usual scale (1:50 first) at
 * which some paper of the series holds the plans, the elevations and the sections the set prints,
 * and the smallest such paper; null when none does at any usual scale, or the set prints no plans.
 */
export async function chosenPaper(context: SetContext, families: readonly string[]): Promise<PaperChoice | null> {
  if (!families.includes('plans')) return null
  const { scales: stated, template } = context.settings
  const series = SET_PAPER_SERIES[template]
  const sides = [
    ...(families.includes('elevations') ? [{ stated: stated.elevation, fits: sidesFit(context, say(context.language, 'sheet.set.elevations'), elevationItems(context)) }] : []),
    ...(families.includes('sections') ? [{ stated: stated.section, fits: sidesFit(context, say(context.language, 'sheet.set.sections'), sectionItems(context)) }] : []),
  ]
  // A stated plan scale is the only one the plans are measured at.
  const scales = stated.plan === undefined ? usualScales(context) : [stated.plan]
  for (const scale of scales) {
    for (const name of series) {
      const paper: SetPaper = setPaperOf(name)
      if (!sides.every((side) => side.fits(paper, side.stated ?? scale))) continue
      if (await plansFit({ ...context, paper }, scale)) return { paper: name, scale }
    }
  }
  return null
}
