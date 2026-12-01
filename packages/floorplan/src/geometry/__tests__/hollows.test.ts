/**
 * CNT-69: a pool, a tank or a pit set into a room's floor, an item that states `hollow`: its
 * slab opening, the floor it takes off its room, how it is drawn in plan, section and 3D, and its
 * checks.
 */
import { describe, expect, it } from 'vitest'
import { HOLLOW_KINDS, parseFloorPlan, readItemKind, type Item } from '../../types/floorplan'
import { builtInItem } from '../../library/builtIn'
import { say } from '../../messages/say'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { indexPlan } from '../plan'
import { itemKindDefinition } from '../itemKinds'
import { itemFloorTaken, itemSolid, itemSymbol, roomShapes } from '../items'
import { hollowFault, hollowOutline, itemHollow, roomHollowArea } from '../hollows'
import { roomArea } from '../room'
import { validatePlan } from '../validate'
import { planEnvelope } from '../envelope'
import { planSection } from '../section'
import { planAreaFigures } from '../areas'
import { buildScene } from '../scene3d'
import { limit } from '../tolerances'
import { area } from '../vec2'

/** A pool hall, 12 by 8 m inside and 4 m high, and the items given. */
function hall(items: readonly unknown[]): FloorPlan {
  const result = compileRoomsText(['walls outside 0.3 inside 0.1 height 4', 'room h "Pool hall" sport 12 x 8 at 0,0'].join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan({ ...(result.plan as object), items })
}

const POOL = { id: 'pool', kind: 'pool', at: [6, 4], size: [8, 3], hollow: { depth: 1.4, water: 1.3 } }

const codes = (plan: FloorPlan, id: string): string[] => validatePlan(plan).issues.filter((issue) => issue.id === id).map((issue) => issue.code)
const hallArea = (plan: FloorPlan): number => roomArea(plan.rooms.find((r) => r.id === 'h')!, indexPlan(plan))

describe('a pool set into a room (CNT-69)', () => {
  const plan = hall([POOL])
  const bare = hall([])
  const pool = plan.items!.find((i) => i.id === 'pool')!

  it('reads its hollow, its height left out as its depth', () => {
    expect(pool.hollow).toEqual({ depth: 1.4, water: 1.3 })
    expect(pool.height).toBe(1.4)
    const hollow = itemHollow(pool)!
    expect(hollow.area).toBeCloseTo(24, 6)
    expect(hollow.perimeter).toBeCloseTo(22, 6)
    expect(hollow.volume).toBeCloseTo(24 * 1.3, 6)
    expect(hollow.coping).toBe(0)
  })

  it('is a fixture kind of its own, with its words, its library entry and plain words read as it', () => {
    for (const kind of HOLLOW_KINDS) {
      expect(itemKindDefinition(kind)?.group, kind).toBe('fixture')
      expect(builtInItem(kind)?.kind, kind).toBe(kind)
      for (const key of [`kind.about.${kind}`, `issue.part.item.${kind}`, `issue.part.Item.${kind}`, `describe.fixture.${kind}.one`, `describe.fixture.${kind}.many`] as const) {
        expect(say('en', key as Parameters<typeof say>[1], { id: 'x', count: 1 }), key).not.toBe(key)
        expect(say('es', key as Parameters<typeof say>[1], { id: 'x', count: 1 }), key).not.toBe(key)
      }
    }
    expect(['Swimming pool', 'plunge pool', 'sump', 'service pit'].map(readItemKind)).toEqual(['pool', 'pool', 'pit', 'pit'])
  })

  it('takes its outline off the room\'s floor area, once, and is not floor its fixtures take', () => {
    expect(hallArea(bare) - hallArea(plan)).toBeCloseTo(24, 6)
    expect(roomHollowArea(plan.rooms[0]!, indexPlan(plan))).toBeCloseTo(24, 6)
    expect(itemFloorTaken(plan.items!, roomShapes(indexPlan(plan))).get('h') ?? 0).toBe(0)
  })

  it('is listed in the area figures and said in a note, the gross figures holding it', () => {
    const figures = planAreaFigures(plan)
    const withPool = figures.floors[0]!
    const without = planAreaFigures(bare).floors[0]!
    expect(withPool.rooms[0]!.hollows).toEqual({ area: expect.closeTo(24, 6), ids: ['pool'] })
    expect(withPool.hollows).toBeCloseTo(24, 6)
    expect(withPool.net).toBeCloseTo(without.net - 24, 6)
    expect(withPool.grossInternal).toBeCloseTo(without.grossInternal!, 6)
    expect(figures.notes.some((note) => note.includes('pool, tank or pit'))).toBe(true)
  })

  it('opens its floor\'s slab over its outline', () => {
    const slab = planEnvelope(plan).floors[0]!.slab!
    const opening = slab.openings.find((o) => o.kind === 'hollow')!
    expect(opening.via).toBe('pool')
    expect(opening.room).toBe('h')
    expect(opening.area).toBeCloseTo(24, 6)
    expect(slab.area).toBeCloseTo(planEnvelope(bare).floors[0]!.slab!.area - 24, 6)
  })

  it('is drawn in plan by its edge and three waves, or its diagonals when dry', () => {
    const symbol = itemSymbol(pool)!
    expect(symbol.rings).toHaveLength(1)
    expect(area(symbol.rings[0]!)).toBeCloseTo(24, 6)
    expect(symbol.lines).toHaveLength(3)
    const dry = itemSymbol({ ...pool, hollow: { depth: 1 } })!
    expect(dry.lines).toHaveLength(2)
  })

  it('is raised below the floor in 3D: its lining, and its water marked as water', () => {
    const blocks = itemSolid(pool)
    const lining = limit('hollowLiningDrawn')
    const water = blocks.filter((b) => b.water === true)
    expect(water).toHaveLength(1)
    expect(water[0]!.bottom).toBeCloseTo(-1.4, 9)
    expect(water[0]!.top).toBeCloseTo(-0.1, 9)
    expect(Math.min(...blocks.map((b) => b.bottom))).toBeCloseTo(-1.4 - lining, 9)
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(0, 9)
    // Its bottom and one side for each edge.
    expect(blocks.filter((b) => b.water !== true)).toHaveLength(5)
    const scene = buildScene(plan)
    expect(scene.items?.find((i) => i.id === 'pool')?.blocks.some((b) => b.water === true)).toBe(true)
  })

  it('stands its coping above the floor when it is raised', () => {
    const raised = itemSolid({ ...pool, hollow: { depth: 1.4, water: 1.3, coping: 0.45 } })
    expect(Math.max(...raised.map((b) => b.top))).toBeCloseTo(0.45, 9)
  })

  it('is cut in section: its water as water, its lining as the item', () => {
    const section = planSection(plan, { from: { x: -1, y: 4 }, to: { x: 13, y: 4 }, toward: 'left' })
    const water = (section.water ?? []).filter((w) => w.id === 'pool')
    expect(water).toHaveLength(1)
    expect(water[0]!.x1 - water[0]!.x0).toBeCloseTo(8, 6)
    expect(water[0]!.level).toBeCloseTo(-0.1, 6)
    expect(water[0]!.bed[0]![1]).toBeCloseTo(-1.4, 6)
    expect(section.items.some((part) => part.id === 'pool')).toBe(true)
  })

  it('raises no note in a plan as drawn', () => {
    expect(codes(plan, 'pool')).toEqual([])
  })
})

describe('a hollow\'s outline, checks and other kinds (CNT-69)', () => {
  it('takes a shaped outline from its middle, turned with it, its size left out as the box round it', () => {
    const plan = hall([{ id: 'ell', kind: 'pool', at: [6, 4], turn: 90, hollow: { depth: 1.2, water: 1, outline: [[-3, -1], [3, -1], [3, 1], [0, 1], [0, 2], [-3, 2]] } }])
    const item = plan.items![0]!
    expect(item.size).toEqual([6, 4])
    const outline = hollowOutline(item)!
    expect(area(outline)).toBeCloseTo(6 * 2 + 3 * 1, 6)
    // Turned a quarter: its first point, 3 m to its left and 1 m behind, lands 1 m east and 3 m south.
    expect(outline.some((p) => Math.abs(p.x - 7) < 1e-9 && Math.abs(p.y - 1) < 1e-9)).toBe(true)
    expect(itemHollow(item)!.area).toBeCloseTo(15, 6)
  })

  it('names an outline that crosses itself, and leaves the item out', () => {
    const plan = hall([{ id: 'knot', kind: 'pit', at: [6, 4], size: [2, 2], height: 1, hollow: { depth: 1, outline: [[-1, -1], [1, 1], [1, -1], [-1, 1]] } }])
    expect(hollowFault(plan.items![0]!)).toBe('outline')
    const issue = validatePlan(plan).issues.find((i) => i.id === 'knot')!
    expect(issue.code).toBe('item/hollow-outline')
    expect(issue.severity).toBe('error')
    expect(planEnvelope(plan).floors[0]!.slab!.openings).toEqual([])
  })

  it('names water above its coping', () => {
    const plan = hall([{ ...POOL, hollow: { depth: 1.4, water: 1.6, coping: 0.1 } }])
    const issue = validatePlan(plan).issues.find((i) => i.id === 'pool' && i.code === 'item/hollow-overflow')!
    expect(issue.severity).toBe('warning')
    expect(issue.message).toContain('0.10 m above its coping')
  })

  it('names a pool or a pit with no hollow, which is then no hollow at all', () => {
    const plan = hall([{ id: 'p', kind: 'pool', at: [6, 4], size: [8, 3], height: 1.4 }])
    expect(codes(plan, 'p')).toEqual(['item/hollow-missing'])
    expect(planEnvelope(plan).floors[0]!.slab!.openings).toEqual([])
    expect(Math.max(...itemSolid(plan.items![0]!).map((b) => b.top))).toBeLessThan(0.1)
  })

  it('sets a tank into the floor when it states a hollow, and is not too tall for its room however deep', () => {
    const plan = hall([{ id: 't', kind: 'tank', at: [3, 3], size: [2, 2], hollow: { depth: 6, water: 5 } }])
    const item: Item = plan.items![0]!
    expect(itemHollow(item)!.volume).toBeCloseTo(20, 6)
    expect(codes(plan, 't')).toEqual([])
    expect(planEnvelope(plan).floors[0]!.slab!.openings.map((o) => o.via)).toEqual(['t'])
  })
})
