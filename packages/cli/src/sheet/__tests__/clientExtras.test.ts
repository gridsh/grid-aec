/**
 * SHT-46: the client sheet's finishes and views pages, its paper for portals and screens, and the
 * author's branding (author, logo, brand colour, disclaimer) from the sheet words.
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { cameraRecord, storedView, validatePlan } from '@ongrid/floorplan/geometry'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import { loadCanvas } from '../../draw/canvas'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { planFinishes } from '../../quantities/finishes'
import { surveyPlan } from '../../quantities/survey'
import { sheetPages } from '../pages'
import { sheetPdf } from '../pdf'
import { viewCells } from '../sheetDecor'
import { pdfPageCount, readPdf } from './readPdf'

const house = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as Record<string, unknown>
const date = new Date('2026-11-21T12:00:00Z')

/** The house with finishes in three rooms and three saved views. */
function dressed(): Record<string, unknown> {
  const rooms = (house['rooms'] as Record<string, unknown>[]).map((room) =>
    room['id'] === 'kitchen' ? { ...room, finishes: { floor: 'Oak boards', walls: 'Lime plaster', skirting: 'Oak' } }
      : room['id'] === 'hall' ? { ...room, finishes: { floor: 'Oak boards' } }
        : room['id'] === 'bathroom' ? { ...room, finishes: { floor: 'Slate', walls: 'Tile' } } : room)
  const plan = FloorPlanSchema.parse({ ...house, rooms })
  const view = (name: string, bearing: number) => storedView(name, cameraRecord(plan, { target: { room: null, point: [5, 4, 1.5] }, bearing, tilt: 25, distance: 22, focalLength: 35, cut: null }))
  return { ...house, rooms, views: [view('Garden corner', 200), view('Street front', 20), view('Side lane', 110)] }
}

function loadedOf(raw: Record<string, unknown>) {
  const plan = FloorPlanSchema.parse(raw) as FloorPlan
  return { file: 'house.json', plan, ...validatePlan(plan) }
}

const words = (extra: Partial<SheetWords> = {}): SheetWords => ({ version: '1', name: 'Solace House', ...extra })

describe('the finishes pages (SHT-46)', () => {
  it('lists each finish of each surface with planFinishes\' quantity, then each room with its finishes', () => {
    const loaded = loadedOf(dressed())
    const sheet = sheetPages(loaded, words(), 'client', { name: 'house', date })
    const pages = sheet.pages.filter((page) => page.kind === 'finishes')
    expect(pages.map((page) => page.title)).toEqual(['Finishes', 'Finishes by room'])
    const totals = planFinishes(surveyPlan(loaded.plan)).totals
    const oak = totals.find((t) => t.surface === 'floor' && t.finish === 'Oak boards')!
    const row = pages[0]!.table!.rows.find((r) => r.name === 'Floor: Oak boards')!
    expect(row.area).toBe(`${oak.quantity.toFixed(1)} m²`)
    expect(row.detail).toContain('Kitchen')
    expect(row.detail).toContain('Hall')
    expect(pages[0]!.table!.rows.find((r) => r.name === 'Skirting: Oak')!.area).toMatch(/^\d+\.\d\d m$/)
    expect(pages[0]!.table!.rows.some((r) => r.name === 'Floor: not stated')).toBe(true)
    const kitchen = pages[1]!.table!.rows.find((r) => r.name === 'Kitchen')!
    expect(kitchen.detail).toBe('Floor: Oak boards, Wall faces: Lime plaster, Skirting: Oak')
    // A room that names no finish is not listed by room.
    expect(pages[1]!.table!.rows.some((r) => r.name === 'Study')).toBe(false)
  })

  it('prints none for a plan that names no finish', () => {
    const sheet = sheetPages(loadedOf(house), words(), 'client', { name: 'house', date })
    expect(sheet.pages.some((page) => page.kind === 'finishes')).toBe(false)
  })
})

describe('the views pages (SHT-46)', () => {
  it('prints every saved view, captioned by its name, 4 to a page when the words name none', () => {
    const sheet = sheetPages(loadedOf(dressed()), words(), 'client', { name: 'house', date })
    const pages = sheet.pages.filter((page) => page.kind === 'views')
    expect(pages).toHaveLength(1)
    const picture = pages[0]!.picture
    expect(picture?.kind).toBe('views')
    if (picture?.kind !== 'views') return
    expect(picture.perPage).toBe(4)
    expect(picture.views.map((v) => v.caption)).toEqual(['Garden corner', 'Street front', 'Side lane'])
  })

  it('prints the views the words name, in their order, with their captions, as many to a page as they ask', () => {
    const sheet = sheetPages(loadedOf(dressed()), words({ views: [{ view: 'side lane', caption: 'The lane at dusk' }, { view: 'Garden corner' }, { view: 'Street front', caption: 'From the street' }], viewsPerPage: 2 }), 'client', { name: 'house', date })
    const pages = sheet.pages.filter((page) => page.kind === 'views')
    expect(pages).toHaveLength(2)
    const captions = pages.map((page) => (page.picture?.kind === 'views' ? page.picture.views.map((v) => v.caption) : []))
    expect(captions).toEqual([['The lane at dusk', 'Garden corner'], ['From the street']])
  })

  it('prints none when the words ask for none, or the plan saves none', () => {
    expect(sheetPages(loadedOf(dressed()), words({ views: [] }), 'client', { name: 'house', date }).pages.some((p) => p.kind === 'views')).toBe(false)
    expect(sheetPages(loadedOf(house), words(), 'client', { name: 'house', date }).pages.some((p) => p.kind === 'views')).toBe(false)
  })

  it('lays 2, 3 and 4 views out in cells of one shape inside the box', () => {
    const box = { x: 48, y: 140, width: 1095, height: 640 }
    for (const count of [2, 3, 4]) {
      const cells = viewCells(count, box)
      expect(cells).toHaveLength(count)
      for (const cell of cells) {
        expect(cell.width / cell.height).toBeCloseTo(1.5)
        expect(cell.x).toBeGreaterThanOrEqual(box.x - 1e-9)
        expect(cell.x + cell.width).toBeLessThanOrEqual(box.x + box.width + 1e-9)
        expect(cell.y + cell.height).toBeLessThanOrEqual(box.y + box.height)
      }
    }
    // Four on A3 landscape are two by two.
    const four = viewCells(4, box)
    expect(new Set(four.map((c) => c.y)).size).toBe(2)
  })
})

describe('the paper (SHT-46)', () => {
  it.each([
    ['A4 portrait', 210, 297],
    ['square', 297, 297],
  ] as const)('lays the sheet out on %s, with nothing past the page', async (paper, width, height) => {
    const loaded = loadedOf(dressed())
    const sheet = sheetPages(loaded, words({ paper, views: [{ view: 'Garden corner' }, { view: 'Street front' }] }), 'client', { name: 'house', date })
    expect(sheet.paper).toBe(paper)
    // The elevations and sections stay on A3, and the cover says so.
    expect(sheet.pages.some((page) => page.kind === 'elevations' || page.kind === 'sections')).toBe(false)
    expect(sheet.pages[0]!.notes.join(' ')).toContain('on A3 landscape')
    const { pdf, sheet: laid } = await sheetPdf(loaded.plan, sheet)
    expect(pdfPageCount(pdf)).toBe(laid.pages.length)
    for (let i = 0; i < laid.pages.length; i++) {
      const page = readPdf(pdf, i)
      expect(page.width).toBeCloseTo(width, 0)
      expect(page.height).toBeCloseTo(height, 0)
      for (const text of page.texts) {
        expect(text.y, `${laid.pages[i]!.kind}: ${text.text}`).toBeLessThan(height)
        expect(text.x, `${laid.pages[i]!.kind}: ${text.text}`).toBeGreaterThanOrEqual(0)
      }
    }
    // A floor's plan stands above its table on A4 portrait, beside it on a square page.
    const floor = laid.pages.findIndex((page) => page.kind === 'floor')
    const row = readPdf(pdf, floor).texts.find((t) => t.text.startsWith('Kitchen'))!
    if (paper === 'A4 portrait') expect(row.y).toBeGreaterThan(height / 2)
    else expect(row.x).toBeGreaterThan(width / 2)
  }, 120_000)

  it('keeps A3 landscape when the words name no paper', () => {
    expect(sheetPages(loadedOf(house), words(), 'client', { name: 'house', date }).paper).toBeUndefined()
  })
})

describe('the author\'s branding through grid_sheet (SHT-46)', () => {
  let b: Bench | null = null
  afterEach(() => {
    b?.close()
    b = null
  })

  async function logoPng(): Promise<Buffer> {
    const { createCanvas } = await loadCanvas()
    const canvas = createCanvas(80, 30)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#1f5f8b'
    ctx.fillRect(0, 0, 80, 30)
    return Buffer.from(await canvas.encode('png'))
  }

  it('prints the author, the logo, the brand colour and the disclaimer', async () => {
    b = bench({ 'house.json': dressed() })
    writeFileSync(resolve(b.folder, 'logo.png'), await logoPng())
    b.write('house.sheet.json', words({ author: 'Studio North', logo: 'logo.png', brand: '#1f5f8b', disclaimer: 'Drawn for sale particulars; measure before ordering anything.', views: [{ view: 'Garden corner', caption: 'The garden from the kitchen door' }] }))
    const reply = await b.call('grid_sheet', { plan: 'house.json', layout: 'client' })
    expect(reply.isError, reply.text).toBe(false)
    const kinds = (reply.data?.['pages'] as { kind: string }[]).map((page) => page.kind)
    expect(kinds).toContain('finishes')
    expect(kinds).toContain('views')
    const pdf = readFileSync(resolve(b.folder, String(reply.data?.['written'])))
    const cover = readPdf(pdf)
    expect(cover.hasImage).toBe(true)
    const texts = cover.texts.map((t) => t.text)
    expect(texts.some((t) => t.includes('STUDIO NORTH'))).toBe(true)
    expect(texts).toContain('Studio North')
    expect(texts.some((t) => t.includes('measure before ordering'))).toBe(true)
    // The bar across the top in the brand colour: #1f5f8b.
    const brand = (c: string) => c.split(' ').map(Number).every((v, i) => Math.abs(v - [0x1f, 0x5f, 0x8b][i]! / 255) < 0.01)
    expect(cover.paths.some((path) => brand(path.fill) && path.points.every((p) => p.y < 3))).toBe(true)
    const views = kinds.indexOf('views')
    expect(readPdf(pdf, views).texts.map((t) => t.text)).toContain('The garden from the kitchen door')
  }, 120_000)

  it('refuses a logo that is missing or is not a picture, and a view the plan does not save, writing nothing', async () => {
    b = bench({ 'house.json': dressed() })
    const missing = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: words({ logo: 'brand/logo.png' }) })
    expect(missing.isError).toBe(true)
    expect(missing.text).toContain('There is no logo file "brand/logo.png" in the project folder')
    writeFileSync(resolve(b.folder, 'fake.png'), 'not a picture')
    const fake = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: words({ logo: 'fake.png' }) })
    expect(fake.isError).toBe(true)
    expect(fake.text).toContain('"fake.png" is not a PNG or JPEG picture')
    const view = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: words({ views: [{ view: 'Roof terrace' }] }) })
    expect(view.isError).toBe(true)
    expect(view.text).toContain('views names "Roof terrace", which is not a view saved with the plan. Its saved views: "Garden corner", "Street front", "Side lane".')
    const svg = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: { version: '1', logo: 'logo.svg' } })
    expect(svg.isError).toBe(true)
    expect(svg.text).toContain('logo must name a .png, .jpg or .jpeg file')
  }, 60_000)

  it('refuses a claim in a caption or the author', async () => {
    b = bench({ 'house.json': dressed() })
    for (const extra of [{ views: [{ view: 'Garden corner', caption: 'A fully accessible garden' }] }, { author: 'Approved Homes' }]) {
      const reply = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: words(extra) })
      expect(reply.isError, JSON.stringify(extra)).toBe(true)
      expect(reply.text).toContain('which Grid does not print as a claim')
    }
  })

  it('leaves the disclaimer out of the claims check, where it says what the sheet is not', async () => {
    b = bench({ 'house.json': dressed() })
    const reply = await b.call('grid_sheet', { plan: 'house.json', layout: 'client', sheet: words({ disclaimer: 'Not certified or approved: no promise that this home complies with any rule or is accessible.' }) })
    expect(reply.isError, reply.text).toBe(false)
  }, 60_000)
})
