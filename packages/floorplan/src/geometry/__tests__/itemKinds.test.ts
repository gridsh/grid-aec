/**
 * CNT-20: the one registry of kinds of thing. A kind added there, in one call, reaches the
 * drawing, the measures and the drawing's check, with nothing else changed.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { Item } from '../../types/floorplan'
import { ITEM_KINDS } from '../../types/floorplan'
import { flat } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { validatePlan } from '../validate'
import { buildFloorPlan } from '../floorplan'
import { itemFloorTaken, itemFootprint, itemSolid, itemSymbol, roomShapes } from '../items'
import { indexPlan } from '../plan'
import { ITEM_KIND_DEFINITIONS, ItemKindRefused, isItemKind, itemKinds, liesUnderfoot, registerItemKind, takesFloor, type ItemKindDefinition } from '../itemKinds'

const withItems = (items: Item[], plan: FloorPlan = flat()): FloorPlan => ({ ...plan, items })

/** A kind of thing from outside Grid: a piano, with its own symbol and its own check. */
const piano: ItemKindDefinition = {
  kind: 'piano',
  group: 'furniture',
  word: 'piano',
  about: 'An upright piano: its back against the wall, its keys at its front.',
  symbol: (p) => ({ rings: [p.box(-0.5, -0.5, 0.5, 0.5)], lines: [[p.point(-0.5, 0.2), p.point(0.5, 0.2)]] }),
  check: (item) => (item.height > 1.2 ? [{ code: 'item/piano-tall', severity: 'warning', message: `Piano "${item.id}" is a tall upright.` }] : []),
}

const placedPiano: Item = { id: 'p1', kind: 'piano', at: [2, 6], size: [1.5, 0.6], height: 1.3 }

let unregister: (() => void) | null = null
afterEach(() => {
  unregister?.()
  unregister = null
})

describe('the kinds registry', () => {
  it('holds Grid\'s own kinds, fixtures first, in ITEM_KINDS order', () => {
    expect(ITEM_KIND_DEFINITIONS.map((d) => d.kind)).toEqual([...ITEM_KINDS])
    expect(itemKinds('fixture')).toEqual(['toilet', 'basin', 'shower', 'bath', 'kitchen-run', 'rack', 'generator', 'pump', 'tank', 'seat', 'pew', 'altar', 'fume-cupboard', 'lab-bench', 'safety-shower', 'kennel', 'exam-table', 'clinical-sink', 'pendant', 'equipment', 'bidet', 'urinal', 'vanity', 'double-basin', 'towel-radiator', 'shower-screen', 'sink', 'hob', 'oven', 'fridge', 'tall-unit', 'wall-unit', 'range', 'fryer', 'prep-table', 'dishwasher', 'hood', 'counter', 'bench', 'joinery', 'shelving', 'fountain', 'planter', 'pool', 'pit'])
    expect(itemKinds('furniture')).toEqual(['bed', 'table', 'chair', 'sofa', 'storage', 'armchair', 'stool', 'desk', 'rug', 'plant', 'pergola', 'deck'])
    expect(takesFloor('desk')).toBe(false)
    expect(liesUnderfoot('rug')).toBe(true)
    expect(ITEM_KINDS.filter(liesUnderfoot)).toEqual(['rug', 'pergola', 'deck'])
    expect(takesFloor('bath')).toBe(true)
    expect(takesFloor('bed')).toBe(false)
  })

  it('draws every one of Grid\'s kinds inside its footprint', () => {
    for (const kind of ITEM_KINDS) {
      const item: Item = { id: kind, kind, at: [3, 4], size: [1.2, 0.8], height: 0.8, turn: 30 }
      const symbol = itemSymbol(item)!
      const foot = itemFootprint(item)
      const xs = foot.map((p) => p.x)
      const ys = foot.map((p) => p.y)
      for (const p of [...symbol.rings.flat(), ...symbol.lines.flat()]) {
        expect(p.x, kind).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9)
        expect(p.x, kind).toBeLessThanOrEqual(Math.max(...xs) + 1e-9)
        expect(p.y, kind).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9)
        expect(p.y, kind).toBeLessThanOrEqual(Math.max(...ys) + 1e-9)
      }
    }
  })

  it('raises every one of Grid\'s kinds in 3D inside its footprint, from its floor to no higher than its height (CNT-42)', () => {
    for (const kind of ITEM_KINDS) {
      const item: Item = { id: kind, kind, at: [3, 4], size: [1.2, 0.8], height: 0.8, turn: 30 }
      const blocks = itemSolid(item)
      expect(blocks.length, kind).toBeGreaterThan(0)
      const foot = itemFootprint(item)
      const xs = foot.map((p) => p.x)
      const ys = foot.map((p) => p.y)
      for (const block of blocks) {
        expect(block.bottom, kind).toBeGreaterThanOrEqual(0)
        expect(block.top, kind).toBeLessThanOrEqual(item.height + 1e-12)
        expect(block.top, kind).toBeGreaterThan(block.bottom)
        // Counter-clockwise, so the faces of its solid point out.
        const area = block.outline.reduce((sum, p, i) => { const q = block.outline[(i + 1) % block.outline.length]!; return sum + p.x * q.y - q.x * p.y }, 0)
        expect(area, kind).toBeGreaterThan(0)
        for (const p of block.outline) {
          expect(p.x, kind).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9)
          expect(p.x, kind).toBeLessThanOrEqual(Math.max(...xs) + 1e-9)
          expect(p.y, kind).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9)
          expect(p.y, kind).toBeLessThanOrEqual(Math.max(...ys) + 1e-9)
        }
      }
      expect(Math.max(...blocks.map((b) => b.top)), kind).toBeGreaterThan(0)
    }
    // A kind that says nothing of its solid is its footprint, from the floor to its height.
    expect(itemSolid({ id: 'w', kind: 'storage', at: [1, 1], size: [1, 0.6], height: 2 })).toEqual([{ outline: itemFootprint({ id: 'w', kind: 'storage', at: [1, 1], size: [1, 0.6], height: 2 }), bottom: 0, top: 2 }])
    expect(itemSolid({ id: 'x', kind: 'piano', at: [1, 1], size: [1, 0.6], height: 2 })).toEqual([])
  })

  it('takes a new kind in one call, and it reaches the drawing and the checks', () => {
    // Before: a kind Grid does not hold is left out with one note.
    expect(validatePlan(withItems([placedPiano])).issues.map((i) => i.code)).toEqual(['item/unknown-kind'])
    expect(buildFloorPlan(withItems([placedPiano])).items).toEqual([])

    unregister = registerItemKind(piano)
    expect(isItemKind('piano')).toBe(true)
    expect(itemKinds('furniture').at(-1)).toBe('piano')
    const plan = withItems([placedPiano])

    // Drawing: its own symbol, labelled by its word, in its room.
    const [drawn] = buildFloorPlan(plan).items
    expect(drawn).toMatchObject({ id: 'p1', kind: 'piano', label: 'piano' })
    expect(drawn!.rings).toHaveLength(1)
    expect(drawn!.lines).toHaveLength(1)
    expect(drawn!.room).not.toBeNull()

    // Checks: its own, in its own words, and Grid's on every item (it runs into no wall here).
    const issues = validatePlan(plan).issues
    expect(issues.map((i) => [i.code, i.message])).toEqual([['item/piano-tall', 'Piano "p1" is a tall upright.']])
    const into = validatePlan(withItems([{ ...placedPiano, at: [0.2, 6] }])).issues.map((i) => i.code)
    expect(into).toContain('item/into-wall')

    // Measures: furniture takes no free floor.
    const index = indexPlan(plan)
    expect(itemFloorTaken(plan.items!, roomShapes(index)).size).toBe(0)
  })

  it('refuses a kind it holds already, or one that is not a plain id, and gives Grid\'s own back', () => {
    expect(() => registerItemKind({ ...piano, kind: 'bed' })).toThrow(ItemKindRefused)
    expect(() => registerItemKind({ ...piano, kind: 'Grand Piano' })).toThrow(ItemKindRefused)
    unregister = registerItemKind(piano)
    expect(() => registerItemKind(piano)).toThrow(ItemKindRefused)
    unregister()
    unregister = null
    expect(isItemKind('piano')).toBe(false)
    expect(isItemKind('bed')).toBe(true)
  })
})
