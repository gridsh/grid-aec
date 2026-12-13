/**
 * SHT-99: no text of a composed set cut short, by the rule `sheet/text-clipped` holds Grid's own
 * sheets to (`sheetClipped.ts`), on what the parts file holds of each page:
 *
 * - `pages/text-clipped`: a text drawn in a Grid part whose ink runs past the part's box (its
 *   drawing's frame, which cuts it off there), or any text whose ink runs past the page, by more
 *   than `sheetTextTouch`. Each finding names the page, the text and where it stands, what cuts it
 *   and by how much on which side.
 *
 * It warns: it is the page's layout, as a text over a line is.
 */
import { name, said } from '@ongrid/floorplan/messages'
import type { Box } from '../../sheet/compose/sidecar'
import type { Clip, Point } from '../../sheet/set/printed'
import type { CiCheck } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage } from './pagesRead'
import { PAGES_LAYOUT_SEVERITY } from './pagesText'
import { pastBox } from './sheetClipped'
import { paperMm } from './sheetCommon'

const corners = (box: Box): Point[] => [{ x: box[0], y: box[1] }, { x: box[2], y: box[1] }, { x: box[2], y: box[3] }, { x: box[0], y: box[3] }]
const clipOf = (box: Box): Clip => ({ minX: box[0], minY: box[1], maxX: box[2], maxY: box[3] })
/** Whether two boxes share some of their area. */
const meet = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

export function clippedOnPage(page: ComposedPage): CiFinding[] {
  const paper: Clip = { minX: 0, minY: 0, maxX: page.width, maxY: page.height }
  return page.texts.flatMap((text) => {
    const part = text.part === undefined ? null : page.parts[text.part]?.box ?? null
    // A text wholly outside its part's box prints nothing there: it is no text cut short.
    const inPart = part === null || !meet(text.box, part) ? null : pastBox(corners(text.box), clipOf(part))
    const onPage = inPart === null ? pastBox(corners(text.box), paper) : null
    const cut = inPart ?? onPage
    if (cut === null) return []
    const frame = inPart !== null
    return [finding({
      code: 'pages/text-clipped',
      severity: PAGES_LAYOUT_SEVERITY,
      where: [pageWhere(page)],
      about: pageLabel(page),
      found: words(frame ? 'ci.found.pagesTextClippedFrame' : 'ci.found.pagesTextClippedEdge', { text: name(text.text), place: textPlace(text), by: paperMm(cut.by), side: said(`ci.clip.side.${cut.side}`) }),
      fits: words(frame ? 'ci.fits.textClippedFrame' : 'ci.fits.pagesTextClippedEdge'),
      fix: fixOf('pages/text-clipped'),
    })]
  })
}

export const pagesClippedCheck: CiCheck = {
  name: words('ci.check.pagesClipped'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    return composed === null ? [] : composed.set.pages.flatMap(clippedOnPage)
  },
}
