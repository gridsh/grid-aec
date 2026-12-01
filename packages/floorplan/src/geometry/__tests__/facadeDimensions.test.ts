/**
 * SHT-33: an elevation's dimension chains: up its left side the levels (ground, floors, eaves,
 * ridge or parapet) and the overall height; under the ground line the overall width; and on
 * request the doors' and windows' sills, heads and sides.
 */
import { describe, expect, it } from 'vitest'
import { twoFloorHouse } from '../../test-support/plans'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { facadeGroundAt, planFacade } from '../facade'
import { facadeChains, type FacadeChain } from '../facadeDimensions'

const chain = (chains: readonly FacadeChain[], axis: FacadeChain['axis'], kind: FacadeChain['kind']) => chains.find((c) => c.axis === axis && c.kind === kind)
const values = (c: FacadeChain | undefined) => c?.dimensions.map((d) => Number(d.value.toFixed(3)))
const ends = (c: FacadeChain | undefined) => c?.dimensions.map((d) => `${d.ends[0].kind}:${d.ends[0].id}-${d.ends[1].kind}:${d.ends[1].id}`)
const sum = (c: FacadeChain | undefined) => Number((c?.dimensions.reduce((s, d) => s + d.value, 0) ?? 0).toFixed(3))

/** One room 8 × 6 m with 2.4 m walls, on a floor that states its roof (or a parapet), and a window in its south wall. */
function box(floor: Record<string, unknown>, site?: Record<string, unknown>): FloorPlan {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.4 })
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Loft', level: 0, ...floor }],
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Loft room', boundary: ['s', 'e', 'n', 'w'], use: 'bedroom' }],
    openings: [
      { id: 'win', wall: 's', type: 'window', offset: 3.5, width: 1, sill: 1, height: 1.2 },
      { id: 'door', wall: 's', type: 'door', offset: 6, width: 0.9, height: 2.1 }
    ],
    ...(site === undefined ? {} : { site })
  })
}

describe('the chains of the two-floor house seen from the south', () => {
  const facade = planFacade(twoFloorHouse(), 'south')
  const chains = facadeChains(facade)

  it('draws the levels and the overall height on the left and the overall width under the ground', () => {
    expect(chains.map((c) => `${c.axis} ${c.kind}`)).toEqual(['vertical levels', 'vertical height', 'horizontal width'])
    for (const c of chains.filter((c) => c.axis === 'vertical')) for (const d of c.dimensions) expect([d.from.x, d.to.x, d.side]).toEqual([facade.extent!.u0, facade.extent!.u0, 'left'])
    for (const c of chains.filter((c) => c.axis === 'horizontal')) for (const d of c.dimensions) expect([d.from.y, d.to.y, d.side]).toEqual([facade.ground.level, facade.ground.level, 'bottom'])
  })

  it('runs the levels from the ground through each floor to the top, adding up to the height', () => {
    const levels = chain(chains, 'vertical', 'levels')
    expect(ends(levels)).toEqual(['ground:-floor:first', 'floor:first-roof:first'])
    expect(values(levels)).toEqual([2.95, 2.95])
    expect(values(chain(chains, 'vertical', 'height'))).toEqual([5.9])
    expect(sum(levels)).toBe(5.9)
  })

  it('measures the width from wall face to wall face', () => {
    const width = chain(chains, 'horizontal', 'width')
    expect(ends(width)).toEqual(['edge:-edge:'])
    const walls = facade.faces.filter((f) => f.kind === 'wall')
    expect(width!.dimensions[0]!.value).toBeCloseTo(Math.max(...walls.map((f) => f.u1)) - Math.min(...walls.map((f) => f.u0)), 6)
  })
})

describe('a gabled box', () => {
  const plan = box({ roof: { shape: 'gable', eaves: 2.4, ridge: 4.4, ridgeRuns: 'east-west' } })

  it('marks the eaves and the ridge on the levels chain, the ridge on top', () => {
    const chains = facadeChains(planFacade(plan, 'east'))
    const levels = chain(chains, 'vertical', 'levels')
    expect(levels!.dimensions.map((d) => d.ends[1].kind)).toEqual(['eaves', 'ridge'])
    expect(chain(chains, 'vertical', 'height')!.dimensions[0]!.ends).toEqual([{ kind: 'ground', id: '' }, { kind: 'ridge', id: 'ground' }])
    expect(sum(levels)).toBe(sum(chain(chains, 'vertical', 'height')))
  })

  it('gives the window\'s sill and head and the door\'s head, and every side, only when asked', () => {
    const facade = planFacade(plan, 'south')
    expect(facadeChains(facade).some((c) => c.kind === 'openings')).toBe(false)
    const chains = facadeChains(facade, { openings: true })
    expect(chains.map((c) => `${c.axis} ${c.kind}`)).toEqual(['vertical openings', 'vertical levels', 'vertical height', 'horizontal openings', 'horizontal width'])
    const up = chain(chains, 'vertical', 'openings')
    expect(ends(up)!.slice(0, 3)).toEqual(['ground:-sill:win', 'sill:win-head:door', 'head:door-head:win'])
    expect(values(up)!.slice(0, 3)).toEqual([1, 1.1, 0.1])
    const across = chain(chains, 'horizontal', 'openings')
    expect(across!.dimensions.map((d) => d.ends[1].kind)).toEqual(['side', 'side', 'side', 'side', 'edge'])
    expect(sum(across)).toBe(sum(chain(chains, 'horizontal', 'width')))
  })

  it('stands on the parapet\'s top when a flat roof has one', () => {
    const chains = facadeChains(planFacade(box({ parapet: 0.9 }), 'south'))
    expect(chain(chains, 'vertical', 'height')!.dimensions[0]!.ends[1]).toEqual({ kind: 'parapet', id: 'ground' })
  })
})

describe('the ground of a facade\'s chains', () => {
  it('starts the height on the ground at the building\'s left edge, and stands the width on the lowest ground', () => {
    const facade = planFacade(box({}, { groundSides: { west: 0, east: -1 } }), 'south')
    const chains = facadeChains(facade)
    const height = chain(chains, 'vertical', 'height')!.dimensions[0]!
    expect(height.from.y).toBeCloseTo(facadeGroundAt(facade, facade.extent!.u0), 6)
    expect(height.from.y).toBeGreaterThan(-0.1)
    expect(chain(chains, 'horizontal', 'width')!.dimensions[0]!.from.y).toBeCloseTo(-1, 1)
  })

  it('gives nothing for a side nothing faces', () => {
    expect(facadeChains(planFacade(parseFloorPlan({ version: '1', walls: [], rooms: [], openings: [] }), 'east'))).toEqual([])
  })
})
