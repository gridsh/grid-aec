import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { curveFault, curvePointAt, wallCurve } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { surveyPlan } from '../../quantities/survey'

/**
 * CMD-135: a wall's curve changed with grid_change_wall. A reception 6 × 4 m with a straight
 * glass front to the south and an office north of it; a round drum hall; a quarter-round room
 * closed by two radial walls, a door in one of them.
 */

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior', ...extra })

const reception = {
  version: '1',
  units: 'm',
  walls: [
    wall('front', [0, 0], [6, 0]),
    wall('east', [6, 0], [6, 4]),
    wall('mid', [6, 4], [0, 4], { kind: 'interior', thickness: 0.1 }),
    wall('west', [0, 4], [0, 0]),
    wall('office-e', [6, 4], [6, 7]),
    wall('office-n', [6, 7], [0, 7]),
    wall('office-w', [0, 7], [0, 4]),
  ],
  rooms: [
    { id: 'reception', name: 'Reception', boundary: ['front', 'east', 'mid', 'west'], use: 'circulation' },
    { id: 'office', name: 'Office', boundary: ['mid', 'office-e', 'office-n', 'office-w'], use: 'office' },
  ],
  openings: [
    { id: 'glass', wall: 'front', type: 'window', offset: 2, width: 2, sill: 0, height: 2.4 },
    { id: 'd-office', wall: 'mid', type: 'door', offset: 2.5, width: 0.9, sill: 0, height: 2.1 },
  ],
}

const drum = {
  version: '1',
  units: 'm',
  walls: [wall('drum', [5, 0], [5, 0], { arc: { centre: [0, 0], sweep: 360 } })],
  rooms: [{ id: 'hall', name: 'Hall', boundary: ['drum'], use: 'circulation' }],
  openings: [{ id: 'entry', wall: 'drum', type: 'door', offset: 1, width: 1.2, sill: 0, height: 2.4 }],
}

const quarter = {
  version: '1',
  units: 'm',
  walls: [
    wall('r1', [0, 0], [5, 0]),
    wall('curve', [5, 0], [0, 5], { arc: { centre: [0, 0], sweep: 90 } }),
    wall('r2', [0, 5], [0, 0]),
  ],
  rooms: [{ id: 'wedge', name: 'Wedge', boundary: ['r1', 'curve', 'r2'], use: 'office' }],
  openings: [
    { id: 'd-r2', wall: 'r2', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1 },
    { id: 'win', wall: 'curve', type: 'window', offset: 3, width: 1.2, sill: 0.9, height: 1.2 },
  ],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'reception.json': reception, 'drum.json': drum, 'quarter.json': quarter })
})
afterAll(() => b.close())

const written = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const area = (p: FloorPlan, id: string): number => surveyPlan(p).byId.get(id)!.facts.shape!.area
const wallOf = (p: FloorPlan, id: string): FloorPlan['walls'][number] => p.walls.find((w) => w.id === id)!

describe('a straight wall curved with a bulge (CMD-135)', () => {
  it('curves the reception front 1.5 m toward the outside, its ends and its window kept', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'reception.json', wall: 'front', bulge: 1.5, toward: 'outside', out: 'curved.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Wall "front" is curved now: its middle stands 1.50 m off the straight line between its ends, toward the outside.')
    expect(reply.text).toMatch(/"Reception": 22\.33 → 28\.5\d m²/)
    const after = written('curved.json')
    const front = wallOf(after, 'front')
    expect(front.start).toEqual([0, 0])
    expect(front.end).toEqual([6, 0])
    expect(curveFault(front)).toBeNull()
    const curve = wallCurve(front)!
    const middle = curvePointAt(curve, curve.length / 2)
    expect(middle.x).toBeCloseTo(3, 6)
    expect(middle.y).toBeCloseTo(-1.5, 6)
    // The window keeps its middle at the middle of the wall.
    const glass = after.openings.find((o) => o.id === 'glass')!
    expect(glass.offset + glass.width / 2).toBeCloseTo(curve.length / 2, 2)
    // The room grows by the segment between the chord and the curve's inside face.
    const before = parseFloorPlan(reception)
    const inner = curve.radius - 0.1
    const half = Math.asin(3 / inner)
    const segment = inner * inner * (half - Math.sin(half) * Math.cos(half))
    expect(area(after, 'reception') - area(before, 'reception')).toBeCloseTo(segment + 0, 0)
    expect(area(after, 'office')).toBeCloseTo(area(before, 'office'), 6)
  })

  it('makes the curved front straight again with a bulge of 0, the window back where it was', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'curved.json', wall: 'front', bulge: 0, out: 'straight.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Wall "front" is straight now, 6.00 m long between its ends')
    const after = written('straight.json')
    expect(wallOf(after, 'front').arc).toBeUndefined()
    expect(after.openings.find((o) => o.id === 'glass')!.offset).toBeCloseTo(2, 2)
    expect(area(after, 'reception')).toBeCloseTo(area(parseFloorPlan(reception), 'reception'), 3)
  })

  it('curves it again on the side it bulges to when toward is left out', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'curved.json', wall: 'front', bulge: 0.5, out: 'flatter.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('1.50 m before, toward the side it bulged to before')
    const curve = wallCurve(wallOf(written('flatter.json'), 'front'))!
    expect(curvePointAt(curve, curve.length / 2).y).toBeCloseTo(-0.5, 6)
  })

  it('curves the wall between two rooms into the one named', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'reception.json', wall: 'mid', bulge: 1, toward: 'office', out: 'into-office.json' })
    expect(reply.isError, reply.text).toBe(false)
    const after = written('into-office.json')
    const curve = wallCurve(wallOf(after, 'mid'))!
    expect(curvePointAt(curve, curve.length / 2).y).toBeCloseTo(5, 6)
    expect(area(after, 'office')).toBeLessThan(area(parseFloorPlan(reception), 'office'))
    expect(area(after, 'reception')).toBeGreaterThan(area(parseFloorPlan(reception), 'reception'))
  })

  it('refuses in words: no side for a straight wall, a room not along it, outside between two rooms, two changes at once', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ wall: 'front', bulge: 1 }, 'Say which way wall "front" bulges: pass toward, one of the rooms along it ("reception") or outside.'],
      [{ wall: 'front', bulge: 1, toward: 'office' }, 'Room "office" is not along wall "front"'],
      [{ wall: 'mid', bulge: 1, toward: 'outside' }, 'Wall "mid" has rooms on both sides, so neither is the outside'],
      [{ wall: 'front', bulge: 1, thickness: 0.3, toward: 'outside' }, 'Give one of thickness, bulge, radius and offset'],
      [{ wall: 'front' }, 'Give one of thickness, bulge, radius and offset'],
      [{ wall: 'front', radius: 4 }, 'Wall "front" is straight: radius and offset change a curved wall'],
      [{ wall: 'front', bulge: 0 }, 'Wall "front" is straight already'],
    ]
    for (const [args, text] of cases) {
      const reply = await b.call('grid_change_wall', { plan: 'reception.json', ...args, out: 'refused.json' })
      expect(reply.isError, JSON.stringify(args)).toBe(true)
      expect(reply.text).toContain(text)
    }
  })
})

describe('a curved wall moved round its centre (CMD-135)', () => {
  it('makes the drum 2 m bigger, its door kept round its centre', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'drum.json', wall: 'drum', offset: 2, out: 'bigger.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Wall "drum": radius 5.00 → 7.00 m round the same centre')
    const after = written('bigger.json')
    const drumWall = wallOf(after, 'drum')
    expect(drumWall.start).toEqual([7, 0])
    expect(drumWall.end).toEqual([7, 0])
    expect(drumWall.arc).toEqual({ centre: [0, 0], sweep: 360 })
    expect(area(after, 'hall')).toBeCloseTo(Math.PI * 6.9 * 6.9, 0)
    const entry = after.openings.find((o) => o.id === 'entry')!
    expect((entry.offset + 0.6) / 7).toBeCloseTo(1.6 / 5, 3)
  })

  it('gives the wedge a new radius, carrying its radial walls and keeping their door where it was', async () => {
    const reply = await b.call('grid_change_wall', { plan: 'quarter.json', wall: 'curve', radius: 7, out: 'wider.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Walls that end on it were carried along their own lines to meet it')
    const after = written('wider.json')
    expect(wallOf(after, 'curve').start).toEqual([7, 0])
    expect(wallOf(after, 'curve').end).toEqual([0, 7])
    expect(wallOf(after, 'r1').end).toEqual([7, 0])
    expect(wallOf(after, 'r2').start).toEqual([0, 7])
    // The door on r2 stays 4.0 to 3.1 m up, now measured from a start 2 m farther off.
    expect(after.openings.find((o) => o.id === 'd-r2')!.offset).toBeCloseTo(3, 6)
    expect(surveyPlan(after).byId.get('wedge')!.facts.shape!.area).toBeGreaterThan(area(parseFloorPlan(quarter), 'wedge') * 1.8)
    expect(reply.text).toMatch(/"Wedge": 17\.88 → 36\.0\d m²/)
  })

  it('refuses a radius that leaves the curve no inside, or a carried wall no length', async () => {
    const tight = await b.call('grid_change_wall', { plan: 'drum.json', wall: 'drum', radius: 0.08, out: 'refused.json' })
    expect(tight.isError).toBe(true)
    expect(tight.text).toContain('"drum"')
    const short = await b.call('grid_change_wall', { plan: 'quarter.json', wall: 'curve', offset: -5.5, out: 'refused.json' })
    expect(short.isError).toBe(true)
    expect(short.text).not.toMatch(/at .*\.ts/)
  })
})
