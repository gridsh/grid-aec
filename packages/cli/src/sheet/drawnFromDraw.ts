/**
 * SHT-31: the pictures of the "Drawn from" page, drawn (`drawnFrom.ts` decides what is on it).
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { drawPlan } from '../draw/drawPlan'
import { SHEET_LOOK } from './pages'
import type { TraceSheetPicture } from './drawnFrom'

/**
 * The two pictures of the page as PNG bytes: the trace image as it was read (a data: address
 * turned back into its bytes), and the plan's floor drawn alone, in the sheet's look and without
 * the trace image under it, to fit a panel of `width` by `height` points at `scale` pixels a point.
 */
export async function drawnFromPictures(plan: FloorPlan, picture: TraceSheetPicture, width: number, height: number, scale: number): Promise<{ image: Uint8Array; drawn: Uint8Array }> {
  const bytes = Buffer.from(picture.image.href.slice(picture.image.href.indexOf(',') + 1), 'base64')
  const drawn = await drawPlan(plan, {
    format: 'png', floor: picture.floor, look: SHEET_LOOK, width: Math.round(width), height: Math.round(height), scale,
    show: { title: false, key: false }, label: false,
  })
  return { image: new Uint8Array(bytes), drawn }
}
