import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { sheetPages } from '../pages'

/** SHT-58: each flat's areas on the client sheet, the common parts apart. */
const date = new Date('2026-11-26T12:00:00Z')

const TEXT = [
  'plan "Quay House"',
  'building flats',
  'walls outside 0.3 inside 0.1 height 2.9',
  'floor g "Ground" level 0 elevation 0 height 3',
  'room hall "Hall" corridor 2 x 8 at 0,0',
  'room a1 "Living A" living 5 x 4 east of hall',
  'room a2 "Bedroom A" bedroom 5 x 4 north of a1',
  'room b1 "Living B" living 4 x 4 south of a1',
  'floor u "Upper" level 1 elevation 3 height 3',
  'room h2 "Landing" corridor 2 x 4 at 0,0',
  'room a3 "Loft A" bedroom 5 x 4 east of h2',
  '',
].join('\n')

function load(withFlats: boolean): LoadedPlan {
  const result = compileRoomsText(TEXT)
  expect(result.problems).toEqual([])
  const raw = result.plan as Record<string, unknown>
  if (withFlats) {
    raw.flats = [
      { id: 'fa', name: 'Flat A', rooms: ['a1', 'a2', 'a3'] },
      { id: 'fb', name: 'Flat B', rooms: ['b1'] },
    ]
  }
  const plan = parseFloorPlan(raw)
  const { issues, broken } = validatePlan(plan)
  return { file: 'quay', plan, issues, broken }
}

const client = (loaded: LoadedPlan) => sheetPages(loaded, null, 'client', { name: 'quay', date })
const num = (text: string): number => Number(text.replace(',', '.'))

describe('flats on a client sheet (SHT-58)', () => {
  const sheet = client(load(true))
  const cover = sheet.pages[0]!

  it('lists each flat and the common parts on the cover, with no total', () => {
    expect(cover.table!.rows.map((r) => r.name)).toEqual(['Flat A', 'Flat B', 'Common parts'])
    expect(cover.table!.total).toBeNull()
    const [a, b, common] = cover.table!.rows.map((r) => num(r.area))
    expect(a).toBeCloseTo(60, 0)
    expect(b).toBeCloseTo(16, 0)
    expect(common).toBeCloseTo(16 + 8, 0)
  })

  it('tells a duplex flat its area on each level', () => {
    expect(cover.table!.rows[0]!.detail).toMatch(/Ground .*, Upper /)
  })

  it('lists a floor page by flat, each flat then its area on that floor', () => {
    const floor = sheet.pages.find((p) => p.kind === 'floor' && p.floor === 'g')!
    const rows = floor.table!.rows
    expect(rows.map((r) => r.name)).toContain('Flat A, on this floor')
    expect(rows.map((r) => r.name)).toContain('Flat B, on this floor')
    expect(rows.map((r) => r.name)).toContain('Common parts, on this floor')
    expect(floor.table!.total).toBeNull()
    const own = rows.find((r) => r.name === 'Flat A, on this floor')!
    expect(num(own.area)).toBeCloseTo(40, 0)
  })

  it('keeps a plan with no flats as it was', () => {
    const plain = client(load(false))
    expect(plain.pages[0]!.table).toBeNull()
    const floor = plain.pages.find((p) => p.kind === 'floor')!
    expect(floor.table!.total).not.toBeNull()
  })
})
