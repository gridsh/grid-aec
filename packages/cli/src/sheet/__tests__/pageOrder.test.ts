import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { parseSheetWords, sheetWordsProblem, SheetWordsRefused, sheetWordsJsonSchema } from '@ongrid/floorplan/types/sheet'
import { duplexHouse } from '@ongrid/floorplan/test-support/plans'
import type { LoadedPlan } from '../../command/plan'
import { inOrder } from '../pageOrder'
import { sheetPages } from '../pages'

const date = new Date('2026-11-21T12:00:00Z')
const loadedOf = (extra: Record<string, unknown>): LoadedPlan => {
  const plan = parseFloorPlan({ ...duplexHouse(), ...extra })
  return { file: 'p.json', plan, ...validatePlan(plan) }
}
const plot = { site: { boundary: [[-5, -5], [25, -5], [25, 25], [-5, 25]] } }
const kinds = (loaded: LoadedPlan, words: Parameters<typeof sheetPages>[1] = null) => sheetPages(loaded, words, 'client', { name: 'x', date }).pages.map((p) => p.kind)

describe('the order of a client sheet (SHT-55)', () => {
  it('puts the site page straight after the cover when the plan has a site', () => {
    const k = kinds(loadedOf(plot))
    expect(k[0]).toBe('cover')
    expect(k[1]).toBe('site')
    expect(k[2]).toBe('floor')
  })

  it('keeps its pages when the plan has no site', () => {
    expect(kinds(loadedOf({}))).not.toContain('site')
    expect(kinds(loadedOf({}))[0]).toBe('cover')
  })

  it('takes the order from the sheet words, the pages left out following', () => {
    const k = kinds(loadedOf(plot), { version: '1', pages: ['cover', 'floors'] })
    expect(k.slice(0, 2)).toEqual(['cover', 'floor'])
    expect(k).toContain('site')
    expect(k.indexOf('site')).toBeGreaterThan(k.lastIndexOf('floor'))
  })

  it('ignores a page the sheet has none of, and never touches the check sheet', () => {
    expect(kinds(loadedOf({}), { version: '1', pages: ['site', 'cover'] })[0]).toBe('cover')
    expect(kinds(loadedOf(plot), { version: '1', pages: ['site', 'cover'] }).slice(0, 2)).toEqual(['site', 'cover'])
    const check = sheetPages(loadedOf(plot), { version: '1', pages: ['floors'] }, 'check', { name: 'x', date }).pages.map((p) => p.kind)
    expect(check[0]).toBe('summary')
  })

  it('orders by name, keeping a name’s pages in their own order', () => {
    const bodies = [{ kind: 'floor', n: 1 }, { kind: 'cover', n: 2 }, { kind: 'floor', n: 3 }] as const
    expect(inOrder(bodies, ['floors']).map((b) => b.n)).toEqual([1, 3, 2])
  })

  it('refuses a page name twice or one that is not a page', () => {
    expect(sheetWordsProblem({ version: '1', pages: ['cover', 'cover'] }, null)).toMatch(/twice/)
    expect(sheetWordsProblem({ version: '1', pages: ['nope'] }, null)).toMatch(/pages\[0\]/)
    expect(sheetWordsProblem({ version: '1', pages: 'cover' }, null)).toMatch(/list/)
    expect(() => parseSheetWords({ version: '1', pages: ['x'] }, [])).toThrow(SheetWordsRefused)
    expect(parseSheetWords({ version: '1', pages: ['site', 'cover'] }, []).pages).toEqual(['site', 'cover'])
  })

  it('shows the page names in the schema a tool gives', () => {
    const schema = sheetWordsJsonSchema() as { properties: Record<string, { items: { enum: string[] } }> }
    expect(schema.properties['pages']!.items.enum).toContain('site')
  })
})
