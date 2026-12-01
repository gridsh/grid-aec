/**
 * SHT-39: how each window and door opens, drawn on a facade: hinge triangles, a zigzag for a
 * folding door, arrows for sliding panels, none for a fixed window or an undecided door.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planFacade } from '@ongrid/floorplan/geometry'
import { facadeToSvg } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })
const win = (id: string, offset: number, kind?: string, extra: object = {}) => ({ id, wall: 's', type: 'window', offset, width: 1.2, sill: 0.9, height: 1.2, ...(kind === undefined ? {} : { kind }), ...extra })
const door = (id: string, offset: number, kind?: string, extra: object = {}) => ({ id, wall: 's', type: 'door', offset, width: 1.2, height: 2.1, ...(kind === undefined ? {} : { kind }), ...extra })

const house = (openings: object[]): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [30, 0]), wall('e', [30, 0], [30, 8]), wall('n', [30, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings
  })

const marksOf = (svg: string, id: string): { kind: string; d: string; tag: string }[] =>
  [...svg.matchAll(/<path [^>]*data-part="facade-opening-mark"[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => tag.includes(`data-id="${id}"`))
    .map((tag) => ({ tag, kind: /data-kind="([a-z]+)"/.exec(tag)![1]!, d: /\sd="([^"]*)"/.exec(tag)![1]! }))

describe('how an opening opens on a facade (SHT-39)', () => {
  const plan = house([
    win('w-single', 1, 'single'),
    win('w-single-end', 3, 'single', { hinge: 'end' }),
    win('w-double', 5, 'double'),
    win('w-slide', 7, 'sliding'),
    win('w-fixed', 9, 'fixed'),
    win('w-high', 11, 'high-level'),
    win('w-plain', 13),
    door('d-single', 15, 'single', { hinge: 'start', swing: 'left' }),
    door('d-double', 17, 'double', { swing: 'left' }),
    door('d-slide', 19, 'sliding'),
    door('d-fold', 21, 'folding', { hinge: 'start', swing: 'left' }),
    door('d-pocket', 23, 'pocket'),
    door('d-roller', 25, 'roller'),
    door('d-undecided', 27),
    { id: 'gap', wall: 's', type: 'opening', offset: 29, width: 0.5, sill: 0, height: 2.1 }
  ])
  const svg = facadeToSvg(plan, { side: 'south' })

  it('gives each kind its own mark', () => {
    const kinds = (id: string) => marksOf(svg, id).map((m) => m.kind)
    expect(kinds('w-single')).toEqual(['hinge'])
    expect(kinds('w-high')).toEqual(['hinge'])
    expect(kinds('w-double')).toEqual(['hinge', 'hinge'])
    expect(kinds('w-slide')).toEqual(['slide', 'slide'])
    expect(kinds('d-single')).toEqual(['hinge'])
    expect(kinds('d-double')).toEqual(['hinge', 'hinge'])
    expect(kinds('d-slide')).toEqual(['slide', 'slide'])
    expect(kinds('d-fold')).toEqual(['fold'])
    expect(kinds('d-pocket')).toEqual(['slide'])
    expect(kinds('d-roller')).toEqual(['lift'])
  })

  it('draws nothing for a fixed window, a window of no kind, an undecided door or a doorless opening', () => {
    for (const id of ['w-fixed', 'w-plain', 'd-undecided', 'gap']) expect(marksOf(svg, id), id).toEqual([])
  })

  it('dashes hinge and fold marks and draws arrows solid', () => {
    expect(marksOf(svg, 'w-single')[0]!.tag).toContain('stroke-dasharray')
    expect(marksOf(svg, 'd-fold')[0]!.tag).toContain('stroke-dasharray')
    expect(marksOf(svg, 'w-slide')[0]!.tag).not.toContain('stroke-dasharray')
    expect(marksOf(svg, 'd-roller')[0]!.tag).not.toContain('stroke-dasharray')
  })

  it('puts the triangle\'s point on the hinged side, and flips it with the hinge', () => {
    const apex = (id: string): number => Number(/^M[-\d.]+,[-\d.]+L([-\d.]+),/.exec(marksOf(svg, id)[0]!.d)![1])
    const far = (id: string): number => Number(/^M([-\d.]+),/.exec(marksOf(svg, id)[0]!.d)![1])
    expect(apex('w-single')).toBeLessThan(far('w-single'))
    expect(apex('w-single-end')).toBeGreaterThan(far('w-single-end'))
  })

  it('tells a pair apart: its leaves are hinged at opposite outer edges', () => {
    const [first, second] = marksOf(svg, 'w-double').map((m) => /^M([-\d.]+),[-\d.]+L([-\d.]+),/.exec(m.d)!.slice(1).map(Number) as [number, number])
    expect(first![1]).toBeLessThan(first![0])
    expect(second![1]).toBeGreaterThan(second![0])
  })

  it('keeps each mark inside its opening, and gives the facade the marks as lines', () => {
    const side = planFacade(plan, 'south')
    const opening = side.faces.flatMap((f) => f.openings).find((o) => o.id === 'd-single')!
    for (const mark of opening.marks!) for (const path of mark.paths) for (const [u, z] of path) {
      expect(u).toBeGreaterThanOrEqual(opening.u0)
      expect(u).toBeLessThanOrEqual(opening.u1)
      expect(z).toBeGreaterThanOrEqual(opening.bottom)
      expect(z).toBeLessThanOrEqual(opening.top)
    }
  })

  it('reads the same in the technical look', () => {
    const technical = facadeToSvg(plan, { side: 'south', look: 'technical' })
    expect(marksOf(technical, 'w-single')).toHaveLength(1)
  })
})
