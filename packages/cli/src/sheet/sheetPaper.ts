/**
 * SHT-46: the page a client sheet is laid out on, in PDF points. A3 landscape is VEW-7's sheet,
 * its numbers the ones `pdf.ts` always had; A4 portrait and square are for portals and screens.
 *
 * On A3 landscape and square a floor's plan stands at the left with its table beside it; on A4
 * portrait it stands above its table, across the page. Either way every floor page draws its plan
 * at one size, so every floor keeps one scale (`floorPictureBox`).
 */
import { SHEET_PAPERS, type SheetPaper } from '@ongrid/floorplan/types/sheet'
import { PLAN_BOX } from './pages'

export interface PageFrame {
  readonly paper: SheetPaper
  readonly width: number
  readonly height: number
  readonly margin: number
  /** The width between the margins. */
  readonly textWidth: number
  /** Where the column beside a floor's plan starts, and its width; the text's when the plan stands above. */
  readonly sideX: number
  readonly sideWidth: number
  /** Nothing flows below this: the footer's rule, and the disclaimer above it, are under it. */
  readonly limit: number
  /** The cover's 3D picture, at least and at most this tall. */
  readonly coverImage: { readonly min: number; readonly max: number }
  /** The largest box a floor's plan is drawn in, in `PLAN_BOX`'s shape, and whether it stands above its table. */
  readonly plan: { readonly width: number; readonly height: number; readonly above: boolean }
  /** The cover's figures: the size of a value and of its label. */
  readonly figure: { readonly value: number; readonly label: number }
}

/** The disclaimer's lines above the footer's rule: at most this many, this far apart. */
export const DISCLAIMER_LINES = 3
export const DISCLAIMER_LEADING = 8

/** The gap between the plan's box and the column beside it. */
const PLAN_GAP = 40

function frame(paper: SheetPaper, width: number, height: number, margin: number, plan: { width: number; above: boolean }, coverImage: PageFrame['coverImage'], figure: PageFrame['figure']): PageFrame {
  const textWidth = width - 2 * margin
  const sideX = plan.above ? margin : margin + plan.width + PLAN_GAP
  return {
    paper, width, height, margin, textWidth, sideX,
    sideWidth: plan.above ? textWidth : width - sideX - margin,
    limit: height - margin - 6,
    coverImage,
    plan: { width: plan.width, height: (plan.width * PLAN_BOX.height) / PLAN_BOX.width, above: plan.above },
    figure,
  }
}

const FRAMES: Readonly<Record<SheetPaper, PageFrame>> = {
  'A3 landscape': frame('A3 landscape', 1191, 842, 48, { width: PLAN_BOX.width, above: false }, { min: 220, max: 430 }, { value: 30, label: 11 }),
  // A4 is 210 by 297 mm.
  'A4 portrait': frame('A4 portrait', 595, 842, 36, { width: 595 - 2 * 36, above: true }, { min: 160, max: 380 }, { value: 18, label: 8 }),
  'square': frame('square', 842, 842, 40, { width: 470, above: false }, { min: 180, max: 330 }, { value: 22, label: 9 }),
}

/** VEW-7's own page: A3 landscape. */
export const A3_FRAME = FRAMES['A3 landscape']

/**
 * The frame a sheet is laid out in: its paper's, A3 landscape when it names none. A disclaimer
 * takes its lines off the bottom of the space the pages flow in.
 */
export function pageFrame(sheet: { readonly paper?: SheetPaper; readonly brand?: { readonly disclaimer?: string } }): PageFrame {
  const base = FRAMES[sheet.paper ?? 'A3 landscape']
  if (sheet.brand?.disclaimer === undefined) return base
  return { ...base, limit: base.limit - DISCLAIMER_LINES * DISCLAIMER_LEADING - 6 }
}

export { SHEET_PAPERS, type SheetPaper }
