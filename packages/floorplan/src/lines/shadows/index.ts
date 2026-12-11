/**
 * Sun shadows in a line drawing, cast by the same visibility as the drawing's own lines: a face
 * is lit where the sun sees it, so the sun is a second view, a parallel one looking along its
 * rays (Atherton, Weiler and Greenberg, "Polygon shadow generation", SIGGRAPH 1978). Each face's
 * lit region is what that view shows of it; the rest of the face is in shadow.
 *
 * 1. **The sun's view.** The building's faces, in the plan's metres, seen along the sun's rays:
 *    what each face shows to the sun (`seenRegions`, decided at every point by the faces'
 *    planes) is its lit region. Glass lets the sun through.
 * 2. **Back on the face.** A face of the drawing is lit where the sun's view of its own outline
 *    meets the lit region of the face it lies on (same part, same plane). What is left is cast
 *    shadow; a face turned from the sun is wholly in shade.
 * 3. **On the drawing.** The shadow is put back on the face's plane and drawn with the drawing's
 *    own projection (parallel or perspective: straight lines stay straight), then cut to what
 *    the drawing shows of that face, so a shadow never lies over a nearer face.
 *
 * Every boolean runs on whole micrometres (`polygon-clipping`, MIT). Pure: faces in, regions out.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { LineScene, Vec3 } from '../../picture/contracts/scene'
import type { PlanSun } from '../../geometry/sunShade'
import type { Point, Region, SeenFace } from '../hatch'
import type { MetreFace, P3 } from '../lay'

/**
 * How a drawing's scene lies on its paper: each scene point (whole micrometres, as drawn by the
 * crate) on the drawing and along the view, and back in the plan's metres from the line scene's
 * origin, where the sun is worked out.
 */
export interface Space {
  readonly scene: LineScene
  /** The way the drawing looks, in the scene's coordinates: a face whose normal points against it faces the eye. */
  readonly toward: Vec3
  /** A scene point on the drawing. Affine in the point: a face's plane is a plane over the paper. */
  readonly onDrawing: (p: Vec3) => Point
  /** How far a scene point lies along the view, growing away from the eye; affine in the point. */
  readonly depth: (p: Vec3) => number
  /** A scene point in the plan's metres from the line scene's origin. */
  readonly toPlan: (p: Vec3) => P3
  /** A point in the plan's metres from the origin on the drawing; null behind the eye. */
  readonly planOnDrawing: (p: P3) => Point | null
  /** How far such a point lies along the view, as `depth` measures it. */
  readonly planDepth: (p: P3) => number
}

/** A face of the drawing's scene seen from its view, with its place in the scene's faces. */
export interface FaceOn extends SeenFace {
  readonly index: number
}

type V = readonly [number, number, number]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Newell's normal of a ring. */
function newell(ring: readonly V[]): V {
  const n = [0, 0, 0]
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    n[0] += (p[1] - q[1]) * (p[2] + q[2])
    n[1] += (p[2] - q[2]) * (p[0] + q[0])
    n[2] += (p[0] - q[0]) * (p[1] + q[1])
  }
  return n as unknown as V
}

/** A face given by its rings, any unit, seen from a view. */
interface Ringed {
  readonly part: string
  readonly kind: string
  readonly material: string | null
  readonly rings: readonly (readonly V[])[]
}

/**
 * The faces that look toward the eye, on the drawing, each with its plane's depth over the paper
 * (`depth = a·x + b·y + c`); glass is kept from either side, edge-on faces are left out.
 */
function facing(faces: readonly Ringed[], toward: V, onDrawing: (p: V) => Point, depth: (p: V) => number): FaceOn[] {
  const out: FaceOn[] = []
  faces.forEach((face, index) => {
    const ring = face.rings[0]
    if (ring === undefined || ring.length < 3) return
    const n = newell(ring)
    const size = Math.hypot(n[0], n[1], n[2])
    const look = dot(n, toward)
    if (size === 0 || Math.abs(look) < size * 1e-9 || (face.kind !== 'glass' && look > 0)) return
    const rings = face.rings.map((r) => r.map(onDrawing))
    // The plane over the paper: Newell's normal of the outline drawn, with depth as a third axis.
    const m = newell(ring.map((p, i): V => [rings[0]![i]![0], rings[0]![i]![1], depth(p)]))
    if (Math.abs(m[2]) < Math.hypot(m[0], m[1], m[2]) * 1e-12) return
    const at = rings[0]![0]!
    const c = (m[0] * at[0] + m[1] * at[1] + m[2] * depth(ring[0]!)) / m[2]
    const depths = ring.map(depth)
    out.push({ index, part: face.part, kind: face.kind, material: face.material, rings, depth: Math.min(...depths), plane: [-m[0] / m[2], -m[1] / m[2], c] })
  })
  return out
}

/** The faces of a drawing's scene that look toward its eye. */
export function facesOn(space: Space): FaceOn[] {
  return facing(space.scene.faces, space.toward, space.onDrawing, space.depth)
}

/** One face hides another only where it is nearer by more than this, in the drawing's depth: a face lying on another hides nothing of it. */
const NEARER = 1e-6

/** A box of a face on the drawing, whole micrometres: least x and y, most x and y. */
type UmBox = readonly [number, number, number, number]

/** A multipolygon snapped to a grid of `step` micrometres, its rings left with fewer than three points dropped. */
function snapped(multi: MultiPolygon, step: number): MultiPolygon {
  const out: MultiPolygon = []
  for (const polygon of multi) {
    const rings = polygon.map((ring) => {
      const kept: [number, number][] = []
      for (const p of ring) {
        const q: [number, number] = [Math.round(p[0] / step) * step, Math.round(p[1] / step) * step]
        const last = kept[kept.length - 1]
        if (last === undefined || last[0] !== q[0] || last[1] !== q[1]) kept.push(q)
      }
      return kept
    })
    if (rings[0]!.length >= 4) out.push(rings.filter((r) => r.length >= 4))
  }
  return out
}

/**
 * The part of a box where the depth `a·x + b·y + c` over the paper (x, y in the drawing's units)
 * is above `NEARER`, as a polygon of whole micrometres; null where it is nowhere.
 */
function farther(box: UmBox, a: number, b: number, c: number): Polygon | null {
  const f = (p: readonly [number, number]): number => (a * p[0] + b * p[1]) / MICROMETRES + c - NEARER
  const corners: [number, number][] = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]
  const kept: [number, number][] = []
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4]!
    if (f(p) > 0) kept.push(p)
    if (f(p) > 0 !== f(q) > 0) {
      const t = f(p) / (f(p) - f(q))
      kept.push([Math.round(p[0] + t * (q[0] - p[0])), Math.round(p[1] + t * (q[1] - p[1]))])
    }
  })
  return kept.length < 3 ? null : [[...kept, kept[0]!]]
}

/**
 * What a drawing shows of each face facing its eye: its outline less what every opaque face
 * nearer the eye covers of it, decided at every point of an overlap by the two planes' depths
 * (where they cross, each side goes to the face nearer there). Every boolean is on whole
 * micrometres, each result snapped back onto them; an overlap the clipping cannot take on that
 * grid is taken on a coarser one, ten then a hundred micrometres, never left out.
 */
export function shownRegions(faces: readonly FaceOn[]): Region[] {
  const shapes = faces.map((face): Polygon => face.rings.map((ring) => ring.map(um)))
  const boxes = shapes.map((shape): UmBox => {
    const xs = shape.flat().map((p) => p[0])
    const ys = shape.flat().map((p) => p[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  })
  return faces.map((face, i) => {
    const box = boxes[i]!
    const covers: MultiPolygon[] = []
    faces.forEach((other, j) => {
      if (j === i || other.kind === 'glass') return
      const at = boxes[j]!
      const meet: UmBox = [Math.max(box[0], at[0]) - 1, Math.max(box[1], at[1]) - 1, Math.min(box[2], at[2]) + 1, Math.min(box[3], at[3]) + 1]
      if (meet[0] >= meet[2] || meet[1] >= meet[3]) return
      const half = farther(meet, face.plane[0] - other.plane[0], face.plane[1] - other.plane[1], face.plane[2] - other.plane[2])
      if (half !== null) covers.push(snappedOr(() => polygonClipping.intersection(shapes[j]!, half)))
    })
    const hidden = covers.filter((c) => c.length > 0)
    for (const step of [1, 10, 100]) {
      try {
        const own = snapped([shapes[i]!], step)
        const shown = hidden.length === 0 ? polygonClipping.union(own) : polygonClipping.difference(own, ...hidden.map((c) => snapped(c, step)))
        return fromUm(snapped(shown, step))
      } catch {
        // Taken again on a coarser grid.
      }
    }
    return []
  })
}

/** A boolean's answer snapped to whole micrometres; an answer the clipping cannot give is nothing. */
function snappedOr(work: () => MultiPolygon): MultiPolygon {
  try {
    return snapped(work(), 1)
  } catch {
    return []
  }
}

/** The direction toward the sun, on the plan's axes, from where Grid places it; null below the horizon. */
export function sunVector(sun: PlanSun): Vec3 | null {
  if (!sun.up) return null
  const e = (sun.position.elevation * Math.PI) / 180
  return [Math.cos(e) * sun.toward.x + 0, Math.cos(e) * sun.toward.y + 0, Math.sin(e)]
}

/** A shadow on the drawing: on which face of the scene, of which part, and whether cast on it or the face turned from the sun. */
export interface Shadow {
  readonly index: number
  readonly part: string
  readonly kind: 'cast' | 'shade'
  readonly region: Region
}

const MICROMETRES = 1e6
const um = (p: readonly number[]): [number, number] => [Math.round(p[0]! * MICROMETRES), Math.round(p[1]! * MICROMETRES)]
const fromUm = (multi: MultiPolygon): Region => multi.map((polygon) => polygon.map((ring) => ring.slice(0, -1).map((p): Point => [p[0] / MICROMETRES + 0, p[1] / MICROMETRES + 0])))
const toUm = (region: Region): MultiPolygon => region.map((polygon) => polygon.map((ring) => ring.map(um)))

/** Two faces lie in one plane when their unit normals agree to this, and their planes to `SAME_LEVEL` metres. */
const SAME_WAY = 1e-4
const SAME_LEVEL = 1e-4

/** The sun's view: its paper's right and up and the way it looks, on the plan's axes. */
function sunAxes(sun: Vec3): { readonly right: V; readonly up: V; readonly toward: V } {
  const toward = unit([-sun[0], -sun[1], -sun[2]])
  const side = cross(toward, [0, 0, 1])
  const right = Math.hypot(...side) < 1e-9 ? unit(cross(toward, [0, 1, 0])) : unit(side)
  return { right, up: cross(right, toward), toward }
}

/**
 * The sun's shadows on a drawing: for each face it shows, the part of what it shows that the sun
 * does not reach. `plan` holds the same building as the drawing's scene, in the plan's metres from
 * the line scene's origin (`lineSceneFaces`); `sun` points toward the sun.
 */
export function sunShadows(space: Space, faces: readonly FaceOn[], shown: readonly Region[], plan: readonly MetreFace[], sun: Vec3): Shadow[] {
  const axes = sunAxes(sun)
  const onSun = (p: V): Point => [dot(p, axes.right), dot(p, axes.up)]
  const lit = facing(plan, axes.toward, onSun, (p) => dot(p, axes.toward))
  const litRegions = shownRegions(lit)
  // The sun-facing faces of the plan by part, each with its unit normal, its plane and what the sun sees of it.
  const byPart = new Map<string, { readonly n: V; readonly level: number; readonly region: MultiPolygon }[]>()
  lit.forEach((face, i) => {
    const ring = plan[face.index]!.rings[0]!
    const n = unit(newell(ring))
    const list = byPart.get(face.part) ?? []
    list.push({ n, level: dot(n, ring[0]!), region: toUm(litRegions[i]!) })
    byPart.set(face.part, list)
  })
  const out: Shadow[] = []
  faces.forEach((face, i) => {
    const seen = shown[i]!
    if (seen.length === 0 || face.kind === 'glass') return
    const rings = space.scene.faces[face.index]!.rings.map((r) => r.map(space.toPlan))
    const n = unit(newell(rings[0]!))
    const level = dot(n, rings[0]![0]!)
    const towardSun = dot(n, sun)
    if (!(towardSun > 1e-9)) {
      out.push({ index: face.index, part: face.part, kind: 'shade', region: seen })
      return
    }
    // The face's own outline seen by the sun, less what the sun sees of the face it lies on.
    const outline: Polygon = rings.map((r) => r.map((p) => um(onSun(p))))
    const on = (byPart.get(face.part) ?? []).filter((f) => Math.hypot(f.n[0] - n[0], f.n[1] - n[1], f.n[2] - n[2]) < SAME_WAY && Math.abs(f.level - level) < SAME_LEVEL)
    let dark: MultiPolygon
    try {
      dark = on.length === 0 ? polygonClipping.union(outline) : polygonClipping.difference(outline, ...on.map((f) => f.region))
    } catch {
      return
    }
    if (dark.length === 0) return
    // Back on the face's plane, along the sun's rays, then on the drawing.
    const back = (q: readonly [number, number]): P3 => {
      const x = q[0] / MICROMETRES
      const y = q[1] / MICROMETRES
      const base: V = [x * axes.right[0] + y * axes.up[0], x * axes.right[1] + y * axes.up[1], x * axes.right[2] + y * axes.up[2]]
      const t = (level - dot(n, base)) / dot(n, axes.toward)
      return [base[0] + t * axes.toward[0], base[1] + t * axes.toward[1], base[2] + t * axes.toward[2]]
    }
    const drawn: Polygon[] = []
    for (const polygon of dark) {
      const mapped = polygon.map((ring) => ring.map((q) => space.planOnDrawing(back(q))))
      if (mapped.some((ring) => ring.some((p) => p === null))) continue
      drawn.push(mapped.map((ring) => (ring as Point[]).map(um)))
    }
    if (drawn.length === 0) return
    try {
      const region = fromUm(polygonClipping.intersection(toUm(seen), polygonClipping.union(drawn[0]!, ...drawn.slice(1))))
      if (region.length > 0) out.push({ index: face.index, part: face.part, kind: 'cast', region })
    } catch {
      // A shadow the clipping cannot take is left out, never drawn over its face's edge.
    }
  })
  return out
}
