/**
 * Laying faces on the micrometre grid: a face that rounding bends is cut into exactly flat
 * pieces through its own points, covering what it covered, unless it is an item's; points that
 * are one point in metres round to one point; a face a micrometre off square is laid square, with
 * what touches it; the two sides of a sliver are taken apart; a building on the axes keeps the
 * plan's frame. Laid as made, each point is rounded on its own and nothing is cut.
 */
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '../../picture/contracts/scene'
import { PLAN_FRAME, flatPieces, fromFrame, isFlat, layFaces, ownFrame, toFrame, type MetreFace, type P3 } from '../lay'

const face = (rings: P3[][], part = 'ground/wall/w'): MetreFace => ({ part, kind: 'wall', material: null, phase: 'new', rings })

/** A wall's face 4 m long and 2.6 m high, turned `degrees` on the plan, with a window 1.2 m wide. */
function turnedWallFace(degrees: number): P3[][] {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  const at = (u: number, z: number): P3 => [1.234 + c * u, 0.567 + s * u, z]
  return [
    [at(0, 0), at(4, 0), at(4, 2.6), at(0, 2.6)],
    [at(1.4, 0.9), at(1.4, 2.1), at(2.6, 2.1), at(2.6, 0.9)],
  ]
}

const um = (rings: P3[][]): Vec3[][] => rings.map((ring) => ring.map((p) => [Math.round(p[0] * 1e6), Math.round(p[1] * 1e6), Math.round(p[2] * 1e6)]))

/** The area of rings seen along z's axis left out: x and z for a wall facing about y. */
function areaXZ(rings: readonly (readonly Vec3[])[]): number {
  return rings.reduce((sum, ring) => {
    let a = 0
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length]!
      a += p[0] * q[2] - q[0] * p[2]
    })
    return sum + a / 2
  }, 0)
}

describe('laying faces on the micrometre grid', () => {
  it('cuts a turned wall face with a window, bent by rounding, into flat pieces covering it', () => {
    let bent = 0
    for (const degrees of [3, 17.3, 30, 63.1]) {
      const rings = um(turnedWallFace(degrees))
      if (isFlat(rings)) continue
      bent++
      const pieces = flatPieces(rings)!
      expect(pieces.length).toBeGreaterThan(1)
      for (const piece of pieces) expect(isFlat(piece)).toBe(true)
      // The pieces cover the face and its hole stays open: the same area seen along y.
      const whole = Math.abs(areaXZ([rings[0]!])) - Math.abs(areaXZ([rings[1]!]))
      const sum = pieces.reduce((s, piece) => s + Math.abs(areaXZ([piece[0]!])) - piece.slice(1).reduce((h, ring) => h + Math.abs(areaXZ([ring])), 0), 0)
      expect(Math.abs(sum - whole) / whole).toBeLessThan(1e-9)
      // Every point of the pieces is a point of the face: nothing new is made.
      const known = new Set(rings.flat().map((p) => p.join(',')))
      for (const p of pieces.flat(2)) expect(known.has(p.join(','))).toBe(true)
    }
    expect(bent).toBeGreaterThan(0)
  })

  it('lays a bent face as flat pieces of one part', () => {
    const laid = layFaces([face(turnedWallFace(17.3))], PLAN_FRAME)
    expect(laid.length).toBeGreaterThan(1)
    for (const f of laid) {
      expect(f.part).toBe('ground/wall/w')
      expect(isFlat(f.rings)).toBe(true)
    }
  })

  it('rounds a point once, however near a half micrometre two faces make it', () => {
    // 0.0000025 m is 2.5 µm: a hair either side rounds to 2 or 3 on its own.
    const a: P3 = [0.0000025 - 1e-17, 0, 0]
    const b: P3 = [0.0000025 + 1e-15, 0, 0]
    expect(Math.round(a[0] * 1e6)).not.toBe(Math.round(b[0] * 1e6))
    const laid = layFaces(
      [
        face([[a, [1, 0, 0], [1, 0, 1], [a[0], 0, 1]]], 'ground/wall/a'),
        face([[[-1, 0, 0], b, [b[0], 0, 1], [-1, 0, 1]]], 'ground/wall/b'),
      ],
      PLAN_FRAME
    )
    expect(laid[0]!.rings[0]![0]).toEqual(laid[1]!.rings[0]![1])
  })

  it('keeps the plan frame for walls on the axes, and turns a turned building back', () => {
    const square = [face([[[0, 0, 0], [4, 0, 0], [4, 0, 3], [0, 0, 3]]]), face([[[4, 0, 0], [4, 5, 0], [4, 5, 3], [4, 0, 3]]])]
    expect(ownFrame(square)).toBe(PLAN_FRAME)
    const [c, s] = [Math.cos(0.3), Math.sin(0.3)]
    const turn = (p: P3): P3 => [c * p[0] - s * p[1] + 10, s * p[0] + c * p[1] - 7, p[2]]
    const frame = ownFrame(square.map((f) => ({ ...f, rings: f.rings.map((r) => r.map(turn)) })))
    expect(frame.along[0]).toBeCloseTo(c, 12)
    expect(frame.along[1]).toBeCloseTo(s, 12)
    // The walls' planes land on whole micrometres in the frame.
    const corner = toFrame(frame, turn([4, 0, 0]))
    expect(Math.abs(corner[0] * 1e6 - Math.round(corner[0] * 1e6))).toBeLessThan(1e-6)
    expect(Math.abs(corner[1] * 1e6 - Math.round(corner[1] * 1e6))).toBeLessThan(1e-6)
    const back = fromFrame(frame, corner)
    const want = turn([4, 0, 0])
    for (let k = 0; k < 3; k++) expect(back[k]).toBeCloseTo(want[k]!, 12)
  })

  it('never cuts an item, and lays as made with each point rounded on its own', () => {
    const item: MetreFace = { ...face(turnedWallFace(17.3), 'ground/item/i1'), kind: 'item' }
    expect(layFaces([item], PLAN_FRAME)).toHaveLength(1)
    const asMade = layFaces([face(turnedWallFace(17.3))], PLAN_FRAME, false)
    expect(asMade).toHaveLength(1)
    expect(asMade[0]!.rings).toEqual(um(turnedWallFace(17.3)))
  })

  it('lays a face a micrometre off square on its plane, with a point of another face that lies on it', () => {
    // A wall's face across x at 2 m, its corners up to 0.7 µm either way, as a turned plan leaves them.
    const wall = face([[[2.0000007, 0, 0], [1.9999994, 5, 0], [2.0000004, 5, 3], [1.9999998, 0, 3]]])
    // A frame touching it, worked out apart: its side on the wall's plane, 0.3 µm off.
    const frame = face([[[2.0000003, 1, 1], [2.0000003, 1, 2], [2.1, 1, 2], [2.1, 1, 1]]], 'ground/frame/f')
    const laid = layFaces([wall, frame], PLAN_FRAME)
    expect([...new Set(laid[0]!.rings[0]!.map((p) => p[0]))]).toEqual([2000000])
    expect(laid[1]!.rings[0]![0]![0]).toBe(2000000)
    expect(laid[1]!.rings[0]![1]![0]).toBe(2000000)
    expect(isFlat(laid[0]!.rings)).toBe(true)
  })

  it("takes apart the two sides of a sliver one part makes, and keeps a sheet's two sides", () => {
    // A roof's end, 0.1 m wide, run on by the two sides of a sliver in the same plane.
    const end = face([[[0, 0, 0], [0, 0, 0.25], [9.5, 0, 0.25], [9.5, 0, 0]]], 'ground/roof/r')
    const sliver = face([[[0.1, 0, 0], [9.5, 0, 0], [9.5, 0, 0.25], [0.1, 0, 0.25]]], 'ground/roof/r')
    const laid = layFaces([end, sliver], PLAN_FRAME)
    expect(laid).toHaveLength(1)
    const xs = laid[0]!.rings[0]!.map((p) => p[0])
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 100000])
    // A sheet's two sides, the same outline either way, are both kept.
    const side: P3[] = [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]]
    expect(layFaces([face([side], 'ground/leaf/d'), face([[...side].reverse()], 'ground/leaf/d')], PLAN_FRAME)).toHaveLength(2)
  })
})
