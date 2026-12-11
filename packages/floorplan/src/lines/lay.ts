/**
 * A building's faces laid on the micrometre grid so that they conform: what touches in metres
 * still touches exactly in whole micrometres, and every face is exactly flat.
 *
 * The line crate decides everything with whole numbers, so two faces meet only when their points
 * are the same numbers, and a face hides a line lying on it only when the line's points lie
 * exactly in its plane. Rounding each point on its own breaks both for a building that is not on
 * the plan's axes: the corners of a wall turned 17.3° round to points that lie a fraction of a
 * micrometre off one plane, and a window's frame, meant to touch its wall, stands a fraction
 * apart or overlaps it. Four steps keep them:
 *
 * 1. **The building's own frame.** The faces are turned so that the walls the building has most
 *    of lie along x and y (`ownFrame`), and shifted so that their planes fall on whole
 *    micrometres. A camera and a cut go into the same frame (`toFrame`, `vectorToFrame`), so the
 *    paper the crate answers is the same. A building on the plan's axes is not moved at all.
 * 2. **Square planes.** A building set out at an angle is worked out in the plan's numbers, which
 *    hold its points only to the arithmetic's last digit, or to the micrometre where the plan
 *    keeps its ends so: turned back, its walls stand a ten-millionth of a radian off square, and
 *    their faces a micrometre or so out of one plane. Every face that lies within `SQUARE` of a
 *    plane square to an axis is laid on that plane, with every point that lies on it, and every
 *    edge that runs along an axis keeps that axis's two other numbers at both ends
 *    (`squared`). What is one plane or one line on the axes is then one exactly, as on the
 *    axes, and what touches still touches.
 * 3. **Shared points.** Points that are one point in metres, up to the arithmetic's last digit,
 *    are rounded once, so they never fall either side of a half micrometre.
 * 4. **Flat pieces.** A face whose rounded points are not exactly in one plane (a wall at
 *    another angle with a window in it) is cut into pieces that are, through its own rounded
 *    points (`flatPieces`): two pieces of one face meet at no angle a drawing shows, so the seam
 *    draws nothing, and a line on the face lies exactly on the piece it touches. An item is
 *    never cut: it is drawn in the forms its detail calls for, counted by their faces.
 *
 * Laid as made (`layFaces` with `conform` false, the plan's line scene by default), each point
 * is rounded on its own and no face is cut, as the line scene was before the frame.
 *
 * Pure: faces in, faces out.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { LineFace, Phase, Vec3 } from '../picture/contracts/scene'

export type P3 = readonly [number, number, number]

/** A face of the building in metres from the line scene's origin, before it is laid on the grid. */
export interface MetreFace {
  readonly part: string
  readonly kind: string
  readonly material: string | null
  readonly phase: Phase
  /** The outer ring, then any holes, in metres. */
  readonly rings: readonly (readonly P3[])[]
}

/**
 * Where the faces are laid: a point p, in metres from the scene's origin, is laid at
 * `R·p + shift`, where R turns `along` onto the x axis about the vertical. `along` is a unit
 * vector on the plan; the plan's own frame is `[1, 0]` with no shift.
 */
export interface LineFrame {
  readonly along: readonly [number, number]
  readonly shift: readonly [number, number]
}

/** The plan's own axes: nothing turned, nothing moved. */
export const PLAN_FRAME: LineFrame = { along: [1, 0], shift: [0, 0] }

const MICROMETRES_PER_METRE = 1e6

/**
 * Two upright faces belong to one family of walls when their directions, folded into a quarter
 * turn, agree to this (a sine, about 0.006°). Walls set out square but worked out at an angle
 * stand some 10⁻⁷ apart, a short jamb whose ends the plan keeps to the micrometre up to 10⁻⁵;
 * no building is designed this close to square and not square. The family's direction is its
 * faces' mean, weighed by area, so a short face hardly moves it.
 */
const SAME_FAMILY = 1e-4
/** A face is upright when its unit normal's height is under this (a sine, as `SAME_FAMILY`). */
const UPRIGHT = 1e-4
/** The family lies on the plan's axes, and the plan's frame is kept, when its direction is off them by less than this (a sine). */
const ON_AXES = 1e-12
/**
 * A face lies in a plane square to an axis when its points, along that axis, span no more than
 * this many micrometres, and `SQUARE_SINE` of the face's size: twice the micrometre a plan's ends
 * are kept to, under any length a drawing shows. An edge runs along an axis on the same terms.
 */
const SQUARE = 2
/** The share of a face's or an edge's size its points may also span, square: a millionth (1 µm in a metre). */
const SQUARE_SINE = 1e-6
/** Two planes' places agree on the micrometre grid to this share of a micrometre. */
const SAME_FRACTION = 1e-6
/** Points closer than this, in micrometres, are one point: far under a micrometre, far over the arithmetic's last digit. */
const ONE_POINT = 1e-4
/** The cells points are looked up by, in micrometres: wider than twice `ONE_POINT`. */
const CELL = 1e-3

/** A ring's normal by Newell's method, its length twice the ring's area. */
function newell(ring: readonly P3[]): P3 {
  let [x, y, z] = [0, 0, 0]
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k]!
    const b = ring[(k + 1) % ring.length]!
    x += (a[1] - b[1]) * (a[2] + b[2])
    y += (a[2] - b[2]) * (a[0] + b[0])
    z += (a[0] - b[0]) * (a[1] + b[1])
  }
  return [x, y, z]
}

/** A point turned and shifted into the frame. */
export function toFrame(frame: LineFrame, p: P3): P3 {
  const [c, s] = frame.along
  return [c * p[0] + s * p[1] + frame.shift[0], -s * p[0] + c * p[1] + frame.shift[1], p[2]]
}

/** A point of the frame back on the plan. */
export function fromFrame(frame: LineFrame, q: P3): P3 {
  const [c, s] = frame.along
  const x = q[0] - frame.shift[0]
  const y = q[1] - frame.shift[1]
  return [c * x - s * y, s * x + c * y, q[2]]
}

/** A direction turned into the frame: turned, never shifted. */
export function vectorToFrame(frame: LineFrame, v: P3): P3 {
  const [c, s] = frame.along
  return [c * v[0] + s * v[1], -s * v[0] + c * v[1], v[2]]
}

/** A plan direction folded into the quarter turn from x (included) to y (left out). */
function folded(x: number, y: number): [number, number] {
  let [a, b] = [x, y]
  for (let k = 0; k < 4 && !(a > 0 && b >= 0); k++) [a, b] = [b, -a]
  return [a + 0, b + 0]
}

/** How far `g` turns from `f`, both folded, in radians, brought within an eighth of a turn either way. */
function offset(f: readonly [number, number], g: readonly [number, number]): number {
  let d = Math.atan2(f[0] * g[1] - f[1] * g[0], f[0] * g[0] + f[1] * g[1])
  while (d > Math.PI / 4) d -= Math.PI / 2
  while (d <= -Math.PI / 4) d += Math.PI / 2
  return d
}

/** Whether two folded directions are one family: the same, or a quarter turn apart. */
function sameFamily(f: readonly [number, number], g: readonly [number, number]): boolean {
  return Math.abs(Math.sin(offset(f, g))) < SAME_FAMILY
}

/** The fractional part of a number of micrometres, from 0 up to 1. */
function fraction(micrometres: number): number {
  return micrometres - Math.floor(micrometres)
}

/**
 * The share of a micrometre the most of a family's planes have in common: the planes of walls
 * set out on whole millimetres in the building's own frame all share one.
 */
function commonFraction(places: readonly { readonly at: number; readonly weight: number }[]): number {
  const groups: { at: number; weight: number }[] = []
  for (const { at, weight } of places) {
    const f = fraction(at)
    const group = groups.find((g) => {
      const d = Math.abs(g.at - f)
      return Math.min(d, 1 - d) < SAME_FRACTION
    })
    if (group === undefined) groups.push({ at: f, weight })
    else group.weight += weight
  }
  let best: { at: number; weight: number } | undefined
  for (const g of groups) if (best === undefined || g.weight > best.weight) best = g
  return best?.at ?? 0
}

/**
 * The building's own frame: turned so that the family of upright faces with the most area (the
 * walls, square to each other) lies along the axes, and shifted so that most of their planes
 * stand on whole micrometres. A building whose main walls already lie on the plan's axes keeps
 * the plan's frame, untouched.
 */
export function ownFrame(faces: readonly MetreFace[]): LineFrame {
  // Each family keeps the first direction found, its faces' turns from it weighed by area, and the area exactly on the plan's axes.
  const families: { first: [number, number]; turn: number; area: number; onAxes: number }[] = []
  const upright: { face: MetreFace; along: [number, number]; area: number }[] = []
  for (const face of faces) {
    const outer = face.rings[0]
    if (outer === undefined || outer.length < 3) continue
    const n = newell(outer)
    const length = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2])
    if (!(length > 0)) continue
    if (Math.abs(n[2] / length) >= UPRIGHT) continue
    const flat = Math.sqrt(n[0] * n[0] + n[1] * n[1])
    const along = folded(n[0] / flat, n[1] / flat)
    const area = length / 2
    upright.push({ face, along, area })
    const onAxes = along[1] === 0 ? area : 0
    const family = families.find((f) => sameFamily(f.first, along))
    if (family === undefined) families.push({ first: along, turn: 0, area, onAxes })
    else {
      family.turn += offset(family.first, along) * area
      family.area += area
      family.onAxes += onAxes
    }
  }
  let most: (typeof families)[number] | undefined
  for (const f of families) if (most === undefined || f.area > most.area) most = f
  // Most of the family exactly on the plan's axes: the few faces a hair off them do not turn it.
  if (most === undefined || most.onAxes > most.area / 2) return PLAN_FRAME
  const t = most.turn / most.area
  const [c, s] = [Math.cos(t), Math.sin(t)]
  const main = { along: folded(c * most.first[0] - s * most.first[1], s * most.first[0] + c * most.first[1]) }
  if (Math.abs(main.along[1]) < ON_AXES || Math.abs(main.along[0]) < ON_AXES) return PLAN_FRAME
  const turned: LineFrame = { along: main.along, shift: [0, 0] }
  // Where each of the family's planes falls in the turned frame, across x or across y.
  const across: { at: number; weight: number }[][] = [[], []]
  for (const u of upright) {
    if (!sameFamily(u.along, main.along)) continue
    const p = toFrame(turned, u.face.rings[0]![0]!)
    const n = vectorToFrame(turned, newell(u.face.rings[0]!))
    const k = Math.abs(n[0]) >= Math.abs(n[1]) ? 0 : 1
    across[k]!.push({ at: p[k]! * MICROMETRES_PER_METRE, weight: u.area })
  }
  const shift = across.map((places) => -commonFraction(places) / MICROMETRES_PER_METRE) as [number, number]
  return { along: main.along, shift: [shift[0] + 0, shift[1] + 0] }
}

// ---- Shared points ---------------------------------------------------------------------------------

/**
 * The scene's points, each once, in micrometres: points closer than `ONE_POINT` are the first
 * one, so a point two faces compute a hair apart is one point, laid once.
 */
class Points {
  private readonly cells = new Map<string, number[]>()
  readonly at: P3[] = []

  /** The point's number, a point in metres given. */
  index(p: P3): number {
    const q: P3 = [p[0] * MICROMETRES_PER_METRE, p[1] * MICROMETRES_PER_METRE, p[2] * MICROMETRES_PER_METRE]
    const cell = q.map((v) => Math.floor(v / CELL))
    // A point within ONE_POINT of q lies in q's cell or, along each axis, the one beside it on the nearer side.
    const steps = q.map((v, k) => (v / CELL - cell[k]! < 0.5 ? -1 : 1))
    for (let m = 0; m < 8; m++) {
      const key = `${cell[0]! + (m & 1 ? steps[0]! : 0)},${cell[1]! + (m & 2 ? steps[1]! : 0)},${cell[2]! + (m & 4 ? steps[2]! : 0)}`
      for (const i of this.cells.get(key) ?? []) {
        const f = this.at[i]!
        if (Math.abs(f[0] - q[0]) < ONE_POINT && Math.abs(f[1] - q[1]) < ONE_POINT && Math.abs(f[2] - q[2]) < ONE_POINT) return i
      }
    }
    const key = cell.join(',')
    const list = this.cells.get(key)
    if (list === undefined) this.cells.set(key, [this.at.length])
    else list.push(this.at.length)
    this.at.push(q)
    return this.at.length - 1
  }
}

// ---- Square planes ---------------------------------------------------------------------------------

/** Points joined into sets by their numbers (union and find); a set is known by its smallest number. */
class Joins {
  private readonly up: Int32Array

  constructor(n: number) {
    this.up = new Int32Array(n)
    for (let i = 0; i < n; i++) this.up[i] = i
  }

  find(i: number): number {
    let root = i
    while (this.up[root] !== root) root = this.up[root]!
    for (let k = i; this.up[k] !== root; ) {
      const next = this.up[k]!
      this.up[k] = root
      k = next
    }
    return root
  }

  join(i: number, j: number): void {
    const [a, b] = [this.find(i), this.find(j)]
    if (a !== b) this.up[Math.max(a, b)] = Math.min(a, b)
  }
}

/** Whether `span` micrometres is square across something `size` micrometres long. */
const square = (span: number, size: number): boolean => span <= SQUARE + SQUARE_SINE * size

/**
 * Every point's number along axis `k`, in whole micrometres, laid square. Points that are one
 * number on the axes are joined, and each set is laid at its mean, rounded:
 *
 * - the points of a face square to the axis (it spans `SQUARE` along it, and is larger across);
 * - the two ends of an edge square to the axis (one that runs along another axis, or a point);
 * - the planes of such faces that overlap within `SQUARE`, and every point within `SQUARE` of one.
 *
 * A set spread wider than a face square across the whole scene is not one plane: its points are
 * rounded on their own.
 */
function squared(points: readonly P3[], faces: readonly (readonly (readonly number[])[])[], k: 0 | 1 | 2): number[] {
  const n = points.length
  const joins = new Joins(n)
  const onPlane = new Uint8Array(n)
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const rings of faces) {
    const all = rings.flat()
    if (all.length < 3) continue
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (const i of all) {
      for (let a = 0; a < 3; a++) {
        low[a] = Math.min(low[a]!, points[i]![a]!)
        high[a] = Math.max(high[a]!, points[i]![a]!)
      }
    }
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, low[a]!)
      hi[a] = Math.max(hi[a]!, high[a]!)
    }
    const size = Math.max(high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!)
    const span = high[k]! - low[k]!
    if (span < size && square(span, size)) {
      for (const i of all) {
        joins.join(all[0]!, i)
        onPlane[i] = 1
      }
    }
    for (const ring of rings) {
      for (let e = 0; e < ring.length; e++) {
        const [i, j] = [ring[e]!, ring[(e + 1) % ring.length]!]
        const [p, q] = [points[i]!, points[j]!]
        if (square(Math.abs(q[k]! - p[k]!), Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))) joins.join(i, j)
      }
    }
  }
  // The planes' ranges along the axis, those that overlap joined, and then every point in one.
  const ranges = new Map<number, [number, number]>()
  for (let i = 0; i < n; i++) {
    if (onPlane[i] === 0) continue
    const root = joins.find(i)
    const v = points[i]![k]!
    const range = ranges.get(root)
    ranges.set(root, range === undefined ? [v, v] : [Math.min(range[0], v), Math.max(range[1], v)])
  }
  const sorted = [...ranges].map(([root, [from, to]]) => ({ root, from, to })).sort((a, b) => a.from - b.from || a.root - b.root)
  const merged: { root: number; from: number; to: number }[] = []
  for (const r of sorted) {
    const last = merged[merged.length - 1]
    if (last !== undefined && r.from <= last.to + SQUARE) {
      joins.join(last.root, r.root)
      last.to = Math.max(last.to, r.to)
    } else merged.push({ ...r })
  }
  for (let i = 0; i < n; i++) {
    const v = points[i]![k]!
    // The last range starting at or below v + SQUARE: the ranges lie more than SQUARE apart, so no other can hold v.
    let [a, b, found] = [0, merged.length - 1, -1]
    while (a <= b) {
      const m = (a + b) >> 1
      if (merged[m]!.from - SQUARE <= v) {
        found = m
        a = m + 1
      } else b = m - 1
    }
    if (found >= 0 && v <= merged[found]!.to + SQUARE) joins.join(i, merged[found]!.root)
  }
  // Each set at its mean, when it is no wider than a face square across the whole scene.
  const sets = new Map<number, { low: number; high: number; sum: number; count: number }>()
  for (let i = 0; i < n; i++) {
    const v = points[i]![k]!
    const root = joins.find(i)
    const set = sets.get(root)
    if (set === undefined) sets.set(root, { low: v, high: v, sum: v, count: 1 })
    else {
      set.low = Math.min(set.low, v)
      set.high = Math.max(set.high, v)
      set.sum += v
      set.count++
    }
  }
  const whole = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, 0)
  const out = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const set = sets.get(joins.find(i))!
    const one = set.high - set.low <= 2 * SQUARE + SQUARE_SINE * whole
    out[i] = Math.round(one ? set.sum / set.count : points[i]![k]!) + 0
  }
  return out
}

// ---- Rings -------------------------------------------------------------------------------------------

/** The ring without repeated points, nor points on the straight line between their neighbours. */
export function tidy(ring: readonly Vec3[]): Vec3[] {
  let points = ring.filter((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    return p[0] !== q[0] || p[1] !== q[1] || p[2] !== q[2]
  })
  for (let changed = true; changed && points.length >= 3; ) {
    changed = false
    const kept = points.filter((p, i) => {
      const a = points[(i + points.length - 1) % points.length]!
      const b = points[(i + 1) % points.length]!
      return !straight(a, p, b)
    })
    if (kept.length !== points.length) {
      changed = true
      points = kept
    }
  }
  return points
}

const big = (p: Vec3): [bigint, bigint, bigint] => [BigInt(p[0]), BigInt(p[1]), BigInt(p[2])]

function bigCross(a: readonly bigint[], b: readonly bigint[]): [bigint, bigint, bigint] {
  return [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
}

/** Whether p lies exactly on the line from a to b: whole numbers, worked out without rounding. */
function straight(a: Vec3, p: Vec3, b: Vec3): boolean {
  const [ba, pa, bb] = [big(a), big(p), big(b)]
  const c = bigCross([pa[0] - ba[0], pa[1] - ba[1], pa[2] - ba[2]], [bb[0] - pa[0], bb[1] - pa[1], bb[2] - pa[2]])
  return c[0] === 0n && c[1] === 0n && c[2] === 0n
}

/** Twice the area of a ring seen along its own plane's normal, to tell a ring with no area. */
export function hasArea(ring: readonly Vec3[]): boolean {
  if (ring.length < 3) return false
  const n = newell(ring)
  return n[0] !== 0 || n[1] !== 0 || n[2] !== 0
}

/** The exact plane through three points, as a normal in lowest terms and its offset; null when they lie on a line. */
function planeOf(a: Vec3, b: Vec3, c: Vec3): { n: [bigint, bigint, bigint]; d: bigint } | null {
  const [pa, pb, pc] = [big(a), big(b), big(c)]
  let n = bigCross([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]])
  if (n[0] === 0n && n[1] === 0n && n[2] === 0n) return null
  const gcd = (x: bigint, y: bigint): bigint => {
    let [u, v] = [x < 0n ? -x : x, y < 0n ? -y : y]
    while (v !== 0n) [u, v] = [v, u % v]
    return u
  }
  const g = gcd(gcd(n[0], n[1]), n[2])
  n = [n[0] / g, n[1] / g, n[2] / g]
  return { n, d: n[0] * pa[0] + n[1] * pa[1] + n[2] * pa[2] }
}

/** Whether every point of the rings lies exactly in one plane. */
export function isFlat(rings: readonly (readonly Vec3[])[]): boolean {
  const outer = rings[0]!
  let plane: ReturnType<typeof planeOf> = null
  for (let i = 1; i < outer.length && plane === null; i++) {
    for (let j = i + 1; j < outer.length && plane === null; j++) plane = planeOf(outer[0]!, outer[i]!, outer[j]!)
  }
  if (plane === null) return true
  const { n, d } = plane
  return rings.every((ring) => ring.every((p) => n[0] * BigInt(p[0]) + n[1] * BigInt(p[1]) + n[2] * BigInt(p[2]) === d))
}

// ---- Flat pieces ---------------------------------------------------------------------------------------

type P2 = readonly [number, number]

const orient = (a: P2, b: P2, c: P2): bigint => {
  const v = (BigInt(b[0]) - BigInt(a[0])) * (BigInt(c[1]) - BigInt(a[1])) - (BigInt(b[1]) - BigInt(a[1])) * (BigInt(c[0]) - BigInt(a[0]))
  return v
}

const same2 = (a: P2, b: P2): boolean => a[0] === b[0] && a[1] === b[1]

/** Twice a 2D ring's signed area, exactly. */
function area2(ring: readonly P2[]): bigint {
  let s = 0n
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k]!
    const b = ring[(k + 1) % ring.length]!
    s += BigInt(a[0]) * BigInt(b[1]) - BigInt(b[0]) * BigInt(a[1])
  }
  return s
}

/** Whether the segments ab and cd cross at a point inside both (touching at an end does not count). */
function properlyCross(a: P2, b: P2, c: P2, d: P2): boolean {
  const o1 = orient(a, b, c)
  const o2 = orient(a, b, d)
  const o3 = orient(c, d, a)
  const o4 = orient(c, d, b)
  return ((o1 > 0n && o2 < 0n) || (o1 < 0n && o2 > 0n)) && ((o3 > 0n && o4 < 0n) || (o3 < 0n && o4 > 0n))
}

/** Whether p lies inside the triangle abc (anticlockwise) or on its sides. */
function inTriangle(p: P2, a: P2, b: P2, c: P2): boolean {
  return orient(a, b, p) >= 0n && orient(b, c, p) >= 0n && orient(c, a, p) >= 0n
}

/**
 * An outer ring (anticlockwise) and its holes (clockwise) joined into one ring by a cut from
 * each hole to a point of the outer ring it can see, the hole farthest right first (the usual
 * way to clip ears of a polygon with holes; Eberly 2002).
 */
function bridged(outer: readonly P2[], holes: readonly (readonly P2[])[]): P2[] | null {
  let ring = [...outer]
  const order = holes.map((h) => ({ h, right: h.reduce((m, p, i) => (p[0] > h[m]![0] ? i : m), 0) })).sort((a, b) => b.h[b.right]![0] - a.h[a.right]![0])
  for (const { h, right } of order) {
    const m = h[right]!
    let best = -1
    let bestDistance = Infinity
    const edges: [P2, P2][] = []
    for (let k = 0; k < ring.length; k++) edges.push([ring[k]!, ring[(k + 1) % ring.length]!])
    for (const other of holes) if (other !== h) for (let k = 0; k < other.length; k++) edges.push([other[k]!, other[(k + 1) % other.length]!])
    for (let k = 0; k < h.length; k++) edges.push([h[k]!, h[(k + 1) % h.length]!])
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const distance = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2
      if (distance >= bestDistance) continue
      if (edges.some(([a, b]) => !same2(a, p) && !same2(b, p) && !same2(a, m) && !same2(b, m) && properlyCross(m, p, a, b))) continue
      best = i
      bestDistance = distance
    }
    if (best < 0) return null
    const p = ring[best]!
    const hole = [...h.slice(right), ...h.slice(0, right)]
    ring = [...ring.slice(0, best + 1), ...hole, m, p, ...ring.slice(best + 1)]
  }
  return ring
}

/** A simple ring (anticlockwise) cut into triangles by clipping ears; null when it will not go. */
function ears(ring: readonly P2[]): [P2, P2, P2][] | null {
  const points = [...ring]
  const triangles: [P2, P2, P2][] = []
  let guard = points.length * points.length + 10
  while (points.length > 3 && guard-- > 0) {
    let cut = false
    for (let i = 0; i < points.length; i++) {
      const a = points[(i + points.length - 1) % points.length]!
      const b = points[i]!
      const c = points[(i + 1) % points.length]!
      const turn = orient(a, b, c)
      if (turn < 0n) continue
      if (turn === 0n) {
        // A point on the line between its neighbours: drop it, no triangle.
        if (!same2(a, c)) {
          points.splice(i, 1)
          cut = true
          break
        }
        continue
      }
      const blocked = points.some((p) => !same2(p, a) && !same2(p, b) && !same2(p, c) && inTriangle(p, a, b, c))
      if (blocked) continue
      triangles.push([a, b, c])
      points.splice(i, 1)
      cut = true
      break
    }
    if (!cut) return null
  }
  if (points.length === 3 && orient(points[0]!, points[1]!, points[2]!) > 0n) triangles.push([points[0]!, points[1]!, points[2]!])
  return triangles
}

/**
 * A face whose rounded points are not in one plane, cut into pieces that are: its rings seen
 * along the axis its plane leans on least, cut into triangles through its own points, then the
 * triangles of each exact plane joined again (`polygon-clipping`, MIT). Null when it cannot be
 * cut (the face is then kept as it is).
 */
export function flatPieces(rings: readonly (readonly Vec3[])[]): Vec3[][][] | null {
  const n = newell(rings[0]!)
  const k = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2
  // The two other axes, in turn, so the outer ring runs anticlockwise when the normal points up the axis left out.
  const [i, j] = k === 0 ? [1, 2] : k === 1 ? [2, 0] : [0, 1]
  const flip = n[k]! < 0
  const flat = (p: Vec3): P2 => (flip ? [p[j]!, p[i]!] : [p[i]!, p[j]!])
  // Seen along that axis, no two of the face's points fall together, or the face cannot be cut.
  const back = new Map<string, Vec3>()
  for (const ring of rings) {
    for (const p of ring) {
      const key = flat(p).join(',')
      const known = back.get(key)
      if (known !== undefined && (known[0] !== p[0] || known[1] !== p[1] || known[2] !== p[2])) return null
      back.set(key, p)
    }
  }
  const outer = rings[0]!.map(flat)
  const holes = rings.slice(1).map((r) => r.map(flat))
  if (area2(outer) < 0n) outer.reverse()
  for (const h of holes) if (area2(h) > 0n) h.reverse()
  const joined = bridged(outer, holes)
  if (joined === null) return null
  const triangles = ears(joined)
  if (triangles === null || triangles.length === 0) return null
  const at = (p: P2): Vec3 => back.get(p.join(','))!
  const groups = new Map<string, Polygon[]>()
  for (const t of triangles) {
    const plane = planeOf(at(t[0]), at(t[1]), at(t[2]))
    if (plane === null) continue
    const key = `${plane.n.join(',')}|${plane.d}`
    const list = groups.get(key) ?? []
    list.push([[...t, t[0]].map((p) => [p[0], p[1]] as [number, number])])
    groups.set(key, list)
  }
  const pieces: Vec3[][][] = []
  for (const list of groups.values()) {
    let joinedPieces: MultiPolygon
    try {
      joinedPieces = polygonClipping.union(list[0]!, ...list.slice(1))
    } catch {
      joinedPieces = list
    }
    const known = joinedPieces.every((polygon) => polygon.every((ring) => ring.every((p) => back.has(`${p[0]},${p[1]}`))))
    const used = known ? joinedPieces : list
    for (const polygon of used) {
      const piece = polygon.map((ring) => ring.slice(0, -1).map((p) => back.get(`${p[0]},${p[1]}`)!))
      // Each piece looks the way the face looked: polygon-clipping winds its rings its own way.
      const m = newell(piece[0]!)
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) for (const ring of piece) ring.reverse()
      const tidied = piece.map(tidy).filter((ring, r) => r === 0 || hasArea(ring))
      if (tidied.length > 0 && hasArea(tidied[0]!)) pieces.push(tidied)
    }
  }
  return pieces.length > 0 ? pieces : null
}

// ---- Faces pressed together ------------------------------------------------------------------------

/** A face laid: its part's names and its rings in whole micrometres. */
interface Laid {
  readonly face: MetreFace
  readonly rings: Vec3[][]
}

/** The plane a flat face lies in, the same numbers for either side of it, and whether the face looks along its normal. */
function sidedPlane(rings: readonly (readonly Vec3[])[]): { key: string; n: [bigint, bigint, bigint]; along: boolean } | null {
  if (!isFlat(rings)) return null
  const outer = rings[0]!
  let plane: ReturnType<typeof planeOf> = null
  for (let i = 1; i < outer.length && plane === null; i++) {
    for (let j = i + 1; j < outer.length && plane === null; j++) plane = planeOf(outer[0]!, outer[i]!, outer[j]!)
  }
  if (plane === null) return null
  // The normal pointing its first nonzero number up, so both sides of one plane have the same numbers.
  const first = plane.n.find((v) => v !== 0n)!
  const n: [bigint, bigint, bigint] = first > 0n ? plane.n : [-plane.n[0], -plane.n[1], -plane.n[2]]
  const d = first > 0n ? plane.d : -plane.d
  const facing = newell(outer)
  const along = facing[0] * Number(n[0]) + facing[1] * Number(n[1]) + facing[2] * Number(n[2]) > 0
  return { key: `${n.join(',')}|${d}`, n, along }
}

/** The points of a ring, as a set of their numbers. */
const pointSet = (rings: readonly (readonly Vec3[])[]): string => rings.map((ring) => ring.map((p) => p.join(',')).sort().join(';')).join('|')

/**
 * Faces of one part pressed together: two that lie in one plane, look away from each other and
 * overlap, as the two sides of a sliver no wider than the arithmetic's last digit, which a roof's
 * outline worked out at an angle can leave along a side. Where they overlap there is no solid, so
 * both are taken away there, and what is left of each is kept. Two with the same outline are a
 * sheet's two sides, and kept; so is a pair whose overlap would need a point not on the grid.
 */
function apart(laid: readonly Laid[]): Laid[] {
  const groups = new Map<string, number[]>()
  const planes = laid.map((l) => sidedPlane(l.rings))
  laid.forEach((l, i) => {
    const plane = planes[i]
    if (plane === null || plane === undefined) return
    const key = `${l.face.part}|${plane.key}`
    groups.set(key, [...(groups.get(key) ?? []), i])
  })
  const replaced = new Map<number, Vec3[][][]>()
  for (const members of groups.values()) {
    const ahead = members.filter((i) => planes[i]!.along)
    const behind = members.filter((i) => !planes[i]!.along)
    if (ahead.length === 0 || behind.length === 0) continue
    const n = planes[members[0]!]!.n
    const k = abs(n[0]) >= abs(n[1]) && abs(n[0]) >= abs(n[2]) ? 0 : abs(n[1]) >= abs(n[2]) ? 1 : 2
    const [i, j] = k === 0 ? [1, 2] : k === 1 ? [2, 0] : [0, 1]
    // Seen so that a face looking along the normal runs anticlockwise.
    const flip = n[k]! < 0n
    const flat = (p: Vec3): [number, number] => (flip ? [p[j]!, p[i]!] : [p[i]!, p[j]!])
    const points = new Map<string, Vec3>()
    for (const m of members) for (const ring of replaced.get(m)?.flat() ?? laid[m]!.rings) for (const p of ring) points.set(flat(p).join(','), p)
    const shape = (rings: readonly (readonly Vec3[])[]): Polygon => rings.map((ring) => [...ring.map(flat), flat(ring[0]!)])
    for (const a of ahead) {
      for (const b of behind) {
        const ra = replaced.get(a) ?? [laid[a]!.rings]
        const rb = replaced.get(b) ?? [laid[b]!.rings]
        if (ra.length === 1 && rb.length === 1 && pointSet(ra[0]!) === pointSet(rb[0]!)) continue
        let overlap: MultiPolygon
        let left: [MultiPolygon, MultiPolygon]
        try {
          const [pa, pb] = [ra.map(shape), rb.map(shape)]
          overlap = polygonClipping.intersection(pa, pb)
          if (overlap.length === 0) continue
          left = [polygonClipping.difference(pa, pb), polygonClipping.difference(pb, pa)]
        } catch {
          continue
        }
        const known = (shapes: MultiPolygon): boolean => shapes.every((polygon) => polygon.every((ring) => ring.every((p) => points.has(`${p[0]},${p[1]}`))))
        if (!known(left[0]) || !known(left[1])) continue
        // Back in space: rings anticlockwise as seen, holes clockwise; a face looking against the normal the other way round.
        const inSpace = (shapes: MultiPolygon, reverse: boolean): Vec3[][][] =>
          shapes
            .map((polygon) => polygon.map((ring) => {
              const ring3 = ring.slice(0, -1).map((p) => points.get(`${p[0]},${p[1]}`)!)
              return tidy(reverse ? ring3.reverse() : ring3)
            }).filter((ring, r) => r === 0 || hasArea(ring)))
            .filter((rings) => rings.length > 0 && hasArea(rings[0]!))
        replaced.set(a, inSpace(left[0], false))
        replaced.set(b, inSpace(left[1], true))
      }
    }
  }
  if (replaced.size === 0) return [...laid]
  return laid.flatMap((l, i) => (replaced.get(i) ?? [l.rings]).map((rings) => ({ face: l.face, rings })))
}

const abs = (v: bigint): bigint => (v < 0n ? -v : v)

// ---- Laying ---------------------------------------------------------------------------------------------

/** Kinds never cut into flat pieces: the forms they are drawn in are chosen by how many faces each has. */
const UNCUT: ReadonlySet<string> = new Set(['item', 'tree'])

/** Whether the frame is the plan's: nothing turned, nothing moved. */
function isPlanFrame(frame: LineFrame): boolean {
  return frame === PLAN_FRAME || (frame.along[0] === 1 && frame.along[1] === 0 && frame.shift[0] === 0 && frame.shift[1] === 0)
}

/** A point in whole micrometres, rounded on its own. */
const micrometres = (p: P3): Vec3 => [Math.round(p[0] * MICROMETRES_PER_METRE) + 0, Math.round(p[1] * MICROMETRES_PER_METRE) + 0, Math.round(p[2] * MICROMETRES_PER_METRE) + 0]

/** The rings tidied, a hole with no area dropped; null when the outer ring has none. */
function tidied(rings: readonly (readonly Vec3[])[]): Vec3[][] | null {
  const kept = rings.map((ring) => tidy(ring)).filter((ring, i) => i === 0 || hasArea(ring))
  return kept.length === 0 || !hasArea(kept[0]!) ? null : kept
}

/**
 * The faces laid in the frame on the micrometre grid: turned and shifted, then, to conform (the
 * default), laid square, each point rounded once for every face it belongs to, rings tidied,
 * faces of one part pressed together taken apart, and a face that is not exactly flat cut into
 * flat pieces, an item's excepted. Not to conform, each point is rounded on its own and no face
 * is cut. A ring left with no area is dropped, and a face whose outer ring has none.
 */
export function layFaces(faces: readonly MetreFace[], frame: LineFrame, conform = true): LineFace[] {
  const place = isPlanFrame(frame) ? (p: P3): P3 => p : (p: P3): P3 => toFrame(frame, p)
  const named = (face: MetreFace, rings: Vec3[][]): LineFace => ({ part: face.part, kind: face.kind, material: face.material, phase: face.phase, rings })
  const out: LineFace[] = []
  if (!conform) {
    for (const face of faces) {
      const rings = tidied(face.rings.map((ring) => ring.map((p) => micrometres(place(p)))))
      if (rings !== null) out.push(named(face, rings))
    }
    return out
  }
  const points = new Points()
  const indexed = faces.map((face) => face.rings.map((ring) => ring.map((p) => points.index(place(p)))))
  const [xs, ys, zs] = [squared(points.at, indexed, 0), squared(points.at, indexed, 1), squared(points.at, indexed, 2)]
  const laid: Laid[] = []
  faces.forEach((face, f) => {
    const rings = tidied(indexed[f]!.map((ring) => ring.map((i): Vec3 => [xs[i]!, ys[i]!, zs[i]!])))
    if (rings !== null) laid.push({ face, rings })
  })
  for (const { face, rings } of apart(laid)) {
    const pieces = UNCUT.has(face.kind) || isFlat(rings) ? [rings] : flatPieces(rings) ?? [rings]
    for (const piece of pieces) out.push(named(face, piece))
  }
  return out
}
