/**
 * SHT-67: the setting-out sheet. Its words and figures are read back from the page's nodes as a
 * reader of the printed sheet would read them: the table's cells, the numbers by the points and
 * the distances drawn to the boundary.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { el, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { drawingSheetPdf, sheetMeasure } from '../../drawingFiles'
import { drawingSheetSvg, type DrawingSheet } from '../../drawingSheet'
import { VECTOR_TAGS, vectorAttribute, vectorIgnores } from '../../vector'
import { settingOutSheets, type SettingOutRequest } from '../settingOut'

const date = new Date('2026-12-10T12:00:00Z')
const measure = await sheetMeasure()
const sheetsOf = (plan: FloorPlan, request: SettingOutRequest = {}, language?: 'en' | 'es'): DrawingSheet[] =>
  settingOutSheets({ file: 'plan.json', plan, ...validatePlan(plan) }, request, { project: 'Test house', date, measure, ...(language === undefined ? {} : { language }) })

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
function all(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
}
const textOf = (node: SvgNode): string => node.children.filter((c): c is string => typeof c === 'string').join('')
const part = (sheet: DrawingSheet, name: string): SvgNode[] => all(sheet.nodes).filter((node) => node.attrs['data-part'] === name)
/** The table's cells, in the order the page writes them. */
const cells = (sheet: DrawingSheet): string[] => part(sheet, 'setting-out-table').flatMap((table) => all(table.children).filter((node) => node.tag === 'text').map(textOf))

/** A house 10.00 x 8.00 m to its outside faces, walls 0.30 m, 5.00 m east and 6.00 m north of a 20 x 30 m plot's south-west corner. */
function boxHouse(site: [number, number][] | null = [[0, 0], [20, 0], [20, 30], [0, 30]]): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' as const })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [5.15, 6.15], [14.85, 6.15]), wall('e', [14.85, 6.15], [14.85, 13.85]), wall('n', [14.85, 13.85], [5.15, 13.85]), wall('w', [5.15, 13.85], [5.15, 6.15])],
    rooms: [{ id: 'house', name: 'House', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
    ...(site === null ? {} : { site: { boundary: site } }),
  })
}

/** A terrace 60 m long and 6 m deep, a cross wall every 2 m: more points than one page's table holds. */
function terrace(): FloorPlan {
  const walls = [
    { id: 's', start: [0, 0], end: [60, 0] },
    { id: 'e', start: [60, 0], end: [60, 6] },
    { id: 'n', start: [60, 6], end: [0, 6] },
    { id: 'w', start: [0, 6], end: [0, 0] },
  ].map((w) => ({ ...w, thickness: 0.3, height: 2.7, kind: 'exterior' }))
  const cross = Array.from({ length: 29 }, (_, i) => ({ id: `x${i + 1}`, start: [2 * (i + 1), 0], end: [2 * (i + 1), 6], thickness: 0.1, height: 2.7, kind: 'interior' }))
  return parseFloorPlan({ version: '1', units: 'm', walls: [...walls, ...cross], rooms: [], openings: [], site: { boundary: [[-5, -5], [65, -5], [65, 11], [-5, 11]] } })
}

const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

describe('the setting-out sheet', () => {
  it('gives the 10 x 8 house\'s corners from the plot\'s south-west corner, to the millimetre, and its four distances', () => {
    const [sheet, ...more] = sheetsOf(boxHouse())
    expect(more).toEqual([])
    // The plot is 20 x 30 m: 300 mm tall at 1:100, more than A3 leaves the drawing; at 1:200 it fits.
    expect([sheet!.paper.name, sheet!.scale]).toEqual(['A3', 200])
    const table = cells(sheet!)
    // Points 1 to 4, clockwise from the north-west corner: number, E, N, what it is.
    const row = (number: string): string[] => table.slice(table.indexOf(number), table.indexOf(number) + 3)
    expect(row('1')).toEqual(['1', '5.000', '14.000'])
    expect(row('2')).toEqual(['2', '15.000', '14.000'])
    expect(row('3')).toEqual(['3', '15.000', '6.000'])
    expect(row('4')).toEqual(['4', '5.000', '6.000'])
    expect(table).toContain('outside corner, W01, W04 outside face')
    // The distances, in the table and drawn: 16.00 north, 5.00 east, 6.00 south, 5.00 west.
    expect(table.join(' | ')).toContain('W01 | the north boundary | 16.00 | W02 | the east boundary | 5.00 | W03 | the south boundary | 6.00 | W04 | the west boundary | 5.00')
    expect(part(sheet!, 'distance-figure').map(textOf)).toEqual(['16.00', '5.00', '6.00', '5.00'])
    expect(sheet!.words.notes[0]).toBe('E and N are measured from the origin, corner 1 of the boundary (its south-west corner), along the drawing: N up the sheet, E to its right.')
  })

  it('draws the boundary, the outline, the origin and a number by every point, each once', () => {
    const [sheet] = sheetsOf(house)
    expect(part(sheet!, 'boundary')).toHaveLength(1)
    expect(part(sheet!, 'outline')).toHaveLength(1)
    expect(part(sheet!, 'origin')).toHaveLength(1)
    const numbers = part(sheet!, 'point-number').map(textOf)
    expect(numbers).toEqual(numbers.map((_, i) => String(i + 1)))
    const table = cells(sheet!)
    for (const number of numbers) expect(table.filter((cell) => cell === number).length, number).toBeGreaterThanOrEqual(1)
    // The sample house's plot is 14 x 18.4 m: on A3 at 1:100.
    expect([sheet!.paper.name, sheet!.scale]).toEqual(['A3', 100])
    expect(drawingSheetSvg(sheet!)).toContain('Setting-out plan')
  })

  it('draws a plot too large for 1:100 on A3 at 1:200', () => {
    const [sheet] = sheetsOf(boxHouse([[0, 0], [30, 0], [30, 40], [0, 40]]))
    expect([sheet!.paper.name, sheet!.paper.orientation, sheet!.scale]).toEqual(['A3', 'landscape', 200])
    expect(sheet!.chosen).toEqual({ scale: true, paper: true })
  })

  it('on the paper asked for, draws a plot too large for 1:200 at the next scale that fits, and says so', () => {
    const [sheet] = sheetsOf(boxHouse([[0, 0], [80, 0], [80, 90], [0, 90]]), { paper: 'A3' })
    expect(sheet!.scale).toBe(500)
    expect(sheet!.words.notes).toContain('At 1:100 the plot does not fit A3: it is drawn at 1:500.')
  })

  it('with no plot, measures from the building\'s south-west corner, says so and draws no distance', () => {
    const [sheet] = sheetsOf(boxHouse(null))
    expect(sheet!.words.notes[0]).toBe("The plan states no boundary that can be measured: E and N are measured from the building's south-west outside corner, along the drawing: N up the sheet, E to its right.")
    expect(part(sheet!, 'boundary')).toEqual([])
    expect(part(sheet!, 'boundary-distance')).toEqual([])
    expect(sheet!.words.caption).toBe('Setting-out of Ground floor, drawn at 1:100 on A3.')
    const table = cells(sheet!)
    expect(table.slice(table.indexOf('4'), table.indexOf('4') + 3)).toEqual(['4', '0.000', '0.000'])
  })

  it('goes on over more pages when the table is longer than one, every point once', () => {
    const sheets = sheetsOf(terrace())
    expect(sheets.length).toBeGreaterThan(1)
    expect(sheets.map((s) => s.part)).toEqual(sheets.map((_, i) => ({ index: i + 1, count: sheets.length })))
    // The drawing is on the first page alone; each page has the title block.
    expect(sheets.map((s) => part(s, 'setting-out-drawing').length)).toEqual(sheets.map((_, i) => (i === 0 ? 1 : 0)))
    expect(sheets.every((s) => part(s, 'title-block').length === 1)).toBe(true)
    const numbers = part(sheets[0]!, 'point-number').map(textOf)
    const listed = sheets.flatMap((s) => part(s, 'setting-out-table').flatMap((table) => table.children.filter(isNode)))
      .filter((node) => node.attrs['text-anchor'] === 'end' && /^\d+$/.test(textOf(node)))
      .map(textOf)
    // The number column holds each point once.
    expect([...listed].sort()).toEqual([...numbers].sort())
  })

  it('writes the sheet in the language asked for', async () => {
    await loadLanguage('es')
    const [sheet] = sheetsOf(boxHouse(), {}, 'es')
    expect(sheet!.words.drawing).toBe('Plano de replanteo')
    expect(cells(sheet!)).toContain('esquina exterior, cara exterior de W01, W04')
  })

  it('in the construction set, takes the set\'s paper the way the set binds it, its title block and its north, with no caption', () => {
    const asked: { title: string; width: number; scale: number }[] = []
    const plan = { ...boxHouse(), north: 30 } as FloorPlan
    const options = (north: boolean) => ({
      project: 'Test house', date, measure, plain: true, north, orientation: 'landscape' as const, blockWidth: 120,
      block: (words: { drawing: string }, width: number, _floor: string, scale: number) => {
        asked.push({ title: words.drawing, width, scale })
        return { width, height: 30, nodes: (x: number, y: number): SvgNode[] => [el('rect', { 'data-part': 'set-block', x, y, width, height: 30 })] }
      },
    })
    const [sheet] = settingOutSheets({ file: 'plan.json', plan, ...validatePlan(plan) }, { paper: 'A3' }, options(true))
    expect(sheet!.paper).toMatchObject({ name: 'A3', orientation: 'landscape', width: 420, height: 297 })
    expect(part(sheet!, 'set-block')).toHaveLength(1)
    expect(asked.at(-1)).toEqual({ title: 'Setting-out plan', width: 120, scale: sheet!.scale })
    expect(part(sheet!, 'caption')).toEqual([])
    expect(sheet!.north).not.toBeNull()
    const [plain] = settingOutSheets({ file: 'plan.json', plan, ...validatePlan(plan) }, { paper: 'A3' }, options(false))
    expect(plain!.north).toBeNull()
  })

  it('draws only what the PDF writer draws, and prints', async () => {
    const [sheet] = sheetsOf(house)
    for (const node of all(sheet!.nodes)) {
      expect(VECTOR_TAGS as readonly string[]).toContain(node.tag)
      for (const name of Object.keys(node.attrs)) if (!vectorIgnores(name)) expect(vectorAttribute(node.tag, name), `${node.tag} ${name}`).toBe(true)
    }
    const pdf = await drawingSheetPdf([sheet!], 'Setting-out')
    expect(pdf.length).toBeGreaterThan(1000)
  })
})
