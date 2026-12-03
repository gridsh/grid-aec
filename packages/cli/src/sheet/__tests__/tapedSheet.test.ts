import { readFileSync } from 'fs'
import { resolve } from 'path'
import { beforeAll, describe, expect, it } from 'vitest'
import { tapedLengths, validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { FloorPlanSchema, type FloorPlan, type Taped } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { sheetPages } from '../pages'

/**
 * SHT-31: the check sheet's page of taped lengths: every one listed against the drawing, the ones
 * that differ first, and the first page says how many differ.
 */
const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-bed-flat.json'), 'utf8')) as Record<string, unknown>
const date = new Date('2026-11-21T12:00:00Z')

function loadedWith(taped: readonly Taped[] | undefined): LoadedPlan {
  const plan: FloorPlan = FloorPlanSchema.parse({ ...raw, ...(taped === undefined ? {} : { taped }) })
  const { issues, broken } = validatePlan(plan)
  return { file: 'plan.json', plan, issues, broken }
}

/** A tape of each room's south side: the drawn length, and the drawn length plus `extra` for one. */
function tapes(extra: number): Taped[] {
  const base: Taped[] = [
    { room: 'bed2', wall: 'south', length: 1 },
    { room: 'bed1', wall: 'north', length: 1 },
    { room: 'bath', wall: 'south', length: 1 },
  ]
  const rows = tapedLengths(loadedWith(base).plan)
  return base.map((tape, i) => ({ ...tape, length: Math.round((rows[i]!.drawn! + (i === 1 ? extra : 0)) * 1000) / 1000 }))
}

const check = (loaded: LoadedPlan, language?: 'es') => sheetPages(loaded, null, 'check', { name: 'plan', date, ...(language ? { language } : {}) })

describe('the taped lengths page of the check sheet (SHT-31)', () => {
  beforeAll(async () => { await loadLanguage('es') })

  it('has no page for a plan that keeps no taped length, and no line about one', () => {
    const sheet = check(loadedWith(undefined))
    expect(sheet.pages.some((p) => p.title === 'Taped lengths')).toBe(false)
    expect(sheet.pages[0]!.notes.join(' ')).not.toContain('Taped lengths')
  })

  it('lists every taped length, the one that differs first, right after the first page', () => {
    const sheet = check(loadedWith(tapes(0.039)))
    const page = sheet.pages[1]!
    expect(page.title).toBe('Taped lengths')
    const rows = page.table!.rows
    expect(rows).toHaveLength(3)
    expect(rows[0]!.name).toContain('Bedroom 1')
    expect(rows[0]!.detail).toContain('differs')
    // The drawing is 39 mm short of the tape: drawn less taped is negative, to the millimetre.
    expect(rows[0]!.area).toBe('-0.039 m')
    expect(rows[1]!.detail).toContain('agrees')
    expect(rows[2]!.area).toBe('0.000 m')
    expect(page.table!.heading).toContain('1 differ')
  })

  it('says on the first page that a length differs, though no finding is listed', () => {
    const sheet = check(loadedWith(tapes(0.039)))
    expect(sheet.pages[0]!.figures[0]!.value).toBe('0')
    expect(sheet.pages[0]!.notes.join(' ')).toContain('1 of 3 differ from the drawing')
  })

  it('says nothing on the first page when every taped length agrees, and still lists them', () => {
    const sheet = check(loadedWith(tapes(0)))
    expect(sheet.pages[0]!.notes.join(' ')).not.toContain('differ from the drawing')
    expect(sheet.pages[1]!.title).toBe('Taped lengths')
  })

  it('lists a length that cannot be measured after the ones that differ, with its reason', () => {
    const loaded = loadedWith([...tapes(0.039), { room: 'nowhere', wall: 'south', length: 2 }])
    const rows = check(loaded).pages[1]!.table!.rows
    expect(rows.map((r) => r.detail!.split(' ')[0])).toEqual(['differs', 'not', 'agrees', 'agrees'])
    expect(rows[1]!.area).toBe('not measured')
  })

  it('is in the sheet\'s language', () => {
    const sheet = check(loadedWith(tapes(0.039)), 'es')
    expect(sheet.pages[1]!.title).toBe('Longitudes medidas')
  })

  it('is not on the client sheet', () => {
    const sheet = sheetPages(loadedWith(tapes(0.039)), null, 'client', { name: 'plan', date })
    expect(sheet.pages.some((p) => p.title === 'Taped lengths')).toBe(false)
  })
})
