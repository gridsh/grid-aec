/**
 * SHT-71: a door or window that rises past its wall's top under the roof is drawn in a section up
 * to that top, never through the roof, and named.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planSection } from '../section'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })

/** A 10 x 8 m house under a gable roof whose eaves are 2.00 m up its south and north walls, a 2.10 m door in the south wall. */
function house(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 2.7, roof: { shape: 'gable', eaves: 2.0, pitch: 35, ridgeRuns: 'east-west' } }],
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [10, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'door', wall: 's', type: 'door', offset: 4, width: 0.9, height: 2.1 }],
  })
}

describe('an opening under the eaves in a section (SHT-71)', () => {
  it('cuts a 2.10 m door under a 2.00 m eaves line with its head at 2.00 m, and names it', () => {
    const section = planSection(house(), { from: { x: 4.45, y: -2 }, to: { x: 4.45, y: 10 }, toward: 'left' })
    const door = section.openings.find((o) => o.id === 'door')
    expect(door).toBeDefined()
    expect(door!.sill).toBe(0)
    expect(door!.head).toBe(2)
    expect(section.aboveTop).toEqual([{ code: 'opening/above-roof', opening: 'door', wall: 's', floor: 'ground', head: 2.1, top: 2 }])
    const finding = section.assumed.find((a) => a.kind === 'opening-top')
    expect(finding?.ids).toEqual(['door'])
    expect(finding?.words).toContain('door')
    expect(finding?.words).toContain('not through the roof')
    // Nothing of the wall is cut over the door: the line passes through it under the eaves.
    for (const part of section.parts.filter((p) => p.kind === 'wall' && p.id === 's')) for (const ring of part.rings) for (const p of ring) expect(p.y).toBeLessThanOrEqual(2 + 1e-9)
  })

  it('sees the same door beyond the cut drawn to 2.00 m', () => {
    const section = planSection(house(), { from: { x: -2, y: 4 }, to: { x: 12, y: 4 }, toward: 'right' })
    const seen = section.beyond.flatMap((face) => face.openings ?? []).filter((o) => o.id === 'door')
    expect(seen.length).toBeGreaterThan(0)
    for (const o of seen) expect(o.head).toBe(2)
    expect(section.aboveTop?.map((a) => [a.opening, a.head, a.top])).toEqual([['door', 2.1, 2]])
  })

  it('names nothing when the door fits under the eaves', () => {
    const plan = house()
    const fits = { ...plan, openings: plan.openings.map((o) => ({ ...o, height: 1.95 })) }
    const section = planSection(fits, { from: { x: 4.45, y: -2 }, to: { x: 4.45, y: 10 }, toward: 'left' })
    expect(section.openings.find((o) => o.id === 'door')!.head).toBe(1.95)
    expect(section.aboveTop).toBeUndefined()
    expect(section.assumed.some((a) => a.kind === 'opening-top')).toBe(false)
  })
})
