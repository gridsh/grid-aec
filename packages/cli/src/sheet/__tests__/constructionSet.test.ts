import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { writeRoomsIntoProject } from '../../command/write'
import { openProject } from '../../fs/projectFiles'
import { pdfPageCount, readPdf, type PdfPage } from './readPdf'

/**
 * SHT-66: `grid sheet` with no layout makes the construction set: a cover with the drawing index,
 * the setting-out (SHT-67), the plans, the elevations, the sections and the schedules, every sheet numbered under one title
 * block, black on white, and nothing on any sheet that says what drew it.
 */

const sample = resolve(__dirname, '../../../fixtures/two-floor-house.json')
const house = JSON.parse(readFileSync(sample, 'utf8')) as Record<string, unknown> & { walls: { id: string }[]; rooms: { id: string }[]; openings: { id: string }[] }
let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-construction-set-'))
  writeFileSync(join(dir, 'house.json'), JSON.stringify(house))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function grid(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (text) => (out += text), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

async function setOf(plan: unknown, file: string, ...more: string[]): Promise<{ pdf: Uint8Array; pages: PdfPage[] }> {
  writeFileSync(join(dir, file), JSON.stringify(plan))
  const run = await grid('sheet', file, '--date', '2026-12-01', '--out', `${file}.pdf`, ...more)
  // SHT-75: a set with no words beside the plan says, in one line, which fields would hold the cover's idea and assumptions.
  expect(run.err.split('\n').filter((line) => line !== '' && !line.startsWith('The cover carries no design idea'))).toEqual([])
  expect(run.status).toBe(0)
  const pdf = new Uint8Array(readFileSync(join(dir, `${file}.pdf`)))
  return { pdf, pages: Array.from({ length: pdfPageCount(pdf) }, (_, i) => readPdf(pdf, i)) }
}

const textOf = (page: PdfPage): string[] => page.texts.map((t) => t.text)

/**
 * The plan's ids a text names: an id as a sheet once printed it, in quotes or brackets, or an id
 * no sentence would hold (`s1`, `d_hk`, `hk`). An id that is also a plain word (`hall`, `first`)
 * is only an id in quotes or brackets: "a landing" in a sentence is not the room `landing`.
 */
const ids = [...house.walls, ...house.rooms, ...house.openings, ...((house['floors'] ?? []) as { id: string }[])].map((part) => part.id)
function idsIn(text: string): string[] {
  const words = new Set(text.split(/[\s,:;.()]+/))
  return ids.filter((id) => text.includes(`"${id}"`) || text.includes(`[${id}]`) || ((/[\d_]/.test(id) || id.length <= 2) && words.has(id)))
}
/** The sheet number in a page's title block: the largest text, at the foot on the right. */
const numberOf = (page: PdfPage): string => page.texts.reduce((best, t) => (t.size > best.size ? t : best)).text

/** The title in a page's title block: the one text at 4 mm. */
const titleOf = (page: PdfPage): string | undefined => page.texts.find((t) => Math.abs(t.size - 4) < 0.05)?.text
/**
 * The index rows on the cover, in order: each row reads as one line, the sheet's number, then its
 * title, scale and revision (the reader joins the texts of one line).
 */
const indexRows = (cover: PdfPage): string[] => cover.texts.filter((t) => t.size < 3 && /^A-\d{2}\D/.test(t.text)).map((t) => t.text)

describe('the construction set (SHT-66)', () => {
  let iso: { pdf: Uint8Array; pages: PdfPage[] }
  beforeAll(async () => {
    iso = await setOf(house, 'iso.json')
  }, 240_000)

  it('is what grid sheet makes with no layout, into exports/ beside the plan', async () => {
    const run = await grid('sheet', 'house.json', '--date', '2026-12-01')
    expect(run.status).toBe(0)
    expect(run.out).toContain('house-construction.pdf')
  }, 240_000)

  // SHT-68: and after the schedules the wall take-off, its segments' sheets and its totals'.
  it('has, in order, a cover, the setting-out, a plan per floor, the four elevations, the two sections, the schedules and the wall take-off; the index lists every sheet after the cover', () => {
    const { pages } = iso
    const numbers = pages.map(numberOf)
    // ISO: the cover A-00, then A-01, A-02 and on.
    expect(numbers).toEqual(pages.map((_, i) => `A-${String(i).padStart(2, '0')}`))
    const titles = pages.map(titleOf)
    expect(titles).toEqual([
      'Cover and drawing index',
      'Setting-out plan',
      'Ground floor plan, floor level ±0.000',
      'First floor plan, floor level +2.950',
      'Elevations',
      'Sections',
      'Door and window schedule',
      'Room schedule',
      'Wall take-off',
      'Wall take-off: totals by kind and type',
    ])
    // The elevations sheet draws the four sides, the sections sheet the two cuts the plans mark.
    expect(textOf(pages[4]!).filter((t) => /^Elevation of the drawing's (north|east|south|west) side$/.test(t))).toHaveLength(4)
    expect(textOf(pages[5]!).filter((t) => /^Section [AB]–[AB]$/.test(t))).toEqual(['Section A–A', 'Section B–B'])
    // The index: one row a sheet after the cover, in order, with the sheet's own number, title and scale.
    const rows = indexRows(pages[0]!)
    expect(pages.length).toBe(rows.length + 1)
    rows.forEach((row, i) => expect(row.startsWith(`${numbers[i + 1]}${titles[i + 1]}`)).toBe(true))
    expect(rows.map((row) => row.endsWith('1:50') || row.endsWith('1:100') || row.endsWith('NTS'))).toEqual(rows.map(() => true))
  })

  // SHT-101: with no paper stated, the smallest paper that holds the plans at 1:50: A2 for this house.
  it('prints the plans and sections at 1:50 on A2 landscape, the elevations one sheet at 1:100', () => {
    for (const page of iso.pages) {
      expect(page.width).toBeCloseTo(594, 0)
      expect(page.height).toBeCloseTo(420, 0)
    }
    for (const index of [2, 3, 5]) expect(textOf(iso.pages[index]!)).toContain('1:50')
    expect(textOf(iso.pages[4]!)).toContain('1:100')
    // Lengths in metres, areas in square metres.
    expect(textOf(iso.pages[7]!)).toContain('No.RoomUseFloorArea (m²)Height')
  })

  it('leaves no software trace: no label in any language, no "Grid", no id of the plan and no tool name; no Grid in the PDF metadata', () => {
    const labels = ['General guidance, not your local rules', 'Orientación general, no sus normas locales', 'Orientation générale, pas vos règles locales', 'Allgemeine Orientierung, nicht Ihre örtlichen Vorschriften', '一般的な目安であり、地域の規定ではありません', '一般性指引，并非您当地的规定']
    for (const page of iso.pages) {
      const words = textOf(page)
      for (const text of words) {
        for (const label of labels) expect(text).not.toContain(label)
        expect(text).not.toMatch(/\bGrid\b/)
        expect(text).not.toContain('grid_')
        expect(idsIn(text)).toEqual([])
      }
    }
    const raw = Buffer.from(iso.pdf).toString('latin1')
    expect(raw).not.toMatch(/\/(Creator|Producer)\s*\(Grid\)/)
    expect(raw).not.toMatch(/\/(Creator|Producer)\s*\([^)]*Grid/)
  })

  it('is vector, black on white with one grey: no image and no other colour', () => {
    const colours = new Set<string>()
    for (const page of iso.pages) {
      expect(page.hasImage).toBe(false)
      for (const path of page.paths) {
        if (/f|B|b/.test(path.paint)) colours.add(path.fill)
        if (/S|s|B|b/.test(path.paint)) colours.add(path.stroke)
      }
    }
    // Black, white, and the grey #8c8c8c (140 of 255).
    const shown = (colour: string): string => colour.split(' ').map((v) => Number(v).toFixed(2)).join(' ')
    const allowed = new Set(['0.00 0.00 0.00', '1.00 1.00 1.00', '0.55 0.55 0.55'])
    expect([...colours].map(shown).filter((c) => !allowed.has(c))).toEqual([])
  })

  it('gives the same bytes for the same plan and date', async () => {
    const again = await setOf(house, 'iso.json')
    expect(Buffer.from(again.pdf).equals(Buffer.from(iso.pdf))).toBe(true)
  }, 240_000)

  it('with the US template: sheets numbered A-101, ANSI C paper chosen with the scale, lengths in feet and inches', async () => {
    // A room 3.81 m wide reads 12'-6" (3.81 / 0.3048 = 12.5 ft).
    const plan = { ...house, sheets: { template: 'us', status: 'For permit', drawnBy: 'MJ', checkedBy: 'SR' } }
    const us = await setOf(plan, 'us.json')
    const numbers = us.pages.map(numberOf)
    expect(numbers[0]).toBe('A-000')
    expect(numbers.slice(1, 4)).toEqual(['A-101', 'A-102', 'A-103'])
    // SHT-88: the four elevations packed on one sheet; SHT-101: on ANSI C, the plans at 1/4" = 1'-0".
    expect(numbers[4]).toBe('A-201')
    expect(numbers[5]).toBe('A-301')
    // SHT-68: the wall take-off goes on in the schedules' series.
    expect(numbers.slice(6)).toEqual(['A-601', 'A-602', 'A-603', 'A-604'])
    for (const page of us.pages) {
      expect(page.width).toBeCloseTo(22 * 25.4, 0)
      expect(page.height).toBeCloseTo(17 * 25.4, 0)
    }
    const all = us.pages.flatMap(textOf)
    expect(all).toContain('For permit')
    expect(all).toContain('MJ')
    expect(all).toContain('SR')
    expect(all.some((t) => t.includes('m²'))).toBe(false)
    expect(all.some((t) => /\d'-\d+"/.test(t))).toBe(true)
  }, 240_000)

  it('with the US template, a room 3.81 m across reads 12\'-6" on its plan', async () => {
    // 3.81 m / 0.3048 m a foot = 12.5 ft = 12'-6".
    writeRoomsIntoProject(openProject(dir, dir), 'walls outside 0.3 inside 0.1 height 2.6\nroom living "Living room" living 5 x 3.81\ndoor front in living south, centred, 0.9 wide, opens in\n', 'one.json')
    const plan = { ...(JSON.parse(readFileSync(join(dir, 'one.json'), 'utf8')) as Record<string, unknown>), sheets: { template: 'us' } }
    const us = await setOf(plan, 'one-us.json')
    const plans = us.pages.filter((page) => /^A-1\d\d$/.test(numberOf(page)) && titleOf(page) !== 'Setting-out plan')
    expect(plans).toHaveLength(1)
    expect(textOf(plans[0]!).some((t) => t.includes('12\'-6"'))).toBe(true)
    expect(textOf(plans[0]!).some((t) => /\d\.\d\d m/.test(t))).toBe(false)
  }, 240_000)

  it('follows the firm\'s sheet list and settings, and the plan\'s own sheets over them', async () => {
    writeFileSync(join(dir, 'firm-standards.json'), JSON.stringify({ version: '1', sheets: { template: 'us', status: 'For review', list: ['cover', 'schedules', 'plans'] } }))
    try {
      const firm = await setOf(house, 'firm.json')
      expect(firm.pages.map(numberOf)).toEqual(['A-000', 'A-601', 'A-602', 'A-101', 'A-102'])
      expect(firm.pages.flatMap(textOf)).toContain('For review')
      const own = await setOf({ ...house, sheets: { template: 'iso', status: 'For tender' } }, 'firm-own.json')
      expect(own.pages.map(numberOf)).toEqual(['A-00', 'A-01', 'A-02', 'A-03', 'A-04'])
      expect(own.pages.flatMap(textOf)).toContain('For tender')
    } finally {
      rmSync(join(dir, 'firm-standards.json'))
    }
  }, 240_000)

  it('refuses a paper it does not print on, naming the papers it does', async () => {
    writeFileSync(join(dir, 'odd.json'), JSON.stringify({ ...house, sheets: { paper: 'B9' } }))
    const run = await grid('sheet', 'odd.json', '--date', '2026-12-01')
    expect(run.status).not.toBe(0)
    expect(run.err).toContain('B9')
    expect(run.err).toContain('ANSI B')
  })
})

describe('no software trace on the other sheets (SHT-66)', () => {
  it('a check sheet names no id and carries no label; its PDF metadata no Grid', async () => {
    const run = await grid('sheet', 'house.json', '--layout', 'check', '--date', '2026-12-01', '--out', 'check.pdf')
    expect(run.status).toBe(0)
    const pdf = new Uint8Array(readFileSync(join(dir, 'check.pdf')))
    const label = 'General guidance, not your local rules'
    for (let i = 0; i < pdfPageCount(pdf); i++) {
      for (const text of textOf(readPdf(pdf, i))) {
        expect(text).not.toContain(label)
        expect(text).not.toMatch(/\bGrid\b/)
        expect(idsIn(text)).toEqual([])
      }
    }
    expect(Buffer.from(pdf).toString('latin1')).not.toMatch(/\/(Creator|Producer)\s*\([^)]*Grid/)
  }, 240_000)

  it('a brief that says renders: false keeps the 3D still off the client sheet\'s cover', async () => {
    // The client sheet's floor plans are pictures too: the still is the one picture the brief takes away.
    const images = async (file: string): Promise<number> => {
      const run = await grid('sheet', file, '--layout', 'client', '--date', '2026-12-01', '--out', `${file}.pdf`)
      expect(run.status).toBe(0)
      return Buffer.from(readFileSync(join(dir, `${file}.pdf`))).toString('latin1').match(/\/Subtype\s*\/Image/g)?.length ?? 0
    }
    writeFileSync(join(dir, 'still.json'), JSON.stringify(house))
    writeFileSync(join(dir, 'plain.json'), JSON.stringify(house))
    writeFileSync(join(dir, 'plain.brief.json'), JSON.stringify({ version: '1', rooms: [], renders: false }))
    expect(await images('plain.json')).toBe((await images('still.json')) - 1)
  }, 240_000)
})
