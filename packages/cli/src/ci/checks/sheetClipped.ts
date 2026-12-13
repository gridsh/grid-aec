/**
 * SHT-99: no text of the construction set cut short, as the set prints it (`sheet/set/printed.ts`):
 *
 * - `sheet/text-clipped`: a text whose ink runs past the box of the drawing it is in (the drawing's
 *   clip, which cuts it off there) or past the paper's edge, by more than `sheetTextTouch`: a
 *   level's word and its figure cut by an elevation's frame, a label past the sheet. Each finding
 *   names the sheet and the text, what cuts it and by how much on which side, in tenths of a
 *   millimetre.
 *
 * It is Grid's layout, and warns (`SHEET_LAYOUT_SEVERITY`), as a text over a line does.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { name, said, type Value } from '@ongrid/floorplan/messages'
import type { Clip, Point, PrintedPage, PrintedText } from '../../sheet/set/printed'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, paperMm, sheetLabel, sheetWhere, SHEET_LAYOUT_SEVERITY } from './sheetCommon'

const TOUCH = tolerance('sheetTextTouch')

export type ClipSide = 'left' | 'right' | 'top' | 'bottom'

/** How far a text's ink runs past a box, on the side it runs furthest past; null when it runs past by no more than the touch. */
export function pastBox(points: readonly Point[], box: Clip): { readonly side: ClipSide; readonly by: number } | null {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const past: readonly (readonly [ClipSide, number])[] = [
    ['left', box.minX - Math.min(...xs)],
    ['right', Math.max(...xs) - box.maxX],
    ['top', box.minY - Math.min(...ys)],
    ['bottom', Math.max(...ys) - box.maxY],
  ]
  const [side, by] = past.reduce((a, b) => (b[1] > a[1] ? b : a))
  return by > TOUCH ? { side, by } : null
}

/** Whether some of a text's ink lies inside a box by more than the touch. */
function overlaps(points: readonly Point[], box: Clip): boolean {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return Math.max(...xs) - box.minX > TOUCH && box.maxX - Math.min(...xs) > TOUCH && Math.max(...ys) - box.minY > TOUCH && box.maxY - Math.min(...ys) > TOUCH
}

/** The paper of a printed page, as its paper's white shape gives it; null where it has none. */
function paperOf(page: PrintedPage): Clip | null {
  const paper = page.covers.find((cover) => cover.parts[0] === 'paper') ?? page.fills.find((fill) => fill.parts[0] === 'paper')
  if (paper === undefined) return null
  const xs = paper.points.map((p) => p.x)
  const ys = paper.points.map((p) => p.y)
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

/** What cuts a text short, and by how much: its drawing's frame, else the paper's edge; null for neither. */
export function textCut(text: PrintedText, paper: Clip | null): { readonly by: 'frame' | 'edge'; readonly side: ClipSide; readonly past: number } | null {
  // A text wholly outside its drawing's box prints nothing: it is no text cut short.
  if (text.clip !== null && !overlaps(text.box, text.clip)) return null
  const inFrame = text.clip === null ? null : pastBox(text.box, text.clip)
  if (inFrame !== null) return { by: 'frame', side: inFrame.side, past: inFrame.by }
  const onPaper = paper === null ? null : pastBox(text.box, paper)
  return onPaper === null ? null : { by: 'edge', side: onPaper.side, past: onPaper.by }
}

const sideSaid = (side: ClipSide): Value => said(`ci.clip.side.${side}`)

function clippedTexts(sheet: CiSheet): CiFinding[] {
  const paper = paperOf(sheet.printed)
  return sheet.printed.texts.flatMap((text) => {
    const cut = textCut(text, paper)
    if (cut === null) return []
    return [finding({
      code: 'sheet/text-clipped',
      severity: SHEET_LAYOUT_SEVERITY,
      where: [sheetWhere(sheet)],
      about: sheetLabel(sheet),
      found: words(cut.by === 'frame' ? 'ci.found.textClippedFrame' : 'ci.found.textClippedEdge', { text: name(text.text), by: paperMm(cut.past), side: sideSaid(cut.side) }),
      fits: words(cut.by === 'frame' ? 'ci.fits.textClippedFrame' : 'ci.fits.textClippedEdge'),
      fix: fixOf('sheet/text-clipped'),
    })]
  })
}

export const sheetClippedCheck: CiCheck = {
  name: words('ci.check.sheetClipped'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    return sheets === null ? [] : sheets.flatMap(clippedTexts)
  },
}
