/** WRT-110: the variants of one house type, written in one unit and counted as one product. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { planFlatTypes } from '../../geometry/flats'
import { compileRoomsText } from '../compile'

const VILLAS = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit villa flat "Villa" "Villa {n}"',
  '  room living "Living" living 5 x 4',
  '  room kitchen "Kitchen" kitchen 3 x 4 east of living',
  '  door front in living south, centred, 0.9 wide',
  '  door dk between living and kitchen, centred, 0.8 wide',
  'variant 2bed',
  '  room bed1 "Bedroom 1" bedroom 5 x 3.5 north of living',
  '  room bed2 "Bedroom 2" bedroom 3 x 3.5 north of kitchen',
  '  door d1 between living and bed1, centred, 0.8 wide',
  '  door d2 between kitchen and bed2, centred, 0.8 wide',
  'variant 3bed',
  '  room bed1 "Bedroom 1" bedroom 3 x 3.5 north of living',
  '  room bed2 "Bedroom 2" bedroom 2.45 x 3.5 east of bed1',
  '  room bed3 "Bedroom 3" bedroom 2.45 x 3.5 east of bed2',
  '  door d1 between living and bed1, centred, 0.8 wide',
  '  door d2 between living and bed2, centred, 0.8 wide',
  '  door d3 between kitchen and bed3, centred, 0.8 wide',
  'end',
  'place villa.2bed as V1 at 0,0',
  'place villa.3bed as V2 east of V1 gap 2',
  'place villa.3bed as V3 east of V2 gap 2',
].join('\n')

describe('the variants of one house type', () => {
  it('places each variant as a flat type of its own that names its product and its variant', () => {
    const result = compileRoomsText(VILLAS)
    expect(result.problems).toEqual([])
    const plan = parseFloorPlan(result.plan)
    expect(plan.flatTypes).toEqual([
      { id: 'villa.2bed', name: 'Villa', product: 'villa', variant: '2bed' },
      { id: 'villa.3bed', name: 'Villa', product: 'villa', variant: '3bed' },
    ])
    expect(plan.flats!.map((f) => [f.id, f.name, f.type, f.rooms.length])).toEqual([
      ['V1', 'Villa V1', 'villa.2bed', 4],
      ['V2', 'Villa V2', 'villa.3bed', 5],
      ['V3', 'Villa V3', 'villa.3bed', 5],
    ])
    expect(planFlatTypes(plan).map((t) => [t.id, t.product, t.variant])).toEqual([['villa.2bed', 'villa', '2bed'], ['villa.3bed', 'villa', '3bed']])
  })

  it('refuses the product placed alone, a variant of a unit that is no flat type, one written twice and one with no line', () => {
    expect(compileRoomsText(VILLAS.replace('place villa.2bed as V1', 'place villa as V1')).plan).toBeNull()
    const notFlat = compileRoomsText(VILLAS.replace('unit villa flat "Villa" "Villa {n}"', 'unit villa'))
    expect(notFlat.problems[0]!.message).toContain("unit 'villa' has variants, and a variant is of a flat type")
    const twice = compileRoomsText(VILLAS.replace('variant 3bed', 'variant 2bed'))
    expect(twice.problems[0]!.message).toContain("variant '2bed' of unit 'villa' is written twice, first on line 7")
    const empty = compileRoomsText(VILLAS.replace("variant 3bed", "variant 4bed\nvariant 3bed"))
    expect(empty.problems[0]!.message).toContain("variant '4bed' of unit 'villa' has no line of its own")
    expect(compileRoomsText(VILLAS.replace('variant 2bed', 'variant two.bed')).problems[0]!.message).toContain("not 'two.bed'")
  })
})
