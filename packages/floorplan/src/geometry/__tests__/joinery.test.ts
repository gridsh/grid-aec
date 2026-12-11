/**
 * CNT-62: counters and built-in joinery, straight or curved, a counter's stools, and an item
 * standing in a serving pass without blocking it.
 */
import { describe, expect, it } from 'vitest'
import { JOINERY_KINDS, parseFloorPlan, readItemKind, type Item } from '../../types/floorplan'
import { builtInItem } from '../../library/builtIn'
import { say } from '../../messages/say'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { indexPlan } from '../plan'
import { itemKindDefinition, takesFloor, isLabelledKind } from '../itemKinds'
import { itemFootprint, itemPieces, itemSolid, itemStools, itemSymbol, standsInPass } from '../items'
import { validatePlan } from '../validate'
import { floorGraph } from '../rules/graph'
import { itemUseIssues } from '../use'
import { limit } from '../tolerances'
import { area } from '../vec2'

/** A kitchen and a dining room side by side, 2.7 m high, a doorless opening between them, and the items given. */
function cafe(items: readonly Item[]): FloorPlan {
  const plan = parseFloorPlan(
    compileRoomsText(
      ['walls outside 0.3 inside 0.1 height 2.7', 'room k "Kitchen" kitchen 4 x 3 at 0,0', 'room d "Dining" dining 4 x 3 east of k', 'opening ps in k east, 1 from south, 1.2 wide'].join('\n')
    ).plan
  )
  return { ...plan, items: [...items] }
}

const codes = (plan: FloorPlan, id: string): string[] => validatePlan(plan).issues.filter((issue) => issue.id === id).map((issue) => issue.code)

/** The opening between the kitchen and the dining room, and where its hole's middle is. */
function pass(plan: FloorPlan): { id: string; middle: [number, number] } {
  const opening = plan.openings.find((o) => o.id === 'ps')!
  const wall = plan.walls.find((w) => w.id === opening.wall)!
  const along = opening.offset + opening.width / 2
  const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
  const t = along / length
  return { id: opening.id, middle: [wall.start[0] + (wall.end[0] - wall.start[0]) * t, wall.start[1] + (wall.end[1] - wall.start[1]) * t] }
}

describe('counters and joinery (CNT-62)', () => {
  it('are fixtures, each with its symbol, its solid, an entry in the library and its words', () => {
    for (const kind of JOINERY_KINDS) {
      expect(itemKindDefinition(kind)?.group, kind).toBe('fixture')
      expect(takesFloor(kind), kind).toBe(true)
      const item: Item = { id: kind, kind, at: [0, 0], size: [2, 0.6], height: 0.9 }
      expect(itemSymbol(item)!.rings.length, kind).toBeGreaterThan(0)
      expect(itemSolid(item).length, kind).toBeGreaterThan(0)
      expect(builtInItem(kind)?.kind, kind).toBe(kind)
      for (const key of [`kind.about.${kind}`, `issue.part.item.${kind}`, `issue.part.Item.${kind}`, `describe.fixture.${kind}.one`, `describe.fixture.${kind}.many`] as const) {
        expect(say('en', key as Parameters<typeof say>[1], { id: 'x', count: 1 }), key).not.toBe(key)
        expect(say('es', key as Parameters<typeof say>[1], { id: 'x', count: 1 }), key).not.toBe(key)
      }
    }
    expect(isLabelledKind('joinery')).toBe(true)
    expect(['Bar', 'bar counter', 'banquette'].map(readItemKind)).toEqual(['counter', 'counter', 'bench'])
  })

  it('reads a straight counter as before: four corners, its width its length', () => {
    const item: Item = { id: 'c', kind: 'counter', at: [1, 1], size: [3, 0.6], height: 1.05 }
    expect(itemFootprint(item)).toHaveLength(4)
    expect(itemPieces(item)).toEqual([itemFootprint(item)])
    expect(area(itemFootprint(item))).toBeCloseTo(1.8, 9)
  })

  it('bends a curved bar along its curve, its width its length along its middle line', () => {
    // A quarter round of radius 2: 3.1416 m along its middle line, 0.6 m deep.
    const length = Math.PI
    const bar: Item = { id: 'bar', kind: 'counter', at: [0, 0], size: [length, 0.6], height: 1.1, curve: { radius: 2 } }
    const foot = itemFootprint(bar)
    expect(foot.length).toBeGreaterThan(4)
    // The area of a quarter of a ring 1.7 m to 2.3 m from its centre, within the pieces' chords.
    const ring = (Math.PI / 4) * (2.3 ** 2 - 1.7 ** 2)
    expect(area(foot)).toBeGreaterThan(ring * 0.999)
    expect(area(foot)).toBeLessThan(ring * 1.0001)
    // The centre behind it, at (0, -2): every point of it lies 1.7 m to 2.3 m from there.
    for (const p of foot) {
      const r = Math.hypot(p.x, p.y + 2)
      expect(r).toBeGreaterThan(1.7 - 1e-9)
      expect(r).toBeLessThan(2.3 + 1e-9)
    }
    // Each piece convex and counter-clockwise, together its whole floor.
    const pieces = itemPieces(bar)
    expect(pieces.length).toBe(foot.length / 2 - 1)
    expect(pieces.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(area(foot), 9)
    // With its centre in front, it bows the other way: its middle the nearest point to (0, 2).
    const inward = itemFootprint({ ...bar, curve: { radius: 2, centre: 'front' } })
    for (const p of inward) expect(Math.hypot(p.x, p.y - 2)).toBeGreaterThan(1.7 - 1e-9)
    // Its symbol and its 3D blocks follow the curve too, inside the ring.
    for (const p of [...itemSymbol(bar)!.rings.flat(), ...itemSymbol(bar)!.lines.flat(), ...itemSolid(bar).flatMap((b) => b.outline)]) {
      expect(Math.hypot(p.x, p.y + 2)).toBeLessThan(2.3 + 1e-9)
      expect(Math.hypot(p.x, p.y + 2)).toBeGreaterThan(1.7 - 1e-9)
    }
  })

  it('refuses a curve its depth or its length cannot be bent to, and reads the rest of the plan', () => {
    const tight: Item = { id: 'tight', kind: 'counter', at: [2, 1.5], size: [1, 0.6], height: 0.9, curve: { radius: 0.3 } }
    const round: Item = { id: 'round', kind: 'bench', at: [2, 1.5], size: [7, 0.4], height: 0.45, curve: { radius: 1 } }
    const plan = cafe([tight, round])
    expect(codes(plan, 'tight')).toEqual(['item/bad-curve'])
    expect(codes(plan, 'round')).toEqual(['item/bad-curve'])
    const found = validatePlan(plan).issues.filter((i) => i.code === 'item/bad-curve').map((i) => i.message)
    expect(found[0]).toContain('radius 0.3')
    expect(found[1]).toContain('past a whole turn')
    expect(codes(cafe([{ ...round, size: [6, 0.4] }]), 'round')).not.toContain('item/bad-curve')
  })

  it('draws a counter\'s stools in front of it, spread along its length, and raises them in 3D', () => {
    const item: Item = { id: 'c', kind: 'counter', at: [0, 0], size: [3, 0.6], height: 1.05, stools: 4 }
    const stools = itemStools(item)
    expect(stools).toHaveLength(4)
    const size = limit('stoolSize')
    const middles = stools.map((ring) => ({ x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length }))
    expect(middles.map((m) => Number(m.x.toFixed(6)))).toEqual([-1.125, -0.375, 0.375, 1.125])
    for (const m of middles) expect(m.y).toBeCloseTo(0.3 + size / 2, 9)
    expect(itemSymbol(item)!.rings.length).toBe(itemSymbol({ ...item, stools: undefined })!.rings.length + 4)
    expect(itemSolid(item).length).toBe(itemSolid({ ...item, stools: undefined }).length + 4)
    expect(itemStools({ ...item, stools: 0 })).toEqual([])
  })

  it('lets a counter stand in its serving pass: neither the pass nor the routes are blocked', () => {
    const base = cafe([])
    const { id, middle } = pass(base)
    // A pass bench 1.6 m long, 0.7 m deep, across the opening between the two rooms.
    const bench: Item = { id: 'pb', kind: 'counter', at: middle, size: [1.6, 0.7], height: 0.9, turn: 90 }
    const before = cafe([bench])
    expect(codes(before, 'pb')).toContain('item/blocks-doorway')
    expect(floorGraph(before).blocked.map((b) => b.opening)).toEqual([id])

    const after = cafe([{ ...bench, pass: id }])
    expect(standsInPass(after.items![0]!, indexPlan(after))).toBe(true)
    const found = codes(after, 'pb')
    for (const code of ['item/blocks-doorway', 'item/leaves-room', 'item/outside-rooms', 'item/pass-astray']) expect(found).not.toContain(code)
    expect(itemUseIssues(after, indexPlan(after), new Set())).toEqual([])
    const graph = floorGraph(after)
    expect(graph.blocked).toEqual([])
    expect(graph.links.some((l) => l.via === id)).toBe(false)
  })

  it('names an item that names a pass it does not stand in, and reads that opening as before', () => {
    const base = cafe([])
    const { id } = pass(base)
    const away: Item = { id: 'away', kind: 'counter', at: [1.5, 1.5], size: [1.2, 0.6], height: 0.9, pass: id }
    const lost: Item = { id: 'lost', kind: 'counter', at: [1.5, 0.8], size: [1.2, 0.6], height: 0.9, pass: 'nowhere' }
    const plan = cafe([away, lost])
    expect(codes(plan, 'away')).toEqual(['item/pass-astray'])
    expect(codes(plan, 'lost')).toEqual(['item/pass-astray'])
    expect(validatePlan(plan).issues.find((i) => i.id === 'lost')!.message).toContain('no opening by that id')
    expect(floorGraph(plan).links.some((l) => l.via === id)).toBe(true)
  })
})
