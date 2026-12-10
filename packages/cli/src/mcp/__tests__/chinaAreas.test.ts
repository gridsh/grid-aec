/**
 * COD-9: a plan that states China as its country gets no country's area quotations from
 * grid_areas (it was CMD-130's unit floor area and building area): the country is a plain fact
 * and switches no reading. The brief still holds a target gross area with the person's
 * coefficient, and measures each flat to its party walls whatever the country.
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

const B = (4 + 0.1 + 0.3) * 5.6
const said = { level: 'must', source: 'given', quote: 'about 40 square metres built, with the shared part' } as const

describe('grid_areas for a plan that states China (COD-9)', () => {
  it('gives the same areas as for a plan that states no country, and no quoted figures', async () => {
    const bench = open({ 'cn.json': flats('CN'), 'gb.json': flats('GB') })
    const cn = await bench.call('grid_areas', { plan: 'cn.json' })
    const gb = await bench.call('grid_areas', { plan: 'gb.json' })
    expect(cn.isError, cn.text).not.toBe(true)
    expect((cn.data as { local?: unknown }).local).toBeUndefined()
    expect(cn.text).toBe(gb.text)
    expect(cn.text).not.toMatch(/分摊系数|Shared-area coefficient|套内建筑面积/)
  })

  it('refuses outdoor_rules: grid_areas counts no share of outdoor space', async () => {
    const bench = open({ 'cn.json': flats('CN', true) })
    const rules = await bench.call('grid_areas', { plan: 'cn.json', outdoor_rules: { balcony: { share: 0.5, rule: 'Half of each balcony' } } })
    expect(rules.isError).toBe(true)
    expect(rules.text).toContain('not "outdoor_rules"')
  })

  it('reads the brief\'s gross area: the brief measures each flat to its party walls, whatever the country', async () => {
    const bench = open({ 'cn.json': flats('CN') })
    const written = await bench.call('grid_write_brief', { plan: 'cn.json', brief: { figures: { gross_area: { value: 40, shared_coefficient: 0.25, ...said } } } })
    expect(written.isError, written.text).not.toBe(true)
    expect(written.text).toContain('2 of 2 flats short of it: "Flat 1" 35.84 m², "Flat 2" 24.64 m²')
    const reply = await bench.call('grid_areas', { plan: 'cn.json' })
    expect((reply.data as { local?: unknown }).local).toBeUndefined()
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

  it('measures each flat to its party walls, and the whole plan with no flats', () => {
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
