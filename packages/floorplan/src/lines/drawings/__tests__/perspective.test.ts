/**
 * Perspectives drawn by the crate through the projective map: a box seen in one- and two-point
 * perspective, its lines checked against the picture worked out on its own, its receding edges
 * against their vanishing points, and a section-perspective cut where its plane lies.
 */
import { describe, expect, it } from 'vitest'
import type { MetreFace, P3 } from '../../lay'
import { drawPerspective, framed, picturePoint, type PerspectiveCamera, type PerspectiveFaces } from '../perspective'
import { REQUIRED, WASM, wasmLines } from '../../__tests__/wasm'
import type { ViewLine } from '../../views'

const box = (part: string, [x0, y0, z0]: P3, [x1, y1, z1]: P3): MetreFace[] => {
  const f = (rings: P3[]): MetreFace => ({ part, kind: 'wall', material: null, phase: 'new', rings: [rings] })
  return [
    f([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]),
    f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]),
    f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]),
    f([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]),
    f([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]),
    f([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]),
  ]
}

/** A block 10 m wide, 6 m deep and 3 m high, its near corner at the origin. */
const BLOCK: PerspectiveFaces = { origin: [0, 0, 0], faces: box('ground/wall/B', [0, 0, 0], [10, 6, 3]) }

const run = WASM !== undefined || REQUIRED ? describe : describe.skip

const near = (a: readonly number[], b: readonly number[], within: number) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) <= within

/** The point where a line, extended, meets x = 0's vertical through `at`, or its distance from a point. */
const offLine = (line: ViewLine, p: readonly [number, number]): number => {
  const a = line.points[0]!
  const b = line.points[line.points.length - 1]!
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l
}

describe('a polyline cut to a frame', () => {
  it('keeps the runs inside the box and cuts at its edges', () => {
    expect(framed([[-2, 0], [2, 0]], -1, -1, 1, 1)).toEqual([[[-1, 0], [1, 0]]])
    expect(framed([[-2, 2], [2, 2]], -1, -1, 1, 1)).toEqual([])
    expect(framed([[0, 0], [2, 0], [2, 0.5], [0, 0.5]], -1, -1, 1, 1)).toEqual([[[0, 0], [1, 0]], [[1, 0.5], [0, 0.5]]])
  })
})

run('perspectives drawn by the crate', () => {
  it('draws a one-point perspective whose depth lines meet at the middle of the picture', () => {
    // Looking straight along +y from 20 m in front of the block, at eye height 1.6 m, 3 m left of it.
    const camera: PerspectiveCamera = { eye: [-3, -20, 1.6], look: [0, 1, 0], focalLength: 35, aspect: 1.5 }
    const { lines } = drawPerspective({} as never, { camera }, wasmLines(), BLOCK)
    expect(lines.length).toBeGreaterThan(0)
    // Every line's ends are corners of the block on the picture: worked out by hand from x/d and y/d.
    const corners: [number, number][] = []
    for (const x of [0, 10]) for (const y of [0, 6]) for (const z of [0, 3]) corners.push(picturePoint(camera, [x, y, z]) as [number, number])
    // The front's lower left corner: x/d = 3/20, y/d = −1.6/20; the picture is 36 mm wide at 35 mm.
    expect(picturePoint(camera, [0, 0, 0])![0]).toBeCloseTo((3 / 20) * (35 / 36), 12)
    expect(picturePoint(camera, [0, 0, 0])![1]).toBeCloseTo((-1.6 / 20) * (35 / 36), 12)
    // Or, where a line runs out of the picture, on its frame: half the width either side.
    const onFrame = (p: readonly number[]) => Math.abs(Math.abs(p[0]!) - 0.5) < 1e-12 || Math.abs(Math.abs(p[1]!) - 1 / 3) < 1e-12
    for (const line of lines) for (const end of [line.points[0]!, line.points[line.points.length - 1]!]) expect(corners.some((c) => near(c, end, 1e-6)) || onFrame(end)).toBe(true)
    // The front face: a rectangle, square on the picture.
    const front = lines.filter((l) => {
      const [a, b] = [l.points[0]!, l.points[l.points.length - 1]!]
      return Math.abs(a[0] - b[0]) < 1e-9 || Math.abs(a[1] - b[1]) < 1e-9
    })
    expect(front.length).toBeGreaterThanOrEqual(4)
    // The others recede to the vanishing point, the picture's middle: the eye's own height.
    const receding = lines.filter((l) => !front.includes(l))
    expect(receding.length).toBeGreaterThan(0)
    for (const line of receding) expect(offLine(line, [0, 0])).toBeLessThan(1e-6)
    // Seen from the left, below its top, the block shows its front and its left side: 7 edges, none
    // doubled; the front's right end lies past the picture's edge (13/20 · 35/36 > ½), so 6 are drawn.
    expect(lines.length).toBe(6)
    // The front's lines lie 20 m in front of the eye; the far upright 26 m.
    expect(Math.min(...lines.map((l) => l.depth))).toBeCloseTo(20, 4)
    expect(Math.max(...lines.map((l) => l.depth))).toBeCloseTo(26, 4)
  })

  it('draws a two-point perspective whose level edges meet on the horizon', () => {
    const look: [number, number, number] = [Math.sin(Math.PI / 6), Math.cos(Math.PI / 6), 0]
    const camera: PerspectiveCamera = { eye: [-6, -14, 1.6], look, focalLength: 28, aspect: 1.5 }
    const { lines } = drawPerspective({} as never, { camera }, wasmLines(), BLOCK)
    const vx = picturePoint(camera, [-6 + 1e7, -14, 1.6])!
    const vy = picturePoint(camera, [-6, -14 + 1e7, 1.6])!
    // Both vanishing points lie on the horizon, y = 0, the eye's height on a level camera.
    expect(vx[1]).toBeCloseTo(0, 6)
    expect(vy[1]).toBeCloseTo(0, 6)
    const upright = lines.filter((l) => Math.abs(l.points[0]![0] - l.points[l.points.length - 1]![0]) < 1e-9)
    // Three uprights seen (the near corner and the two sides' far corners), all upright on the picture.
    expect(upright.length).toBe(3)
    for (const line of lines.filter((l) => !upright.includes(l))) expect(Math.min(offLine(line, vx), offLine(line, vy))).toBeLessThan(1e-6)
  })

  it('cuts a section-perspective where its plane lies, the cut drawn as cut', () => {
    // A cut 3 m into the block, square to the way the camera looks, keeping what lies beyond.
    const camera: PerspectiveCamera = { eye: [5, -12, 1.6], look: [0, 1, 0], focalLength: 24, aspect: 1.5 }
    const { lines } = drawPerspective({} as never, { camera, cut: { point: [0, 3, 0], toward: [0, 1, 0] } }, wasmLines(), BLOCK)
    const cut = lines.filter((l) => l.kind === 'cut')
    expect(cut.length).toBeGreaterThan(0)
    // Every cut line lies in the plane y = 3: at a distance of 15 m from the eye.
    const at = (x: number, z: number) => picturePoint(camera, [x, 3, z])!
    const corners = [at(0, 0), at(10, 0), at(10, 3), at(0, 3)]
    for (const line of cut) for (const p of line.points) expect(corners.some((c) => near(c, p, 1e-6)) || Math.abs(p[0] - corners[0]![0]) < 1e-6 || Math.abs(p[0] - corners[1]![0]) < 1e-6 || Math.abs(p[1] - corners[0]![1]) < 1e-6 || Math.abs(p[1] - corners[2]![1]) < 1e-6).toBe(true)
    // Nothing of the block's front, at y = 0, is drawn.
    const front = [picturePoint(camera, [0, 0, 0])!, picturePoint(camera, [10, 0, 0])!]
    for (const line of lines) for (const p of line.points) expect(near(p, front[0]!, 1e-4) || near(p, front[1]!, 1e-4)).toBe(false)
  })
})
