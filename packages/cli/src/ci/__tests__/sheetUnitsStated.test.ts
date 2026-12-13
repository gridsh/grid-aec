import { describe, expect, it } from 'vitest'
import { EXAMPLE_BUILD_UPS, validatePlan } from '@ongrid/floorplan/geometry'
import { FILE_LANGUAGES, loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { sheetMeasure } from '../../sheet/drawingFiles'
import { sheetInk } from '../../sheet/set/ink'
import { constructionSet } from '../../sheet/set/build'
import { printedPage } from '../../sheet/set/printed'
import { sheetDrawings } from '../construction'
import type { CiSheet } from '../context'
import { ciSetInMemory } from '../read'
import { runCi, type CiResult } from '../run'

/**
 * FIX-12: a sheet states its own length unit. A metric plan's types and details sheets print
 * layer thicknesses and detail figures in millimetres and say so once; `sheet/unit-mixed` holds
 * each such sheet to millimetres and every other sheet to the plan's unit. A house 6.00 x 4.00 m
 * to its outside faces, outside walls of the example masonry cavity wall (350 mm) on the example
 * concrete slab (250 mm), a window in its south wall and a door in its north wall.
 */
const date = new Date('2026-12-10T12:00:00Z')
const measure = await sheetMeasure()
const ink = await sheetInk()
for (const language of FILE_LANGUAGES) await loadLanguage(language)

function house(display: Record<string, unknown>): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.35, height: 2.7, wallType: 'ext' })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    display,
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, slabBuildUp: 'example-concrete-slab' }],
    types: { walls: [{ id: 'ext', name: 'External wall', buildUp: 'example-masonry-cavity-wall' }] },
    buildUps: [...EXAMPLE_BUILD_UPS],
    walls: [
      wall('s', [0.175, 0.175], [5.825, 0.175]),
      wall('e', [5.825, 0.175], [5.825, 3.825]),
      wall('n', [5.825, 3.825], [0.175, 3.825]),
      wall('w', [0.175, 3.825], [0.175, 0.175]),
    ],
    rooms: [{ id: 'living', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [
      { id: 'win', wall: 's', type: 'window', offset: 0.8, width: 1.2, height: 1.2, sill: 0.9 },
      { id: 'door', wall: 'n', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    ],
  })
}

async function sheetsOf(plan: FloorPlan, language: 'en' | 'es' = 'en'): Promise<CiSheet[]> {
  const set = await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'Test house', words: null, firm: null, language, date, measure })
  return set.pages.map((page) => ({ number: page.number, title: page.title, family: page.family, ...(page.floor === undefined ? {} : { floor: page.floor }), printed: printedPage(page.nodes, ink), drawings: sheetDrawings(page) }))
}

const ci = (sheets: readonly CiSheet[], plan: FloorPlan): CiResult => runCi({ ...ciSetInMemory(plan), construction: { sheets, plan, given: [] } })
const lines = (result: CiResult): string[] => result.findings.filter((f) => f.code === 'sheet/unit-mixed').map((f) => f.line)
const sheetOf = (sheets: readonly CiSheet[], family: string): CiSheet => sheets.find((s) => s.family === family)!
/** The sheet with one more text printed on it, as a text of the person's own words would be: no part of Grid's. */
const withText = (sheet: CiSheet, text: string, parts: readonly string[] = []): CiSheet => {
  const first = sheet.printed.texts[0]!
  return { ...sheet, printed: { ...sheet.printed, texts: [...sheet.printed.texts, { ...first, text, parts }] } }
}
const replaced = (sheets: readonly CiSheet[], one: CiSheet): CiSheet[] => sheets.map((s) => (s.number === one.number ? one : s))
const UNIT_NOTE = 'Thicknesses and dimensions in mm'
const noteOf = (sheet: CiSheet): string[] => sheet.printed.texts.filter((t) => t.parts[0] === 'sheet-unit').map((t) => t.text)
const textsOf = (sheet: CiSheet): string[] => sheet.printed.texts.map((t) => t.text)

describe('a sheet states its own length unit (FIX-12)', () => {
  it('a metric plan\'s types and details sheets say so once and pass: 100 mm, 50 mm, 350 mm and the quantity line without the walls\' length', async () => {
    const plan = house({ length: 'm' })
    const sheets = await sheetsOf(plan)
    for (const family of ['wall-types', 'details']) expect(noteOf(sheetOf(sheets, family))).toEqual([UNIT_NOTE])
    // The run's length (18.60 m) is the take-off's, so the line gives the count and the face: 18.60 x 2.70 less the window and door, 46.89 m².
    expect(textsOf(sheetOf(sheets, 'wall-types')).filter((t) => t.startsWith('Walls: 4'))).toEqual(['Walls: 4, 46.89 m² of face less openings'])
    expect(lines(ci(sheets, plan))).toEqual([])
  }, 120_000)

  it('says so in Spanish, and a plan in centimetres states it too', async () => {
    const plan = house({ length: 'cm' })
    const sheets = await sheetsOf(plan, 'es')
    expect(noteOf(sheetOf(sheets, 'wall-types'))).toEqual(['Espesores y dimensiones en mm'])
    expect(lines(ci(sheets, plan))).toEqual([])
  }, 120_000)

  it('fails the types sheet with a figure of 2.40 m added to it, naming m and mm', async () => {
    const plan = house({ length: 'm' })
    const sheets = await sheetsOf(plan)
    const types = sheetOf(sheets, 'wall-types')
    const result = ci(replaced(sheets, withText(types, 'Clear height 2.40 m')), plan)
    expect(lines(result)).toEqual([
      `fail sheet/unit-mixed Sheet ${types.number} "Wall, floor and roof types": figures in m ("Clear height 2.40 m"); every length in mm, the unit the sheet states, and every area in m², the plan's unit`,
    ])
  }, 120_000)

  it('fails a plan sheet of the same set with a figure of 900 mm, against m', async () => {
    const plan = house({ length: 'm' })
    const sheets = await sheetsOf(plan)
    const floor = sheetOf(sheets, 'plans')
    const result = ci(replaced(sheets, withText(floor, 'Door 900 mm')), plan)
    expect(lines(result)).toEqual([
      `fail sheet/unit-mixed Sheet ${floor.number} "${floor.title}": figures in mm ("Door 900 mm"); every length in m and every area in m², the plan's units`,
    ])
  }, 120_000)

  it('is stated only by Grid\'s own line on a types or details sheet', async () => {
    const plan = house({ length: 'm' })
    const sheets = await sheetsOf(plan)
    // The plan sheet carries Grid's part name on a text: it is no types or details sheet, so it states nothing.
    const floor = sheetOf(sheets, 'plans')
    const faked = withText(withText(floor, UNIT_NOTE, ['sheet-unit']), 'Door 900 mm')
    expect(lines(ci(replaced(sheets, faked), plan))).toHaveLength(1)
    // A types sheet with Grid's line taken off, and the same words added as a text of the person's, is held to the plan's unit: its 100 mm layers fail.
    const types = sheetOf(sheets, 'wall-types')
    const bare = { ...types, printed: { ...types.printed, texts: types.printed.texts.filter((t) => t.parts[0] !== 'sheet-unit') } }
    expect(lines(ci(replaced(sheets, withText(bare, UNIT_NOTE)), plan))).toHaveLength(1)
  }, 120_000)

  it('keeps inches for a plan in feet and inches: no note, no finding', async () => {
    const plan = house({ length: 'ft-in', area: 'ft2' })
    const sheets = await sheetsOf(plan)
    for (const family of ['wall-types', 'details']) expect(noteOf(sheetOf(sheets, family))).toEqual([])
    expect(lines(ci(sheets, plan))).toEqual([])
    // 350 mm is 13 3/4 inches, written in feet and inches as before.
    expect(textsOf(sheetOf(sheets, 'wall-types')).filter((t) => t.startsWith('Total'))[0]).toBe('Total 13 3/4"')
  }, 120_000)

  it('needs no note for a plan in millimetres', async () => {
    const plan = house({ length: 'mm' })
    const sheets = await sheetsOf(plan)
    for (const family of ['wall-types', 'details']) expect(noteOf(sheetOf(sheets, family))).toEqual([])
    expect(lines(ci(sheets, plan))).toEqual([])
  }, 120_000)
})
