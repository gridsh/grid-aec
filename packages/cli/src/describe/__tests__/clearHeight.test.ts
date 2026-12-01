/**
 * SHT-36: a clear height a floor or a room states is said for a person, with the depth under the
 * eaves it is set under, and for an agent as one `CLEAR` line; a plan with none says nothing more.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { describeText } from '../card'
import { planFacts } from '../facts'

function shed(edit: (raw: { floors: Record<string, unknown>[]; rooms: Record<string, unknown>[] }) => void = () => {}): FloorPlan {
  const raw = structuredClone(
    compileRoomsText(['walls outside 0.3 inside 0.15', 'floor ground "Ground" level 0 height 13.5', 'room shed "Shed" storage 30 x 20 at 0,0', 'room office "Office" office 6 x 4 north of shed align west'].join('\n')).plan
  ) as unknown as { floors: Record<string, unknown>[]; rooms: Record<string, unknown>[] }
  edit(raw)
  return parseFloorPlan(raw)
}

describe('a clear height, described (SHT-36)', () => {
  it('says a floor\'s under the eaves of the roof it states, with the depth between', () => {
    const plan = shed((raw) => Object.assign(raw.floors[0]!, { clearHeight: 12, roof: { shape: 'flat', eaves: 13.5 } }))
    const lines = describeText(planFacts(plan), 'rooms', 'person').split('\n')
    expect(lines).toContain('Clear height to the underside of the structure: Ground 12 m, 1.5 m under the eaves at 13.5 m.')
  })

  it('says a room\'s own, and one that stands above the underside over its storey', () => {
    const plan = shed((raw) => {
      raw.floors[0]!.clearHeight = 12
      Object.assign(raw.rooms.find((r) => r.id === 'office')!, { clearHeight: 14 })
    })
    const text = describeText(planFacts(plan), 'rooms', 'person')
    expect(text).toContain('Ground 12 m, 1.5 m under the underside over the storey at 13.5 m; Office 14 m, not under the underside over the storey at 13.5 m.')
    expect(describeText(planFacts(plan), 'rooms', 'agent')).toContain('CLEAR ground 12 under underside 13.5 depth 1.5, office 14 under underside 13.5 depth -')
  })

  it('says nothing more on a plan that states none', () => {
    const facts = planFacts(shed())
    expect(describeText(facts, 'rooms', 'person')).not.toContain('Clear height to')
    expect(describeText(facts, 'rooms', 'agent')).not.toContain('CLEAR')
  })
})
