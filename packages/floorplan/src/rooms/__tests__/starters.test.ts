/** WRT-110: a typical home started from its kind and size, as rooms text that writes a plan. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { validatePlan } from '../../geometry'
import { compileRoomsText } from '../compile'
import { starterRoomsText, StarterRefused, type HomeStarter } from '../starters'

/** The home's rooms text compiled: no problem, no fault the drawing check calls an error, every room with a way in. */
function writes(asked: HomeStarter): { text: string; rooms: string[] } {
  const made = starterRoomsText(asked)
  const result = compileRoomsText(made.text)
  expect(result.problems, `${JSON.stringify(asked)}\n${made.text}`).toEqual([])
  expect(result.warnings.map((w) => w.code), JSON.stringify(asked)).toEqual([])
  const plan = parseFloorPlan(result.plan)
  expect(validatePlan(plan).issues.filter((i) => i.severity === 'error'), JSON.stringify(asked)).toEqual([])
  const rooms = plan.rooms.map((r) => r.id)
  // Every room but the halls and the stairs has a door or an opening of its own.
  for (const room of plan.rooms.filter((r) => !['corridor', 'stair'].includes(r.use ?? ''))) {
    expect(made.text, `${room.id} in ${JSON.stringify(asked)}`).toMatch(new RegExp(`^door d-${room.id} `, 'm'))
  }
  return { text: made.text, rooms }
}

describe('a home started from its kind and size', () => {
  it('writes the townhouse asked for: 20 ft wide, two storeys, two bedrooms, two and a half bathrooms, a garage at the front', () => {
    const { text, rooms } = writes({ kind: 'townhouse', storeys: 2, width: '20ft', beds: 2, baths: 2.5, garage: 1, garageAt: 'front' })
    expect(text).toContain('display ft-in area ft2')
    expect(text).toContain('walls outside 6in inside 4in height 9ft')
    expect(text).toContain('room garage "Garage" garage 11ft4in x 20ft at 0,0')
    expect(text).toContain('door garage-door in garage south, centred, 8ft wide, garage')
    expect(text).toContain('stair st from ground to first in stair, 3ft wide, straight, runs north')
    expect(rooms.filter((r) => r.startsWith('bed'))).toEqual(['bed1', 'bed2'])
    expect(rooms).toEqual(expect.arrayContaining(['wc', 'ensuite', 'bath', 'kitchen', 'living', 'hall', 'landing']))
    // Windows of an attached home look to the front or the back only.
    expect(text).not.toMatch(/^window .* (east|west),/m)
  })

  it('lays every kind out over its bedrooms, bathrooms, garages and frontages with no problem', () => {
    const cases: HomeStarter[] = []
    for (const beds of [1, 2, 3, 4]) for (const baths of [1, 1.5, 2, 2.5, 3]) for (const garage of [0, 1]) cases.push({ kind: 'townhouse', beds, baths, garage, width: '6.4' })
    for (const beds of [2, 3, 4, 5]) for (const baths of [1, 2, 2.5, 3.5]) for (const garage of [0, 1, 2]) cases.push({ kind: 'detached', beds, baths, garage, width: '13', garageAt: garage === 1 ? 'rear' : 'front' })
    for (const beds of [1, 2, 3]) for (const baths of [1, 1.5, 2]) cases.push({ kind: 'flat', beds, baths })
    for (const beds of [2, 3, 4]) for (const baths of [1, 2]) cases.push({ kind: 'bungalow', beds, baths, garage: 1 })
    cases.push({ kind: 'townhouse', storeys: 3, beds: 3, baths: 2.5, garage: 1, width: '22ft' }, { kind: 'detached', width: '34ft', beds: 4, baths: 2.5, garage: 2 }, { kind: 'detached', storeys: 3, beds: 6, baths: 4, width: '11' })
    for (const asked of cases) writes(asked)
  })

  it('says what it assumed, in metres unless the frontage is in feet', () => {
    const made = starterRoomsText({ kind: 'townhouse' })
    expect(made.assumed).toEqual(['3 bedrooms, as none were asked for.', '2 bathrooms, as none were asked for.', '2 storeys, as none were asked for.', 'A frontage of 6.1 m, as none was asked for.'])
    expect(made.text).toContain('walls outside 0.3 inside 0.1 height 2.7')
    expect(made.width).toBeCloseTo(6.1)
  })

  it('refuses a frontage too narrow, too many bedrooms for its storeys, a flat with a garage and a kind it has not', () => {
    const refused = (asked: HomeStarter): string => {
      try {
        starterRoomsText(asked)
      } catch (error) {
        expect(error).toBeInstanceOf(StarterRefused)
        return (error as Error).message
      }
      throw new Error('not refused')
    }
    expect(refused({ kind: 'townhouse', width: '14ft', garage: 1 })).toBe('A townhouse 14ft wide is too narrow for what is asked beside its hall and stair: it needs at least 18ft8in. Ask for a wider frontage, or a smaller garage.')
    expect(refused({ kind: 'townhouse', storeys: 2, beds: 4, garage: 1 })).toContain('no room for 4 bedrooms each with a window to the front or the back')
    expect(refused({ kind: 'flat', garage: 1 })).toContain('A flat has no garage of its own')
    expect(refused({ kind: 'castle' as HomeStarter['kind'] })).toContain("not 'castle'")
    expect(refused({ kind: 'detached', baths: 2.25 })).toContain('in halves')
  })
})
