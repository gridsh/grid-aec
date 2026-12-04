/**
 * CNT-77: a deck as an item: its boards, joists, posts and steps laid out from its size, its
 * height and its own figures, its edges measured against the building's walls, drawn in plan,
 * raised in 3D and seen in the elevations though it has no walls.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, readItemKind, type Item } from '../../types/floorplan'
import { builtInItem } from '../../library/builtIn'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { liesUnderfoot, standsOutdoor, takesFloor } from '../itemKinds'
import { itemSolid, itemSymbol } from '../items'
import { deckLayout, deckTreads } from '../deck'
import { deckTakeoff } from '../deckTakeoff'
import { validatePlan } from '../validate'
import { planFacade } from '../facade'
import { limit } from '../tolerances'

const CABIN = ['walls outside 0.3 inside 0.1 height 2.7', 'room c "Cabin" living 8 x 5 at 0,0']

function written(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const deck = (over: Partial<Item> = {}): Item => ({ id: 'd1', kind: 'deck', at: [0, 0], size: [4, 2], height: 0.6, ...over }) as Item

/** The cabin with a 4 × 2 m deck along the outside face of its south wall, its back against it. */
function withDeck(over: Partial<Item> = {}): FloorPlan {
  const cabin = written(CABIN)
  const south = Math.min(...cabin.walls.flatMap((w) => [w.start[1], w.end[1]]))
  const thickness = cabin.walls.find((w) => w.start[1] === south && w.end[1] === south)!.thickness
  const face = south - thickness / 2
  return { ...cabin, items: [deck({ at: [4, face - 1], turn: 180, ...over })] }
}

describe('a deck (CNT-77)', () => {
  it('is furniture that stands in the open and that things stand on, read from its plain word and placed from the library', () => {
    expect(standsOutdoor('deck')).toBe(true)
    expect(liesUnderfoot('deck')).toBe(true)
    expect(takesFloor('deck')).toBe(false)
    expect(readItemKind('Decking')).toBe('deck')
    expect(builtInItem('deck')).toMatchObject({ kind: 'deck', size: [4, 2] })
  })

  it('lays out its boards, joists, posts and steps by Grid\'s own sizes', () => {
    const layout = deckLayout({ ...deck(), deck: { steps: { side: 'front' } } })
    expect(layout.area).toBeCloseTo(8)
    expect(layout.boards.rows).toBe(Math.ceil(2 / limit('deckBoard')))
    expect(layout.boards.run).toBeCloseTo(layout.boards.rows * 4)
    // A joist at each end, each gap within the spacing.
    expect(layout.joists.at).toHaveLength(Math.ceil(4 / limit('deckJoists')) + 1)
    expect(layout.joists.at[0]).toBeCloseTo(-2)
    expect(layout.joists.at.at(-1)).toBeCloseTo(2)
    expect(layout.joists.stated).toBe(false)
    expect(layout.joists.run).toBeCloseTo(layout.joists.at.length * 2)
    // Posts in rows, at the ends of each, no span past the most.
    expect(layout.posts.along).toHaveLength(4)
    expect(layout.posts.rows).toHaveLength(3)
    expect(layout.posts.count).toBe(12)
    for (let i = 1; i < layout.posts.along.length; i++) expect(layout.posts.along[i]! - layout.posts.along[i - 1]!).toBeLessThanOrEqual(limit('deckPosts'))
    // Its steps: equal risers within the most, a tread fewer than risers.
    expect(layout.steps).toMatchObject({ side: 'front', width: limit('deckStepWidth'), widthStated: false, risers: 4, treads: 3 })
    expect(layout.steps!.rise).toBeCloseTo(0.15)
    expect(layout.steps!.reach).toBeCloseTo(3 * limit('deckGoing'))
  })

  it('takes the spacing, the span and the steps it states', () => {
    const layout = deckLayout({ ...deck(), deck: { joists: 0.5, posts: 2.5, steps: { side: 'left', width: 3 } } })
    expect(layout.joists).toMatchObject({ spacing: 0.5, stated: true })
    expect(layout.joists.at).toHaveLength(9)
    expect(layout.posts).toMatchObject({ span: 2.5, stated: true, count: 6 })
    // Steps no wider than the side they go down from.
    expect(layout.steps).toMatchObject({ side: 'left', width: 2, widthStated: true })
    const treads = deckTreads(layout)
    expect(treads.map((t) => t.box.u1)).toEqual(treads.map((_, k) => -2 - k * limit('deckGoing')))
    // A deck one step high has no tread below its top.
    expect(deckLayout({ ...deck({ height: 0.15 }), deck: { steps: { side: 'back' } } }).steps).toMatchObject({ risers: 1, treads: 0, reach: 0 })
    expect(deckLayout(deck()).steps).toBeNull()
  })

  it('measures its back against the cabin\'s wall and its other edges open, less the steps for a railing', () => {
    const plan = withDeck({ deck: { steps: { side: 'front' } } })
    const takeoff = deckTakeoff(plan.items![0]!, plan)
    expect(takeoff.edges.map((e) => [e.side, e.length, Number(e.against.toFixed(6))])).toEqual([
      ['back', 4, 4],
      ['right', 2, 0],
      ['front', 4, 0],
      ['left', 2, 0],
    ])
    expect(takeoff.fascia).toBeCloseTo(8)
    expect(takeoff.railing).toBeCloseTo(8 - limit('deckStepWidth'))
    // Standing off the wall, every edge is open.
    const apart = withDeck({ at: [4, -5] })
    expect(deckTakeoff(apart.items![0]!, apart).fascia).toBeCloseTo(12)
    // Half past the cabin's corner, half its back is against it.
    const past = withDeck({ at: [8 + 0.3, plan.items![0]!.at[1]] })
    const back = deckTakeoff(past.items![0]!, past).edges[0]!
    expect(back.against).toBeGreaterThan(1.5)
    expect(back.against).toBeLessThan(2.5)
  })

  it('draws its boards and treads, and raises its posts, frame and steps', () => {
    const one = deck({ deck: { steps: { side: 'front' } } })
    const layout = deckLayout(one)
    const symbol = itemSymbol(one)!
    expect(symbol.rings).toHaveLength(1 + 3)
    expect(symbol.lines).toHaveLength(layout.boards.rows - 1)
    const solid = itemSolid(one)
    expect(solid).toHaveLength(12 + 1 + 3)
    const frame = solid.find((b) => b.top === 0.6)!
    expect(frame.bottom).toBeCloseTo(0.6 - limit('deckFrame'))
    expect(solid.filter((b) => b.bottom === 0 && b.top === frame.bottom)).toHaveLength(12)
    // The treads step down out of its front, past its footprint.
    const treads = solid.slice(13)
    expect(treads.map((b) => Number(b.top.toFixed(6)))).toEqual([0.45, 0.3, 0.15])
    expect(Math.max(...treads.flatMap((b) => b.outline.map((p) => p.y)))).toBeCloseTo(1 + 3 * limit('deckGoing'))
  })

  it('stands outside the cabin with no note, and is seen in its front and side elevations', () => {
    const plan = withDeck({ deck: { steps: { side: 'front' } } })
    expect(validatePlan(plan).issues.filter((issue) => issue.id === 'd1').map((issue) => issue.code)).toEqual([])
    const bare = planFacade(written(CABIN), 'south')
    const facade = planFacade(plan, 'south')
    expect(facade.items).toEqual(['d1'])
    expect(facade.outline).toEqual(bare.outline)
    const faces = facade.faces.filter((face) => face.item === 'd1')
    expect(Math.max(...faces.map((f) => f.top))).toBeCloseTo(0.6)
    expect(Math.min(...faces.map((f) => f.bottom))).toBeCloseTo(0)
    expect(planFacade(plan, 'east').items).toEqual(['d1'])
  })
})
