/**
 * SHT-80, by picture: the south and east elevations of a lab building of three floors composed on
 * an A3 landscape page from their parts' files alone, side by side on one ground line placed from
 * their anchors, with their levels on both sides, their grids and an overall chain under each,
 * drawn as a sheet draws its drawings (`sheet/vector.ts` on the canvas of `draw/canvas.ts`) at
 * 4 px a millimetre. The two ground lines fall on one pixel row, and the drawings fill the page.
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
import { VIEW_PAPER_SCALES } from '../../drawingPapers'
import { drawVector } from '../../vector'
import type { Part, SideAnchors } from '..'

const repo = resolve(__dirname, '../../../../../..')
const PAGE = { width: 420, height: 297 }
const MARGIN_MM = 10
const PX_PER_MM = 4
const GAP_MM = 12
/** The usual scales a view is drawn at (`VIEW_PAPER_SCALES`), largest drawing first. */
const SCALES = VIEW_PAPER_SCALES

/**
 * The lab's small stepped house of three floors (a basement, a 6.4 by 3.2 m ground floor and a first
 * floor over its west half), with a structural grid over its walls. The lab's townhouse (5.8 by
 * 11.3 m) fits side by side only at 1:100 with levels on both sides, where it fills a third of the page.
 */
export function labBuilding(): string {
  for (const line of gunzipSync(readFileSync(resolve(repo, 'scoreboard/data/lab-plans.ndjson.gz'))).toString('utf8').split('\n')) {
    if (!line) continue
    const row = JSON.parse(line) as { name: string; text: string }
    if (row.name !== 'M/scenarios/esc-small-5-levels-avoid.json') continue
    const plan = JSON.parse(row.text) as Record<string, unknown>
    return JSON.stringify({ ...plan, grids: [{ id: 'g', origin: [0, 0], x: { spacing: [3.2, 3.2] }, y: { spacing: [3.2] } }] })
  }
  throw new Error('the lab building is missing from the scoreboard data')
}

function nodesOf(svg: string): SvgChild[] {
  const node = (e: SvgElement): SvgChild => el(e.tag, e.attrs, [...e.children.map(node), ...(e.text === '' ? [] : [e.text])])
  return readSvg(svg).children.map(node)
}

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

const side = (part: Part): SideAnchors => part.anchors.anchors as SideAnchors

/** The south and east elevations at the largest usual scale at which both fit side by side inside the margin. */
export function elevationsPage(layered = true): { readonly parts: readonly Part[]; readonly at: readonly { x: number; y: number }[]; readonly scale: number } {
  const text = labBuilding()
  const inner = { width: PAGE.width - 2 * MARGIN_MM, height: PAGE.height - 2 * MARGIN_MM }
  for (const scale of SCALES) {
    const parts = (['s', 'e'] as const).map((s) => {
      const drawn = drawPart(text, { kind: 'elevation', side: s, scale, ...(layered ? { layers: { levels: 'both', grids: true, chains: [{ kind: 'overall', side: 's' }] } } : {}) })
      if (!drawn.ok) throw new Error(JSON.stringify(drawn.error))
      return drawn
    })
    const across = parts.reduce((sum, part) => sum + part.anchors.size.width, 0) + GAP_MM
    // One ground line: each part hangs from it by its own ground's height in the part.
    const above = Math.max(...parts.map((part) => side(part).ground!.y))
    const below = Math.max(...parts.map((part) => part.anchors.size.height - side(part).ground!.y))
    if (across > inner.width || above + below > inner.height) continue
    const ground = MARGIN_MM + (inner.height - above - below) / 2 + above
    const left = (PAGE.width - across) / 2
    const at = parts.map((part, i) => ({ x: i === 0 ? left : left + parts[0]!.anchors.size.width + GAP_MM, y: ground - side(part).ground!.y }))
    return { parts, at, scale }
  }
  throw new Error('the elevations fit no usual scale side by side')
}

/** The page with the parts drawn, on white, at 4 px a millimetre. */
export async function drawPage(parts: readonly Part[], at: readonly { x: number; y: number }[]): Promise<{ data: Uint8ClampedArray; width: number; height: number; png: () => Buffer }> {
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

describe('two elevations composed on an A3 page from their parts', () => {
  it('stands both on one ground line, one pixel row, and fills the page inside its margin', async () => {
    const { parts, at, scale } = elevationsPage()
    expect(scale).toBe(50)
    const rows = parts.map((part, i) => Math.floor((at[i]!.y + side(part).ground!.y) * PX_PER_MM))
    expect(rows[1]).toBe(rows[0])
    const page = await drawPage(parts, at)
    // The ground line is drawn on that row (or the next) across each facade.
    for (const [i, part] of parts.entries()) {
      const ground = side(part).ground!
      let dark = 0
      let all = 0
      for (let x = Math.ceil((at[i]!.x + ground.from.x) * PX_PER_MM) + 2; x < Math.floor((at[i]!.x + ground.to.x) * PX_PER_MM) - 2; x++) {
        all++
        if ([rows[i]! - 1, rows[i]!, rows[i]! + 1].some((y) => page.data[(y * page.width + x) * 4]! < 128)) dark++
      }
      expect(dark / all, part.anchors.part).toBeGreaterThan(0.95)
    }
    // Each part alone draws inside the size it states, to a millimetre, and reaches its top and its
    // foot. Its sides are the level words, whose width the part takes from the viewer's estimate
    // (the same on every machine), not from the font: the font sets them up to a few millimetres short.
    for (const [i, part] of parts.entries()) {
      const alone = await drawPage([part], [at[i]!])
      const ink = inkPixels(alone.data, alone.width, alone.height)
      const tolerance = 1 * PX_PER_MM
      const words = 12 * PX_PER_MM
      const left = ink.minX - at[i]!.x * PX_PER_MM
      const right = (at[i]!.x + part.anchors.size.width) * PX_PER_MM - ink.maxX
      expect(left, `${part.anchors.part} left`).toBeGreaterThanOrEqual(-tolerance)
      expect(left, `${part.anchors.part} left`).toBeLessThanOrEqual(words)
      expect(right, `${part.anchors.part} right`).toBeGreaterThanOrEqual(-tolerance)
      expect(right, `${part.anchors.part} right`).toBeLessThanOrEqual(words)
      expect(Math.abs(ink.minY - at[i]!.y * PX_PER_MM), `${part.anchors.part} top`).toBeLessThanOrEqual(tolerance)
      expect(Math.abs(ink.maxY - (at[i]!.y + part.anchors.size.height) * PX_PER_MM), `${part.anchors.part} bottom`).toBeLessThanOrEqual(tolerance)
    }
    // The drawings' ink covers at least 60% of the page inside its 10 mm margin.
    const ink = inkPixels(page.data, page.width, page.height)
    const inner = (PAGE.width - 2 * MARGIN_MM) * (PAGE.height - 2 * MARGIN_MM) * PX_PER_MM * PX_PER_MM
    expect(ink.minX).toBeGreaterThanOrEqual(MARGIN_MM * PX_PER_MM)
    expect(ink.maxX).toBeLessThanOrEqual((PAGE.width - MARGIN_MM) * PX_PER_MM)
    expect(((ink.maxX - ink.minX) * (ink.maxY - ink.minY)) / inner).toBeGreaterThanOrEqual(0.6)
  }, 120_000)
})
