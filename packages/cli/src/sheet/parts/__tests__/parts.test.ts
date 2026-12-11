/**
 * SHT-79: a drawing part holds its drawing and nothing round it, in millimetres from 0,0, with the
 * transform from plan metres that its anchors state; the frame `floors` makes floors register, the
 * plot never sets the frame, and each layer adds only its own elements.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { gunzipSync } from 'zlib'
import { describe, expect, it } from 'vitest'
import { computeBounds } from '@ongrid/floorplan/geometry'
import { allElements, readSvg } from '@ongrid/viewer/src/picture/reference/svgRead'
import { drawPart } from '../../../api'
import { readInMemory } from '../../../api/read'
import { revisionOfText } from '../../../edit/revision'
import { VECTOR_TAGS } from '../../vector'
import { LAYER_CLASS, type Part, type PartRequest, type PlanAnchors, type PlanLayers } from '..'
import { apply, partSize, planToPart } from '../transform'

const repo = resolve(__dirname, '../../../../../..')
const houseText = readFileSync(resolve(repo, 'docs/samples/house.json'), 'utf8')

function lab(name: string): string {
  for (const line of gunzipSync(readFileSync(resolve(repo, 'scoreboard/data/lab-plans.ndjson.gz'))).toString('utf8').split('\n')) {
    if (!line) continue
    const row = JSON.parse(line) as { name: string; text: string }
    if (row.name === name) return row.text
  }
  throw new Error(`${name} is missing from the scoreboard data`)
}

/** A part drawn, or the test fails with the refusal. */
function part(text: string, request: PartRequest): Part {
  const drawn = drawPart(text, request)
  if (!drawn.ok) throw new Error(JSON.stringify(drawn.error))
  return drawn
}

/** How many elements carry each class. */
function classes(svg: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const match of svg.matchAll(/ class="([^"]+)"/g)) counts.set(match[1]!, (counts.get(match[1]!) ?? 0) + 1)
  return counts
}

/** The house with two pieces of furniture in its living room and a structural grid over both floors. */
function furnishedHouse(): string {
  const plan = JSON.parse(houseText) as Record<string, unknown>
  return JSON.stringify({
    ...plan,
    items: [
      { id: 'sofa-1', kind: 'sofa', at: [2.2, 1.4], size: [2, 0.9], height: 0.8, floor: 'ground' },
      { id: 'sofa-2', kind: 'sofa', at: [2.2, 3.2], size: [2, 0.9], height: 0.8, floor: 'ground' },
    ],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4, 4] }, y: { spacing: [4.2, 4.2] } }],
  })
}

describe('the transform from plan metres to part millimetres', () => {
  // A 9 × 14 m frame from 0,0 at 1:50: a metre is 20 mm.
  const frame = computeBounds([{ x: 0, y: 0 }, { x: 9, y: 14 }])

  it('makes a 9 × 14 m frame at 1:50 a 180 × 280 mm part, and 280 × 180 mm turned 90', () => {
    expect(partSize(frame, 50, 0)).toEqual({ width: 180, height: 280 })
    expect(partSize(frame, 50, 90)).toEqual({ width: 280, height: 180 })
    expect(partSize(frame, 50, 180)).toEqual({ width: 180, height: 280 })
    expect(partSize(frame, 50, 270)).toEqual({ width: 280, height: 180 })
  })

  it('puts the plan point (1, 2) at (20, 240) mm unturned and at (40, 20) mm turned 90', () => {
    // Unturned: x is 1 m from the frame's west edge, 20 mm; the paper's y runs down from the
    // frame's top, y = 14 m, so y = 2 m is 12 m down, 240 mm.
    expect(apply(planToPart(frame, 50, 0), { x: 1, y: 2 })).toEqual({ x: 20, y: 240 })
    // Turned 90 clockwise: the plan's west edge is the paper's top and its south edge the paper's
    // left. x on the paper is how far north of the south edge, 2 m, 40 mm; y on the paper is how
    // far east of the west edge, 1 m, 20 mm.
    expect(apply(planToPart(frame, 50, 90), { x: 1, y: 2 })).toEqual({ x: 40, y: 20 })
    // Half round: the north-east corner is the top-left, so (1, 2) is 8 m from the east edge and 2 m above the south.
    expect(apply(planToPart(frame, 50, 180), { x: 1, y: 2 })).toEqual({ x: 160, y: 40 })
    // Three quarters: the plan's north edge is the paper's left and its east edge the top.
    expect(apply(planToPart(frame, 50, 270), { x: 1, y: 2 })).toEqual({ x: 240, y: 160 })
  })
})

describe('a plan part', () => {
  it('is the drawing alone in millimetres from 0,0, black and white, in the vector tags, stamped with the plan it was drawn from', () => {
    const drawn = part(houseText, { kind: 'plan', floor: 'ground', scale: 50 })
    const root = readSvg(drawn.svg)
    expect(root.tag).toBe('svg')
    const { width, height } = drawn.anchors.size
    expect(root.attrs).toMatchObject({ width: `${width}mm`, height: `${height}mm`, viewBox: `0 0 ${width} ${height}` })
    const group = root.children[0]!
    expect(group.attrs).toMatchObject({ 'data-grid-part': 'plan:ground', 'data-grid-plan': revisionOfText(houseText), 'data-grid-scale': '50' })
    const every = allElements(root)
    expect(new Set(every.map((e) => e.tag)).size).toBeGreaterThan(2)
    for (const e of every) expect(VECTOR_TAGS as readonly string[]).toContain(e.tag)
    // No title, scale bar, north point, key or plot: nothing but the plan's own parts (a "frame" part is a window's).
    for (const e of every) expect(['title', 'scale-bar', 'north-arrow', 'north-arrow-turned', 'site', 'context', 'key', 'notes']).not.toContain(e.attrs['data-part'])
    const paints = new Set(every.flatMap((e) => [e.attrs['fill'], e.attrs['stroke']]).filter((paint): paint is string => paint !== undefined))
    for (const paint of paints) expect(['none', '#000000', '#ffffff'], paint).toContain(paint.toLowerCase())
    expect(drawn.anchors).toMatchObject({ part: 'plan:ground', plan: revisionOfText(houseText), scale: 50, turn: 0 })
    // The plan's own corner is where the transform puts it: walls are drawn up to the frame.
    const [a, b, c, d, e, f] = drawn.anchors.transform
    expect([a, b, c, d]).toEqual([20, 0, 0, -20])
    expect(e).toBeCloseTo(-drawn.anchors.frame.minX * 20, 6)
    expect(f).toBeCloseTo(drawn.anchors.frame.maxY * 20, 6)
  })

  it('gives the same bytes for the same request', () => {
    const request: PartRequest = { kind: 'plan', floor: 'first', scale: 75, turn: 90, layers: { grids: true, chains: [{ kind: 'overall', side: 's' }, { kind: 'openings', side: 'w' }], levels: 'room' } }
    const once = part(furnishedHouse(), request)
    const again = part(furnishedHouse(), request)
    expect(again.svg).toBe(once.svg)
    expect(JSON.stringify(again.anchors)).toBe(JSON.stringify(once.anchors))
  })

  it('frames every floor at once with frame floors, so a wall corner both floors share falls at the same millimetre in both parts', () => {
    const plan = readInMemory(houseText).plan
    const corners = (floor: string): Set<string> => new Set(plan.walls.filter((wall) => (wall.floor ?? 'ground') === floor).flatMap((wall) => [wall.start, wall.end]).map(([x, y]) => `${x},${y}`))
    const ground = corners('ground')
    const shared = [...corners('first')].filter((key) => ground.has(key))
    expect(shared.length).toBeGreaterThan(3)
    for (const turn of [0, 90] as const) {
      const parts = (['ground', 'first'] as const).map((floor) => part(houseText, { kind: 'plan', floor, scale: 50, turn }).anchors)
      expect(parts[0]!.size).toEqual(parts[1]!.size)
      for (const key of shared) {
        const [x, y] = key.split(',').map(Number) as [number, number]
        const [p, q] = parts.map((anchors) => {
          const [a, b, c, d, e, f] = anchors.transform
          return { x: a * x + c * y + e, y: b * x + d * y + f }
        }) as [{ x: number; y: number }, { x: number; y: number }]
        expect(Math.abs(p.x - q.x), key).toBeLessThan(0.01)
        expect(Math.abs(p.y - q.y), key).toBeLessThan(0.01)
      }
    }
  })

  it('turns: 90 swaps the size and keeps the drawing the same, and north turns with it', () => {
    const site = lab('G/scenarios/s01b-site-fields.json')
    const flat = part(site, { kind: 'plan', scale: 100, frame: 'building', layers: { names: false } })
    const turned = part(site, { kind: 'plan', scale: 100, frame: 'building', turn: 90, layers: { names: false } })
    expect(turned.anchors.size.width).toBeCloseTo(flat.anchors.size.height, 6)
    expect(turned.anchors.size.height).toBeCloseTo(flat.anchors.size.width, 6)
    expect(turned.anchors.north).not.toBeNull()
    expect(turned.anchors.north).toBeCloseTo(((flat.anchors.north ?? 0) + 90) % 360, 6)
  })

  it('never takes the plot into the building frame: the walls\' box and the widest layer outside it', () => {
    const text = lab('G/scenarios/s01b-site-fields.json')
    const plan = readInMemory(text).plan
    const half = Math.max(...plan.walls.map((wall) => wall.thickness)) / 2
    const walls = {
      minX: Math.min(...plan.walls.flatMap((wall) => [wall.start[0], wall.end[0]])) - half,
      minY: Math.min(...plan.walls.flatMap((wall) => [wall.start[1], wall.end[1]])) - half,
      maxX: Math.max(...plan.walls.flatMap((wall) => [wall.start[0], wall.end[0]])) + half,
      maxY: Math.max(...plan.walls.flatMap((wall) => [wall.start[1], wall.end[1]])) + half,
    }
    const plot = plan.site?.boundary ?? []
    expect(plot.length).toBeGreaterThan(2)
    // The pens round the walls: a few millimetres at 1:100.
    const pen = 0.05
    const plain = part(text, { kind: 'plan', scale: 100, frame: 'building' }).anchors.frame
    expect(plain.minX).toBeGreaterThanOrEqual(walls.minX - pen)
    expect(plain.minY).toBeGreaterThanOrEqual(walls.minY - pen)
    expect(plain.maxX).toBeLessThanOrEqual(walls.maxX + pen)
    expect(plain.maxY).toBeLessThanOrEqual(walls.maxY + pen)
    // Each overall chain round it: the frame grows by the chain's depth outside the walls, no more.
    const chained = part(text, { kind: 'plan', scale: 100, frame: 'building', layers: { chains: (['n', 'e', 's', 'w'] as const).map((side) => ({ kind: 'overall', side })) } })
    const [a, , , d, e, f] = chained.anchors.transform
    const figures = ((chained.anchors.anchors as PlanAnchors).chains ?? []).flatMap((chain) => chain.figures.map((figure) => ({ x: (figure.at.x - e) / a, y: (figure.at.y - f) / d })))
    expect(figures).toHaveLength(4)
    // The widest layer outside: the furthest figure from the walls' box, and a line of text past it.
    const text3 = 0.4
    const widest = Math.max(...figures.map((p) => Math.max(walls.minX - p.x, p.x - walls.maxX, walls.minY - p.y, p.y - walls.maxY))) + text3
    const frame = chained.anchors.frame
    expect(frame.minX).toBeGreaterThanOrEqual(walls.minX - widest)
    expect(frame.maxX).toBeLessThanOrEqual(walls.maxX + widest)
    expect(frame.minY).toBeGreaterThanOrEqual(walls.minY - widest)
    expect(frame.maxY).toBeLessThanOrEqual(walls.maxY + widest)
    // The plot is far larger and never reached.
    expect(Math.min(...plot.map(([x]) => x))).toBeLessThan(frame.minX - 1)
    expect(Math.max(...plot.map(([, y]) => y))).toBeGreaterThan(frame.maxY + 1)
    expect(part(text, { kind: 'plan', scale: 100, frame: 'floors' }).anchors.frame).toEqual(plain)
  })
})

describe('the layers of a plan part', () => {
  const BASE = new Set<string>([LAYER_CLASS.walls, LAYER_CLASS.openings, LAYER_CLASS.swings])
  const OFF: PlanLayers = { names: false, furniture: false }
  const plan = furnishedHouse()
  const draw = (layers: PlanLayers): Map<string, number> => classes(part(plan, { kind: 'plan', floor: 'ground', scale: 50, layers }).svg)
  const off = draw(OFF)

  it('draws walls, openings and swings only with every layer off', () => {
    expect([...off.keys()].sort()).toEqual([...BASE].sort())
    for (const kind of BASE) expect(off.get(kind)).toBeGreaterThan(0)
  })

  const ONE: readonly [string, PlanLayers, readonly string[]][] = [
    ['names', { names: true }, [LAYER_CLASS.names]],
    ['areas', { areas: true }, [LAYER_CLASS.areas]],
    ['levels by floor', { levels: 'floor' }, [LAYER_CLASS.levels]],
    ['levels by room', { levels: 'room' }, [LAYER_CLASS.levels]],
    ['opening tags', { openingTags: true }, [LAYER_CLASS.openingTags]],
    ['wall tags', { wallTags: true }, [LAYER_CLASS.wallTags]],
    ['room numbers', { roomNumbers: true }, [LAYER_CLASS.roomNumbers]],
    ['grids', { grids: true }, [LAYER_CLASS.grids]],
    ['chains', { chains: [{ kind: 'overall', side: 's' }, { kind: 'openings', side: 'n' }, { kind: 'grids', side: 'w' }] }, [LAYER_CLASS.chains]],
    ['sections', { sections: { A: 'A-301' } }, [LAYER_CLASS.sections]],
    ['furniture', { furniture: true }, [LAYER_CLASS.furniture]],
    ['furniture numbers', { furniture: true, furnitureNumbers: true }, [LAYER_CLASS.furniture, LAYER_CLASS.furnitureNumbers]],
  ]
  for (const [name, layers, own] of ONE) {
    it(`adds only its own elements with ${name} on`, () => {
      const on = draw({ ...OFF, ...layers })
      for (const kind of on.keys()) expect([...BASE, ...own], kind).toContain(kind)
      for (const kind of own) expect(on.get(kind) ?? 0, kind).toBeGreaterThan(0)
      for (const kind of BASE) expect(on.get(kind), kind).toBe(off.get(kind))
    })
  }

  it('levels by floor writes one level, by room one for each room', () => {
    expect(draw({ ...OFF, levels: 'floor' }).get(LAYER_CLASS.levels)).toBe(1)
    expect(draw({ ...OFF, levels: 'room' }).get(LAYER_CLASS.levels)).toBeGreaterThan(1)
  })

  it('anchors each layer it draws', () => {
    const drawn = part(plan, { kind: 'plan', floor: 'ground', scale: 50, layers: { grids: true, chains: [{ kind: 'overall', side: 's' }], sections: { A: 'A-301' }, levels: 'room', furnitureNumbers: true } })
    const anchors = drawn.anchors.anchors as PlanAnchors
    expect(anchors.rooms.map((room) => room.id)).toContain('living')
    for (const room of anchors.rooms) expect(room.area).toBeGreaterThan(0)
    expect(anchors.openings.length).toBeGreaterThan(0)
    for (const opening of anchors.openings) expect(opening.box.width + opening.box.height).toBeGreaterThan(0)
    expect(anchors.grids?.map((line) => line.name).sort()).toEqual(['1', '2', '3', 'A', 'B', 'C'])
    for (const line of anchors.grids ?? []) expect(line.bubbles.length).toBeGreaterThan(0)
    expect(anchors.chains).toHaveLength(1)
    expect(anchors.chains?.[0]?.figures.length).toBeGreaterThan(0)
    expect(anchors.sections?.find((section) => section.name === 'A')?.sheet).toBe('A-301')
    expect(drawn.svg).toContain('>A-301<')
    expect(anchors.levels?.length).toBeGreaterThan(1)
    expect(anchors.furniture?.map((item) => item.number)).toEqual([1, 1])
    // Every anchor lies on the part.
    const { width, height } = drawn.anchors.size
    for (const room of anchors.rooms) {
      expect(room.label.x).toBeGreaterThanOrEqual(0)
      expect(room.label.x).toBeLessThanOrEqual(width)
      expect(room.label.y).toBeGreaterThanOrEqual(0)
      expect(room.label.y).toBeLessThanOrEqual(height)
    }
  })

  it('refuses a scale, a turn or a floor it cannot draw, in one line', () => {
    for (const request of [
      { kind: 'plan', scale: 0 },
      { kind: 'plan', scale: 1001 },
      { kind: 'plan', scale: 12.5 },
      { kind: 'plan', scale: 50, turn: 45 },
      { kind: 'plan', scale: 50, floor: 'attic' },
      { kind: 'section', scale: 50 },
    ]) {
      const drawn = drawPart(houseText, request as PartRequest)
      expect(drawn.ok, JSON.stringify(request)).toBe(false)
    }
    // Any whole number from 1 to 1000 draws, with no pixel cap.
    expect(part(houseText, { kind: 'plan', scale: 1 }).anchors.size.width).toBeGreaterThan(8000)
    expect(part(houseText, { kind: 'plan', scale: 1000 }).anchors.size.width).toBeLessThan(10)
  })
})
