/**
 * CNT-74 (C16): a fixture and a column may state a phase. The building after the work leaves out
 * what is demolished, the drawing keeps it apart, the diff lists each fixture moved, added,
 * removed or resized with its distance, and the plan refuses a phase it does not know.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan, type Phase } from '../../types/floorplan'
import { compareBuildings, diffPlans } from '../diff'
import { buildFloorPlan } from '../floorplan'
import { partPhases, phaseCounts, planHasPhases, planInState } from '../phases'

const flat = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(resolve(__dirname, '../../../fixtures'), 'two-bed-flat.json'), 'utf8')))

const wc = (at: [number, number], phase?: Phase) => ({ id: 'wc', kind: 'toilet', at, size: [0.4, 0.65] as [number, number], height: 0.8, ...(phase === undefined ? {} : { phase }) })
const withItems = (items: readonly object[], columns: readonly object[] = []): FloorPlan => parseFloorPlan({ ...flat(), items, ...(columns.length === 0 ? {} : { columns }) })

describe('a phase on a fixture and a column', () => {
  it('is read, and a plan that states one only there has phases', () => {
    const plan = withItems([wc([8, 5.8], 'demolished')], [{ id: 'col', shape: 'square', width: 0.3, at: [3, 3], phase: 'new' }])
    expect(planHasPhases(plan)).toBe(true)
    expect(partPhases(plan).get('wc')).toBe('demolished')
    expect(partPhases(plan).get('col')).toBe('new')
    expect(phaseCounts(plan).demolished.items).toBe(1)
    expect(phaseCounts(plan).new.columns).toBe(1)
    expect(planHasPhases(withItems([wc([8, 5.8])]))).toBe(false)
  })

  it('refuses a phase it does not know', () => {
    expect(() => withItems([{ ...wc([8, 5.8]), phase: 'moved' }])).toThrow()
  })

  it('leaves a demolished fixture out of the building after the work and a new one out of the building before', () => {
    const plan = withItems([wc([8, 5.8], 'demolished'), { ...wc([8, 5.8]), id: 'wc2', phase: 'new' }])
    expect(planInState(plan, 'after').items?.map((i) => i.id)).toEqual(['wc2'])
    expect(planInState(plan, 'before').items?.map((i) => i.id)).toEqual(['wc'])
  })

  it('draws the demolished fixture apart from the fixtures that stand after the work', () => {
    const drawing = buildFloorPlan(withItems([wc([8, 5.8], 'demolished'), { ...wc([8, 5.8]), id: 'wc2', phase: 'new' }]))
    expect(drawing.items.map((i) => [i.id, i.phase])).toEqual([['wc2', 'new']])
    expect(drawing.demolishedItems?.map((i) => i.id)).toEqual(['wc'])
  })
})

describe('the diff of fixtures', () => {
  const diffOf = (a: FloorPlan, b: FloorPlan) => diffPlans(a, b).changes.filter((c) => c.entity.type === 'item')

  it('says a toilet moved 0.7 m, with the distance', () => {
    const [change] = diffOf(withItems([wc([8, 5.8])]), withItems([wc([8.7, 5.8])]))
    expect(change?.kind).toBe('modified')
    expect(change?.props).toEqual([{ key: 'at', before: [8, 5.8], after: [8.7, 5.8] }])
    expect(change?.summary).toMatch(/moved 0\.70 m$/)
  })

  it('lists a fixture added, removed and resized', () => {
    const added = diffOf(withItems([]), withItems([wc([8, 5.8])]))
    expect(added.map((c) => c.kind)).toEqual(['added'])
    expect(diffOf(withItems([wc([8, 5.8])]), withItems([])).map((c) => c.kind)).toEqual(['removed'])
    const [resized] = diffOf(withItems([wc([8, 5.8])]), withItems([{ ...wc([8, 5.8]), size: [0.5, 0.7] }]))
    expect(resized?.summary).toContain('resized 0.40 × 0.65 → 0.50 × 0.70 m')
  })

  it('lists a fixture whose phase and facts changed', () => {
    const [change] = diffOf(withItems([wc([8, 5.8])]), withItems([{ ...wc([8, 5.8], 'demolished'), properties: { code: 'V-100' } }]))
    expect(change?.props.map((p) => p.key)).toEqual(['properties', 'phase'])
    expect(change?.summary).toContain('facts changed')
    expect(change?.summary).toContain('to be demolished')
  })

  it('says nothing of a fixture that did not change, and a plan with no fixtures gives none', () => {
    expect(diffOf(withItems([wc([8, 5.8])]), withItems([wc([8, 5.8])]))).toEqual([])
    expect(diffPlans(flat(), flat()).changes).toEqual([])
  })

  it('lists a column moved in the building comparison, with its room', () => {
    const column = { id: 'col', shape: 'square', width: 0.3, at: [3, 3] }
    const compared = compareBuildings(withItems([], [column]), withItems([], [{ ...column, at: [3, 3.5] }]))
    expect(compared.changes.map((c) => c.text)).toEqual([expect.stringMatching(/^Column "col" moved 0\.50 m$/)])
  })

  it('lists the moved toilet in the building comparison and does not call a plan shifted as a whole a move', () => {
    const compared = compareBuildings(withItems([wc([8, 5.8])]), withItems([wc([8.7, 5.8])]))
    expect(compared.changes.map((c) => c.text)).toHaveLength(1)
    expect(compared.changes[0]!.text).toContain('moved 0.70 m')
    expect(compared.sameBuilding).toBe(false)
    expect(compareBuildings(withItems([wc([8, 5.8])]), withItems([wc([8, 5.8])])).changes).toEqual([])
  })
})
