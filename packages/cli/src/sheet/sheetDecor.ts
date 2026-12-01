/**
 * SHT-46: what `pdf.ts` draws for a client sheet's views pages and the author's branding. Every
 * picture still comes from `drawStill`, through the camera record of each saved view (VEW-3), as
 * `grid draw --view` takes it; the logo is the person's own file, drawn as it is.
 *
 * The branding: a bar in the brand colour across each page's top, the logo at the cover's top
 * right and before each footer's label, the author after it, and the disclaimer above each
 * footer's rule, in the space `pageFrame` keeps for it.
 */
import type { Image, SKRSContext2D } from '@napi-rs/canvas'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { drawStill } from '../draw/drawStill'
import { SANS, sheetFont } from './fonts'
import { DISCLAIMER_LEADING, DISCLAIMER_LINES, type PageFrame } from './sheetPaper'
import type { ViewsPicture } from './viewsPages'

type Ctx = SKRSContext2D
/** A picture drawn once by `make` and kept by its name, as `pdf.ts` keeps a page's pictures. */
type Pictures = (name: string, make: () => Promise<Uint8Array>) => Promise<Image>

/** The ink and the quiet grey of `pdf.ts`. */
const INK = '#2f2f2b'
const QUIET = '#77746c'

/** The space between views, a caption's size, its lines at most and their leading, in points; a view's shape. */
const VIEW_GAP = 18
const CAPTION = { size: 10, lines: 3, leading: 12 } as const
const CAPTION_SPACE = 8 + CAPTION.lines * CAPTION.leading
const VIEW_ASPECT = 3 / 2

/** The bar across a page's top, and the logo's height on the cover and in a footer, in points. */
const BAR = 6
const COVER_LOGO = { height: 34, width: 180 } as const
const FOOTER_LOGO = { height: 12, width: 60 } as const

function font(ctx: Ctx, size: number, weight: 400 | 600 = 400): void {
  ctx.font = sheetFont(SANS, size, weight)
  ctx.textRendering = 'optimizeSpeed'
}

/** Greedy lines of a text at a width, at most `most`; the last one cut with an ellipsis when more is left. */
function lines(ctx: Ctx, text: string, width: number, most: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const joined = line === '' ? word : `${line} ${word}`
    if (line !== '' && ctx.measureText(joined).width > width) { out.push(line); line = word } else line = joined
  }
  if (line !== '') out.push(line)
  if (out.length <= most) return out
  let last = out[most - 1]!
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1)
  return [...out.slice(0, most - 1), `${last.trimEnd()}…`]
}

/** A box in points. */
export interface Cell { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/**
 * Where each view's picture goes in a box: the columns and rows that give `perPage` pictures of
 * one shape the most width, each centred in its cell with room under it for its caption.
 */
export function viewCells(perPage: number, box: Cell): Cell[] {
  let best: { cols: number; cellW: number; cellH: number; w: number; h: number } | null = null
  for (let cols = 1; cols <= perPage; cols++) {
    const rows = Math.ceil(perPage / cols)
    const cellW = (box.width - (cols - 1) * VIEW_GAP) / cols
    const cellH = (box.height - (rows - 1) * VIEW_GAP) / rows
    const h = Math.max(1, Math.min(cellH - CAPTION_SPACE, cellW / VIEW_ASPECT))
    const w = h * VIEW_ASPECT
    if (best === null || w > best.w) best = { cols, cellW, cellH, w, h }
  }
  const { cols, cellW, cellH, w, h } = best!
  return Array.from({ length: perPage }, (_, i) => ({
    x: box.x + (i % cols) * (cellW + VIEW_GAP) + (cellW - w) / 2,
    y: box.y + Math.floor(i / cols) * (cellH + VIEW_GAP),
    width: w,
    height: h,
  }))
}

/** A views page: each saved view's still in its cell, its caption under it. */
export async function drawViews(ctx: Ctx, plan: FloorPlan, picture: ViewsPicture, top: number, f: PageFrame, pictures: Pictures): Promise<void> {
  const cells = viewCells(picture.perPage, { x: f.margin, y: top, width: f.textWidth, height: f.limit - top })
  for (const [i, view] of picture.views.entries()) {
    const cell = cells[i]!
    const still = await pictures(`view ${i}`, () => drawStill(plan, { camera: view.camera, width: Math.round(cell.width), height: Math.round(cell.height), scale: 2, label: false }))
    ctx.drawImage(still, cell.x, cell.y, cell.width, cell.height)
    font(ctx, CAPTION.size)
    ctx.fillStyle = INK
    lines(ctx, view.caption, cell.width, CAPTION.lines).forEach((line, n) => ctx.fillText(line, cell.x, cell.y + cell.height + 14 + n * CAPTION.leading))
  }
}

/** The bar in the brand colour across the page's top. */
export function brandBar(ctx: Ctx, colour: string, f: PageFrame): void {
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, f.width, BAR)
}

/** A logo's size within a box, its shape kept. */
function logoSize(logo: Image, most: { readonly height: number; readonly width: number }): { width: number; height: number } {
  const k = Math.min(most.height / logo.height, most.width / logo.width)
  return { width: logo.width * k, height: logo.height * k }
}

/** The logo at the cover's top right, above the title. */
export function coverLogo(ctx: Ctx, logo: Image, f: PageFrame): void {
  const { width, height } = logoSize(logo, COVER_LOGO)
  ctx.drawImage(logo, f.width - f.margin - width, f.margin - 22, width, height)
}

/**
 * Before a footer's label: the logo and the author, then where the label starts. Above the
 * footer's rule: the disclaimer, in at most `DISCLAIMER_LINES` lines.
 */
export function footerBrand(ctx: Ctx, brand: { readonly author?: string; readonly disclaimer?: string }, logo: Image | null, f: PageFrame, y: number, width: number = f.textWidth): number {
  let x = f.margin
  if (logo !== null) {
    const { width, height } = logoSize(logo, FOOTER_LOGO)
    ctx.drawImage(logo, x, y - height + 2, width, height)
    x += width + 8
  }
  if (brand.author !== undefined) {
    font(ctx, 9, 600)
    ctx.fillStyle = INK
    ctx.fillText(brand.author, x, y)
    x += ctx.measureText(brand.author).width + 12
  }
  if (brand.disclaimer !== undefined) {
    font(ctx, 7)
    ctx.fillStyle = QUIET
    const shown = lines(ctx, brand.disclaimer, width, DISCLAIMER_LINES)
    const rule = f.height - f.margin
    shown.forEach((line, n) => ctx.fillText(line, f.margin, rule - 6 - (shown.length - 1 - n) * DISCLAIMER_LEADING))
  }
  font(ctx, 9)
  ctx.fillStyle = QUIET
  return x
}
