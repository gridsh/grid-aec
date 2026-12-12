import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { printedPage, type InkMeasure } from '../../sheet/set/printed'
import { sheetFill } from '../checks/sheetSparse'
import { constructionOf } from '../construction'
import type { CiSheet } from '../context'
import { ciSetInMemory } from '../read'
import { runCi, type CiResult } from '../run'

/**
 * SHT-88: sheet/sparse and sheet/paper-large, on pages whose answer is worked out by hand and on
 * the sets Grid builds of a cabin-sized lab plan on A1 and on A3.
 */
const ink: InkMeasure = (text) => ({ width: 0.6 * text.length, left: 0, right: 0.6 * text.length, ascent: 0.7, descent: 0.2 })

const line = (part: string, x1: number, y1: number, x2: number, y2: number): SvgNode => el('line', { 'data-part': part, x1, y1, x2, y2, stroke: '#000000', 'stroke-width': 0.35 })
const box = (part: string, x1: number, y1: number, x2: number, y2: number): SvgNode[] => [line(part, x1, y1, x2, y1), line(part, x2, y1, x2, y2), line(part, x2, y2, x1, y2), line(part, x1, y2, x1, y1)]

/**
 * An A3 page laid out as the set lays one: its frame 10 mm in, its title block's top at 235.3, so
 * its drawing area runs from 14 to 406 across and from 14 to 230.3 down (4 mm inside the frame,
 * 5 mm above the block): 392 by 216.3 mm.
 */
function page(drawings: readonly SvgNode[]): SvgNode[] {
  return [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: 420, height: 297, fill: '#ffffff' }),
    ...box('frame', 10, 10, 410, 287),
    ...box('title-block', 300, 235.3, 410, 287),
    ...drawings,
  ]
}

/** A drawing `w` by `h` mm with its corner at (x, y), in a frame of its own as the set draws one. */
const drawing = (x: number, y: number, w: number, h: number): SvgNode =>
  el('svg', { x, y, width: w, height: h, viewBox: `0 0 ${w} ${h}` }, [el('rect', { 'data-part': 'wall-outline', x: 0, y: 0, width: w, height: h, fill: 'none', stroke: '#000000', 'stroke-width': 0.5 })])

const sheet = (nodes: readonly SvgNode[], more: Partial<CiSheet> = {}): CiSheet =>
  ({ number: 'A-02', title: 'Ground floor plan', family: 'plans', printed: printedPage(page(nodes), ink), ...more })

const ci = (sheets: readonly CiSheet[], plan: FloorPlan = flat()): CiResult => runCi({ ...ciSetInMemory(plan), construction: { sheets, plan, given: [] } })
const lines = (result: CiResult, code: string): string[] => result.findings.filter((f) => f.code === code).map((f) => f.line)

describe('sheet/sparse', () => {
  it('measures the drawing area as the set lays it out: 392 by 216.3 mm on A3', () => {
    const fill = sheetFill(sheet([drawing(100, 80, 40, 30)]).printed)!
    expect(fill.layout.area).toEqual({ minX: 14, minY: 14, maxX: 406, maxY: 230.3 })
    // 40 by 30 mm of 392 by 216.3: 1200 of 84 789.6 square millimetres.
    expect(fill.share).toBeCloseTo(1200 / (392 * 216.3), 6)
  })

  it('warns once of a sheet with one 40 by 30 mm drawing on A3', () => {
    expect(lines(ci([sheet([drawing(100, 80, 40, 30)])]), 'sheet/sparse')).toEqual([
      'warn sheet/sparse Sheet A-02 "Ground floor plan": its drawings, 40.0 mm by 30.0 mm, cover 0.01 of its drawing area of 392.0 mm by 216.3 mm; drawings covering 0.35 of the drawing area or more',
    ])
  })

  it('passes a drawing that covers 0.35 of the area, and warns of one a little less', () => {
    // 392 by 75.705 mm is 0.35 of the area, to the square millimetre.
    const least = limit('sheetSparseShare')
    expect(lines(ci([sheet([drawing(14, 60, 392, 216.3 * least + 0.01)])]), 'sheet/sparse')).toEqual([])
    expect(lines(ci([sheet([drawing(14, 60, 392, 216.3 * least - 0.5)])]), 'sheet/sparse')).toHaveLength(1)
  })

  it('reads no drawing past the area: ink cut by its frame counts as far as the frame', () => {
    const fill = sheetFill(sheet([drawing(-50, -50, 600, 400)]).printed)!
    expect(fill.ink).toEqual({ minX: 14, minY: 14, maxX: 406, maxY: 230.3 })
  })

  it('does not measure a schedule, a cover or a page with no frame', () => {
    expect(lines(ci([sheet([drawing(100, 80, 40, 30)], { family: 'schedules' })]), 'sheet/sparse')).toEqual([])
    const bare: CiSheet = { number: 'A-02', title: 'Ground floor plan', family: 'plans', printed: printedPage([drawing(100, 80, 40, 30)], ink) }
    expect(lines(ci([bare]), 'sheet/sparse')).toEqual([])
  })
})

describe('sheet/paper-large on the cabin-sized lab plan', () => {
  let dir: string
  const built = async (paper: string): Promise<CiResult> => {
    writeFileSync(join(dir, 'plan.sheet.json'), JSON.stringify({ version: '1', sheets: { paper } }))
    const project = openProject(dir, dir, 'project')
    const made = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
    if ('problem' in made) throw new Error(made.problem)
    return runCi({ ...ciSetInMemory(made.plan), construction: made })
  }
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-ci-paper-'))
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(labPlan('A/scenarios/loft-sloped.json')))
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('warns once on A1, naming the smaller paper that holds every drawing, and not on A3', async () => {
    const onA1 = lines(await built('A1'), 'sheet/paper-large')
    expect(onA1).toHaveLength(1)
    expect(onA1[0]).toMatch(/^warn sheet\/paper-large The set on A1: every drawing of its \d+ drawing sheets fits A2 at the scale it is printed at; /)
    expect(lines(await built('A3'), 'sheet/paper-large')).toEqual([])
  }, 300_000)
})
