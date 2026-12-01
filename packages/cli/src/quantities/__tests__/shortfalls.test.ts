/**
 * ARE-123: one list of shortfalls against the person's own figures, read from the brief's lines.
 *
 * - A door short of a door width scoped to one room, and a corridor short of a corridor width, are
 *   each listed with their part, floor, measured, target, short by and place.
 * - A door outside the rooms the figure is for is not listed, and the access measure no longer
 *   sets it under the figure, so the two never give two verdicts.
 * - grid_measure what=access against=brief answers the list alone; against is refused elsewhere.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { parseBrief } from '../../brief/brief'
import { accessAnswer } from '../access'
import { planShortfalls, shortfallsText, type Shortfall } from '../shortfalls'
import { surveyPlan } from '../survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const ROOMS = `walls outside 0.3 inside 0.1 height 2.6
room office "Office" office 4 x 4
room hall "Hall" corridor 1.1 x 8 east of office
room store "Store" storage 3 x 3 east of hall
door d1 between hall and office, 0.5 from south, 0.8 wide
door d2 between hall and store, 0.5 from south, 0.8 wide`

const written = (): FloorPlan => {
  const result = compileRoomsText(ROOMS)
  expect(result.problems).toEqual([])
  return result.plan as unknown as FloorPlan
}

const RAW = {
  figures: {
    door_width: { value: 0.9, rooms: ['Office'], level: 'must', source: 'given', quote: 'office doors 90 cm clear' },
    corridor_width: { value: 1.2, level: 'must', source: 'given', quote: 'corridors 1.2 m' },
  },
}
const BRIEF = parseBrief(RAW, { versionNeeded: false })

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

describe('one list of shortfalls against the person\'s figures (ARE-123)', () => {
  it('lists the scoped door and the corridor with part, floor, measured, target, short by and place', () => {
    const plan = written()
    const list = planShortfalls(plan, BRIEF)
    expect(list.map((s) => `${s.wish}:${s.parts.map((p) => p.id).join(',')}`).sort()).toEqual(['corridor_width:hall', 'door_width:d1'])
    const door = list.find((s) => s.wish === 'door_width')!
    expect(door.what).toBe('clear width')
    expect(door.target).toBe(0.9)
    expect(door.limit).toBe('least')
    expect(door.measured).toBeCloseTo(0.75, 6)
    expect(door.shortBy).toBeCloseTo(0.15, 6)
    expect(door.under).toBe(true)
    expect(door.floor).not.toBeNull()
    expect(door.parts[0]!.place).toBe('middle')
    expect(door.parts[0]!.at).not.toBeNull()
    expect(door.parts[0]!.name).toBe('door "d1" ("Office" to "Hall")')
    const hall = list.find((s) => s.wish === 'corridor_width')!
    expect(hall.measured).toBeCloseTo(1.1, 6)
    expect(hall.shortBy).toBeCloseTo(0.1, 6)
    expect(hall.parts[0]!.place).toBe('narrowest')
    const text = shortfallsText(list, 'plan.brief.json')
    expect(text[0]).toContain('Short of the person\'s own figures in the brief "plan.brief.json": 2')
    expect(text.join('\n')).toMatch(/door "d1" \("Office" to "Hall"\), floor "[^"]+": clear width drawn 0\.75 m, your figure at least 0\.9 m, short by 0\.15 m, its middle at \(/)
  })

  it('keeps the access measure to the same verdict: no door outside the figure\'s rooms is set under it', () => {
    const plan = written()
    const access = accessAnswer(surveyPlan(plan), { yours: BRIEF.figures, code: () => null }, (v) => `${v.toFixed(2)} m`, 'plan.brief.json')
    const short = access.data.doors.filter((d) => d.against.some((a) => a.short)).map((d) => d.id)
    expect(short).toEqual(['d1'])
    expect(access.data.shortfalls.map((s: Shortfall) => s.wish).sort()).toEqual(['corridor_width', 'door_width'])
    expect(access.lines.join('\n')).toContain('Short of your figures, as the brief\'s lines measure them: 2.')
  })

  it('answers grid_measure what=access against=brief with the list alone, and refuses against elsewhere', async () => {
    b = bench({ 'plan.json': written() as unknown as Record<string, unknown> })
    const wrote = await b.call('grid_write_brief', { plan: 'plan.json', brief: RAW })
    expect(wrote.isError, wrote.text).toBe(false)
    const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'access', against: 'brief' })
    expect(reply.isError, reply.text).toBe(false)
    const answer = (reply.data as { answer: { against: string; shortfalls: Shortfall[] } }).answer
    expect(answer.against).toBe('brief')
    expect(answer.shortfalls.map((s) => s.parts[0]!.id).sort()).toEqual(['d1', 'hall'])
    expect(reply.text).toContain('short by')
    const refused = await b.call('grid_measure', { plan: 'plan.json', what: 'room', room: 'office', against: 'brief' })
    expect(refused.isError).toBe(true)
  })

  it('says when nothing falls short, and when there is no brief', () => {
    expect(shortfallsText([], 'plan.brief.json')[0]).toContain('Nothing drawn is short')
    expect(shortfallsText([], null)[0]).toContain('No brief is kept beside the plan')
  })
})
