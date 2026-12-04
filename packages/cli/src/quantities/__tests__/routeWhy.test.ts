/**
 * ARE-128: a route that is not found says why, and names the way out and back in when only the
 * outside joins the two rooms.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { whyNoRoute } from '../routeWhy'
import { surveyPlan } from '../survey'

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, kind: string): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, wallId: string, offset: number): Record<string, unknown> => ({ id, wall: wallId, type: 'door', offset, width: 0.9, sill: 0, height: 2.1 })

/** A hall and a ward side by side behind one solid wall: each has its own door to the outside. */
function clinic(extra: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [6.4, 0], 'exterior'),
      wall('e', [6.4, 0], [6.4, 3.2], 'exterior'),
      wall('n', [6.4, 3.2], [0, 3.2], 'exterior'),
      wall('w', [0, 3.2], [0, 0], 'exterior'),
      wall('mid', [3.2, 0], [3.2, 3.2], 'interior'),
    ],
    rooms: [
      { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living' },
      { id: 'ward', name: 'Ward', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom' },
    ],
    openings: [door('front', 's', 1), door('yard-door', 's', 4.4)],
    ...extra,
  })
}

describe('why a route is not found (ARE-128)', () => {
  let b: Bench | undefined
  afterEach(() => b?.close())

  it('says a room is reached only from outside, and names the way out and the way in', async () => {
    b = bench({ 'clinic.json': clinic() })
    const reply = await b.call('grid_measure', { plan: 'clinic.json', what: 'route', room: 'hall', to: 'ward' })
    expect(reply.text).toContain('There is no way from "Hall" to "Ward"')
    expect(reply.text).toContain('"Ward" is reached only from outside, through the door "yard-door"')
    expect(reply.text).toContain('The way out of "Hall" is the door "front".')
    expect(reply.text).toContain('The way in to "Ward" from outside is the door "yard-door".')
    expect(reply.data).toMatchObject({ answer: { found: false, why: 'outside_only', whyDetail: { out: { via: 'front' }, in: { via: 'yard-door' } } } })
  })

  it('says no door joins two rooms that have no way out either', async () => {
    const plan = clinic()
    b = bench({ 'closed.json': { ...plan, openings: [] } as FloorPlan })
    const reply = await b.call('grid_measure', { plan: 'closed.json', what: 'route', room: 'hall', to: 'ward' })
    expect(reply.text).toContain('No way through a door or opening joins "Hall" to "Ward"')
    expect(reply.text).toContain('"Hall" has no way out of its own.')
    expect(reply.data).toMatchObject({ answer: { found: false, why: 'no_door' } })
  })

  it('says two buildings are not joined inside, and still names the way out and in', async () => {
    const plan = clinic({ buildings: [{ id: 'villa', name: 'Villa', floors: ['ground'] }, { id: 'lobby', name: 'Lobby block', floors: ['annex'] }] })
    const two = parseFloorPlan({
      ...(plan as unknown as Record<string, unknown>),
      floors: [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'annex', name: 'Annex', level: 0 }],
      rooms: [
        { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living', floor: 'ground' },
        { id: 'ward', name: 'Ward', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom', floor: 'annex' },
      ],
    })
    // ARE-132 walks a route between two buildings across the site, so the tool answers this pair
    // with the site's reason; the reason a route inside is not found still names both buildings.
    const why = whyNoRoute(surveyPlan(two), 'hall', 'ward')!
    expect(why.reason).toBe('different_buildings')
    expect(why.lines.join(' ')).toContain('"Hall" is in "Villa" and "Ward" is in "Lobby block"')
    expect(why.buildings).toEqual({ from: 'villa', to: 'lobby' })
    b = bench({ 'resort.json': two })
    const reply = await b.call('grid_measure', { plan: 'resort.json', what: 'route', room: 'hall', to: 'ward' })
    expect(reply.text).toContain('"Ward" has no door out on the ground that a route reaches')
  })
})
