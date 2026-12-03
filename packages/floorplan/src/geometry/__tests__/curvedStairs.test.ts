/**
 * LVL-35: a curved or spiral stair, stated by its centre and sweep, laid out as one flight round
 * the centre: radial risers, the going on its walking line, an outline that is a ring's sector,
 * drawn in plan, cut in section and built in 3D. And a going shallower than Grid's own least
 * drawn going questioned, curved or straight.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan, Stair } from '../plan'
import { planStairs } from '../stairs'
import { brokenOnFloor, validatePlan } from '../validate'
import { floorJoins } from '../floorJoins'
import { stairSymbol } from '../stairSymbol'
import { planSection } from '../section'
import { buildScene } from '../scene3d'
import { planForFloor } from '../floors'
import { toIfc } from '../export/ifc'
import { distance } from '../vec2'
import { limit } from '../tolerances'
import { twoFloorHouse } from '../../test-support/plans'

/** The two-floor house (rise 2.95 m, the hall 4 × 4 at the origin) with one stair. */
const house = (stair: Partial<Stair>): FloorPlan => ({
  ...twoFloorHouse(),
  stairs: [{ id: 'sp', from: 'ground', to: 'first', width: 0.9, run: [[3.2, 2], [3.2, 2]], arc: { centre: [2, 2], sweep: 360 }, ...stair } as Stair]
})
const laid = (plan: FloorPlan) => planStairs(plan, brokenOnFloor)
const issues = (plan: FloorPlan) => validatePlan(plan).issues.filter((i) => i.entity === 'stair')

describe('a curved stair in the plan file', () => {
  it('reads its arc, and adds no key to a stair that states none', () => {
    const stair = { id: 'sp', from: 'ground', to: 'first', width: 0.9, run: [[3.2, 2], [3.2, 2]], arc: { centre: [2, 2], sweep: 360 } }
    expect(parseFloorPlan({ walls: [], stairs: [stair] }).stairs).toEqual([stair])
    const straight = { id: stair.id, from: stair.from, to: stair.to, width: stair.width, run: stair.run }
    expect('arc' in parseFloorPlan({ walls: [], stairs: [straight] }).stairs![0]!).toBe(false)
  })

  it('refuses a sweep of 0 or past three turns, and an arc on a walking line of three points', () => {
    const base = { id: 'sp', from: 'ground', to: 'first', width: 0.9, run: [[3.2, 2], [3.2, 2]] }
    for (const bad of [{ arc: { centre: [2, 2], sweep: 0 } }, { arc: { centre: [2, 2], sweep: 1081 } }, { run: [[3.2, 2], [2, 3.2], [0.8, 2]], arc: { centre: [2, 2], sweep: 180 } }]) {
      expect(FloorPlanSchema.safeParse({ walls: [], stairs: [{ ...base, ...bad }] }).success, JSON.stringify(bad)).toBe(false)
    }
  })
})

describe('a spiral stair of a whole turn', () => {
  const plan = house({})
  const [stair] = laid(plan).stairs

  it('climbs from the hall to the landing in one curved flight, its risers worked out on the walking line', () => {
    expect(stair).toBeDefined()
    expect(stair!.lower).toMatchObject({ floor: 'ground', room: 'hall' })
    expect(stair!.upper).toMatchObject({ floor: 'first', room: 'landing' })
    expect(stair!.flights).toHaveLength(1)
    expect(stair!.landings).toHaveLength(0)
    const length = 2 * Math.PI * 1.2
    // The count that brings twice the riser plus the going nearest the stride.
    expect(2 * stair!.riserHeight + stair!.going).toBeCloseTo(limit('stairStepLength'), 1)
    expect(stair!.going).toBeCloseTo(length / (stair!.risers - 1), 9)
  })

  it('draws every riser line square to the walking line, through the centre, as wide as the stair', () => {
    const flight = stair!.flights[0]!
    expect(flight.riserLines).toHaveLength(stair!.risers)
    for (const [a, b] of flight.riserLines) {
      expect(distance(a, b)).toBeCloseTo(0.9, 9)
      // Counter-clockwise, its left looking up is towards the centre.
      expect(distance(a, { x: 2, y: 2 })).toBeCloseTo(0.75, 9)
      expect(distance(b, { x: 2, y: 2 })).toBeCloseTo(1.65, 9)
    }
    expect(flight.curve!.radius).toBeCloseTo(1.2, 9)
    expect(flight.curve!.sweep).toBeCloseTo(2 * Math.PI, 9)
  })

  it('has a whole ring for its outline, and counts its plan area once', () => {
    const outline = stair!.flights[0]!.outline
    for (const p of outline) expect([0.75, 1.65].some((r) => Math.abs(distance(p, { x: 2, y: 2 }) - r) < 1e-9)).toBe(true)
    expect(stair!.footprint).toBeCloseTo(2 * Math.PI * 1.2 * 0.9, 9)
  })

  it('joins the two floors for the way-out check, and leaves the plan with no stair issue', () => {
    expect(floorJoins(plan).joins.some((j) => j.kind === 'stair' && j.via === 'sp')).toBe(true)
    expect(issues(plan)).toEqual([])
  })

  it('is cut on its lower floor across the tread the plan cut falls on, the treads above dashed', () => {
    const symbol = stairSymbol(stair!, 'lower')
    expect(symbol.cut).not.toBeNull()
    const risers = symbol.lines.filter((l) => l.kind === 'riser')
    const above = Math.floor(limit('planCutHeight') / stair!.riserHeight - 1)
    expect(risers.filter((l) => !l.above).length).toBe(above + 1)
    expect(risers.filter((l) => l.above).length).toBe(stair!.risers - above - 1)
    // The arrow points up the stair at its head, a size to read.
    expect(symbol.arrow).not.toBeNull()
    expect(distance(symbol.arrow![0]!, symbol.arrow![1]!)).toBeGreaterThan(0.1)
    expect(stairSymbol(stair!, 'upper').cut).toBeNull()
  })

  it('is built in 3D as one wedge a tread, each a riser higher', () => {
    const scene = buildScene(planForFloor(plan, 'ground'))
    const blocks = scene.stairs.find((s) => s.id === 'sp')!.blocks
    expect(blocks).toHaveLength(stair!.risers - 1)
    blocks.forEach((block, k) => expect(block.top).toBeCloseTo((k + 1) * stair!.riserHeight, 9))
  })

  it('is cut in a section through its centre on both sides, tread by tread at rising heights', () => {
    const section = planSection(plan, { from: { x: 2, y: -1 }, to: { x: 2, y: 9 }, toward: 'right' })
    const part = section.parts.find((p) => p.kind === 'stair' && p.id === 'sp')!
    expect(part.rings.length).toBeGreaterThanOrEqual(2)
    const tops = part.rings.map((ring) => Math.max(...ring.map((p) => p.y)))
    expect(new Set(tops.map((t) => t.toFixed(3))).size).toBeGreaterThanOrEqual(2)
  })

  it('is a spiral stair in the IFC export', () => {
    expect(toIfc(plan)).toContain('.SPIRAL_STAIR.')
  })
})

describe('a quarter-turn curved stair', () => {
  // Round the hall's corner (0.5, 0.5): its foot east of it, its head north, clockwise down from first.
  const plan = house({ from: 'first', to: 'ground', run: [[0.5, 3], [3, 0.5]], arc: { centre: [0.5, 0.5], sweep: -90 } })
  const [stair] = laid(plan).stairs

  it('runs up from its lower end whichever floor it is stated from, turning the other way', () => {
    expect(stair!.lower).toMatchObject({ floor: 'ground', room: 'hall' })
    expect(stair!.line[0]!.x).toBeCloseTo(3, 9)
    expect(stair!.line[stair!.line.length - 1]!.y).toBeCloseTo(3, 9)
    expect(stair!.flights[0]!.curve!.sweep).toBeCloseTo(Math.PI / 2, 9)
    expect(stair!.going).toBeCloseTo((2.5 * Math.PI) / 2 / (stair!.risers - 1), 9)
    expect(toIfc(plan)).toContain('.CURVED_RUN_STAIR.')
  })
})

describe('a curved stair Grid cannot lay out', () => {
  it('leaves out one whose head is off its arc, saying where the sweep takes it', () => {
    const plan = house({ run: [[3.2, 2], [2, 3.5]], arc: { centre: [2, 2], sweep: 90 } })
    expect(laid(plan).stairs).toEqual([])
    const [issue] = issues(plan)
    expect(issue).toMatchObject({ code: 'stair/arc-ends-apart', severity: 'error' })
    expect(issue!.message).toContain('(2.000, 3.200)')
  })

  it('leaves out one that curves tighter than half its width', () => {
    const plan = house({ run: [[2.4, 2], [2.4, 2]] })
    expect(laid(plan).stairs).toEqual([])
    expect(issues(plan)[0]).toMatchObject({ code: 'stair/arc-too-tight', severity: 'error' })
  })
})

describe('a going shallower than Grid draws a stair with (LVL-35)', () => {
  it('questions a ladder drawn as a stair, 5 cm treads up a straight run', () => {
    const plan: FloorPlan = { ...twoFloorHouse(), stairs: [{ id: 'ladder', from: 'ground', to: 'first', width: 0.5, run: [[0.6, 0.6], [0.6, 1.6]], risers: 21 }] }
    expect(laid(plan).stairs).toHaveLength(1)
    const [issue] = issues(plan)
    expect(issue).toMatchObject({ code: 'stair/going-short', severity: 'warning' })
    expect(issue!.message).toContain('0.05 m')
    expect(issue!.message).toContain('ladder or an escalator')
  })

  it('questions a spiral stated with too many risers, and not one Grid lays out itself', () => {
    // Sixty risers is also far from the stride (LVL-48).
    expect(issues(house({ risers: 60 })).map((i) => i.code)).toEqual(['stair/going-short', 'stair/steps-off-stride'])
    expect(issues(house({}))).toEqual([])
  })
})

describe('a ladder and an escalator (LVL-35)', () => {
  const straight = (kind: Stair['kind'], run: [number, number][]): FloorPlan => ({ ...twoFloorHouse(), stairs: [{ id: 'k', from: 'ground', to: 'first', width: 0.6, run, risers: 13, ...(kind === undefined ? {} : { kind }) }] })
  const ladder = straight('ladder', [[0.6, 0.6], [0.6, 1.2]])
  const escalator = straight('escalator', [[2, 0.6], [2, 3.4]])

  it('reads the kind, and lays each out as a stair is, joining its floors', () => {
    expect(parseFloorPlan(ladder).stairs![0]!.kind).toBe('ladder')
    expect(FloorPlanSchema.safeParse({ walls: [], stairs: [{ ...ladder.stairs![0]!, kind: 'pole' }] }).success).toBe(false)
    for (const plan of [ladder, escalator]) {
      const [stair] = laid(plan).stairs
      expect(stair!.kind).toBe(plan.stairs![0]!.kind)
      expect(floorJoins(plan).joins.some((j) => j.via === 'k')).toBe(true)
    }
  })

  it('asks a stair about its 5 cm going, and never a ladder', () => {
    expect(issues(straight(undefined, [[0.6, 0.6], [0.6, 1.2]])).map((i) => i.code)).toContain('stair/going-short')
    expect(issues(ladder)).toEqual([])
  })

  it('draws a ladder with no walking line, and an escalator between two handrails', () => {
    const rungs = stairSymbol(laid(ladder).stairs[0]!, 'upper')
    expect(rungs.lines.some((l) => l.kind === 'walk')).toBe(false)
    expect(rungs.lines.filter((l) => l.kind === 'riser')).toHaveLength(13)
    expect(rungs.arrow).not.toBeNull()
    const steps = stairSymbol(laid(escalator).stairs[0]!, 'upper')
    const rails = steps.lines.filter((l) => l.kind === 'outline' && !l.closed)
    expect(rails.map((l) => l.points.map((p) => p.x.toFixed(3)))).toEqual([['1.775', '1.775'], ['2.225', '2.225']])
  })

  it('builds a ladder\'s rungs as bars and an escalator\'s steps on its truss in 3D, a stair\'s solid to the floor', () => {
    const bottoms = (plan: FloorPlan) => buildScene(planForFloor(plan, 'ground')).stairs[0]!.blocks.map((b) => b.top - b.bottom)
    for (const depth of bottoms(ladder)) expect(depth).toBeCloseTo(limit('ladderRung'), 9)
    expect(Math.max(...bottoms(escalator))).toBeCloseTo(limit('escalatorTruss'), 9)
    const tall = bottoms(straight(undefined, [[2, 0.6], [2, 3.4]]))
    expect(tall[tall.length - 1]).toBeGreaterThan(limit('escalatorTruss'))
  })

  it('draws an escalator\'s truss deeper than a stair\'s waist in a section', () => {
    // The area of the flight's cut: the deeper what it stands on, the more.
    const depth = (plan: FloorPlan): number => {
      const ring = planSection(plan, { from: { x: 2, y: -1 }, to: { x: 2, y: 9 }, toward: 'right' }).parts.find((p) => p.kind === 'stair')!.rings[0]!
      return Math.abs(ring.reduce((sum, p, i) => sum + p.x * ring[(i + 1) % ring.length]!.y - ring[(i + 1) % ring.length]!.x * p.y, 0)) / 2
    }
    expect(depth(escalator)).toBeGreaterThan(depth(straight(undefined, [[2, 0.6], [2, 3.4]])))
  })
})
