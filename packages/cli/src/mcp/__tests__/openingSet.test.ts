/**
 * VEW-119: a window or door set back in its wall: the estimate splits the reveals outside and
 * inside its frame, and grid_change_opening sets it, says so and takes it out again.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { limit } from '@ongrid/floorplan/geometry'
import { planEstimate, type EstimateLine } from '../../quantities/estimate'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from './replay/harness'

/** One room, 4 x 3 m on centre lines, 0.3 m walls 2.6 m high; a door south, a window north. */
const room = (windowExtra: Record<string, unknown> = {}): FloorPlan =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      { id: 'south', start: [0, 0], end: [4, 0], thickness: 0.3, height: 2.6, kind: 'exterior' },
      { id: 'east', start: [4, 0], end: [4, 3], thickness: 0.3, height: 2.6, kind: 'exterior' },
      { id: 'north', start: [4, 3], end: [0, 3], thickness: 0.3, height: 2.6, kind: 'exterior' },
      { id: 'west', start: [0, 3], end: [0, 0], thickness: 0.3, height: 2.6, kind: 'exterior' },
    ],
    rooms: [{ id: 'room', name: 'Room', use: 'living', boundary: ['south', 'east', 'north', 'west'] }],
    openings: [
      { id: 'door', wall: 'south', type: 'door', offset: 0.5, width: 0.9, height: 2.1, hinge: 'start', swing: 'left' },
      { id: 'window', wall: 'north', type: 'window', offset: 1.2, width: 1.4, sill: 0.9, height: 1.3, ...windowExtra },
    ],
  })

const lines = (plan: FloorPlan): readonly EstimateLine[] => planEstimate(surveyPlan(plan)).lines
const line = (all: readonly EstimateLine[], key: string): EstimateLine | undefined => all.find((l) => l.key === key)

describe('the estimate splits the reveals of a set door or window (VEW-119)', () => {
  it('adds nothing for a plan where nothing is set', () => {
    const all = lines(room())
    expect(line(all, 'reveals:outside')).toBeUndefined()
    expect(line(all, 'reveals:inside')).toBeUndefined()
  })

  it('measures each side of the frame, the total unchanged', () => {
    const plain = lines(room())
    const all = lines(room({ set: 0.2 }))
    expect(line(all, 'reveals')!.quantity).toBeCloseTo(line(plain, 'reveals')!.quantity, 6)
    // The window: two sides, head and sill, 5.4 m round; 0.2 m outside its frame, the rest inside.
    // The door states no set: its frame lines the whole wall, no reveal either side.
    const round = 2 * 1.3 + 2 * 1.4
    expect(line(all, 'reveals:outside')!.quantity).toBeCloseTo(round * 0.2, 2)
    expect(line(all, 'reveals:inside')!.quantity).toBeCloseTo(round * (0.3 - limit('frameDepth') - 0.2), 2)
  })
})

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const read = (folder: string): { openings: { id: string; set?: unknown }[] } => JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8'))

describe('grid_change_opening set (VEW-119)', () => {
  it('sets a window back in its wall, flush inside, and takes it out again', async () => {
    b = bench({ 'plan.json': room() })
    const deep = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'window', set: '0.2' })
    expect(deep.isError, deep.text).toBe(false)
    expect(deep.text).toContain('set 0.2 m in from the outside face')
    expect(read(b.folder).openings.find((o) => o.id === 'window')!.set).toBe(0.2)
    const inside = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'window', set: 'inside' })
    expect(inside.isError, inside.text).toBe(false)
    expect(read(b.folder).openings.find((o) => o.id === 'window')!.set).toBe('inside')
    const none = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'window', set: 'none' })
    expect(none.isError, none.text).toBe(false)
    expect(read(b.folder).openings.find((o) => o.id === 'window')!.set).toBeUndefined()
  })

  it('refuses a word it does not take', async () => {
    b = bench({ 'plan.json': room() })
    const refused = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'window', set: 'deep' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('set takes inside, middle, outside')
  })
})
