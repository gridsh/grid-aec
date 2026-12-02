/**
 * A unit repeated along a line or a curve, cut to an outline (WRT-112):
 *
 *   repeat <unit> <n> along line x,y x,y as <first label> [...]
 *   repeat <unit> <n> along curve x,y x,y x,y ... as <first label> [...]
 *       [from <m>] [every <m>] [gap <t>] [cut to x,y x,y x,y ...]
 *       [mirror east-west|north-south] [name=value ...] [first name=value ...] [last name=value ...]
 *
 * The path runs from its first point to its last: a line through its two points, a curve smooth
 * through every point (a Catmull-Rom curve, traced in `repeatCurveSteps` straight pieces between
 * each two). Each unit's south side stands on the path, its middle at a distance along it, and the
 * unit is turned with the path there, so it stands on the path's left as it runs: written west to
 * east, north of it. The first unit's middle is `from` along the path (half its width unless
 * written); each next one's `every` further on, else as far on as half of each one's width and the
 * gap between them take as a straight line, so on a straight line the units stand the gap apart:
 * `gap <t>`, else on a line the floor's inside wall, so they share a wall, and round a curve twice
 * its outside wall, so each stands in its own walls, as along an arc.
 *
 * `cut to` cuts each room of every placement to an outline (a hull, a plot line) moved in by the
 * floor's outside wall, so the outside wall's face stands on the outline. Each room keeps its
 * doors, windows and flat: a side cut shorter keeps its word; a side cut away gives its openings to
 * the side the cut made that faces most nearly the same way. A room cut away whole or into two, a
 * curved room cut, and an opening whose side is cut away with no side facing its way are refused.
 *
 * Pure: points and polygons in, the path, the cut and the answer's words out. The compiler
 * (`compile.ts`) places the units.
 */
import polygonClipping, { type Polygon } from 'polygon-clipping'
import { english, num, said, type Said } from '../messages/say'
import { limit, tolerance } from '../geometry/tolerances'
import { compassOf, facing, sidesOf, sideWord, type Side } from './floorCopies'
import { f2 } from './words'

type P = readonly [number, number]

export const ALONG_PATHS = ['line', 'curve'] as const
export type AlongPath = (typeof ALONG_PATHS)[number]

/** One placement of a unit repeated along a path, for the result and the answer. */
export interface AlongPlacement {
  readonly label: string
  /** Whether the unit is a flat type, so the placement is a flat. */
  readonly flat: boolean
  readonly rooms: readonly string[]
  /** The inside area of its rooms, m², as the rooms are measured once written. */
  readonly area: number
  /** Whether the outline cut any of its rooms. */
  readonly cut: boolean
}

/** A repeat line along a path, as written. */
export interface AlongRepeat {
  readonly line: number
  readonly floor: string
  readonly unit: string
  readonly path: AlongPath
  readonly placements: readonly AlongPlacement[]
}

const eps = (): number => tolerance('lengthEqual')
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
const cross = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0]
const len = (a: P): number => Math.hypot(a[0], a[1])

/** Twice the signed area of a ring: above 0 counter-clockwise. */
function area2(ring: readonly P[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) s += cross(ring[i]!, ring[(i + 1) % ring.length]!)
  return s
}

/** The path a line or curve runs along, as straight pieces from its first point to its last. */
export function tracePath(path: AlongPath, points: readonly P[]): P[] {
  if (path === 'line' || points.length < 3) return [...points]
  const steps = limit('repeatCurveSteps')
  const out: P[] = [points[0]!]
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? points[i + 1]!
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      const at = (j: 0 | 1): number =>
        0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t)
      out.push(k === steps ? p2 : [at(0), at(1)])
    }
  }
  return out
}

/** How long a path is. */
export function pathLength(path: readonly P[]): number {
  let s = 0
  for (let i = 0; i + 1 < path.length; i++) s += len(sub(path[i + 1]!, path[i]!))
  return s
}

/** The point `s` along a path and the way the piece it stands on runs. */
export function pointOnPath(path: readonly P[], s: number): { readonly at: P; readonly way: P } {
  let left = s
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!
    const d = sub(path[i + 1]!, a)
    const L = len(d)
    if (L <= 0) continue
    const way: P = [d[0] / L, d[1] / L]
    if (left <= L + eps() || i + 2 === path.length) return { at: [a[0] + way[0] * left, a[1] + way[1] * left], way }
    left -= L
  }
  return { at: path[0]!, way: [1, 0] }
}

/**
 * How far along a path the first point stands that is `chord` from the point `s` along it, in a
 * straight line, past `s`; null when the path ends first.
 */
export function chordAlong(path: readonly P[], s: number, chord: number): number | null {
  const from = pointOnPath(path, s).at
  let start = 0
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!
    const d = sub(path[i + 1]!, a)
    const L = len(d)
    if (start + L > s + eps() && L > 0) {
      // Where on this piece the circle of the chord about `from` is crossed, past `s`.
      const u: P = [d[0] / L, d[1] / L]
      const w = sub(a, from)
      const b = dot(w, u)
      const c = dot(w, w) - chord * chord
      const disc = b * b - c
      if (disc >= 0) {
        const t = -b + Math.sqrt(disc)
        const lo = Math.max(0, s - start)
        if (t >= lo - eps() && t <= L + eps()) return start + Math.max(t, lo)
      }
    }
    start += L
  }
  return null
}

/** Whether two pieces cross, ends apart. */
function crosses(a: P, b: P, c: P, d: P): boolean {
  const d1 = cross(sub(b, a), sub(c, a))
  const d2 = cross(sub(b, a), sub(d, a))
  const d3 = cross(sub(d, c), sub(a, c))
  const d4 = cross(sub(d, c), sub(b, c))
  return d1 * d2 < 0 && d3 * d4 < 0
}

/**
 * The outline moved in by `by` on every side, counter-clockwise; null when it is no ring (fewer
 * than three corners, sides crossing, no area) or too narrow to move in so far.
 */
export function insetRing(points: readonly P[], by: number): P[] | null {
  const ring = points.filter((p, i) => len(sub(p, points[(i + 1) % points.length]!)) > eps())
  if (ring.length < 3) return null
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 2; j < ring.length; j++) {
      if (i === 0 && j === ring.length - 1) continue
      if (crosses(ring[i]!, ring[i + 1]!, ring[j]!, ring[(j + 1) % ring.length]!)) return null
    }
  }
  const a = area2(ring)
  if (Math.abs(a) <= eps()) return null
  const ccw = a > 0 ? ring : [...ring].reverse()
  const n = ccw.length
  const lines = ccw.map((p, i) => {
    const u = sub(ccw[(i + 1) % n]!, p)
    const L = len(u)
    const inward: P = [-u[1] / L, u[0] / L]
    return { u: [u[0] / L, u[1] / L] as P, n: inward, c: dot(inward, p) + by }
  })
  const out: P[] = ccw.map((p, i) => {
    const s = lines[(i - 1 + n) % n]!
    const t = lines[i]!
    const det = cross(s.n, t.n)
    if (Math.abs(det) <= tolerance('parallel')) return [p[0] + t.n[0] * by, p[1] + t.n[1] * by]
    return [(s.c * t.n[1] - t.c * s.n[1]) / det, (s.n[0] * t.c - t.n[0] * s.c) / det]
  })
  // Moved in too far: a side turned round, or the ring gone.
  for (let i = 0; i < n; i++) if (dot(sub(out[(i + 1) % n]!, out[i]!), lines[i]!.u) <= eps()) return null
  return area2(out) > eps() ? out : null
}

/** What cutting a room to a ring leaves: the room as it was, its new outline, nothing, or pieces. */
export type Cut = { readonly kind: 'whole' } | { readonly kind: 'cut'; readonly poly: P[] } | { readonly kind: 'away' } | { readonly kind: 'pieces'; readonly count: number }

/** A room's outline (counter-clockwise) cut to a ring (counter-clockwise). */
export function cutRoom(poly: readonly P[], ring: readonly P[]): Cut {
  const closed = (r: readonly P[]): Array<[number, number]> => [...r, r[0]!].map((p) => [p[0], p[1]])
  const got = polygonClipping.intersection([closed(poly)] as Polygon, [closed(ring)] as Polygon)
  if (got.length === 0) return { kind: 'away' }
  if (got.length > 1 || got[0]!.length > 1) return { kind: 'pieces', count: got.length }
  const outer = got[0]![0]!.slice(0, -1).map((p) => [p[0], p[1]] as P)
  const before = Math.abs(area2(poly)) / 2
  const after = Math.abs(area2(outer)) / 2
  if (after <= eps() * eps()) return { kind: 'away' }
  if (before - after <= eps() * eps()) return { kind: 'whole' }
  // Corners standing in a straight line are no corners.
  const clean = outer.filter((p, i) => {
    const a = outer[(i - 1 + outer.length) % outer.length]!
    const b = outer[(i + 1) % outer.length]!
    return len(sub(p, a)) > eps() && Math.abs(cross(sub(p, a), sub(b, p))) > eps() * Math.max(len(sub(p, a)), len(sub(b, p)))
  })
  return { kind: 'cut', poly: area2(clean) > 0 ? clean : clean.reverse() }
}

/** The side of the cut outline that side `i` of the room before is now: the rest of it, else the new side facing most nearly its way. */
function sideAfter(before: readonly Side[], after: readonly Side[], i: number): number | null {
  const s = before[i]!
  const c = dot(s.n, s.p)
  const on = (t: Side): boolean => dot(t.n, s.n) > 1 - tolerance('parallel') && Math.abs(dot(s.n, t.p) - c) <= eps()
  const rest = after.map((t, j) => ({ t, j })).filter(({ t }) => on(t))
  if (rest.length > 0) return rest.sort((a, b) => b.t.L - a.t.L)[0]!.j
  // The sides the cut made: on no side of the room before.
  const made = after.map((t, j) => ({ t, j })).filter(({ t }) => !before.some((b) => dot(t.n, b.n) > 1 - tolerance('parallel') && Math.abs(dot(b.n, t.p) - dot(b.n, b.p)) <= eps()))
  const near = made.filter(({ t }) => dot(t.n, s.n) > Math.SQRT1_2).sort((a, b) => dot(b.t.n, s.n) - dot(a.t.n, s.n) || b.t.L - a.t.L)
  return near.length > 0 ? near[0]!.j : null
}

/**
 * An opening's side word (`east`, `east.2`) on the room cut: the same side as cut, or the side
 * the cut made in its place. Null when the side is cut away with none in its place; a word that
 * names no one side is left as written, for the line to be refused as any other is.
 */
export function cutSide(before: readonly P[], after: readonly P[], word: string): string | null {
  const [side, ks] = word.split('.', 2) as [string, string | undefined]
  const sides = sidesOf(before)
  const hits = Object.hasOwn(COMPASS_WORDS, side) ? facing(sides, side) : []
  const k = ks === undefined ? (hits.length === 1 ? 1 : null) : Number(ks)
  if (k === null || !Number.isInteger(k) || k < 1 || k > hits.length) return word
  const cut = sidesOf(after)
  const j = sideAfter(sides, cut, hits[k - 1]!)
  return j === null ? null : sideWord(cut, j)
}

/** Every side word (no `.k`) a wall line's or open side's word names on the room cut; empty when they are all cut away. */
export function cutSides(before: readonly P[], after: readonly P[], word: string): string[] {
  if (!Object.hasOwn(COMPASS_WORDS, word)) return [word]
  const sides = sidesOf(before)
  const cut = sidesOf(after)
  const words = facing(sides, word).flatMap((i) => {
    const j = sideAfter(sides, cut, i)
    return j === null ? [] : [compassOf(cut[j]!.n)]
  })
  return [...new Set(words)]
}

const COMPASS_WORDS: Readonly<Record<string, true>> = { north: true, south: true, east: true, west: true, ne: true, nw: true, se: true, sw: true }

/** The answer's lines for the units repeated along a path: each placement's rooms and inside area, and which were cut. */
export function repeatsAnswer(repeats: readonly AlongRepeat[]): string[] {
  const lines: string[] = []
  for (const r of repeats) {
    lines.push(english(said('rooms.repeatAlong.answer', { line: r.line, path: r.path, count: r.placements.length, unit: r.unit, floor: r.floor })))
    for (const p of r.placements) {
      const how: Said = said(p.cut ? 'rooms.repeatAlong.answer.cut' : 'rooms.repeatAlong.answer.whole')
      lines.push(`  ${english(said(p.flat ? 'rooms.repeatAlong.answer.flat' : 'rooms.repeatAlong.answer.one', { label: p.label, rooms: p.rooms.length, area: num(f2(p.area)), how }))}`)
    }
  }
  return lines
}
