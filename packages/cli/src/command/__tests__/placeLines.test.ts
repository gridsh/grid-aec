import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { placeOf } from '@ongrid/floorplan/messages'
import { feetWord, linesCountedBack, placeLinesFor, placedText } from '../placeLines'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * MSG-44: rooms text written for a plan in the United States, or in feet with no country, takes
 * that place's walls, doors and windows where it sets none, and keeps them in its text; every
 * line number Grid names is still the person's own.
 */

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

interface PlanFile {
  walls: { thickness?: number; kind?: string }[]
  openings: { type: string; height: number; sill: number }[]
  written?: { text?: string }
}

const FEET = [
  'display ft-in',
  'room living "Living" living 14ft x 12ft',
  'room bed "Bedroom" bedroom 11ft x 12ft east of living',
  'door d1 between living and bed 3ft wide centred',
  'window w1 in living south 4ft wide centred',
].join('\n')

const inches = (metres: number): number => Math.round((metres / 0.0254) * 100) / 100

async function written(text: string, file = 'plan.json'): Promise<{ plan: PlanFile; out: string; b: Bench }> {
  const b = bench({})
  made.push(b)
  const wrote = await b.call('grid_write_rooms', { plan: file, rooms: text })
  expect(wrote.isError, wrote.text).toBe(false)
  return { plan: JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile, out: wrote.text, b }
}

describe("the place's lines (MSG-44)", () => {
  it('writes a length in feet and inches', () => {
    expect(['6ft8in', '4.5in', '3ft', '6.5in'].map((w) => w)).toEqual([2.032, 0.1143, 0.9144, 0.1651].map(feetWord))
  })

  it('adds only the lines the text does not have, and none for a metric place', () => {
    const us = placeOf({ site: { country: 'US' } })
    expect(placeLinesFor('room a "A" living 4 x 4', us)).toEqual(['walls outside 6.5in inside 4.5in', 'doors height 6ft8in', 'windows sill 3ft height 4ft'])
    expect(placeLinesFor('walls outside 0.3 inside 0.1\n  doors height 2.1\nroom a "A" living 4 x 4', us)).toEqual(['windows sill 3ft height 4ft'])
    expect(placeLinesFor('room a "A" living 4 x 4', placeOf({ site: { country: 'DE' } }))).toEqual([])
    expect(placedText('room a "A" living 4 x 4', {})).toBeNull()
  })

  it("counts a line number back to the person's text", () => {
    expect(linesCountedBack("Line 5: door 'd1' is too wide; lines 4 and 6 name it, and lines 7-9.", 3)).toBe("Line 2: door 'd1' is too wide; lines 1 and 3 name it, and lines 4-6.")
  })
})

describe('rooms text in feet, written (MSG-44)', () => {
  it('gets 6 ft 8 in doors, 4 ft windows on a 3 ft sill and 4 1/2 in inside walls, and says so', async () => {
    const { plan, out, b } = await written(FEET)
    const door = plan.openings.find((o) => o.type === 'door')!
    const window = plan.openings.find((o) => o.type === 'window')!
    expect(inches(door.height)).toBe(80)
    expect([inches(window.height), inches(window.sill)]).toEqual([48, 36])
    expect(plan.walls.filter((w) => w.kind === 'interior').map((w) => inches(w.thickness!))).toEqual([4.5])
    expect(new Set(plan.walls.filter((w) => w.kind === 'exterior').map((w) => inches(w.thickness!)))).toEqual(new Set([6.5]))
    expect(out).toContain("Sizes the text left out are Grid's usual ones for a plan in feet that names no country")
    expect(out).toContain("'walls outside 6.5in inside 4.5in'")
    // The text is kept with the lines, so it reads back as written.
    expect(plan.written?.text).toBe(`walls outside 6.5in inside 4.5in\ndoors height 6ft8in\nwindows sill 3ft height 4ft\n${FEET}`)
    const back = await b.call('grid_describe', { plan: 'plan.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text).toMatch(/^walls outside 6\.5in inside 4\.5in$/m)
  })

  it('keeps the sizes a text states, and a metric text as it was', async () => {
    const own = await written(`walls outside 20cm inside 10cm\ndoors height 210cm\nwindows sill 90cm height 120cm\n${FEET}`)
    expect(own.plan.openings.find((o) => o.type === 'door')!.height).toBeCloseTo(2.1, 6)
    expect(own.out).not.toContain('Sizes the text left out')
    const metric = await written('room living "Living" living 4 x 3.6\nroom bed "Bedroom" bedroom 3.4 x 3.6 east of living\ndoor d1 between living and bed 0.9 wide centred')
    expect(metric.plan.openings[0]!.height).toBe(2.1)
    expect(metric.plan.written?.text?.startsWith('room living')).toBe(true)
  })

  it("names a problem on the person's own line", async () => {
    const b = bench({})
    made.push(b)
    // Written once to the plan in feet, so the plan file's place is read for the next write.
    expect((await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FEET })).isError).toBe(false)
    // The text with no display line: the plan file's feet still set the sizes.
    const next = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FEET.split('\n').slice(1).join('\n'), replace: true })
    expect(next.isError, next.text).toBe(false)
    const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as PlanFile
    expect(inches(plan.openings.find((o) => o.type === 'door')!.height)).toBe(80)
    writeFileSync(join(b.folder, 'bad.rooms'), `${FEET}\ndoor d2 between living and nowhere 3ft wide centred`)
    const bad = await b.call('grid_write_rooms', { plan: 'plan.json', roomsFile: 'bad.rooms' })
    expect(bad.isError).toBe(true)
    expect(bad.text).toMatch(/[Ll]ine 6\b/)
  })
})
