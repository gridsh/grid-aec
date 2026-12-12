/**
 * SHT-78: the interior elevation marks on the construction set's plans print at one size on the
 * paper, whatever the scale, and stand in their rooms clear of what else is written and drawn. The
 * sample house's set is built with its plans at 1:200, at 1:100 (the scale it picks on A3) and at
 * 1:50 (on A2, as SHT-88 prints a stated scale only where the paper holds it), and read
 * back as printed: the texts `grid ci`'s sheet/text-over-line finds over something, a mark's
 * numbers among them only in a room too small at that scale to hold the mark clear.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pointInPolygon } from '@ongrid/floorplan/geometry'
import { pathRuns } from '@ongrid/viewer/src/picture/interiorPlace'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { runGrid } from '../../../command/main'
import { textsOver } from '../../../ci/checks/sheetText'
import { openProject } from '../../../fs/projectFiles'
import { PIXEL_MM } from '../../drawingSheet'
import { readConstructionSet } from '../../sheetFile'
import { SET_FAMILIES } from '../families'
import { sheetInk } from '../ink'
import { interiorViews } from '../interiors'
import { printedPage, type PrintedPage, type PrintedText } from '../printed'

/** The texts that name an interior mark's number, over a line or a text, on the sample house's set on main before the marks were placed: 5 on A-03 and 4 on A-04. */
const MARK_FINDINGS_BEFORE = 9
/** The other texts over something on the same set on main: of the 135 sheet/text-over-line findings, 126 were not a mark's number. */
const OTHER_FINDINGS_BEFORE = 126

interface Built {
  readonly dir: string
  readonly pages: readonly { readonly number: string; readonly family: string; readonly nodes: readonly SvgChild[]; readonly printed: PrintedPage }[]
  /** Each view's number and the room it is of. */
  readonly roomOf: ReadonlyMap<string, string>
}

const sample = (): Record<string, unknown> => JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')) as Record<string, unknown>

/** The sample house's construction set, its plans at `scale` on `paper` (A3 when left out), built in a folder of its own. */
async function setAt(scale: number, paper?: string): Promise<Built> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-interior-marks-'))
  const plan = sample()
  plan['sheets'] = { scales: { plan: scale }, ...(paper === undefined ? {} : { paper }) }
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  // SHT-87: the interior elevations and their marks are printed only when the set's list names them: every family, in the set's order.
  writeFileSync(join(dir, 'plan.sheet.json'), JSON.stringify({ version: '1', sheets: { list: SET_FAMILIES.map((slot) => slot.name) } }))
  const project = openProject(dir, dir, 'project')
  const { set, loaded } = await readConstructionSet(project, 'plan.json', null)
  const ink = await sheetInk()
  const roomOf = new Map(interiorViews(loaded.plan).map((view) => [String(view.number), view.room.id] as const))
  return { dir, roomOf, pages: set.pages.map((page) => ({ number: page.number, family: page.family, nodes: page.nodes, printed: printedPage(page.nodes, ink) })) }
}

const isMark = (text: PrintedText): boolean => text.parts.includes('interior-mark-view')

/** The texts over something, by sheet and words, the marks' numbers apart. */
function overOf(built: Built): { marks: string[]; others: number } {
  const marks: string[] = []
  let others = 0
  for (const page of built.pages) {
    for (const { text } of textsOver(page.printed)) {
      if (isMark(text)) marks.push(`${page.number} ${text.text}`)
      else others++
    }
  }
  return { marks, others }
}

function nodesWhere(nodes: readonly SvgChild[], keep: (node: SvgNode) => boolean): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(keep(node) ? [node] : []), ...nodesWhere(node.children, keep)]))
}

/** The rooms whose interior mark found no clear spot on any plan, by id. */
const notClear = (built: Built): string[] =>
  [...new Set(built.pages.filter((page) => page.family === 'plans').flatMap((page) => nodesWhere(page.nodes, (node) => node.attrs['data-part'] === 'interior-mark' && node.attrs['data-clear'] === 'false').map((node) => String(node.attrs['data-id']))))].sort()

/** The rooms a set's findings name a mark of. */
const roomsNamed = (built: Built, marks: readonly string[]): string[] => [...new Set(marks.map((mark) => built.roomOf.get(mark.split(' ')[1]!)!))].sort()

/** How far apart a mark's numbers print, across and up and down, in millimetres, and their height: a room's four views, on its first plan. */
function spreadOf(built: Built, room: string): { across: number; down: number; heights: number[] } {
  const numbers = [...built.roomOf].filter(([, of]) => of === room).map(([number]) => number)
  const page = built.pages.find((p) => p.family === 'plans' && p.printed.texts.some((t) => isMark(t) && numbers.includes(t.text)))!
  const texts = page.printed.texts.filter((t) => isMark(t) && numbers.includes(t.text))
  const centres = texts.map((t) => ({ x: (t.box[0].x + t.box[2].x) / 2, y: (t.box[0].y + t.box[2].y) / 2 }))
  return {
    across: Math.max(...centres.map((c) => c.x)) - Math.min(...centres.map((c) => c.x)),
    down: Math.max(...centres.map((c) => c.y)) - Math.min(...centres.map((c) => c.y)),
    heights: texts.map((t) => t.height),
  }
}

describe('the sample house\'s interior elevation marks', () => {
  const built: Record<'200' | '100' | '50', Built> = {} as Record<'200' | '100' | '50', Built>
  beforeAll(async () => {
    built['200'] = await setAt(200)
    built['100'] = await setAt(100)
    // SHT-88: the house's plans at 1:50 do not fit A3, and a stated scale falls to one that fits.
    built['50'] = await setAt(50, 'A2')
  }, 300_000)
  afterAll(() => {
    for (const one of Object.values(built)) rmSync(one.dir, { recursive: true, force: true })
  })

  it('print at one size on the paper at 1:50 and at 1:100: numbers 2.5 mm high, 34 px of the sheet (7.73 mm) apart across and up and down', () => {
    const at50 = spreadOf(built['50'], 'kitchen')
    const at100 = spreadOf(built['100'], 'kitchen')
    expect(at50.heights).toHaveLength(4)
    for (const height of [...at50.heights, ...at100.heights]) expect(height).toBeCloseTo(2.5, 2)
    // Each number stands 17 px out from the disc's middle, a pixel 2.5 / 11 mm of the paper.
    expect(34 * PIXEL_MM).toBeCloseTo(7.727, 3)
    for (const spread of [at50, at100]) {
      expect(spread.across).toBeCloseTo(34 * PIXEL_MM, 0)
      expect(spread.down).toBeCloseTo(34 * PIXEL_MM, 0)
    }
    // The same to 0.05 mm: the picture writes a point to four figures, a few hundredths of a millimetre on the paper.
    expect(at100.across).toBeCloseTo(at50.across, 1)
    expect(at100.down).toBeCloseTo(at50.down, 1)
  })

  it('stand clear of every text and line at 1:50, where every room holds its mark', () => {
    expect(notClear(built['50'])).toEqual([])
    expect(overOf(built['50']).marks).toEqual([])
  })

  it('at 1:100 leave a number over something only in the wc and the bath, the rooms too crowded to hold the mark clear', () => {
    const { marks } = overOf(built['100'])
    expect(notClear(built['100'])).toEqual(['bath', 'wc'])
    expect(roomsNamed(built['100'], marks)).toEqual(['bath', 'wc'])
    expect(marks.length).toBeLessThanOrEqual(4)
  })

  it('at 1:200, where no marked room holds the mark clear, keep the findings naming a mark to the 9 before, and raise no other', () => {
    const { marks, others } = overOf(built['200'])
    expect(MARK_FINDINGS_BEFORE).toBe(9)
    // The kitchen (4.20 x 3.40 m, 21 x 17 mm on the paper with its name, tags and door), the wc
    // (2.00 x 1.50 m, 10 x 7.5 mm) and the bath (2.00 x 2.40 m): the mark is 10.7 mm across.
    expect(notClear(built['200'])).toEqual(['bath', 'kitchen', 'wc'])
    expect(roomsNamed(built['200'], marks).every((room) => ['bath', 'kitchen', 'wc'].includes(room))).toBe(true)
    // SHT-91: the house's windows are marked W, so its wall tags read WT01 and take more of the
    // small rooms at 1:200 than W01 did: no more marks are over something than before SHT-78.
    expect(marks.length).toBeLessThanOrEqual(MARK_FINDINGS_BEFORE)
    expect(others).toBeLessThanOrEqual(OTHER_FINDINGS_BEFORE)
  })

  it('keep every mark\'s middle inside its own room, numbered with its own views', () => {
    let seen = 0
    for (const one of Object.values(built)) {
      for (const page of one.pages.filter((p) => p.family === 'plans')) {
        for (const mark of nodesWhere(page.nodes, (node) => node.attrs['data-part'] === 'interior-mark')) {
          const views = nodesWhere([mark], (node) => node.attrs['data-part'] === 'interior-mark-view').map((node) => node.children.join(''))
          expect(views.every((view) => one.roomOf.get(view) === mark.attrs['data-id'])).toBe(true)
          // The mark's middle and the room's floor, in the plan picture's own frame.
          const [x, y] = String(mark.attrs['transform']).match(/translate\(([^)]*)\)/)![1]!.split(/[\s,]+/).map(Number)
          const floor = nodesWhere(page.nodes, (node) => node.attrs['data-part'] === 'room' && node.attrs['data-id'] === mark.attrs['data-id'])[0]!
          const ring = pathRuns(String(floor.attrs['d']))[0]!.map(([px, py]) => ({ x: px, y: py }))
          expect(pointInPolygon({ x: x!, y: y! }, ring)).toBe(true)
          seen++
        }
      }
    }
    expect(seen).toBeGreaterThanOrEqual(9)
  })
})

describe('the sample house\'s set with its interior marks placed', () => {
  let dir: string
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-interior-repeat-'))
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(sample()))
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('builds the same bytes twice (grid ci --repeat)', async () => {
    let out = ''
    await runGrid(['ci', 'plan.json', '--repeat', '--json'], { stdout: (t) => (out += t), stderr: () => undefined, stdoutIsTerminal: false, cwd: dir })
    const data = JSON.parse(out) as { checks: string[]; findings: { code: string }[] }
    expect(data.checks).toContain('the same plan builds the same bytes')
    expect(data.findings.filter((f) => f.code === 'sheet/bytes-differ')).toEqual([])
  }, 300_000)
})
