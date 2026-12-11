/**
 * A face cut into pieces keeps the side it looks to: a face bent by rounding and cut flat, and a
 * face cut by a plane, each piece looking the way the whole face looked, whichever way that is.
 */
import { describe, expect, it } from 'vitest'
import { flatPieces } from '../../lay'
import { clipFace } from '../perspective'

type V = readonly [number, number, number]

const newell = (ring: readonly V[]): V => {
  let n: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])]
  }
  return n
}
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * A square face 2 m across (in micrometres) looking along each of the six ways of the axes: its
 * ring is wound anticlockwise as seen from the side it looks to.
 */
function squares(size: number): { way: V; ring: V[] }[] {
  const out: { way: V; ring: V[] }[] = []
  for (const axis of [0, 1, 2])
    for (const sign of [1, -1]) {
      const [i, j] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1]
      const corners: [number, number][] = [
        [0, 0],
        [size, 0],
        [size, size],
        [0, size],
      ]
      const ring = (sign > 0 ? corners : [...corners].reverse()).map(([u, v]) => {
        const p = [0, 0, 0]
        p[i] = u
        p[j] = v
        p[axis] = 5 * size * sign
        return p as unknown as V
      })
      const way = [0, 0, 0]
      way[axis] = sign
      out.push({ way: way as unknown as V, ring })
    }
  return out
}

describe('faces cut into pieces keep their side', () => {
  it('each square looks the way it is meant to', () => {
    for (const { way, ring } of squares(2e6)) expect(dot(newell(ring), way)).toBeGreaterThan(0)
  })

  it('a face rounding bent, cut flat, looks the way it looked, on all six sides', () => {
    for (const { way, ring } of squares(2_000_000)) {
      // One corner a micrometre off the face's plane: the face is bent.
      const bent = ring.map((p, k): [number, number, number] => (k === 2 ? [p[0] + way[0], p[1] + way[1], p[2] + way[2]] : [p[0], p[1], p[2]]))
      const pieces = flatPieces([bent])
      expect(pieces, `${way.join(',')}`).not.toBeNull()
      expect(pieces!.length).toBeGreaterThan(1)
      for (const piece of pieces!) expect(dot(newell(piece[0]!), way), `${way.join(',')}`).toBeGreaterThan(0)
    }
  })

  it('a face a plane cuts looks the way it looked, on all six sides, with a hole', () => {
    for (const { way, ring } of squares(2)) {
      const hole = squares(0.5)
        .find((s) => s.way.every((v, k) => v === way[k]))!
        .ring.map((p): V => [p[0] + (way[0] === 0 ? 0.25 : -5 * 0.5 * way[0] + 5 * 2 * way[0]), p[1] + (way[1] === 0 ? 0.25 : -5 * 0.5 * way[1] + 5 * 2 * way[1]), p[2] + (way[2] === 0 ? 0.25 : -5 * 0.5 * way[2] + 5 * 2 * way[2])])
        .reverse()
      // Cut by planes across each axis but the face's own, through its middle.
      for (const across of [0, 1, 2].filter((a) => way[a] === 0))
        for (const keep of [1, -1]) {
          const n: [number, number, number] = [0, 0, 0]
          n[across] = keep
          const pieces = clipFace([ring, hole], [{ n, k: -keep * 1 }])
          expect(pieces.length, `${way.join(',')} cut ${across} ${keep}`).toBeGreaterThan(0)
          for (const piece of pieces) {
            expect(dot(newell(piece[0]!), way), `${way.join(',')} cut ${across} ${keep}`).toBeGreaterThan(0)
            for (const h of piece.slice(1)) expect(dot(newell(h), way)).toBeLessThan(0)
          }
        }
    }
  })
})
