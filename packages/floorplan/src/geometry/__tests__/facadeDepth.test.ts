/**
 * SHT-50: a facade's depth as drawn: each face's tone by how far back it stands, and the shadows
 * the faces cast, light from the upper left at 45 degrees.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade } from '../facade'
import { facadeShadows, facadeTone, type FacadeShadow } from '../facadeDepth'
import { limit } from '../tolerances'

const wall = (id: string, start: [number, number], end: [number, number], floor: string, height = 2.7) => ({ id, start, end, thickness: 0.3, height, floor })

/** A two-storey house with a single-storey extension 4 m deep in front of its south wall. */
const extended = (roof = false): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1, ...(roof ? { roof: { shape: 'gable', eaves: 2.6, pitch: 40, ridgeRuns: 'east-west' } } : {}) },
    ],
    walls: [
      wall('gs', [0, 0], [10, 0], 'ground'), wall('ge', [10, 0], [10, 7], 'ground'), wall('gn', [10, 7], [0, 7], 'ground'), wall('gw', [0, 7], [0, 0], 'ground'),
      wall('fs', [0, 0], [10, 0], 'first'), wall('fe', [10, 0], [10, 7], 'first'), wall('fn', [10, 7], [0, 7], 'first'), wall('fw', [0, 7], [0, 0], 'first'),
      wall('xs', [2, -4], [6, -4], 'ground'), wall('xe', [6, -4], [6, 0], 'ground'), wall('xw', [2, 0], [2, -4], 'ground'),
    ],
    rooms: [
      { id: 'g', name: 'Living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'ground' },
      { id: 'f', name: 'Bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], floor: 'first' },
    ],
    openings: [{ id: 'w', wall: 'fs', type: 'window', offset: 2, width: 1.2, height: 1.2, sill: 0.9 }],
  })

/** A plain box: one floor, nothing in front of its south wall. */
const box = (): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [8, 0], 'ground'), wall('e', [8, 0], [8, 6], 'ground'), wall('n', [8, 6], [0, 6], 'ground'), wall('w', [0, 6], [0, 0], 'ground')],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [],
  })

const area = (shadow: FacadeShadow): number =>
  shadow.pieces.reduce((sum, piece) => sum + piece.reduce((s, ring, k) => {
    let a = 0
    ring.forEach(([u, z], i) => {
      const [u2, z2] = ring[(i + 1) % ring.length]!
      a += u * z2 - u2 * z
    })
    return s + (k === 0 ? 1 : -1) * Math.abs(a / 2)
  }, 0), 0)
const points = (shadow: FacadeShadow): (readonly [number, number])[] => shadow.pieces.flatMap((piece) => piece.flatMap((ring) => ring))

describe('a facade toned by depth', () => {
  it('is untoned at the front, toned in proportion behind it and full at the limit', () => {
    expect(facadeTone(0)).toBe(0)
    expect(facadeTone(0.01)).toBe(0)
    const full = limit('facadeToneDepth')
    expect(facadeTone(full / 2)).toBeCloseTo(0.5)
    expect(facadeTone(full)).toBe(1)
    expect(facadeTone(full * 3)).toBe(1)
    expect(facadeTone(1)).toBeLessThan(facadeTone(4))
  })
})

describe('the shadows of a facade', () => {
  it('casts the extension\'s shadow on the house wall 4 m behind it, to its right and below its top', () => {
    const facade = planFacade(extended(), 'south')
    const shadows = facadeShadows(facade)
    const front = facade.faces.find((f) => f.wall === 'xs')!
    const house = facade.faces.findIndex((f) => f.wall === 'gs' && f.u0 > front.u1 - 0.5)
    expect(house).toBeGreaterThanOrEqual(0)
    const onHouse = shadows.filter((s) => s.face === house && s.kind === 'setback')
    expect(onHouse).toHaveLength(1)
    // To the right of the extension, within 4 m of it, and never above the extension's top.
    for (const [u, z] of points(onHouse[0]!)) {
      expect(u).toBeGreaterThanOrEqual(front.u1 - 1e-6)
      expect(u).toBeLessThanOrEqual(front.u1 + 4 + 1e-6)
      expect(z).toBeLessThanOrEqual(front.top + 0.3 + 1e-6)
    }
    expect(area(onHouse[0]!)).toBeGreaterThan(1)
    // The extension's own front takes no cast shadow: nothing stands in front of it.
    const own = facade.faces.indexOf(front)
    expect(shadows.filter((s) => s.face === own && s.kind !== 'reveal')).toEqual([])
  })

  it('casts the eaves\' shadow on the wall under them', () => {
    const facade = planFacade(extended(true), 'south')
    const shadows = facadeShadows(facade)
    const upper = facade.faces.findIndex((f) => f.wall === 'fs')
    const eaves = shadows.filter((s) => s.face === upper && s.kind === 'eaves')
    expect(eaves).toHaveLength(1)
    const band = facade.faces.find((f) => f.kind === 'roof' && f.edge === 'eaves')!
    // A band as deep as the eaves stand out, just under them.
    const zs = points(eaves[0]!).map(([, z]) => z)
    expect(Math.max(...zs)).toBeLessThanOrEqual(band.top + 1e-6)
    expect(Math.min(...zs)).toBeGreaterThan(band.bottom - (facade.faces[upper]!.depth - band.depth) - 1e-6)
  })

  it('puts a window\'s reveal shadow at its head and its left jamb, as deep as its frame stands in', () => {
    const facade = planFacade(extended(), 'south')
    const shadows = facadeShadows(facade)
    const reveal = shadows.find((s) => s.kind === 'reveal')!
    expect(reveal).toBeDefined()
    const opening = facade.faces[reveal.face]!.openings.find((o) => o.id === 'w')!
    const s = (opening.reveal - limit('frameDepth')) / 2
    const ring = reveal.pieces[0]![0]!
    expect(ring).toContainEqual([opening.u0, opening.top])
    expect(ring).toContainEqual([opening.u0 + s, opening.top - s])
    expect(ring).toContainEqual([opening.u1, opening.top - s])
    expect(area(reveal)).toBeCloseTo(s * (opening.u1 - opening.u0) + s * (opening.top - opening.bottom - s), 6)
  })

  it('casts a parapet\'s shadow on a wall set back behind it', () => {
    const plan = parseFloorPlan({
      version: '1',
      floors: [
        { id: 'ground', name: 'Ground floor', level: 0, parapet: 1.1 },
        { id: 'first', name: 'First floor', level: 1 },
      ],
      walls: [
        wall('gs', [0, 0], [10, 0], 'ground'), wall('ge', [10, 0], [10, 8], 'ground'), wall('gn', [10, 8], [0, 8], 'ground'), wall('gw', [0, 8], [0, 0], 'ground'),
        wall('fs', [0, 3], [10, 3], 'first'), wall('fe', [10, 3], [10, 8], 'first'), wall('fn', [10, 8], [0, 8], 'first'), wall('fw', [0, 8], [0, 3], 'first'),
      ],
      rooms: [
        { id: 'g', name: 'Living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'ground' },
        { id: 'f', name: 'Bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], floor: 'first' },
      ],
      openings: [],
    })
    const facade = planFacade(plan, 'south')
    if (!facade.faces.some((f) => f.kind === 'parapet')) return expect.fail('the plan should have a parapet on its south side')
    const upper = facade.faces.findIndex((f) => f.wall === 'fs')
    expect(facadeShadows(facade).filter((s) => s.face === upper && s.kind === 'parapet')).toHaveLength(1)
  })

  it('casts nothing on a flat front with nothing before it', () => {
    expect(facadeShadows(planFacade(box(), 'south')).filter((s) => s.kind !== 'reveal')).toEqual([])
  })
})
