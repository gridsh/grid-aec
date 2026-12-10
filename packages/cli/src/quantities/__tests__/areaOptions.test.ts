/**
 * ARE-135: net and gross stay, and three options count floor by the person's own numbers, each off
 * unless given: leave out the floor under a clear height, count outdoor space at a share of its
 * floor, and share the rooms in no flat over the flats by their net area. Every figure is worked out
 * by hand from the sizes below.
 *
 * - The attic: one room 20.00 × 3.00 m inside (60.00 m²) whose ceiling rises 0.25 m for every metre
 *   from 1.00 m at its west wall, so 1.50 m at 2.00 m in: the strip 2.00 × 3.00 m under 1.50 m is
 *   6.00 m², and the rest, 54.00 m², has at least 1.50 m over it.
 * - The block: flat A 8.00 × 5.00 m (40.00 m²) with a balcony 3.00 × 2.00 m (6.00 m²) on it, flat B
 *   12.00 × 5.00 m (60.00 m²) and a hall in no flat 4.00 × 5.00 m (20.00 m²).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planAreas as libraryAreas } from '../../api'
import { runGrid } from '../../command/main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { planAreas } from '../areas'
import { surveyPlan } from '../survey'

type Point = [number, number]
const wall = (id: string, start: Point, end: Point) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })

/** 20 × 3 m inside: wall centre lines 0.1 m outside the faces, so the faces are at 0 and 20, 0 and 3. */
const attic = (): Record<string, unknown> => ({
  version: '1',
  units: 'm',
  walls: [wall('s', [-0.1, -0.1], [20.1, -0.1]), wall('e', [20.1, -0.1], [20.1, 3.1]), wall('n', [20.1, 3.1], [-0.1, 3.1]), wall('w', [-0.1, 3.1], [-0.1, -0.1])],
  rooms: [{ id: 'attic', name: 'Attic', use: 'living', boundary: ['s', 'e', 'n', 'w'], ceiling: { slope: [{ at: [0, 0], height: 1 }, { at: [2, 0], height: 1.5 }] } }],
  openings: [],
  floors: [{ id: 'ground', name: 'Ground', level: 0, height: 3 }],
})

const block = (): Record<string, unknown> => {
  const made = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'floor ground "Ground floor" level 0',
    'room a "Flat A" bedroom 8 x 5 at 0,0',
    'room b "Flat B" bedroom 12 x 5 east of a',
    'room hall "Hall" corridor 4 x 5 east of b',
    'room balc "Balcony" - 3 x 2 north of a outdoor balcony',
    'flat fa "Flat A" rooms a balc',
    'flat fb "Flat B" rooms b',
  ].join('\n'))
  expect(made.plan, JSON.stringify(made.problems)).not.toBeNull()
  return made.plan as Record<string, unknown>
}

const areasOf = (raw: Record<string, unknown>, request = {}) => planAreas(surveyPlan(parseFloorPlan(raw)), request)

describe('leave out the floor under a clear height', () => {
  it('a 60.00 m² flat with a 2.00 × 3.00 m strip under 1.50 m gives 54.00 m² with excludeUnder 1.50', () => {
    const areas = areasOf(attic(), { excludeUnder: 1.5 })
    expect(areas.net).toBeCloseTo(60, 9)
    const under = areas.areaOptions!.excludeUnder!
    expect(under.height).toBe(1.5)
    expect(under.net).toBeCloseTo(54, 6)
    expect(under.under).toBeCloseTo(6, 6)
    expect(under.rooms.map((r) => [r.id, Number(r.under.toFixed(2))])).toEqual([['attic', 6]])
    expect(under.floors.map((f) => [f.floor, Number(f.net.toFixed(2))])).toEqual([['ground', 54]])
    expect(under.notStated).toEqual([])
    // The net itself is untouched, and nothing else is asked for.
    expect(Object.keys(areas.areaOptions!)).toEqual(['excludeUnder'])
  })

  it('a height the whole floor reaches leaves nothing out, and one nothing reaches leaves it all', () => {
    expect(areasOf(attic(), { excludeUnder: 1 }).areaOptions!.excludeUnder!.under).toBeCloseTo(0, 6)
    const high = areasOf(attic(), { excludeUnder: 6 }).areaOptions!.excludeUnder!
    expect(high.net).toBeCloseTo(0, 6)
    expect(high.under).toBeCloseTo(60, 6)
  })

  it('counts a room with no roof or slope stated whole, and names it', () => {
    const under = areasOf(block(), { excludeUnder: 1.5 }).areaOptions!.excludeUnder!
    expect(under.under).toBe(0)
    expect(under.net).toBeCloseTo(120, 9)
    expect(under.notStated.map((r) => r.id)).toEqual(['a', 'b', 'hall'])
  })
})

describe('count outdoor space at a share of its floor', () => {
  it('a 6.00 m² balcony at outdoorFactor 0.5 adds 3.00 m², to the plan and to its flat', () => {
    const areas = areasOf(block(), { outdoorFactor: 0.5 })
    const outdoor = areas.areaOptions!.outdoorFactor!
    expect(outdoor.factor).toBe(0.5)
    expect(outdoor.area).toBeCloseTo(6, 9)
    expect(outdoor.counted).toBeCloseTo(3, 9)
    expect(outdoor.withNet).toBeCloseTo(123, 9)
    // The net is the same as without it; the flat holds the share beside its own net.
    expect(areas.net).toBeCloseTo(120, 9)
    const flat = areas.flats.find((f) => f.id === 'fa')!
    expect(flat.net).toBeCloseTo(40, 9)
    expect(flat.outdoor!.weighted).toBeCloseTo(3, 9)
    expect(areas.outdoor!.weighted!.withNet).toBeCloseTo(123, 9)
  })

  it('on a plan with no outdoor space it adds nothing', () => {
    const outdoor = areasOf(attic(), { outdoorFactor: 0.5 }).areaOptions!.outdoorFactor!
    expect(outdoor.area).toBe(0)
    expect(outdoor.counted).toBe(0)
    expect(outdoor.withNet).toBeCloseTo(60, 9)
  })
})

describe('share out the common parts over the flats', () => {
  it('two flats of 40.00 and 60.00 m² net and 20.00 m² in no flat get 8.00 and 12.00 m²', () => {
    const areas = areasOf(block(), { shareCommon: true })
    const share = areas.areaOptions!.shareCommon!
    expect(share.listed).toBe(true)
    expect(share.common).toBeCloseTo(20, 9)
    expect(share.flatsNet).toBeCloseTo(100, 9)
    expect(share.flats.map((f) => [f.id, f.net, f.share, f.withShare].map((v) => (typeof v === 'number' ? Number(v.toFixed(2)) : v)))).toEqual([['fa', 40, 8, 48], ['fb', 60, 12, 72]])
    // Every square metre of the common parts is shared out.
    expect(share.flats.reduce((sum, f) => sum + f.share, 0)).toBeCloseTo(share.common, 9)
  })

  it('says so when the plan lists no flats', () => {
    expect(areasOf(attic(), { shareCommon: true }).areaOptions!.shareCommon).toEqual({ listed: false, common: 0, flatsNet: 0, flats: [] })
  })
})

describe('without options', () => {
  it('the answer holds no areaOptions and the net and gross are the sample house\'s as they were', () => {
    const house = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')
    const plain = planAreas(surveyPlan(parseFloorPlan(JSON.parse(house))))
    expect('areaOptions' in plain).toBe(false)
    // The same call with every option left undefined is the same answer.
    const undefinedOptions = planAreas(surveyPlan(parseFloorPlan(JSON.parse(house))), { excludeUnder: undefined, outdoorFactor: undefined, shareCommon: undefined })
    expect(undefinedOptions).toEqual(plain)
    expect(plain.net).toBeCloseTo(HOUSE_FIGURES.net, 6)
    expect(plain.grossInternal).toBeCloseTo(HOUSE_FIGURES.grossInternal, 6)
    expect(plain.grossExternal).toBeCloseTo(HOUSE_FIGURES.grossExternal, 6)
  })
})

/** The sample house's net and gross areas, in square metres, before this change. */
const HOUSE_FIGURES = { net: 113.06, grossInternal: 124.74, grossExternal: 144.42 }

describe('refused numbers', () => {
  it('a height under 0.5 m or over 6 m, and a share outside 0 to 1, are refused by the library', () => {
    expect(() => areasOf(attic(), { excludeUnder: 0.2 })).toThrow(/excludeUnder is a clear height in metres from 0.5 to 6/)
    expect(() => areasOf(attic(), { outdoorFactor: 1.5 })).toThrow(/outdoorFactor is a share of the floor from 0 to 1/)
    const refused = libraryAreas(JSON.stringify(attic()), { excludeUnder: 9 })
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.error.code).toBe('call/arguments')
  })
})

describe('the three doors', () => {
  let dir: string
  let b: Bench | undefined
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-area-options-'))
    writeFileSync(join(dir, 'block.json'), JSON.stringify(block()))
    writeFileSync(join(dir, 'attic.json'), JSON.stringify(attic()))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  afterAll(() => b?.close())

  const command = async (args: string[]): Promise<string> => {
    let out = ''
    await runGrid(args, { stdout: (data) => { out += String(data) }, stderr: () => undefined, stdoutIsTerminal: false, cwd: dir })
    return out
  }

  it('the library, the tool and the command give the same figures', async () => {
    b = bench({ 'block.json': block(), 'attic.json': attic() })
    const asked = { outdoor_factor: 0.5, share_common: true }
    const served = await b.call('grid_areas', { plan: 'block.json', ...asked })
    expect(served.isError, served.text).toBe(false)
    const printed = JSON.parse(await command(['areas', 'block.json', '--outdoor-factor', '0.5', '--share-common', '--json'])) as Record<string, unknown>
    const library = libraryAreas(JSON.stringify(block()), { outdoorFactor: 0.5, shareCommon: true })
    if (!library.ok) throw new Error(library.error.message)
    const options = served.data!['areaOptions'] as { outdoorFactor: { counted: number; withNet: number }; shareCommon: { flats: { id: string; share: number }[] } }
    expect(options.outdoorFactor.counted).toBe(3)
    expect(options.outdoorFactor.withNet).toBe(123)
    expect(options.shareCommon.flats.map((f) => [f.id, f.share])).toEqual([['fa', 8], ['fb', 12]])
    expect(printed['areaOptions']).toEqual(options)
    expect(library.areas.areaOptions!.shareCommon!.flats.map((f) => Number(f.share.toFixed(6)))).toEqual(options.shareCommon.flats.map((f) => f.share))
    expect(served.text).toContain('8.00 m²')
    expect(served.text).toContain('12.00 m²')
    expect(served.text).toContain('Outdoor space counted at 50% of its floor')

    const under = await b.call('grid_areas', { plan: 'attic.json', exclude_under: 1.5 })
    expect(under.isError, under.text).toBe(false)
    const cut = under.data!['areaOptions'] as { excludeUnder: { net: number; under: number } }
    expect(cut.excludeUnder).toMatchObject({ net: 54, under: 6 })
    expect(under.text).toContain('Net less the floor with less than 1.50 m of clear height over it')
    expect(under.text).toContain('54.00 m²')
    const printedUnder = JSON.parse(await command(['areas', 'attic.json', '--exclude-under', '1.5', '--json'])) as Record<string, unknown>
    expect(printedUnder['areaOptions']).toEqual(under.data!['areaOptions'])
  })

  it('give nothing when no option is asked, and refuse a number out of range', async () => {
    b = bench({ 'attic.json': attic() })
    const plain = await b.call('grid_areas', { plan: 'attic.json' })
    expect(plain.data!['areaOptions']).toBeUndefined()
    const refused = await b.call('grid_areas', { plan: 'attic.json', exclude_under: 0.1 })
    expect(refused.isError).toBe(true)
    const refusedShare = await b.call('grid_areas', { plan: 'attic.json', outdoor_factor: 2 })
    expect(refusedShare.isError).toBe(true)
  })
})
