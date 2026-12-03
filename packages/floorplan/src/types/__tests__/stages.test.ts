/**
 * CMD-138 (C39): the stages of the work kept in the plan, in `stages`: read as the file states
 * them, refused where a stage is not one, and a plan with none read exactly as before.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, isWorkDay, parseFloorPlan } from '../floorplan'

const walls = [
  { id: 's', start: [0, 0], end: [4, 0] },
  { id: 'e', start: [4, 0], end: [4, 3] },
  { id: 'n', start: [4, 3], end: [0, 3] },
  { id: 'w', start: [0, 3], end: [0, 0] },
]
const plan = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: '1',
  walls,
  rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [],
  ...extra,
})
const problems = (raw: Record<string, unknown>): string[] => {
  const read = FloorPlanSchema.safeParse(raw)
  return read.success ? [] : read.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
}

describe('the stages of the work in the plan (C39)', () => {
  it('are read as the file states them, in order', () => {
    const stages = [
      { id: 'one', name: 'Kitchen', start: '2027-03-01', end: '2027-04-30' },
      { id: 'two', name: 'Study', start: '2027-05-01', builds: ['n'], removes: ['w', 'not-a-part'] },
    ]
    expect(parseFloorPlan(plan({ stages })).stages).toEqual(stages)
  })

  it('leaves a plan with none as it was', () => {
    expect(parseFloorPlan(plan()).stages).toBeUndefined()
  })

  it('refuses two stages with one id, a day that is no day and a stage ending before it starts', () => {
    expect(problems(plan({ stages: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] }))).toEqual(['stages.1.id: is the id of another stage: give each its own'])
    expect(problems(plan({ stages: [{ id: 'a', name: 'A', start: '2027-02-30' }] }))).toEqual(['stages.0.start: is not a day written YYYY-MM-DD'])
    expect(problems(plan({ stages: [{ id: 'a', name: 'A', start: '2027-06-30', end: '2027-03-01' }] }))).toEqual(["stages.0.end: is before the stage's start (2027-06-30)"])
    expect(problems(plan({ stages: [{ id: 'a', name: '  ' }] }))).toHaveLength(1)
  })

  it('reads a day only when it is one', () => {
    expect(isWorkDay('2028-02-29')).toBe(true)
    expect(isWorkDay('2027-02-29')).toBe(false)
    expect(isWorkDay('2027-3-1')).toBe(false)
  })
})
