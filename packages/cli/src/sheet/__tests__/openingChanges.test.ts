/**
 * CMD-78: the check set of a plan with phases has a page of its openings existing against
 * proposed, from the same rows as grid_schedule of=openings compare=phase; a plan with no phase has none.
 */
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { refurbishment } from '@ongrid/floorplan/test-support/phases'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { sheetPages } from '../pages'

const date = new Date('2026-11-21T12:00:00Z')
const loaded = (plan: FloorPlan): LoadedPlan => {
  const { issues, broken } = validatePlan(plan)
  return { file: 'refurb.json', plan, issues, broken }
}

describe('the openings existing and proposed on the check set (CMD-78)', () => {
  it('is the last page of a phased plan\'s check set, with each opening, its change and the totals', () => {
    const sheet = sheetPages(loaded(refurbishment()), null, 'check', { name: 'refurb', date })
    const page = sheet.pages[sheet.pages.length - 1]!
    expect(page.title).toBe('Openings, existing and proposed')
    const rows = page.table!.rows
    // SHT-66: rows name each opening by its mark and type, never its id.
    const bath = rows.find((r) => r.detail?.startsWith('inside, 0.70 m × 2.10 m'))!
    expect(bath.detail).toBe('inside, 0.70 m × 2.10 m → 0.90 m × 2.10 m; hole 1.5 → 1.9; widened')
    expect(bath.area).toBe('+0.4')
    expect(rows.some((r) => r.detail?.includes('blocked'))).toBe(true)
    expect(rows.some((r) => / (d-bath|win-south-old)$/.test(r.name))).toBe(false)
    expect(rows.some((r) => r.name === 'south face')).toBe(true)
    expect(page.table!.total!.name).toBe('In all')
    expect(page.table!.heading).toBe('Openings, existing and proposed / change in hole area, m²')
  })

  it('is not there for a plan with no phase', () => {
    const plain = refurbishment()
    const standing = <T extends { readonly phase?: string }>(parts: readonly T[]): T[] => parts.filter((p) => p.phase !== 'demolished').map((p) => ({ ...p, phase: undefined }))
    const unphased = { ...plain, walls: standing(plain.walls), openings: standing(plain.openings), rooms: standing(plain.rooms) } as FloorPlan
    const sheet = sheetPages(loaded(unphased), null, 'check', { name: 'refurb', date })
    expect(sheet.pages.map((p) => p.title)).not.toContain('Openings, existing and proposed')
  })
})
