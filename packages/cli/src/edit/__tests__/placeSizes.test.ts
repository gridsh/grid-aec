import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { safeParseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { addOpening } from '../addOpening'
import { splitRoom } from '../split'
import { zoneLines } from '../zoneLines'

/**
 * MSG-44: a door, a window or a wall added with no size takes the plan's place's: 3 ft by 6 ft
 * 8 in and a 4 1/2 in wall in the United States, Grid's metric sizes elsewhere.
 */

function planIn(extra: Partial<FloorPlan>): FloorPlan {
  const plan = compileRoomsText('room living "Living" living 5 x 4\nroom bed "Bedroom" bedroom 3.5 x 4 east of living').plan!
  return safeParseFloorPlan({ ...plan, ...extra })!
}

/** To a tenth of an inch: an edit writes a width to the millimetre. */
const inches = (metres: unknown): number => Math.round(((metres as number) / 0.0254) * 10) / 10

describe('sizes left out of an edit, by the place (MSG-44)', () => {
  it('a door added in the United States is 3 ft by 6 ft 8 in, and a window 4 ft by 4 ft on a 3 ft sill', () => {
    const survey = surveyPlan(planIn({ site: { country: 'US' } } as Partial<FloorPlan>))
    const door = addOpening(survey, { type: 'door', room: 'living', between: 'bed' }).addOpenings![0]!
    expect([inches(door['width']), inches(door['height'])]).toEqual([36, 80])
    const window = addOpening(survey, { type: 'window', room: 'living', side: 'south' }).addOpenings![0]!
    expect([inches(window['width']), inches(window['height']), inches(window['sill'])]).toEqual([48, 48, 36])
  })

  it('a door added to a plan in feet with no country takes the same; one with no place keeps 0.9 by 2.1 m', () => {
    const feet = addOpening(surveyPlan(planIn({ display: { length: 'ft-in' } })), { type: 'door', room: 'living', between: 'bed' }).addOpenings![0]!
    expect(inches(feet['height'])).toBe(80)
    const metric = addOpening(surveyPlan(planIn({})), { type: 'door', room: 'living', between: 'bed' }).addOpenings![0]!
    expect([metric['width'], metric['height']]).toEqual([0.9, 2.1])
  })

  it('a room split in the United States gets a 4 1/2 in wall and a 2 ft 8 in door 6 ft 8 in high', () => {
    const patch = splitRoom(surveyPlan(planIn({ site: { country: 'US' } } as Partial<FloorPlan>)), 'living', { side: 'west', size: 2, newRoom: { id: 'study', name: 'Study' } })
    const wall = patch.addWalls![0]!
    expect(inches(wall['thickness'])).toBe(4.5)
    const door = patch.addOpenings![0]!
    expect([inches(door['width']), inches(door['height'])]).toEqual([32, 80])
  })

  it('a zone line split in the United States draws the split\'s 4 1/2 in wall too', () => {
    const plan = safeParseFloorPlan({ ...compileRoomsText('room hall "Hall" corridor 20 x 2').plan!, site: { country: 'US' } })!
    const survey = surveyPlan(plan)
    const xs = survey.rooms[0]!.polygon.map((p) => p.x)
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2
    const patch = zoneLines(survey, { axis: 'x', zones: [{ id: 'a', to: middle }, { id: 'b', from: middle }] })
    expect(patch.addWalls!.map((wall) => inches(wall['thickness']))).toEqual([4.5])
  })
})
