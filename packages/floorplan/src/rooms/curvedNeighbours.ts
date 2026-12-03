/**
 * WRT-116: a room that meets a curved room where that room's side curves.
 *
 * Rooms text works out the wall between two rooms where their sides run together, a wall apart.
 * A curved room's side is traced by short pieces at fixed turns (`curves.ts`), so a room whose
 * straight side stands against the curve (east of a `circle`, beside a rounded corner past its
 * straight stretch, against a bowed side) meets a few pieces at a slant, and the walls worked out
 * there cross or leave slivers no room holds. Two rooms on one curve (a band round a round room,
 * `wraps`, `follows`) meet piece by piece on circles of one centre, and a room along the curved
 * room's straight stretch meets a straight side: those are written as before.
 *
 * `curveTouches` finds each pair that meets so: a piece of one room's curve that faces the
 * other's side at a slant, within the widest wall of it and along it, on no circle of the piece's
 * centre, unless a third room fills the floor along that side where the curve stands off further
 * than a wall (a foyer wrapping a hall, cut by the stage behind it). With
 * it come where they meet, the curved room's straight stretch facing the other room (where to
 * place it instead), and the other room's polygon with `follows` on the edge beside the curve,
 * which makes the two share the curved wall.
 *
 * Pure: outlines in, the places they meet out.
 */
import { tolerance } from '../geometry/tolerances'
import { curveOfPiece, type CurveCircle } from './curves'
import { metres } from './words'

type P = readonly [number, number]

/** What `curveTouches` reads of a room as the writer placed it. */
export interface CurveRoom {
  readonly id: string
  readonly line: number
  readonly poly: readonly P[]
  readonly curves?: readonly CurveCircle[] | undefined
}

/** A room meeting a curved room's curve with a side that is not on it. */
export interface CurveTouch {
  readonly curved: CurveRoom
  readonly other: CurveRoom
  /** The middle of the piece of the curve that meets it. */
  readonly at: P
  /** The curved room's straight side facing the other room there, or null when it has none. */
  readonly stretch: { readonly from: P; readonly to: P; readonly length: number } | null
  /** The other room's points with `follows <curved>` on the edge beside the curve, or null when its own outline is curved. */
  readonly follows: string | null
}

interface Side {
  readonly p: P
  readonly q: P
  readonly u: P
  /** Outward from the room. */
  readonly n: P
  readonly L: number
  readonly curve: CurveCircle | null
  readonly k: number
}

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
const cross = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0]
const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1])

function signedArea(pts: readonly P[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) s += cross(pts[i]!, pts[(i + 1) % pts.length]!)
  return s / 2
}

/** A room's sides counter-clockwise, each with its outward direction and the circle it is a piece of. */
function sidesOf(room: CurveRoom): Side[] {
  const poly = signedArea(room.poly) < 0 ? [...room.poly].reverse() : room.poly
  const out: Side[] = []
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k]!
    const q = poly[(k + 1) % poly.length]!
    const L = dist(p, q)
    if (L < tolerance('noLength')) continue
    const u: P = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]
    out.push({ p, q, u, n: [u[1], -u[0]], L, curve: curveOfPiece(room.curves, p, q), k })
  }
  return out
}

/** How far a room's side and a curve stand apart: one wall at most (`reach`), and the half outside wall a room's corner takes at each end of a straight stretch (`clear`). */
export interface CurveGap {
  readonly reach: number
  readonly clear: number
}

const middle = (f: Side): P => [(f.p[0] + f.q[0]) / 2, (f.p[1] + f.q[1]) / 2]

/** How far the middle of piece `f` stands out from side `e`, and along it from its start. */
function across(f: Side, e: Side): { d: number; s: number } {
  const m = middle(f)
  return { d: dot(sub(m, e.p), e.n), s: dot(sub(m, e.p), e.u) }
}

/** Whether piece `f` faces side `e` (turned from it less than it faces it) at a slant, one wall off it, along it. */
function touches(f: Side, e: Side, reach: number): boolean {
  if (-dot(f.n, e.n) <= Math.abs(cross(f.n, e.n)) || Math.abs(cross(f.u, e.u)) <= tolerance('noTurn')) return false
  const { d, s } = across(f, e)
  return d > 0 && d <= reach && s > tolerance('noLength') && s < e.L - tolerance('noLength')
}

function inside(poly: readonly P[], pt: P): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!
    const b = poly[j]!
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < a[0] + ((pt[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) hit = !hit
  }
  return hit
}

/**
 * Whether piece `f`, facing side `e` along it further off than one wall, has a room of `rooms`
 * on the floor between them: a third room that fills what the curve leaves (a foyer round a hall).
 */
function filled(f: Side, e: Side, reach: number, rooms: readonly CurveRoom[]): boolean {
  if (dot(f.n, e.n) >= 0) return false
  const { d, s } = across(f, e)
  if (d <= reach || s <= tolerance('noLength') || s >= e.L - tolerance('noLength')) return false
  const m = middle(f)
  const gap: P = [m[0] - (e.n[0] * d) / 2, m[1] - (e.n[1] * d) / 2]
  return rooms.some((r) => inside(r.poly, gap))
}

/** The curved room's straight side facing side `e` of the other room within `reach`, nearest `at`, less `clear` at each end. */
function stretchFacing(sides: readonly Side[], e: Side, at: P, gap: CurveGap): CurveTouch['stretch'] {
  let best: { side: Side; d: number } | null = null
  for (const g of sides) {
    if (g.curve !== null || dot(g.n, e.n) >= 0 || Math.abs(cross(g.u, e.u)) > tolerance('noTurn')) continue
    const across = dot(sub(g.p, e.p), e.n)
    if (across <= 0 || across > gap.reach) continue
    const d = Math.min(dist(g.p, at), dist(g.q, at))
    if (best === null || d < best.d) best = { side: g, d }
  }
  // Clear of the curve at each end by what a room's corner there takes.
  if (best === null || best.side.L <= 2 * gap.clear) return null
  const { p, u, L } = best.side
  return { from: [p[0] + u[0] * gap.clear, p[1] + u[1] * gap.clear], to: [p[0] + u[0] * (L - gap.clear), p[1] + u[1] * (L - gap.clear)], length: L - 2 * gap.clear }
}

const pointWord = (p: P): string => `${metres(p[0])},${metres(p[1])}`

/** The room's points from the start of side `e`, `follows <curved>` written between its two ends. */
function followsWords(room: CurveRoom, e: Side, curved: string): string | null {
  if ((room.curves?.length ?? 0) > 0) return null
  const poly = signedArea(room.poly) < 0 ? [...room.poly].reverse() : [...room.poly]
  const n = poly.length
  const rest = Array.from({ length: n - 1 }, (_, i) => poly[(e.k + 1 + i) % n]!)
  return [pointWord(poly[e.k]!), 'follows', curved, ...rest.map(pointWord)].join(' ')
}

/**
 * Where a piece of `curved`'s curve touches a side of `other` most nearly, on a side along which
 * no third room fills the floor where the curve stands off further than a wall; or null.
 */
function touchOf(curved: CurveRoom, own: readonly Side[], other: CurveRoom, theirs: readonly Side[], gap: CurveGap, rooms: readonly CurveRoom[]): CurveTouch | null {
  const same = (a: CurveCircle, b: CurveCircle): boolean => dist(a.c, b.c) <= tolerance('joint') * Math.max(1, a.r)
  // A curve the other room follows on a circle of its centre is shared.
  const pieces = own.filter((f) => f.curve !== null && !theirs.some((x) => x.curve !== null && same(x.curve, f.curve!)))
  let best: { at: P; e: Side; d: number } | null = null
  for (const e of theirs) {
    const near = pieces.filter((f) => touches(f, e, gap.reach))
    if (near.length === 0 || pieces.some((f) => filled(f, e, gap.reach, rooms))) continue
    for (const f of near) {
      const { d } = across(f, e)
      if (best === null || d < best.d) best = { at: middle(f), e, d }
    }
  }
  if (best === null) return null
  return { curved, other, at: best.at, stretch: stretchFacing(own, best.e, best.at, gap), follows: followsWords(other, best.e, curved.id) }
}

/** Each pair of rooms where one meets the other's curve with a side not on it, once a pair. */
export function curveTouches(rooms: readonly CurveRoom[], gap: CurveGap): CurveTouch[] {
  const sides = rooms.map(sidesOf)
  const curved = rooms.map((r) => (r.curves?.length ?? 0) > 0)
  const found: CurveTouch[] = []
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (!curved[i] && !curved[j]) continue
      const others = rooms.filter((_, k) => k !== i && k !== j)
      const touch = (curved[i] ? touchOf(rooms[i]!, sides[i]!, rooms[j]!, sides[j]!, gap, others) : null) ?? (curved[j] ? touchOf(rooms[j]!, sides[j]!, rooms[i]!, sides[i]!, gap, others) : null)
      if (touch !== null) found.push(touch)
    }
  }
  return found
}
