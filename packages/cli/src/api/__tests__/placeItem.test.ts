/**
 * WRT-124: `placeItem(plan, { item, room, against, corner, gap })` in memory: the item's back on
 * the wall's inside face, its gap kept, the plan given never changed.
 */
import { describe, expect, it } from 'vitest'
import { compileRooms, placeItem, type PlanFile } from '../index'

const written = (text: string): PlanFile => {
  const result = compileRooms(text)
  if (!result.ok) throw new Error(result.error.message)
  return result.file
}

describe('placeItem', () => {
  const file = written('walls outside 0.3 inside 0.1 height 2.6\nroom w "WC" toilet 3 x 3 at 0,0')

  it('puts a 0.38 x 0.70 WC in the north-west corner: middle at (0.19, 2.65), turned 180', () => {
    const before = JSON.stringify(file)
    const result = placeItem(file, { item: 'wc', id: 'wc1', size: [0.38, 0.7], room: 'w', corner: 'north-west' })
    expect(JSON.stringify(file)).toBe(before)
    if (!result.ok) throw new Error(result.error.message)
    const wc = result.plan.items!.find((i) => i.id === 'wc1')!
    expect(wc.at[0]).toBeCloseTo(0.19, 9)
    expect(wc.at[1]).toBeCloseTo(2.65, 9)
    expect(wc.turn).toBe(180)
  })

  it('keeps the gap given at the back: against the east side, 3.00 - 0.05 - 0.35 = 2.60', () => {
    const result = placeItem(file, { item: 'wc', id: 'wc1', size: [0.38, 0.7], room: 'w', against: 'east', gap: 0.05 })
    if (!result.ok) throw new Error(result.error.message)
    expect(result.plan.items!.find((i) => i.id === 'wc1')!.at[0]).toBeCloseTo(2.6, 9)
  })

  it('refuses as a record when the room is not in the plan', () => {
    const result = placeItem(file, { item: 'wc', size: [0.38, 0.7], room: 'cellar', corner: 'north-west' })
    expect(result.ok).toBe(false)
  })
})
