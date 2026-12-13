/**
 * SHT-70: the wall, floor and roof types sheet, the details sheet and the plan's own drawings in
 * viewports. A house 6.00 x 4.00 m to its outside faces: outside walls of the example masonry
 * cavity wall (350 mm), split by a partition of the example timber stud wall (115 mm), on the
 * example concrete slab (250 mm), under a flat roof of an invented build-up, a window in its south
 * wall and a door in its north wall. Every figure is read back from the pages' nodes.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan, EXAMPLE_BUILD_UPS, limit, materialHatch, MATERIAL_HATCHES, planWallMaterials, validatePlan, wallHatchMaterial } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, ViewportSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { surveyPlan } from '../../../quantities/survey'
import { wallTypeRuns } from '../../../quantities/finishes'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../build'
import { detailGeometry, planJunctions } from '../details'
import { SET_LOOK } from '../look'
import type { SetPage } from '../page'
import { planTypeEntries } from '../types'
import { cutToFrame, pathPolylines } from '../viewport'

/** SHT-75: the note a set whose cover has no idea and no assumptions carries. */
const COVER_EMPTY = 'The cover carries no design idea and no assumptions: write them in the sheet file beside the plan as idea, assumed and toDecide.'
/** SHT-101: what the set says of a stated A3 that holds the house's plans only at 1:100. */
const PLANS_ON_A3 = 'The plans do not fit A3 at 1:50, so they are printed at 1:100.'
const date = new Date('2026-12-10T12:00:00Z')
const measure = await sheetMeasure()

type Raw = Record<string, unknown>

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
function all(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
}
const textOf = (node: SvgNode): string => all([node]).flatMap((one) => one.children.filter((c): c is string => typeof c === 'string')).join('')
const parts = (page: SetPage, name: string): SvgNode[] => all(page.nodes).filter((node) => node.attrs['data-part'] === name)
const pagesOf = (pages: readonly SetPage[], family: string): SetPage[] => pages.filter((page) => page.family === family)

const ROOF = { id: 'flat-roof', name: 'Flat roof', layers: [{ material: 'Waterproofing', thickness: 0, kind: 'membrane' }, { material: 'Rigid insulation', thickness: 0.15, kind: 'insulation' }, { material: 'Timber deck', thickness: 0.05 }] }

/** The house: outside walls 0.35 m on centre lines 0.175 m in from the outside faces, the partition at x = 3.00. */
function house(extra: Raw = {}): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number], wallType: string, thickness: number) => ({ id, start, end, thickness, height: 2.7, wallType })
  const ext = (id: string, start: [number, number], end: [number, number]) => wall(id, start, end, 'ext', 0.35)
  return parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, slabBuildUp: 'example-concrete-slab', roofBuildUp: 'flat-roof' }],
    types: { walls: [{ id: 'ext', name: 'External wall', buildUp: 'example-masonry-cavity-wall' }, { id: 'stud', name: 'Partition', buildUp: 'example-timber-stud-wall' }] },
    buildUps: [...EXAMPLE_BUILD_UPS, ROOF],
    walls: [
      ext('s1', [0.175, 0.175], [3, 0.175]),
      ext('s2', [3, 0.175], [5.825, 0.175]),
      ext('e', [5.825, 0.175], [5.825, 3.825]),
      ext('n2', [5.825, 3.825], [3, 3.825]),
      ext('n1', [3, 3.825], [0.175, 3.825]),
      ext('w', [0.175, 3.825], [0.175, 0.175]),
      wall('p', [3, 0.175], [3, 3.825], 'stud', 0.115),
    ],
    rooms: [
      { id: 'living', name: 'Living', use: 'living', boundary: ['s1', 'p', 'n1', 'w'] },
      { id: 'bed', name: 'Bedroom', use: 'bedroom', boundary: ['s2', 'e', 'n2', 'p'] },
    ],
    openings: [
      { id: 'win', wall: 's2', type: 'window', offset: 0.8, width: 1.2, height: 1.2, sill: 0.9 },
      { id: 'door', wall: 'n1', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    ],
    ...extra,
  })
}

async function setOf(plan: FloorPlan): Promise<Awaited<ReturnType<typeof constructionSet>>> {
  return constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'Test house', words: null, firm: null, language: 'en', date, measure })
}

describe('the three examples Grid ships (SHT-70)', () => {
  it('are a 115 mm timber stud wall, a 350 mm masonry cavity wall and a 250 mm concrete slab', () => {
    const totals = EXAMPLE_BUILD_UPS.map((b) => Math.round(b.layers.reduce((s, l) => s + l.thickness, 0) * 10000) / 10)
    expect(EXAMPLE_BUILD_UPS.map((b) => b.id)).toEqual(['example-timber-stud-wall', 'example-masonry-cavity-wall', 'example-concrete-slab'])
    expect(totals).toEqual([115, 350, 250])
  })

  it('are named as examples and carry no country, code or standard name', () => {
    for (const buildUp of EXAMPLE_BUILD_UPS) {
      expect(buildUp.id).toMatch(/^example-/)
      expect(buildUp.name).toMatch(/^Example: /)
    }
    const words = JSON.stringify(EXAMPLE_BUILD_UPS)
    expect(words).not.toMatch(/\b(?:ISO|EN|BS|DIN|ASTM|ANSI|IBC|IRC|NFPA|CSA|AS|NZS|JIS|GB|Eurocode|code|standard|regulation|approved|compliant)\b/i)
    expect(words).not.toMatch(/\b(?:UK|US|USA|British|American|European|German|French|Spanish|Japanese|Chinese|Australian|Canadian|Mexican)\b/i)
    expect(words).not.toMatch(/[A-Z]{2,}\s?\d/)
  })
})

describe('a wall drawn from its layers is hatched by them (SHT-70, C24, C35)', () => {
  it('hatches a wall whose type names no material by its build-up\'s thickest solid layer: "Timber stud", not the boards or the air', () => {
    const plan = house()
    expect(wallHatchMaterial(plan, plan.walls.find((w) => w.id === 'p')!)).toBe('Timber stud')
    expect(wallHatchMaterial(plan, plan.walls.find((w) => w.id === 's1')!)).toBe('Facing masonry')
    // The types' own materials first (none here), then the build-ups' chief materials, in the build-ups' order.
    expect(planWallMaterials(plan)).toEqual(['Timber stud', 'Facing masonry'])
    const drawn = buildFloorPlan(plan).walls
    expect(drawn.find((w) => w.id === 'p')!.material).toBe('Timber stud')
  })

  it('keeps a type\'s own material first, so a plan whose types name materials keeps its hatches', () => {
    const plan = house({ types: { walls: [{ id: 'ext', name: 'External wall', material: 'Brick', buildUp: 'example-masonry-cavity-wall' }, { id: 'stud', name: 'Partition', material: 'Studwork', buildUp: 'example-timber-stud-wall' }] } })
    expect(planWallMaterials(plan).slice(0, 2)).toEqual(['Brick', 'Studwork'])
    expect(wallHatchMaterial(plan, plan.walls.find((w) => w.id === 'p')!)).toBe('Studwork')
  })
})

describe('the wall, floor and roof types sheet (SHT-70)', () => {
  it('lists the two wall types the walls take, the slab and the roof', () => {
    const entries = planTypeEntries(house())
    expect(entries.map((e) => [e.group, e.name])).toEqual([['walls', 'External wall'], ['walls', 'Partition'], ['floors', 'Example: concrete slab'], ['roofs', 'Flat roof']])
  })

  it('draws the 12.5 + 90 + 12.5 mm stud wall 115 mm thick as a strip 11.5 mm wide at 1:10, and the cavity wall 35 mm', async () => {
    const set = await setOf(house())
    const [types] = pagesOf(set.pages, 'wall-types')
    expect(types).toBeDefined()
    expect(types!.scale).toBe('1:10')
    expect(types!.title).toBe('Wall, floor and roof types')
    // A scale bar at the foot, as on every sheet drawn to a scale.
    expect(parts(types!, 'scale-bar')).toHaveLength(1)
    const strips = parts(types!, 'type-strip')
    const width = (type: string, group = 'walls'): number => Number(strips.find((s) => s.attrs['data-type'] === type && s.attrs['data-group'] === group)!.attrs['width'])
    expect(width('stud')).toBe(11.5)
    expect(width('ext')).toBe(35)
    // The slab is stacked: 250 mm tall at 1:10, 25 mm.
    expect(Number(strips.find((s) => s.attrs['data-group'] === 'floors')!.attrs['height'])).toBe(25)
    const labels = parts(types!, 'layer-label').map(textOf)
    // SHT-99: a layer of no thickness prints no 0 mm label: it is labelled by its material alone.
    expect(labels).toEqual(expect.arrayContaining(['12.5 mm Board', '90 mm Timber stud', '50 mm Air', 'Damp-proof membrane']))
    expect(labels.filter((label) => label.startsWith('0 mm'))).toEqual([])
    expect(parts(types!, 'type-note').map(textOf)).toEqual(expect.arrayContaining(['Total 115 mm', 'Total 350 mm', 'Total 250 mm', 'Total 200 mm']))
    // After the interior elevations, before the details and the structure: the A-5 series.
    const order = set.pages.map((p) => p.family)
    expect(order.indexOf('wall-types')).toBeGreaterThan(order.indexOf('sections'))
    expect(order.indexOf('details')).toBe(order.indexOf('wall-types') + 1)
  })

  it('names on the legend the hatch the plans draw walls of each type with', async () => {
    const plan = house({ sheets: { paper: 'A2', scales: { plan: 50 } } })
    const set = await setOf(plan)
    const [types] = pagesOf(set.pages, 'wall-types')
    const legend = (type: string): SvgNode => parts(types!, 'type-hatch').find((n) => n.attrs['data-type'] === type)!
    const onPlans = pagesOf(set.pages, 'plans').flatMap((page) => parts(page, 'wall-hatch'))
    const planMaterial = (wall: string): unknown => onPlans.find((n) => n.attrs['data-wall'] === wall)?.attrs['data-material']
    expect(legend('stud').attrs['data-material']).toBe('Timber stud')
    expect(planMaterial('p')).toBe('Timber stud')
    expect(legend('ext').attrs['data-material']).toBe('Facing masonry')
    expect(planMaterial('s1')).toBe('Facing masonry')
    // The same hatch: the plans' list in the plans' order, the n-th material the n-th hatch.
    const hatches = SET_LOOK.detail!.hatches
    for (const [type, material] of [['stud', 'Timber stud'], ['ext', 'Facing masonry']] as const) {
      const hatch = materialHatch(planWallMaterials(plan), material, hatches)!
      expect(legend(type).attrs['data-angles']).toBe(hatch.angles.join(' '))
    }
    const told = (type: string): string => `${String(legend(type).attrs['data-angles'])}|${String(legend(type).attrs['data-spacing'])}`
    expect(told('stud')).not.toBe(told('ext'))
    expect(MATERIAL_HATCHES[0]!.angles.join(' ')).toBe(legend('stud').attrs['data-angles'])
    expect(parts(types!, 'type-hatch-words').map(textOf)).toEqual(expect.arrayContaining(['On the plans: Timber stud', 'On the plans: Facing masonry']))
  })

  it('gives each wall type the take-off\'s face: the partition 3.65 x 2.70 = 9.855 m², the outside walls 18.60 x 2.70 less the window and the door, 46.89 m²', async () => {
    const plan = house()
    const runs = wallTypeRuns(surveyPlan(plan))
    const stud = runs.find((r) => r.type === 'stud')!
    const ext = runs.find((r) => r.type === 'ext')!
    expect(stud.count).toBe(1)
    expect(stud.gross).toBeCloseTo(3.65, 9)
    expect(stud.face).toBeCloseTo(3.65 * 2.7, 9)
    // 2.825 x 4 + 3.65 x 2 = 18.60 m of wall; 18.60 x 2.70 = 50.22 m², less 1.20 x 1.20 and 0.90 x 2.10.
    expect(ext.gross).toBeCloseTo(18.6, 9)
    expect(ext.face).toBeCloseTo(18.6 * 2.7 - 1.44 - 1.89, 9)
    const [types] = pagesOf((await setOf(plan)).pages, 'wall-types')
    const notes = parts(types!, 'type-note').map(textOf)
    expect(notes).toContain('Walls: 1, 9.86 m² of face less openings')
    expect(notes).toContain('Walls: 6, 46.89 m² of face less openings')
  })

  it('draws no types sheet for a plan whose parts take no type and name no build-up', async () => {
    const plain = house({ types: undefined, buildUps: undefined, floors: [{ id: 'ground', name: 'Ground floor', level: 0 }] })
    const set = await setOf(plain)
    expect(pagesOf(set.pages, 'wall-types')).toHaveLength(0)
    expect(pagesOf(set.pages, 'details')).toHaveLength(0)
  })
})

describe('the details sheet (SHT-70)', () => {
  it('finds the junctions the house has: the wall base, the eaves, the window head and sill, and the threshold, the outside walls only', () => {
    const junctions = planJunctions(house())
    expect(junctions.map((j) => j.kind)).toEqual(['wall-base', 'eaves', 'window-head', 'window-sill', 'threshold'])
    expect(junctions.every((j) => j.wall.id === 'example-masonry-cavity-wall')).toBe(true)
    expect(junctions[0]!.meets?.id).toBe('example-concrete-slab')
    expect(junctions[0]!.walls).toEqual(['s1', 's2', 'e', 'n2', 'n1', 'w'])
    expect(junctions[1]!.meets?.id).toBe('flat-roof')
    expect(junctions[2]!.walls).toEqual(['s2'])
    expect(junctions[4]!.walls).toEqual(['n1'])
  })

  it('draws the wall base from the layers: the wall 250 mm down to the slab\'s underside and 500 mm up, the slab\'s concrete 150 mm under 100 mm of screed and insulation', () => {
    const base = planJunctions(house())[0]!
    const shape = detailGeometry(base, 'en', statedDisplay({}))
    const brick = shape.pieces.find((p) => p.layer.material === 'Facing masonry')!
    const ys = brick.ring.map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(-0.25, 9)
    expect(Math.max(...ys)).toBeCloseTo(0.5, 9)
    const concrete = shape.pieces.find((p) => p.layer.material === 'Concrete')!
    expect(Math.min(...concrete.ring.map((p) => p.y))).toBeCloseTo(-0.25, 9)
    expect(Math.max(...concrete.ring.map((p) => p.y))).toBeCloseTo(-0.1, 9)
    // The slab starts at the wall's inside face, 350 mm in.
    expect(Math.min(...concrete.ring.map((p) => p.x))).toBeCloseTo(0.35, 9)
    // The membrane is a line between the insulation and the concrete.
    expect(shape.membranes.map((m) => m.line[0].y)).toEqual([expect.closeTo(-0.1, 9)])
  })

  it('stands a window\'s frame in the middle of the wall when it states no set: (350 mm less the frame\'s depth) / 2 from the outside face', () => {
    const head = planJunctions(house()).find((j) => j.kind === 'window-head')!
    const depth = Math.min(limit('frameDepth'), 0.35)
    expect(head.frame!.depth).toBeCloseTo(depth, 9)
    expect(head.frame!.from).toBeCloseTo((0.35 - depth) / 2, 9)
  })

  it('sets the eaves at the roof\'s pitch: at 30°, the wall\'s inside top stands 350 x tan 30° = 202 mm over its outside top', () => {
    const plan = house({ floors: [{ id: 'ground', name: 'Ground floor', level: 0, slabBuildUp: 'example-concrete-slab', roofBuildUp: 'flat-roof', roof: { shape: 'gable', eaves: 2.7, pitch: 30, overhang: 0.4 } }] })
    const eaves = planJunctions(plan).find((j) => j.kind === 'eaves')!
    expect(eaves.pitch).toBeCloseTo(30, 6)
    expect(eaves.overhang).toBe(0.4)
    const shape = detailGeometry(eaves, 'en', statedDisplay({}))
    const block = shape.pieces.find((p) => p.layer.material === 'Masonry block')!
    expect(Math.max(...block.ring.map((p) => p.y))).toBeCloseTo(0.35 * Math.tan(Math.PI / 6), 9)
    // The roof runs 400 mm past the outside face.
    const deck = shape.pieces.find((p) => p.layer.material === 'Timber deck')!
    expect(Math.min(...deck.ring.map((p) => p.x))).toBeCloseTo(-0.4, 9)
  })

  it('prints them at 1:10 on the details sheet, each titled by the build-ups that meet', async () => {
    const set = await setOf(house())
    const [details] = pagesOf(set.pages, 'details')
    expect(details!.scale).toBe('1:10')
    expect(parts(details!, 'detail-title').map(textOf)).toEqual([
      'Wall base: Example: masonry cavity wall on Example: concrete slab',
      'Eaves: Example: masonry cavity wall under Flat roof',
      'Window head in Example: masonry cavity wall',
      'Window sill in Example: masonry cavity wall',
      'Threshold: Example: masonry cavity wall on Example: concrete slab',
    ])
    // The wall base's brick, 100 mm at 1:10, is 10 mm wide on paper and 75 mm tall.
    const base = parts(details!, 'detail').find((n) => n.attrs['data-kind'] === 'wall-base')!
    const brick = all([base]).find((n) => n.attrs['data-part'] === 'layer' && n.attrs['data-material'] === 'Facing masonry')!
    const d = String(brick.children.filter(isNode)[0]!.attrs['d'])
    const xy = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const)
    const xs = xy.map(([x]) => x)
    const ys = xy.map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 6)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(75, 6)
  })
})

describe('the plan\'s own drawings in viewports (SHT-70, C51)', () => {
  it('reads path data into points: lines, a relative move, and an arc that keeps to its circle', () => {
    expect(pathPolylines('M0 0 L1 0 l0 1 H0 Z', 0.01)).toEqual([[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }]])
    const [arc] = pathPolylines('M0 0 A1 1 0 0 1 2 0', 0.001)!
    expect(arc!.length).toBeGreaterThan(8)
    for (const p of arc!) expect(Math.hypot(p.x - 1, p.y)).toBeCloseTo(1, 9)
    expect(pathPolylines('M0 0 L1 0 X', 0.01)).toBeNull()
  })

  it('cuts a line to its frame and says it did', () => {
    const cut = cutToFrame([[{ x: 0.25, y: 0.1 }, { x: 0.45, y: 0.1 }]], 0.3, 0.2)
    expect(cut.cut).toBe(true)
    expect(cut.lines).toEqual([[{ x: 0.25, y: 0.1 }, { x: expect.closeTo(0.3, 9), y: 0.1 }]])
    expect(cutToFrame([[{ x: 0, y: 0 }, { x: 0.3, y: 0.2 }]], 0.3, 0.2).cut).toBe(false)
  })

  it('prints a 100 mm line at 1:5 20 mm long, cuts a path past its frame to it, and the set\'s report says so', async () => {
    const plan = house({
      viewports: [{
        id: 'gutter',
        title: 'Gutter at the eaves',
        scale: 5,
        width: 0.3,
        height: 0.2,
        paths: [{ d: 'M0.05 0.1 L0.15 0.1', weight: 'cut' }, { d: 'M0.25 0.05 L0.45 0.05' }],
        notes: [{ at: [0.02, 0.18], text: 'Gutter bracket' }, { at: [0.5, 0.1], text: 'Off the frame' }],
      }],
    })
    const set = await setOf(plan)
    const details = pagesOf(set.pages, 'details')
    const page = details.find((p) => parts(p, 'viewport').length > 0)!
    expect(page.title).toBe('Gutter at the eaves')
    expect(page.scale).toBe('1:5')
    const paths = parts(page, 'viewport-path')
    const ends = (node: SvgNode): number[][] => [...String(node.attrs['d']).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
    const [a, b] = ends(paths[0]!)
    expect(b![0]! - a![0]!).toBeCloseTo(20, 6)
    expect(b![1]).toBeCloseTo(a![1]!, 9)
    // The second runs 50 mm in its frame, 10 mm on paper, and is cut at the frame's edge: 60 mm from the frame's left.
    const [c, d] = ends(paths[1]!)
    expect(d![0]! - c![0]!).toBeCloseTo(10, 6)
    expect(d![0]! - a![0]!).toBeCloseTo(50, 6)
    // The cut pen at 1:5 is the set's heaviest.
    expect(paths[0]!.attrs['data-weight']).toBe('cut')
    expect(parts(page, 'viewport-note').map(textOf)).toEqual(['Gutter bracket'])
    expect(parts(page, 'viewport-title').map(textOf)).toEqual(['Gutter at the eaves'])
    expect(parts(page, 'viewport-scale').map(textOf)).toEqual(['Scale 1:5'])
    expect(parts(page, 'scale-bar')).toHaveLength(1)
    expect(set.notes).toEqual([
      'Viewport "Gutter at the eaves": paths that run past its frame, cut to it: 1.',
      'Viewport "Gutter at the eaves": notes that start outside its frame, left off: 1.',
      // SHT-75: a set with no words beside the plan says which fields would hold the cover's idea and assumptions.
      COVER_EMPTY,
    ])
  })

  it('prints a viewport with the family it names, after its own sheets, and one naming no sheet of the set with the details', async () => {
    const plan = house({
      viewports: [
        { id: 'a', title: 'Section note', sheet: 'sections', scale: 20, width: 1, height: 0.5, paths: [{ d: 'M0 0 L1 0.5' }] },
        { id: 'b', title: 'Odd sheet', sheet: 'gardens', scale: 10, width: 0.2, height: 0.2, paths: [{ d: 'M0 0 L0.2 0.2', dashed: true }] },
      ],
    })
    const set = await setOf(plan)
    const sections = pagesOf(set.pages, 'sections')
    expect(parts(sections.at(-1)!, 'viewport').map((n) => n.attrs['data-viewport'])).toEqual(['a'])
    const details = pagesOf(set.pages, 'details')
    expect(details.some((p) => parts(p, 'viewport').some((n) => n.attrs['data-viewport'] === 'b'))).toBe(true)
    expect(set.notes).toContain('Viewport "Odd sheet" names the sheet "gardens", which the set does not have: it is printed with the details.')
    const dashed = details.flatMap((p) => parts(p, 'viewport-path')).find((n) => n.attrs['stroke-dasharray'] !== undefined)
    expect(dashed).toBeDefined()
  })

  // SHT-87: A3 is 420 by 297 mm, so a drawing 300 mm high cannot fit at 1:100 whatever the margins and title block take.
  it('prints a viewport too large for the paper at its scale at the next usual scale that fits, and says which', async () => {
    // SHT-101: on a stated A3; with none, the set's paper is the one its plans take at 1:50.
    const plan = house({ sheets: { paper: 'A3' }, viewports: [{ id: 'site', title: 'Site', sheet: 'site', scale: 100, width: 40, height: 30, paths: [{ d: 'M0 0 L40 30' }] }] })
    const set = await setOf(plan)
    const page = set.pages.find((p) => parts(p, 'viewport').length > 0)!
    const drawn = parts(page, 'viewport')[0]!
    // 40 by 30 m at 1:200 is 200 by 150 mm.
    expect(drawn.attrs['data-scale']).toBe(200)
    expect(Number(drawn.attrs['data-width'])).toBeCloseTo(200, 3)
    expect(Number(drawn.attrs['data-height'])).toBeCloseTo(150, 3)
    expect(page.scale).toBe('1:200')
    expect(set.notes).toEqual(['Viewport "Site" does not fit A3 at 1:100, so it is printed at 1:200.', PLANS_ON_A3, COVER_EMPTY])
  })

  it('leaves off a viewport that fits the paper at no usual scale, and says so', async () => {
    const plan = house({ sheets: { paper: 'A3' }, viewports: [{ id: 'big', title: 'Too big', scale: 1, width: 400, height: 300, paths: [{ d: 'M0 0 L1 1' }] }] })
    const set = await setOf(plan)
    expect(set.pages.some((p) => parts(p, 'viewport').length > 0)).toBe(false)
    // 400 by 300 m is still 400 by 300 mm at 1:1000, the largest usual scale, and A3 is 297 mm high.
    expect(set.notes).toEqual([PLANS_ON_A3, 'Viewport "Too big" does not fit A3 at 1:1 or at any usual scale after it, so it is not printed: give it a smaller frame.', COVER_EMPTY])
  })

  it('refuses path data with words in it, and a path that starts with no move', () => {
    const base = { id: 'v', title: 'Bad', scale: 5, width: 0.1, height: 0.1 }
    expect(ViewportSchema.safeParse({ ...base, paths: [{ d: 'draw a line' }] }).success).toBe(false)
    expect(ViewportSchema.safeParse({ ...base, paths: [{ d: 'L0 0 1 1' }] }).success).toBe(false)
    expect(ViewportSchema.safeParse({ ...base, paths: [{ d: 'M0 0 L0.1 0.1', weight: 'fine' }] }).success).toBe(true)
  })
})
