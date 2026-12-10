/**
 * SHT-68: the construction set's plans at 1:50 are working plans, its views carry a scale bar, and
 * its take-off sheet lists every wall segment by its tag. Read back from the pages' nodes, and
 * from the PDF, as a reader of the printed sheet would.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { wallTagsOn } from '@ongrid/floorplan/geometry/wallTags'
import { TEXT_HEIGHTS } from '@ongrid/floorplan/geometry/drafting'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { LoadedPlan } from '../../../command/plan'
import { surveyPlan } from '../../../quantities/survey'
import { wallTakeoff } from '../../../quantities/takeoff'
import { sheetMeasure } from '../../drawingFiles'
import { runGrid } from '../../../command/main'
import { pdfPageCount, readPdf } from '../../__tests__/readPdf'
import { constructionSet } from '../build'
import type { SetPage } from '../page'

const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))
const measure = await sheetMeasure()
const date = new Date('2026-12-10T00:00:00Z')

/** The sample house with its plans asked for at 1:50 on `paper`; `typed`, its walls of two named types and a sofa, a table and a toilet in it. */
function at50(paper: 'A1' | 'A3', typed = false): FloorPlan {
  const plan = { ...house, sheets: { ...(house.sheets ?? {}), paper, scales: { plan: 50 } } }
  if (!typed) return parseFloorPlan(plan)
  return parseFloorPlan({
    ...plan,
    items: [
      { id: 'sofa1', kind: 'sofa', at: [2.4, 1.2], size: [2, 0.9], height: 0.8 },
      { id: 'table1', kind: 'table', at: [2.2, 6.5], size: [1.6, 0.9], height: 0.75 },
      { id: 'wc1', kind: 'toilet', at: [6.2, 6.5], size: [0.4, 0.65], height: 0.8 },
    ],
    types: { walls: [{ id: 'ext', name: 'Brick cavity wall', kind: 'exterior', thickness: 0.3, material: 'brick' }, { id: 'int', name: 'Stud partition', kind: 'interior', thickness: 0.1, material: 'timber stud' }] },
    walls: plan.walls.map((w) => ({ ...w, wallType: w.kind === 'exterior' ? 'ext' : 'int' })),
  })
}

const loaded = (plan: FloorPlan): LoadedPlan => ({ file: 'plan.json', plan, issues: [], broken: new Set() })
const options = { name: 'House', words: null, firm: null, language: 'en' as const, date, measure }
const setOf = async (plan: FloorPlan): Promise<readonly SetPage[]> => (await constructionSet(loaded(plan), options)).pages

function nodesWhere(nodes: readonly SvgChild[], test: (node: SvgNode) => boolean): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...nodesWhere(node.children, test)]))
}
const textsOf = (nodes: readonly SvgChild[]): string[] => nodes.flatMap((node) => (typeof node === 'string' ? [node] : textsOf(node.children)))
const part = (name: string) => (node: SvgNode): boolean => node.attrs['data-part'] === name

/** Each dimension outside the plan by its side and chain: `opening`, `wall` or `overall`, with each piece's length in metres. */
function chainsOf(nodes: readonly SvgNode[]): Map<string, Map<string, number[]>> {
  const sides = new Map<string, Map<string, number[]>>()
  for (const dim of nodes) {
    const id = String(dim.attrs['data-id'])
    const kind = String(dim.attrs['data-kind'])
    const side = kind === 'overall'
      ? ({ 'overall-width': 'bottom', 'overall-height': 'left', 'overall-width-top': 'top', 'overall-height-right': 'right' } as Record<string, string>)[id]
      : /^(?:opening|wall)-(top|bottom|left|right)-\d+$/.exec(id)?.[1]
    if (side === undefined) continue
    const line = nodesWhere([dim], part('dimension-line'))[0]!
    const length = Math.hypot(Number(line.attrs['x2']) - Number(line.attrs['x1']), Number(line.attrs['y2']) - Number(line.attrs['y1']))
    const chains = sides.get(side) ?? new Map<string, number[]>()
    chains.set(kind, [...(chains.get(kind) ?? []), length])
    sides.set(side, chains)
  }
  return sides
}

describe('the working plan at 1:50 (SHT-68)', async () => {
  const pages = await setOf(at50('A1', true))
  const plans = pages.filter((page) => page.family === 'plans')
  const ground = plans[0]!

  it('draws each floor at 1:50, its scale written and a scale bar on its sheet', () => {
    expect(plans).toHaveLength(2)
    for (const page of plans) {
      expect(page.ratio).toBe(50)
      expect(page.scale).toBe('1:50')
      expect(nodesWhere(page.nodes, part('scale-bar'))).toHaveLength(1)
    }
  })

  it('has three chains outside each side, each adding up to its overall to the millimetre, the overall the building: 8.30 by 8.70 m', () => {
    const chains = chainsOf(nodesWhere(ground.nodes, part('dimension')))
    expect([...chains.keys()].sort()).toEqual(['bottom', 'left', 'right', 'top'])
    for (const [side, kinds] of chains) {
      expect([...kinds.keys()].sort(), side).toEqual(['opening', 'overall', 'wall'])
      const [overall] = kinds.get('overall')!
      expect(overall, side).toBeCloseTo(side === 'top' || side === 'bottom' ? 8.3 : 8.7, 3)
      for (const kind of ['opening', 'wall']) {
        const sum = kinds.get(kind)!.reduce((a, b) => a + b, 0)
        expect(Math.abs(sum - overall!), `${side} ${kind}`).toBeLessThan(0.0005)
      }
    }
  })

  it('names, numbers and gives the area of every room, with its floor level from ±0.000', () => {
    const rooms = house.rooms.filter((room) => (room.floor ?? 'ground') === 'ground' || room.floor === undefined)
    const roomMarks = nodesWhere(ground.nodes, (node) => node.attrs['data-part'] === 'schedule-mark' && node.attrs['data-of'] === 'room')
    expect(roomMarks.length).toBeGreaterThan(0)
    const levels = nodesWhere(ground.nodes, part('level-mark'))
    expect(levels).toHaveLength(roomMarks.length)
    for (const level of levels) expect(textsOf([level])).toEqual(['±0.000'])
    const texts = textsOf(ground.nodes)
    for (const name of ['Living room', 'Hall', 'Store']) expect(texts).toContain(name)
    expect(texts.some((text) => /^\d+\.\d\d m²$/.test(text) || /m²/.test(text))).toBe(true)
    expect(rooms.length).toBeGreaterThan(0)
    // The first floor's levels: its finished floor over the ground's.
    const upper = textsOf(nodesWhere(plans[1]!.nodes, part('level-mark')))
    expect(upper.length).toBeGreaterThan(0)
    for (const text of upper) expect(text).toMatch(/^\+\d\.\d{3}$/)
  })

  it('marks every door and window, tags every wall segment and marks the sections and the four elevations', () => {
    const openingMarks = nodesWhere(ground.nodes, (node) => node.attrs['data-part'] === 'schedule-mark' && node.attrs['data-of'] === 'opening')
    const onGround = house.openings.filter((o) => house.walls.find((w) => w.id === o.wall)?.floor === 'ground' || house.walls.find((w) => w.id === o.wall)?.floor === undefined)
    expect(openingMarks).toHaveLength(onGround.length)
    expect(nodesWhere(ground.nodes, part('wall-tag')).length).toBe(wallTagsOn(at50('A1', true), 'ground').length)
    expect(nodesWhere(ground.nodes, part('section-mark')).length).toBeGreaterThan(0)
    expect(nodesWhere(ground.nodes, part('elevation-mark'))).toHaveLength(4)
  })

  it('hatches the walls by their type, as the key lists them, and draws the furniture and fixtures', () => {
    expect(nodesWhere(ground.nodes, (node) => String(node.attrs['data-part'] ?? '').includes('hatch')).length).toBeGreaterThan(0)
    expect(nodesWhere(ground.nodes, part('fixture')).map((node) => node.attrs['data-kind']).sort()).toEqual(['sofa', 'table', 'toilet'])
  })

  it('gives each room its inside sizes', () => {
    expect(nodesWhere(ground.nodes, (node) => node.attrs['data-part'] === 'dimension' && node.attrs['data-kind'] === 'room').length).toBeGreaterThan(0)
  })

  it('carries a scale bar on every sheet drawn to a scale', () => {
    const scaled = pages.filter((page) => page.scale !== null)
    // SHT-70: the wall types the plan's walls take, drawn at 1:10, with their scale bar too.
    expect(new Set(scaled.map((page) => page.family))).toEqual(new Set(['site', 'setting-out', 'plans', 'elevations', 'sections', 'interior-elevations', 'wall-types']))
    for (const page of scaled) expect(nodesWhere(page.nodes, part('scale-bar')).length, `${page.family} ${page.title}`).toBeGreaterThan(0)
  })

  it('carries a scale bar under every elevation, section and interior view, beside its written scale', () => {
    for (const page of pages.filter((p) => ['elevations', 'sections', 'interior-elevations'].includes(p.family))) {
      const views = nodesWhere(page.nodes, part('side-drawing'))
      expect(nodesWhere(page.nodes, part('view-scale')), page.family).toHaveLength(views.length)
      expect(nodesWhere(page.nodes, part('scale-bar')), page.family).toHaveLength(views.length)
    }
  })

  it('lists every wall segment by its tag on the take-off sheet, its faces under it, and the totals by kind and type', () => {
    const takeoff = pages.filter((page) => page.family === 'take-off')
    expect(takeoff.length).toBeGreaterThan(0)
    const texts = takeoff.flatMap((page) => textsOf(page.nodes))
    const byWall = wallTakeoff(surveyPlan(at50('A1', true)))
    for (const row of byWall.segments) expect(texts).toContain(row.tag!)
    for (const heading of ['Wall', 'Centre line', 'Face', 'Outside walls', 'Inside walls', 'Type: Brick cavity wall', 'Type: Stud partition']) expect(texts).toContain(heading)
    expect(texts).toContain('Wall take-off: totals by kind and type')
  })
}, 120_000)

describe('the room names on paper (SHT-68)', () => {
  it.each(['A1', 'A3'] as const)('stand 3.5 mm high in the PDF on %s, the figures 2.5 mm', async (paper) => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-working-plan-'))
    try {
      writeFileSync(join(dir, 'house.json'), JSON.stringify(at50(paper)))
      const status = await runGrid(['sheet', 'house.json', '--date', '2026-12-10', '--out', 'house.pdf'], { stdout: () => {}, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
      expect(status).toBe(0)
      const pdf = new Uint8Array(readFileSync(join(dir, 'house.pdf')))
      // The ground floor's plan, on as many sheets as it takes at 1:50 on the paper.
      const texts = Array.from({ length: pdfPageCount(pdf) }, (_, i) => readPdf(pdf, i)).filter((one) => one.texts.some((text) => text.text.startsWith('Ground floor plan'))).flatMap((one) => one.texts)
      const name = texts.find((text) => text.text === 'Living room')!
      expect(Math.abs(name.size - TEXT_HEIGHTS.roomName)).toBeLessThanOrEqual(0.05)
      const figure = texts.find((text) => text.text === '8.30')!
      expect(Math.abs(figure.size - TEXT_HEIGHTS.note)).toBeLessThanOrEqual(0.05)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)
})
