/**
 * Poché and hatching for a view's lines, laid in the view's own coordinates (metres).
 *
 * - **Poché**: the lines a view cuts, chained part by part into closed rings, filled by the
 *   even-odd rule: a wall cut with a hole through it stays open there.
 * - **Seen regions**: each face of the line scene seen from the view, less what each face nearer
 *   the eye covers of it, decided at every point of their overlap by their planes' depths; what
 *   is left of a face is what the drawing shows of it.
 * - **Hatching**: a material's parallel lines laid inside a region and cut at its edges, so it
 *   never runs over a nearer face, nor past a cut.
 *
 * The boolean operations run on whole micrometres: every point is rounded to one before it is
 * joined or cut, so two faces meeting at a point share it exactly.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping'
import type { LineScene, Vec3 } from '../../picture/contracts/scene'
import type { ViewLine } from '../views'

/** A point of a view, metres. */
export type Point = readonly [number, number]

/** A region of a view: polygons, each its outer ring then its holes, metres. */
export type Region = readonly (readonly (readonly Point[])[])[]

const MICROMETRES = 1e6

const toUm = (p: Point): [number, number] => [Math.round(p[0] * MICROMETRES), Math.round(p[1] * MICROMETRES)]
const fromUm = (p: readonly [number, number]): Point => [p[0] / MICROMETRES + 0, p[1] / MICROMETRES + 0]
const regionToUm = (region: Region): MultiPolygon => region.map((polygon) => polygon.map((ring) => ring.map(toUm)))
const regionFromUm = (multi: MultiPolygon): Region => multi.map((polygon) => polygon.map((ring) => ring.map(fromUm)))

/** The area of a region, square metres. */
export function regionArea(region: Region): number {
  const ringArea = (ring: readonly Point[]): number => {
    let a = 0
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      a += p[0] * q[1] - q[0] * p[1]
    }
    return a / 2
  }
  return region.reduce((sum, polygon) => sum + Math.abs(ringArea(polygon[0]!)) - polygon.slice(1).reduce((h, ring) => h + Math.abs(ringArea(ring)), 0), 0)
}

/**
 * Straight pieces chained end to end into closed rings, at whole micrometres. A piece whose end
 * meets no other is left out: it closes nothing.
 */
export function chainRings(pieces: readonly (readonly Point[])[]): Point[][] {
  const key = (p: readonly [number, number]): string => `${p[0]},${p[1]}`
  const edges: [number, number][][] = []
  for (const piece of pieces) {
    for (let i = 0; i + 1 < piece.length; i++) {
      const a = toUm(piece[i]!)
      const b = toUm(piece[i + 1]!)
      if (a[0] !== b[0] || a[1] !== b[1]) edges.push([a, b])
    }
  }
  const at = new Map<string, number[]>()
  edges.forEach(([a, b], i) => {
    for (const p of [a, b]) at.set(key(p), [...(at.get(key(p)) ?? []), i])
  })
  const used = new Set<number>()
  const rings: Point[][] = []
  for (let first = 0; first < edges.length; first++) {
    if (used.has(first)) continue
    used.add(first)
    const start = edges[first]![0]
    const ring: [number, number][] = [start]
    let here = edges[first]![1]
    let closed = false
    for (;;) {
      if (here[0] === start[0] && here[1] === start[1]) {
        closed = true
        break
      }
      ring.push(here)
      const next = (at.get(key(here)) ?? []).find((i) => !used.has(i))
      if (next === undefined) break
      used.add(next)
      const [a, b] = edges[next]!
      here = a[0] === here[0] && a[1] === here[1] ? b : a
    }
    if (closed && ring.length >= 3) rings.push(ring.map(fromUm))
  }
  return rings
}

/** A region from rings by the even-odd rule: a ring inside another is a hole in it. */
export function evenOdd(rings: readonly (readonly Point[])[]): Region {
  if (rings.length === 0) return []
  const polygons: Polygon[] = rings.map((ring) => [ring.map(toUm)])
  return regionFromUm(polygonClipping.xor(polygons[0]!, ...polygons.slice(1)))
}

/** The poché of a view: each part's cut, by its id path, as a region. */
export function cutPoche(lines: readonly ViewLine[]): Map<string, Region> {
  const byPart = new Map<string, (readonly Point[])[]>()
  for (const line of lines) if (line.kind === 'cut') byPart.set(line.path, [...(byPart.get(line.path) ?? []), line.points])
  const out = new Map<string, Region>()
  for (const [path, pieces] of [...byPart].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const region = evenOdd(chainRings(pieces))
    if (region.length > 0) out.set(path, region)
  }
  return out
}

/** A face of the scene seen from a view: its part, kind and material, its outline on the view and its depth. */
export interface SeenFace {
  readonly part: string
  readonly kind: string
  readonly material: string | null
  /** The face's outline on the view, metres, its holes after it. */
  readonly rings: readonly (readonly Point[])[]
  /** Its nearest point's distance along the view, metres. */
  readonly depth: number
  /** Its plane's distance along the view over each point of the paper: `a·x + b·y + c`, metres. */
  readonly plane: readonly [number, number, number]
}

/** How a view projects the scene: its paper's right and up, and the way it looks, unit vectors in the scene's frame. */
export interface Projection {
  readonly right: Vec3
  readonly up: Vec3
  readonly toward: Vec3
  /** Added to the paper's x and y, metres: the view's own coordinates. */
  readonly offset: Point
}

const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!

/**
 * The faces of a scene that look toward the eye, on the view: those facing away and those seen
 * edge on are left out.
 */
export function seenFaces(scene: LineScene, view: Projection): SeenFace[] {
  const out: SeenFace[] = []
  for (const face of scene.faces) {
    const ring = face.rings[0]
    if (ring === undefined || ring.length < 3) continue
    // Newell's normal of the outer ring, micrometres.
    const n = [0, 0, 0]
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      n[0] += (p[1] - q[1]) * (p[2] + q[2])
      n[1] += (p[2] - q[2]) * (p[0] + q[0])
      n[2] += (p[0] - q[0]) * (p[1] + q[1])
    }
    const facing = dot(n, view.toward)
    const size = Math.hypot(n[0]!, n[1]!, n[2]!)
    // Glass is seen through from either side; an opaque face only from its front.
    if (size === 0 || Math.abs(facing) < size * 1e-9 || (face.kind !== 'glass' && facing > 0)) continue
    const on = (p: Vec3): Point => [dot(p, view.right) / MICROMETRES + view.offset[0], dot(p, view.up) / MICROMETRES + view.offset[1]]
    const depth = Math.min(...ring.map((p) => dot(p, view.toward))) / MICROMETRES
    // Along the view from the paper's point (x, y) to the face's plane: n·X = n·p for X = (x - ox)·right + (y - oy)·up + t·toward.
    const unit = n.map((v) => v / size)
    const [nr, nu, nt] = [dot(unit, view.right), dot(unit, view.up), dot(unit, view.toward)]
    const plane: [number, number, number] = [-nr / nt, -nu / nt, (dot(unit, ring[0]!) / MICROMETRES + view.offset[0] * nr + view.offset[1] * nu) / nt]
    out.push({ part: face.part, kind: face.kind, material: face.material, rings: face.rings.map((r) => r.map(on)), depth, plane })
  }
  return out.sort((a, b) => a.depth - b.depth || (a.part < b.part ? -1 : a.part > b.part ? 1 : 0))
}

/** One face hides another only where it is nearer by more than this, metres: a face lying on another hides nothing of it. */
const NEARER = 1e-6

/** A box of whole micrometres: least x and y, most x and y. */
type UmBox = readonly [number, number, number, number]

function umBox(rings: readonly (readonly Point[])[]): UmBox {
  const points = rings.flat().map(toUm)
  return [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))]
}

/**
 * The part of a box, whole micrometres, where `a·x + b·y + c` (x and y in metres) is above
 * `NEARER`; null where it is nowhere.
 */
function halfOf(box: UmBox, a: number, b: number, c: number): Polygon | null {
  const f = (p: readonly [number, number]): number => (a * p[0]) / MICROMETRES + (b * p[1]) / MICROMETRES + c - NEARER
  const corners: [number, number][] = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]
  const kept: [number, number][] = []
  for (let i = 0; i < 4; i++) {
    const p = corners[i]!
    const q = corners[(i + 1) % 4]!
    const [fp, fq] = [f(p), f(q)]
    if (fp > 0) kept.push(p)
    if (fp > 0 !== fq > 0) {
      const t = fp / (fp - fq)
      kept.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
    }
  }
  return kept.length < 3 ? null : [[...kept, kept[0]!]]
}

/**
 * What the view shows of each face: its outline less what each opaque face nearer the eye
 * covers of it. Two faces' depths over the paper are planes, so where their outlines overlap
 * the nearer is decided at every point: the overlap is cut where the planes cross, and each side
 * of the cut goes to the face nearer there. A face may stand on a larger one, and two may run
 * into each other. Glass hides nothing. Each face's region keeps the face's place in `faces`.
 */
export function seenRegions(faces: readonly SeenFace[]): Region[] {
  const shapes = faces.map((face): Polygon => face.rings.map((ring) => ring.map(toUm)))
  const boxes = faces.map((face) => umBox(face.rings))
  return faces.map((face, i) => {
    const own = shapes[i]!
    const box = boxes[i]!
    const hidden: Polygon[] = []
    faces.forEach((other, j) => {
      if (j === i || other.kind === 'glass') return
      const at = boxes[j]!
      // Only where the two outlines' boxes meet, widened a little so a cut along a side is whole.
      const meet: UmBox = [Math.max(box[0], at[0]) - 1, Math.max(box[1], at[1]) - 1, Math.min(box[2], at[2]) + 1, Math.min(box[3], at[3]) + 1]
      if (meet[0] >= meet[2] || meet[1] >= meet[3]) return
      // Where this face lies farther along the view than the other: the other hides it there.
      const half = halfOf(meet, face.plane[0] - other.plane[0], face.plane[1] - other.plane[1], face.plane[2] - other.plane[2])
      if (half === null) return
      try {
        hidden.push(...polygonClipping.intersection(shapes[j]!, half))
      } catch {
        // An outline the clipping cannot take hides nothing here.
      }
    })
    const shown = hidden.length === 0 ? polygonClipping.union(own) : polygonClipping.difference(own, ...hidden)
    return regionFromUm(shown)
  })
}

/**
 * Parallel lines `spacing` metres apart at `degrees` from the view's x axis, laid inside a region
 * and cut at its edges, by the even-odd rule. The lines are laid from the view's origin, so two
 * regions side by side hatch as one.
 */
export function hatchRegion(region: Region, spacing: number, degrees: number): [Point, Point][] {
  if (!(spacing > 0) || region.length === 0) return []
  const t = (degrees * Math.PI) / 180
  const [c, s] = [Math.cos(t), Math.sin(t)]
  // Along the lines `u`, across them `v`: each line is v = k * spacing.
  const edges = regionToUm(region).flatMap((polygon) =>
    polygon.flatMap((ring: Ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const).map(([p, q]) => [[c * p[0] + s * p[1], -s * p[0] + c * p[1]], [c * q[0] + s * q[1], -s * q[0] + c * q[1]]] as const))
  )
  if (edges.length === 0) return []
  const vs = edges.flatMap(([p, q]) => [p[1], q[1]])
  const step = spacing * MICROMETRES
  const out: [Point, Point][] = []
  for (let k = Math.ceil(Math.min(...vs) / step); k * step <= Math.max(...vs); k++) {
    const v = k * step
    const us: number[] = []
    for (const [p, q] of edges) {
      // Half open, so a line through a vertex counts it once.
      if (p[1] <= v === q[1] <= v) continue
      us.push(p[0] + ((v - p[1]) * (q[0] - p[0])) / (q[1] - p[1]))
    }
    us.sort((a, b) => a - b)
    for (let i = 0; i + 1 < us.length; i += 2) {
      const back = (u: number): Point => [(c * u - s * v) / MICROMETRES + 0, (s * u + c * v) / MICROMETRES + 0]
      if (us[i + 1]! - us[i]! > 0) out.push([back(us[i]!), back(us[i + 1]!)])
    }
  }
  return out
}

/** Whether a point lies inside a region, by the even-odd rule. */
export function inRegion(region: Region, p: Point): boolean {
  let n = 0
  for (const polygon of region)
    for (const ring of polygon)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) n++
      }
  return n % 2 === 1
}

/** How far either side of a cut line's piece the joining looks, metres: half a millimetre. */
const JOIN_PROBE = 0.0005

/**
 * The cut lines with the joints between parts cut together taken out: where a wall meets a slab
 * or a roof in the cut, the two are one solid shape and no line is drawn between them. A piece
 * of a cut line with the cut on both sides of it is a joint; `together` says which parts join
 * (by default every part a line is cut through). The other lines pass as they are.
 */
export function joinedCuts(lines: readonly ViewLine[], together: (line: ViewLine) => boolean = () => true): ViewLine[] {
  const joining = lines.filter((l) => l.kind === 'cut' && together(l))
  const regions = [...cutPoche(joining).values()]
  if (regions.length < 2) return [...lines]
  const all: MultiPolygon = regions.map(regionToUm).flat()
  const solid = regionFromUm(polygonClipping.union(all[0]!, ...all.slice(1)))
  const corners = joining.flatMap((l) => l.points)
  const out: ViewLine[] = []
  for (const line of lines) {
    if (line.kind !== 'cut' || !together(line)) {
      out.push(line)
      continue
    }
    // Each straight piece on its own: a joint's pieces dropped, the rest chained back as they run.
    let run: Point[] = []
    const flush = () => {
      if (run.length >= 2) out.push({ ...line, points: run })
      run = []
    }
    // A piece another cut line's corner lies on is split there: a joint may be part of a longer edge.
    const points: Point[] = [line.points[0]!]
    for (let i = 0; i + 1 < line.points.length; i++) points.push(...splitAt(line.points[i]!, line.points[i + 1]!, corners), line.points[i + 1]!)
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!
      const b = points[i + 1]!
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const across: Point = length === 0 ? [0, 0] : [(-(b[1] - a[1]) / length) * JOIN_PROBE, ((b[0] - a[0]) / length) * JOIN_PROBE]
      const joint = length > 0 && inRegion(solid, [mid[0] + across[0], mid[1] + across[1]]) && inRegion(solid, [mid[0] - across[0], mid[1] - across[1]])
      if (joint) {
        flush()
        continue
      }
      if (run.length === 0) run.push(a)
      run.push(b)
    }
    flush()
  }
  return out
}

/** The corners lying inside the piece a→b, within a micrometre of it, in order from a. */
function splitAt(a: Point, b: Point, corners: readonly Point[]): Point[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length2 = dx * dx + dy * dy
  if (length2 === 0) return []
  const near = 1 / MICROMETRES
  const on: [number, Point][] = []
  for (const c of corners) {
    const t = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / length2
    if (t <= 0 || t >= 1) continue
    const off = Math.abs((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / Math.sqrt(length2)
    if (off <= near && Math.sqrt(length2) * Math.min(t, 1 - t) > near) on.push([t, c])
  }
  on.sort((x, y) => x[0] - y[0])
  return on.filter(([t], i) => i === 0 || t - on[i - 1]![0] > 1e-12).map(([, c]) => c)
}
