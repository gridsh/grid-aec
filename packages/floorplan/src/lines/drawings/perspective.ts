/**
 * Perspectives drawn by the line crate, which draws parallel views only.
 *
 * A perspective is a parallel view of the building moved by one projective map. In the camera's
 * own coordinates (`x` to the right, `y` up, `d` the distance in front of the eye), a point goes to
 *
 *     X = A·x/d,   Y = A·y/d,   Z = K/d
 *
 * A projective map takes every plane to a plane and every straight line to a straight line, so a
 * flat face stays flat and an edge stays an edge. Two points on one ray from the eye keep their
 * `X` and `Y` and keep their order along it (`Z` falls as `d` grows), so what hides what is
 * unchanged. The crate looks down `−Z` at the moved building and its exact lines are the
 * perspective's lines, `X` and `Y` the picture. A section's plane is moved by the same map, so a
 * section-perspective is cut where its plane lies.
 *
 * The map is only defined in front of the eye, and sends points near the eye's plane far away, so
 * each face is first cut to a widened pyramid of view (the picture's sides a quarter further out,
 * and `NEAR` in front of the eye); a line on the pyramid's sides lies outside the picture and is
 * cut off at its edge. The moved faces are laid on the micrometre grid again, and those the
 * rounding bends are cut into flat pieces (`layFaces`).
 *
 * The picture is given as a share of its width: `x` from −½ to ½ across, `y` up, its middle on the
 * camera's axis less the lens shift. A level camera's horizon is `y = −shift`.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { FloorPlan } from '../../types/floorplan'
import type { LineAsk, LineScene, LineShow, Lines, Vec3 } from '../../picture/contracts/scene'
import { LINE_SCENE_CONTRACT, LINE_SCENE_VERSION, checkLineScene, compareIds } from '../../picture/contracts/scene'
import { PLAN_FRAME, layFaces, type MetreFace, type P3 } from '../lay'
import { lineSceneFaces, type LineSceneOptions } from '../scene'
import { lineAsk, parallelCamera } from '../views/ask'
import { partOf, type ViewLine } from '../views'
import type { SyncLines } from '../views/drawer'
import type { Space } from '../shadows'

/** A perspective camera, in the plan's metres: z is the height above the ground floor's floor level. */
export interface PerspectiveCamera {
  /** Where the eye is. */
  readonly eye: Vec3
  /** The way it looks; level for a one- or two-point perspective, tilted for three points. */
  readonly look: Vec3
  /** Millimetres, the picture's long side spanning 36 mm. */
  readonly focalLength: number
  /** The picture's width over its height. */
  readonly aspect: number
  /** Lens shift, a share of the picture's height, up: frames a level view higher with its uprights kept upright. */
  readonly shift?: number
}

/** A section-perspective's cut: a point on the plane, in the plan's metres, and the way that is kept (beyond the cut). */
export interface PerspectiveCut {
  readonly point: Vec3
  readonly toward: Vec3
}

/** The picture's width in the moved building, metres: points are rounded to the micrometre, a hundred-millionth of it. */
const PICTURE = 100
/** How the distance becomes the moved depth, `Z = DEPTH / d`, square metres. */
const DEPTH = 1500
/** How near the eye a face may come, metres: nearer is cut away. */
const NEAR = 0.05
/** Where the crate's eye stands over the moved building, metres: above the nearest point kept. */
const ABOVE = DEPTH / NEAR + 1000
/** How far past the picture's sides the faces are kept: a quarter more, so nothing is cut inside the picture. */
const WIDEN = 1.25

type V3 = readonly [number, number, number]

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** The camera's axes on the plan: the way it looks, its right and its up. */
export interface CameraAxes {
  readonly forward: V3
  readonly right: V3
  readonly up: V3
  /** The picture's half width and half height, as tangents of the half angles of view. */
  readonly halfWidth: number
  readonly halfHeight: number
  /** The picture's height over its width. */
  readonly tall: number
  readonly shift: number
}

/** The camera's axes, and its picture's half angles of view. */
export function cameraAxes(camera: PerspectiveCamera): CameraAxes {
  const forward = unit(camera.look)
  // Straight up or down, the picture's up is the plan's y.
  const side = cross(forward, [0, 0, 1])
  const right = Math.hypot(...side) < 1e-9 ? unit(cross(forward, [0, 1, 0])) : unit(side)
  const up = cross(right, forward)
  const long = 36
  const width = camera.aspect >= 1 ? long : long * camera.aspect
  const halfWidth = width / 2 / camera.focalLength
  return { forward, right, up, halfWidth, halfHeight: halfWidth / camera.aspect, tall: 1 / camera.aspect, shift: camera.shift ?? 0 }
}

/** A plan point (metres) in the camera's coordinates: right, up, and distance in front of the eye. */
export function inCamera(camera: PerspectiveCamera, axes: CameraAxes, p: Vec3): V3 {
  const c = sub(p, camera.eye)
  return [dot(c, axes.right), dot(c, axes.up), dot(c, axes.forward)]
}

/**
 * Where a point of the plan (metres) falls on the picture, as a share of its width, worked out on
 * its own; null behind the eye. What the crate draws is checked against it.
 */
export function picturePoint(camera: PerspectiveCamera, p: Vec3): readonly [number, number] | null {
  const axes = cameraAxes(camera)
  const [x, y, d] = inCamera(camera, axes, p)
  if (!(d > 0)) return null
  return [x / d / (2 * axes.halfWidth), y / d / (2 * axes.halfWidth) - axes.shift * axes.tall]
}

/** A half-space of the camera's coordinates: `n·c ≥ 0`. */
type Half = V3

/** The widened pyramid of view: in front of the eye, and inside the picture's sides widened. */
function pyramid(axes: CameraAxes): readonly { readonly n: Half; readonly k: number }[] {
  const w = axes.halfWidth * WIDEN
  const h = axes.halfHeight * WIDEN
  const s = axes.shift * 2 * axes.halfWidth * axes.tall
  return [
    { n: [0, 0, 1], k: -NEAR },
    { n: [1, 0, w], k: 0 },
    { n: [-1, 0, w], k: 0 },
    { n: [0, 1, h - s], k: 0 },
    { n: [0, -1, h + s], k: 0 },
  ]
}

/** A ring cut to a half-space `n·c + k ≥ 0` (Sutherland and Hodgman 1974). */
function clipRing(ring: readonly V3[], n: Half, k: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    const fp = dot(n, p) + k
    const fq = dot(n, q) + k
    if (fp >= 0) out.push(p)
    if (fp >= 0 !== fq >= 0) {
      const t = fp / (fp - fq)
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])])
    }
  }
  return out
}

/**
 * A face cut to half-spaces `n·c + k ≥ 0` (here, rings in the camera's coordinates and the
 * pyramid of view). The outline and each hole are
 * cut on their own, then put back together in the face's plane, so a hole the cut opens to the
 * outside becomes a notch: the face's pieces, each its outline then its holes.
 */
export function clipFace(rings: readonly (readonly V3[])[], halves: readonly { readonly n: Half; readonly k: number }[]): V3[][][] {
  const inside = (r: readonly V3[]) => halves.every(({ n, k }) => r.every((p) => dot(n, p) + k >= 0))
  if (rings.every(inside)) return [rings.map((r) => [...r])]
  const outer = rings[0]!
  const outside = halves.some(({ n, k }) => outer.every((p) => dot(n, p) + k < 0))
  if (outside) return []
  const clipped = rings.map((ring) => halves.reduce<V3[]>((r, { n, k }) => (r.length < 3 ? r : clipRing(r, n, k)), [...ring]))
  if (clipped[0]!.length < 3) return []
  // In the face's plane: drop the axis its normal leans on most, and find it again from the plane.
  const normal = newellOf(outer)
  const drop = [0, 1, 2].reduce((m, a) => (Math.abs(normal[a]!) > Math.abs(normal[m]!) ? a : m), 0)
  const [a, b] = [0, 1, 2].filter((v) => v !== drop) as [number, number]
  const level = dot(normal, outer[0]!)
  const flat = (r: readonly V3[]): [number, number][] => r.map((p) => [p[a]!, p[b]!])
  const lift = (p: readonly number[]): V3 => {
    const out = [0, 0, 0]
    out[a] = p[0]!
    out[b] = p[1]!
    out[drop] = (level - normal[a]! * p[0]! - normal[b]! * p[1]!) / normal[drop]!
    return out as unknown as V3
  }
  const holes = clipped.slice(1).filter((r) => r.length >= 3)
  let shape: MultiPolygon
  try {
    const own: Polygon = [flat(clipped[0]!)]
    shape = holes.length === 0 ? polygonClipping.union(own) : polygonClipping.difference(own, ...holes.map((h): Polygon => [flat(h)]))
  } catch {
    return []
  }
  // polygon-clipping closes its rings, the last point repeating the first, and winds them its own
  // way in the plane it was given: each piece is turned back to look the way the face looked.
  return shape.map((polygon) => {
    const piece = polygon.map((ring) => ring.slice(0, -1).map(lift))
    const m = newellOf(piece[0]!)
    if (dot(m, normal) < 0) for (const ring of piece) ring.reverse()
    return piece
  })
}

/** A ring's normal by Newell's method: its length is twice the ring's area. */
function newellOf(ring: readonly V3[]): V3 {
  let normal: V3 = [0, 0, 0]
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    normal = [normal[0] + (p[1] - q[1]) * (p[2] + q[2]), normal[1] + (p[2] - q[2]) * (p[0] + q[0]), normal[2] + (p[0] - q[0]) * (p[1] + q[1])]
  }
  return normal
}

/** The scale from the camera's ratio `x/d` to the moved building's metres. */
const across = (axes: CameraAxes): number => PICTURE / (2 * axes.halfWidth)

/** A point in the camera's coordinates moved into the parallel building. */
function moved(axes: CameraAxes, c: V3): P3 {
  const a = across(axes)
  return [(a * c[0]) / c[2], (a * c[1]) / c[2], DEPTH / c[2]]
}

/** The faces of the plan, as metres from its origin, and that origin. */
export interface PerspectiveFaces {
  readonly origin: Vec3
  readonly faces: readonly MetreFace[]
}

/** The moved building: a line scene the crate looks at down −Z, and the ask's cut in it. */
export interface MovedScene {
  /** Laid on the micrometre grid, for the crate. */
  readonly scene: LineScene
  /** The same faces unrounded, in micrometres, for the fills; never given to the crate. */
  readonly exact: LineScene
  readonly cut: LineAsk['cut']
  readonly axes: CameraAxes
}

/**
 * The plane `n·p = h` (n the cut's way, p a point of the camera) moved by the map: with
 * `x = X d/A`, `y = Y d/A`, `d = K/Z`, it is `(nₓK/A) X + (n_yK/A) Y − h Z = −n_d K`, and the side
 * kept, `n·p > h` in front of the eye, is the side `N·P > −n_d K`.
 */
function movedCut(camera: PerspectiveCamera, axes: CameraAxes, cut: PerspectiveCut): LineAsk['cut'] {
  const n0 = unit(cut.toward)
  const n: V3 = [dot(n0, axes.right), dot(n0, axes.up), dot(n0, axes.forward)]
  const h = dot(n, inCamera(camera, axes, cut.point))
  const a = across(axes)
  const normal: V3 = [(n[0] * DEPTH) / a, (n[1] * DEPTH) / a, -h]
  const offset = -n[2] * DEPTH
  const size2 = dot(normal, normal)
  if (!(size2 > 0)) return null
  const k = offset / size2
  return { point: [normal[0] * k, normal[1] * k, normal[2] * k], toward: [normal[0], normal[1], normal[2]] }
}

/** The faces of a plan moved for a perspective, laid on the grid, and the cut moved with them. */
export function movedScene(faces: PerspectiveFaces, camera: PerspectiveCamera, cut: PerspectiveCut | null = null): MovedScene {
  const axes = cameraAxes(camera)
  const halves = pyramid(axes)
  const [ox, oy, oz] = faces.origin
  const out: MetreFace[] = []
  for (const face of faces.faces) {
    const rings = face.rings.map((ring) => ring.map((p) => inCamera(camera, axes, [p[0] + ox, p[1] + oy, p[2] + oz])))
    for (const piece of clipFace(rings, halves)) out.push({ ...face, rings: piece.map((ring) => ring.map((c) => moved(axes, c))) })
  }
  const laid = layFaces(out, PLAN_FRAME, true)
  const ordered = laid.map((face, i) => ({ face, i })).sort((a, b) => compareIds(a.face.part, b.face.part) || a.i - b.i)
  const scene = checkLineScene({ contract: LINE_SCENE_CONTRACT, version: LINE_SCENE_VERSION, origin: [0, 0, 0], faces: ordered.map(({ face }) => face), curves: [] })
  // For the fills, the moved faces as they are, not rounded: a projective map keeps a face flat,
  // and only rounding would bend it and cut it into pieces whose overlaps the fills cannot use.
  const exact: LineScene = {
    contract: LINE_SCENE_CONTRACT,
    version: LINE_SCENE_VERSION,
    origin: [0, 0, 0],
    faces: out.map((face) => ({ part: face.part, kind: face.kind, material: face.material, phase: face.phase, rings: face.rings.map((ring) => ring.map((p): Vec3 => [p[0] * 1e6, p[1] * 1e6, p[2] * 1e6])) })),
    curves: [],
  }
  return { scene, exact, cut: cut === null ? null : movedCut(camera, axes, cut), axes }
}

/** The ask for the moved building: the crate looks down −Z from far above it. */
export function movedAsk(moved: MovedScene, show?: readonly LineShow[]): LineAsk {
  const camera = parallelCamera([0, 0, ABOVE], [0, 0, -1], [0, 1, 0])
  return lineAsk(moved.cut === null ? 'axonometric' : 'section', camera, moved.cut, show)
}

/**
 * The crate's answer as lines on the picture, each cut to the picture's frame; a line's depth is
 * the distance of its nearest point in front of the eye, metres.
 */
export function pictureLines(moved: MovedScene, lines: Lines): ViewLine[] {
  const { axes } = moved
  const half = 0.5
  const top = (axes.tall / 2) as number
  const out: ViewLine[] = []
  for (const line of lines.lines) {
    // Millimetres of the moved building to the picture's share of its width, the shift taken off.
    const points = line.points.map((p): readonly [number, number] => [p[0] / 1000 / PICTURE + 0, p[1] / 1000 / PICTURE - axes.shift * axes.tall + 0])
    for (const run of framed(points, -half, -top, half, top)) {
      // The crate's depth is millimetres below its eye; its nearest point's distance from the camera, metres.
      const depth = DEPTH / (ABOVE - line.depth / 1000)
      out.push({ path: line.part, part: partOf(line.part), kind: line.kind, points: run, depth, qi: line.qi, hiddenBy: line.hiddenBy, behindGlass: line.behindGlass })
    }
  }
  return out
}

/** A polyline cut to a box (Liang and Barsky 1984): the runs inside it. */
export function framed(points: readonly (readonly [number, number])[], x0: number, y0: number, x1: number, y1: number): (readonly [number, number])[][] {
  const runs: (readonly [number, number])[][] = []
  let run: (readonly [number, number])[] = []
  const flush = () => {
    if (run.length >= 2) runs.push(run)
    run = []
  }
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!
    const b = points[i + 1]!
    const d = [b[0] - a[0], b[1] - a[1]]
    let t0 = 0
    let t1 = 1
    let keep = true
    for (const [p, q] of [
      [-d[0]!, a[0] - x0],
      [d[0]!, x1 - a[0]],
      [-d[1]!, a[1] - y0],
      [d[1]!, y1 - a[1]],
    ] as const) {
      if (p === 0) {
        if (q < 0) keep = false
        continue
      }
      const t = q / p
      if (p < 0) t0 = Math.max(t0, t)
      else t1 = Math.min(t1, t)
    }
    if (!keep || t0 >= t1) {
      flush()
      continue
    }
    const from: readonly [number, number] = [a[0] + t0 * d[0]!, a[1] + t0 * d[1]!]
    const to: readonly [number, number] = [a[0] + t1 * d[0]!, a[1] + t1 * d[1]!]
    if (run.length === 0 || t0 > 0) {
      flush()
      run.push(from)
    }
    run.push(to)
    if (t1 < 1) flush()
  }
  flush()
  return runs
}

/** What a perspective is drawn of: the scene's options (figures, floors) beside the camera. */
export interface PerspectiveAsk {
  readonly camera: PerspectiveCamera
  /** A section-perspective's cut; none for a perspective. */
  readonly cut?: PerspectiveCut | null
  readonly show?: readonly LineShow[]
  readonly scene?: Omit<LineSceneOptions, 'frame'>
}

/** A perspective drawn: its lines on the picture, and the moved building they were drawn from. */
export interface PerspectiveDrawing {
  readonly lines: readonly ViewLine[]
  readonly moved: MovedScene
  readonly faces: PerspectiveFaces
}

/** A perspective, or a section-perspective, of the plan drawn by the crate. */
export function drawPerspective(plan: FloorPlan, ask: PerspectiveAsk, crate: SyncLines, faces: PerspectiveFaces = lineSceneFaces(plan, ask.scene ?? {})): PerspectiveDrawing {
  const scene = movedScene(faces, ask.camera, ask.cut ?? null)
  const answer = crate.lines(scene.scene, movedAsk(scene, ask.show))
  return { lines: pictureLines(scene, answer), moved: scene, faces }
}

/**
 * How a perspective's moved building lies on its picture, for its fills: a moved point on the
 * picture, its depth (nearer the eye, the larger its `Z`), and the map back to the plan's metres
 * from the line scene's origin, `d = K/Z`, `x = X d/A`, `y = Y d/A`.
 */
export function perspectiveSpace(drawing: PerspectiveDrawing, camera: PerspectiveCamera): Space {
  const { axes, exact: scene } = drawing.moved
  const a = across(axes)
  const lower = axes.shift * axes.tall
  const [ox, oy, oz] = drawing.faces.origin
  return {
    scene,
    toward: [0, 0, -1],
    onDrawing: (p) => [p[0] / 1e6 / PICTURE + 0, p[1] / 1e6 / PICTURE - lower + 0],
    depth: (p) => -p[2] / 1e6,
    toPlan: (p) => {
      const d = DEPTH / (p[2] / 1e6)
      const x = ((p[0] / 1e6) * d) / a
      const y = ((p[1] / 1e6) * d) / a
      const e = camera.eye
      return [e[0] + x * axes.right[0] + y * axes.up[0] + d * axes.forward[0] - ox, e[1] + x * axes.right[1] + y * axes.up[1] + d * axes.forward[1] - oy, e[2] + x * axes.right[2] + y * axes.up[2] + d * axes.forward[2] - oz]
    },
    planOnDrawing: (p) => picturePoint(camera, [p[0] + ox, p[1] + oy, p[2] + oz]),
    planDepth: (p) => -DEPTH / inCamera(camera, axes, [p[0] + ox, p[1] + oy, p[2] + oz])[2],
  }
}
