/**
 * CMD-87: an opening blocked up (the fact `blocked: true`) is read as wall: no glass, no way
 * through, and drawn as an outline in plan and in elevation, never as a door or a window.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { blockedInfill, buildFloorPlan, openingBlockedUp, openingGlazed, planFacade } from '..'
import { floorGraph } from '../rules/graph'

const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior') => ({ id, start, end, thickness: 0.3, height: 2.7, kind })

/** Two rooms side by side, a front door into the west one, a door between them and two south windows. */
function terrace(blocked: { door?: boolean; window?: 'flush' | 'recessed' } = {}): FloorPlan {
  const facts = (on: boolean | undefined, infill?: string) => (on === true ? { properties: { blocked: true, ...(infill === undefined ? {} : { infill }) } } : {})
  return parseFloorPlan({
    version: '1',
    walls: [
      wall('s1', [0, 0], [4, 0]),
      wall('s2', [4, 0], [8, 0]),
      wall('e', [8, 0], [8, 4]),
      wall('n', [8, 4], [0, 4]),
      wall('w', [0, 4], [0, 0]),
      wall('m', [4, 0], [4, 4], 'interior'),
    ],
    rooms: [
      { id: 'front', name: 'Front room', boundary: ['s1', 'm', 'n', 'w'] },
      { id: 'back', name: 'Back room', boundary: ['s2', 'e', 'n', 'm'] },
    ],
    openings: [
      { id: 'entry', wall: 's1', type: 'door', offset: 1, width: 0.9, height: 2.1 },
      { id: 'between', wall: 'm', type: 'door', offset: 1.5, width: 0.9, height: 2.1, ...facts(blocked.door) },
      { id: 'old-window', wall: 's2', type: 'window', offset: 0.5, width: 1.2, height: 1.2, sill: 0.9, ...facts(blocked.window !== undefined, blocked.window) },
      { id: 'window', wall: 's2', type: 'window', offset: 2.3, width: 1.2, height: 1.2, sill: 0.9 },
    ],
  })
}

const opening = (plan: FloorPlan, id: string) => plan.openings.find((o) => o.id === id)!

describe('blocked-up openings (CMD-87)', () => {
  it('reads the fact, and how the opening is filled', () => {
    const plan = terrace({ door: true, window: 'recessed' })
    expect(openingBlockedUp(opening(plan, 'between'))).toBe(true)
    expect(blockedInfill(opening(plan, 'between'))).toBe('flush')
    expect(blockedInfill(opening(plan, 'old-window'))).toBe('recessed')
    expect(openingBlockedUp(opening(plan, 'window'))).toBe(false)
    expect(blockedInfill(opening(plan, 'window'))).toBeNull()
    // Only `true` blocks: the word is a fact of the person's own otherwise.
    expect(openingBlockedUp({ properties: { blocked: 'yes' } })).toBe(false)
  })

  it('counts a blocked window as no glass', () => {
    const plan = terrace({ window: 'flush' })
    expect(openingGlazed(plan, opening(plan, 'old-window'))).toBe(false)
    expect(openingGlazed(plan, opening(plan, 'window'))).toBe(true)
  })

  it('takes a blocked door as no way through', () => {
    const through = (plan: FloorPlan) => floorGraph(plan).links.filter((l) => l.via === 'between')
    expect(through(terrace())).toHaveLength(1)
    expect(through(terrace({ door: true }))).toEqual([])
    // The back room is no longer reached from the front room: no way runs through the infill.
    expect(floorGraph(terrace({ door: true })).links).toEqual([])
  })

  it('marks a blocked opening in the plan drawing, and an open one not', () => {
    const drawn = buildFloorPlan(terrace({ door: true, window: 'flush' })).openings
    expect(drawn.find((o) => o.id === 'between')?.blocked).toBe(true)
    expect(drawn.find((o) => o.id === 'old-window')?.blocked).toBe(true)
    expect(drawn.find((o) => o.id === 'window')?.blocked).toBeUndefined()
  })

  it('gives a blocked window in elevation its infill and no window parts', () => {
    const seen = planFacade(terrace({ window: 'recessed' }), 'south').faces.flatMap((f) => f.openings)
    const old = seen.find((o) => o.id === 'old-window')!
    expect(old.blocked).toBe('recessed')
    expect(old.window).toBeUndefined()
    const open = seen.find((o) => o.id === 'window')!
    expect(open.blocked).toBeUndefined()
    expect(open.window).toBeDefined()
    expect(planFacade(terrace({ window: 'flush' }), 'south').faces.flatMap((f) => f.openings).find((o) => o.id === 'old-window')?.blocked).toBe('flush')
  })
})
