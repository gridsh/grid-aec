/**
 * A stair's plan symbol, as an architect draws it (SHT-11, lab DR-5), from the stair the plan
 * states (`planStairs`, LVL-3).
 *
 * On the floor a stair rises from, the plan is cut `planCutHeight` above the floor. Up to where
 * the flight reaches that height the stair is seen from above: its outline, a line at every
 * riser and the walking line are drawn solid. A break line crosses the flight there, and what
 * lies above the cut is drawn dashed. On the floor it arrives on, the whole stair lies below the
 * cut, seen through the floor's opening, and is drawn solid with no break. On both floors the
 * walking line ends in an arrow head at its upper end, pointing up the stair.
 *
 * Only shapes in plan metres come out: which lines are dashed, and how, is the look's (in the
 * viewer). The break line's slope and zig-zag and the arrow head's size are proportions of the
 * stair's own width, so the symbol is drawn to scale like the stair.
 *
 * LVL-35: a curved stair's break line runs across the tread the cut falls on, square to its
 * walking line, and its edges are traced along their arcs, seen below the cut and dashed above.
 * A ladder is drawn as its stiles and rungs and an escalator as its steps between its two
 * handrails, each with the arrow up it and no walking line: neither is walked up as a stair is.
 * LVL-54: an inclined lift is drawn as its outline, its two rails and its car at its foot, with
 * the arrow and no risers or walking line; a stair-lift as a stair with its rail along one side.
 *
 * Pure, and never throws.
 */

import type { StairCurve, StairFlight, StairLayout } from './stairs'
import { onStairCurve, stairCurveAngles } from './stairs'
import type { Vec2 } from './vec2'
import { add, distance, lerp, normalize, perp, scale, sub } from './vec2'
import { limit, tolerance } from './tolerances'

/** A line of the symbol: its part, its points in order, and whether it lies above the cut. */
export interface StairSymbolLine {
  readonly kind: 'outline' | 'riser' | 'walk'
  readonly points: readonly Vec2[]
  /** A ring, its last point joined back to its first: a whole flight's or landing's outline. */
  readonly closed: boolean
  /** Above the plan's cut, on the floor the stair rises from: drawn dashed. */
  readonly above: boolean
}

export interface StairSymbol {
  readonly lines: readonly StairSymbolLine[]
  /** The break line across the flight at the cut, a zig-zag; null where the stair is not cut. */
  readonly cut: readonly Vec2[] | null
  /** The arrow head at the upper end of the walking line, a triangle, tip first; null with no last stretch. */
  readonly arrow: readonly Vec2[] | null
}

/** How far the break line runs along the flight from one edge to the other, as a share of the width. */
const BREAK_SLANT = 1 / 2
/** How far its zig-zag steps along the flight, either way, as a share of the width. */
const BREAK_ZIG = 1 / 10
/** The arrow head's length, as a share of the width, and its length over its half width. */
const ARROW_LENGTH = 1 / 4
const ARROW_SHAPE = 2.5

/** The arrow head at the end of `line`, pointing along its last stretch (a ramp's too, CNT-19). */
export function arrowHead(line: readonly Vec2[], width: number): Vec2[] | null {
  const tip = line[line.length - 1]
  const back = line[line.length - 2]
  if (tip === undefined || back === undefined) return null
  const stretch = distance(back, tip)
  if (!(stretch > tolerance('noLength'))) return null
  const dir = normalize(sub(tip, back))
  const size = Math.min(width * ARROW_LENGTH, stretch / 2)
  const base = sub(tip, scale(dir, size))
  const side = scale(perp(dir), size / ARROW_SHAPE)
  return [tip, add(base, side), sub(base, side)]
}

/** Where the cut falls: the flight it crosses, and how far up that flight from its lower end. */
function cutAt(stair: StairLayout, height: number): { flight: number; along: number } | null {
  if (!(stair.rise > height) || !(stair.riserHeight > 0)) return null
  for (let i = 0; i < stair.flights.length; i++) {
    const flight = stair.flights[i]!
    const length = distance(flight.from, flight.to)
    // The line of the nosings rises one riser per going, from the top of the flight's first riser.
    const along = (height / stair.riserHeight - flight.risersBelow - 1) * flight.going
    if (along <= length) return { flight: i, along: Math.max(0, along) }
  }
  return null
}

/**
 * The symbol of a laid-out stair as the floor at its `end` draws it: cut, with a break line and
 * the part above dashed, on its lower floor; whole on its upper floor.
 */
export function stairSymbol(stair: StairLayout, end: 'lower' | 'upper'): StairSymbol {
  const drawn = stairOwnSymbol(stair, end)
  if (stair.kind === 'stair') return drawn
  // LVL-54: a stair-lift is a stair with its rail along one side.
  if (stair.kind === 'stair-lift') return { ...drawn, lines: [...drawn.lines, ...rails(stair, [RAIL_INSET])] }
  // LVL-54: an inclined lift is its track and its car, with no treads to walk.
  const lines = drawn.lines.filter((line) => line.kind !== 'walk' && (stair.kind !== 'inclined-lift' || line.kind !== 'riser'))
  if (stair.kind === 'inclined-lift') {
    lines.push(...rails(stair, [HANDRAIL_INSET, 1 - HANDRAIL_INSET]))
    const car = carOutline(stair)
    if (car !== null) lines.push({ kind: 'outline', points: car, closed: true, above: false })
  }
  // An escalator's handrails, a share of its width in from each side, along every straight flight.
  if (stair.kind === 'escalator') lines.push(...rails(stair, [HANDRAIL_INSET, 1 - HANDRAIL_INSET]))
  return { ...drawn, lines }
}

/** LVL-35: how far in from each side an escalator's handrails are drawn, as a share of its width. */
const HANDRAIL_INSET = 1 / 8
/** LVL-54: how far in from its side a stair-lift's rail is drawn, as a share of its width. */
const RAIL_INSET = 1 / 10
/** LVL-54: an inclined lift's car, drawn at its foot: as long as this share of its width, at most half its first flight. */
const CAR_LENGTH = 3 / 4

/** LVL-54: lines along every straight flight, each at a share of the width across it, from the first end of its riser lines. */
function rails(stair: StairLayout, at: readonly number[]): StairSymbolLine[] {
  const out: StairSymbolLine[] = []
  for (const flight of stair.flights) {
    const first = flight.riserLines[0]
    const last = flight.riserLines[flight.riserLines.length - 1]
    if (first === undefined || last === undefined || flight.curve !== undefined) continue
    for (const t of at) out.push({ kind: 'outline', points: [lerp(first[0], first[1], t), lerp(last[0], last[1], t)], closed: false, above: false })
  }
  return out
}

/** LVL-54: an inclined lift's car, a box between its rails at the foot of its first straight flight. */
function carOutline(stair: StairLayout): Vec2[] | null {
  const flight = stair.flights[0]
  const first = flight?.riserLines[0]
  const last = flight?.riserLines[flight.riserLines.length - 1]
  if (flight === undefined || first === undefined || last === undefined || flight.curve !== undefined) return null
  const foot = lerp(first[0], first[1], 0.5)
  const head = lerp(last[0], last[1], 0.5)
  const stretch = distance(foot, head)
  if (!(stretch > tolerance('noLength'))) return null
  const along = scale(normalize(sub(head, foot)), Math.min(stair.width * CAR_LENGTH, stretch / 2))
  const a = lerp(first[0], first[1], HANDRAIL_INSET)
  const b = lerp(first[0], first[1], 1 - HANDRAIL_INSET)
  return [a, b, add(b, along), add(a, along)]
}

/** The symbol of a stair as a stair of treads draws it, straight or curved. */
function stairOwnSymbol(stair: StairLayout, end: 'lower' | 'upper'): StairSymbol {
  const curved = stair.flights.length === 1 ? stair.flights[0]! : null
  if (curved?.curve !== undefined) return curvedSymbol(stair, curved, curved.curve, end)
  const lines: StairSymbolLine[] = []
  const arrow = arrowHead(stair.line, stair.width)
  const height = limit('planCutHeight')
  const cut = end === 'lower' ? cutAt(stair, height) : null
  const half = stair.width / 2

  if (cut === null) {
    for (const flight of stair.flights) lines.push({ kind: 'outline', points: flight.outline, closed: true, above: false })
    for (const landing of stair.landings) lines.push({ kind: 'outline', points: landing.outline, closed: true, above: false })
    for (const flight of stair.flights) for (const [a, b] of flight.riserLines) lines.push({ kind: 'riser', points: [a, b], closed: false, above: false })
    lines.push({ kind: 'walk', points: stair.line, closed: false, above: false })
    return { lines, cut: null, arrow }
  }

  const flight = stair.flights[cut.flight]!
  const length = distance(flight.from, flight.to)
  const dir = normalize(sub(flight.to, flight.from))
  const side = scale(perp(dir), half)
  const at = (along: number): Vec2 => add(flight.from, scale(dir, along))
  // The break runs from one edge (`side` to the right) at `along − slant` to the other at `along + slant`.
  const slant = Math.min(stair.width * BREAK_SLANT / 2, cut.along, length - cut.along)
  const right = (along: number): Vec2 => sub(at(along), side)
  const left = (along: number): Vec2 => add(at(along), side)
  const start = right(cut.along - slant)
  const finish = left(cut.along + slant)
  const zig = scale(dir, stair.width * BREAK_ZIG)
  const breakLine = [start, add(lerp(start, finish, 0.45), zig), sub(lerp(start, finish, 0.55), zig), finish]

  // Flights below the cut are seen, those above it dashed.
  stair.flights.forEach((f, i) => {
    if (i === cut.flight) return
    lines.push({ kind: 'outline', points: f.outline, closed: true, above: i > cut.flight })
  })
  // The cut flight's outline, in four lines: its edges meet the break line.
  lines.push(
    { kind: 'outline', points: [right(0), left(0)], closed: false, above: false },
    { kind: 'outline', points: [right(0), start], closed: false, above: false },
    { kind: 'outline', points: [left(0), finish], closed: false, above: false },
    { kind: 'outline', points: [start, right(length)], closed: false, above: true },
    { kind: 'outline', points: [finish, left(length)], closed: false, above: true },
    { kind: 'outline', points: [right(length), left(length)], closed: false, above: true }
  )
  // A landing is seen when its floor lies below the cut.
  for (const landing of stair.landings) {
    lines.push({ kind: 'outline', points: landing.outline, closed: true, above: landing.risersBelow * stair.riserHeight >= height })
  }
  stair.flights.forEach((f, i) => {
    for (const [a, b] of f.riserLines) {
      if (i !== cut.flight) {
        lines.push({ kind: 'riser', points: [a, b], closed: false, above: i > cut.flight })
        continue
      }
      // A riser line runs from the left edge (`a`) to the right (`b`); the break crosses it where
      // the break's distance up the flight, running from `along + slant` on the left to
      // `along − slant` on the right, equals the riser's.
      const riserAlong = (a.x - flight.from.x) * dir.x + (a.y - flight.from.y) * dir.y
      const u = slant > 0 ? Math.min(1, Math.max(0, (cut.along + slant - riserAlong) / (2 * slant))) : riserAlong < cut.along ? 1 : 0
      // From `a` to the crossing the riser lies below the break when it is nearer the foot there.
      const crossing = lerp(a, b, u)
      if (u > 0) lines.push({ kind: 'riser', points: [a, crossing], closed: false, above: false })
      if (u < 1) lines.push({ kind: 'riser', points: [crossing, b], closed: false, above: true })
    }
  })
  // The walking line, split where it crosses the cut: flight i runs along its stretch from point
  // i to point i + 1.
  const through = at(cut.along)
  lines.push(
    { kind: 'walk', points: [...stair.line.slice(0, cut.flight + 1), through], closed: false, above: false },
    { kind: 'walk', points: [through, ...stair.line.slice(cut.flight + 1)], closed: false, above: true }
  )
  return { lines, cut: breakLine, arrow }
}

/** LVL-35: the symbol of a curved stair, one flight round its centre. */
function curvedSymbol(stair: StairLayout, flight: StairFlight, curve: StairCurve, end: 'lower' | 'upper'): StairSymbol {
  const half = stair.width / 2
  const treads = Math.max(1, flight.riserLines.length - 1)
  const head = curve.start + curve.sweep
  // The arrow points along the last stretch of the walking line, a tread or half the width back.
  const back = Math.sign(curve.sweep) * Math.min(Math.abs(curve.sweep), Math.max(flight.going, half) / curve.radius)
  const arrow = arrowHead([onStairCurve(curve, head - back), onStairCurve(curve, head)], stair.width)
  // How many treads up the line of the nosings reaches the plan's cut, as in `cutAt`.
  const height = limit('planCutHeight')
  const up = end === 'lower' && stair.rise > height && stair.riserHeight > 0 ? Math.max(0, height / stair.riserHeight - 1) : null
  if (up === null || up > treads) {
    const lines: StairSymbolLine[] = [
      { kind: 'outline', points: flight.outline, closed: true, above: false },
      ...flight.riserLines.map(([a, b]): StairSymbolLine => ({ kind: 'riser', points: [a, b], closed: false, above: false })),
      { kind: 'walk', points: stair.line, closed: false, above: false }
    ]
    return { lines, cut: null, arrow }
  }
  const cutAngle = curve.start + (curve.sweep * up) / treads
  const lines: StairSymbolLine[] = []
  for (const radius of [curve.radius - half, curve.radius + half]) {
    lines.push(
      { kind: 'outline', points: stairCurveAngles(curve.start, cutAngle).map((angle) => onStairCurve(curve, angle, radius)), closed: false, above: false },
      { kind: 'outline', points: stairCurveAngles(cutAngle, head).map((angle) => onStairCurve(curve, angle, radius)), closed: false, above: true }
    )
  }
  flight.riserLines.forEach(([a, b], k) => lines.push({ kind: 'riser', points: [a, b], closed: false, above: k > up }))
  lines.push(
    { kind: 'walk', points: stairCurveAngles(curve.start, cutAngle).map((angle) => onStairCurve(curve, angle)), closed: false, above: false },
    { kind: 'walk', points: stairCurveAngles(cutAngle, head).map((angle) => onStairCurve(curve, angle)), closed: false, above: true }
  )
  // The break line, across the walking line at the cut, its zig-zag stepping along it.
  const inner = onStairCurve(curve, cutAngle, curve.radius - half)
  const outer = onStairCurve(curve, cutAngle, curve.radius + half)
  const along = scale(perp(normalize(sub(outer, inner))), stair.width * BREAK_ZIG)
  const breakLine = [inner, add(lerp(inner, outer, 0.45), along), sub(lerp(inner, outer, 0.55), along), outer]
  return { lines, cut: breakLine, arrow }
}
