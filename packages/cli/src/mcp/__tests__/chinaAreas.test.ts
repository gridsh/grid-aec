/**
 * CMD-130: for a plan built in China grid_areas gives each flat's unit floor area (its inside
 * floor, its walls and its balconies' share by the person's outdoor_rules) and its building area
 * with its share of the common parts, by the person's coefficient said as theirs, else the common
 * parts as drawn; each named from a record found by an AI and checked by no person. The brief holds
 * a target gross area with the person's coefficient.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { briefJson, parseBrief } from '../../brief/brief'
import { briefLines } from '../../brief/lines'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())
const open = (files: Record<string, unknown>): Bench => {
  b?.close()
  b = bench(files)
  return b
}

/** Two flats either side of a shared stair hall, on one floor; the first with a balcony when asked. */
function flats(country: string, balcony = false): Record<string, unknown> {
  const out = compileRoomsText([
    'walls outside 0.3 inside 0.2 height 2.7',
    'room f1 "Flat 1" living 6 x 5 at 0,0',
    'room hall "Stair hall" corridor 2 x 5 east of f1',
    'room f2 "Flat 2" living 4 x 5 east of hall',
    ...(balcony ? ['room b1 "Balcony" other 4 x 1.5 south of f1 outdoor balcony'] : []),
    '',
  ].join('\n'))
  expect(out.problems).toEqual([])
  const raw = out.plan as Record<string, unknown>
  return { ...raw, site: { country }, flats: [{ id: 'A', name: 'Flat 1', rooms: balcony ? ['f1', 'b1'] : ['f1'] }, { id: 'B', name: 'Flat 2', rooms: ['f2'] }] }
}

interface CnFlat { id: string; inner: number; walls: number; balcony: number; unit: number; shared: number; building: number }
interface Cn {
  country: string
  record: { document: string; read: boolean; status: string; verifiedBy: unknown[]; names: Record<string, string> }
  unit: number
  common: number
  coefficient: { value: number; from: string; drawn: number } | null
  shared: number
  building: number
  flats: CnFlat[]
}

const A = (6.3 + 0.1) * 5.6
const B = (4 + 0.1 + 0.3) * 5.6
const HALL = (2 + 0.2) * 5.6
const said = { level: 'must', source: 'given', quote: 'about 40 square metres built, with the shared part' } as const

describe('grid_areas, the figures quoted for a flat in China (CMD-130)', () => {
  it('gives each flat\'s unit floor area and, with no coefficient stated, shares out the common parts drawn, said as Grid\'s', async () => {
    const reply = await open({ 'cn.json': flats('CN') }).call('grid_areas', { plan: 'cn.json' })
    expect(reply.isError, reply.text).not.toBe(true)
    const cn = (reply.data as { local: Cn; grossExternal: number }).local
    expect(cn.country).toBe('CN')
    expect(cn.record).toMatchObject({ read: false, status: 'ai-found', verifiedBy: [] })
    expect(cn.record.names.unit).toBe('套内建筑面积')
    const [a, bFlat] = cn.flats
    expect(a!.inner).toBeCloseTo(30, 6)
    expect(a!.unit).toBeCloseTo(A, 6)
    expect(a!.walls).toBeCloseTo(A - 30, 6)
    expect(a!.balcony).toBe(0)
    expect(bFlat!.unit).toBeCloseTo(B, 6)
    expect(cn.common).toBeCloseTo(HALL, 6)
    expect(cn.coefficient).toMatchObject({ from: 'drawn' })
    expect(cn.coefficient!.value).toBeCloseTo(HALL / (A + B), 3)
    // The common parts drawn shared out by unit floor area: the flats add up to the whole.
    expect(cn.building).toBeCloseTo((reply.data as { grossExternal: number }).grossExternal, 6)
    expect(a!.shared / bFlat!.shared).toBeCloseTo(A / B, 3)
    expect(reply.text).toContain('The figures usually quoted for a flat in China, by the names GB/T 17986.1 (2000) gives them')
    expect(reply.text).toContain(`Unit floor area (套内建筑面积): ${(A + B).toFixed(2)} m².`)
    expect(reply.text).toContain('worked out from this drawing, not yours')
    expect(reply.text).toContain('found by an AI and checked by no person (ai-found)')
    expect(reply.text).not.toMatch(/complies|approved/i)
  })

  it('uses the person\'s coefficient from the call, said as theirs', async () => {
    const reply = await open({ 'cn.json': flats('CN') }).call('grid_areas', { plan: 'cn.json', shared_coefficient: 0.2 })
    expect(reply.isError, reply.text).not.toBe(true)
    const cn = (reply.data as { local: Cn }).local
    expect(cn.coefficient).toMatchObject({ value: 0.2, from: 'call' })
    expect(cn.flats[0]!.building).toBeCloseTo(A * 1.2, 6)
    expect(cn.flats[1]!.shared).toBeCloseTo(B * 0.2, 6)
    expect(reply.text).toContain('Shared-area coefficient (分摊系数): 0.2, yours, as stated in this call')
    expect(reply.text).toMatch(/"Flat 1": inside 30\.00 m², walls 5\.84 m², balconies 0\.00 m², unit floor area 35\.84 m², share 7\.17 m², building area 43\.01 m²\./)
  })

  it('counts a balcony only by the share the person states in outdoor_rules', async () => {
    const none = await open({ 'cn.json': flats('CN', true) }).call('grid_areas', { plan: 'cn.json' })
    const before = (none.data as { local: Cn; flats: { toPartyWalls: { grossExternal: number } }[] })
    expect(before.local.flats[0]!.balcony).toBe(0)
    expect(before.local.flats[0]!.unit).toBeCloseTo(before.flats[0]!.toPartyWalls.grossExternal, 6)
    expect(none.text).toContain('of balcony and other outdoor floor, none of it counted')
    const half = await b!.call('grid_areas', { plan: 'cn.json', outdoor_rules: { balcony: { share: 0.5, rule: 'Half of each balcony, as the buyer\'s contract counts it' } } })
    const cn = (half.data as { local: Cn }).local
    expect(cn.flats[0]!.balcony).toBeCloseTo(4 * 1.5 * 0.5, 6)
    expect(cn.flats[0]!.unit).toBeCloseTo(before.local.flats[0]!.unit + 3, 6)
    expect(half.text).toContain('counted by the share you stated in outdoor_rules')
  })

  it('gives the gross external area as the building area of a plan with no flats, and nothing elsewhere', async () => {
    const noFlats = { ...flats('CN'), flats: [] }
    const reply = await open({ 'cn.json': noFlats, 'gb.json': flats('GB') }).call('grid_areas', { plan: 'cn.json' })
    const data = reply.data as { local: Cn; grossExternal: number }
    expect(data.local.flats).toEqual([])
    expect(data.local.building).toBeCloseTo(data.grossExternal, 6)
    expect(reply.text).toContain('the gross external area, since the plan lists no flats')
    const gb = await b!.call('grid_areas', { plan: 'gb.json' })
    expect((gb.data as { local?: unknown }).local).toBeUndefined()
  })

  it('reads the brief\'s gross area and coefficient: grid_areas uses the coefficient, the brief measures each flat', async () => {
    const bench = open({ 'cn.json': flats('CN') })
    const written = await bench.call('grid_write_brief', { plan: 'cn.json', brief: { figures: { gross_area: { value: 40, shared_coefficient: 0.25, ...said } } } })
    expect(written.isError, written.text).not.toBe(true)
    expect(written.text).toContain('1 of 2 flats short of it: "Flat 2" 30.80 m²')
    const reply = await bench.call('grid_areas', { plan: 'cn.json' })
    const cn = (reply.data as { local: Cn }).local
    expect(cn.coefficient).toMatchObject({ value: 0.25, from: 'brief' })
    expect(reply.text).toContain('yours, as stated in the brief')
    // The call's coefficient wins over the brief's.
    const call = await bench.call('grid_areas', { plan: 'cn.json', shared_coefficient: 0.1 })
    expect((call.data as { local: Cn }).local.coefficient).toMatchObject({ value: 0.1, from: 'call' })
  })
})

describe('the brief\'s gross area (CMD-130)', () => {
  it('keeps the coefficient when written back, and refuses one out of range', () => {
    const brief = parseBrief({ figures: { gross_area: { value: 90, shared_coefficient: 0.3, ...said } } }, { versionNeeded: false })
    expect(brief.figures[0]).toMatchObject({ figure: 'gross_area', value: 90, sharedCoefficient: 0.3 })
    expect((briefJson(brief)['figures'] as Record<string, unknown>)['gross_area']).toMatchObject({ value: 90, shared_coefficient: 0.3 })
    expect(() => parseBrief({ figures: { gross_area: { value: 90, shared_coefficient: 1.5, ...said } } }, { versionNeeded: false })).toThrow(/shared_coefficient must be a number from 0 to 1/)
    expect(() => parseBrief({ figures: { ceiling_height: { value: 2.5, shared_coefficient: 0.3, ...said } } }, { versionNeeded: false })).toThrow()
  })

  it('measures each flat to its party walls outside China, and the whole plan with no flats', () => {
    const gb = parseFloorPlan(flats('GB'))
    const [line] = briefLines(gb, parseBrief({ figures: { gross_area: { value: 30, ...said } } }, { versionNeeded: false })).filter((l) => l.where === 'figures.gross_area')
    expect(line!.state).toBe('missed')
    expect(line!.text).toContain(`"Flat 2" ${B.toFixed(2)} m²`)
    const whole = parseFloorPlan({ ...flats('GB'), flats: [] })
    const [all] = briefLines(whole, parseBrief({ figures: { gross_area: { value: 70, ...said } } }, { versionNeeded: false })).filter((l) => l.where === 'figures.gross_area')
    expect(all!.state).toBe('met')
    expect(all!.drawn).toBe('72.80')
  })
})
