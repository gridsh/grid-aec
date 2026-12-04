/**
 * A run of fitted units (CNT-73, C6): a kitchen's base units along its walls, turning its
 * corners, with the worktop cut for it.
 *
 * The item is the run's first leg: its `at`, `turn` and `size` place that leg as any item is
 * placed, `size[0]` its length along its back and `size[1]` the run's depth. Each further leg
 * turns a right angle at the far end of the one before it (its right, facing out of its front):
 * `in` toward the run's front, round a room's inside corner, or `out` toward its back, round an
 * outside one. The corner square belongs to the earlier leg: at an inside corner the later leg
 * starts the run's depth along its back, and at an outside corner the earlier leg reaches past its
 * back by the depth. The worktop is cut the same way, butt-jointed: the earlier piece runs through
 * each corner and the later one butts into it.
 *
 * Units stand along the run from its start, in order, filling each leg from where its floor starts
 * (past an inside corner's square) to its far end; a unit may run on round a corner, as a corner
 * unit does. Every figure is the author's: Grid gives a run no size of its own.
 *
 * Pure: an item in, lines, shapes and lengths out.
 */

import type { Item, Run, RunUnitKind } from '../types/floorplan'
import type { Vec2 } from './vec2'
import { add, distance, scale } from './vec2'

/** A leg of a run: where its back starts, the way it runs, the way to its front and its length along its back. */
export interface RunLeg {
  readonly start: Vec2
  readonly dir: Vec2
  readonly normal: Vec2
  readonly length: number
  /** The corner it turns from the leg before it, null for the first. */
  readonly before: 'in' | 'out' | null
  /** The corner the next leg turns from it, null for the last. */
  readonly after: 'in' | 'out' | null
}

/** A straight box of a run: its middle, its own axes (`across` along it, `front` to its front), its length and depth. */
export interface RunBox {
  readonly at: Vec2
  readonly across: Vec2
  readonly front: Vec2
  readonly width: number
  readonly depth: number
}

/** Whether an item is a run that turns: one that states legs past its own. */
export function turnsCorners(item: Pick<Item, 'run'>): boolean {
  return (item.run?.legs?.length ?? 0) > 0
}

/** The legs of a run, its own first: one leg for an item that turns no corner. */
export function runLegs(item: Pick<Item, 'at' | 'size' | 'turn' | 'run'>): RunLeg[] {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  let dir: Vec2 = { x: Math.cos(turn), y: Math.sin(turn) }
  let normal: Vec2 = { x: -dir.y, y: dir.x }
  const [length, depth] = item.size
  let start = add({ x: item.at[0], y: item.at[1] }, add(scale(dir, -length / 2), scale(normal, -depth / 2)))
  const stated = item.run?.legs ?? []
  const corners = stated.map((leg) => leg.corner ?? 'in')
  const legs: RunLeg[] = [{ start, dir, normal, length, before: null, after: corners[0] ?? null }]
  for (let i = 0; i < stated.length; i++) {
    const prev = legs[legs.length - 1]!
    start = add(prev.start, scale(prev.dir, prev.length))
    // In: the next back runs toward the front of this one, its front back toward this leg.
    const inward = corners[i] === 'in'
    dir = inward ? prev.normal : scale(prev.normal, -1)
    normal = inward ? scale(prev.dir, -1) : prev.dir
    legs.push({ start, dir, normal, length: stated[i]!.length, before: corners[i]!, after: corners[i + 1] ?? null })
  }
  return legs
}

/** The run's depth, back to front: the item's own. */
export function runDepth(item: Pick<Item, 'size'>): number {
  return item.size[1]
}

/** The run's back line, along its walls: the start of every leg and the end of the last. */
export function runBackLine(item: Item): Vec2[] {
  const legs = runLegs(item)
  const last = legs[legs.length - 1]!
  return [...legs.map((leg) => leg.start), add(last.start, scale(last.dir, last.length))]
}

/**
 * The run's line at `depth` from its back, every leg's back moved that far toward its front and
 * met at the corners: its front at the run's depth, a worktop's front edge at the worktop's.
 */
export function runLineAt(item: Item, depth: number): Vec2[] {
  const legs = runLegs(item)
  const out: Vec2[] = [add(legs[0]!.start, scale(legs[0]!.normal, depth))]
  for (let i = 1; i < legs.length; i++) out.push(add(legs[i]!.start, add(scale(legs[i - 1]!.normal, depth), scale(legs[i]!.normal, depth))))
  const last = legs[legs.length - 1]!
  out.push(add(add(last.start, scale(last.dir, last.length)), scale(last.normal, depth)))
  return out
}

/** The length of a line through points. */
export function lineLength(points: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i + 1 < points.length; i++) sum += distance(points[i]!, points[i + 1]!)
  return sum
}

/** The floor a run covers: its back line, then its front line back, counter-clockwise, back left first. */
export function runFootprint(item: Item): Vec2[] {
  return [...runBackLine(item), ...runLineAt(item, runDepth(item)).reverse()]
}

/**
 * Where each leg's own stretch starts and ends along its back, for a box `depth` deep: past an
 * inside corner's square at its start, and on past its back by `depth` round an outside corner at
 * its end, so the corner square is the earlier leg's.
 */
function legStretch(leg: RunLeg, depth: number): { from: number; to: number } {
  return { from: leg.before === 'in' ? depth : 0, to: leg.length + (leg.after === 'out' ? depth : 0) }
}

/** A box along a leg, from `from` to `to` along its back, `depth` deep from its back. */
function legBox(leg: RunLeg, from: number, to: number, depth: number): RunBox {
  const middle = add(leg.start, add(scale(leg.dir, (from + to) / 2), scale(leg.normal, depth / 2)))
  return { at: middle, across: leg.dir, front: leg.normal, width: to - from, depth }
}

/** The run as straight boxes, one a leg, each owning the corner square before the next: its convex pieces. */
export function runBoxes(item: Item): RunBox[] {
  const depth = runDepth(item)
  return runLegs(item).map((leg) => {
    const { from, to } = legStretch(leg, depth)
    return legBox(leg, from, to, depth)
  })
}

/** The four corners of a box, counter-clockwise, back left first. */
export function boxCorners(box: RunBox): Vec2[] {
  const along = scale(box.across, box.width / 2)
  const deep = scale(box.front, box.depth / 2)
  const back = add(box.at, scale(deep, -1))
  const front = add(box.at, deep)
  return [add(back, scale(along, -1)), add(back, along), add(front, along), add(front, scale(along, -1))]
}

// ── The units ────────────────────────────────────────────────────────────────────────────────

/** A unit placed along the run: its place in the list, where it starts and ends along the run's fill, and the legs it stands on. */
export interface PlacedUnit {
  readonly index: number
  readonly width: number
  readonly kind: RunUnitKind
  readonly label?: string
  readonly cutout?: readonly [number, number]
  /** Metres along the run's fill, from its start. */
  readonly from: number
  readonly to: number
  /** The leg its middle stands on (0 the item's own) and that middle's metres along that leg's back. */
  readonly leg: number
  readonly along: number
  /** Whether it runs on round a corner. */
  readonly roundCorner: boolean
}

/** The length units can fill along each leg, past an inside corner's square: the run's fill, leg by leg. */
export function runFill(item: Item): { leg: number; from: number; to: number }[] {
  const depth = runDepth(item)
  return runLegs(item).map((leg, i) => ({ leg: i, from: leg.before === 'in' ? depth : 0, to: leg.length }))
}

/** A point along the run's fill as a leg and metres along that leg's back; past the end, on the last leg. */
function onFill(fill: readonly { leg: number; from: number; to: number }[], at: number): { leg: number; along: number } {
  let left = at
  for (const stretch of fill) {
    const length = Math.max(0, stretch.to - stretch.from)
    if (left <= length) return { leg: stretch.leg, along: stretch.from + left }
    left -= length
  }
  const last = fill[fill.length - 1]!
  return { leg: last.leg, along: last.to + left }
}

/** The run's units in order, each placed along its fill. */
export function runUnits(item: Item): PlacedUnit[] {
  const fill = runFill(item)
  const out: PlacedUnit[] = []
  let at = 0
  for (const [index, unit] of (item.run?.units ?? []).entries()) {
    const from = at
    const to = at + unit.width
    const middle = onFill(fill, (from + to) / 2)
    // The leg its start stands on (where a leg ends, the next) and the one its end stands on.
    const startLeg = legHolding(fill, from, false)
    const endLeg = legHolding(fill, to, true)
    out.push({
      index,
      width: unit.width,
      kind: unit.kind ?? 'cupboard',
      ...(unit.label === undefined ? {} : { label: unit.label }),
      ...(unit.cutout === undefined ? {} : { cutout: unit.cutout }),
      from,
      to,
      leg: middle.leg,
      along: middle.along,
      roundCorner: endLeg !== startLeg,
    })
    at = to
  }
  return out
}

/**
 * The leg a point along the fill stands on: where one leg's fill ends and the next starts, the
 * next for a unit's start and the first for its end. Past the end, the last.
 */
function legHolding(fill: readonly { from: number; to: number }[], at: number, isEnd: boolean): number {
  for (let i = 0; i < fill.length; i++) {
    const end = fillBefore(fill, i + 1)
    if (isEnd ? at <= end : at < end) return i
  }
  return fill.length - 1
}

/** The length of fill on the legs before leg `i`. */
function fillBefore(fill: readonly { from: number; to: number }[], i: number): number {
  let sum = 0
  for (let k = 0; k < i; k++) sum += Math.max(0, fill[k]!.to - fill[k]!.from)
  return sum
}

/** The length the run's units can fill, its units' widths added and what is left (less than 0 when they overfill it). */
export function runFillSums(item: Item): { fill: number; filled: number; left: number } {
  const fill = runFill(item).reduce((sum, s) => sum + Math.max(0, s.to - s.from), 0)
  const filled = (item.run?.units ?? []).reduce((sum, unit) => sum + unit.width, 0)
  return { fill, filled, left: fill - filled }
}

/** The lines between the run's units, across its depth, for its drawing: one where each unit ends but the last. */
export function runUnitLines(item: Item): [Vec2, Vec2][] {
  const legs = runLegs(item)
  const fill = runFill(item)
  const depth = runDepth(item)
  const units = runUnits(item)
  const lines: [Vec2, Vec2][] = []
  for (const unit of units.slice(0, -1)) {
    const end = onFill(fill, unit.to)
    const leg = legs[end.leg]!
    if (end.along >= leg.length) continue
    const back = add(leg.start, scale(leg.dir, end.along))
    lines.push([back, add(back, scale(leg.normal, depth))])
  }
  return lines
}

// ── The worktop ─────────────────────────────────────────────────────────────────────────────

/** A piece of worktop as cut: its leg, its length along its back, its depth, and where along that leg's back it starts. */
export interface WorktopPiece {
  readonly number: number
  readonly leg: number
  readonly length: number
  readonly depth: number
  readonly from: number
  /** Its corners on the plan, counter-clockwise, back left first. */
  readonly outline: Vec2[]
}

/** A joint between two worktop pieces: at a corner, the piece that runs through and the one that butts into it; or straight, along a leg. */
export interface WorktopJoint {
  readonly kind: 'corner' | 'straight'
  readonly corner?: 'in' | 'out'
  /** At a corner, the piece that runs through it; along a leg, the piece before the joint. */
  readonly through: number
  /** The piece that butts into it, or the piece after a straight joint. */
  readonly butts: number
  /** Its length across the worktop: the worktop's depth. */
  readonly length: number
}

/** A hole cut in a worktop piece: the unit under it, its piece, its middle's metres from the piece's start, its size when stated. */
export interface WorktopCutout {
  readonly unit: number
  readonly kind: RunUnitKind
  readonly piece: number
  readonly along: number
  readonly size: readonly [number, number] | null
  /** Its outline on the plan, when its size is stated. */
  readonly outline: Vec2[] | null
}

/** The run's worktop: its depth (the run's and its overhang) and thickness, its pieces, joints and cut-outs. */
export interface Worktop {
  readonly depth: number
  readonly thickness: number | null
  readonly overhang: number
  readonly stock: number | null
  readonly pieces: WorktopPiece[]
  readonly joints: WorktopJoint[]
  readonly cutouts: WorktopCutout[]
  /** Its front edge, along its overhang, for edging. */
  readonly frontEdge: number
}

/** The run's worktop as cut: one piece a leg, each longer than its stock cut into equal lengths, butt-jointed at the corners. */
export function runWorktop(item: Item): Worktop {
  const run: Run = item.run ?? {}
  const overhang = run.worktop?.overhang ?? 0
  const depth = runDepth(item) + overhang
  const stock = run.worktop?.stock ?? null
  const legs = runLegs(item)
  const pieces: WorktopPiece[] = []
  const joints: WorktopJoint[] = []
  const firstOf: number[] = []
  const lastOf: number[] = []
  for (const [i, leg] of legs.entries()) {
    const { from, to } = legStretch(leg, depth)
    const whole = to - from
    const parts = stock === null || !(whole > stock) ? 1 : Math.ceil(whole / stock)
    const each = whole / parts
    firstOf.push(pieces.length + 1)
    for (let p = 0; p < parts; p++) {
      const start = from + p * each
      const number = pieces.length + 1
      if (p > 0) joints.push({ kind: 'straight', through: number - 1, butts: number, length: depth })
      pieces.push({ number, leg: i, length: each, depth, from: start, outline: boxCorners(legBox(leg, start, start + each, depth)) })
    }
    lastOf.push(pieces.length)
  }
  for (let i = 1; i < legs.length; i++) joints.push({ kind: 'corner', corner: legs[i]!.before!, through: lastOf[i - 1]!, butts: firstOf[i]!, length: depth })
  joints.sort((a, b) => a.through - b.through || a.butts - b.butts)
  const cutouts: WorktopCutout[] = []
  for (const unit of runUnits(item)) {
    if (unit.kind !== 'sink' && unit.kind !== 'hob') continue
    const piece = pieces.filter((p) => p.leg === unit.leg).find((p, k, list) => unit.along <= p.from + p.length || k === list.length - 1) ?? pieces[0]!
    const leg = legs[unit.leg]!
    const size = unit.cutout ?? null
    const middle = add(leg.start, add(scale(leg.dir, unit.along), scale(leg.normal, runDepth(item) / 2)))
    const outline = size === null ? null : boxCorners({ at: middle, across: leg.dir, front: leg.normal, width: size[0], depth: size[1] })
    cutouts.push({ unit: unit.index, kind: unit.kind, piece: piece.number, along: unit.along - piece.from, size, outline })
  }
  return { depth, thickness: run.worktop?.thickness ?? null, overhang, stock, pieces, joints, cutouts, frontEdge: lineLength(runLineAt(item, depth)) }
}

/** The run's plinth along its units' front, and its cornice along its wall units' front at the depth the run states, in metres. */
export function runTrims(item: Item): { plinth: number; plinthHeight: number | null; cornice: number | null } {
  const cornice = item.run?.cornice
  return {
    plinth: lineLength(runLineAt(item, runDepth(item))),
    plinthHeight: item.run?.plinth ?? null,
    cornice: cornice === undefined ? null : lineLength(runLineAt(item, cornice)),
  }
}
