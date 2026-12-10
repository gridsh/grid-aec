/**
 * ARE-122: a total area in the brief, the whole plan's gross area by a named rule, about a figure
 * within a tolerance, and a line saying asked, drawn, the difference and where the floor goes.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { briefJson, parseBrief, parseBriefLines } from '../brief'
import { briefLines, briefText, type BriefLine } from '../lines'
import { grossSplit } from '../gross'
import { planAreas } from '../../quantities/areas'
import { surveyPlan } from '../../quantities/survey'
import { compareBriefs } from '../../versions/briefs'

function compiled(lines: readonly string[]): FloorPlan {
  const out = compileRoomsText([...lines, ''].join('\n'))
  expect(out.problems).toEqual([])
  return parseFloorPlan(out.plan)
}

/** A small house: a hall with four rooms off it. */
const HOUSE = compiled([
  'walls outside 0.3 inside 0.1 height 2.6',
  'room hall "Hall" corridor 8 x 1.2',
  'room liv "Living room" living 4 x 4 north of hall',
  'room kit "Kitchen" kitchen 4 x 4 east of liv',
  'room bed "Bedroom" bedroom 4 x 3 south of hall',
  'room bath "Bathroom" bathroom 4 x 3 east of bed',
  'door d-in in hall west, centred, 0.9 wide',
])

const said = { level: 'must', source: 'given', quote: '112.0 m2 in total' } as const
const linesFor = (plan: FloorPlan, figure: Record<string, unknown>): BriefLine[] =>
  briefLines(plan, parseBrief({ figures: { plan_gross_area: { ...said, ...figure } } }, { versionNeeded: false })).filter((l) => l.wish === 'plan_gross_area')

const areas = planAreas(surveyPlan(HOUSE))
const gia = areas.grossInternal!
const gea = areas.grossExternal!

describe('a total area in the brief', () => {
  it('reads plan_gross_area with its measure and tolerance, and writes it back', () => {
    const brief = parseBrief({ figures: { plan_gross_area: { value: 112, measure: 'gross_internal', tolerance: 3, ...said } } }, { versionNeeded: false })
    expect(brief.figures[0]).toMatchObject({ figure: 'plan_gross_area', value: 112, measure: 'gross_internal', tolerance: 3 })
    const json = briefJson(brief) as { figures: Record<string, unknown> }
    expect(json.figures['plan_gross_area']).toEqual({ value: 112, measure: 'gross_internal', tolerance: 3, ...said })
    expect(parseBrief(json).figures[0]).toEqual(brief.figures[0])
  })

  it('refuses a tolerance out of range, a wrong measure and an unknown field, naming each place', () => {
    const { refused } = parseBriefLines({ figures: { plan_gross_area: { value: 112, tolerance: 80, measure: 'net', walls: 3, ...said } }, open: [{ quote: 'x' }] }, { versionNeeded: false })
    expect(refused).toHaveLength(1)
    expect(refused[0]!.where).toBe('figures.plan_gross_area')
    expect(refused[0]!.problem).toContain('figures.plan_gross_area.tolerance must be a percentage above 0 and at most 50')
    expect(refused[0]!.problem).toContain('figures.plan_gross_area.measure must be gross_external or gross_internal')
    expect(refused[0]!.problem).toContain('holds a field Grid does not know ("walls")')
    const zero = parseBriefLines({ figures: { plan_gross_area: { value: 0, ...said } }, open: [{ quote: 'x' }] }, { versionNeeded: false })
    expect(zero.refused[0]!.problem).toContain('figures.plan_gross_area.value must be a number of square metres above 0')
  })

  it('is met within the tolerance, and says asked, drawn and the difference', () => {
    const [l] = linesFor(HOUSE, { value: Math.round(gia), measure: 'gross_internal' })
    expect(l!.state).toBe('met')
    expect(l!.where).toBe('figures.plan_gross_area')
    expect(l!.asked).toBe(`about ${Math.round(gia)}`)
    expect(l!.drawn).toBe(gia.toFixed(2))
    expect(l!.unit).toBe('m²')
    expect(l!.text).toContain(`met (must): gross internal area of the whole plan asked about ${Math.round(gia)} m² (within 5%), drawn ${gia.toFixed(2)} m²`)
  })

  it('misses a total the drawing falls short of, saying by how much and that a total names no rooms', () => {
    const [l] = linesFor(HOUSE, { value: 112, measure: 'gross_internal' })
    expect(l!.state).toBe('missed')
    expect(l!.text).toContain(`${(112 - gia).toFixed(2)} m² short of it`)
    expect(l!.text).toContain('A total names no rooms')
    expect(l!.text).toContain('rather than add rooms the brief does not list')
  })

  it('misses a total the drawing is over, and a wider tolerance meets it', () => {
    const asked = Math.floor(gia * 0.9)
    const [over] = linesFor(HOUSE, { value: asked, measure: 'gross_internal' })
    expect(over!.state).toBe('missed')
    expect(over!.text).toContain(`${(gia - asked).toFixed(2)} m² over it`)
    expect(over!.text).toContain('To come down')
    const [wide] = linesFor(HOUSE, { value: asked, measure: 'gross_internal', tolerance: 20 })
    expect(wide!.state).toBe('met')
    expect(wide!.text).toContain('(within 20%)')
  })

  it('says where the drawn floor goes beyond the rooms, and the parts add up to it', () => {
    for (const measure of ['grossInternal', 'grossExternal'] as const) {
      const split = grossSplit(areas, measure)!
      const drawn = measure === 'grossInternal' ? gia : gea
      expect(split.rooms + split.circulation + split.walls + split.unclaimed + split.rest).toBeCloseTo(drawn, 6)
      expect(split.circulation).toBeCloseTo(8 * 1.2, 6)
      expect(split.rooms).toBeCloseTo(16 + 16 + 12 + 12, 6)
      expect(split.walls).toBeGreaterThan(0)
    }
    // The outer walls are in the gross external split and not in the gross internal one.
    expect(grossSplit(areas, 'grossExternal')!.walls - grossSplit(areas, 'grossInternal')!.walls).toBeCloseTo(gea - gia, 6)
    const [l] = linesFor(HOUSE, { value: 112, measure: 'gross_internal' })
    const split = grossSplit(areas, 'grossInternal')!
    expect(l!.text).toContain(`Beyond the rooms' ${split.rooms.toFixed(2)} m², the drawn floor goes to the walls ${split.walls.toFixed(2)} m², circulation ${split.circulation.toFixed(2)} m² and floor no room claims ${split.unclaimed.toFixed(2)} m².`)
  })

  it('names gross external when asked, and says the measure was assumed when none is named', () => {
    const [ext] = linesFor(HOUSE, { value: Math.round(gea), measure: 'gross_external' })
    expect(ext!.state).toBe('met')
    expect(ext!.text).toContain('gross external area of the whole plan')
    expect(ext!.text).not.toContain('names no measure')
    const [none] = linesFor(HOUSE, { value: Math.round(gia) })
    expect(none!.text).toContain('gross internal area of the whole plan')
    expect(none!.text).toContain('The figure names no measure')
    expect(none!.text).toContain('ask the person which their total is')
  })

  it('takes no measure from the plan\'s place when none is named: the country is a plain fact', () => {
    const us = parseFloorPlan({ ...HOUSE, site: { ...(HOUSE.site ?? {}), country: 'US' } })
    const [l] = linesFor(us, { value: 100 })
    const [plain] = linesFor(HOUSE, { value: 100 })
    expect(l!.text).toBe(plain!.text)
    expect(l!.text).toContain('gross internal area of the whole plan')
    expect(l!.text).toContain('The figure names no measure')
  })

  it('is open with nothing drawn, and listed under the person\'s own figures', () => {
    const [open] = briefLines(null, parseBrief({ figures: { plan_gross_area: { value: 112, ...said } } }, { versionNeeded: false }))
    expect(open!.state).toBe('open')
    expect(open!.text).toContain('nothing drawn yet')
    const text = briefText(linesFor(HOUSE, { value: 112 }), 'plan.brief.json')
    expect(text[1]).toContain("The person's own figures")
    expect(text[2]).toContain('gross internal area of the whole plan')
  })

  it('reads a new value as changed and a wider tolerance as weakened', () => {
    const before = parseBrief({ figures: { plan_gross_area: { value: 112, tolerance: 5, ...said } } }, { versionNeeded: false })
    const value = compareBriefs(before, parseBrief({ figures: { plan_gross_area: { value: 120, tolerance: 5, ...said } } }, { versionNeeded: false }))
    expect(value.map((c) => c.kind)).toEqual(['changed'])
    const wider = compareBriefs(before, parseBrief({ figures: { plan_gross_area: { value: 112, tolerance: 10, ...said } } }, { versionNeeded: false }))
    expect(wider.map((c) => c.kind)).toEqual(['weakened'])
  })
})
