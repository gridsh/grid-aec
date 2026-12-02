/**
 * SHT-56: a section says when the floors it cuts at different levels have no stair joining them.
 */
import { describe, expect, it } from 'vitest'
import { edit, stairHouse, stairRoomHouse, twoFloorHouse } from '../../test-support/plans'
import { planSection, type SectionLine } from '../section'
import { unjoinedLevels } from '../sectionJoins'

const ACROSS: SectionLine = { from: { x: -1, y: 2 }, to: { x: 5, y: 2 }, toward: 'left' }
const noted = (plan: Parameters<typeof planSection>[0]): string[] => planSection(plan, ACROSS).assumed.filter((a) => a.kind === 'no-join').map((a) => a.words)

describe('a section across floors nothing joins', () => {
  it('says so when two floors cut at different levels have no stair', () => {
    const words = noted(twoFloorHouse())
    expect(words).toHaveLength(1)
    expect(words[0]).toMatch(/No stair or ramp is stated between two floors/)
  })

  it('keeps quiet when a stair is stated between them', () => {
    expect(noted(stairHouse())).toEqual([])
  })

  it('keeps quiet when a ramp joins them', () => {
    const plan = edit(twoFloorHouse(), (copy) => {
      copy.ramps = [{ id: 'r1', from: 'ground', to: 'first', width: 3, run: [[0.6, 0.6], [0.6, 3.4]] }] as never
    })
    expect(noted(plan)).toEqual([])
  })

  it('keeps quiet when stair rooms stand on both floors (the stair-room note speaks)', () => {
    expect(noted(stairRoomHouse())).toEqual([])
  })

  it('counts a chain of stairs as joining the floors along it', () => {
    const levels = [{ floor: 'a', level: 0 }, { floor: 'b', level: 3 }, { floor: 'c', level: 6 }]
    expect(unjoinedLevels({ stairs: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }], rooms: [] } as never, levels)).toEqual([])
    expect(unjoinedLevels({ stairs: [{ from: 'a', to: 'b' }], rooms: [] } as never, levels)).toEqual([{ lower: 'b', upper: 'c' }])
  })

  it('ignores floors at the same level', () => {
    expect(unjoinedLevels({ rooms: [] } as never, [{ floor: 'a', level: 0 }, { floor: 'b', level: 0.001 }])).toEqual([])
  })
})
