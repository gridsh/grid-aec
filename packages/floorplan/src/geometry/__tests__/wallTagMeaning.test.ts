/**
 * SHT-91: one tag, one meaning, on a flat whose back room is made into a bedroom
 * (`bedroomRenovation`): the partition `p` (0,3)-(4,3) is demolished, the wall `b` (4,0)-(4,6)
 * between the bedroom and the bathroom is kept, and the storage wall `store` (2,6)-(2,4) is new.
 */
import { describe, expect, it } from 'vitest'
import { loadLanguage } from '../../messages/say'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { bedroomRenovation } from '../../test-support/phases'
import { planReadFrom, planStandingIn, planInState } from '../phases'
import { drawnWallTagsOn, markStem, planMarkStems, removedWallTags, wallTagStem, wallTags, wallTagsOn } from '../wallTags'

const renovation = bedroomRenovation

/** The plan with its phases read off and read again from its file: what numbered the existing plan before SHT-91. */
const asAPlanOfItsOwn = (plan: FloorPlan): FloorPlan => parseFloorPlan(JSON.parse(JSON.stringify(plan)))

const tagOf = (tags: readonly { tag: string; wall: string }[], wall: string): string[] => tags.filter((t) => t.wall === wall).map((t) => t.tag)

describe('one wall, one tag, in every phase', () => {
  const plan = renovation()
  const existing = planStandingIn(plan, 'before')
  const demolition = planInState(plan, 'before')
  const proposed = planInState(plan, 'after')

  it('reads each state back to the plan it was read from', () => {
    expect(planReadFrom(existing)).toBe(plan)
    expect(planReadFrom(demolition)).toBe(plan)
    expect(planReadFrom(proposed)).toBe(plan)
    expect(planReadFrom(plan)).toBe(plan)
  })

  it('gives the kept wall b its tag after the work on the existing, demolition and new plans', () => {
    // Before SHT-91 the existing plan was numbered as a plan of its own: the outside walls W01 to
    // W04, then p W05 and b, cut by p, W06a and W06b; after the work b is W05 and the new store
    // W06. So b was W06a and W06b on the existing plan and W05 on the new one.
    expect(tagOf(wallTagsOn(asAPlanOfItsOwn(existing), 'ground'), 'b')).toEqual(['W06a', 'W06b'])
    expect(tagOf(wallTagsOn(proposed, 'ground'), 'b')).toEqual(['W05'])
    for (const drawn of [existing, demolition, proposed, plan]) expect(tagOf(drawnWallTagsOn(drawn, 'ground'), 'b')).toEqual(['W05'])
  })

  it('gives the new wall a tag no wall of the existing plan holds, and the removed partition X01', () => {
    const after = drawnWallTagsOn(proposed, 'ground')
    const before = drawnWallTagsOn(existing, 'ground')
    expect(tagOf(after, 'store')).toEqual(['W06'])
    expect(before.map((t) => t.tag)).not.toContain('W06')
    expect(tagOf(before, 'p')).toEqual(['X01'])
    expect(tagOf(drawnWallTagsOn(demolition, 'ground'), 'p')).toEqual(['X01'])
    expect(tagOf(after, 'p')).toEqual([])
    expect(removedWallTags(plan).map((t) => `${t.tag} ${t.wall}`)).toEqual(['X01 p'])
  })

  it('keeps each wall that stands after the work at its segments after it on the existing plan', () => {
    // w is cut at y 3 by p before the work and is whole after it; n is cut at x 4 by b, and at x 2 by store after it.
    const after = drawnWallTagsOn(proposed, 'ground').filter((t) => t.wall !== 'store')
    const before = drawnWallTagsOn(existing, 'ground').filter((t) => t.wall !== 'p')
    expect(before.map((t) => `${t.tag} ${t.wall}`)).toEqual(after.map((t) => `${t.tag} ${t.wall}`))
    expect(tagOf(before, 'w')).toHaveLength(1)
    expect(tagOf(before, 'n')).toEqual(['W01a', 'W01b', 'W01c'])
  })

  it('lists one tag for each wall in all, and none twice', () => {
    const all = [...wallTags(plan), ...removedWallTags(plan)]
    const walls = new Map<string, Set<string>>()
    for (const tag of all) walls.set(tag.tag, new Set([...(walls.get(tag.tag) ?? []), tag.wall]))
    expect([...walls.values()].every((set) => set.size === 1)).toBe(true)
  })

  it('gives the same tags twice running', () => {
    const once = JSON.stringify(drawnWallTagsOn(renovation(), 'ground'))
    const again = JSON.stringify(drawnWallTagsOn(renovation(), 'ground'))
    expect(again).toBe(once)
  })
})

describe('a stem no opening uses', () => {
  const window_ = (id: string, wall: string, offset: number, mark?: string) => ({ id, wall, type: 'window', offset, width: 1.2, height: 1.2, sill: 0.9, ...(mark === undefined ? {} : { properties: { mark } }) })

  it('reads a mark\'s letters before its number', () => {
    expect(markStem('W17')).toBe('W')
    expect(markStem('WT-2')).toBe('WT')
    expect(markStem('d04a')).toBe('D')
    expect(markStem('Front door')).toBeNull()
    expect(markStem('wall-200')).toBeNull()
  })

  it('keeps W01 for a plan of doors only, and takes WT01 when a window is marked W1', () => {
    expect(wallTagStem(renovation())).toBe('W')
    expect(wallTags(renovation())[0]!.tag).toBe('W01a')
    const windowed = renovation([{ id: 'd1', wall: 's', type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0 }, window_('win1', 'e', 2)])
    expect([...planMarkStems(windowed)].sort()).toEqual(['D', 'W'])
    expect(wallTagStem(windowed)).toBe('WT')
    expect(wallTags(windowed).map((t) => t.tag).slice(0, 4)).toEqual(['WT01a', 'WT01b', 'WT01c', 'WT02'])
    expect(removedWallTags(windowed).map((t) => t.tag)).toEqual(['X01'])
  })

  it('keeps W01 when the windows are marked otherwise, and steps past WT when a type is WT1', () => {
    const glazed = renovation([window_('win1', 'e', 2, 'G1')])
    expect(wallTagStem(glazed)).toBe('W')
    const typed = parseFloorPlan({ ...renovation([window_('win1', 'e', 2)]), types: { windows: [{ id: 'WT1', name: 'Casement' }] } })
    expect(wallTagStem(typed)).toBe('WL')
  })

  it('takes the next free stem for the removed walls when a mark begins with X', () => {
    const crossed = renovation([window_('win1', 'e', 2, 'X1')])
    expect(removedWallTags(crossed).map((t) => t.tag)).toEqual(['XW01'])
  })

  it('takes the Spanish marks\' letters, P, V and H, and keeps W', async () => {
    await loadLanguage('es')
    const spanish = parseFloorPlan({ ...renovation([window_('win1', 'e', 2)]), display: { language: 'es' } })
    expect(wallTagStem(spanish)).toBe('W')
  })
})
