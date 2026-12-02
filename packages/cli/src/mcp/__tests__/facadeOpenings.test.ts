/**
 * SHT-57: `grid_view kind=facade` gives each opening seen its box in pixels, its size, its sill and
 * head above the ground and its phase, so an agent can point at a window in an elevation.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })

function house(phase?: string): Record<string, unknown> {
  return {
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [10, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [
      { id: 'front', wall: 's', type: 'door', offset: 2, width: 1, height: 2.1, hinge: 'start', swing: 'left', ...(phase ? { phase } : {}) },
      { id: 'win', wall: 's', type: 'window', offset: 6, width: 1.5, height: 1.2, sill: 0.9 },
    ],
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'plain.json': house(), 'phased.json': house('new') })
})
afterAll(() => b.close())

type Figures = { id: string; type: string; box: { x: number; y: number; width: number; height: number }; width: number; height: number; sill: number; head: number; bottom: number; top: number; phase: string | null }

describe('facade openings as figures', () => {
  it('gives each opening its box, size, sill and head, and the same boxes in boxes', async () => {
    const reply = await b.call('grid_view', { plan: 'plain.json', kind: 'facade', side: 'south' })
    expect(reply.isError, reply.text).toBe(false)
    const facade = reply.data!['facade'] as { openings: string[]; openingFigures: Figures[] }
    const figures = facade.openingFigures
    expect(figures.map((f) => f.id)).toEqual(facade.openings)
    const door = figures.find((f) => f.id === 'front')!
    const win = figures.find((f) => f.id === 'win')!
    expect([door.type, door.width, door.height, door.sill, door.head]).toEqual(['door', 1, 2.1, 0, 2.1])
    expect([win.type, win.width, win.height, win.sill, win.head, win.bottom, win.top]).toEqual(['window', 1.5, 1.2, 0.9, 2.1, 0.9, 2.1])
    expect(door.phase).toBeNull()
    // The box is the opening's size at the picture's scale, inside the picture, the window to the right of the door and above the door's sill.
    const pxPerMetre = reply.data!['pxPerMetre'] as number
    expect(win.box.width).toBeCloseTo(1.5 * pxPerMetre, 0)
    expect(win.box.height).toBeCloseTo(1.2 * pxPerMetre, 0)
    expect(door.box.y + door.box.height).toBeGreaterThan(win.box.y + win.box.height)
    expect(win.box.x).toBeGreaterThan(door.box.x + door.box.width)
    expect(win.box.x).toBeGreaterThan(0)
    const boxes = reply.data!['boxes'] as { id: string; kind: string; box: unknown }[]
    expect(boxes.map((x) => [x.id, x.kind])).toEqual([['front', 'door'], ['win', 'window']])
    expect(boxes[1]!.box).toEqual(win.box)
    expect(reply.text).toContain('facade.openingFigures')
  })

  it('gives each opening its phase when the plan states phases', async () => {
    const reply = await b.call('grid_view', { plan: 'phased.json', kind: 'facade', side: 'south' })
    expect(reply.isError, reply.text).toBe(false)
    const figures = (reply.data!['facade'] as { openingFigures: Figures[] }).openingFigures
    expect(figures.find((f) => f.id === 'front')!.phase).toBe('new')
  })
})
