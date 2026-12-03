/**
 * SHT-48: a cut window shows its glass, frame, projecting sill and head; a door or window seen
 * beyond the cut is a leaf or glass in a frame, not an empty box.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SectionLine } from '@ongrid/floorplan/geometry'
import { sectionPicture } from '../section'
import type { SvgNode } from '../svgNode'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.6 })
const plan = () =>
  parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0 }],
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'hall' }],
    openings: [
      { id: 'win', wall: 's', type: 'window', offset: 3.5, width: 1, sill: 0.9, height: 1.2 },
      { id: 'east-door', wall: 'e', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1 },
      { id: 'east-win', wall: 'e', type: 'window', offset: 3.5, width: 1.2, sill: 0.9, height: 1.2 }
    ]
  })

const all = (nodes: readonly SvgNode[], part: string): SvgNode[] =>
  nodes.flatMap((node) => [...(node.attrs['data-part'] === part ? [node] : []), ...all(node.children.filter((c): c is SvgNode => typeof c !== 'string'), part)])

const THROUGH: SectionLine = { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'left' }
const BEYOND: SectionLine = { from: { x: 1, y: -2 }, to: { x: 1, y: 8 }, toward: 'right' }

describe.each(['working', 'technical'] as const)('openings in a section in the %s look', (look) => {
  it('draws a cut window as glass, frame at sill and head, a projecting sill and a head line', () => {
    const picture = sectionPicture(plan(), THROUGH, { look })
    const group = all(picture.nodes, 'section-opening').find((g) => g.attrs['data-id'] === 'win')!
    expect(group.attrs['data-view']).toBe('across')
    expect(all([group], 'section-opening-glass')).toHaveLength(2)
    expect(all([group], 'section-opening-frame')).toHaveLength(2)
    expect(all([group], 'section-opening-head')).toHaveLength(1)
    const sill = all([group], 'section-opening-sill')
    expect(sill).toHaveLength(1)
    // The board reaches past the wall's face: wider than the 0.3 m the cut is thick.
    const xs = String(sill[0]!.attrs['d']).match(/-?\d+\.\d+(?=,)/g)!.map(Number)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.3)
  })

  it('draws a door seen beyond the cut as a leaf with its handle in a frame', () => {
    const picture = sectionPicture(plan(), BEYOND, { look })
    const seen = all(picture.nodes, 'section-opening-beyond')
    const door = seen.find((g) => g.attrs['data-id'] === 'east-door')!
    const win = seen.find((g) => g.attrs['data-id'] === 'east-win')!
    expect(all([door], 'section-opening-frame')).toHaveLength(1)
    expect(all([door], 'section-opening-handle')).toHaveLength(1)
    expect(all([win], 'section-opening-glint').length).toBeGreaterThan(0)
  })

  it('draws an opening the line runs along as its hole with the window in it', () => {
    const picture = sectionPicture(plan(), { from: { x: -1, y: 0 }, to: { x: 9, y: 0 }, toward: 'left' }, { look })
    const group = all(picture.nodes, 'section-opening').find((g) => g.attrs['data-id'] === 'win')!
    expect(group.attrs['data-view']).toBe('along')
    expect(all([group], 'section-opening-edge')).toHaveLength(1)
    expect(all([group], 'section-opening-glint').length).toBeGreaterThan(0)
  })
})
