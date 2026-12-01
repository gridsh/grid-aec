/**
 * SHT-32: a works plan's key, drawn in the bottom left corner of its plan box on a white ground:
 * one row per entry, a filled swatch, a dashed one or a mark's tag, and its words. The entries
 * are the works sheet's (`worksSheet.ts`); this only draws them.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { SANS, sheetFont } from './fonts'
import type { WorksKeyEntry } from './worksSheet'

const ROW = 14
const PAD = 6
const SWATCH = { width: 18, height: 8 } as const
const INK = '#2f2f2b'

export function drawWorksKey(ctx: SKRSContext2D, key: readonly WorksKeyEntry[], box: { readonly x: number; readonly bottom: number }, title: string): void {
  if (key.length === 0) return
  ctx.save()
  ctx.font = sheetFont(SANS, 8, 400)
  ctx.textRendering = 'optimizeSpeed'
  const width = PAD * 3 + SWATCH.width + Math.max(ctx.measureText(title).width, ...key.map((entry) => ctx.measureText(entry.words).width))
  const height = PAD * 2 + ROW * (key.length + 1)
  const top = box.bottom - height - PAD
  const left = box.x + PAD
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.5
  ctx.fillRect(left, top, width, height)
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = INK
  ctx.font = sheetFont(SANS, 8, 600)
  ctx.fillText(title, left + PAD, top + PAD + 9)
  ctx.font = sheetFont(SANS, 8, 400)
  key.forEach((entry, i) => {
    const y = top + PAD + ROW * (i + 1)
    const x = left + PAD
    ctx.lineWidth = entry.swatch === 'dash' ? 1.2 : 0.5
    ctx.strokeStyle = entry.color
    if (entry.swatch === 'fill') {
      ctx.fillStyle = entry.color
      ctx.fillRect(x, y + 2, SWATCH.width, SWATCH.height)
      ctx.strokeStyle = INK
      ctx.strokeRect(x, y + 2, SWATCH.width, SWATCH.height)
    } else if (entry.swatch === 'dash') {
      ctx.setLineDash([3, 2])
      ctx.strokeRect(x, y + 2, SWATCH.width, SWATCH.height)
      ctx.setLineDash([])
    } else {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x + 2, y + 1, SWATCH.width - 4, SWATCH.height + 2)
      ctx.strokeStyle = entry.color
      ctx.lineWidth = 1
      ctx.strokeRect(x + 2, y + 1, SWATCH.width - 4, SWATCH.height + 2)
    }
    ctx.fillStyle = INK
    ctx.fillText(entry.words, x + SWATCH.width + PAD, y + 9)
  })
  ctx.restore()
}
