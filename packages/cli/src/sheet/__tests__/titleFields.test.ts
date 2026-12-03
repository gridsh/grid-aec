/**
 * SHT-41: the title block's own fields (client, architect, number, revision, phase) from the
 * sheet words, labelled in the sheet's language, with dates in the form of the place the plan
 * states. The names here are invented.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { FloorPlanSchema, parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import { drawingSheet, drawingSheetSvg } from '../drawingSheet'
import { drawingSheetPdf, sheetMeasure } from '../drawingFiles'
import { sheetDate, sheetPages, type SheetPicture } from '../pages'
import { sheetPdf } from '../pdf'
import { refuseClaims } from '../claims'
import { placeDate, titleFieldRows } from '../titleFields'
import { readPdf } from './readPdf'

const date = new Date('2026-11-22T00:00:00Z')
const words: SheetWords = {
  version: '1', name: 'Haus am Teich', client: 'Familie Beispiel', architect: 'Studio Nordlicht',
  number: 'A-101', revision: 'B', revisionDate: '2026-03-14', phase: 'Entwurfsplanung',
}
const inPlace = (country?: string): Pick<FloorPlan, 'site'> => (country === undefined ? {} : { site: { country } } as Pick<FloorPlan, 'site'>)

describe('a date in the form of the place the plan states', () => {
  it('writes the day as the place does', () => {
    expect(placeDate(date, inPlace('Germany'))).toBe('22.11.2026')
    expect(placeDate(date, inPlace('US'))).toBe('11/22/2026')
    expect(placeDate(date, inPlace('SE'))).toBe('2026-11-22')
    expect(placeDate(date, inPlace('JP'))).toBe('2026/11/22')
    expect(placeDate(date, inPlace('KR'))).toBe('2026. 11. 22.')
    expect(placeDate(date, inPlace('NL'))).toBe('22-11-2026')
    expect(placeDate(date, inPlace('Spain'))).toBe('22/11/2026')
  })

  it('leaves the form to the sheet when the plan states no place it knows', () => {
    expect(placeDate(date, inPlace())).toBeNull()
    expect(placeDate(date, inPlace('the moon'))).toBeNull()
  })
})

describe('the title block\'s own rows', () => {
  it('gives only the fields the words give, client and architect first, then number, revision and phase', () => {
    const rows = titleFieldRows(words, 'en', (day) => sheetDate(day, 'en'))
    expect(rows.map((row) => row.map((cell) => cell.field))).toEqual([['client', 'architect'], ['number', 'revision', 'phase']])
    expect(rows[1]!.map((cell) => cell.value)).toEqual(['A-101', 'B of 14 MAR 2026', 'Entwurfsplanung'])
    expect(titleFieldRows({ version: '1', phase: 'Concept' }, 'en', String)).toEqual([[{ field: 'phase', label: 'Phase', value: 'Concept' }]])
    expect(titleFieldRows({ version: '1', name: 'Only a name' }, 'en', String)).toEqual([])
    expect(titleFieldRows(null, 'en', String)).toEqual([])
  })

  it('labels them in German and dates the revision in the place\'s form', async () => {
    await loadLanguage('de')
    const rows = titleFieldRows(words, 'de', (day) => placeDate(day, inPlace('DE'))!)
    expect(rows.flat().map((cell) => cell.label)).toEqual(['Bauherr', 'Architekt', 'Plan-Nr.', 'Index', 'Planungsphase'])
    expect(rows[1]![1]!.value).toBe('B vom 14.03.2026')
  })

  it('says which page a number is on a drawing of several pages', () => {
    expect(titleFieldRows(words, 'en', String, { index: 2, count: 3 })[1]![0]!.value).toBe('A-101 (2/3)')
    expect(titleFieldRows(words, 'en', String, { index: 1, count: 1 })[1]![0]!.value).toBe('A-101')
  })

  it('refuses a phase that claims an approval', () => {
    expect(() => refuseClaims({ version: '1', phase: 'Approved for building' })).toThrow(/phase/)
  })
})

/** A 10 by 6 m room in Germany, its outside walls 0.2 m thick. */
const german = parseFloorPlan({
  version: '1',
  units: 'm',
  site: { country: 'Germany' },
  walls: [[0, 0], [10, 0], [10, 6], [0, 6]].map((start, i, all) => ({ id: `w${i}`, start, end: all[(i + 1) % 4], thickness: 0.2, height: 2.7, kind: 'exterior' })),
  rooms: [{ id: 'r', name: 'Atelier', boundary: ['w0', 'w1', 'w2', 'w3'], use: 'living' }],
  openings: [],
})
const loaded = (plan: FloorPlan) => ({ file: 'plan.json', plan, ...validatePlan(plan) })

describe('a drawing at a scale with the fields (SHT-6)', () => {
  it('prints them in its title block in German, with the German status and the date in the place\'s form', async () => {
    await loadLanguage('de')
    const sheet = drawingSheet(loaded(german), { scale: 50, paper: 'A3' }, { project: 'Haus am Teich', date, language: 'de', measure: await sheetMeasure(), titleWords: words })
    expect(sheet.words.date).toBe('22.11.2026')
    expect(sheet.words.status).toBe('Vorabzug')
    expect(sheet.words.fields?.flat().map((cell) => cell.value)).toEqual(['Familie Beispiel', 'Studio Nordlicht', 'A-101', 'B vom 14.03.2026', 'Entwurfsplanung'])
    const svg = drawingSheetSvg(sheet)
    for (const text of ['PROJEKT', 'MASSSTAB', 'DATUM', 'BAUHERR', 'ARCHITEKT', 'PLAN-NR.', 'INDEX', 'PLANUNGSPHASE', 'Familie Beispiel', 'Vorabzug', '22.11.2026']) expect(svg).toContain(`>${text}<`)
    expect(svg).not.toContain('>PROJECT<')
    expect(svg).not.toContain('>Draft<')
    const texts = readPdf(await drawingSheetPdf(sheet, 'test')).texts.map((t) => t.text)
    expect(texts).toEqual(expect.arrayContaining(['BAUHERR', 'Familie Beispiel', 'B vom 14.03.2026']))
  }, 60_000)

  it('keeps the block as it was with no fields', async () => {
    const measure = await sheetMeasure()
    const plain = drawingSheet(loaded(german), { scale: 50, paper: 'A3' }, { project: 'Haus am Teich', date, measure })
    expect(plain.words.fields).toEqual([])
    expect(drawingSheetSvg(plain)).not.toContain('title-fields')
    const titled = drawingSheet(loaded(german), { scale: 50, paper: 'A3' }, { project: 'Haus am Teich', date, measure, titleWords: words })
    expect(drawingSheetSvg(titled)).toContain('title-fields')
  }, 60_000)
})

describe('the elevations and sections pages of a sheet', () => {
  const plan = FloorPlanSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')))
  const house = { ...loaded(plan), plan: { ...plan, site: { ...plan.site, country: 'US' } } }
  const blocks = (layout: 'client' | 'check') => sheetPages(house, layout === 'client' ? words : null, layout, { name: 'plan', date }).pages
    .map((page) => page.picture)
    .filter((picture): picture is Extract<SheetPicture, { kind: 'drawings' }> => picture?.kind === 'drawings')
    .map((picture) => picture.block)

  it('carry the client sheet\'s fields, dated in the place\'s form; a check sheet takes none', () => {
    const client = blocks('client')
    expect(client.length).toBeGreaterThan(0)
    for (const block of client) {
      expect(block.date).toBe('11/22/2026')
      expect(block.fields?.flat().map((cell) => cell.value)).toEqual(['Familie Beispiel', 'Studio Nordlicht', 'A-101', 'B of 03/14/2026', 'Entwurfsplanung'])
    }
    for (const block of blocks('check')) expect(block.fields).toBeUndefined()
  })

  it('print them in the PDF', async () => {
    const sheet = sheetPages(house, words, 'client', { name: 'plan', date })
    const { pdf, sheet: laid } = await sheetPdf(house.plan, sheet)
    const index = laid.pages.findIndex((page) => page.kind === 'elevations')
    const texts = readPdf(pdf, index).texts.map((t) => t.text)
    expect(texts).toEqual(expect.arrayContaining(['CLIENT', 'Familie Beispiel', 'A-101', 'Entwurfsplanung']))
  }, 120_000)
})
