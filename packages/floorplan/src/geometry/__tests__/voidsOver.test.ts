/**
 * VEW-124: the space over a room that rises through the voids over it, and the rooflights over it.
 */
import { describe, expect, it } from 'vitest'
import { atriumBuilding } from '../../test-support/atrium'
import { edit } from '../../test-support/plans'
import { planForFloor } from '../floors'
import { multiArea } from '../polygons'
import { sceneInterior } from '../interior'
import { buildScene } from '../scene3d'
import { openOver, openOverhead, rooflightsOver, seesOverhead } from '../voidsOver'

describe('the space over a room under voids', () => {
  const plan = atriumBuilding()

  it('rises through the voids one over the other to the top floor\'s ceiling', () => {
    const space = openOver(plan, 'hall')!
    expect(space.isVoid).toBe(false)
    expect(space.through).toEqual([{ floor: 'first', room: 'first-void' }, { floor: 'second', room: 'second-void' }])
    expect(space.floors).toEqual(['ground', 'first', 'second'])
    expect(space.top).toBe('second')
    expect(space.floorLevel).toBeCloseTo(0, 6)
    expect(space.topLevel).toBeCloseTo(8.6, 6)
    // Open over the void's footprint, which is the hall's.
    expect(multiArea(space.open)).toBeGreaterThan(30)
    expect(multiArea(space.shaft)).toBeGreaterThan(30)
  })

  it('stops under the first floor with no void over it', () => {
    const lower = edit(plan, (p) => {
      p.rooms = p.rooms.map((r) => (r.id === 'second-void' ? { ...r, void: false } : r))
    })
    const space = openOver(lower, 'hall')!
    expect(space.through.map((v) => v.room)).toEqual(['first-void'])
    expect(space.top).toBe('first')
    expect(space.topLevel).toBeCloseTo(5.65, 6)
  })

  it('is none for a room with no void over it', () => {
    expect(openOver(plan, 'office')).toBeNull()
    expect(openOver(plan, 'first-gallery')).toBeNull()
    expect(openOverhead(plan, 'office')).toEqual([])
  })

  it('takes a void room itself, rising through the void over it', () => {
    const space = openOver(plan, 'first-void')!
    expect(space.isVoid).toBe(true)
    expect(space.through.map((v) => v.room)).toEqual(['second-void'])
    expect(space.top).toBe('second')
  })

  it('reads the whole plan from a floor\'s slice', () => {
    expect(openOver(planForFloor(plan, 'ground'), 'hall')?.top).toBe('second')
  })

  it('does not count a void that only touches the room', () => {
    const beside = edit(plan, (p) => {
      p.rooms = p.rooms.map((r) => (r.id === 'first-void' ? { ...r, void: false } : r.id === 'first-gallery' ? { ...r, void: true } : r))
    })
    expect(openOver(beside, 'hall')).toBeNull()
    expect(openOver(beside, 'office')?.through.map((v) => v.room)).toEqual(['first-gallery'])
  })
})

describe('the rooflights over a room\'s space', () => {
  const plan = atriumBuilding()

  it('finds the rooflight over the top of the atrium, under the roof', () => {
    const lights = rooflightsOver(plan, 'hall')
    expect(lights.map((l) => l.id)).toEqual(['rl-atrium'])
    expect(lights[0]!.floor).toBe('second')
    expect(lights[0]!.level).toBeCloseTo(8.6, 6)
    expect(lights[0]!.area).toBeCloseTo(4, 6)
    expect(seesOverhead(plan, 'hall')).toBe(true)
  })

  it('finds the rooflight over a top-floor room, and none over a room closed by the floor above', () => {
    expect(rooflightsOver(plan, 'second-gallery').map((l) => l.id)).toEqual(['rl-gallery'])
    expect(rooflightsOver(plan, 'office')).toEqual([])
    expect(seesOverhead(plan, 'office')).toBe(false)
    expect(seesOverhead(plan, 'second-gallery')).toBe(true)
  })
})

describe('a ceiling under a void', () => {
  const plan = atriumBuilding()
  const ceilingArea = (floor: string, room: string): number => {
    const slice = planForFloor(plan, floor)
    const scene = buildScene(slice)
    return sceneInterior(slice, scene, 2.7)
      .ceilings.filter((c) => c.room === room)
      .reduce((sum, c) => sum + c.pieces.reduce((s, p) => s + Math.abs(ringArea(p.outline)) - p.holes.reduce((h, hole) => h + Math.abs(ringArea(hole)), 0), 0), 0)
  }

  it('is open where the void is, so the hall has none left', () => {
    expect(ceilingArea('ground', 'hall')).toBeLessThan(0.5)
    expect(ceilingArea('ground', 'office')).toBeGreaterThan(10)
  })

  it('is open under a rooflight', () => {
    // The gallery is about 3.9 × 7.8 m; its rooflight takes 1 m² out.
    const whole = ceilingArea('first', 'first-gallery')
    const lit = ceilingArea('second', 'second-gallery')
    expect(whole - lit).toBeCloseTo(1, 1)
  })
})

function ringArea(ring: readonly { x: number; y: number }[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}
