/**
 * SHT-67: the wall tags and the setting-out, called in memory as a program imports Grid: from the
 * plan as JSON text or an object, never changing it, a refusal returned and never thrown.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { settingOut, wallTags, type FloorPlan } from '../index'

const text = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')

describe('wallTags and settingOut in the library', () => {
  it('tags every wall segment of the sample house, floor by floor', () => {
    const result = wallTags(text)
    if (!result.ok) throw new Error(result.error.message)
    expect(result.tags.filter((t) => t.floor === 'ground').map((t) => t.tag).slice(0, 4)).toEqual(['WT01a', 'WT01b', 'WT01c', 'WT02a'])
    expect(result.tags.some((t) => t.tag === 'WT101a')).toBe(true)
    expect(Object.isFrozen(result.tags[0])).toBe(true)
  })

  it('sets the sample house out from its plot\'s south-west corner, and leaves the plan as it was', () => {
    const plan = JSON.parse(text) as FloorPlan
    const before = JSON.stringify(plan)
    const result = settingOut(plan)
    if (!result.ok) throw new Error(result.error.message)
    // The boundary's first corner is (-3, -6): the house's north-west outside corner, (-0.15, 8.55), is 2.85 E and 14.55 N of it.
    expect(result.settingOut.frame).toMatchObject({ corner: 1, way: 'south-west', plot: true })
    expect(result.settingOut.points[0]!.e).toBeCloseTo(2.85, 9)
    expect(result.settingOut.points[0]!.n).toBeCloseTo(14.55, 9)
    expect(result.settingOut.distances.map((d) => [d.faces, Math.round(d.distance * 100) / 100])).toEqual([
      ['north', 3.85],
      ['east', 2.85],
      ['south', 5.85],
      ['west', 2.85],
    ])
    expect(JSON.stringify(plan)).toBe(before)
  })

  it('refuses a floor the plan does not have, and a plan it cannot read', () => {
    const floor = settingOut(text, { floor: 'attic' })
    expect(floor.ok).toBe(false)
    if (!floor.ok) expect(floor.error.code).toBe('call/not-in-plan')
    expect(wallTags('{ not a plan').ok).toBe(false)
    expect(settingOut('{ not a plan').ok).toBe(false)
  })
})
