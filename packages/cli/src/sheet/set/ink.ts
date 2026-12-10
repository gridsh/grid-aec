/**
 * QAR-24: a text's ink as the sheet's own face sets it (`InkMeasure`, `printed.ts`): how far it
 * runs, and how far its letters reach either side of its start and above and below its foot
 * line, as the canvas that draws the PDF measures them. The same face and weights the PDF is
 * drawn in (`fonts.ts`), so the box is the box printed.
 */
import { loadCanvas } from '../../draw/canvas'
import { registerSheetFonts, SANS, sheetFont } from '../fonts'
import type { Ink, InkMeasure } from './printed'

/** The size text is measured at; the measure is given at size 1. */
const SET_AT = 100

export async function sheetInk(): Promise<InkMeasure> {
  const canvas = await loadCanvas()
  registerSheetFonts(canvas)
  const ctx = canvas.createCanvas(10, 10).getContext('2d')
  // No ligatures, as the PDF draws them (`vector.ts`).
  ctx.textRendering = 'optimizeSpeed'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const known = new Map<string, Ink>()
  return (text, bold) => {
    const key = `${bold ? 'b' : 'r'}${text}`
    const kept = known.get(key)
    if (kept !== undefined) return kept
    ctx.font = sheetFont(SANS, SET_AT, bold ? 600 : 400)
    const m = ctx.measureText(text)
    const ink: Ink = {
      width: m.width / SET_AT,
      left: m.actualBoundingBoxLeft / SET_AT,
      right: m.actualBoundingBoxRight / SET_AT,
      ascent: m.actualBoundingBoxAscent / SET_AT,
      descent: m.actualBoundingBoxDescent / SET_AT,
    }
    known.set(key, ink)
    return ink
  }
}
