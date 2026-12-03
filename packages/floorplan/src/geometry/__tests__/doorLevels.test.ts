/**
 * VEW-117: a floor's level, and the ground at each outside door of a floor.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan } from '../floorplan'
import { planForFloor } from '../floors'
import { doorLevelMarks, floorLevelOf, titlesNameLevels } from '../doorLevels'
import { floorElevations } from '../elevations'
import { edit, flat, stairHouse } from '../../test-support/plans'
import type { FloorPlan } from '../plan'

const marksOn = (plan: FloorPlan, floor: string) => doorLevelMarks(plan, floor, buildFloorPlan(planForFloor(plan, floor)))

describe('a floor names its level (VEW-117)', () => {
  it('reads each floor level from the plan', () => {
    const plan = stairHouse()
    expect(floorLevelOf(plan, 'ground')).toBe(0)
    expect(floorLevelOf(plan, 'first')).toBe(floorElevations(plan).floors.get('first')!.floorLevel)
    expect(floorLevelOf(plan, 'nowhere')).toBeNull()
  })

  it('titles levels on a plan of more than one floor only', () => {
    const plan = stairHouse()
    expect(titlesNameLevels(plan)).toBe(true)
    expect(titlesNameLevels(flat())).toBe(false)
  })
})

describe('the ground at an outside door (VEW-117)', () => {
  it('leaves a door with no known ground unmarked', () => {
    expect(marksOn(stairHouse(), 'ground')).toEqual([])
  })

  it('marks the door that states its ground, on the outside face', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.openings.find((o) => o.id === 'front')!.ontoGround = -0.3
    })
    const marks = marksOn(plan, 'ground')
    expect(marks.map((m) => [m.opening, m.level])).toEqual([['front', -0.3]])
    // The mark lies outside the building: one step further out along `out` leaves every room.
    const drawing = buildFloorPlan(planForFloor(plan, 'ground'))
    const outside = { x: marks[0]!.at.x + marks[0]!.out.x * 0.2, y: marks[0]!.at.y + marks[0]!.out.y * 0.2 }
    const inRoom = drawing.rooms.some((r) => r.polygon.length > 2 && inside(outside, r.polygon))
    expect(inRoom).toBe(false)
  })

  it('marks the named front door at its own floor level', () => {
    const plan = edit(stairHouse(), (copy) => { copy.front = { opening: 'front' } })
    const marks = marksOn(plan, 'ground')
    expect(marks.map((m) => [m.opening, m.level, m.floorLevel])).toEqual([['front', 0, 0]])
  })

  it('marks no door inside the building', () => {
    const plan = edit(stairHouse(), (copy) => {
      for (const o of copy.openings) if (o.type === 'door') o.ontoGround = -0.3
    })
    const walls = new Map(plan.walls.map((w) => [w.id, w.kind] as const))
    for (const m of marksOn(plan, 'ground')) {
      const door = plan.openings.find((o) => o.id === m.opening)!
      expect(walls.get(door.wall)).toBe('exterior')
    }
  })
})

function inside(p: { x: number; y: number }, ring: readonly { x: number; y: number }[]): boolean {
  let yes = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) yes = !yes
  }
  return yes
}
