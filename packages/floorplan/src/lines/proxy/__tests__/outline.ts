/**
 * What the proxy tests measure with: the outline a set of faces draws on paper seen along an
 * axis, and how far two outlines lie from each other. Plain arithmetic on the faces, sharing
 * nothing with the code under test.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import { checkLineScene, LINE_SCENE_CONTRACT, LINE_SCENE_VERSION } from '../../../picture/contracts/scene'
import type { LineFace, LineScene } from '../../../picture/contracts/scene'

type Pair = [number, number]
export type Outline = Pair[][]

/** The axes a view looks across: plan is x and y, a front elevation x and z, a side elevation y and z. */
export type Axes = readonly [0 | 1 | 2, 0 | 1 | 2]
export const VIEWS: Readonly<Record<'plan' | 'front' | 'side', Axes>> = { plan: [0, 1], front: [0, 2], side: [1, 2] }

const twiceArea = (ring: readonly Pair[]): number => ring.reduce((sum, a, i) => sum + a[0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * a[1], 0)

/** The outer boundaries, in millimetres, of what the faces cover seen along the axis the view leaves out. Faces seen edge-on cover nothing. */
export function outlineOf(faces: readonly LineFace[], [u, v]: Axes): Outline {
  const polygons: Polygon[] = []
  for (const face of faces) {
    const ring: Pair[] = face.rings[0]!.map((p): Pair => [p[u]! / 1000, p[v]! / 1000])
    if (Math.abs(twiceArea(ring)) < 1e-3) continue
    const oriented = twiceArea(ring) > 0 ? ring : [...ring].reverse()
    polygons.push([[...oriented, oriented[0]!]])
  }
  if (polygons.length === 0) return []
  const joined: MultiPolygon = polygonClipping.union(polygons[0]!, ...polygons.slice(1))
  return joined.map((polygon) => polygon[0]!.slice(0, -1).map((p): Pair => [p[0]!, p[1]!]))
}

function distanceToRings(p: Pair, rings: Outline): number {
  let best = Infinity
  for (const ring of rings) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const along = dx * dx + dy * dy
      const t = along === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / along))
      best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)))
    })
  }
  return best
}

/** Points along every ring: its corners and a point at least every `step` millimetres between them. */
function sampled(rings: Outline, step: number): Pair[] {
  const out: Pair[] = []
  for (const ring of rings) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
      for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
    })
  }
  return out
}

/** The farthest any point of either outline lies from the other, in millimetres. */
export function apart(a: Outline, b: Outline, step = 2): number {
  if (a.length === 0 || b.length === 0) return a.length === b.length ? 0 : Infinity
  const far = (from: Outline, to: Outline): number => Math.max(...sampled(from, step).map((p) => distanceToRings(p, to)))
  return Math.max(far(a, b), far(b, a))
}

/** The volume the faces close, from their outward normals; a solid whose faces face the wrong way gives less than nothing. */
export function volume(faces: readonly LineFace[]): number {
  let sum = 0
  for (const face of faces) {
    let [nx, ny, nz] = [0, 0, 0]
    for (const ring of face.rings) {
      ring.forEach((a, k) => {
        const b = ring[(k + 1) % ring.length]!
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
      })
    }
    const p = face.rings[0]![0]!
    sum += (nx * p[0] + ny * p[1] + nz * p[2]) / 6
  }
  return sum / 1e18
}

/** Faces as a line scene, checked against the contract; throws what the contract throws. */
export function sceneOf(faces: readonly LineFace[]): LineScene {
  const ordered = faces.map((face, i) => ({ face, i })).sort((a, b) => (a.face.part < b.face.part ? -1 : a.face.part > b.face.part ? 1 : a.i - b.i))
  return checkLineScene({ contract: LINE_SCENE_CONTRACT, version: LINE_SCENE_VERSION, origin: [0, 0, 0], faces: ordered.map(({ face }) => face), curves: [] })
}
