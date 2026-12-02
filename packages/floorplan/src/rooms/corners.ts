/**
 * WRT-114: a polygon room's corners rounded (`corners round <r>` after its points).
 *
 *   room <id> "<name>" <use|-> polygon x,y x,y x,y ... corners round <r>
 *
 * Every corner of the outline, its inside faces, becomes an arc of radius `r` tangent to its two
 * sides: it starts and ends `r·tan(θ/2)` from the corner along each side, `θ` the turn there. A
 * corner turning into the room (an L's inside corner) is rounded the same way, its arc bowing
 * into the room. The arcs are traced at `curves.ts`'s fixed stations (`arcBetween`), and each
 * corner keeps the circle it lies on, so the writer joins its pieces into one curved wall, as it
 * does a `circle` room's. A straight point along a side is no corner and stays as it is.
 *
 * Pure: points in, the rounded outline and its circles out, or the largest radius that fits.
 */
import { tolerance } from '../geometry/tolerances'
import { arcBetween, type CurveCircle, type CurvedShape } from './curves'

type P = readonly [number, number]

const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1])

function signedArea(pts: readonly P[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % pts.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/** Why a radius does not round an outline: the side too short for its two arcs, and the largest radius that fits. */
export interface CornersTooLarge {
  readonly side: readonly [P, P]
  readonly length: number
  /** The length of the side its two arcs take at the radius asked for. */
  readonly takes: number
  /** The largest radius every side holds. */
  readonly most: number
}

/** The turn at each corner, in radians, counter-clockwise positive, on a counter-clockwise outline. */
function turns(ring: readonly P[]): number[] {
  return ring.map((v, i) => {
    const a = ring[(i - 1 + ring.length) % ring.length]!
    const b = ring[(i + 1) % ring.length]!
    const u1 = Math.atan2(v[1] - a[1], v[0] - a[0])
    const u2 = Math.atan2(b[1] - v[1], b[0] - v[0])
    return Math.atan2(Math.sin(u2 - u1), Math.cos(u2 - u1))
  })
}

/**
 * The outline `poly` with every corner rounded to radius `r`: counter-clockwise, its arcs traced
 * at fixed stations, and the circles they lie on. A side too short for the arcs at its two ends
 * gives the side and the largest radius that rounds every corner.
 */
export function roundedCorners(poly: readonly P[], r: number): { shape: CurvedShape } | { tooLarge: CornersTooLarge } {
  const ring = signedArea(poly) < 0 ? [...poly].reverse() : [...poly]
  const n = ring.length
  const turn = turns(ring)
  // A corner that does not turn is a point along a side: no arc.
  const rounded = turn.map((t) => Math.abs(t) > tolerance('parallel') && Math.PI - Math.abs(t) > tolerance('parallel'))
  const share = turn.map((t, i) => (rounded[i] ? Math.tan(Math.abs(t) / 2) : 0))
  let most = Number.POSITIVE_INFINITY
  let worst: CornersTooLarge | null = null
  for (let i = 0; i < n; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % n]!
    const length = dist(p, q)
    const both = share[i]! + share[(i + 1) % n]!
    if (both <= 0) continue
    most = Math.min(most, length / both)
    if (r * both > length + tolerance('joint') && (worst === null || r * both - length > worst.takes - worst.length)) worst = { side: [p, q], length, takes: r * both, most: 0 }
  }
  if (worst !== null) return { tooLarge: { ...worst, most } }
  const out: P[] = []
  const curves: CurveCircle[] = []
  const push = (p: P): void => {
    const last = out[out.length - 1]
    if (last === undefined || dist(last, p) > tolerance('joint')) out.push(p)
  }
  for (let i = 0; i < n; i++) {
    const v = ring[i]!
    if (!rounded[i]) {
      push(v)
      continue
    }
    const a = ring[(i - 1 + n) % n]!
    const b = ring[(i + 1) % n]!
    const back = dist(a, v)
    const on = dist(v, b)
    const t = r * share[i]!
    const p: P = [v[0] + ((a[0] - v[0]) / back) * t, v[1] + ((a[1] - v[1]) / back) * t]
    const q: P = [v[0] + ((b[0] - v[0]) / on) * t, v[1] + ((b[1] - v[1]) / on) * t]
    // The arc bows toward the corner it replaces, out of the room or, at an inside corner, into it.
    const mid: P = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const toward = dist(mid, v)
    const arc = arcBetween(p, q, Math.abs(turn[i]!), [(v[0] - mid[0]) / toward, (v[1] - mid[1]) / toward])
    for (const point of arc.pts) push(point)
    curves.push(arc.curve)
  }
  if (out.length > 1 && dist(out[0]!, out[out.length - 1]!) <= tolerance('joint')) out.pop()
  return { shape: { poly: out, curves } }
}
