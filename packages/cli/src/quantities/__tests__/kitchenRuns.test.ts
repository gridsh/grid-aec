/**
 * CNT-73: an L-shaped kitchen run in a 3 m square kitchen: its units and its worktop's cut list
 * from grid_schedule, and the take-off's skirting and floor finish stopping at it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { surveyPlan } from '../survey'
import { planTakeoff } from '../takeoff'
import { planFinishes } from '../finishes'

const RUN = {
  id: 'run',
  kind: 'kitchen-run',
  label: 'Kitchen run',
  at: [1.5, 0.3],
  size: [3, 0.6],
  height: 0.9,
  run: {
    legs: [{ length: 2.4 }],
    units: [
      { width: 0.6, kind: 'drawers' },
      { width: 0.8, kind: 'sink', cutout: [0.7, 0.45] },
      { width: 0.6 },
      { width: 1, kind: 'corner' },
      { width: 0.6, kind: 'appliance', label: 'Dishwasher' },
      { width: 0.6, kind: 'hob' },
      { width: 0.6 },
    ],
    worktop: { thickness: 0.04, stock: 2 },
    plinth: 0.15,
    cornice: 0.35,
  },
}

/** A 3 m square kitchen, its inside faces on x = 0..3 and y = 0..3, with the items given. */
function kitchen(items: unknown[]): FloorPlan {
  const plan = compileRoomsText(['walls outside 0.3 inside 0.1 height 2.7', 'room k "Kitchen" kitchen 3 x 3 at 0,0'].join('\n')).plan!
  const rooms = plan.rooms.map((r) => (r.id === 'k' ? { ...r, finishes: { floor: 'tiles', skirting: 'oak' } } : r))
  return { ...plan, rooms, items } as unknown as FloorPlan
}

describe('the take-off round fitted units (CNT-73)', () => {
  it('stops the skirting at the run\'s back and the floor finish at its footprint', () => {
    const bare = planTakeoff(surveyPlan(parseFloorPlan(kitchen([])))).rooms.find((r) => r.id === 'k')!
    const fitted = planTakeoff(surveyPlan(parseFloorPlan(kitchen([RUN])))).rooms.find((r) => r.id === 'k')!
    expect(bare.skirting).toBeCloseTo(12, 6)
    expect(bare.fitted).toBeUndefined()
    expect(fitted.fitted!.back).toBeCloseTo(3 + 2.4, 6)
    expect(fitted.skirting).toBeCloseTo(12 - 5.4, 6)
    expect(fitted.fitted!.floor).toBeCloseTo(3 * 0.6 + 1.8 * 0.6, 6)
    // The room's net area is its own: the units stand on it.
    expect(fitted.floorArea).toBeCloseTo(bare.floorArea, 6)
  })

  it('gives the floor finish less the floor under the units', () => {
    const finishes = planFinishes(surveyPlan(parseFloorPlan(kitchen([RUN]))))
    const floor = finishes.totals.find((t) => t.surface === 'floor')!
    expect(floor.quantity).toBeCloseTo(9 - 2.88, 6)
    const skirting = finishes.totals.find((t) => t.surface === 'skirting')!
    expect(skirting.quantity).toBeCloseTo(6.6, 6)
  })

  it('stops skirting at a straight run against one wall too', () => {
    const straight = { id: 'run', kind: 'kitchen-run', at: [1.5, 0.3], size: [2.4, 0.6], height: 0.9 }
    const t = planTakeoff(surveyPlan(parseFloorPlan(kitchen([{ ...straight, at: [1.2, 0.3] }])))).rooms.find((r) => r.id === 'k')!
    expect(t.fitted!.back).toBeCloseTo(2.4, 6)
    expect(t.skirting).toBeCloseTo(12 - 2.4, 6)
  })
})

describe('grid_schedule of=units and of=worktops (CNT-73)', () => {
  let b: Bench
  beforeAll(() => { b = bench({ 'kitchen.json': kitchen([RUN]), 'empty.json': kitchen([]) }) })
  afterAll(() => b.close())

  it('lists the units in order, with what they fill', async () => {
    const reply = await b.call('grid_schedule', { plan: 'kitchen.json', of: 'units' })
    expect(reply.isError).toBe(false)
    expect(reply.text).toContain('Units: 7 in 1 runs.')
    expect(reply.text).toContain('Kitchen run "run", in "Kitchen"')
    expect(reply.text).toContain('7 units fill 4.80 m of 4.80 m, 0.00 m left.')
    expect(reply.text).toContain('5. appliance slot 0.60 m "Dishwasher"')
    const rows = (reply.data as { rows: { units: { kind: string; leg: number }[] }[] }).rows
    expect(rows[0]!.units.map((u) => u.leg)).toEqual([1, 1, 1, 1, 2, 2, 2])
  })

  it('gives the cut list: pieces, joints, cut-outs, plinth and cornice', async () => {
    const reply = await b.call('grid_schedule', { plan: 'kitchen.json', of: 'worktops' })
    expect(reply.isError).toBe(false)
    expect(reply.text).toContain('Worktops: 3 pieces in 1 runs, 4.80 m in all.')
    expect(reply.text).toContain('Worktop 0.60 m deep, 0.04 m thick.')
    expect(reply.text).toContain('Piece 3: 1.80 m × 0.60 m, leg 2.')
    expect(reply.text).toContain('Joint 0.60 m long at an inside corner: piece 2 runs through, piece 3 butts into it.')
    expect(reply.text).toContain('Joint 0.60 m long where pieces 1 and 2 meet, cut from stock 2.00 m long.')
    expect(reply.text).toContain('Cut-out for the sink over unit 2: in piece 1, its middle 1.00 m from the piece\'s start, 0.70 m × 0.45 m.')
    expect(reply.text).toContain('Cut-out for the hob over unit 6: in piece 3, its middle 0.90 m from the piece\'s start, its size not stated.')
    expect(reply.text).toContain('Plinth 4.20 m along the units\' front, 0.15 m high.')
    expect(reply.text).toContain('Cornice 4.70 m along the wall units\' front.')
    const csv = await b.call('grid_schedule', { plan: 'kitchen.json', of: 'worktops', format: 'csv' })
    expect(csv.text.split('\n').filter((line) => line.startsWith('run,'))).toHaveLength(4)
  })

  it('says when the plan has no kitchen run', async () => {
    const reply = await b.call('grid_schedule', { plan: 'empty.json', of: 'worktops' })
    expect(reply.text).toContain('The plan has no kitchen runs.')
  })

  it('places a run with grid_add_item, its first leg against a wall', async () => {
    const run = { legs: [{ length: 2.4 }], units: [{ width: 1.6 }, { width: 1, kind: 'corner' }], worktop: { thickness: 0.04 } }
    const added = await b.call('grid_add_item', { plan: 'empty.json', name: 'kitchen-run', id: 'run', room: 'k', against: 'south', end: 'west', width: 3, depth: 0.6, height: 0.9, run, out: 'placed.json' })
    expect(added.isError).toBe(false)
    const units = await b.call('grid_schedule', { plan: 'placed.json', of: 'units' })
    expect(units.text).toContain('2 units fill 2.60 m of 4.80 m, 2.20 m left.')
    const refused = await b.call('grid_add_item', { plan: 'empty.json', name: 'kitchen-run', room: 'k', against: 'south', run: { legs: [{ length: -1 }] } })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('run.legs.0.length')
  })
})
