/**
 * Ellipse and free-curve walls (ARE-133, C37).
 *
 * A wall may be part of an ellipse (`ellipse`), a smooth curve through points (`spline`) or a CAD
 * polyline of straight and arc pieces (`polyline`). The rest of the geometry knows two kinds of
 * wall, straight and circular (C21), so here each such wall is followed by a chain of those:
 *
 * - a polyline's pieces are its own, an arc for a bulge and a straight wall for none;
 * - an ellipse and a smooth curve are followed by biarcs, two tangent arcs between two points of
 *   the curve that leave the first along the curve's direction there and reach the second along
 *   its direction there. A stretch whose biarc stands more than `freeCurveFit` off the curve is
 *   halved and fitted again. Each arc meets the next one without a kink, so the chain is smooth
 *   and its faces are too, and an oval room measures within a few hundredths of a percent of its
 *   true area.
 *
 * The smooth curve is a centripetal Catmull-Rom curve: it passes through every point, never loops
 * or turns back between two of them, and is smooth all round when the wall's ends are one point.
 *
 * `expandFreeCurves` puts the chains in the plan as the reader's walls: the wall `w` becomes
 * `w.1`, `w.2`, ... from its start, each with every field the wall states but its curve (its other
 * tool's identity on the first only, and a sloping top shared out along it), and every room
 * boundary or hole that lists `w` lists them instead, in the order the room goes round; an opening
 * on `w` moves to the piece its offset falls in, and runs on along the smooth chain from there
 * (VEW-77); a finished face of `w` is a finished face of each piece. A wall that cannot be
 * followed is left as its straight chord, and says why (`wall/curve-…`). Opening patterns are
 * expanded after this, on the pieces.
 *
 * Pure, and never throws.
 */

import type { FloorPlan, Opening, Room, Wall } from './plan'
import type { Issue } from './validate'
import type { Vec2 } from './vec2'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import { english, name, num, said, type Said, type Value } from '../messages/say'
import { pointSaid, withSaid } from './issueWords'
import { ID_MAX } from '../types/planText'

/** One piece of a followed curve: straight when `sweep` is 0, else an arc round `centre`. */
export interface CurvePiece {
  readonly start: Vec2
  readonly end: Vec2
  /** Radians, counter-clockwise positive; 0 for a straight piece. */
  readonly sweep: number
  /** The arc's centre; null for a straight piece. */
  readonly centre: Vec2 | null
  /** The arc's radius; Infinity for a straight piece. */
  readonly radius: number
  /** Along the piece, in metres. */
  readonly length: number
}

/** What following one wall's curve gives: its pieces, or why it cannot be followed. */
export type FollowedCurve =
  | { readonly pieces: readonly CurvePiece[]; readonly fault: null }
  | { readonly pieces: null; readonly fault: { readonly code: CurveFaultCode; readonly said: Said } }

export type CurveFaultCode = 'wall/curve-ends-apart' | 'wall/curve-too-tight' | 'wall/curve-not-drawn'

/** What expanding a plan's free-curve walls gives. */
export interface CurveExpansion {
  readonly plan: FloorPlan
  readonly issues: readonly Issue[]
  /** The ids of each followed wall's pieces, by the wall's id, from its start. */
  readonly pieces: ReadonlyMap<string, readonly string[]>
}

/** Whether a wall is an ellipse, a smooth curve or a polyline (C37). */
export function isFreeCurve(wall: Wall): boolean {
  return wall.ellipse !== undefined || wall.spline !== undefined || wall.polyline !== undefined
}

/** Whether a plan has any wall `expandFreeCurves` follows. */
export function hasFreeCurves(plan: FloorPlan): boolean {
  return plan.walls.some(isFreeCurve)
}

const followed = new WeakMap<object, FollowedCurve>()

/**
 * The chain of arcs and straight pieces a free-curve wall is followed by, from its start to its
 * end, or why it cannot be. A wall that is no free curve gives no pieces and no fault.
 */
export function followCurve(wall: Wall): FollowedCurve {
  const known = followed.get(wall)
  if (known !== undefined) return known
  const result = workOut(wall)
  followed.set(wall, result)
  return result
}

function workOut(wall: Wall): FollowedCurve {
  const out = wall.ellipse !== undefined ? ellipsePieces(wall) : wall.spline !== undefined ? splinePieces(wall) : wall.polyline !== undefined ? polylinePieces(wall) : { pieces: [] as CurvePiece[], fault: null }
  if (out.fault !== null) return out
  const pieces = out.pieces
  if (pieces.length > limit('freeCurvePiecesMost')) return fault('wall/curve-not-drawn', said('issue.wall/curve-not-drawn.many', { wall: name(wall.id), most: num(String(limit('freeCurvePiecesMost'))) }))
  // Its inside face needs a curve to follow: no arc tighter than half the wall's thickness.
  const half = wall.virtual === true ? 0 : wall.thickness / 2
  const tightest = pieces.reduce<CurvePiece | null>((best, p) => (p.centre !== null && (best === null || p.radius < best.radius) ? p : best), null)
  if (tightest !== null && tightest.radius <= half) {
    const middle = pointOn(tightest, tightest.length / 2)
    return fault('wall/curve-too-tight', said('issue.wall/curve-too-tight', { wall: name(wall.id), radius: m3(tightest.radius), at: at(middle), thickness: m3(wall.thickness), half: m3(half) }))
  }
  return { pieces, fault: null }
}

const fault = (code: CurveFaultCode, sentence: Said): FollowedCurve => ({ pieces: null, fault: { code, said: sentence } })

// ── The curves ────────────────────────────────────────────────────────────────────────────────

/** A point of a curve and the unit direction it runs in there. */
interface Station {
  readonly p: Vec2
  readonly t: Vec2
}

/** A stretch of curve, by a parameter from 0 to 1. Null where it has no direction. */
type Stretch = (u: number) => Station | null

const DEG = Math.PI / 180

function ellipsePieces(wall: Wall): { pieces: CurvePiece[]; fault: null } | FollowedCurve {
  const e = wall.ellipse!
  const [a, b] = e.radii
  const phi = (e.turn ?? 0) * DEG
  const e1 = { x: Math.cos(phi), y: Math.sin(phi) }
  const e2 = { x: -Math.sin(phi), y: Math.cos(phi) }
  const c = { x: e.centre[0], y: e.centre[1] }
  const point = (t: number): Vec2 => ({ x: c.x + a * Math.cos(t) * e1.x + b * Math.sin(t) * e2.x, y: c.y + a * Math.cos(t) * e1.y + b * Math.sin(t) * e2.y })
  const from = e.from * DEG
  const to = e.to * DEG
  const sign = to > from ? 1 : -1
  const direction = (t: number): Vec2 => unit({ x: sign * (-a * Math.sin(t) * e1.x + b * Math.cos(t) * e2.x), y: sign * (-a * Math.sin(t) * e1.y + b * Math.cos(t) * e2.y) })

  // Its ends must be where its angles put them.
  const meantStart = point(from)
  const meantEnd = point(to)
  const startOff = distance(meantStart, fromPair(wall.start))
  const endOff = distance(meantEnd, fromPair(wall.end))
  if (startOff > tolerance('arcEnds') || endOff > tolerance('arcEnds')) {
    return fault('wall/curve-ends-apart',
      said('issue.wall/curve-ends-apart', { wall: name(wall.id), from: deg(e.from), to: deg(e.to), start: at(meantStart), end: at(meantEnd), apart: m3(Math.max(startOff, endOff)) })
    )
  }
  // A quarter of a turn at most to each first stretch, so no biarc is asked to follow a long bend.
  const quarters = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2) - tolerance('sameAngle')))
  const stretches: Stretch[] = []
  for (let k = 0; k < quarters; k++) {
    const t0 = from + ((to - from) * k) / quarters
    const t1 = from + ((to - from) * (k + 1)) / quarters
    stretches.push((u) => {
      const t = t0 + (t1 - t0) * u
      return { p: point(t), t: direction(t) }
    })
  }
  const pieces = fitStretches(stretches, fromPair(wall.start), fromPair(wall.end))
  return pieces === null ? tooMany(wall) : { pieces, fault: null }
}

function splinePieces(wall: Wall): { pieces: CurvePiece[]; fault: null } | FollowedCurve {
  const start = fromPair(wall.start)
  const end = fromPair(wall.end)
  const closed = distance(start, end) <= tolerance('arcEnds')
  const knots = [start, ...wall.spline!.through.map(fromPair), ...(closed ? [] : [end])]
  // Two points in one place give the curve no direction between them.
  const n = knots.length
  const segments = closed ? n : n - 1
  if (closed && n < 3) return fault('wall/curve-not-drawn', said('issue.wall/curve-not-drawn.closedFew', { wall: name(wall.id) }))
  for (let i = 0; i < segments; i++) {
    const p = knots[i]!
    const q = knots[(i + 1) % n]!
    if (distance(p, q) <= tolerance('arcEnds')) return fault('wall/curve-not-drawn', said('issue.wall/curve-not-drawn.together', { wall: name(wall.id), at: at(p) }))
  }
  const knot = (i: number): Vec2 => {
    if (closed) return knots[((i % n) + n) % n]!
    if (i < 0) return mirror(knots[0]!, knots[1]!)
    if (i >= n) return mirror(knots[n - 1]!, knots[n - 2]!)
    return knots[i]!
  }
  const stretches: Stretch[] = []
  for (let i = 0; i < segments; i++) stretches.push(catmullRom(knot(i - 1), knot(i), knot(i + 1), knot(i + 2)))
  const pieces = fitStretches(stretches, start, end)
  return pieces === null ? tooMany(wall) : { pieces, fault: null }
}

/** The point `p` seen through `q`: a phantom knot beyond an open curve's end. */
const mirror = (p: Vec2, q: Vec2): Vec2 => ({ x: 2 * p.x - q.x, y: 2 * p.y - q.y })

/**
 * The centripetal Catmull-Rom curve from `p1` to `p2` with neighbours `p0` and `p3`, written as a
 * cubic from 0 to 1 with the tangents at its ends that the centripetal knots give.
 */
function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2): Stretch {
  const d0 = Math.sqrt(distance(p0, p1))
  const d1 = Math.sqrt(distance(p1, p2))
  const d2 = Math.sqrt(distance(p2, p3))
  const chord = { x: p2.x - p1.x, y: p2.y - p1.y }
  const m1 = {
    x: chord.x + d1 * ((p1.x - p0.x) / d0 - (p2.x - p0.x) / (d0 + d1)),
    y: chord.y + d1 * ((p1.y - p0.y) / d0 - (p2.y - p0.y) / (d0 + d1)),
  }
  const m2 = {
    x: chord.x + d1 * ((p3.x - p2.x) / d2 - (p3.x - p1.x) / (d1 + d2)),
    y: chord.y + d1 * ((p3.y - p2.y) / d2 - (p3.y - p1.y) / (d1 + d2)),
  }
  return (u) => {
    const u2 = u * u
    const u3 = u2 * u
    const h00 = 2 * u3 - 3 * u2 + 1
    const h10 = u3 - 2 * u2 + u
    const h01 = -2 * u3 + 3 * u2
    const h11 = u3 - u2
    const g00 = 6 * u2 - 6 * u
    const g10 = 3 * u2 - 4 * u + 1
    const g01 = -6 * u2 + 6 * u
    const g11 = 3 * u2 - 2 * u
    const p = { x: h00 * p1.x + h10 * m1.x + h01 * p2.x + h11 * m2.x, y: h00 * p1.y + h10 * m1.y + h01 * p2.y + h11 * m2.y }
    const d = { x: g00 * p1.x + g10 * m1.x + g01 * p2.x + g11 * m2.x, y: g00 * p1.y + g10 * m1.y + g01 * p2.y + g11 * m2.y }
    const size = Math.hypot(d.x, d.y)
    if (!(size > tolerance('noLength'))) return null
    return { p, t: { x: d.x / size, y: d.y / size } }
  }
}

function polylinePieces(wall: Wall): { pieces: CurvePiece[]; fault: null } | FollowedCurve {
  const { through, bulges } = wall.polyline!
  const knots = [fromPair(wall.start), ...through.map(fromPair), fromPair(wall.end)]
  const pieces: CurvePiece[] = []
  for (let i = 0; i + 1 < knots.length; i++) {
    const p = knots[i]!
    const q = knots[i + 1]!
    if (distance(p, q) <= tolerance('arcEnds')) return fault('wall/curve-not-drawn', said('issue.wall/curve-not-drawn.together', { wall: name(wall.id), at: at(p) }))
    pieces.push(pieceByChord(p, q, 4 * Math.atan(bulges[i] ?? 0)))
  }
  return { pieces, fault: null }
}

const tooMany = (wall: Wall): FollowedCurve => fault('wall/curve-not-drawn', said('issue.wall/curve-not-drawn.many', { wall: name(wall.id), most: num(String(limit('freeCurvePiecesMost'))) }))

// ── Biarcs ────────────────────────────────────────────────────────────────────────────────────

/** How many points of a stretch a biarc is checked against, between its ends. */
const CHECKS = 8
/** How many times a stretch is halved at most. */
const HALVINGS = 12

/**
 * The stretches followed by biarcs, in order, the first piece starting at `start` and the last
 * ending at `end` exactly (the curve's own ends, where the arithmetic would leave them a hair
 * off), or null when it would take more than `freeCurvePiecesMost` pieces.
 */
function fitStretches(stretches: readonly Stretch[], start: Vec2, end: Vec2): CurvePiece[] | null {
  const out: CurvePiece[] = []
  for (const stretch of stretches) if (!fit(stretch, 0, 1, HALVINGS, out)) return null
  if (out.length === 0) return null
  // The pieces meet end to start; the chain's own ends are the wall's.
  out[0] = pieceByChord(start, out[0]!.end, out[0]!.sweep)
  out[out.length - 1] = pieceByChord(out.at(-1)!.start, end, out.at(-1)!.sweep)
  return out
}

function fit(stretch: Stretch, u0: number, u1: number, halvings: number, out: CurvePiece[]): boolean {
  if (out.length > limit('freeCurvePiecesMost')) return false
  const a = stretch(u0)
  const b = stretch(u1)
  if (a === null || b === null) return false
  const pair = biarc(a, b)
  if (pair !== null && offBy(pair, stretch, u0, u1) <= tolerance('freeCurveFit')) {
    for (const piece of pair) if (piece.length > tolerance('noLength')) out.push(piece)
    return true
  }
  if (halvings === 0) return false
  const mid = (u0 + u1) / 2
  return fit(stretch, u0, mid, halvings - 1, out) && fit(stretch, mid, u1, halvings - 1, out)
}

/**
 * The two tangent arcs from `a` to `b`, leaving `a` along its direction and reaching `b` along
 * its own, meeting where each has run as far from its end's tangent point (the equal-distance
 * biarc). Null where none can be found, for the stretch to be halved.
 */
function biarc(a: Station, b: Station): [CurvePiece, CurvePiece] | null {
  const v = { x: b.p.x - a.p.x, y: b.p.y - a.p.y }
  const vv = v.x * v.x + v.y * v.y
  if (!(vv > tolerance('noLength'))) return null
  const t = { x: a.t.x + b.t.x, y: a.t.y + b.t.y }
  const vt = v.x * t.x + v.y * t.y
  const across = 2 * (1 - (a.t.x * b.t.x + a.t.y * b.t.y))
  let d: number
  if (across <= tolerance('sameAngle')) {
    // Both ends run the same way: the joint is halfway, unless the chord crosses that way square.
    const along = v.x * b.t.x + v.y * b.t.y
    if (Math.abs(along) <= tolerance('noLength')) return null
    d = vv / (4 * along)
  } else {
    d = (-vt + Math.sqrt(vt * vt + across * vv)) / across
  }
  if (!(d > 0) || !Number.isFinite(d)) return null
  const joint = {
    x: (a.p.x + d * a.t.x + b.p.x - d * b.t.x) / 2,
    y: (a.p.y + d * a.t.y + b.p.y - d * b.t.y) / 2,
  }
  // The first arc's turn is twice the angle from its start's direction to its chord; the second's
  // twice the angle from its chord to its end's direction.
  const c1 = { x: joint.x - a.p.x, y: joint.y - a.p.y }
  const c2 = { x: b.p.x - joint.x, y: b.p.y - joint.y }
  const sweep1 = 2 * Math.atan2(cross(a.t, c1), dot(a.t, c1))
  const sweep2 = 2 * Math.atan2(cross(c2, b.t), dot(c2, b.t))
  return [pieceByChord(a.p, joint, sweep1), pieceByChord(joint, b.p, sweep2)]
}

/** The piece from `p` to `q` turning `sweep` radians: its centre lies to the left for a positive turn. */
function pieceByChord(p: Vec2, q: Vec2, sweep: number): CurvePiece {
  const L = distance(p, q)
  if (Math.abs(sweep) <= tolerance('sameAngle') || !(L > 0)) return { start: p, end: q, sweep: 0, centre: null, radius: Infinity, length: L }
  const half = sweep / 2
  const h = L / 2 / Math.tan(half)
  const centre = { x: (p.x + q.x) / 2 - ((q.y - p.y) / L) * h, y: (p.y + q.y) / 2 + ((q.x - p.x) / L) * h }
  const radius = L / 2 / Math.abs(Math.sin(half))
  return { start: p, end: q, sweep, centre, radius, length: radius * Math.abs(sweep) }
}

/** The furthest the stretch's checked points stand off the pieces. */
function offBy(pieces: readonly CurvePiece[], stretch: Stretch, u0: number, u1: number): number {
  let most = 0
  for (let k = 1; k <= CHECKS; k++) {
    const s = stretch(u0 + ((u1 - u0) * k) / (CHECKS + 1))
    if (s === null) return Infinity
    most = Math.max(most, Math.min(...pieces.map((piece) => offPiece(piece, s.p))))
  }
  return most
}

/** How far `p` lies from a piece. */
function offPiece(piece: CurvePiece, p: Vec2): number {
  if (piece.centre === null) {
    const d = { x: piece.end.x - piece.start.x, y: piece.end.y - piece.start.y }
    const k = Math.max(0, Math.min(1, ((p.x - piece.start.x) * d.x + (p.y - piece.start.y) * d.y) / (d.x * d.x + d.y * d.y)))
    return Math.hypot(p.x - piece.start.x - k * d.x, p.y - piece.start.y - k * d.y)
  }
  const c = piece.centre
  const startAngle = Math.atan2(piece.start.y - c.y, piece.start.x - c.x)
  const angle = Math.atan2(p.y - c.y, p.x - c.x)
  const turn = 2 * Math.PI
  const turned = ((((angle - startAngle) * Math.sign(piece.sweep)) % turn) + turn) % turn
  if (turned <= Math.abs(piece.sweep)) return Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - piece.radius)
  return Math.min(distance(p, piece.start), distance(p, piece.end))
}

/** The point `s` metres along a piece from its start. */
export function pointOn(piece: CurvePiece, s: number): Vec2 {
  if (piece.centre === null) {
    const k = piece.length > 0 ? s / piece.length : 0
    return { x: piece.start.x + (piece.end.x - piece.start.x) * k, y: piece.start.y + (piece.end.y - piece.start.y) * k }
  }
  const c = piece.centre
  const angle = Math.atan2(piece.start.y - c.y, piece.start.x - c.x) + (Math.sign(piece.sweep) * s) / piece.radius
  return { x: c.x + piece.radius * Math.cos(angle), y: c.y + piece.radius * Math.sin(angle) }
}

// ── The plan ──────────────────────────────────────────────────────────────────────────────────

/**
 * The plan with every free-curve wall followed by its pieces, and what could not be followed.
 * A plan with none is given back as it is. See the module's header for the rules.
 */
export function expandFreeCurves(plan: FloorPlan): CurveExpansion {
  if (!hasFreeCurves(plan)) return { plan, issues: [], pieces: new Map() }
  const issues: Issue[] = []
  const pieces = new Map<string, string[]>()
  const taken = new Set<string>()
  for (const list of [plan.walls, plan.rooms, plan.openings, plan.items ?? [], plan.stairs ?? []]) for (const part of list) taken.add(part.id)

  const walls: Wall[] = []
  const chains = new Map<string, { readonly walls: readonly Wall[]; readonly starts: readonly number[] }>()
  for (const wall of plan.walls) {
    if (!isFreeCurve(wall)) {
      walls.push(wall)
      continue
    }
    const followed = followCurve(wall)
    const straight = asStraight(wall)
    if (followed.fault !== null) {
      issues.push(problem(wall, followed.fault.code, followed.fault.said))
      walls.push(straight)
      continue
    }
    const ids = followed.pieces.map((_, k) => `${wall.id}.${k + 1}`)
    const clash = ids.find((id) => taken.has(id) || id.length > ID_MAX)
    if (clash !== undefined) {
      const key = clash.length > ID_MAX ? 'issue.wall/curve-not-drawn.idLong' : 'issue.wall/curve-not-drawn.idTaken'
      issues.push(problem(wall, 'wall/curve-not-drawn', said(key, { wall: name(wall.id), id: name(clash) })))
      walls.push(straight)
      continue
    }
    const chain = piecesAsWalls(straight, followed.pieces, ids, wall)
    for (const id of ids) taken.add(id)
    walls.push(...chain.walls)
    chains.set(wall.id, chain)
    pieces.set(wall.id, ids)
  }
  if (chains.size === 0) return { plan: { ...plan, walls }, issues, pieces }

  const byId = new Map(plan.walls.map((w) => [w.id, w]))
  const rooms = plan.rooms.map((room) => roomOnPieces(room, chains, byId))
  const openings = plan.openings.map((opening) => openingOnPieces(opening, chains))
  return { plan: { ...plan, walls, rooms, openings }, issues, pieces }
}

/** The wall without its free curve: its straight chord, what a reader sees where it cannot be followed. */
function asStraight(wall: Wall): Wall {
  const { ellipse: _e, spline: _s, polyline: _p, ...rest } = wall
  void _e
  void _s
  void _p
  return rest as Wall
}

function piecesAsWalls(wall: Wall, pieces: readonly CurvePiece[], ids: readonly string[], source: Wall): { walls: Wall[]; starts: number[] } {
  const { identity, heightEnd, ...rest } = wall
  const total = pieces.reduce((sum, p) => sum + p.length, 0)
  const shape = {
    kind: source.ellipse !== undefined ? 'ellipse' : source.spline !== undefined ? 'spline' : 'polyline',
    ...(source.ellipse !== undefined && { ellipse: source.ellipse }),
    from: toPair(pieces[0]!.start),
    to: toPair(pieces[pieces.length - 1]!.end),
    length: total
  }
  const starts: number[] = []
  let s = 0
  const walls = pieces.map((piece, k) => {
    starts.push(s)
    const out: Record<string, unknown> = { ...rest, id: ids[k]!, start: toPair(piece.start), end: toPair(piece.end), curveOf: wall.id, curveShape: shape }
    if (piece.centre !== null) out['arc'] = { centre: toPair(piece.centre), sweep: piece.sweep / DEG }
    if (k === 0 && identity !== undefined) out['identity'] = identity
    if (heightEnd !== undefined && total > 0) {
      out['height'] = wall.height + ((heightEnd - wall.height) * s) / total
      out['heightEnd'] = wall.height + ((heightEnd - wall.height) * (s + piece.length)) / total
    }
    s += piece.length
    return out as Wall
  })
  return { walls, starts }
}

/** The room with each followed wall in its lists replaced by its pieces, in the order it goes round. */
function roomOnPieces(room: Room, chains: ReadonlyMap<string, { readonly walls: readonly Wall[] }>, byId: ReadonlyMap<string, Wall>): Room {
  const listed = [room.boundary, ...(room.holes ?? [])]
  if (!listed.some((list) => list.some((id) => chains.has(id))) && !(room.finishes?.faces ?? []).some((f) => chains.has(f.wall)) && !(room.finishes?.bands ?? []).some((b) => b.wall !== undefined && chains.has(b.wall))) return room
  const ring = (list: readonly string[]): string[] =>
    list.flatMap((id, i) => {
      const chain = chains.get(id)
      if (chain === undefined) return [id]
      const ids = chain.walls.map((w) => w.id)
      return reversedIn(list, i, chain.walls, byId) ? ids.reverse() : ids
    })
  const out: Record<string, unknown> = { ...room, boundary: ring(room.boundary) }
  if (room.holes !== undefined) out['holes'] = room.holes.map((hole) => ring(hole))
  const finishes = room.finishes
  if (finishes !== undefined && (finishes.faces !== undefined || finishes.bands !== undefined)) {
    const each = <T extends { readonly wall?: string | undefined }>(list: readonly T[] | undefined): T[] | undefined =>
      list?.flatMap((f) => {
        const chain = f.wall === undefined ? undefined : chains.get(f.wall)
        return chain === undefined ? [f] : chain.walls.map((w) => ({ ...f, wall: w.id }))
      })
    out['finishes'] = { ...finishes, ...(finishes.faces !== undefined ? { faces: each(finishes.faces) } : {}), ...(finishes.bands !== undefined ? { bands: each(finishes.bands) } : {}) }
  }
  return out as Room
}

/**
 * Whether the pieces of the wall listed `i`-th go round the room from its end to its start: from
 * the walls either side of it, which end meets which. Where both ways fit as well (a wall that
 * closes on itself, or two walls that meet at both ends), either is one ring, and the room works
 * out which way it turns itself.
 */
function reversedIn(list: readonly string[], i: number, pieces: readonly Wall[], byId: ReadonlyMap<string, Wall>): boolean {
  const first = fromPair(pieces[0]!.start)
  const last = fromPair(pieces.at(-1)!.end)
  const n = list.length
  if (n === 1) return false
  const prev = byId.get(list[(i + n - 1) % n]!)
  const next = byId.get(list[(i + 1) % n]!)
  if (prev === undefined || next === undefined) return false
  const forward = nearChord(first, prev) + nearChord(last, next)
  const backward = nearChord(last, prev) + nearChord(first, next)
  return backward < forward
}

/** How far a point lies from a wall's chord, its stated start to its stated end. */
function nearChord(p: Vec2, wall: Wall): number {
  return offPiece(pieceByChord(fromPair(wall.start), fromPair(wall.end), 0), p)
}

/** The opening on the piece its offset falls in, its offset from that piece's start. */
function openingOnPieces(opening: Opening, chains: ReadonlyMap<string, { readonly walls: readonly Wall[]; readonly starts: readonly number[] }>): Opening {
  const chain = chains.get(opening.wall)
  if (chain === undefined) return opening
  let k = 0
  while (k + 1 < chain.starts.length && chain.starts[k + 1]! <= opening.offset + tolerance('lengthEqual')) k++
  return { ...opening, wall: chain.walls[k]!.id, offset: Math.max(0, opening.offset - chain.starts[k]!) }
}

function problem(wall: Wall, code: string, sentence: Said): Issue {
  return withSaid({ entity: 'wall', id: wall.id, code, message: english(sentence), severity: 'error' }, sentence)
}

// ── Small helpers ─────────────────────────────────────────────────────────────────────────────

const fromPair = (p: readonly [number, number]): Vec2 => ({ x: p[0], y: p[1] })
const toPair = (p: Vec2): [number, number] => [p.x, p.y]
const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x
const unit = (v: Vec2): Vec2 => {
  const size = Math.hypot(v.x, v.y)
  return size > 0 ? { x: v.x / size, y: v.y / size } : v
}
const m3 = (value: number): Value => num(metresText(value, 3))
const at = (p: Vec2): Said => pointSaid(metresText(p.x, 3), metresText(p.y, 3))
const deg = (value: number): Value => num(String(Math.round(value * 10) / 10))
