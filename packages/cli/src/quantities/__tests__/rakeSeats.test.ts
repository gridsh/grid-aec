/** LVL-43: a raked floor's rows in the seat count. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { lectureHall, unraked } from '@ongrid/floorplan/test-support/plans'
import { surveyPlan } from '../survey'
import { planSeating, seatingAnswer } from '../seats'
import { chair } from './seatingPlan'

/** Four chairs on row 1 (y 2.15 to 3.05), two on row 8 (y 8.45 to 9.35) and one on the flat floor in front. */
const ITEMS = [
  chair('r1a', 2, 2.6), chair('r1b', 3, 2.6), chair('r1c', 4, 2.6), chair('r1d', 5, 2.6),
  chair('r8a', 2, 8.9), chair('r8b', 3, 8.9),
  chair('front', 6, 1),
]

const survey = (items: unknown[] = ITEMS, plan = lectureHall()) => surveyPlan(parseFloorPlan({ ...plan, items }))

describe('a raked floor in the seat count (LVL-43)', () => {
  it('gives each row its level, depth, width, the seats on it and the seats it has room for', () => {
    const { rakes } = planSeating(survey())
    expect(rakes).toHaveLength(1)
    const rake = rakes[0]!
    expect(rake.room).toBe('hall')
    expect(rake.front).toBe('hall-s')
    expect(rake.rows).toHaveLength(8)
    expect(rake.rows.map((row) => row.seats)).toEqual([4, 0, 0, 0, 0, 0, 0, 2])
    expect(rake.rows[7]!.level).toBeCloseTo(1.05)
    expect(rake.rows[0]!.depth).toBeCloseTo(0.9)
    expect(rake.rows[0]!.width).toBeCloseTo(11.7)
    // 11.7 m at Grid's 0.6 m a seat: 19 seats a row.
    expect(rake.rows.map((row) => row.roomFor)).toEqual(Array(8).fill(19))
    expect(rake.seats).toBe(6)
    expect(rake.roomFor).toBe(152)
  })

  it('adds the room\'s own offset to each row\'s level', () => {
    const plan = lectureHall()
    const raised = { ...plan, rooms: [{ ...plan.rooms[0]!, floorOffset: 0.3 }] }
    expect(planSeating(survey(ITEMS, raised)).rakes[0]!.rows[0]!.level).toBeCloseTo(0.3)
  })

  it('says the rows in the answer, for the plan and for the room', () => {
    const whole = seatingAnswer(survey())
    expect(whole.lines.join('\n')).toContain('"Lecture hall" is raked in 8 rows from "hall-s": seats on the rows 6; their widths have room for 152 at 0.60 m a seat.')
    expect(whole.lines.join('\n')).toContain('Row 8: 1.05 m above its storey\'s floor, 0.90 m deep and 11.70 m wide; seats 2, room for 19.')
    expect(whole.data['rakes']).toHaveLength(1)
    const one = seatingAnswer(survey(), 'hall')
    expect(one.lines.some((line) => line.includes('raked in 8 rows'))).toBe(true)
    expect(one.data['rakes']).toHaveLength(1)
  })

  it('says nothing of rows in a plan without a rake', () => {
    const plan = lectureHall()
    const plain = unraked(plan.rooms[0]!)
    const answer = seatingAnswer(survey(ITEMS, { ...plan, rooms: [plain] }))
    expect(answer.data['rakes']).toBeUndefined()
    expect(answer.lines.join('\n')).not.toContain('raked')
  })
})
