import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import { toSvg } from '@ongrid/viewer/src/picture/svgNode'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet, type ConstructionSet } from '../build'
import { sheetInk } from '../ink'
import { printedPage, type PrintedPage } from '../printed'
import { sheetLayout } from '../../../ci/checks/sheetSparse'

/**
 * SHT-88: the set's plans share one frame, take the largest usual scale they fit at, upright or
 * turned, and leave the plot to the site plan; its elevations are packed several to a sheet on
 * shared ground lines; and nothing it draws passes its drawing area.
 */
const house = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

/** A box of four outside walls, `w` by `d` m, with a door in its south wall. */
function box(w: number, d: number, more: Record<string, unknown> = {}): FloorPlan {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior' })
  return parseFloorPlan({
    version: '1',
    walls: [wall('s', [0, 0], [w, 0]), wall('e', [w, 0], [w, d]), wall('n', [w, d], [0, d]), wall('w', [0, d], [0, 0])],
    rooms: [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'd1', type: 'door', wall: 's', offset: 1, width: 0.9, height: 2.1 }],
    ...more,
  })
}

async function setOf(plan: FloorPlan, words: unknown = null): Promise<ConstructionSet> {
  return constructionSet({ file: 'plan.json', plan, issues: [], broken: new Set() }, {
    name: 'House', words: words as never, firm: null, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure(),
  })
}

async function printed(set: ConstructionSet): Promise<{ number: string; family: string; ratio: number | null; printed: PrintedPage }[]> {
  const ink = await sheetInk()
  return set.pages.map((page) => ({ number: page.number, family: page.family, ratio: page.ratio ?? null, printed: printedPage(page.nodes, ink) }))
}

interface Box { minX: number; minY: number; maxX: number; maxY: number }
const grow = (box: Box | null, x: number, y: number): Box => box === null ? { minX: x, minY: y, maxX: x, maxY: y } : { minX: Math.min(box.minX, x), minY: Math.min(box.minY, y), maxX: Math.max(box.maxX, x), maxY: Math.max(box.maxY, y) }

/** The box round a plan sheet's walls, in sheet millimetres. */
function wallsBox(page: PrintedPage): Box {
  let out: Box | null = null
  for (const line of page.lines) if (line.parts[0] === 'wall-outline') out = grow(grow(out, line.a.x, line.a.y), line.b.x, line.b.y)
  return out!
}

/** SHT-101: the paper stated, A3, as these tests were worked out on: with none, the set chooses a larger paper for 1:50. */
const ON_A3 = { version: '1', sheets: { paper: 'A3' } }

describe('SHT-88: the plans, scale first, then turn', () => {
  it('prints a 9 by 18 m box on A3 at 1:100 turned: upright its frame is taller than the area, turned it fits', async () => {
    const pages = (await printed(await setOf(box(9, 18), ON_A3))).filter((page) => page.family === 'plans')
    expect(pages.map((page) => page.ratio)).toEqual([100])
    const walls = wallsBox(pages[0]!.printed)
    // Turned a quarter, its 18 m run across the sheet: 180 mm at 1:100, and its 9 m down it: 90 mm.
    expect(walls.maxX - walls.minX).toBeCloseTo(182, 0)
    expect(walls.maxY - walls.minY).toBeCloseTo(92, 0)
  }, 300_000)

  it('prints the same box on a 60 by 80 m plot at 1:100 too, not 1:500: the plot is the site plan\'s', async () => {
    const set = await setOf(box(9, 18, { site: { boundary: [[-25, -30], [35, -30], [35, 50], [-25, 50]] } }), ON_A3)
    const pages = await printed(set)
    expect(pages.filter((page) => page.family === 'plans').map((page) => page.ratio)).toEqual([100])
    expect(pages.some((page) => page.family === 'site')).toBe(true)
  }, 300_000)

  it('prints a box small enough at 1:50 upright, with no turn', async () => {
    const pages = (await printed(await setOf(box(3, 2.4)))).filter((page) => page.family === 'plans')
    expect(pages.map((page) => page.ratio)).toEqual([50])
    const walls = wallsBox(pages[0]!.printed)
    // 3.2 by 2.6 m outside, at 1:50: 64 by 52 mm, wider than it is tall as the plan is.
    expect(walls.maxX - walls.minX).toBeCloseTo(64, 0)
    expect(walls.maxY - walls.minY).toBeCloseTo(52, 0)
  }, 300_000)

  it('falls from a stated 1:50 that does not fit to the scale that does, and says so in the set\'s notes', async () => {
    const set = await setOf(box(9, 18), { version: '1', sheets: { paper: 'A3', scales: { plan: 50 } } })
    const pages = (await printed(set)).filter((page) => page.family === 'plans')
    expect(pages.map((page) => page.ratio)).toEqual([100])
    expect(set.notes).toContain('The plans do not fit A3 at 1:50, so they are printed at 1:100.')
  }, 300_000)
})

describe('SHT-88: the plans share one frame', () => {
  it('sets a corner both floors of the sample house share at the same sheet millimetres on both plan sheets', async () => {
    const pages = (await printed(await setOf(house()))).filter((page) => page.family === 'plans')
    expect(pages).toHaveLength(2)
    const ends = pages.map((page) => new Set(page.printed.lines.filter((line) => line.parts[0] === 'wall-outline').flatMap((line) => [line.a, line.b]).map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)))
    // The ground floor's corner at the far left and top of its walls is a corner of the first floor's too.
    const ground = wallsBox(pages[0]!.printed)
    const corner = `${ground.minX.toFixed(2)},${ground.minY.toFixed(2)}`
    expect(ends[0]!.has(corner)).toBe(true)
    expect(ends[1]!.has(corner)).toBe(true)
    expect([...ends[0]!].filter((end) => ends[1]!.has(end)).length).toBeGreaterThan(4)
  }, 300_000)
})

describe('SHT-88: elevations packed', () => {
  it('prints the four elevations of a 9 by 14 m box at 1:100 on one sheet, the ground lines of each row on one line', async () => {
    const pages = (await printed(await setOf(box(9, 14), ON_A3))).filter((page) => page.family === 'elevations')
    expect(pages.length).toBeGreaterThanOrEqual(1)
    expect(pages.length).toBeLessThanOrEqual(2)
    expect(pages.every((page) => page.ratio === 100)).toBe(true)
    let drawings = 0
    for (const page of pages) {
      const grounds = page.printed.lines.filter((line) => line.parts[0] === 'facade-ground' && line.clip !== null)
      drawings += grounds.length
      // A row is the elevations whose frames start at one height; each row's ground lines at one y.
      const rows = new Map<string, number[]>()
      for (const ground of grounds) rows.set(ground.clip!.minY.toFixed(1), [...(rows.get(ground.clip!.minY.toFixed(1)) ?? []), ground.a.y])
      for (const ys of rows.values()) expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.01)
    }
    expect(drawings).toBe(4)
  }, 300_000)
})

describe('SHT-88: nothing past the drawing area', () => {
  it.each([
    ['the sample house', house, null],
    ['the sample house with 1:50 stated for its plans, elevations and sections', house, { version: '1', sheets: { scales: { plan: 50, elevation: 50, section: 50 } } }],
    ['the lab townhouse', () => labPlan('A/scenarios/townhouse.json'), null],
    ['the lab odd house', () => labPlan('AU1/scenarios/AR-1/odd-house.json'), null],
  ])('%s: no sheet draws past its frame, and no drawing past its drawing area', async (_name, plan, words) => {
    let clipped = 0
    for (const page of await printed(await setOf(plan(), words))) {
      const layout = sheetLayout(page.printed)
      if (layout === null) continue
      // Every line inside the frame, cut to its own drawing's frame where it has one.
      for (const line of page.printed.lines) {
        if (line.clip === null) continue
        clipped++
        const clip = line.clip
        const within = (v: number, a: number, b: number): boolean => v >= a - 0.01 && v <= b + 0.01
        expect(within(clip.minX, layout.area.minX, layout.area.maxX) && within(clip.maxX, layout.area.minX, layout.area.maxX), `${page.number} ${line.parts.join('>')}`).toBe(true)
        expect(within(clip.minY, layout.area.minY, layout.area.maxY) && within(clip.maxY, layout.area.minY, layout.area.maxY), `${page.number} ${line.parts.join('>')}`).toBe(true)
      }
    }
    expect(clipped).toBeGreaterThan(0)
  }, 600_000)
})

describe('SHT-88: the same set twice', () => {
  it('prints the same bytes', async () => {
    const svgs = async (): Promise<string[]> => (await setOf(house())).pages.map((page) => toSvg(page.nodes as never))
    expect(await svgs()).toEqual(await svgs())
  }, 600_000)
})
