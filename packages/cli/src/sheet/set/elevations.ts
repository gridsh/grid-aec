/**
 * SHT-66: the elevations of the construction set: every side of the building the plan draws, as
 * seen from outside, at one true scale, each titled as a planner titles it ("North elevation").
 * In the set's look: black on white, no shadow and no tint.
 */
import { planFacade } from '@ongrid/floorplan/geometry'
import { decimalFor } from '@ongrid/floorplan/messages'
import { COMPASS_SIDES } from '@ongrid/floorplan/types/floorplan'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { facadeFraming } from '@ongrid/viewer/src/picture/facade'
import { elevationTitle } from '@ongrid/viewer/src/picture/sideTitle'
import { say } from '@ongrid/floorplan/messages'
import { drawnPixels, keptFacadePicture } from '../sideDrawings'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { packedSidePages, type SideItem } from './sides'

/** SHT-101: the elevations to lay out, one a side the plan draws, for the family and for the paper the set is chosen on. */
export function elevationItems(context: Pick<SetContext, 'loaded' | 'language'>): SideItem[] {
  const { plan } = context.loaded
  const language = context.language
  const words = { language, decimal: decimalFor(language) }
  const grow = 1 + 2 * FRAME_MARGIN
  return COMPASS_SIDES.map((side) => ({ side, facade: planFacade(plan, side) }))
    .filter(({ facade }) => facade.extent !== null)
    .map(({ side, facade }) => ({
      title: elevationTitle(plan, facade, words),
      frame: () => facadeFraming(facade),
      grow,
      stands: true,
      view: `elevation:${side}`,
      // SHT-88: the elevations of a row stand on one ground line.
      ground: facade.ground.level,
      draw: (scale: number) => {
        const { width, height } = drawnPixels(facadeFraming(facade), grow, scale)
        return keptFacadePicture(plan, { side, width, height, look: SET_LOOK, paperScale: scale, shadows: false, caption: false, language })
      },
    }))
}

function elevations(context: SetContext): SetPage[] {
  return packedSidePages(context, 'elevations', say(context.language, 'sheet.set.elevations'), elevationItems(context), context.settings.scales.elevation)
}

export const elevationsFamily: SetFamily = { pages: elevations }
