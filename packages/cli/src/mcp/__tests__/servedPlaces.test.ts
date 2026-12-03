/**
 * LVL-46: a stair or a lift room says which floors and places it serves, drawn or not; the
 * description says so, and a route to such a place ends at the one that serves it.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { FloorPlanSchema } from '@ongrid/floorplan/types/floorplan'
import { servedBy, servingRooms } from '@ongrid/floorplan/geometry'
import { edit, stairHouse } from '@ongrid/floorplan/test-support/plans'
import { describeText } from '../../describe/card'
import { planFacts } from '../../describe/facts'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())

const withStair = () => edit(stairHouse(), (p) => { p.stairs![0]!.serves = ['Theatres', 'first'] })
const withLift = () =>
  edit(stairHouse(), (p) => {
    p.rooms.find((r) => r.id === 'bathroom')!.use = 'lift'
    p.rooms.find((r) => r.id === 'bathroom')!.serves = ['theatres']
  })

describe('what a stair or a lift serves (LVL-46)', () => {
  it('reads serves on a stair and on a lift room, and refuses an empty or blank list', () => {
    expect(FloorPlanSchema.safeParse(withStair()).success).toBe(true)
    expect(FloorPlanSchema.safeParse(withLift()).success).toBe(true)
    expect(FloorPlanSchema.safeParse(edit(withStair(), (p) => { p.stairs![0]!.serves = [] })).success).toBe(false)
    expect(FloorPlanSchema.safeParse(edit(withStair(), (p) => { p.stairs![0]!.serves = ['  '] })).success).toBe(false)
  })

  it('splits the names into the floors the plan draws and the places it does not', () => {
    const [stair] = servedBy(withStair())
    expect(stair).toMatchObject({ kind: 'stair', id: 's1', floors: ['first'], places: ['Theatres'] })
    expect(servedBy(withLift())[0]).toMatchObject({ kind: 'lift', id: 'bathroom', places: ['theatres'], floors: [] })
    expect(servedBy(stairHouse())).toEqual([])
  })

  it('finds the rooms that serve a name, in any case', () => {
    expect(servingRooms(withLift(), 'THEATRES').map((s) => s.room)).toEqual(['bathroom'])
    expect(servingRooms(withStair(), 'theatres').map((s) => s.room).sort()).toEqual(['hall', 'landing'])
    expect(servingRooms(withStair(), 'nowhere')).toEqual([])
  })

  it('says it in the description, for a person and for an agent', () => {
    const plan = FloorPlanSchema.parse(withStair())
    const facts = planFacts(plan)
    expect(describeText(facts, 'rooms', 'person')).toContain('the stair "Main stair" serves Theatres and First floor')
    expect(describeText(facts, 'rooms', 'agent')).toContain('stair s1 serves Theatres, first (not drawn: Theatres)')
  })

  it('routes to a served place at the lift that serves it, and says so', async () => {
    b?.close()
    b = bench({ 'p.json': withLift() })
    const reply = await b.call('grid_measure', { plan: 'p.json', what: 'route', room: 'kitchen', to: 'Theatres' })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('No room is drawn as "Theatres": the lift')
    expect(reply.text).toContain('From "Kitchen"')
    const refused = await b.call('grid_measure', { plan: 'p.json', what: 'route', room: 'kitchen', to: 'Nowhere' })
    expect(refused.text).toContain('is not a room of this plan')
  })
})
