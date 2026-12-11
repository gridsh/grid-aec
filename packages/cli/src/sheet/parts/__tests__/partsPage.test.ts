/**
 * SHT-79, by picture: two floors of a lab building composed on an A3 landscape page from their
 * parts' files alone, placed side by side from their anchors, and drawn as a sheet draws its
 * drawings (`sheet/vector.ts` on the canvas of `draw/canvas.ts`) at 4 px a millimetre. Each part's
 * ink fills the size it states, to a millimetre, and grid line A of both falls on one pixel row.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { gunzipSync } from 'zlib'
import { describe, expect, it } from 'vitest'
import { el, type SvgChild } from '@ongrid/viewer/src/picture/svgNode'
import { readSvg, type SvgElement } from '@ongrid/viewer/src/picture/reference/svgRead'
import { drawPart } from '../../../api'
import { loadCanvas } from '../../../draw/canvas'
import { registerSheetFonts } from '../../fonts'
import { drawVector } from '../../vector'
import type { Part, PlanAnchors } from '..'

const repo = resolve(__dirname, '../../../../../..')
const PAGE = { width: 420, height: 297 }
const PX_PER_MM = 4
const GAP_MM = 20

/** The lab's townhouse, three floors, with a structural grid over its walls (0 to 5.5 by 0 to 11 m). */
function townhouse(): string {
  for (const line of gunzipSync(readFileSync(resolve(repo, 'scoreboard/data/lab-plans.ndjson.gz'))).toString('utf8').split('\n')) {
    if (!line) continue
    const row = JSON.parse(line) as { name: string; text: string }
    if (row.name !== 'A/scenarios/townhouse.json') continue
    const plan = JSON.parse(row.text) as Record<string, unknown>
    return JSON.stringify({ ...plan, grids: [{ id: 'g', origin: [0, 0], x: { spacing: [5.5] }, y: { spacing: [5.5, 5.5] } }] })
  }
  throw new Error('the townhouse is missing from the scoreboard data')
}

/** A part's file read back as the elements a page draws: what a person's own tools would read. */
function nodesOf(svg: string): SvgChild[] {
  const node = (e: SvgElement): SvgChild => el(e.tag, e.attrs, [...e.children.map(node), ...(e.text === '' ? [] : [e.text])])
  return readSvg(svg).children.map(node)
}

/** The box of the pixels that are not white, in pixels. */
function inkPixels(data: Uint8ClampedArray, width: number, height: number): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i]! > 245 && data[i + 1]! > 245 && data[i + 2]! > 245) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  return { minX, minY, maxX: maxX + 1, maxY: maxY + 1 }
}

/** Two floors' parts placed side by side on the page, from their anchors' sizes. */
function composedPage(): { readonly parts: readonly Part[]; readonly at: readonly { x: number; y: number }[] } {
  const text = townhouse()
  const parts = (['ground', 'first'] as const).map((floor) => {
    const drawn = drawPart(text, { kind: 'plan', floor, scale: 50, layers: { grids: true, chains: [{ kind: 'overall', side: 's' }] } })
    if (!drawn.ok) throw new Error(JSON.stringify(drawn.error))
    return drawn
  })
  const across = parts.reduce((sum, part) => sum + part.anchors.size.width, 0) + GAP_MM
  const left = (PAGE.width - across) / 2
  const at = parts.map((part, i) => ({ x: i === 0 ? left : left + parts[0]!.anchors.size.width + GAP_MM, y: (PAGE.height - part.anchors.size.height) / 2 }))
  return { parts, at }
}

/** The page drawn with the parts given, on white, at 4 px a millimetre. */
async function drawPage(parts: readonly Part[], at: readonly { x: number; y: number }[]): Promise<{ data: Uint8ClampedArray; width: number; height: number; png: () => Buffer }> {
  const canvas = await loadCanvas()
  registerSheetFonts(canvas)
  const width = PAGE.width * PX_PER_MM
  const height = PAGE.height * PX_PER_MM
  const page = canvas.createCanvas(width, height)
  const ctx = page.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  parts.forEach((part, i) => {
    ctx.save()
    ctx.scale(PX_PER_MM, PX_PER_MM)
    ctx.translate(at[i]!.x, at[i]!.y)
    drawVector(ctx as Parameters<typeof drawVector>[0], canvas, nodesOf(part.svg))
    ctx.restore()
  })
  return { data: ctx.getImageData(0, 0, width, height).data, width, height, png: () => page.toBuffer('image/png') }
}

describe('two floors composed on an A3 page from their parts', () => {
  it('fills each part\'s stated size with its ink, and puts grid line A of both on one pixel row', async () => {
    const { parts, at } = composedPage()
    expect(parts[0]!.anchors.size).toEqual(parts[1]!.anchors.size)
    for (const [i, part] of parts.entries()) {
      // Each part alone on the page: the box of its ink is the size it states, to 1 mm.
      const alone = await drawPage([part], [at[i]!])
      const ink = inkPixels(alone.data, alone.width, alone.height)
      const tolerance = 1 * PX_PER_MM
      expect(Math.abs(ink.minX - at[i]!.x * PX_PER_MM), `${part.anchors.part} left`).toBeLessThanOrEqual(tolerance)
      expect(Math.abs(ink.maxX - (at[i]!.x + part.anchors.size.width) * PX_PER_MM), `${part.anchors.part} right`).toBeLessThanOrEqual(tolerance)
      expect(Math.abs(ink.minY - at[i]!.y * PX_PER_MM), `${part.anchors.part} top`).toBeLessThanOrEqual(tolerance)
      expect(Math.abs(ink.maxY - (at[i]!.y + part.anchors.size.height) * PX_PER_MM), `${part.anchors.part} bottom`).toBeLessThanOrEqual(tolerance)
    }
    // Grid line A, from each part's anchors, on the page.
    const rows = parts.map((part, i) => {
      const line = (part.anchors.anchors as PlanAnchors).grids?.find((grid) => grid.name === 'A')
      expect(line, part.anchors.part).toBeDefined()
      expect(line!.from.y).toBeCloseTo(line!.to.y, 6)
      return { row: Math.floor((at[i]!.y + line!.from.y) * PX_PER_MM), from: (at[i]!.x + Math.min(line!.from.x, line!.to.x)) * PX_PER_MM, to: (at[i]!.x + Math.max(line!.from.x, line!.to.x)) * PX_PER_MM }
    })
    expect(rows[1]!.row).toBe(rows[0]!.row)
    // And the page has the line drawn there, across both parts.
    const page = await drawPage(parts, at)
    for (const { row, from, to } of rows) {
      let dark = 0
      let all = 0
      for (let x = Math.ceil(from); x < Math.floor(to); x++) {
        all++
        const hit = [row - 1, row, row + 1].some((y) => page.data[(y * page.width + x) * 4]! < 200)
        if (hit) dark++
      }
      // A grid line is drawn in long dashes and dots: most of its length is ink.
      expect(dark / all).toBeGreaterThan(0.5)
    }
  }, 120_000)
})
