/**
 * SHT-36: a clear height a floor or a room states, set under the eaves of the roof its floor
 * states or the underside over its storey, and dimensioned in the section's detail chain.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { roomClearHeight, statedClearHeights } from '../clearHeight'
import { planSection } from '../section'
import { sectionChains, type SectionChain } from '../sectionDimensions'

/** A shed 30 × 20 m with 13.5 m walls, its floor and its one room stating what they are given. */
function shed(floor: Record<string, unknown>, room: Record<string, unknown> = {}): FloorPlan {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 13.5 })
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 13.5, ...floor }],
    walls: [wall('s', [0, 0], [30, 0]), wall('e', [30, 0], [30, 20]), wall('n', [30, 20], [0, 20]), wall('w', [0, 20], [0, 0])],
    rooms: [{ id: 'hall', name: 'Warehouse', boundary: ['s', 'e', 'n', 'w'], ...room }],
    openings: []
  })
}

const across = (plan: FloorPlan) => sectionChains(planSection(plan, { from: { x: 15, y: -2 }, to: { x: 15, y: 22 }, toward: 'left' }))
const detail = (chains: readonly SectionChain[]) => chains.find((c) => c.kind === 'detail')
const ends = (c: SectionChain | undefined) => c?.dimensions.map((d) => `${d.ends[0].kind}:${d.ends[0].id}-${d.ends[1].kind}:${d.ends[1].id}`)
const values = (c: SectionChain | undefined) => c?.dimensions.map((d) => Number(d.value.toFixed(3)))

describe('the clear heights a plan states', () => {
  it('gives a floor\'s own under the underside over its storey, with the depth between', () => {
    expect(statedClearHeights(shed({ clearHeight: 12 }))).toEqual([
      { floor: 'ground', room: null, source: 'floor', stated: 12, top: 12, under: { kind: 'underside', level: 13.5 }, depth: 1.5 }
    ])
  })

  it('sets one under the eaves of the roof the floor states', () => {
    const [clear] = statedClearHeights(shed({ clearHeight: 12, roof: { shape: 'gable', eaves: 13.5, ridge: 16 } }))
    expect(clear!.under).toEqual({ kind: 'eaves', level: 13.5 })
    expect(clear!.depth).toBeCloseTo(1.5, 9)
  })

  it('reads a room\'s own before its floor\'s, from its own floor', () => {
    const plan = shed({ clearHeight: 12 }, { clearHeight: 11, floorOffset: 0.5 })
    expect(statedClearHeights(plan).map((c) => [c.room, c.top, c.depth])).toEqual([[null, 12, 1.5], ['hall', 11.5, 2]])
    expect(roomClearHeight(plan.rooms[0]!, plan.floors![0]!, 13.5)!.source).toBe('room')
  })

  it('keeps one at or above the underside, with no depth', () => {
    expect(statedClearHeights(shed({ clearHeight: 14 }))[0]!.depth).toBeNull()
  })

  it('is none on a plan that states none', () => {
    expect(statedClearHeights(shed({}))).toEqual([])
  })
})

describe('a clear height in section', () => {
  it('is dimensioned beside the eaves it is set under', () => {
    const chains = across(shed({ clearHeight: 12, roof: { shape: 'gable', eaves: 13.5, ridge: 16, ridgeRuns: 'east-west' } }))
    const chain = detail(chains)
    expect(ends(chain)!.slice(0, 2)).toEqual(['floor:ground-clear:hall', 'clear:hall-eaves:ground'])
    expect(values(chain)!.slice(0, 2)).toEqual([12, 1.5])
  })

  it('is dimensioned under the underside over a storey with no roof stated', () => {
    const chain = detail(across(shed({ clearHeight: 12 })))
    expect(ends(chain)!.slice(0, 2)).toEqual(['floor:ground-clear:hall', 'clear:hall-underside:ground'])
    expect(values(chain)!.slice(0, 2)).toEqual([12, 1.5])
  })

  it('leaves the chains as they were when none is stated', () => {
    const chain = detail(across(shed({})))
    expect(ends(chain)!.some((e) => e.includes('clear') || e.includes('underside') || e.includes('eaves'))).toBe(false)
  })
})
