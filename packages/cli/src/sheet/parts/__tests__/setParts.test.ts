/**
 * SHT-81: the parts the construction set's own families draw (`typePart.ts`, `detailPart.ts`,
 * `openingTypePart.ts`, `structurePart.ts`, `settingOutPart.ts`), each with known answers: a
 * window type's size at 1:20 and its width chain's figure, the sample house's door and window
 * types as `grid_schedule` lists them, a wall type's bands at 1:5, the set's own drawing of a type,
 * the same bytes twice, and `grid_part` for each kind with its refusals.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { EXAMPLE_BUILD_UPS, validatePlan } from '@ongrid/floorplan/geometry'
import { settingOut } from '@ongrid/floorplan/geometry/settingOut'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { readInMemory } from '../../../api/read'
import { openProject } from '../../../fs/projectFiles'
import { GRID_TOOLS, serverTool } from '../../../mcp/serveTools'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../../set/build'
import { drawPart, openingTypes, PART_KINDS, PartRefused, type DetailAnchors, type OpeningTypeAnchors, type PartRequest, type SettingOutAnchors, type StructureAnchors, type TypeAnchors } from '..'

const repo = resolve(__dirname, '../../../../../..')
const houseText = readFileSync(resolve(repo, 'docs/samples/house.json'), 'utf8')
const house = (): FloorPlan => readInMemory(houseText).plan

const ROOF = { id: 'flat-roof', name: 'Flat roof', layers: [{ material: 'Waterproofing', thickness: 0, kind: 'membrane' }, { material: 'Rigid insulation', thickness: 0.15, kind: 'insulation' }, { material: 'Timber deck', thickness: 0.05 }] }
const STUD = { id: 'render-stud', name: 'Rendered stud', layers: [{ material: 'Render', thickness: 0.015 }, { material: 'Timber stud', thickness: 0.14 }, { material: 'Plasterboard', thickness: 0.0125 }] }

/**
 * A house of two rooms, 5.65 by 3.65 m inside, with its outside walls of a masonry cavity wall
 * type carrying load, a partition of a rendered stud wall type, a concrete slab and a flat roof, a 1.20 by
 * 1.50 m window on a 0.90 m sill, a door, a structural grid and a plot; its figures in mm.
 */
function typesHouse(more: Record<string, unknown> = {}): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number], wallType: string, thickness: number, loadBearing = false) => ({ id, start, end, thickness, height: 2.7, wallType, ...(loadBearing ? { loadBearing } : {}) })
  const ext = (id: string, start: [number, number], end: [number, number]) => wall(id, start, end, 'ext', 0.35, true)
  return parseFloorPlan({
    version: '1', units: 'm',
    display: { length: 'mm' },
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, slabBuildUp: 'example-concrete-slab', roofBuildUp: 'flat-roof' }],
    types: { walls: [{ id: 'ext', name: 'External wall', buildUp: 'example-masonry-cavity-wall' }, { id: 'stud', name: 'Partition', buildUp: 'example-timber-stud-wall' }, { id: 'rendered', name: 'Rendered stud', buildUp: 'render-stud' }] },
    buildUps: [...EXAMPLE_BUILD_UPS, ROOF, STUD],
    walls: [ext('s1', [0.175, 0.175], [3, 0.175]), ext('s2', [3, 0.175], [5.825, 0.175]), ext('e', [5.825, 0.175], [5.825, 3.825]), ext('n2', [5.825, 3.825], [3, 3.825]), ext('n1', [3, 3.825], [0.175, 3.825]), ext('w', [0.175, 3.825], [0.175, 0.175]), wall('p', [3, 0.175], [3, 3.825], 'rendered', 0.1675)],
    rooms: [{ id: 'living', name: 'Living', use: 'living', boundary: ['s1', 'p', 'n1', 'w'] }, { id: 'bed', name: 'Bedroom', use: 'bedroom', boundary: ['s2', 'e', 'n2', 'p'] }],
    openings: [{ id: 'win', wall: 's2', type: 'window', offset: 0.8, width: 1.2, height: 1.5, sill: 0.9 }, { id: 'door', wall: 'n1', type: 'door', offset: 1, width: 0.9, height: 2.1, hinge: 'start', swing: 'left' }],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [3, 3] }, y: { spacing: [4] } }],
    site: { boundary: [[-3, -4], [10, -4], [10, 9], [-3, 9]] },
    ...more,
  })
}

/** Every element of a part's tree, depth first. */
function every(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [node, ...every(node.children)]))
}

describe('a door or window type (opening-type)', () => {
  it('draws a 1.20 by 1.50 m window at 1:20 as 60 by 75 mm, its chains outside it in the anchors, its width chain reading 1200 in mm', () => {
    const plan = typesHouse()
    const [door, window] = openingTypes(plan)
    expect([door!.mark, window!.mark]).toEqual(['DT1', 'WT1'])
    const bare = drawPart(plan, { kind: 'opening-type', type: 'WT1', scale: 20, layers: { chains: false } })
    const a = bare.anchors.anchors as OpeningTypeAnchors
    expect(bare.anchors.part).toBe('opening-type:WT1')
    expect(bare.anchors.size).toEqual({ width: 60, height: 75 })
    expect(a.drawing).toEqual({ x: 0, y: 0, width: 60, height: 75 })
    expect(a.beyond).toEqual({ left: 0, top: 0, right: 0, bottom: 0 })
    // Its transform: x from its left edge, y up from its floor, at 50 mm a metre.
    expect(bare.anchors.transform).toEqual([50, 0, 0, -50, 0, 120])
    const chained = drawPart(plan, { kind: 'opening-type', type: 'WT1', scale: 20 })
    const c = chained.anchors.anchors as OpeningTypeAnchors
    expect(c.drawing.width).toBe(60)
    expect(c.drawing.height).toBe(75)
    expect(chained.anchors.size.width).toBeCloseTo(c.beyond.left + 60 + c.beyond.right, 6)
    expect(chained.anchors.size.height).toBeCloseTo(c.beyond.top + 75 + c.beyond.bottom, 6)
    // The floor is 0.90 m under the sill: 45 mm, and the chains' figures past it.
    expect(c.beyond.bottom).toBeGreaterThan(45)
    expect(c.beyond.right).toBeGreaterThan(0)
    const width = c.chains!.find((chain) => chain.kind === 'width')!
    expect(width.side).toBe('s')
    expect(width.figures.map((f) => f.text)).toEqual(['1200'])
    expect(width.figures[0]!.at.x).toBeCloseTo(c.drawing.x + 30, 6)
    const heights = c.chains!.find((chain) => chain.kind === 'heights')!
    expect(heights.side).toBe('e')
    expect(heights.figures.map((f) => f.text)).toEqual(['900', '1500'])
    expect(c).toMatchObject({ key: 'window:1.2x1.5', number: 1, type: 'window', width: 1.2, height: 1.5, sills: [0.9], count: 1, marks: ['W1'], drawnFrom: { id: 'win', mark: 'W1', sill: 0.9 } })
  })

  it('gives each of the sample house\'s door and window types the count and the marks grid_schedule gives it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-types-'))
    try {
      writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
      writeFileSync(join(dir, 'house.json'), houseText)
      const tool = (name: string) => serverTool(GRID_TOOLS.find((t) => t.name === name)!, { project: openProject(dir, dir, 'project') })
      const listed: { count: number; marks: string[] }[] = []
      for (const of of ['doors', 'windows']) {
        const reply = await tool('grid_schedule').call({ plan: 'house.json', of })
        listed.push(...((reply.data as { rows: { count: number; marks: string[] }[] }).rows.map((row) => ({ count: row.count, marks: row.marks }))))
      }
      const types = openingTypes(house())
      expect(types.map((one) => one.mark)).toEqual(['DT1', 'DT2', 'DT3', 'WT1', 'WT2', 'WT3', 'WT4', 'WT5', 'WT6', 'WT7', 'WT8'])
      const drawn = types.map((one) => drawPart(house(), { kind: 'opening-type', type: one.mark, scale: 50 }).anchors.anchors as OpeningTypeAnchors)
      expect(drawn.map((a) => ({ count: a.count, marks: [...a.marks] }))).toEqual(listed)
      // Every door and window of the house in one type, each once.
      expect(listed.reduce((sum, row) => sum + row.count, 0)).toBe(house().openings.filter((o) => o.type === 'door' || o.type === 'window').length)
      // Each drawn at its size: its width and height at 1:50.
      for (const a of drawn) {
        expect(a.drawing.width).toBeCloseTo(a.width * 20, 6)
        expect(a.drawing.height).toBeCloseTo(a.height * 20, 6)
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('finds a type by its schedule key, keeps the hinge lines in their own layer, and refuses a type the plan has not', () => {
    const plan = typesHouse()
    const byKey = drawPart(plan, { kind: 'opening-type', type: 'door:0.9x2.1', scale: 20 })
    expect(byKey.anchors.part).toBe('opening-type:DT1')
    expect(byKey.svg).toContain('grid-layer-opening-marks')
    expect(drawPart(plan, { kind: 'opening-type', type: 'DT1', scale: 20, layers: { openingMarks: false } }).svg).not.toContain('grid-layer-opening-marks')
    expect(() => drawPart(plan, { kind: 'opening-type', type: 'WT9', scale: 20 })).toThrow(/no door or window type "WT9": name one by its type mark, one of DT1, WT1/)
    expect(() => drawPart(plan, { kind: 'opening-type', type: 'WT1', scale: 20, turn: 90 as 0 })).toThrow(PartRefused)
  })
})

describe('a wall, floor or roof type (type)', () => {
  it('draws a wall type of 15 + 140 + 12.5 mm layers at 1:5 as bands 3.0, 28.0 and 2.5 mm wide, each named', () => {
    const part = drawPart(typesHouse(), { kind: 'type', type: 'rendered', scale: 5 })
    const a = part.anchors.anchors as TypeAnchors
    expect(part.anchors.part).toBe('type:rendered')
    expect(a.layers.map((layer) => layer.band.width)).toEqual([3, 28, 2.5])
    expect(a.layers.map((layer) => layer.band.x)).toEqual([0, 3, 31])
    expect(a.layers.map((layer) => layer.thickness)).toEqual([0.015, 0.14, 0.0125])
    expect(a.layers.map((layer) => layer.label)).toEqual(['15 mm Render', '140 mm Timber stud', '12.5 mm Plasterboard'])
    expect(a.strip).toEqual({ x: 0, y: 0, width: 33.5, height: 30 })
    expect(a.total).toBe(0.1675)
    // Each name's leader starts on its layer and its words stand right of the strip.
    for (const layer of a.layers) {
      expect(layer.leader.x).toBeGreaterThanOrEqual(layer.band.x)
      expect(layer.leader.x).toBeLessThanOrEqual(layer.band.x + layer.band.width)
      expect(layer.text!.x).toBeGreaterThan(a.strip.width)
    }
    expect(part.anchors.size.width).toBeGreaterThan(a.strip.width)
    // The transform: from the outside face across, 200 mm a metre; up from the strip's foot.
    expect(part.anchors.transform).toEqual([200, 0, 0, -200, 0, 30])
    const bare = drawPart(typesHouse(), { kind: 'type', type: 'rendered', scale: 5, layers: { labels: false } })
    expect(bare.anchors.size).toEqual({ width: 33.5, height: 30 })
    expect((bare.anchors.anchors as TypeAnchors).layers.every((layer) => layer.text === null)).toBe(true)
    expect(bare.svg).not.toContain('grid-layer-labels')
  })

  it('stacks a roof\'s layers from the top down, a membrane a line nought high', () => {
    const roof = drawPart(typesHouse(), { kind: 'type', type: 'flat-roof', scale: 10 })
    const a = roof.anchors.anchors as TypeAnchors
    expect(a.group).toBe('roofs')
    expect(a.layers.map((layer) => [layer.kind, layer.band.height])).toEqual([['membrane', 0], ['insulation', 15], ['solid', 5]])
    // Its top face at the strip's top: y up from it, its layers below nought.
    expect(roof.anchors.transform).toEqual([100, 0, 0, -100, a.strip.x, a.strip.y])
  })

  it('is the strip the set\'s types sheet draws for the type', async () => {
    const plan = typesHouse()
    const set = await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'Test', words: null, firm: { list: ['wall-types'] }, language: 'en', date: new Date('2026-12-10T12:00:00Z'), measure: await sheetMeasure() })
    const strips = set.pages.flatMap((page) => every(page.nodes)).filter((node) => node.attrs['data-part'] === 'type-strip')
    const ext = strips.find((node) => node.attrs['data-type'] === 'ext')!
    const scale = Number(set.pages.find((page) => page.family === 'wall-types')!.ratio)
    const part = drawPart(plan, { kind: 'type', type: 'ext', scale })
    const a = part.anchors.anchors as TypeAnchors
    expect(Number(ext.attrs['width'])).toBeCloseTo(a.strip.width, 3)
    expect(Number(ext.attrs['height'])).toBeCloseTo(a.strip.height, 3)
    const named = every(set.pages.flatMap((page) => page.nodes)).filter((node) => node.attrs['data-part'] === 'layer-label').map((node) => node.children.join(''))
    expect(named).toEqual(expect.arrayContaining(a.layers.map((layer) => layer.label)))
  }, 300_000)

  it('refuses a type the plan has not, and a plan of no type', () => {
    expect(() => drawPart(typesHouse(), { kind: 'type', type: 'brick', scale: 10 })).toThrow(/no type "brick": name one of ext, rendered, example-concrete-slab, flat-roof\./)
    expect(() => drawPart(house(), { kind: 'type', type: 'ext', scale: 10 })).toThrow(/states no wall, floor or roof type/)
  })
})

describe('a junction\'s detail (detail)', () => {
  it('draws each junction of the plan by its name, its layers the wall\'s and what it meets, a frame where a door or window stands', () => {
    const plan = typesHouse()
    const base = drawPart(plan, { kind: 'detail', junction: 'wall-base', scale: 10 })
    const a = base.anchors.anchors as DetailAnchors
    expect(base.anchors.part).toBe('detail:wall-base')
    expect(a).toMatchObject({ name: 'wall-base', junction: 'wall-base', wall: 'example-masonry-cavity-wall', meets: 'example-concrete-slab', frames: [] })
    expect(a.layers.filter((layer) => layer.of === 'wall').map((layer) => layer.thickness)).toEqual(EXAMPLE_BUILD_UPS.find((b) => b.id === 'example-masonry-cavity-wall')!.layers.map((layer) => layer.thickness))
    // At 1:10, a 100 mm layer of the wall is 10 mm across.
    expect(a.layers[0]!.band.width).toBeCloseTo(10, 6)
    const threshold = drawPart(plan, { kind: 'detail', junction: 'threshold', scale: 10 }).anchors.anchors as DetailAnchors
    expect(threshold.frames).toHaveLength(1)
    expect(() => drawPart(plan, { kind: 'detail', junction: 'ridge', scale: 10 })).toThrow(/no detail "ridge": name one of wall-base, eaves, window-head, window-sill, threshold/)
    expect(() => drawPart(house(), { kind: 'detail', junction: 'wall-base', scale: 10 })).toThrow(/no junction to draw as a detail/)
  })
})

describe('a structure plan (structure)', () => {
  it('draws the floor with its structure and without its furniture, its anchors a plan\'s and the structure\'s', () => {
    const plan = typesHouse({ columns: [{ id: 'c1', shape: 'square', at: [1.5, 2], width: 0.2 }] })
    const part = drawPart(plan, { kind: 'structure', scale: 100 })
    const a = part.anchors.anchors as StructureAnchors
    expect(part.anchors.part).toBe('structure:ground')
    expect(part.svg).toContain('grid-layer-structure')
    expect(a.structure.loadBearing).toEqual(['s1', 's2', 'e', 'n2', 'n1', 'w'])
    expect(a.structure.columns.map((c) => c.id)).toEqual(['c1'])
    expect(a.structure.columns[0]!.box.width).toBeCloseTo(2, 6)
    expect(a.grids!.length).toBeGreaterThan(0)
    expect(a.rooms.map((room) => room.id)).toEqual(['living', 'bed'])
    expect(drawPart(plan, { kind: 'plan', scale: 100 }).svg).not.toContain('grid-layer-structure')
    expect(drawPart(plan, { kind: 'structure', scale: 100, turn: 90 }).anchors.turn).toBe(90)
    expect(() => drawPart(house(), { kind: 'structure', scale: 100 })).toThrow(/states no structure/)
  })
})

describe('the setting-out drawing (setting-out)', () => {
  it('gives each point its coordinates and its dot, the origin and each distance to the boundary, as settingOut works them out', () => {
    const plan = house()
    const out = settingOut(plan)
    const part = drawPart(plan, { kind: 'setting-out', scale: 200 })
    const a = part.anchors.anchors as SettingOutAnchors
    expect(part.anchors.part).toBe('setting-out:ground')
    expect(a.points.map((p) => [p.number, p.e, p.n])).toEqual(out.points.map((p) => [p.number, Math.round(p.e * 1e6) / 1e6, Math.round(p.n * 1e6) / 1e6]))
    expect(a.distances.map((d) => d.distance)).toEqual(out.distances.map((d) => Math.round(d.distance * 1e6) / 1e6))
    expect(a.boundary).toHaveLength(4)
    // Two points 8.30 m apart east are 41.5 mm apart at 1:200.
    const [one, two] = a.points
    expect(two!.at.x - one!.at.x).toBeCloseTo((two!.e - one!.e) * 5, 6)
    for (const point of a.points) expect(point.label).not.toBeNull()
    const bare = drawPart(plan, { kind: 'setting-out', scale: 200, layers: { points: false, distances: false } })
    expect(bare.svg).not.toContain('grid-layer-points')
    expect(bare.svg).not.toContain('grid-layer-distances')
    expect((bare.anchors.anchors as SettingOutAnchors).points.every((p) => p.label === null)).toBe(true)
  })
})

describe('every kind the set draws', () => {
  const requests: PartRequest[] = [
    { kind: 'type', type: 'ext', scale: 10 },
    { kind: 'detail', junction: 'eaves', scale: 10 },
    { kind: 'opening-type', type: 'WT1', scale: 20 },
    { kind: 'structure', scale: 50, layers: { chains: [{ kind: 'overall', side: 's' }] } },
    { kind: 'setting-out', scale: 100 },
  ]

  it('draws the same bytes for the same request twice, its SVG in millimetres with ink only and every element in a layer', () => {
    expect(PART_KINDS).toEqual(['plan', 'elevation', 'section', 'roof', 'site', 'interior', 'type', 'detail', 'opening-type', 'structure', 'setting-out'])
    for (const request of requests) {
      const one = drawPart(typesHouse(), request)
      const two = drawPart(typesHouse(), request)
      expect(two.svg, request.kind).toBe(one.svg)
      expect(JSON.stringify(two.anchors)).toBe(JSON.stringify(one.anchors))
      expect(one.svg).toMatch(new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" width="${one.anchors.size.width}mm" height="${one.anchors.size.height}mm" viewBox="0 0 ${one.anchors.size.width} ${one.anchors.size.height}">`))
      expect(one.svg).toContain(`data-grid-part="${one.anchors.part}"`)
      expect(one.svg).not.toMatch(/<(image|foreignObject|style|script)/)
    }
  })

  it('takes any whole N from 1 to 1000 and refuses others', () => {
    expect(drawPart(typesHouse(), { kind: 'type', type: 'ext', scale: 1 }).anchors.scale).toBe(1)
    expect(drawPart(typesHouse(), { kind: 'setting-out', scale: 1000 }).anchors.scale).toBe(1000)
    expect(drawPart(typesHouse(), { kind: 'type', type: 'ext', scale: 7 }).anchors.transform[0]).toBeCloseTo(1000 / 7, 6)
    expect(() => drawPart(typesHouse(), { kind: 'type', type: 'ext', scale: 12.5 })).toThrow(/whole number from 1 to 1000/)
    expect(() => drawPart(typesHouse(), { kind: 'detail', junction: 'eaves', scale: 1001 })).toThrow(/whole number from 1 to 1000/)
  })
})

describe('grid_part of the set\'s kinds', () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const call = async (args: Record<string, unknown>): Promise<{ isError?: boolean; text: string; data?: Record<string, unknown> }> => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-part-'))
    dirs.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'types.json'), `${JSON.stringify(typesHouse(), null, 2)}\n`)
    const made = await serverTool(GRID_TOOLS.find((t) => t.name === 'grid_part')!, { project: openProject(dir, dir, 'project') }).call({ plan: 'types.json', ...args })
    if (made.isError !== true) expect(JSON.parse(readFileSync(join(dir, String((made.data as Record<string, unknown>)['anchorsFile'])), 'utf8')).part).toBe((made.data as Record<string, unknown>)['part'])
    return made as { isError?: boolean; text: string; data?: Record<string, unknown> }
  }

  it('writes a type, a detail, a door or window type, a structure plan and the setting-out, each answer naming its anchors', async () => {
    const type = await call({ kind: 'type', type: 'ext', scale: 10, out: 'ext.svg' })
    expect(type.isError, type.text).toBeUndefined()
    expect(type.text).toMatch(/Anchors: 4 layers, the strip 35 by 30 mm\./)
    const detail = await call({ kind: 'detail', junction: 'threshold', scale: 10, out: 'threshold.svg' })
    expect(detail.isError, detail.text).toBeUndefined()
    expect(detail.text).toMatch(/Anchors: \d+ layers, a frame, the drawing [\d.]+ by [\d.]+ mm\./)
    const window = await call({ kind: 'opening-type', type: 'WT1', scale: 20, out: 'wt1.svg' })
    expect(window.isError, window.text).toBeUndefined()
    expect(window.text).toMatch(/Anchors: WT1, 60 by 75 mm, [\d.]+ mm in from the left and [\d.]+ mm down; 1 of it in the plan: W1, 2 chains with 3 figures\./)
    const structure = await call({ kind: 'structure', scale: 100, out: 'structure.svg' })
    expect(structure.isError, structure.text).toBeUndefined()
    expect(structure.text).toMatch(/, 0 columns, 0 beams, 0 spans, 0 foundations\./)
    expect(structure.text).toMatch(/Turned 0 degrees/)
    const setOut = await call({ kind: 'setting-out', scale: 100, out: 'setting-out.svg' })
    expect(setOut.isError, setOut.text).toBeUndefined()
    expect(setOut.text).toMatch(/Anchors: the origin, \d+ points, \d+ distances to the boundary, the boundary's 4 corners\./)
  })

  it('refuses what goes with another kind, a missing type or junction, a layer of another kind and a turned type', async () => {
    expect((await call({ kind: 'plan', type: 'ext', scale: 50, out: 'p.svg' })).text).toMatch(/^type goes with kind type or opening-type/)
    expect((await call({ kind: 'type', scale: 10, out: 't.svg' })).text).toMatch(/needs type/)
    expect((await call({ kind: 'detail', scale: 10, out: 'd.svg' })).text).toMatch(/needs junction/)
    expect((await call({ kind: 'type', type: 'ext', junction: 'eaves', scale: 10, out: 't.svg' })).text).toMatch(/^junction goes with kind detail/)
    expect((await call({ kind: 'opening-type', type: 'WT1', scale: 20, layers: { chains: [{ kind: 'overall', side: 's' }] }, out: 'w.svg' })).text).toMatch(/layers.chains is true or false/)
    expect((await call({ kind: 'type', type: 'ext', scale: 10, layers: { grids: true }, out: 't.svg' })).text).toMatch(/layers has no "grids" for a part of kind type/)
    const turned = await call({ kind: 'type', type: 'ext', scale: 10, turn: 90, out: 't.svg' })
    expect(turned.isError).toBe(true)
    expect(turned.text).toMatch(/A part of kind type stands upright/)
  })
})
