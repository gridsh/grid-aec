/**
 * LVL-54: an inclined lift and a stair-lift, kinds of stated stair, and the plan's lifts: a stack
 * of lift rooms one over the other on floor after floor is one lift, named and counted once.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan, Stair } from '../plan'
import { planStairs } from '../stairs'
import { brokenOnFloor, validatePlan } from '../validate'
import { floorJoins, isWayOut } from '../floorJoins'
import { isLiftKind, liftsOfPlan } from '../lifts'
import { stairSymbol } from '../stairSymbol'
import { flightProfile } from '../stairSection'
import { planSection } from '../section'
import { buildScene } from '../scene3d'
import { planForFloor } from '../floors'
import { limit } from '../tolerances'
import { twoFloorHouse } from '../../test-support/plans'
import { LIFT_BLOCK_FLOORS as FLOORS, liftBlock } from '../../test-support/liftBlock'

describe('a stack of lift rooms is one lift', () => {
  it('six floors of two shafts are two lifts, each named by its rooms and serving all six floors', () => {
    const lifts = liftsOfPlan(liftBlock())
    expect(lifts.map((l) => [l.id, l.name, l.kind, l.floors.length, l.rooms.length])).toEqual([
      ['f0-a', 'Lift A', 'shaft', 6, 6],
      ['f0-b', 'Lift B', 'shaft', 6, 6]
    ])
    expect(lifts[0]!.floors).toEqual(FLOORS)
  })

  it('names a lift by its lowest room when its rooms are named floor by floor', () => {
    const lifts = liftsOfPlan(liftBlock((f, shaft) => `Lift ${shaft} ${f}`))
    expect(lifts.map((l) => l.name)).toEqual(['Lift A f0', 'Lift B f0'])
  })

  it('a lift room joined to none is a lift of one floor', () => {
    const plan = liftBlock()
    const lone = { ...plan, rooms: plan.rooms.filter((r) => !(r.id.endsWith('-b') && r.id !== 'f3-b')) }
    expect(liftsOfPlan(lone).map((l) => [l.id, l.floors])).toEqual([['f0-a', FLOORS], ['f3-b', ['f3']]])
  })
})

/** The two-floor house with one stated stair of the kind given, straight up the hall. */
const house = (kind: Stair['kind'], extra: Partial<Stair> = {}): FloorPlan => ({
  ...twoFloorHouse(),
  stairs: [{ id: 'k', name: 'Hill lift', from: 'ground', to: 'first', width: 1.2, run: [[2, 0.6], [2, 3.4]], ...(kind === undefined ? {} : { kind }), ...extra } as Stair]
})
const laid = (plan: FloorPlan) => planStairs(plan, brokenOnFloor).stairs[0]!

describe('an inclined lift (LVL-54)', () => {
  const plan = house('inclined-lift')

  it('reads the kind, and adds no key to a stair that states none', () => {
    expect(parseFloorPlan(plan).stairs![0]!.kind).toBe('inclined-lift')
    expect(FloorPlanSchema.safeParse({ walls: [], stairs: [{ ...plan.stairs![0]!, kind: 'funicular' }] }).success).toBe(false)
    expect(isLiftKind('inclined-lift')).toBe(true)
    expect(isLiftKind('stair-lift')).toBe(false)
  })

  it('joins its floors as a lift: never a way out', () => {
    const join = floorJoins(plan).joins.find((j) => j.via === 'k')!
    expect(join).toMatchObject({ kind: 'stair', lift: true })
    expect(isWayOut(join)).toBe(false)
    const stair = floorJoins(house(undefined)).joins.find((j) => j.via === 'k')!
    expect('lift' in stair).toBe(false)
    expect(isWayOut(stair)).toBe(true)
  })

  it('is one of the plan\'s lifts, by its own name, between its two floors', () => {
    expect(liftsOfPlan(plan)).toEqual([{ id: 'k', name: 'Hill lift', kind: 'inclined', rooms: [{ floor: 'ground', room: 'hall' }, { floor: 'first', room: 'landing' }], floors: ['ground', 'first'] }])
    expect(liftsOfPlan(house(undefined))).toEqual([])
  })

  it('is never asked about its going, as a stair is', () => {
    const issues = (p: FloorPlan) => validatePlan(p).issues.filter((i) => i.entity === 'stair').map((i) => i.code)
    expect(issues(house('inclined-lift', { risers: 40 }))).toEqual([])
    // A stair is asked about its going (and, since, about the stride its steps take).
    expect(issues(house(undefined, { risers: 40 }))).toContain('stair/going-short')
  })

  it('is drawn as its outline, two rails and its car at its foot, with no treads or walking line', () => {
    const symbol = stairSymbol(laid(plan), 'upper')
    expect(symbol.lines.some((l) => l.kind === 'riser' || l.kind === 'walk')).toBe(false)
    const rails = symbol.lines.filter((l) => l.kind === 'outline' && !l.closed)
    expect(rails.map((l) => l.points.map((p) => p.x.toFixed(2))).sort()).toEqual([['1.55', '1.55'], ['2.45', '2.45']])
    const car = symbol.lines.filter((l) => l.kind === 'outline' && l.closed && l.points.length === 4).find((l) => Math.max(...l.points.map((p) => p.y)) < 2)
    expect(car).toBeDefined()
    expect(Math.min(...car!.points.map((p) => p.y))).toBeCloseTo(0.6, 6)
    expect(symbol.arrow).not.toBeNull()
  })

  it('is cut in a section as a smooth track on its slope, not as steps', () => {
    const stair = laid(plan)
    const profile = flightProfile(stair, stair.flights[0]!)
    expect(profile.smooth).toBe(true)
    expect(profile.topAt(profile.length / 2)).toBeCloseTo((profile.lower + profile.upper) / 2, 9)
    const ring = planSection(plan, { from: { x: 2, y: -1 }, to: { x: 2, y: 9 }, toward: 'right' }).parts.find((p) => p.kind === 'stair')!.rings[0]!
    const steps = (p: FloorPlan) => planSection(p, { from: { x: 2, y: -1 }, to: { x: 2, y: 9 }, toward: 'right' }).parts.find((q) => q.kind === 'stair')!.rings[0]!.length
    // A flight of steps has two corners a tread; the track has a handful.
    expect(ring.length).toBeLessThan(8)
    expect(steps(house(undefined))).toBeGreaterThan(20)
  })

  it('stands on its track in 3D', () => {
    const depths = buildScene(planForFloor(plan, 'ground')).stairs[0]!.blocks.map((b) => b.top - b.bottom)
    expect(Math.max(...depths)).toBeCloseTo(limit('inclinedLiftTrack'), 9)
  })
})

describe('a stair-lift (LVL-54)', () => {
  const plan = house('stair-lift')

  it('is a stair with its rail along one side: treads, walking line and a way out', () => {
    const symbol = stairSymbol(laid(plan), 'upper')
    expect(symbol.lines.some((l) => l.kind === 'walk')).toBe(true)
    expect(symbol.lines.filter((l) => l.kind === 'riser').length).toBeGreaterThan(10)
    expect(symbol.lines.filter((l) => l.kind === 'outline' && !l.closed)).toHaveLength(1)
    expect(isWayOut(floorJoins(plan).joins.find((j) => j.via === 'k')!)).toBe(true)
    expect(liftsOfPlan(plan)).toEqual([])
  })

  it('is asked about its going as a stair is', () => {
    expect(validatePlan(house('stair-lift', { risers: 40 })).issues.filter((i) => i.entity === 'stair').map((i) => i.code)).toEqual(['stair/going-short'])
  })
})
