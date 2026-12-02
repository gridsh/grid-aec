/**
 * CMD-134: what a drag with the preview's Move pen asks for, on the two-bed flat: the spine wall
 * at x 4.6 with the living room and kitchen west of it; the hall's east wall at x 6 with the
 * bathroom door 0.5 m from its start (y 3.3), 0.7 m wide; the outside walls round 9.2 by 7.6.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { twoBedFlat } from '../../mcp/__tests__/replay/plans'
import { askLine, askOf, moveAsk } from '../ask'
import { drawAsk, markData, markLine } from '../change'
import { EMPTY_MARKS, marksOf, MarkRefused } from '../record'

const plan = twoBedFlat() as unknown as FloorPlan
const name = (id: string): string => JSON.stringify(id)

describe('a drag turned into a request (CMD-134)', () => {
  it('reads a wall dragged across its run as a move of the room that grows, rounded to askStep', () => {
    const ask = moveAsk(plan, 'ground', { part: 'spine', from: [4.6, 2], to: [5.02, 2.3] })
    expect(ask).toMatchObject({ part: 'spine', kind: 'wall', wall: 'spine', way: 'east', about: 0.4, dragged: 0.42, grows: 'living', onto: null })
    expect(ask.call).toEqual({ tool: 'grid_move_room_side', args: { room: 'living', side: 'spine', by: 0.4 } })
    expect(askLine(ask, name)).toBe('a request to move wall "spine" about 0.4 m east (dragged 0.42 m). Room "living" grows. The call that makes it: grid_move_room_side with room "living", side "spine", by 0.4.')
    // Dragged west, the rooms east of it grow.
    expect(moveAsk(plan, 'ground', { part: 'spine', from: [4.6, 2], to: [4.0, 2] })).toMatchObject({ way: 'west', about: 0.6, grows: 'hall' })
  })

  it('reads a room dragged near a side as that side moved straight out or in', () => {
    const out = moveAsk(plan, 'ground', { part: 'kitchen', from: [0.3, 6], to: [-0.2, 6.1] })
    expect(out).toMatchObject({ kind: 'room side', part: 'kitchen', wall: 'ext-west', way: 'west', about: 0.5, grows: 'kitchen' })
    expect(out.call).toEqual({ tool: 'grid_move_room_side', args: { room: 'kitchen', side: 'ext-west', by: 0.5 } })
    const inward = moveAsk(plan, 'ground', { part: 'kitchen', from: [2, 7.3], to: [2, 6.8] })
    expect(inward).toMatchObject({ wall: 'ext-north', way: 'south', about: 0.5, grows: null, call: { args: { by: -0.5 } } })
    expect(askLine(inward, name)).toContain('the side of room "kitchen" on wall "ext-north" about 0.5 m south (dragged 0.5 m). The room shrinks.')
  })

  it('reads a door dragged along its wall as its new distance from the wall\'s start', () => {
    const ask = moveAsk(plan, 'ground', { part: 'door-bath', from: [6, 3.9], to: [6.05, 4.2] })
    expect(ask).toMatchObject({ kind: 'door', wall: 'hall-east', way: 'north', about: 0.3, onto: null })
    expect(ask.call).toEqual({ tool: 'grid_change_opening', args: { opening: 'door-bath', from: 'start', distance: 0.8 } })
    expect(askLine(ask, name)).toContain('door "door-bath" about 0.3 m north along wall "hall-east"')
  })

  it('says which wall a door was dropped on, and leaves the call to the agent', () => {
    const ask = moveAsk(plan, 'ground', { part: 'door-bath', from: [6, 3.9], to: [9.2, 4.1] })
    expect(ask).toMatchObject({ kind: 'door', wall: 'hall-east', onto: 'ext-east', call: null })
    expect(askLine(ask, name)).toBe('a request to move door "door-bath" from wall "hall-east" onto wall "ext-east", about 3.2 m east (dragged 3.206 m). Choose the call that makes it.')
  })

  it('refuses a drag that rounds to nothing, a part the floor has not and a part that cannot be dragged', () => {
    expect(() => moveAsk(plan, 'ground', { part: 'spine', from: [4.6, 2], to: [4.63, 3] })).toThrow(/less than 0.05 m the way it can move/)
    expect(() => moveAsk(plan, 'ground', { part: 'door-bath', from: [6, 3.9], to: [6.4, 3.9] })).toThrow(MarkRefused)
    expect(() => moveAsk(plan, 'ground', { part: 'nowhere', from: [0, 0], to: [1, 0] })).toThrow('Floor "ground" has no part "nowhere" to drag.')
    expect(() => moveAsk(plan, 'ground', { part: 'spine', from: [0, 0], to: 'east' })).toThrow('A drag\'s end is [x, y] in plan metres.')
    const curved = twoBedFlat() as { walls: Array<Record<string, unknown>> }
    const spine = curved.walls.find((w) => w['id'] === 'spine')!
    spine['arc'] = { centre: [2, 3.8], sweep: 30 }
    expect(() => moveAsk(curved as unknown as FloorPlan, 'ground', { part: 'spine', from: [4.6, 2], to: [5, 2] })).toThrow(/curved and cannot be dragged/)
  })

  it('keeps the request on an arrow mark, read back from the file as written', () => {
    const made = drawAsk({ file: 'plan.marks.json', record: EMPTY_MARKS, problem: null }, plan, 'ground', { part: 'spine', from: [4.6, 2], to: [5.02, 2], text: 'more living room' })
    expect(made.mark).toMatchObject({ id: 'm1', shape: 'arrow', points: [[4.6, 2], [5.02, 2]], text: 'more living room' })
    expect(markLine(plan, made.mark)).toBe('m1: a request to move wall "spine" about 0.4 m east (dragged 0.42 m). Room "living" ("Living room") grows. The call that makes it: grid_move_room_side with room "living", side "spine", by 0.4. The person wrote: "more living room". Make it with that tool, or decide not to, then answer with what changed or why it did not.')
    const back = marksOf(JSON.parse(JSON.stringify({ revision: 1, next: 2, marks: made.marks })))
    expect(back.marks[0]!.ask).toEqual(made.mark.ask)
    expect(markData(back.marks[0]!)['ask']).toMatchObject({ part: 'spine', way: 'east', about: 0.4 })
    // A request of the wrong shape is dropped, and the arrow kept.
    const bad = marksOf({ marks: [{ ...JSON.parse(JSON.stringify(made.mark)), ask: { part: 'spine', way: 'up' } }] })
    expect(bad.marks[0]!.ask).toBeUndefined()
    expect(askOf({ part: 'spine' })).toBeNull()
  })
})
