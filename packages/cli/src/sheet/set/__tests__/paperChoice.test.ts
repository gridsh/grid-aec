import { spawnSync } from 'child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { loadPlan } from '../../../command/plan'
import { openProject } from '../../../fs/projectFiles'
import { constructionOf } from '../../../ci/construction'
import { ciSetInMemory } from '../../../ci/read'
import { runCi } from '../../../ci/run'
import { sheetLayout } from '../../../ci/checks/sheetSparse'
import { paperSize, type PaperName } from '../../drawingPapers'
import { sheetMeasure } from '../../drawingFiles'
import { readConstructionSet, type SheetMaking } from '../../sheetFile'
import { constructionSet, type ConstructionSet } from '../build'
import { sheetInk } from '../ink'
import { printedPage } from '../printed'
import { SET_PAPER_SERIES } from '../paperChoice'

/**
 * SHT-101: with no paper stated, the set chooses its paper with its scale: 1:50 for the plans,
 * elevations and sections, on the smallest of A3, A2 and A1 that holds the largest of them at
 * 1:50, else 1:100 on the smallest that holds them at 1:100. A stated paper wins, with a note when
 * the plans fall below 1:50 on it; after an issue the paper holds.
 */
const housePlan = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

/** A box of four outside walls, `w` by `d` m, with a door in its south wall. */
function box(w: number, d: number): FloorPlan {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior' })
  return parseFloorPlan({
    version: '1',
    walls: [wall('s', [0, 0], [w, 0]), wall('e', [w, 0], [w, d]), wall('n', [w, d], [0, d]), wall('w', [0, d], [0, 0])],
    rooms: [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'd1', type: 'door', wall: 's', offset: 1, width: 0.9, height: 2.1 }],
  })
}

async function setOf(plan: FloorPlan, words: unknown = null): Promise<ConstructionSet> {
  return constructionSet({ file: 'plan.json', plan, issues: [], broken: new Set() }, {
    name: 'House', words: words as never, firm: null, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure(),
  })
}

const ratios = (set: ConstructionSet, family: string): (number | undefined)[] => set.pages.filter((page) => page.family === family).map((page) => page.ratio)

function find(nodes: readonly SvgChild[], part: string): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : node.attrs['data-part'] === part ? [node] : find(node.children, part)))
}

/** The size on the paper of a plan sheet's drawing: the box every floor is framed in, in millimetres. */
function planDrawing(set: ConstructionSet): { width: number; height: number } {
  const node = find(set.pages.find((page) => page.family === 'plans')!.nodes, 'floor-drawing')[0]!
  return { width: Number(node.attrs['width']), height: Number(node.attrs['height']) }
}

/**
 * The drawing area of every paper, as the set lays its pages: the paper less the same margins,
 * frame and foot, measured on one of the set's own drawing sheets (`sheetLayout`).
 */
async function areas(set: ConstructionSet): Promise<(paper: PaperName) => { width: number; height: number }> {
  const page = set.pages.find((one) => one.family === 'plans')!
  const layout = sheetLayout(printedPage(page.nodes, await sheetInk()))!
  const less = { width: layout.paper.width - (layout.area.maxX - layout.area.minX), height: layout.paper.height - (layout.area.maxY - layout.area.minY) }
  return (paper) => ({ width: paperSize(paper).height - less.width, height: paperSize(paper).width - less.height })
}

/** Whether a drawing fits an area, upright or turned a quarter. */
const holds = (area: { width: number; height: number }, size: { width: number; height: number }): boolean =>
  (size.width <= area.width && size.height <= area.height) || (size.height <= area.width && size.width <= area.height)

/** The codes `grid ci` finds of the plan's own set, read from a project folder of its own. */
async function ciCodes(plan: FloorPlan): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-paper-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  const project = openProject(dir, dir, 'project')
  const construction = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
  if ('problem' in construction) throw new Error(construction.problem)
  return runCi({ ...ciSetInMemory(construction.plan), construction }).findings.map((finding) => finding.code)
}

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

describe('SHT-101: the paper chosen with the scale', () => {
  it('chooses among A3, A2 and A1 on the ISO template, ANSI B, C and D on the US one', () => {
    expect(SET_PAPER_SERIES).toEqual({ iso: ['A3', 'A2', 'A1'], us: ['ANSI B', 'ANSI C', 'ANSI D'] })
  })

  it('prints the sample house at 1:50 on A2: its plans\' box, 310 by 318 mm at 1:50, fits A3 neither way up and fits A2', async () => {
    const set = await setOf(housePlan())
    expect(ratios(set, 'plans')).toEqual([50, 50])
    expect([...new Set(ratios(set, 'elevations'))]).toEqual([50])
    expect([...new Set(ratios(set, 'sections'))]).toEqual([50])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A2']))
    expect(set.settings.paper).toBe('A2')
    // The house is 8.30 by 8.70 m; with its chains and marks round it the box is 15.50 by 15.90 m:
    // at 1:50, 310.0 by 318.0 mm on the paper.
    const plan = planDrawing(set)
    expect(plan.width).toBeCloseTo(310.0, 0)
    expect(plan.height).toBeCloseTo(318.0, 0)
    // The drawing area is the paper less 28 mm across and 82.03 mm down (the margins, the frame and
    // the title block): A3's is 392 by 214.97 mm, A2's 566 by 337.97, A1's 813 by 511.97.
    const area = await areas(set)
    expect(area('A3').width).toBeCloseTo(392, 1)
    expect(area('A3').height).toBeCloseTo(214.97, 1)
    expect(area('A2').width).toBeCloseTo(566, 1)
    expect(area('A2').height).toBeCloseTo(337.97, 1)
    // 310 and 318 mm are both more than A3's 214.97, so neither way up fits; A2 holds 310 by 318 upright (318 < 337.97).
    expect(holds(area('A3'), plan)).toBe(false)
    expect(holds(area('A2'), plan)).toBe(true)
    // Each elevation and section at 1:50 is smaller than the plans' box: the plans choose the paper.
    for (const page of set.pages.filter((one) => one.family === 'elevations' || one.family === 'sections')) {
      for (const node of find(page.nodes, 'side-drawing')) {
        expect(Number(node.attrs['height'])).toBeLessThan(plan.height)
        expect(Number(node.attrs['width'])).toBeLessThan(area('A3').width)
      }
    }
    expect(set.notes.filter((note) => note.startsWith('The plans do not fit'))).toEqual([])
  }, 300_000)

  it('finds no sheet/sparse and no sheet/paper-large on the sample house\'s set', async () => {
    const codes = await ciCodes(housePlan())
    expect(codes.filter((code) => code === 'sheet/sparse' || code === 'sheet/paper-large')).toEqual([])
  }, 300_000)

  it('prints the sample house on a stated A3 at 1:100, as before, and says why', async () => {
    const set = await setOf(housePlan(), { version: '1', sheets: { paper: 'A3' } })
    expect(ratios(set, 'plans')).toEqual([100, 100])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A3']))
    expect(set.notes).toContain('The plans do not fit A3 at 1:50, so they are printed at 1:100.')
  }, 300_000)

  it('prints a 40 by 30 m box at 1:100 on A1: at 1:50 A1 holds it neither way up, at 1:100 A2 does not and A1 does', async () => {
    const set = await setOf(box(40, 30))
    expect(ratios(set, 'plans')).toEqual([100])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A1']))
    // The box is 40.2 by 30.2 m outside; with its chains and marks 48.29 by 38.03 m: 482.9 by 380.3 mm
    // at 1:100. At 1:50 it is twice that, 965.7 by 760.7, more than A1's 813 by 511.97; at 1:100 its
    // 380.3 is more than A2's 337.97 and its 482.9 too, turned; A1 holds it upright.
    const plan = planDrawing(set)
    expect(plan.width).toBeCloseTo(482.9, 0)
    expect(plan.height).toBeCloseTo(380.3, 0)
    const area = await areas(set)
    expect(holds(area('A1'), { width: plan.width * 2, height: plan.height * 2 })).toBe(false)
    expect(holds(area('A2'), plan)).toBe(false)
    expect(holds(area('A1'), plan)).toBe(true)
  }, 300_000)

  it('prints a 3 by 2.4 m box at 1:50 on A3, as before', async () => {
    const set = await setOf(box(3, 2.4))
    expect(ratios(set, 'plans')).toEqual([50])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A3']))
  }, 300_000)

  it('prints a 9 by 18 m box at 1:50 on A1: its long elevations, 578.5 mm wide at 1:50, are wider than A2\'s area', async () => {
    const set = await setOf(box(9, 18))
    expect(ratios(set, 'plans')).toEqual([50])
    expect([...new Set(ratios(set, 'elevations'))]).toEqual([50])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A1']))
    const area = await areas(set)
    // The plans' box, 308 by 498 mm at 1:50, would fit A2 turned (498 by 308 in 566 by 337.97) ...
    const plan = planDrawing(set)
    expect(plan.width).toBeCloseTo(308, 0)
    expect(plan.height).toBeCloseTo(498, 0)
    expect(holds(area('A2'), plan)).toBe(true)
    // ... but the north and south elevations, 18.2 m with their margins and level marks, are 578.5 mm
    // wide at 1:50: more than A2's 566. A1's 813 holds them, and the plans upright.
    const widths = set.pages.filter((page) => page.family === 'elevations').flatMap((page) => find(page.nodes, 'side-drawing').map((node) => Number(node.attrs['width'])))
    expect(Math.max(...widths)).toBeCloseTo(578.5, 0)
    expect(Math.max(...widths)).toBeGreaterThan(area('A2').width)
    expect(Math.max(...widths)).toBeLessThan(area('A1').width)
  }, 300_000)

  it('measures a stated scale with no paper stated: 1:50 for the 9 by 18 m box takes A1, and nothing falls', async () => {
    const set = await setOf(box(9, 18), { version: '1', sheets: { scales: { plan: 50 } } })
    expect(ratios(set, 'plans')).toEqual([50])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['A1']))
    expect(set.notes.filter((note) => note.startsWith('The plans do not fit'))).toEqual([])
  }, 300_000)

  it('prints the sample house on the US template at 1/4" = 1\'-0" on ANSI C', async () => {
    const set = await setOf(housePlan(), { version: '1', sheets: { template: 'us' } })
    expect(ratios(set, 'plans')).toEqual([48, 48])
    expect(new Set(set.pages.map((page) => page.paper.name))).toEqual(new Set(['ANSI C']))
  }, 300_000)

  it('finds no sheet/sparse on the lab townhouse of three floors', async () => {
    const codes = await ciCodes(labPlan('A/scenarios/townhouse.json'))
    expect(codes.filter((code) => code === 'sheet/sparse' || code === 'sheet/paper-large')).toEqual([])
  }, 300_000)
})

describe('SHT-101: after an issue the paper holds', () => {
  function git(dir: string, ...args: string[]): string {
    const run = spawnSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') } })
    if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr}`)
    return run.stdout.trim()
  }

  /** The sample house with no paper stated, committed and tagged rev-A: issued on A2 at 1:50. */
  function issued(): string {
    const dir = mkdtempSync(join(tmpdir(), 'grid-paper-held-'))
    made.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(housePlan(), null, 2)}\n`)
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Grid test')
    git(dir, 'config', 'user.email', 'test@example.invalid')
    git(dir, 'add', 'plan.json', 'grid.json')
    git(dir, 'commit', '-q', '-m', 'For comment')
    git(dir, 'tag', '-a', 'rev-A', '-m', 'Issued for comment')
    return dir
  }

  const read = async (dir: string, making: SheetMaking = {}): Promise<ConstructionSet> =>
    (await readConstructionSet(openProject(dir, dir, 'project'), 'plan.json', null, 'en', '2026-12-01', making)).set

  it('keeps A2 when the plans are stated at 1:100 after the issue, which alone A3 holds; --renumber chooses A3 afresh', async () => {
    const dir = issued()
    const before = await read(dir)
    expect(new Set(before.pages.map((page) => page.paper.name))).toEqual(new Set(['A2']))
    writeFileSync(join(dir, 'plan.sheet.json'), `${JSON.stringify({ version: '1', sheets: { scales: { plan: 100 } } })}\n`)
    const after = await read(dir)
    expect(ratios(after, 'plans')).toEqual([100, 100])
    expect(new Set(after.pages.map((page) => page.paper.name))).toEqual(new Set(['A2']))
    // The sheet numbers hold, as SHT-100 keeps them.
    expect(after.pages.map((page) => page.number)).toEqual(before.pages.map((page) => page.number))
    const afresh = await read(dir, { renumber: true })
    expect(ratios(afresh, 'plans')).toEqual([100, 100])
    expect(new Set(afresh.pages.map((page) => page.paper.name))).toEqual(new Set(['A3']))
  }, 600_000)
})
