import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { sheetMeasure } from '../drawingFiles'
import { constructionSet } from '../set/build'
import { servicesFloors, servicesLegend } from '../set/services'
import type { SetPage } from '../set/page'

/**
 * SHT-73: the construction set's structure sheet (each floor drawn for the engineer, with a note
 * that the sizes and calculations are the engineer's) and its lighting and sockets sheet (the
 * symbols where the plan places them, with a legend of the kinds placed and how many).
 */

const loaded = (plan: FloorPlan) => ({ file: 'plan.json', plan, ...validatePlan(plan) })
const date = new Date('2026-12-10T12:00:00Z')
const measure = await sheetMeasure()

/** Two rooms side by side, 9.00 m by 6.00 m to the walls' centre lines, split at x = 4.50 m by W07. */
function pair(extra: Record<string, unknown> = {}, bearing: readonly string[] = []): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind, ...(bearing.includes(id) ? { loadBearing: true } : {}) })
  return parseFloorPlan({
    walls: [
      wall('W01', [0, 0], [4.5, 0]),
      wall('W02', [4.5, 0], [9, 0]),
      wall('W03', [9, 0], [9, 6]),
      wall('W04', [9, 6], [4.5, 6]),
      wall('W05', [4.5, 6], [0, 6]),
      wall('W06', [0, 6], [0, 0]),
      wall('W07', [4.5, 0], [4.5, 6], 'interior'),
    ],
    rooms: [
      { id: 'A', name: 'Living', use: 'living', boundary: ['W01', 'W07', 'W05', 'W06'] },
      { id: 'B', name: 'Kitchen', use: 'kitchen', boundary: ['W02', 'W03', 'W04', 'W07'] },
    ],
    openings: [{ id: 'D1', wall: 'W07', type: 'door', offset: 2, width: 0.9, height: 2.1 }],
    ...extra,
  })
}

/** The house with its structure stated: W01 and W03 carry load, a grid, a beam, a span and a foundation. */
const structured = pair({
  grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4.5, 4.5] }, y: { spacing: [6] } }],
  structure: {
    beams: [{ id: 'B1', from: [0, 3], to: [9, 3], width: 0.3 }],
    spans: [{ id: 'S1', way: 'north-south' }],
    foundations: [{ id: 'F1', outline: [[-0.3, -0.3], [9.3, -0.3], [9.3, 6.3], [-0.3, 6.3]] }],
  },
  items: [
    { id: 'l1', kind: 'ceiling-light', at: [2.25, 3], size: [0.3, 0.3], height: 0.1 },
    { id: 'l2', kind: 'ceiling-light', at: [6.75, 3], size: [0.3, 0.3], height: 0.1 },
    { id: 'sw1', kind: 'switch', at: [4.35, 1.5], size: [0.1, 0.1], height: 0.1, turn: 90, elevation: 1.2 },
    { id: 'so1', kind: 'socket', at: [1, 0.15], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
    { id: 'so2', kind: 'socket', at: [3, 0.15], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
    { id: 'so3', kind: 'socket', at: [6, 0.15], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
    { id: 'bed', kind: 'sofa', at: [2, 4], size: [2, 0.9], height: 0.8 },
  ],
}, ['W01', 'W03'])

function* walk(nodes: readonly SvgChild[]): Generator<SvgNode> {
  for (const node of nodes) {
    if (typeof node === 'string') continue
    yield node
    yield* walk(node.children)
  }
}
const textsOf = (page: SetPage): string[] => [...walk(page.nodes)].filter((node) => node.tag === 'text').map((node) => node.children.filter((c) => typeof c === 'string').join(''))
const partsOf = (page: SetPage, part: string): SvgNode[] => [...walk(page.nodes)].filter((node) => node.attrs['data-part'] === part)

const setOf = (plan: FloorPlan, list: readonly string[]) => constructionSet(loaded(plan), { name: 'Test house', words: null, firm: { list }, language: 'en', date, measure })

describe('the structure sheet', () => {
  it('draws each floor for the engineer: exactly the load-bearing walls W01 and W03 hatched, the grid, the beam, the span arrows and the foundation, numbered S-01', async () => {
    const set = await setOf(structured, ['cover', 'plans', 'structure'])
    const pages = set.pages.filter((page) => page.family === 'structure')
    expect(pages.map((page) => [page.title, page.number])).toEqual([['Structure: Ground floor', 'S-01']])
    const page = pages[0]!
    expect(partsOf(page, 'load-bearing').map((node) => node.attrs['data-wall'])).toEqual(['W01', 'W03'])
    expect(partsOf(page, 'grid-name').length).toBe(10)
    expect(partsOf(page, 'beam')).toHaveLength(1)
    expect(partsOf(page, 'slab-span').map((node) => node.attrs['data-room'])).toEqual(['A', 'B'])
    expect(partsOf(page, 'foundation')).toHaveLength(1)
    // Furniture and fittings are left off the structure sheet.
    expect(partsOf(page, 'item')).toHaveLength(0)
    // The note beside the title block: the sizes and calculations are the engineer's.
    expect(partsOf(page, 'structure-note').map((node) => node.children.join('')).join(' ')).toContain("sizes and calculations are the engineer's")
    // The plans still draw the load-bearing walls hatched too.
    const plan = set.pages.find((one) => one.family === 'plans')!
    expect(partsOf(plan, 'load-bearing').map((node) => node.attrs['data-wall'])).toEqual(['W01', 'W03'])
  }, 120_000)

  it('writes no size, load, reinforcement or calculation: its only figures are the grid\'s spacing, 4.500 + 4.500 = 9.000 and 6.000, and the setting out along the walls', async () => {
    const set = await setOf(structured, ['structure'])
    // SHT-75: a list without the cover still prints it first.
    expect(set.pages.map((one) => one.family)).toEqual(['cover', 'structure'])
    const page = set.pages[1]!
    const texts = textsOf(page)
    expect(texts.filter((text) => /\d\s*(kN|kPa|MPa|kg|N\/mm)|reinforc|rebar|Ø|⌀|\d\s*[x×]\s*\d/i.test(text))).toEqual([])
    // Every figure in the drawing itself (outside the title block's date and scale) is a grid
    // spacing or the setting out along the walls: overall 9.00 + 0.20 by 6.00 + 0.20 to their
    // outside faces, and the chain across each room inside, 4.50 - 0.20 = 4.30 by 6.00 - 0.20 = 5.80.
    // FIX-3: and the 0.20 walls of that chain, whose figures are led out beside it, no longer left off.
    const figures = [...walk(page.nodes)].filter((node) => node.attrs['data-part'] === 'side-drawing' || node.tag === 'svg').flatMap((node) => [...walk(node.children)]).filter((node) => node.tag === 'text').map((node) => node.children.join('')).filter((text) => /\d/.test(text))
    expect([...new Set(figures.filter((text) => /\d\.\d/.test(text)))].sort()).toEqual(['0.20', '4.30', '4.500', '5.80', '6.000', '6.20', '9.000', '9.20'])
  }, 120_000)

  it('is left out of the set when the plan states no structure', async () => {
    const set = await setOf(pair(), ['plans', 'structure', 'services'])
    // SHT-75: the cover first, listed or not, and the families with nothing to draw said in the notes.
    expect(set.pages.map((page) => page.family)).toEqual(['cover', 'plans'])
    expect(set.notes.filter((note) => note.startsWith('The sheet list'))).toEqual([
      'The sheet list names structure, which has nothing to draw for this plan: no sheet of it is printed.',
      'The sheet list names services, which has nothing to draw for this plan: no sheet of it is printed.',
    ])
  }, 120_000)
})

describe('the lighting and sockets sheet', () => {
  it('the legend lists exactly the kinds placed, each counted as placed: 2 ceiling lights, 1 switch, 3 sockets', async () => {
    expect(servicesFloors(structured)).toEqual(['ground'])
    expect(servicesLegend(structured, 'ground', 'en').map((entry) => [entry.kind, entry.words, entry.count])).toEqual([
      ['ceiling-light', 'Ceiling light', 2],
      ['switch', 'Light switch', 1],
      ['socket', 'Socket', 3],
    ])
    const set = await setOf(structured, ['plans', 'services'])
    const pages = set.pages.filter((page) => page.family === 'services')
    expect(pages.map((page) => [page.title, page.number])).toEqual([['Lighting and sockets: Ground floor', 'A-02']])
    const entries = partsOf(pages[0]!, 'legend-entry').map((node) => [node.attrs['data-kind'], node.attrs['data-count']])
    expect(entries).toEqual([['ceiling-light', 2], ['switch', 1], ['socket', 3]])
    const placed = new Map<string, number>()
    for (const item of structured.items!) if (['ceiling-light', 'switch', 'socket', 'data-point'].includes(item.kind)) placed.set(item.kind, (placed.get(item.kind) ?? 0) + 1)
    expect(Object.fromEntries(entries)).toEqual(Object.fromEntries(placed))
    expect(textsOf(pages[0]!)).toEqual(expect.arrayContaining(['Legend', 'Ceiling light (2)', 'Light switch (1)', 'Socket (3)']))
  }, 120_000)
})
