/**
 * The buildings the line crate is measured on, made exactly as `engine/crates/grid-lines/tests/
 * probe.rs` makes them: the same faces in the same order, so the WebAssembly build can be held to
 * the hashes the native build wrote. Change one, change both.
 */
import type { LineCurve, LineFace, LineScene } from '../../picture/contracts/scene'

type Point = [number, number, number]

const BAY = 6_000_000
const STOREY = 3_500_000
const SLAB = 250_000
const WALL = 200_000
const DOOR = 450_000
const LEAF = 20_000

function rect(axis: 'x' | 'y' | 'z', k: number, u0: number, v0: number, u1: number, v1: number): Point[] {
  if (axis === 'z') {
    return [
      [u0, v0, k],
      [u1, v0, k],
      [u1, v1, k],
      [u0, v1, k],
    ]
  }
  if (axis === 'y') {
    return [
      [u0, k, v0],
      [u1, k, v0],
      [u1, k, v1],
      [u0, k, v1],
    ]
  }
  return [
    [k, u0, v0],
    [k, u1, v0],
    [k, u1, v1],
    [k, u0, v1],
  ]
}

const face = (part: string, kind: string, rings: Point[][]): LineFace => ({ part, kind, material: null, phase: 'new', rings })

/** The six faces of a box: bottom, top, the two faces square to y, the two square to x. */
function boxed(faces: LineFace[], part: string, kind: string, [x0, y0, z0]: Point, [x1, y1, z1]: Point): void {
  for (const ring of [
    rect('z', z0, x0, y0, x1, y1),
    rect('z', z1, x0, y0, x1, y1),
    rect('y', y0, x0, z0, x1, z1),
    rect('y', y1, x0, z0, x1, z1),
    rect('x', x0, y0, z0, y1, z1),
    rect('x', x1, y0, z0, y1, z1),
  ]) {
    faces.push(face(part, kind, [ring]))
  }
}

interface Floor {
  readonly name: string
  readonly bottom: number
  readonly top: number
  readonly depth: number
}

const two = (n: number): string => String(n).padStart(2, '0')

/** An outside wall along x, from y0 to y1, with a window in the middle of bay i. */
function wallAlongX(faces: LineFace[], floor: Floor, side: string, i: number, y0: number, y1: number): void {
  const [x0, x1] = [i * BAY, (i + 1) * BAY]
  const [wx0, wx1] = [x0 + 1_500_000, x0 + 4_500_000]
  const [wz0, wz1] = [floor.bottom + 900_000, floor.bottom + 2_400_000]
  const [zb, zt] = [floor.bottom, floor.top]
  const part = `${floor.name}/wall/${side}${two(i)}`
  for (const rings of [
    [rect('z', zb, x0, y0, x1, y1)],
    [rect('z', zt, x0, y0, x1, y1)],
    [rect('y', y0, x0, zb, x1, zt), rect('y', y0, wx0, wz0, wx1, wz1).reverse()],
    [rect('y', y1, x0, zb, x1, zt), rect('y', y1, wx0, wz0, wx1, wz1).reverse()],
    [rect('x', x0, y0, zb, y1, zt)],
    [rect('x', x1, y0, zb, y1, zt)],
    [rect('z', wz0, wx0, y0, wx1, y1)],
    [rect('z', wz1, wx0, y0, wx1, y1)],
    [rect('x', wx0, y0, wz0, y1, wz1)],
    [rect('x', wx1, y0, wz0, y1, wz1)],
  ]) {
    faces.push(face(part, 'wall', rings))
  }
  const middle = Math.trunc((y0 + y1) / 2)
  faces.push(face(`${floor.name}/window/${side}${two(i)}/glass`, 'glass', [rect('y', middle, wx0, wz0, wx1, wz1)]))
}

/** An outside wall along y, from x0 to x1, with a window in the middle of bay j. */
function wallAlongY(faces: LineFace[], floor: Floor, side: string, j: number, x0: number, x1: number): void {
  const [y0, y1] = [Math.max(j * BAY, WALL), Math.min((j + 1) * BAY, floor.depth - WALL)]
  const [wy0, wy1] = [j * BAY + 1_500_000, j * BAY + 4_500_000]
  const [wz0, wz1] = [floor.bottom + 900_000, floor.bottom + 2_400_000]
  const [zb, zt] = [floor.bottom, floor.top]
  const part = `${floor.name}/wall/${side}${two(j)}`
  for (const rings of [
    [rect('z', zb, x0, y0, x1, y1)],
    [rect('z', zt, x0, y0, x1, y1)],
    [rect('x', x0, y0, zb, y1, zt), rect('x', x0, wy0, wz0, wy1, wz1).reverse()],
    [rect('x', x1, y0, zb, y1, zt), rect('x', x1, wy0, wz0, wy1, wz1).reverse()],
    [rect('y', y0, x0, zb, x1, zt)],
    [rect('y', y1, x0, zb, x1, zt)],
    [rect('z', wz0, x0, wy0, x1, wy1)],
    [rect('z', wz1, x0, wy0, x1, wy1)],
    [rect('y', wy0, x0, wz0, x1, wz1)],
    [rect('y', wy1, x0, wz0, x1, wz1)],
  ]) {
    faces.push(face(part, 'wall', rings))
  }
  const middle = Math.trunc((x0 + x1) / 2)
  faces.push(face(`${floor.name}/window/${side}${two(j)}/glass`, 'glass', [rect('x', middle, wy0, wz0, wy1, wz1)]))
}

const byBytes = (a: { part: string }, b: { part: string }): number => (a.part < b.part ? -1 : a.part > b.part ? 1 : 0)

/** The building: `floors` floors of `nx` by `ny` bays. */
export function building(floors: number, nx: number, ny: number): LineScene {
  const [width, depth] = [nx * BAY, ny * BAY]
  const faces: LineFace[] = []
  const curves: LineCurve[] = []
  for (let f = 0; f < floors; f++) {
    const floor: Floor = { name: `f${two(f)}`, bottom: f * STOREY + SLAB, top: (f + 1) * STOREY, depth }
    const [zb, zt] = [floor.bottom, floor.top]
    const doorTop = zb + 2_100_000
    boxed(faces, `${floor.name}/slab/s`, 'slab', [0, 0, f * STOREY], [width, depth, zb])
    for (let i = 0; i < nx; i++) wallAlongX(faces, floor, 's', i, 0, WALL)
    for (let i = 0; i < nx; i++) wallAlongX(faces, floor, 'n', i, depth - WALL, depth)
    for (let j = 0; j < ny; j++) wallAlongY(faces, floor, 'w', j, 0, WALL)
    for (let j = 0; j < ny; j++) wallAlongY(faces, floor, 'e', j, width - WALL, width)
    for (let i = 1; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const [xa, xb] = [i * BAY - WALL / 2, i * BAY + WALL / 2]
        const ys = j === 0 ? WALL : j * BAY
        const ye = j === ny - 1 ? depth - WALL : (j + 1) * BAY
        const middle = j * BAY + BAY / 2
        const [d0, d1] = [middle - DOOR, middle + DOOR]
        const wall = `${floor.name}/wall/x${two(i)}${two(j)}`
        boxed(faces, wall, 'wall', [xa, ys, zb], [xb, d0, zt])
        boxed(faces, wall, 'wall', [xa, d1, zb], [xb, ye, zt])
        boxed(faces, wall, 'wall', [xa, d0, doorTop], [xb, d1, zt])
        boxed(faces, `${floor.name}/door/x${two(i)}${two(j)}`, 'door', [i * BAY - LEAF, d0, zb], [i * BAY + LEAF, d1, doorTop])
      }
    }
    for (let j = 1; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const [ya, yb] = [j * BAY - WALL / 2, j * BAY + WALL / 2]
        const xs = i === 0 ? WALL : i * BAY
        const xe = i === nx - 1 ? width - WALL : (i + 1) * BAY
        const middle = i * BAY + BAY / 2
        const [d0, d1] = [middle - DOOR, middle + DOOR]
        const wall = `${floor.name}/wall/y${two(i)}${two(j)}`
        boxed(faces, wall, 'wall', [xs, ya, zb], [d0, yb, zt])
        boxed(faces, wall, 'wall', [d1, ya, zb], [xe, yb, zt])
        boxed(faces, wall, 'wall', [d0, ya, doorTop], [d1, yb, zt])
        boxed(faces, `${floor.name}/door/y${two(i)}${two(j)}`, 'door', [d0, j * BAY - LEAF, zb], [d1, j * BAY + LEAF, doorTop])
      }
    }
    curves.push({
      part: `${floor.name}/column/c`,
      kind: 'cylinder',
      centre: [BAY / 2, BAY / 2, zb],
      axis: [0, 0, 1],
      radius: 200_000,
      from: 0,
      to: 2 * Math.PI,
      height: zt - zb,
    })
  }
  boxed(faces, 'roof/slab/r', 'roof', [0, 0, floors * STOREY], [width, depth, floors * STOREY + SLAB])
  faces.sort(byBytes)
  curves.sort(byBytes)
  return { contract: 'grid-line-scene', version: 1, origin: [0, 0, 0], faces, curves }
}
