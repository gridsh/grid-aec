/**
 * CMD-111: a route's only way through a stair or lift room is noted.
 *
 * The stair-room house's ground floor with an aisle added east of the stair room, reached by a
 * door in the stair room's east wall: hall (0 to 4), stair room (4 to 6), aisle (6 to 9).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { door, edit, exterior, room, stairRoomHouse } from '@ongrid/floorplan/test-support/plans'
import { routeBetween } from '../measure'
import { onlyThroughStairs } from '../stairOnly'
import { surveyPlan } from '../survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

function withAisle(use: 'stair' | 'lift' | 'storage' = 'stair') {
  return edit(stairRoomHouse(), (p) => {
    p.walls = p.walls.map((w) => (w.id === 'ground-e' ? { ...w, kind: 'interior', thickness: 0.1 } : w))
    p.walls.push(exterior('ground-s3', [6, 0], [9, 0], { floor: 'ground' }), exterior('ground-e2', [9, 0], [9, 4], { floor: 'ground' }), exterior('ground-n3', [9, 4], [6, 4], { floor: 'ground' }))
    p.rooms.push({ ...room('ground-aisle', 'Aisle', ['ground-s3', 'ground-e2', 'ground-n3', 'ground-e'], 'ground'), use: 'corridor' })
    p.rooms = p.rooms.map((r) => (r.id === 'ground-stair' ? { ...r, use } : r))
    p.openings.push(door('aisle-door', 'ground-e', 1.5))
  })
}

describe('the only way through a stair or lift room (CMD-111)', () => {
  it('flags the stair room when the aisle is reached only through it', () => {
    const survey = surveyPlan(withAisle())
    const route = routeBetween(survey, 'ground-main', 'ground-aisle', false)!
    expect(route.rooms).toEqual(['ground-main', 'ground-stair', 'ground-aisle'])
    expect(onlyThroughStairs(survey, route)).toEqual([{ room: 'ground-stair', use: 'stair', from: 'ground-main', to: 'ground-aisle' }])
  })

  it('flags a lift room the same way', () => {
    const survey = surveyPlan(withAisle('lift'))
    expect(onlyThroughStairs(survey, routeBetween(survey, 'ground-main', 'ground-aisle', false)!).map((o) => o.use)).toEqual(['lift'])
  })

  it('says nothing for a room that is no stair or lift, or for a route that ends in the stair room', () => {
    const plain = surveyPlan(withAisle('storage'))
    expect(onlyThroughStairs(plain, routeBetween(plain, 'ground-main', 'ground-aisle', false)!)).toEqual([])
    const survey = surveyPlan(withAisle())
    expect(onlyThroughStairs(survey, routeBetween(survey, 'ground-main', 'ground-stair', false)!)).toEqual([])
  })

  describe('through grid_measure', () => {
    let b: Bench
    afterEach(() => b?.close())
    it('words it and lists it beside the trolley figures', async () => {
      b = bench({ 'house.json': withAisle() })
      const reply = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'ground-main', to: 'ground-aisle', width: 0.8 })
      expect(reply.isError).toBe(false)
      expect(reply.text).toContain('a stair or lift room')
      expect((reply.data!['answer'] as { onlyThroughStair: unknown[] }).onlyThroughStair).toHaveLength(1)
    })
  })
})
