/**
 * CMD-87: a blocked-up opening (the fact `blocked: true`) is drawn as the wall it is filled in to,
 * with a dashed outline where it was, in plan and in elevation: no door leaf, no glass.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'
import { facadeToSvg } from '../facade'

const parts = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' })

/** One room: a door and three windows on the south, one blocked flush, one blocked set back. */
const shop = (): FloorPlan =>
  parseFloorPlan({
    version: '1',
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 4]), wall('n', [10, 4], [0, 4]), wall('w', [0, 4], [0, 0])],
    rooms: [{ id: 'shop', name: 'Shop', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [
      { id: 'door', wall: 's', type: 'door', offset: 0.5, width: 1, height: 2.1, hinge: 'start', swing: 'left' },
      { id: 'open', wall: 's', type: 'window', offset: 2.5, width: 1.2, height: 1.5, sill: 0.9 },
      { id: 'flush', wall: 's', type: 'window', offset: 5, width: 1.2, height: 1.5, sill: 0.9, properties: { blocked: true } },
      { id: 'recessed', wall: 's', type: 'window', offset: 7.5, width: 1.2, height: 1.5, sill: 0.9, properties: { blocked: true, infill: 'recessed' } },
    ],
  })

describe('blocked-up openings drawn (CMD-87)', () => {
  it('draws one in plan as wall with a dashed outline, and no glass', () => {
    for (const look of ['working', 'technical'] as const) {
      const svg = planToSvg(shop(), { look })
      const outlines = parts(svg, 'blocked-opening')
      expect(outlines.map((p) => /data-id="([^"]+)"/.exec(p)![1])).toEqual(['flush', 'recessed'])
      for (const p of outlines) expect(p).toMatch(/stroke-dasharray="[^"]+"/)
      const gaps = parts(svg, 'opening').filter((p) => p.includes('data-blocked="true"'))
      expect(gaps).toHaveLength(2)
      // A blocked window draws no window's lines: the plan with them draws what the plan without them does.
      const without = (ids: string[]) => planToSvg(parseFloorPlan({ ...shop(), openings: shop().openings.filter((o) => !ids.includes(o.id)) }), { look })
      const windowLines = (text: string) => (text.match(/data-part="window-[a-z]+"/g) ?? []).length
      expect(windowLines(without(['open']))).toBe(windowLines(without(['open', 'flush', 'recessed'])))
      if (look === 'technical') expect(windowLines(svg)).toBeGreaterThan(windowLines(without(['open'])))
    }
  })

  it('draws one in elevation as the wall with a dashed outline, its reveal when set back', () => {
    const svg = facadeToSvg(shop(), { side: 'south', look: 'technical' })
    const blocked = parts(svg, 'facade-blocked')
    expect(blocked.map((p) => /data-id="([^"]+)"/.exec(p)![1]).sort()).toEqual(['flush', 'recessed'])
    for (const p of blocked) expect(p).toMatch(/stroke-dasharray="[^"]+"/)
    expect(parts(svg, 'facade-blocked-reveal').map((p) => /data-id="([^"]+)"/.exec(p)![1])).toEqual(['recessed'])
    // Only the open window has a window's parts.
    expect(parts(svg, 'facade-window').map((p) => /data-id="([^"]+)"/.exec(p)![1])).toEqual(['open'])
  })
})
