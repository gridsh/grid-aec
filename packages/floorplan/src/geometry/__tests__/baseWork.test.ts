/**
 * CMD-85: a fit-out that restates its base's walls and openings with a phase, and the base's rooms
 * read into the fit-out unless it replaces them.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { mergeBase, phaseClashes, planInState } from '../phases'
import { withBaseRooms } from '../baseWork'

/** Two rooms side by side in a shell, a door between them and one in. */
const BASE = parseFloorPlan({
  version: '1',
  walls: [
    { id: 's1', start: [0, 0], end: [8, 0], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's2', start: [8, 0], end: [8, 5], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's3', start: [8, 5], end: [0, 5], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's4', start: [0, 5], end: [0, 0], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 'mid', start: [4, 0], end: [4, 5], thickness: 0.1, height: 3, kind: 'partition' },
  ],
  rooms: [
    { id: 'west', name: 'West', boundary: ['s1', 'mid', 's3', 's4'] },
    { id: 'east', name: 'East', boundary: ['s1', 's2', 's3', 'mid'] },
  ],
  openings: [
    { id: 'entrance', wall: 's1', type: 'door', offset: 1, width: 1, height: 2.1 },
    { id: 'between', wall: 'mid', type: 'door', offset: 2, width: 0.8, height: 2.1 },
  ],
})

const fitOut = (raw: Record<string, unknown>): FloorPlan => parseFloorPlan({ version: '1', base: 'base.json', walls: [], rooms: [], openings: [], ...raw })
const read = (plan: FloorPlan): FloorPlan => withBaseRooms(mergeBase(plan, BASE), plan, BASE).plan
const byId = <P extends { id: string }>(parts: readonly P[], id: string): P | undefined => parts.find((p) => p.id === id)

describe('a fit-out restating its base parts (CMD-85)', () => {
  it('reads a base wall restated as demolished in its place, with its door, and no clash', () => {
    const plan = fitOut({ walls: [{ id: 'mid', start: [4, 0], end: [4, 5], thickness: 0.1, height: 3, kind: 'partition', phase: 'demolished' }] })
    const merged = mergeBase(plan, BASE)
    expect(merged.clashes).toEqual([])
    expect(merged.restated).toEqual(new Set(['mid']))
    expect(merged.walls.has('mid')).toBe(false)
    expect(merged.plan.walls.filter((w) => w.id === 'mid')).toHaveLength(1)
    expect(byId(merged.plan.walls, 'mid')!.phase).toBe('demolished')
    // The door in it goes with it.
    expect(byId(merged.plan.openings, 'between')!.phase).toBe('demolished')
    expect(planInState(merged.plan, 'after').walls.map((w) => w.id)).not.toContain('mid')
    expect(planInState(merged.plan, 'before').walls.map((w) => w.id)).toContain('mid')
  })

  it('reads a widened base door as the old one demolished and the new one in its place', () => {
    const plan = fitOut({
      openings: [
        { id: 'entrance', wall: 's1', type: 'door', offset: 0.9, width: 1.2, height: 2.1, phase: 'new' },
        { id: 'entrance-before', wall: 's1', type: 'door', offset: 1, width: 1, height: 2.1, phase: 'demolished' },
      ],
    })
    const merged = mergeBase(plan, BASE)
    expect(merged.clashes).toEqual([])
    expect(merged.plan.openings.filter((o) => o.id === 'entrance')).toHaveLength(1)
    expect(byId(planInState(merged.plan, 'after').openings, 'entrance')!.width).toBe(1.2)
    expect(byId(planInState(merged.plan, 'before').openings, 'entrance-before')!.width).toBe(1)
    expect(phaseClashes(merged.plan)).toEqual([])
  })

  it('still refuses a part with a base id that states no phase, or a part of another kind', () => {
    expect(mergeBase(fitOut({ walls: [{ id: 's2', start: [1, 1], end: [2, 1], thickness: 0.1 }] }), BASE).clashes).toEqual(['s2'])
    expect(mergeBase(fitOut({ openings: [{ id: 's1', wall: 's1', type: 'door', offset: 5, width: 0.9, height: 2.1, phase: 'new' }] }), BASE).clashes).toEqual(['s1'])
  })
})

describe('the base rooms in a fit-out (CMD-85)', () => {
  it('reads every base room as existing in a fit-out that states none', () => {
    const merged = withBaseRooms(mergeBase(fitOut({}), BASE), fitOut({}), BASE)
    expect([...merged.rooms].sort()).toEqual(['east', 'west'])
    expect(merged.plan.rooms.map((r) => [r.id, r.phase])).toEqual([['west', 'existing'], ['east', 'existing']])
  })

  it('leaves out a base room the fit-out replaces by id or over the same floor', () => {
    const byIdPlan = fitOut({ rooms: [{ id: 'west', name: 'Kitchen', use: 'kitchen', boundary: ['s1', 'mid', 's3', 's4'] }] })
    expect(read(byIdPlan).rooms.map((r) => r.id)).toEqual(['west', 'east'])
    expect(byId(read(byIdPlan).rooms, 'west')!.name).toBe('Kitchen')
    const byPlace = fitOut({ rooms: [{ id: 'kitchen', name: 'Kitchen', boundary: ['s1', 'mid', 's3', 's4'] }] })
    expect(read(byPlace).rooms.map((r) => r.id)).toEqual(['kitchen', 'east'])
  })

  it('reads a base room on a wall the fit-out demolishes as demolished', () => {
    const plan = fitOut({
      walls: [{ id: 'mid', start: [4, 0], end: [4, 5], thickness: 0.1, height: 3, kind: 'partition', phase: 'demolished' }],
      rooms: [{ id: 'open', name: 'Open plan', boundary: ['s1', 's2', 's3', 's4'] }],
    })
    const rooms = read(plan).rooms
    // The new room covers both, so neither is read in.
    expect(rooms.map((r) => r.id)).toEqual(['open'])
    const bare = fitOut({ walls: [{ id: 'mid', start: [4, 0], end: [4, 5], thickness: 0.1, height: 3, kind: 'partition', phase: 'demolished' }] })
    expect(read(bare).rooms.map((r) => [r.id, r.phase])).toEqual([['west', 'demolished'], ['east', 'demolished']])
  })
})
