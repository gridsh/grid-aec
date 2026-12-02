/**
 * WRT-114: a curved or helical ramp by its centre, its inner and outer radius, its sweep or turns
 * and its hand, read as one arc and drawn as two arcs with its middle line and its up arrow, its
 * turns over or under a floor's own dashed, and a warning when its width crosses its centre.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { parkingIssues, planRamps, rampArcsOn, rampCircle } from '../../geometry/parking'
import { buildFloorPlan } from '../../geometry/floorplan'
import { planForFloor } from '../../geometry/floors'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const PARK = [
  'walls outside 0.3 inside 0.2 height 3',
  'floor b1 "Basement" level -3 height 3',
  'room deck "Deck" parking 30 x 20 at 0,0',
  'room spiral "Spiral" parking 24 x 24 east of deck',
  'door d0 between deck and spiral, centred, 6 wide',
  'floor g "Ground" level 0 height 3',
  'room deck "Deck" parking 30 x 20 at 0,0',
  'room spiral "Spiral" parking 24 x 24 east of deck',
  'door d1 between deck and spiral, centred, 6 wide',
]
const write = (...lines: string[]): ReturnType<typeof compileRoomsText> => compileRoomsText([...PARK, ...lines].join('\n'))
const drawn = (plan: FloorPlan, floor: string) => buildFloorPlan(planForFloor(plan, floor))
const planOf = (...lines: string[]): FloorPlan => {
  const result = write(...lines)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

describe('a curved ramp in rooms text', () => {
  it('writes a ramp by its centre, its two radii and its sweep: 4 m wide, three quarters of a turn, measured along its arc', () => {
    const plan = planOf('ramp c from b1 to g, curved centre 42,10 radius 6 to 10, sweep 270, clockwise')
    const ramp = plan.ramps![0]!
    expect(ramp.width).toBe(4)
    const layout = planRamps(plan).ramps[0]!
    expect(layout.curve).not.toBeNull()
    expect(layout.curve!.centre.x).toBeCloseTo(42, 6)
    expect(layout.curve!.centre.y).toBeCloseTo(10, 6)
    expect(layout.curve!.radius).toBeCloseTo(8, 6)
    // Clockwise going up, three quarters of a turn, from the south of its circle.
    expect(layout.curve!.sweep).toBeCloseTo(-1.5 * Math.PI, 6)
    expect(layout.length).toBeCloseTo(8 * 1.5 * Math.PI, 6)
    expect(layout.slope).toBeCloseTo((layout.rise / (12 * Math.PI)) * 100, 6)
  })

  it('reads a short sweep as an arc too, and writes it back as words that give the same ramp', () => {
    const plan = planOf('ramp c from b1 to g, curved centre 42,10 radius 6 to 10, sweep 30')
    expect(plan.ramps![0]!.run).toHaveLength(4)
    expect(planRamps(plan).ramps[0]!.curve).not.toBeNull()
    const text = readRoomsText(plan).text
    expect(text).toMatch(/^ramp c from b1 to g, 4 wide, helix at 42,10 radius 8 sweep 30 starts south$/m)
    const again = compileRoomsText(text)
    expect(again.problems).toEqual([])
    expect(parseFloorPlan(again.plan).ramps).toEqual(plan.ramps)
  })

  it('refuses radii the wrong way round, a sweep of nothing and a width the radii do not give', () => {
    const cases: Array<[string, RegExp]> = [
      ['ramp c from b1 to g, curved centre 42,10 radius 10 to 6', /the outer larger: not 10 to 6/],
      ['ramp c from b1 to g, curved centre 42,10 radius 6 to 10, sweep 0', /'sweep' takes how far the ramp turns/],
      ['ramp c from b1 to g, 3 wide, curved centre 42,10 radius 6 to 10', /makes it 4 m wide/],
      ['ramp c from b1 to g, curved centre 42,10 radius 6 to 10, sweep 90, turns 1', /its turns or its sweep/],
    ]
    for (const [line, message] of cases) {
      const result = write(line)
      expect(result.problems.map((p) => p.code)).toEqual(['rooms/ramp'])
      expect(result.problems[0]!.message).toMatch(message)
    }
  })
})

describe('a curved ramp on the drawing', () => {
  it('reads a helix of two turns as one arc and draws its lower floor\'s turn solid and the other dashed', () => {
    const plan = planOf('ramp h from b1 to g, 3.5 wide, helix at 42,10 radius 7 turns 2')
    const layout = planRamps(plan).ramps[0]!
    expect(layout.curve!.sweep).toBeCloseTo(4 * Math.PI, 6)
    const lower = drawn(plan, 'b1').ramps![0]!
    expect(lower.curve).toBeDefined()
    expect(lower.curve!.inner).toBeCloseTo(7 - 1.75, 6)
    expect(lower.curve!.outer).toBeCloseTo(7 + 1.75, 6)
    const solid = (arcs: readonly { sweep: number; dashed: boolean }[], dashed: boolean): number => arcs.filter((a) => a.dashed === dashed).reduce((s, a) => s + Math.abs(a.sweep), 0)
    expect(solid(lower.curve!.arcs, false)).toBeCloseTo(2 * Math.PI, 6)
    expect(solid(lower.curve!.arcs, true)).toBeCloseTo(2 * Math.PI, 6)
    // The lower floor's solid turn is the first from its lower end.
    expect(lower.curve!.arcs[0]!.dashed).toBe(false)
    const upper = drawn(plan, 'g').ramps![0]!
    expect(upper.curve!.arcs[0]!.dashed).toBe(true)
    expect(upper.curve!.arcs[upper.curve!.arcs.length - 1]!.dashed).toBe(false)
    // Every arc is at most half a turn, so a path draws it with one arc command.
    for (const arc of [...lower.curve!.arcs, ...upper.curve!.arcs]) expect(Math.abs(arc.sweep)).toBeLessThanOrEqual(Math.PI + 1e-9)
    // The arrow's tip is the upper end, on the middle line's circle.
    const tip = lower.arrow![0]!
    expect(Math.hypot(tip.x - 42, tip.y - 10)).toBeCloseTo(7, 6)
  })

  it('reads no arc in a middle line that is not on one circle, or of three points', () => {
    const p = (x: number, y: number) => ({ x, y })
    expect(rampCircle([p(0, 0), p(10, 0), p(10, 10), p(0, 10)])).toBeNull()
    const on = (deg: number) => p(10 * Math.cos((deg * Math.PI) / 180), 10 * Math.sin((deg * Math.PI) / 180))
    expect(rampCircle([on(0), on(10), on(20)])).toBeNull()
    expect(rampCircle([on(0), on(10), on(20), on(30)])).not.toBeNull()
    // On one circle but at unequal steps, or turning a quarter at each point: not a curve.
    expect(rampCircle([on(0), on(10), on(20), on(35)])).toBeNull()
    expect(rampCircle([on(0), on(90), on(180), on(270)])).toBeNull()
  })

  it('cuts a one-turn curve into half turns, all solid where no floor is said', () => {
    const arcs = rampArcsOn({ centre: { x: 0, y: 0 }, radius: 5, start: 0, sweep: 2 * Math.PI }, null)
    expect(arcs).toHaveLength(2)
    expect(arcs.every((a) => !a.dashed)).toBe(true)
  })

  it('warns of a curved ramp whose width crosses its own centre, and draws it to the centre', () => {
    const run = Array.from({ length: 13 }, (_, k) => [42 + 1.5 * Math.cos((k * Math.PI) / 12), 10 + 1.5 * Math.sin((k * Math.PI) / 12)])
    const plan = planOf(`raw ramp {"id": "tight", "from": "b1", "to": "g", "width": 4, "run": ${JSON.stringify(run)}}`)
    const issues = parkingIssues(plan).filter((i) => i.code === 'plan/ramp-past-centre')
    expect(issues).toHaveLength(1)
    expect(issues[0]!.severity).toBe('warning')
    expect(issues[0]!.message).toContain('would cross its own centre')
    expect(drawn(plan, 'b1').ramps![0]!.curve!.inner).toBe(0)
  })
})
