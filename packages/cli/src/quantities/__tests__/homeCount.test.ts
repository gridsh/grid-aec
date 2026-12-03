/**
 * CMD-129: homes of every kind counted once, by kind, layout, type and building. Townhouses whose
 * upper floors are in no flat, villas in no flat, stacked flats and rooms in no home.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { countHomes } from '../homeCount'
import { surveyPlan } from '../survey'

function plan(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

/** The stacked flats, both of one type. */
function typed(base: FloorPlan): FloorPlan {
  return parseFloorPlan({ ...base, flatTypes: [{ id: 'one', name: 'One bed' }], flats: (base.flats ?? []).map((f) => ({ ...f, type: 'one' })) })
}

/** Two townhouses side by side: the flats list holds only their ground floors. */
const TOWNHOUSES = [
  'plan "Two townhouses"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground "Ground" level 0',
  'room a-living "A Living" living 5 x 6 at 0,0',
  'room b-living "B Living" living 5 x 6 east of a-living',
  'door a-door in a-living south, 1 from west, 0.9 wide',
  'door b-door in b-living south, 1 from west, 0.9 wide',
  'floor first "First" level 1',
  'room a-bed1 "A Bedroom 1" bedroom 5 x 3 at 0,0',
  'room a-bed2 "A Bedroom 2" bedroom 5 x 3 north of a-bed1',
  'room b-bed1 "B Bedroom 1" bedroom 5 x 3 east of a-bed1',
  'room b-bed2 "B Bedroom 2" bedroom 5 x 3 north of b-bed1',
  'door a-bd between a-bed1 and a-bed2, 1 from west, 0.8 wide',
  'door b-bd between b-bed1 and b-bed2, 1 from west, 0.8 wide',
  'flat A "Townhouse A" rooms a-living',
  'flat B "Townhouse B" rooms b-living',
].join('\n')

/** Two villas, each a building of its own, in no flat; a garage of the first is no home. */
const VILLAS = [
  'plan "Two villas"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'building v1 "Villa 1"',
  'floor v1-ground "Villa 1 ground"',
  'room v1-living "Living" living 6 x 5 at 0,0',
  'room v1-kitchen "Kitchen" kitchen 3 x 5 east of v1-living',
  'room v1-bed "Bedroom" bedroom 4 x 4 north of v1-living',
  'door v1-door in v1-living south, 1 from west, 0.9 wide',
  'door v1-k between v1-living and v1-kitchen, 1 from south, 0.8 wide',
  'door v1-b between v1-living and v1-bed, 1 from west, 0.8 wide',
  'building v2 "Villa 2"',
  'floor v2-ground "Villa 2 ground"',
  'room v2-living "Living" living 6 x 5 at 30,0',
  'room v2-kitchen "Kitchen" kitchen 3 x 5 east of v2-living',
  'room v2-bed1 "Bedroom 1" bedroom 4 x 4 north of v2-living',
  'door v2-door in v2-living south, 1 from west, 0.9 wide',
  'door v2-k between v2-living and v2-kitchen, 1 from south, 0.8 wide',
  'door v2-b between v2-living and v2-bed1, 1 from west, 0.8 wide',
  'floor v2-first "Villa 2 first"',
  'room v2-bed2 "Bedroom 2" bedroom 6 x 5 at 30,0',
].join('\n')

/** Two flats stacked, entered from a common hall, and a bedroom in no flat with no kitchen. */
const STACKED = [
  'plan "Two flats stacked"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground "Ground" level 0',
  'room g-hall "Hall" corridor 2 x 6 at 0,0',
  'room g-living "Living" living 5 x 6 east of g-hall',
  'room g-bed "Bedroom" bedroom 4 x 6 east of g-living',
  'door g-in in g-hall south, 0.5 from west, 0.9 wide',
  'door g-door between g-hall and g-living, 1 from south, 0.9 wide',
  'door g-b between g-living and g-bed, 1 from south, 0.8 wide',
  'floor first "First" level 1',
  'room f-hall "Landing" corridor 2 x 6 at 0,0',
  'room f-living "Living" living 5 x 6 east of f-hall',
  'room f-bed "Bedroom" bedroom 4 x 6 east of f-living',
  'room f-guest "Spare bedroom" bedroom 3 x 3 north of f-hall',
  'door f-door between f-hall and f-living, 1 from south, 0.9 wide',
  'door f-b between f-living and f-bed, 1 from south, 0.8 wide',
  'flat G "Flat G" rooms g-living g-bed',
  'flat F "Flat F" rooms f-living f-bed',
].join('\n')

describe('CMD-129 homes counted by kind, layout and building', () => {
  it('counts a townhouse\'s upper floors in no flat with the flat below them, and calls both townhouses', () => {
    const count = countHomes(surveyPlan(plan(TOWNHOUSES)))
    expect(count.homes.map((h) => [h.flat, h.kind, h.bedrooms, [...h.added].sort()])).toEqual([
      ['A', 'townhouse', 2, ['a-bed1', 'a-bed2']],
      ['B', 'townhouse', 2, ['b-bed1', 'b-bed2']],
    ])
    expect(count.groups).toHaveLength(1)
    expect(count.groups[0]).toMatchObject({ kind: 'townhouse', bedrooms: 2, homes: 2 })
    expect(count.byLayout).toEqual([{ bedrooms: 2, homes: 2, share: 1 }])
    // Net: the living room and the two bedrooms, all lived in.
    expect(count.homes[0]!.net).toBeCloseTo(count.homes[0]!.living, 6)
    expect(count.homes[0]!.net).toBeGreaterThan(50)
    expect(count.loose).toEqual([])
  })

  it('counts each villa in no flat as a house of its building, on one floor or two', () => {
    const count = countHomes(surveyPlan(plan(VILLAS)))
    expect(count.homes.map((h) => [h.name, h.kind, h.bedrooms, h.building, h.floors])).toEqual([
      ['Villa 1', 'house', 1, 'v1', ['v1-ground']],
      ['Villa 2', 'house', 2, 'v2', ['v2-ground', 'v2-first']],
    ])
    expect(count.groups.map((g) => [g.buildingName, g.kind, g.bedrooms, g.homes])).toEqual([
      ['Villa 1', 'house', 1, 1],
      ['Villa 2', 'house', 2, 1],
    ])
    expect(count.byKind).toEqual([{ kind: 'house', homes: 2, share: 1 }])
  })

  it('calls stacked flats flats, groups them by type, and names a bedroom in no home', () => {
    const count = countHomes(surveyPlan(typed(plan(STACKED))))
    expect(count.homes.map((h) => [h.flat, h.kind, h.bedrooms, h.typeName])).toEqual([
      ['G', 'flat', 1, 'One bed'],
      ['F', 'flat', 1, 'One bed'],
    ])
    expect(count.groups).toHaveLength(1)
    expect(count.groups[0]).toMatchObject({ kind: 'flat', bedrooms: 1, typeName: 'One bed', homes: 2 })
    expect(count.loose).toEqual(['f-guest'])
    expect(count.total.homes).toBe(2)
  })

  it('adds the homes massing floors state, apart', () => {
    const base = plan(STACKED)
    const massing = { ...base, floors: [...(base.floors ?? []), { id: 'top', name: 'Top', level: 2, outline: [[0, 0], [11, 0], [11, 6], [0, 6]], homes: 3 }] } as FloorPlan
    const count = countHomes(surveyPlan(parseFloorPlan(massing)))
    expect(count.stated).toBe(3)
    expect(count.total.homes).toBe(2)
  })
})
