/**
 * SHT-66: the sections of the construction set: section A along the building and B across it,
 * cut where the plans mark them (`sheetSectionLines`), at one true scale, each titled by its
 * letter. In the set's look: black on white, the cut heaviest. What a section takes that the plan
 * does not state is drawn as the section draws it, and not written on the sheet.
 *
 * SHT-76: drafted, never a tone: each cut part paper inside the heaviest pen, hatched by what it is
 * made of, and at 1:50 and larger in its layers, a stated build-up's each with the hatch the
 * types sheet draws it with (`layerHatches`), so a layer reads the same on both sheets.
 */
import { planSection } from '@ongrid/floorplan/geometry'
import { decimalFor, say } from '@ongrid/floorplan/messages'
import { sectionFraming } from '@ongrid/viewer/src/picture/section'
import { sectionTitle } from '@ongrid/viewer/src/picture/sideTitle'
import { DRAWING_PIXEL_PT, drawnPixels, keptSectionPicture, pointsPerMetre, sheetSectionLines } from '../sideDrawings'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { packedSidePages, type SideItem } from './sides'
import { layerHatches } from './types'

/** SHT-101: the sections to lay out, one a line the plans mark, for the family and for the paper the set is chosen on. */
export function sectionItems(context: Pick<SetContext, 'loaded' | 'language'>): SideItem[] {
  const { plan } = context.loaded
  const language = context.language
  const words = { language, decimal: decimalFor(language) }
  const layerHatch = layerHatches(plan)
  return sheetSectionLines(plan).map((cut) => {
    const section = planSection(plan, cut.line)
    const frame = (scale: number) => sectionFraming(plan, section, DRAWING_PIXEL_PT / pointsPerMetre(scale), { language, dimensions: false })
    return {
      title: sectionTitle(cut.label, words),
      frame,
      grow: 1,
      stands: false,
      view: `section:${cut.label}`,
      draw: (scale: number) => {
        const { width, height } = drawnPixels(frame(scale), 1, scale)
        return keptSectionPicture(plan, cut.line, { width, height, look: SET_LOOK, paperScale: scale, label: cut.label, dimensions: false, headroom: false, language, layerHatch })
      },
    }
  })
}

function sections(context: SetContext): SetPage[] {
  return packedSidePages(context, 'sections', say(context.language, 'sheet.set.sections'), sectionItems(context), context.settings.scales.section)
}

export const sectionsFamily: SetFamily = { pages: sections }
