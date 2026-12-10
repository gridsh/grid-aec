/**
 * SHT-73: the electrical points of a lighting and sockets layout, a light switch, a socket and a
 * data point: points that take no floor, each drawn inside its footprint with a symbol of its own
 * and keyed by its name; placed only, never sized.
 */
import { describe, expect, it } from 'vitest'
import { SERVICE_KINDS, readItemKind, type Item } from '../../types/floorplan'
import { say } from '../../messages/say'
import { isServiceKind } from '../serviceKinds'
import { isPointKind, itemKindDefinition, takesFloor } from '../itemKinds'
import { itemSymbol } from '../items'

describe('the electrical point kinds (SHT-73)', () => {
  it('are points that take no floor, each with its own symbol inside its footprint and its words in English and Spanish', () => {
    const shapes = new Set<string>()
    for (const kind of SERVICE_KINDS) {
      expect(itemKindDefinition(kind)?.group, kind).toBe('point')
      expect(isPointKind(kind) && isServiceKind(kind), kind).toBe(true)
      expect(takesFloor(kind), kind).toBe(false)
      // A footprint 0.20 m wide and 0.10 m deep at (1, 1), unturned: every point of the symbol within 0.9..1.1 by 0.95..1.05.
      const item: Item = { id: kind, kind, at: [1, 1], size: [0.2, 0.1], height: 0.1, elevation: 0.3 }
      const symbol = itemSymbol(item)!
      shapes.add(JSON.stringify(symbol))
      for (const p of [...symbol.rings.flat(), ...symbol.lines.flat()]) {
        expect(p.x, kind).toBeGreaterThanOrEqual(0.9 - 1e-9)
        expect(p.x, kind).toBeLessThanOrEqual(1.1 + 1e-9)
        expect(p.y, kind).toBeGreaterThanOrEqual(0.95 - 1e-9)
        expect(p.y, kind).toBeLessThanOrEqual(1.05 + 1e-9)
      }
      for (const key of [`kind.about.${kind}`, `drawing.key.point.${kind}`, `issue.part.item.${kind}`, `issue.part.Item.${kind}`, `describe.fixture.${kind}.one`, `describe.fixture.${kind}.many`] as const) {
        expect(say('en', key as Parameters<typeof say>[1], { id: 'x', count: 2 }), key).not.toBe(key)
        expect(say('es', key as Parameters<typeof say>[1], { id: 'x', count: 2 }), key).not.toBe(key)
      }
    }
    expect(shapes.size).toBe(SERVICE_KINDS.length)
  })

  it('reads the plain words for them as the kinds', () => {
    expect(['light switch', 'Outlet', 'power point', 'receptacle', 'data socket', 'network point'].map((word) => readItemKind(word))).toEqual(['switch', 'socket', 'socket', 'socket', 'data-point', 'data-point'])
  })
})
