/**
 * LVL-43: a raked floor set on a room with grid_set, counted by grid_measure what=seats and
 * checked by grid_check, through the tool server: one room for the whole hall, not a room a row.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { lectureHall, unraked } from '@ongrid/floorplan/test-support/plans'
import { bench, type Bench } from './replay/harness'

const flat = (): Record<string, unknown> => {
  const plan = lectureHall()
  const room = unraked(plan.rooms[0]!)
  return { ...plan, rooms: [room] }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'hall.json': flat(), 'deep.json': lectureHall(14) })
})
afterAll(() => b.close())

describe('a raked floor through the tool server (LVL-43)', () => {
  it('is set on the room in one call and its rows counted', async () => {
    const rake = { front: 'hall-s', rows: 8, rowDepth: 0.9, rise: 0.15, start: 2 }
    const set = await b.call('grid_set', { plan: 'hall.json', out: 'raked.json', parts: ['hall'], set: { rake } })
    expect(set.isError, set.text).toBe(false)
    const written = parseFloorPlan(JSON.parse(readFileSync(join(b.folder, 'raked.json'), 'utf8')))
    expect(written.rooms).toHaveLength(1)
    expect(written.rooms[0]!.rake).toEqual(rake)

    const seats = await b.call('grid_measure', { plan: 'raked.json', what: 'seats' })
    expect(seats.isError, seats.text).toBe(false)
    expect(seats.text).toContain('is raked in 8 rows from "hall-s"')
    expect(seats.text).toContain('Row 8: 1.05 m above its storey\'s floor')
  })

  it('refuses rows deeper than the room, and names them in the check', async () => {
    const set = await b.call('grid_set', { plan: 'hall.json', out: 'deeper.json', parts: ['hall'], set: { rake: { front: 'hall-s', rows: 14, rowDepth: 0.9, rise: 0.15 } } })
    expect(set.isError).toBe(true)
    expect(set.text).toContain('14 rows reach 12.60 m in from "hall-s", but the room is 9.70 m deep from it')
    const check = await b.call('grid_check', { plan: 'deep.json', full: true })
    expect(check.text).toContain('has more rows than its depth holds. Fix: Make the rows fewer or shallower with grid_set, or make the room deeper. [room/rake-deep]')
  })
})
