/**
 * LVL-53: a room whose floor slopes by its spot levels says how far it falls and how high its level
 * ceiling stands over the floor's highest and lowest points, with no step at its door.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { genkanFlat } from '@ongrid/floorplan/test-support/plans'
import { describeText } from '../card'
import { planFacts } from '../facts'

const line = (text: string, start: string): string => text.split('\n').find((l) => l.startsWith(start)) ?? ''

function falling() {
  const plan = genkanFlat(0)
  // Level along y, 40 mm down over the genkan's 1.35 m from its face on the hall to the front wall's face.
  const genkan = { ...plan.rooms[0]!, height: 2.4, spotLevels: [{ at: [1.45, 1.5], level: 0 }, { at: [0.1, 1.5], level: -0.04 }] }
  return parseFloorPlan({ ...plan, rooms: [genkan, plan.rooms[1]!] })
}

describe("a sloping floor, described (LVL-53)", () => {
  it('says the fall and the height under the level ceiling, and no step', () => {
    const facts = planFacts(falling())
    const genkan = facts.floors[0]!.rooms.find((room) => room.id === 'genkan')!
    expect(genkan.fall!.by).toBeCloseTo(0.04, 9)
    expect(genkan.fall!.least).toBeCloseTo(2.4, 9)
    expect(genkan.fall!.most).toBeCloseTo(2.44, 9)
    expect(genkan.steps).toBeUndefined()
    const text = describeText(facts, 'rooms', 'person')
    expect(line(text, 'Genkan:')).toContain('Its floor falls 40 mm across it, under a level ceiling 2.4 to 2.44 m above it.')
    expect(line(text, 'Genkan:')).not.toContain('mm below')
    expect(line(text, 'Hall:')).not.toContain('falls')
  })

  it('gives an agent the fall in metres', () => {
    expect(describeText(planFacts(falling()), 'rooms', 'agent')).toContain(' fall:0.04')
  })
})
