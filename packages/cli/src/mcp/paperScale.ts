/**
 * VEW-92: `grid_view`'s `paper_scale`, for an elevation or a section drawn as one of a set: the
 * argument read and checked, and a drawing too large for a picture at that scale refused with the
 * scales it fits at. The sizing is the sheet's (`drawnPixels`), through `views.ts`. VEW-105: a
 * floor plan takes it too, and `paper`.
 */
import { limit } from '@ongrid/floorplan/geometry'
import { DEFAULT_LANGUAGE, say } from '@ongrid/floorplan/messages'
import { VIEW_PAPER_SCALES, type IsoPaperName as PaperName } from '../sheet/drawingPapers'
import { ToolRefusal } from './toolkit'

/** The argument's words: `1:50`, `1:100` and `1:200`. */
export const PAPER_SCALE_WORDS = VIEW_PAPER_SCALES.map((scale) => `1:${scale}`)

/** N in 1:N from the argument, refused beside width or aspect and for any kind but facade and section; undefined when left out. */
export function paperScaleOf(args: Record<string, unknown>): number | undefined {
  const asked = args['paper_scale'] as string | undefined
  if (asked === undefined) return undefined
  if (args['width'] !== undefined || args['aspect'] !== undefined) throw new ToolRefusal(say(DEFAULT_LANGUAGE, 'view.paperScale.with'))
  // VEW-105: a floor plan too.
  if (args['kind'] !== 'plan' && args['kind'] !== 'facade' && args['kind'] !== 'section') throw new ToolRefusal(say(DEFAULT_LANGUAGE, 'view.paperScale.kind'))
  return Number(asked.slice(2))
}

/** VEW-105: the paper a floor plan is laid out for, refused beside width or aspect and for any kind but plan; undefined when left out. */
export function paperOf(args: Record<string, unknown>): PaperName | undefined {
  const asked = args['paper'] as PaperName | undefined
  if (asked === undefined) return undefined
  if (args['kind'] !== 'plan') throw new ToolRefusal(say(DEFAULT_LANGUAGE, 'view.paper.kind'))
  if (args['width'] !== undefined || args['aspect'] !== undefined) throw new ToolRefusal(say(DEFAULT_LANGUAGE, 'view.paperScale.with'))
  return asked
}

/** Refuses a drawing whose picture at 1:N would pass the longest side a picture may have, naming the scales it fits at. */
export function checkPaperFits(scale: number, sizeAt: (scale: number) => { readonly width: number; readonly height: number }, pixelScale = 1): void {
  const most = limit('pictureLongestSide')
  const fits = (n: number): boolean => { const { width, height } = sizeAt(n); return Math.max(width, height) * pixelScale <= most }
  if (fits(scale)) return
  const { width, height } = sizeAt(scale)
  const fitting = VIEW_PAPER_SCALES.filter(fits).map((n) => `1:${n}`)
  throw new ToolRefusal(say(DEFAULT_LANGUAGE, 'view.paperScale.tooLarge', {
    scale: `1:${scale}`, width: String(Math.round(width * pixelScale)), height: String(Math.round(height * pixelScale)), most: String(most),
    fits: fitting.length === 0 ? say(DEFAULT_LANGUAGE, 'view.paperScale.none') : say(DEFAULT_LANGUAGE, 'view.paperScale.fits', { scales: fitting.join(say(DEFAULT_LANGUAGE, 'join.or')) }),
  }))
}
