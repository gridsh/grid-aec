import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { compileRooms } from '../../api'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { printedPage, type InkMeasure, type PrintedText } from '../../sheet/set/printed'
import { clippedOnPage } from '../checks/pagesClipped'
import type { ComposedPage } from '../checks/pagesRead'
import { sheetClippedCheck } from '../checks/sheetClipped'
import { countsIn, miscountedRows, sheetRowsCheck } from '../checks/sheetRows'
import { constructionOf } from '../construction'
import type { CiSheet } from '../context'
import { ciSetInMemory } from '../read'
import { runCi, type CiResult } from '../run'

/**
 * SHT-99: grid ci holds the set's totals to their rows (`sheet/rows-miscounted`) and finds a text
 * cut short by its drawing's frame or the paper's edge (`sheet/text-clipped`, `pages/text-clipped`),
 * on Grid's own sets and on pages whose answer is worked out by hand.
 *
 * The hand-made pages are read with a measure of their own, so their boxes are known: a letter is
 * 0.6 of the size wide, its ink 0.7 of the size above the foot line and 0.2 below it.
 */
const ink: InkMeasure = (text) => ({ width: 0.6 * text.length, left: 0, right: 0.6 * text.length, ascent: 0.7, descent: 0.2 })
const paper = (): SvgNode => el('rect', { 'data-part': 'paper', x: 0, y: 0, width: 420, height: 297, fill: '#ffffff' })
const note = (x: number, y: number, size: number, text: string): SvgNode => el('text', { x, y, 'font-size': size, fill: '#000000' }, [text])
/** A drawing at 1:1 in a box from (10, 10) to (210, 110) on the A3: what it draws past the box is cut off. */
const drawing = (...nodes: SvgNode[]): SvgNode => el('svg', { x: 10, y: 10, width: 200, height: 100, viewBox: '0 0 200 100' }, nodes)

function sheet(nodes: readonly SvgNode[]): CiSheet {
  return { number: 'A-201', title: 'Elevations', family: 'elevations', printed: printedPage([paper(), ...nodes], ink) }
}
const ci = (sheets: readonly CiSheet[], plan: FloorPlan = flat()): CiResult => runCi({ ...ciSetInMemory(plan), construction: { sheets, plan, given: [] } })
const lines = (result: CiResult, code: string): string[] => result.findings.filter((f) => f.code === code).map((f) => f.line)

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

async function builtSheets(plan: FloorPlan): Promise<readonly CiSheet[]> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-ci-rows-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  const project = openProject(dir, dir, 'project')
  const set = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
  if ('problem' in set) throw new Error(set.problem)
  return set.sheets
}

/** The sheets with every text that reads `from` reading `to`, the rest as printed. */
const rewritten = (sheets: readonly CiSheet[], change: (text: PrintedText) => PrintedText): CiSheet[] =>
  sheets.map((s) => ({ ...s, printed: { ...s.printed, texts: s.printed.texts.map(change) } }))

describe('sheet/rows-miscounted', () => {
  const sample = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
  let sheets: readonly CiSheet[] = []
  beforeAll(async () => {
    sheets = await builtSheets(sample)
  }, 180_000)

  it('reads the counts a total writes, its group marks through', () => {
    expect(countsIn('12 rooms, 11 in the area')).toEqual([12, 11])
    expect(countsIn('10 doors, 8 windows, 2 openings')).toEqual([10, 8, 2])
    expect(countsIn('1,204 rooms')).toEqual([1204])
  })

  it('passes the sample house as Grid prints it: 12 rooms over 12 rows, 20 openings over 20, every segment', () => {
    expect(miscountedRows(sheets)).toEqual([])
    expect(runCi({ ...ciSetInMemory(sample), construction: { sheets, plan: sample, given: [] } }).checks).toContain(sheetRowsCheck.name)
  })

  it('fails the room schedule forced to print one room less, naming 11 over 12 rows', () => {
    const forced = rewritten(sheets, (t) => (t.text === '12 rooms, 11 in the area' ? { ...t, text: '11 rooms' } : t))
    const found = miscountedRows(forced)
    expect(found.map((f) => f.line)).toEqual([
      // SHT-101: the house's set on A2 at 1:50, its elevations on two sheets: the room schedule is A-09.
      'fail sheet/rows-miscounted Sheet A-09 "Room schedule": the total "11 rooms" of the room schedule counts 11, over 12 rows; a total of 12, the rows it closes',
    ])
  })

  it('fails the door and window schedule forced to count a door more: 21 over 20 rows', () => {
    const forced = rewritten(sheets, (t) => (t.text === '10 doors, 8 windows, 2 openings' ? { ...t, text: '11 doors, 8 windows, 2 openings' } : t))
    expect(miscountedRows(forced).map((f) => f.found)).toEqual(['the total "11 doors, 8 windows, 2 openings" of the door and window schedule counts 21, over 20 rows'])
  })
})

describe('sheet/text-clipped', () => {
  it('warns of a text running 0.5 mm past its drawing\'s right edge: 7 letters at 2.5 mm, 10.5 mm wide, from 200 to 210.5, cut at 210', () => {
    expect(lines(ci([sheet([drawing(note(190, 50, 2.5, 'Level 1'))])]), 'sheet/text-clipped')).toEqual([
      'warn sheet/text-clipped Sheet A-201 "Elevations": the text "Level 1" runs 0.5 mm past its drawing\'s frame on the right, which cuts it short; the whole text inside its drawing\'s frame',
    ])
  })

  it('passes it 0.1 mm inside, and a text wholly outside the box, which prints nothing', () => {
    expect(lines(ci([sheet([drawing(note(189.4, 50, 2.5, 'Level 1'))])]), 'sheet/text-clipped')).toEqual([])
    expect(lines(ci([sheet([drawing(note(230, 50, 2.5, 'Level 1'))])]), 'sheet/text-clipped')).toEqual([])
  })

  it('warns of a text past the paper\'s edge: from 415 to 425.5 on a sheet 420 wide, 5.5 mm past', () => {
    expect(lines(ci([sheet([note(415, 100, 2.5, 'Level 1')])]), 'sheet/text-clipped')).toEqual([
      'warn sheet/text-clipped Sheet A-201 "Elevations": the text "Level 1" runs 5.5 mm past the sheet\'s edge on the right; the whole text on the sheet',
    ])
  })

  describe('on Grid\'s own set of a cabin under a 50° roof', () => {
    const CABIN = `plan "Cabin"
walls outside 0.2 inside 0.1 height 2.4
windows sill 0.9 height 1.2

floor ground "Ground floor" level 0
roof gable pitch 50 eaves 2.4
room living "Living" living 7.2 x 9.0
door front in living south, centred, 0.9 wide, opens in, hinged west
window w-s1 in living south, 1.0 from west, 1.2 wide
window w-n in living north, 2.0 from west, 1.2 wide
`
    let sheets: readonly CiSheet[] = []
    beforeAll(async () => {
      const out = compileRooms(CABIN)
      if (!out.ok) throw new Error(JSON.stringify(out))
      sheets = await builtSheets(parseFloorPlan(out.file))
    }, 180_000)

    it('prints every level of its elevations inside the elevation\'s frame, and none forced 1 mm past its right edge', () => {
      const elevations = sheets.filter((s) => s.family === 'elevations')
      const levels = elevations.flatMap((s) => s.printed.texts).filter((t) => t.clip !== null && /\d\.\d\d/.test(t.text))
      expect(levels.length).toBeGreaterThan(0)
      expect(sheetClippedCheck.run({ set: { construction: { sheets, plan: flat(), given: [] } } } as never)).toEqual([])
      const one = levels[0]!
      const by = one.clip!.maxX + 1 - Math.max(...one.box.map((p) => p.x))
      const forced = rewritten(sheets, (t) => (t === one ? { ...t, box: t.box.map((p) => ({ x: p.x + by, y: p.y })) as unknown as PrintedText['box'] } : t))
      const found = sheetClippedCheck.run({ set: { construction: { sheets: forced, plan: flat(), given: [] } } } as never)
      expect(found.map((f) => f.code)).toEqual(['sheet/text-clipped'])
      expect(found[0]!.found).toBe(`the text "${one.text}" runs 1.0 mm past its drawing's frame on the right, which cuts it short`)
    })
  })
})

describe('pages/text-clipped', () => {
  /** A composed A3 page with one Grid part from (10, 10) to (210, 110). */
  const page = (texts: ComposedPage['texts']): ComposedPage => ({
    page: 1, file: 'set.pdf', width: 420, height: 297, number: 'A-201', title: 'Elevations', lines: [],
    parts: [{ part: 'elevation:south', plan: null, scale: 100, placedScale: 100, transform: [1, 0, 0, 1, 0, 0], box: [10, 10, 210, 110], index: 0, kind: 'elevation', of: 'south', known: true }],
    texts,
  })

  it('warns of the part\'s text running 2.0 mm past its frame at the top: its ink from y 8 to 11, the frame from 10', () => {
    const found = clippedOnPage(page([{ text: 'Ridge 6.81', box: [100, 8, 112, 11], size: 2.5, part: 0, index: 0 }]))
    expect(found.map((f) => f.found)).toEqual(['the text "Ridge 6.81" at (106.0, 9.5) mm runs 2.0 mm past its part\'s frame at the top, which cuts it short'])
    expect(found[0]!.severity).toBe('warn')
  })

  it('warns of the page\'s own text past its foot, 297 high, and passes both inside', () => {
    expect(clippedOnPage(page([{ text: 'Notes', box: [20, 295, 30, 298.5], size: 2.5, index: 0 }])).map((f) => f.found)).toEqual(['the text "Notes" at (25.0, 296.8) mm runs 1.5 mm past the page\'s edge at the foot'])
    expect(clippedOnPage(page([{ text: 'Ridge 6.81', box: [100, 12, 112, 15], size: 2.5, part: 0, index: 0 }, { text: 'Notes', box: [20, 290, 30, 293], size: 2.5, index: 1 }]))).toEqual([])
  })
})
