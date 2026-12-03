import { describe, expect, it } from 'vitest'
import { limit, type SceneCeiling, type SceneLining } from '@ongrid/floorplan/geometry'
import { ceilingGeometries, liningGeometry } from '../Interior3D'

/**
 * LVL-57: a sloping ceiling's piece (C36) is drawn tilted to its plane, and a lining under it stops
 * at the slope. Heights are local to the storey's group; Three's y is up.
 */
describe('a sloping ceiling in 3D (LVL-57)', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 4 },
    { x: 0, y: 4 },
  ]

  it('tilts each corner of a ceiling piece to its plane', () => {
    const ceiling: SceneCeiling = { room: 'r', finish: null, z: 3.2, pieces: [{ outline: square, holes: [] }], plane: { z0: 2.4, gx: 0, gy: 0.2 } }
    const [geometry] = ceilingGeometries(ceiling)
    const position = geometry!.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      // Three's z is the plan's -y.
      const y = -position.getZ(i)
      expect(position.getY(i)).toBeCloseTo(2.4 + 0.2 * y - limit('liningOffset'), 9)
    }
  })

  it('keeps a flat ceiling flat', () => {
    const [geometry] = ceilingGeometries({ room: 'r', finish: null, z: 2.7, pieces: [{ outline: square, holes: [] }] })
    const position = geometry!.getAttribute('position')
    for (let i = 0; i < position.count; i++) expect(position.getY(i)).toBeCloseTo(2.7 - limit('liningOffset'), 9)
  })

  it('stops a lining at the slope along its side', () => {
    const lining: SceneLining = {
      room: 'r',
      wall: 'w',
      finish: 'Paint',
      band: false,
      from: { x: 0, y: 0 },
      to: { x: 0, y: 4 },
      bottom: 0,
      top: 2.8,
      topAlong: [
        [0, 2],
        [2, 2.8],
        [4, 2.8],
      ],
      holes: [],
    }
    const position = liningGeometry(lining)!.getAttribute('position')
    const heights = Array.from({ length: position.count }, (_, i) => Number(position.getY(i).toFixed(6)))
    expect(Math.min(...heights)).toBe(0)
    expect(new Set(heights)).toEqual(new Set([0, 2, 2.8]))
  })
})
