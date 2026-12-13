/**
 * SHT-69: the site plan and the roof plan sheets of the construction set. Their figures are read
 * back from the pages' nodes as a reader of the printed sheet would read them: the words along
 * the plot's sides, the dimensions' figures, the arrows' pitches and the symbols drawn.
 */
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../build'
import { SET_COLOURS, SET_GREY } from '../look'
import type { SetPage } from '../page'

const date = new Date('2026-12-10T12:00:00Z')
const measure = await sheetMeasure()

type Raw = Record<string, unknown>

async function setOf(plan: FloorPlan, language: 'en' | 'es' = 'en'): Promise<readonly SetPage[]> {
  const set = await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'Test house', words: null, firm: null, language, date, measure })
  return set.pages
}

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
function all(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
}
const textOf = (node: SvgNode): string => all([node]).flatMap((one) => one.children.filter((c): c is string => typeof c === 'string')).join('')
const parts = (page: SetPage, name: string): SvgNode[] => all(page.nodes).filter((node) => node.attrs['data-part'] === name)
const metres = (nodes: readonly SvgNode[]): number[] => nodes.map((node) => Number(node.attrs['data-metres']))
const pageOf = (pages: readonly SetPage[], family: string): SetPage | undefined => pages.find((page) => page.family === family)

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' })

/** A house 10.00 x 8.00 m to its outside faces, walls 0.30 m, with its lower-left outside corner at (x, y). */
function house(at: [number, number], extra: Raw = {}, roof?: Raw): FloorPlan {
  const [x, y] = at
  const a = (dx: number, dy: number): [number, number] => [x + dx, y + dy]
  return parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, ...(roof === undefined ? {} : { roof }) }],
    walls: [wall('s', a(0.15, 0.15), a(9.85, 0.15)), wall('e', a(9.85, 0.15), a(9.85, 7.85)), wall('n', a(9.85, 7.85), a(0.15, 7.85)), wall('w', a(0.15, 7.85), a(0.15, 0.15))],
    rooms: [{ id: 'house', name: 'House', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'd1', wall: 's', type: 'door', offset: 4, width: 0.9, height: 2.1 }],
    ...extra,
  })
}

/** Every colour a page paints with, after the set's monochrome pass. */
const coloursOf = (page: SetPage): string[] => [...new Set(all(page.nodes).flatMap((node) => [node.attrs['fill'], node.attrs['stroke']]).filter((c): c is string => typeof c === 'string' && c !== 'none'))]

describe('the site plan sheet (SHT-69)', () => {
  const plot = [[0, 0], [20, 0], [20, 30], [0, 30]]

  it('writes each side of a 20 x 30 m plot with its length and bearing, and ties the house 5 m east and 6 m north to it: 5.00, 6.00, 5.00, 16.00 m', async () => {
    const pages = await setOf(house([5, 6], { site: { boundary: plot } }))
    const site = pageOf(pages, 'site')!
    expect(site).toBeDefined()
    // It comes after the cover, before the setting-out.
    expect(pages.map((page) => page.family).slice(0, 3)).toEqual(['cover', 'site', 'setting-out'])
    const sides = parts(site, 'site-side')
    expect(sides.map(textOf)).toEqual(['20.00 m, 90°00′', '30.00 m, 0°00′', '20.00 m, 270°00′', '30.00 m, 180°00′'])
    const ties = parts(site, 'site-tie')
    expect(metres(ties).sort((a, b) => a - b)).toEqual([5, 5, 6, 16])
    expect(ties.map(textOf).sort()).toEqual(['16.00 m', '5.00 m', '5.00 m', '6.00 m'])
    // At 1:200 on A2 (SHT-101: the paper that holds the house's plans at 1:50), with the set's
    // title block, a scale bar, and no north arrow: the plan states none.
    expect(site.scale).toBe('1:200')
    expect(site.paper.name).toBe('A2')
    expect(parts(site, 'scale-bar')).toHaveLength(1)
    expect(parts(site, 'north-arrow')).toHaveLength(0)
    expect(all(site.nodes).some((node) => textOf(node) === 'The plan states no north: the bearings are read with north up the sheet.')).toBe(true)
    expect(all(site.nodes).filter((node) => node.attrs['data-part'] === 'view-title').map(textOf)).toEqual(['Site plan'])
  })

  it('reads a trapezoid\'s side from (0,0) to (24,7) as 25.00 m, at 73°44′', async () => {
    const pages = await setOf(house([5, 6], { site: { boundary: [[0, 0], [24, 7], [24, 30], [0, 30]] } }))
    const first = parts(pageOf(pages, 'site')!, 'site-side')[0]!
    // 90° less atan(7/24), 16.26°: 73.74°, 73°44′.
    expect(textOf(first)).toBe('25.00 m, 73°44′')
  })

  it('draws the set-backs dimensioned, the ways in, the spot levels, the neighbours in grey and the north arrow', async () => {
    const pages = await setOf(house([5, 6], {
      north: 0,
      front: { opening: 'd1' },
      site: {
        boundary: plot,
        setbacks: [{ from: 'all', distance: 3 }],
        things: [{ id: 'g1', kind: 'gate', points: [[9, 0], [11, 0]], label: 'Front gate' }],
        spotLevels: [{ at: [10, 2], level: -0.35, label: 'Path' }],
      },
      context: [{ id: 'next-door', points: [[22, 5], [30, 5], [30, 15], [22, 15]], name: 'No. 12' }],
    }))
    const site = pageOf(pages, 'site')!
    const setbacks = parts(site, 'site-tie').filter((node) => node.attrs['data-kind'] === 'setback')
    expect(metres(setbacks)).toEqual([3, 3, 3, 3])
    expect(parts(site, 'site-access').map((node) => node.attrs['data-kind'])).toEqual(['gate', 'entrance'])
    // The gate is named where the site draws it; the door's arrow says what it is.
    expect(parts(site, 'site-access-name').map(textOf)).toEqual(['Entrance'])
    expect(parts(site, 'site-level').map(textOf)).toEqual(['Path −0.350'])
    expect(parts(site, 'north-arrow')).toHaveLength(1)
    const neighbour = parts(site, 'context-shape')
    expect(neighbour).toHaveLength(1)
    expect(neighbour[0]!.attrs['stroke']).toBe(SET_GREY)
    expect(neighbour[0]!.attrs['stroke-dasharray']).toBeUndefined()
    // Black on white with the one grey, nothing else.
    expect(coloursOf(site).filter((colour) => !SET_COLOURS.includes(colour))).toEqual([])
  })

  it('on the US template is sheet A-001 at 1" = 10\' on ANSI C, its lengths in feet and inches', async () => {
    const pages = await setOf(house([5, 6], { site: { boundary: plot }, sheets: { template: 'us' } }))
    const site = pageOf(pages, 'site')!
    expect(site.number).toBe('A-001')
    // SHT-101: the set is on ANSI C, which holds the plot at 1" = 10'.
    expect(site.paper.name).toBe('ANSI C')
    expect(site.scale).toBe(`1" = 10'`)
    // 20 m is 65 ft 7 3/8 in.
    expect(textOf(parts(site, 'site-side')[0]!)).toMatch(/^65'-7.*", 90°00′$/)
  })

  it('is left out of the set for a plan that states no plot', async () => {
    const pages = await setOf(house([5, 6]))
    expect(pageOf(pages, 'site')).toBeUndefined()
  })

  it('writes in the set\'s language', async () => {
    await loadLanguage('es')
    const pages = await setOf(house([5, 6], { site: { boundary: plot } }), 'es')
    const site = pageOf(pages, 'site')!
    expect(parts(site, 'site-side').map(textOf)[0]).toBe('20,00 m, 90°00′')
    expect(all(site.nodes).filter((node) => node.attrs['data-part'] === 'view-title').map(textOf)).toEqual(['Plano de situación'])
  })
})

describe('the roof plan sheet (SHT-69)', () => {
  it('draws a hipped roof at 30° with a 0.60 m overhang on a 10 x 8 m house: 11.20 x 9.20 m, a 2.00 m ridge, four arrows at 30°', async () => {
    const pages = await setOf(house([0, 0], {}, { shape: 'hip', pitch: 30, eaves: 2.7, overhang: 0.6 }))
    const roof = pageOf(pages, 'roof')!
    expect(roof).toBeDefined()
    // After the plans, at their scale.
    const families = pages.map((page) => page.family)
    expect(families.indexOf('roof')).toBe(families.lastIndexOf('plans') + 1)
    expect(roof.scale).toBe(pageOf(pages, 'plans')!.scale)
    // SHT-101: the plans' 1:50, on the A2 that holds them.
    expect(roof.scale).toBe('1:50')
    const dims = parts(roof, 'roof-dimension')
    const row = (side: string, kind: string): number[] => metres(dims.filter((d) => d.attrs['data-side'] === side && d.attrs['data-row'] === kind))
    expect(row('south', 'chain')).toEqual([0.6, 10, 0.6])
    expect(row('south', 'overall')).toEqual([11.2])
    expect(row('west', 'chain')).toEqual([0.6, 8, 0.6])
    expect(row('west', 'overall')).toEqual([9.2])
    expect(dims.map(textOf)).toContain('11.20 m')
    expect(dims.map(textOf)).toContain('9.20 m')
    const ridges = parts(roof, 'roof-line').filter((node) => node.attrs['data-kind'] === 'ridge')
    expect(ridges).toHaveLength(1)
    const [, x1, y1, x2, y2] = /^M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)$/.exec(String(ridges[0]!.attrs['d']))!.map(Number)
    expect(Math.round(Math.hypot(x2! - x1!, y2! - y1!) * 100) / 100).toBe(2)
    const falls = parts(roof, 'roof-fall')
    expect(falls.map(textOf)).toEqual(['30°', '30°', '30°', '30°'])
    // The walls below, dashed.
    const walls = parts(roof, 'roof-walls-below')
    expect(walls).toHaveLength(1)
    expect(walls[0]!.attrs['stroke-dasharray']).toBeDefined()
    expect(parts(roof, 'scale-bar')).toHaveLength(1)
    expect(coloursOf(roof).filter((colour) => !SET_COLOURS.includes(colour))).toEqual([])
  })

  it('prints 4 downpipe symbols for a gable with a gutter on each long side and two downpipes to each', async () => {
    const pages = await setOf(house([0, 0], {}, {
      shape: 'gable', pitch: 35, eaves: 2.7, overhang: 0.3, ridgeRuns: 'east-west',
      drainage: { gutters: ['north', 'south'], downpipes: [[-0.1, -0.2], [10.1, -0.2], [-0.1, 8.2], [10.1, 8.2]] },
    }))
    const roof = pageOf(pages, 'roof')!
    expect(parts(roof, 'roof-downpipe')).toHaveLength(4)
    expect(parts(roof, 'roof-gutter').map((node) => node.attrs['data-side']).sort()).toEqual(['north', 'south'])
    expect(all(roof.nodes).some((node) => textOf(node) === 'Gutters run along the eaves; each circle is a downpipe.')).toBe(true)
  })

  it('says when a gutter is named on a side with no eaves', async () => {
    const pages = await setOf(house([0, 0], {}, { shape: 'gable', pitch: 35, eaves: 2.7, ridgeRuns: 'east-west', drainage: { gutters: ['east'] } }))
    const roof = pageOf(pages, 'roof')!
    expect(parts(roof, 'roof-gutter')).toHaveLength(0)
    expect(all(roof.nodes).some((node) => textOf(node) === 'The roof over Ground floor has no eaves on its east side, so no gutter is drawn there.')).toBe(true)
  })

  it('is left out of the set for a plan none of whose floors states its roof', async () => {
    const pages = await setOf(house([0, 0]))
    expect(pageOf(pages, 'roof')).toBeUndefined()
  })
})
