/**
 * WRT-121: a plan's own colours for a field (C38, `palettes`) written in rooms text, one line a
 * field, and given back by the read-back, so a plan written from its own read-back keeps them.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText, stampFor } from '../index'
import { paletteOfLine } from '../palettes'
import { parseFloorPlan, safeParseFloorPlan, type FloorPlan } from '../../types/floorplan'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]

const PALETTES = [
  { field: 'use', colours: { living: '#c0392b', bedroom: '#2E86C1' } },
  { field: 'Fire zone', colours: { 'Zone A': '#112233', '2': '#aabbcc' } },
]

describe('a colours line', () => {
  it('reads the field and each value with its colour, quoted or written without its #', () => {
    expect(paletteOfLine('colours use living "#c0392b", bedroom 2E86C1', 1)).toEqual({ field: 'use', colours: { living: '#c0392b', bedroom: '#2E86C1' } })
    expect(paletteOfLine(`colours "Fire zone" "Zone A" '#112233', Zone B "#445566"`, 1)).toEqual({ field: 'Fire zone', colours: { 'Zone A': '#112233', 'Zone B': '#445566' } })
  })

  it('sets the plan\'s palettes, in the order written', () => {
    const plan = written([...HOUSE, 'colours use living "#c0392b", bedroom "#2E86C1"', `colours "Fire zone" "Zone A" "#112233", "2" "#aabbcc"`].join('\n'))
    expect(plan.palettes).toEqual(PALETTES)
  })

  it('refuses a line with no value, a value with no colour, a colour that is no hex code and a value written twice', () => {
    expect(refused([...HOUSE, 'colours use'].join('\n'))).toMatch(/Line 6: write colours <field>/)
    expect(refused([...HOUSE, 'colours use living'].join('\n'))).toMatch(/Line 6: 'living' is no value and colour/)
    expect(refused([...HOUSE, 'colours use living red'].join('\n'))).toMatch(/Line 6: 'living red' is no value and colour/)
    expect(refused([...HOUSE, 'colours use living "#c0392b", Living "#000000"'].join('\n'))).toMatch(/Line 6: the colours for 'use' name 'Living' twice/)
  })

  it('refuses a field written on two lines, in any letter case', () => {
    expect(refused([...HOUSE, 'colours use living "#c0392b"', 'colours Use bedroom "#000000"'].join('\n'))).toMatch(/Line 7: the colours for 'Use' are written on line 6 too/)
  })
})

describe('the read-back', () => {
  const text = [...HOUSE, 'colours use living "#c0392b", bedroom "#2E86C1"', `colours "Fire zone" "Zone A" "#112233", "2" "#aabbcc"`].join('\n')

  it('writes each palette as its line, the field and values in quotes, and no longer names palettes as not held', () => {
    const reading = readRoomsText(written(text))
    expect(reading.text).toContain('colours "use" "living" "#c0392b", "bedroom" "#2E86C1"')
    expect(reading.text).toContain('colours "Fire zone" "2" "#aabbcc", "Zone A" "#112233"')
    expect(reading.notHeld).not.toContain('palettes')
  })

  it('gives back the same palettes when its worked-out text is written again', () => {
    const plan = written(text)
    const reading = readRoomsText({ ...plan, written: undefined })
    expect(reading.kept).toBe(false)
    expect(written(reading.text).palettes).toEqual(plan.palettes)
  })

  it('adds the palettes a tool set after the text was written to the text kept', () => {
    const base = `${HOUSE.join('\n')}\n`
    const compiled = parseFloorPlan(compileRoomsText(base).plan)
    const plan = parseFloorPlan(JSON.parse(JSON.stringify({ ...compiled, written: stampFor(compiled, base), palettes: PALETTES })))
    const reading = readRoomsText(plan)
    expect(reading.kept).toBe(true)
    expect(reading.text).toContain(HOUSE[2]!)
    expect(reading.text).toContain('colours "use" "living" "#c0392b", "bedroom" "#2E86C1"')
    expect(reading.notHeld).not.toContain('palettes')
    expect(safeParseFloorPlan(compileRoomsText(reading.text).plan)!.palettes).toEqual(plan.palettes)
  })

  it('quotes a value with a quote mark in it with the other mark', () => {
    const plan = written([...HOUSE, `colours finish 'The "good" one' "#010203"`].join('\n'))
    expect(plan.palettes).toEqual([{ field: 'finish', colours: { 'The "good" one': '#010203' } }])
    expect(written(readRoomsText({ ...plan, written: undefined }).text).palettes).toEqual(plan.palettes)
  })
})
