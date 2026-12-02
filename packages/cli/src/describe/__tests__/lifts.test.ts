/**
 * LVL-54: a stack of lift rooms is one lift. `grid describe` says each lift once, by name, with
 * the floors it serves (two shafts side by side no longer read as one run, nor six rooms as six
 * lifts), and a brief's count of lifts counts lifts, an inclined lift among them.
 */
import { describe, expect, it } from 'vitest'
import { liftBlock } from '@ongrid/floorplan/test-support/liftBlock'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { planFacts } from '../facts'
import { describeText } from '../card'
import { parseBrief } from '../../brief/brief'
import { briefLines } from '../../brief/lines'

const liftWish = (count: number, quote = `${count} lifts`) => parseBrief({ rooms: [{ use: 'lift', count, level: 'must', source: 'given', quote }] }, { versionNeeded: false })

describe('describe says each lift once (LVL-54)', () => {
  const facts = planFacts(liftBlock())

  it('knows two lifts of six floors each', () => {
    expect(facts.connections.liftList.map((l) => [l.name, l.floors.length])).toEqual([['Lift A', 6], ['Lift B', 6]])
  })

  it('names each lift with its lowest and highest floor, for a person and for an agent', () => {
    const person = describeText(facts, 'rooms', 'person')
    expect(person).toContain('the lift "Lift A" runs from Level 0 to Level 5')
    expect(person).toContain('the lift "Lift B" runs from Level 0 to Level 5')
    const agent = describeText(facts, 'rooms', 'agent')
    expect(agent).toContain('lift f0-a "Lift A" f0->f1->f2->f3->f4->f5')
    expect(agent).toContain('lift f0-b "Lift B" f0->f1->f2->f3->f4->f5')
  })

  it('says an inclined lift as a lift, not as a stair of risers', () => {
    const plan: FloorPlan = { ...twoFloorHouse(), stairs: [{ id: 'hl', name: 'Hill lift', kind: 'inclined-lift', from: 'ground', to: 'first', width: 1.2, run: [[2, 0.6], [2, 3.4]] }] }
    const person = describeText(planFacts(plan), 'rooms', 'person')
    expect(person).toContain('the inclined lift "Hill lift" runs on its slope from Ground floor up to First floor')
    expect(person).not.toContain('"Hill lift" from')
  })
})

describe('a brief counts lifts, not lift rooms (LVL-54)', () => {
  it('meets "2 lifts" with two shafts of six rooms each, and says how it counted', () => {
    const line = briefLines(liftBlock(), liftWish(2)).find((l) => l.wish === 'rooms')!
    expect(line.state).toBe('met')
    expect(line.drawn).toBe('2')
    expect(line.text).toContain('drawn 2 (Lift A, Lift B), each lift counted once: 12 lift rooms on floor after floor make 2')
    expect(line.parts?.map((p) => p.id)).toEqual(['f0-a', 'f0-b'])
  })

  it('misses "12 lifts" drawn as twelve lift rooms in two stacks', () => {
    expect(briefLines(liftBlock(), liftWish(12)).find((l) => l.wish === 'rooms')!.state).not.toBe('met')
  })

  it('counts an inclined lift among the lifts', () => {
    const plan: FloorPlan = { ...liftBlock(), stairs: [{ id: 'hl', name: 'Hill lift', kind: 'inclined-lift', from: 'f0', to: 'f1', width: 1.2, run: [[1, 0.6], [1, 3.4]] }] }
    const line = briefLines(plan, liftWish(3)).find((l) => l.wish === 'rooms')!
    expect(line.drawn).toBe('3')
    expect(line.text).toContain('(Lift A, Lift B, Hill lift)')
  })
})
