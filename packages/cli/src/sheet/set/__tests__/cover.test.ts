/**
 * SHT-75: the cover's own words (the idea, what is assumed, what is still to decide, the notes),
 * the areas by level and key figures under them, and the plan's own list of sheets. Each read
 * back from the pages' nodes as a reader of the printed cover would read them.
 */
import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { parseSheetWords, type SheetWords } from '@ongrid/floorplan/types/sheet'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { parseBrief } from '../../../brief/brief'
import { planAreas } from '../../../quantities/areas'
import { surveyPlan } from '../../../quantities/survey'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet, type ConstructionSet } from '../build'
import { briefAssumptions, coverAssumed } from '../coverWords'
import type { FirmSheets } from '../settings'
import type { SetPage } from '../page'

const root = resolve(__dirname, '../../../../../..')
const date = new Date('2026-12-11T12:00:00Z')
const measure = await sheetMeasure()
const house = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(root, 'docs', 'samples', 'house.json'), 'utf8')))

async function setOf(words: Record<string, unknown> | null, more: { firm?: FirmSheets; brief?: unknown; plan?: FloorPlan } = {}): Promise<ConstructionSet> {
  const plan = more.plan ?? house()
  const parsed: SheetWords | null = words === null ? null : parseSheetWords({ version: '1', ...words }, ['ground', 'first'])
  return constructionSet({ file: 'house.json', plan, ...validatePlan(plan) }, {
    name: 'House by the lane', words: parsed, firm: more.firm ?? null, language: 'en', date, measure,
    brief: more.brief === undefined ? null : parseBrief(more.brief),
  })
}

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
function all(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
}
const textOf = (node: SvgNode): string => all([node]).flatMap((one) => one.children.filter((c): c is string => typeof c === 'string')).join('')
const texts = (node: SvgNode): string[] => all([node]).filter((one) => one.tag === 'text').map(textOf)
const parts = (page: SetPage, name: string): SvgNode[] => all(page.nodes).filter((node) => node.attrs['data-part'] === name)
/** The text lines of a part over every cover page, in order. */
const linesOf = (pages: readonly SetPage[], name: string): string[] => pages.flatMap((page) => parts(page, name).flatMap(texts))
const covers = (set: ConstructionSet): SetPage[] => set.pages.filter((page) => page.family === 'cover')

describe('the cover\'s own words (SHT-75)', () => {
  const idea = [
    'A narrow house that turns its back to the lane and opens to the garden.',
    'The stair sits in the middle, so every room upstairs is reached from one landing.',
  ]
  const brief = {
    version: '1',
    rooms: [
      { name: 'Bathroom', area: 4.5, level: 'should', source: 'assumed' },
      { name: 'Kitchen and dining', inside: [3, 4], level: 'should', source: 'assumed' },
      { name: 'Study', level: 'should', source: 'assumed' },
      { name: 'Living room', at_least: 20, level: 'must', source: 'given', quote: 'a big living room' },
    ],
  }

  it('prints the idea\'s two paragraphs, four assumed lines (two the author\'s, two the brief\'s, the repeat once) and one item to decide, in that order', async () => {
    const set = await setOf({
      idea,
      assumed: ['The bathroom about 4.5 m², to confirm with the family', 'Ceilings 2.50 m high on both floors'],
      toDecide: ['Whether the study needs a door to the landing'],
    }, { brief })
    const pages = covers(set)
    // The two paragraphs, wrapped, every word in its order.
    expect(linesOf(pages, 'cover-idea').join(' ')).toBe(idea.join(' '))
    expect(linesOf(pages, 'cover-assumed')).toEqual([
      'Assumed, please confirm',
      '•', 'The bathroom about 4.5 m², to confirm with the family',
      '•', 'Ceilings 2.50 m high on both floors',
      '•', '"Kitchen and dining" inside assumed 3 x 4 m',
      '•', '"Study": assumed',
    ])
    expect(linesOf(pages, 'cover-to-decide')).toEqual(['To be decided', '•', 'Whether the study needs a door to the landing'])
    // No notes given: no heading for them.
    expect(linesOf(pages, 'cover-notes')).toEqual([])
    // In that order down the left column: the idea, assumed, to decide. FIX-7: the areas and the figures stand in the right column under the key, in that order.
    const top = (name: string): number => Math.min(...parts(pages[0]!, name).flatMap((g) => all([g]).filter((t) => t.tag === 'text').map((t) => Number(t.attrs['y']))))
    const left = ['cover-idea', 'cover-assumed', 'cover-to-decide'].map(top)
    expect([...left].sort((a, b) => a - b)).toEqual(left)
    const keyTop = Math.max(...parts(pages[0]!, 'set-key').flatMap((g) => all([g]).filter((t) => t.tag === 'text').map((t) => Number(t.attrs['y']))))
    const right = ['cover-areas', 'cover-figures'].map(top)
    expect([...right].sort((a, b) => a - b)).toEqual(right)
    expect(right[0]!).toBeGreaterThan(keyTop)
    const leftOf = (name: string): number => Math.min(...parts(pages[0]!, name).flatMap((g) => all([g]).filter((t) => t.tag === 'text').map((t) => Number(t.attrs['x']))))
    expect(leftOf('cover-areas')).toBe(leftOf('set-key'))
    expect(leftOf('cover-areas')).toBeGreaterThan(leftOf('cover-idea'))
    // Something to say, so the report does not ask for it.
    expect(set.notes.some((note) => note.startsWith('The cover carries no design idea'))).toBe(false)
  })

  it('keeps the cover on one page for a two-paragraph idea and a few assumed lines (FIX-7)', async () => {
    const set = await setOf({
      idea,
      assumed: ['The bathroom about 4.5 m², to confirm with the family', 'Ceilings 2.50 m high on both floors', 'The roof is flat'],
      toDecide: ['Whether the study needs a door to the landing'],
      notes: ['All sizes in metres.'],
    }, { brief })
    expect(covers(set)).toHaveLength(1)
  })

  it('reads each assumed wish of the brief once, in its words and figures, and leaves out the one a line of the author\'s says', () => {
    const lines = [
      { state: 'missed', wish: 'room', level: 'should', source: 'assumed', quote: null, document: null, drawnOtherwise: null, asked: '4.5', drawn: '4.80', unit: 'm²', parts: [], text: 'missed (should, assumed): "Bathroom" area assumed 4.5, drawn 4.80 m².', where: 'rooms[0]' },
      { state: 'missed', wish: 'door_width', level: 'must', source: 'assumed', quote: null, document: null, drawnOtherwise: null, asked: 'at least 0.8', drawn: '0.75', unit: 'm', parts: [], text: 'missed (must, assumed): door "d1" ("Hall" to "WC") clear width assumed at least 0.8, drawn 0.75 m.', where: 'figures.door_width' },
      { state: 'missed', wish: 'door_width', level: 'must', source: 'assumed', quote: null, document: null, drawnOtherwise: null, asked: 'at least 0.8', drawn: '0.65', unit: 'm', parts: [], text: 'missed (must, assumed): door "d2" ("Hall" to "Store") clear width assumed at least 0.8, drawn 0.65 m.', where: 'figures.door_width' },
      { state: 'met', wish: 'room', level: 'must', source: 'given', quote: 'a study', document: null, drawnOtherwise: null, asked: null, drawn: null, unit: null, parts: [], text: 'met (must): "Study": asked for, drawn.', where: 'rooms[1]' },
    ] as const
    const assumed = briefAssumptions(lines)
    // The door width once, as the figure, never a door's id; the given wish left out.
    expect(assumed.map((a) => a.text)).toEqual(['"Bathroom" area assumed 4.5 m²', 'door width: assumed at least 0.8 m'])
    // "4,5" is the same figure written with a comma; a line naming the bathroom with another figure is not the same.
    expect(coverAssumed(['Bathroom of 4,5 m²'], assumed)).toEqual(['Bathroom of 4,5 m²', 'door width: assumed at least 0.8 m'])
    expect(coverAssumed(['Bathroom of 6 m²'], assumed)).toEqual(['Bathroom of 6 m²', '"Bathroom" area assumed 4.5 m²', 'door width: assumed at least 0.8 m'])
  })

  it('goes on over a second cover page with an idea too long for one, and cuts nothing', async () => {
    const paragraph = (n: number): string => Array.from({ length: 190 }, (_, i) => `word${n}x${i}`).join(' ').slice(0, 1200).replace(/ \S*$/, '')
    const long = [paragraph(1), paragraph(2), paragraph(3)]
    const notes = Array.from({ length: 20 }, (_, i) => `Note ${i + 1}: the contractor confirms every size on site before work starts, and reports any difference to the architect.`)
    // SHT-101: on A3, which this much text overflows; A2, which the set would choose, holds more.
    const set = await setOf({ idea: long, notes, sheets: { paper: 'A3' } })
    const pages = covers(set)
    expect(pages.length).toBeGreaterThanOrEqual(2)
    // Every word of the input is found in the pages' text, in order.
    const printed = pages.flatMap((page) => parts(page, 'cover-idea').flatMap(texts)).filter((line) => !line.endsWith('(continued)'))
    expect(printed.join(' ')).toBe(long.join(' '))
    const noteLines = linesOf(pages, 'cover-notes').filter((line) => line !== '•' && line !== 'Notes' && line !== 'Notes (continued)')
    expect(noteLines.join(' ')).toBe(notes.join(' '))
    // The index is printed once, whole: every sheet after the cover is in it.
    const indexed = pages.flatMap((page) => parts(page, 'drawing-index').flatMap(texts))
    for (const page of set.pages.filter((one) => one.family !== 'cover')) expect(indexed).toContain(page.number)
    // The key is on the first cover only.
    expect(pages.map((page) => parts(page, 'set-key').length)).toEqual([1, ...pages.slice(1).map(() => 0)])
  })

  it('says in the set\'s notes, once, which fields would hold the idea and the assumptions when the cover has none', async () => {
    const set = await setOf(null)
    expect(set.notes.filter((note) => note.startsWith('The cover carries'))).toEqual([
      'The cover carries no design idea and no assumptions: write them in the sheet file beside the plan as idea, assumed and toDecide.',
    ])
    // Notes alone are not an idea or an assumption.
    expect((await setOf({ notes: ['All sizes in metres.'] })).notes.filter((note) => note.startsWith('The cover carries'))).toHaveLength(1)
    // A brief with an assumed wish puts it on the cover.
    expect((await setOf(null, { brief: { version: '1', rooms: [{ name: 'Study', level: 'should', source: 'assumed' }] } })).notes.filter((note) => note.startsWith('The cover carries'))).toEqual([])
  })
})

describe('the cover\'s areas and key figures (SHT-75)', () => {
  it('prints the gross and net areas the areas and the room schedule print, to the printed digit', async () => {
    const set = await setOf(null)
    const plan = house()
    const areas = planAreas(surveyPlan(plan))
    const cover = covers(set)[0]!
    const rows = parts(cover, 'cover-areas').flatMap(texts)
    // Heading, the columns, each floor (name, gross, net), and the total.
    expect(rows.slice(0, 4)).toEqual(['Areas by level (m²)', 'Level', 'Gross internal', 'Net'])
    const total = rows.slice(rows.indexOf('Total'), rows.indexOf('Total') + 3)
    expect(total).toEqual(['Total', areas.grossInternal!.toFixed(1), areas.net.toFixed(1)])
    expect(rows).toEqual(expect.arrayContaining(['Ground floor', 'First floor']))
    const figures = parts(cover, 'cover-figure').map(textOf)
    expect(figures.slice(0, 3)).toEqual([`${areas.grossInternal!.toFixed(1)} m²`, `${areas.net.toFixed(1)} m²`, '2'])
    // The room schedule's total, as its sheet prints it, is the cover's net.
    const schedule = set.pages.find((page) => page.title === 'Room schedule')!
    const scheduleTexts = all(schedule.nodes).filter((node) => node.tag === 'text').map(textOf)
    expect(scheduleTexts).toContain(areas.net.toFixed(1))
    // Its total row: "Total", the rooms counted (SHT-99: and those in the area), then the net area.
    const at = scheduleTexts.lastIndexOf('Total')
    expect(scheduleTexts[at + 1]).toMatch(/^\d+ rooms(, \d+ in the area)?$/)
    expect(scheduleTexts[at + 2]).toBe(total[2])
  })
})

describe('the plan\'s list of sheets (SHT-75)', () => {
  const families = (set: ConstructionSet): string[] => [...new Set(set.pages.map((page) => page.family))]

  it('prints the cover, then plans, then sections, and no other family, from the words file\'s list', async () => {
    expect(families(await setOf({ sheets: { list: ['cover', 'plans', 'sections'] } }))).toEqual(['cover', 'plans', 'sections'])
    // In the list's own order.
    expect(families(await setOf({ sheets: { list: ['cover', 'sections', 'plans'] } }))).toEqual(['cover', 'sections', 'plans'])
  })

  it('takes the plan\'s list over the firm\'s', async () => {
    const firm: FirmSheets = { list: ['cover', 'plans', 'sections'] }
    expect(families(await setOf(null, { firm }))).toEqual(['cover', 'plans', 'sections'])
    expect(families(await setOf({ sheets: { list: ['cover', 'plans'] } }, { firm }))).toEqual(['cover', 'plans'])
  })

  it('prints the cover first from a list that leaves it out', async () => {
    expect(families(await setOf({ sheets: { list: ['sections', 'plans'] } }))).toEqual(['cover', 'sections', 'plans'])
  })

  it('says a family listed with nothing to draw for this plan, and draws it not', async () => {
    // The sample house states no structure and no services.
    const set = await setOf({ sheets: { list: ['plans', 'structure', 'services'] } })
    expect(families(set)).toEqual(['cover', 'plans'])
    expect(set.notes.filter((note) => note.startsWith('The sheet list'))).toEqual([
      'The sheet list names structure, which has nothing to draw for this plan: no sheet of it is printed.',
      'The sheet list names services, which has nothing to draw for this plan: no sheet of it is printed.',
    ])
  })
})
