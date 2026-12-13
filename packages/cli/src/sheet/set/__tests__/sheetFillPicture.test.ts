/**
 * SHT-88: the picture test. Every drawing sheet of the sample house and of a lab townhouse of three
 * floors is drawn at 4 pixels a millimetre, and the box round its dark pixels inside its drawing
 * area is measured against that area: its ink share. The same sheets as the set printed them
 * before SHT-88 (the house's plans at 1:200, each floor framed alone, the ground floor with its
 * plot) measured `BEFORE_MEDIAN` at the median; the sheets printed now must measure more.
 * SHT-101: with the paper chosen with the scale (the house on A2 at 1:50, the townhouse too),
 * every drawing sheet of both covers at least `sheetSparseShare` of its area, and the median is
 * above `PAPER_BEFORE_MEDIAN`, the same sheets' as the set printed them on A3 before.
 *
 * With `GRID_CONTACT_SHEETS` set to a folder, the test also writes each set's sheets there side by
 * side, one PNG a set, to look at.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import { loadCanvas } from '../../../draw/canvas'
import { drawingSheetPng, sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../build'
import { sheetInk } from '../ink'
import { printedPage } from '../printed'
import { DRAWING_FAMILIES, sheetLayout } from '../../../ci/checks/sheetSparse'

/** The pixels a millimetre the sheets are drawn at. */
const PX_PER_MM = 4
/** A pixel darker than this in any channel is ink. */
const INK_BELOW = 250
/** The median ink share of the same sheets as the set printed them before SHT-88, measured the same way. */
const BEFORE_MEDIAN = 0.343
/** SHT-101: the median ink share of the same sheets as the set printed them on A3, before it chose its paper. */
const PAPER_BEFORE_MEDIAN = 0.371

const house = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

interface Measured { readonly number: string; readonly share: number; readonly png: Uint8Array }

async function measured(plan: FloorPlan): Promise<Measured[]> {
  const set = await constructionSet({ file: 'plan.json', plan, issues: [], broken: new Set() }, {
    name: 'House', words: null, firm: null, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure(),
  })
  const ink = await sheetInk()
  const canvas = await loadCanvas()
  const out: Measured[] = []
  for (const page of set.pages) {
    if (!DRAWING_FAMILIES.includes(page.family)) continue
    const layout = sheetLayout(printedPage(page.nodes, ink))
    if (layout === null) continue
    const png = await drawingSheetPng({ nodes: page.nodes, paper: page.paper }, page.paper.width * PX_PER_MM)
    const image = await canvas.loadImage(Buffer.from(png))
    const surface = canvas.createCanvas(image.width, image.height)
    const context = surface.getContext('2d')
    context.drawImage(image, 0, 0)
    const { data, width } = context.getImageData(0, 0, image.width, image.height)
    const area = { minX: Math.ceil(layout.area.minX * PX_PER_MM), minY: Math.ceil(layout.area.minY * PX_PER_MM), maxX: Math.floor(layout.area.maxX * PX_PER_MM), maxY: Math.floor(layout.area.maxY * PX_PER_MM) }
    let box: { minX: number; minY: number; maxX: number; maxY: number } | null = null
    for (let y = area.minY; y < area.maxY; y++) {
      for (let x = area.minX; x < area.maxX; x++) {
        const i = (y * width + x) * 4
        if (data[i]! >= INK_BELOW && data[i + 1]! >= INK_BELOW && data[i + 2]! >= INK_BELOW) continue
        box = box === null
          ? { minX: x, minY: y, maxX: x + 1, maxY: y + 1 }
          : { minX: Math.min(box.minX, x), minY: Math.min(box.minY, y), maxX: Math.max(box.maxX, x + 1), maxY: Math.max(box.maxY, y + 1) }
      }
    }
    const share = box === null ? 0 : ((box.maxX - box.minX) * (box.maxY - box.minY)) / ((area.maxX - area.minX) * (area.maxY - area.minY))
    out.push({ number: page.number, share, png })
  }
  return out
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** The sheets side by side, three a row, at a quarter of their size. */
async function contactSheet(sheets: readonly Measured[]): Promise<Uint8Array> {
  const canvas = await loadCanvas()
  const images = await Promise.all(sheets.map((sheet) => canvas.loadImage(Buffer.from(sheet.png))))
  const cell = { width: Math.max(...images.map((image) => image.width)) / 4, height: Math.max(...images.map((image) => image.height)) / 4 }
  const columns = Math.min(3, images.length)
  const rows = Math.ceil(images.length / columns)
  const surface = canvas.createCanvas(Math.round(columns * cell.width), Math.round(rows * cell.height))
  const context = surface.getContext('2d')
  context.fillStyle = '#d0d0d0'
  context.fillRect(0, 0, surface.width, surface.height)
  images.forEach((image, i) => context.drawImage(image, (i % columns) * cell.width, Math.floor(i / columns) * cell.height, image.width / 4, image.height / 4))
  return new Uint8Array(await surface.encode('png'))
}

describe('SHT-88: the drawing sheets are fuller than before', () => {
  it('the median ink share of the house and a townhouse of three floors is above the median before', async () => {
    const sets = { house: await measured(house()), townhouse: await measured(labPlan('A/scenarios/townhouse.json')) }
    const shares = Object.values(sets).flatMap((sheets) => sheets.map((sheet) => sheet.share))
    const folder = process.env.GRID_CONTACT_SHEETS
    if (folder !== undefined && folder !== '') {
      mkdirSync(folder, { recursive: true })
      for (const [name, sheets] of Object.entries(sets)) writeFileSync(join(folder, `SHT-88-after-${name}.png`), await contactSheet(sheets))
      writeFileSync(join(folder, 'SHT-88-after-shares.json'), `${JSON.stringify(Object.fromEntries(Object.entries(sets).map(([name, sheets]) => [name, sheets.map((sheet) => ({ number: sheet.number, share: Number(sheet.share.toFixed(3)) }))])), null, 2)}\n`)
    }
    expect(shares.length).toBeGreaterThan(0)
    expect(median(shares)).toBeGreaterThan(BEFORE_MEDIAN)
    // SHT-101: no drawing sheet near empty, and fuller than on A3.
    for (const [name, sheets] of Object.entries(sets)) for (const sheet of sheets) expect(sheet.share, `${name} ${sheet.number}`).toBeGreaterThanOrEqual(limit('sheetSparseShare'))
    expect(median(shares)).toBeGreaterThan(PAPER_BEFORE_MEDIAN)
  }, 600_000)
})
