/**
 * ARE-125: the mix of a building's units by type, for any kind of building, in its own words:
 * storage units placed as flats in a warehouse, a hotel's rooms by their type, an office's suites,
 * a hall's stands, and a block of flats as before.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { duplexHouse } from '@ongrid/floorplan/test-support/plans'
import { holdsHomes, optionRow } from '../compare'
import { surveyPlan } from '../survey'
import { mixWord, unitMix, unitMixCsv } from '../unitMix'

function compiled(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

/** Lockers of two sizes on two floors, placed as units of a flats list. */
const STORAGE = (building: string): string => [
  'plan "Self storage"',
  `building ${building}`,
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit small flat "Locker S" "S{n}"',
  '  room box "S{n}" storage 2 x 2',
  'end',
  'unit large flat "Locker L" "L{n}"',
  '  room box "L{n}" storage 4 x 2',
  'end',
  'floor ground "Ground floor" level 0',
  'repeat small 3 east as A at 0,0',
  'repeat large 1 east as B north of A1',
  'floor first "First floor" level 1',
  'repeat small 2 east as C at 0,0',
].join('\n')

/** A hotel's rooms by the firm's own type, and a corridor with none. */
const HOTEL = [
  'plan "Hotel"',
  'building hotel',
  'walls outside 0.3 inside 0.1 height 2.7',
  'room k1 "101" bedroom 4 x 5 type "King"',
  'room k2 "102" bedroom 4 x 5 east of k1 type "King"',
  'room t1 "103" bedroom 3 x 5 east of k2 type "Twin"',
  'room hall "Corridor" corridor 11 x 1.5 south of k1',
].join('\n')

describe('ARE-125 the unit mix', () => {
  it('gives a warehouse\'s storage units by type, share, area, average and floor, with no bedrooms', () => {
    const mix = unitMix(surveyPlan(compiled(STORAGE('warehouse'))))
    expect(mix.source).toBe('flats')
    expect(mix.word).toBe('units')
    expect(mix.rows.map((r) => [r.type, r.name, r.count])).toEqual([['small', 'Locker S', 5], ['large', 'Locker L', 1]])
    const small = mix.rows[0]!
    expect(small.share).toBeCloseTo(5 / 6, 9)
    expect(small.area).toBeCloseTo(20, 6)
    expect(small.each).toBeCloseTo(4, 6)
    expect(small.floors.map((f) => [f.floorName, f.count])).toEqual([['Ground floor', 3], ['First floor', 2]])
    expect(small.floors[1]!.area).toBeCloseTo(8, 6)
    expect(Object.hasOwn(small, 'bedrooms')).toBe(false)
    expect(mix.total).toMatchObject({ count: 6 })
    expect(mix.total.area).toBeCloseTo(28, 6)
    expect(mix.rules.join(' ')).toContain('They are called units')
    const csv = unitMixCsv(mix).split('\n')
    expect(csv[0]).toBe('row,type,name,units,share %,area m2,area sq ft,average m2,mirrored,Ground floor units,Ground floor m2,First floor units,First floor m2')
    expect(csv[1]).toMatch(/^type,small,Locker S,5,83\.3\d*,20,215\.\d+,4,0,3,12,2,8$/)
    expect(csv.find((line) => line.startsWith('total,'))).toMatch(/^total,,all units,6,100,28,/)
    expect(csv.join('\n')).not.toContain('bedroom')
  })

  it('words the units by the kind of building: keys, suites, stands, flats, units', () => {
    for (const [kind, word] of [['hotel', 'keys'], ['office', 'suites'], ['assembly', 'stands'], ['culture', 'stands'], ['flats', 'flats'], ['home', 'flats'], ['shop', 'units'], ['industry', 'units']] as const) {
      expect(unitMix(surveyPlan(compiled(STORAGE(kind)))).word, kind).toBe(word)
    }
  })

  it('counts a hotel\'s rooms by their type as keys, leaving out a room with none', () => {
    const mix = unitMix(surveyPlan(compiled(HOTEL)))
    expect(mix.source).toBe('rooms')
    expect(mix.word).toBe('keys')
    expect(mix.rows.map((r) => [r.name, r.count, Number(r.area.toFixed(2))])).toEqual([['King', 2, 40], ['Twin', 1, 15]])
    expect(mix.rows.every((r) => !Object.hasOwn(r, 'mirrored') && !Object.hasOwn(r, 'bedrooms'))).toBe(true)
    expect(mix.total.count).toBe(3)
    expect(unitMixCsv(mix).split('\n')[0]).toBe('row,type,name,keys,share %,area m2,area sq ft,average m2,Ground floor keys,Ground floor m2')
  })

  it('keeps a block of flats in flats, with bedrooms, and counts a duplex once on its lowest floor', () => {
    const mix = unitMix(surveyPlan(duplexHouse()))
    expect(mix.word).toBe('flats')
    const duplex = mix.rows.find((r) => r.type === 'duplex')!
    expect(duplex.count).toBe(1)
    expect(duplex.floors.map((f) => f.count)).toEqual([1, 0])
    expect(duplex.floors[1]!.area).toBeGreaterThan(0)
    expect(Object.hasOwn(duplex, 'bedrooms')).toBe(true)
    expect(unitMixCsv(mix).split('\n')[0]).toContain('bedrooms each')
  })

  it('says there is no mix on a plan with no units and no room types', () => {
    const plan = compiled(['plan "Shed"', 'building warehouse', 'walls outside 0.3 inside 0.1 height 2.7', 'room a "Store" storage 5 x 5'].join('\n'))
    const mix = unitMix(surveyPlan(plan))
    expect(mix.source).toBe('none')
    expect(mix.rows).toEqual([])
    expect(mix.total.count).toBe(0)
  })

  it('calls units on floors of different kinds units', () => {
    const plan = compiled(STORAGE('warehouse'))
    const mixed: FloorPlan = { ...plan, floors: (plan.floors ?? []).map((f) => (f.id === 'first' ? { ...f, building: 'hotel' } : f)) }
    const survey = surveyPlan(mixed)
    expect(mixWord(survey, ['first'], 'flats')).toBe('keys')
    expect(unitMix(survey).word).toBe('units')
  })

  it('compares a warehouse with no bedrooms said, and a home as before', () => {
    expect(holdsHomes(surveyPlan(compiled(STORAGE('warehouse'))))).toBe(false)
    expect(optionRow('A', surveyPlan(compiled(STORAGE('warehouse')))).homes).toBe(false)
    expect(holdsHomes(surveyPlan(duplexHouse()))).toBe(true)
  })
})
