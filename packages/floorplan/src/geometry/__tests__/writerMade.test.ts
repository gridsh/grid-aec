/**
 * MSG-45: a corner fault in a plan still as `grid write` made it says Grid made it; the same fault
 * in a plan changed since, or one never written rooms first, does not.
 */
import { describe, expect, it } from 'vitest'
import { stampFor } from '../../rooms/stamp'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { validatePlan } from '../validate'
import { madeByWriter } from '../writerMade'

const RAW = {
  walls: [
    { id: 's', start: [0, 0], end: [4, 0] },
    { id: 'e', start: [4, 0], end: [4, 3] },
    { id: 'n', start: [2.5, 3], end: [0, 3] },
    { id: 'w', start: [0, 3], end: [0, 0] }
  ],
  rooms: [{ id: 'r', name: 'Gap room', use: 'bedroom', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [{ id: 'd', wall: 's', type: 'door', offset: 1, width: 0.9, height: 2.1 }]
}

const stamped = (): FloorPlan => {
  const plain = parseFloorPlan(RAW)
  return parseFloorPlan({ ...RAW, written: stampFor(plain) })
}
const shortLine = (plan: FloorPlan): string => validatePlan(plan).issues.find((i) => i.code === 'wall/short')!.message

describe('a corner fault Grid made itself', () => {
  it('says so while the plan is as it was written', () => {
    const plan = stamped()
    expect(madeByWriter(plan)).toBe(true)
    expect(shortLine(plan)).toContain('Grid made this itself')
  })

  it('says nothing more once the plan was changed since', () => {
    const plan = stamped()
    const changed = parseFloorPlan({ ...plan, walls: plan.walls.map((w) => (w.id === 'e' ? { ...w, end: [4, 3.5] } : w)) })
    expect(madeByWriter(changed)).toBe(false)
    expect(shortLine(changed)).not.toContain('Grid made this itself')
  })

  it('says nothing more in a plan that was never written rooms first', () => {
    const plan = parseFloorPlan(RAW)
    expect(madeByWriter(plan)).toBe(false)
    expect(shortLine(plan)).not.toContain('Grid made this itself')
  })
})
