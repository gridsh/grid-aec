/**
 * VEW-105: a floor plan drawn at a stated paper scale (1:50, 1:100 or 1:200) and, when asked, on a
 * stated paper (A4 to A0), for `grid_view kind=plan` and `grid draw`.
 *
 * The picture is laid out at the scale as the sheet lays its drawings out (`drawnPixels`: a
 * picture pixel is `DRAWING_PIXEL_PT` points on the paper), so a plan, an elevation and a section
 * at one scale have one number of pixels a metre; it is drawn with that scale's pen set
 * (`paperScale`), never one worked out from a fitted size, and carries the band the viewer makes
 * (`atPaperScale`): its title with the scale, a scale bar and the north point. With a paper and no
 * scale, the largest scale at which the whole picture fits the paper inside the sheet's margin is
 * taken; with both, a picture that does not fit is refused, naming what does.
 */
import { limit, resolveFloor, type FloorPlan } from '@ongrid/floorplan/geometry'
import { DEFAULT_LANGUAGE, joined, say, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { fileHeight, pictureFrame, planPicture, type Picture, type PictureOptions } from '@ongrid/viewer/src/picture'
import { displayOfPicture } from '@ongrid/viewer/src/picture/planSvg'
import { atPaperScale, planPaperLeastWidth, planPaperTitle, type PlanPaperBand } from '@ongrid/viewer/src/picture/planPaper'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { PAPERS, PAPER_NAMES, VIEW_PAPER_SCALES, scaleText, type IsoPaperName as PaperName } from '../sheet/drawingPapers'
import { DRAWING_PIXEL_PT, drawnPixels, pointsPerMetre } from '../sheet/sideDrawings'

/** The margin round a sheet's drawing area, in millimetres: the sheet's own (`MARGIN` in `drawingSheet.ts`). */
export const PAPER_MARGIN_MM = 10
/** A picture pixel's size on the paper, in millimetres. */
const PIXEL_MM = (DRAWING_PIXEL_PT * 25.4) / 72
/** The pixels to the inch a picture at a paper scale prints at to measure true, at one PNG pixel a picture pixel. */
export const PAPER_PPI = 72 / DRAWING_PIXEL_PT

/** What a plan at a paper scale is asked for: the scale, the paper, or both. */
export interface PaperAsk {
  /** N in 1:N, one of `VIEW_PAPER_SCALES`. */
  readonly scale?: number
  readonly paper?: PaperName
  /** With a paper and no scale: the most picture pixels a side may have, so a scale past it is not picked. */
  readonly most?: number
}

/** A plan's picture at a paper scale, with what its band holds and how it sits on the paper. */
export interface PlanPaperPicture {
  readonly picture: Picture
  readonly scale: number
  readonly band: PlanPaperBand
  /** The paper asked for and the way round the picture fits it; null when no paper was asked. */
  readonly paper: { readonly name: PaperName; readonly orientation: 'portrait' | 'landscape' } | null
  /** The scale was picked for the paper, not asked. */
  readonly picked: boolean
  /** The whole picture on the paper, in millimetres, its bands and label included. */
  readonly printed: { readonly width: number; readonly height: number }
}

/** Thrown when the picture does not fit the paper asked: the words name what does. */
export class PaperDoesNotFit extends Error {
  override readonly name = 'PaperDoesNotFit'
}

/** The picture's options at a scale: its floor resolved, the pen set of the scale, no size of its own. */
function atScale(plan: FloorPlan, options: PictureOptions, scale: number): PictureOptions & { floor: string } {
  const rest: PictureOptions = Object.fromEntries(Object.entries(options).filter(([key]) => key !== 'width' && key !== 'height'))
  return { ...rest, floor: resolveFloor(plan, options.floor), paperScale: scale }
}

/**
 * The picture's pixels at 1:N: what it frames, with the view's margin, as the sheet sizes its
 * drawings, and never narrower than its band needs (the scale holds: the frame only widens).
 */
export function planPaperPixels(plan: FloorPlan, options: PictureOptions, scale: number, paper?: PaperName): { readonly width: number; readonly height: number } {
  const asked = atScale(plan, options, scale)
  const drawn = drawnPixels(pictureFrame(plan, asked), 1 + 2 * FRAME_MARGIN, scale)
  const words = wordsOf(displayOfPicture(plan, asked))
  const title = planPaperTitle(plan, asked.floor, { scale, ...(paper === undefined ? {} : { paper }) }, words)
  const least = planPaperLeastWidth(title, DRAWING_PIXEL_PT / pointsPerMetre(scale), scale, words)
  return { width: Math.max(drawn.width, least), height: drawn.height }
}

/** Millimetres on the paper of a size in picture pixels. */
const inMillimetres = (width: number, height: number): { width: number; height: number } => ({ width: width * PIXEL_MM, height: height * PIXEL_MM })

/** The way round a size fits a paper inside its margin, portrait first, or null when it fits neither. */
export function paperOrientation(size: { readonly width: number; readonly height: number }, paper: PaperName): 'portrait' | 'landscape' | null {
  const { width, height } = PAPERS[paper]
  const fits = (w: number, h: number): boolean => size.width <= w - 2 * PAPER_MARGIN_MM && size.height <= h - 2 * PAPER_MARGIN_MM
  if (fits(width, height)) return 'portrait'
  if (fits(height, width)) return 'landscape'
  return null
}

/** One floor of a plan at a paper scale, its band under it. */
function drawnAt(plan: FloorPlan, options: PictureOptions, scale: number, paper: PaperName | undefined, label: boolean): { picture: Picture; band: PlanPaperBand; printed: { width: number; height: number } } {
  const asked = atScale(plan, options, scale)
  const laid = planPicture(plan, { ...asked, ...planPaperPixels(plan, options, scale, paper) })
  const words = wordsOf(displayOfPicture(plan, asked))
  const { picture, band } = atPaperScale(laid, plan, asked.floor, { scale, ...(paper === undefined ? {} : { paper }) }, words)
  return { picture, band, printed: inMillimetres(picture.width, fileHeight(picture, label)) }
}

/**
 * One floor at the paper scale asked, or, with a paper alone, at the largest of 1:50, 1:100 and
 * 1:200 at which the whole picture fits it. `label` says whether the file carries the caption
 * band (it does unless a page round it carries the label). Throws `PaperDoesNotFit` when the paper
 * asked holds it at no scale asked. Asked neither, it is drawn at 1:50.
 */
export function planPaperPicture(plan: FloorPlan, options: PictureOptions, ask: PaperAsk, label = true): PlanPaperPicture {
  const paper = ask.paper
  const scales = ask.scale !== undefined ? [ask.scale] : [...VIEW_PAPER_SCALES]
  const tried: { scale: number; printed: { width: number; height: number } }[] = []
  for (const scale of scales) {
    // The drawing alone before any band: a scale whose drawing passes the paper is not drawn.
    const bare = planPaperPixels(plan, options, scale, paper)
    const tooMany = ask.most !== undefined && Math.max(bare.width, bare.height) > ask.most
    if (paper !== undefined && ask.scale === undefined && (tooMany || paperOrientation(inMillimetres(bare.width, bare.height), paper) === null)) {
      tried.push({ scale, printed: inMillimetres(bare.width, bare.height) })
      continue
    }
    const drawn = drawnAt(plan, options, scale, paper, label)
    if (paper === undefined) return { ...drawn, scale, paper: null, picked: false }
    const orientation = paperOrientation(drawn.printed, paper)
    if (orientation !== null) return { ...drawn, scale, paper: { name: paper, orientation }, picked: ask.scale === undefined }
    tried.push({ scale, printed: drawn.printed })
  }
  throw new PaperDoesNotFit(notFitWords(plan, options, ask, tried[0]!))
}

/** Why the paper does not hold the plan, with the scales that fit it or the papers that take it. */
function notFitWords(plan: FloorPlan, options: PictureOptions, ask: PaperAsk, first: { scale: number; printed: { width: number; height: number } }): string {
  const paper = ask.paper!
  const words = (key: MessageKey, values: Values): string => say(DEFAULT_LANGUAGE, key, values)
  const fitsOn = (scale: number, on: PaperName): boolean => {
    const bare = planPaperPixels(plan, options, scale, on)
    return paperOrientation(inMillimetres(bare.width, bare.height), on) !== null
  }
  // Where it fits, by the drawing alone: an agent asks again and the band is checked then.
  const scalesHere = ask.scale === undefined ? [] : VIEW_PAPER_SCALES.filter((scale) => scale !== ask.scale && fitsOn(scale, paper))
  const papers = PAPER_NAMES.filter((name) => PAPERS[name].width * PAPERS[name].height > PAPERS[paper].width * PAPERS[paper].height)
  const scale = ask.scale ?? VIEW_PAPER_SCALES[VIEW_PAPER_SCALES.length - 1]
  const larger = papers.find((name) => fitsOn(scale, name))
  const fits = scalesHere.length > 0
    ? words('view.paper.fitsAt', { paper, scales: joined(scalesHere.map(scaleText), 'join.or') })
    : larger !== undefined
      ? words('view.paper.fitsOn', { scale: scaleText(scale), papers: larger })
      : words('view.paper.none', { papers: joined(PAPER_NAMES, 'join.comma', 'join.or') })
  return words('view.paper.tooSmall', {
    scale: scaleText(first.scale),
    width: String(Math.round(first.printed.width)),
    height: String(Math.round(first.printed.height)),
    paper,
    margin: String(PAPER_MARGIN_MM),
    fits,
  })
}

/**
 * The lines that say how the picture was drawn, in English, for an answer or standard error:
 * the scale, its pixels a metre, the band, and the paper and print size. `pixelScale` is the
 * PNG's pixels per picture pixel.
 */
export function planPaperLines(drawn: PlanPaperPicture, pixelScale = 1): string[] {
  const { picture, band, scale } = drawn
  const pxPerMetre = (picture.width / picture.view.width) * pixelScale
  const north = band.north === null
    ? say(DEFAULT_LANGUAGE, 'view.paperScale.north.none')
    : band.northPoint
      ? say(DEFAULT_LANGUAGE, 'view.paperScale.north.point', { degrees: String(Math.round(band.north)) })
      : say(DEFAULT_LANGUAGE, 'view.paperScale.north.own')
  const lines = [say(DEFAULT_LANGUAGE, 'view.paperScale.plan', { scale: scaleText(scale), px: pxPerMetre.toFixed(1), title: band.title, bar: String(band.barMetres), north })]
  if (drawn.picked && drawn.paper !== null) lines.push(say(DEFAULT_LANGUAGE, 'view.paper.picked', { scale: scaleText(scale), paper: drawn.paper.name }))
  if (drawn.paper !== null) lines.push(say(DEFAULT_LANGUAGE, 'view.paper.fits', { paper: drawn.paper.name, orientation: say(DEFAULT_LANGUAGE, `view.paper.${drawn.paper.orientation}`), margin: String(PAPER_MARGIN_MM) }))
  lines.push(say(DEFAULT_LANGUAGE, 'view.paper.print', { ppi: String(Math.round(PAPER_PPI * pixelScale)), width: String(Math.round(drawn.printed.width)), height: String(Math.round(drawn.printed.height)), scale: scaleText(scale) }))
  return lines
}

/** The words a paper scale is asked in: `1:50`, `1:100` and `1:200`. */
export const PAPER_SCALE_TEXTS = VIEW_PAPER_SCALES.map(scaleText)

/** N in 1:N from `1:100`, or null when it is not one of the scales a plan is drawn at. */
export function readPaperScale(text: string): number | null {
  const at = PAPER_SCALE_TEXTS.indexOf(text.trim())
  return at < 0 ? null : VIEW_PAPER_SCALES[at]!
}

/** A paper by its name, any case (`a3`), or null when it is not one Grid lays out on. */
export function readPaper(text: string): PaperName | null {
  const name = text.trim().toUpperCase()
  return (PAPER_NAMES as readonly string[]).includes(name) ? (name as PaperName) : null
}

/** VEW-105: the hook `planView` draws through: a plan at the paper scale or on the paper of `size`, or null when it asks neither. */
export function onPaper(plan: FloorPlan, options: PictureOptions, size: { readonly paperScale?: number; readonly paper?: PaperName } | undefined, pixelScale = 1): { drawn: PlanPaperPicture; lines: string[] } | null {
  if (size?.paperScale === undefined && size?.paper === undefined) return null
  const ask = { ...(size.paperScale === undefined ? {} : { scale: size.paperScale }), ...(size.paper === undefined ? {} : { paper: size.paper }), most: limit('pictureLongestSide') / pixelScale }
  const drawn = planPaperPicture(plan, options, ask)
  return { drawn, lines: planPaperLines(drawn, pixelScale) }
}
