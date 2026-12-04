/**
 * CMD-97: an area as a range when a size or a wall's thickness is give-or-take.
 *
 * Two marks (`marks`, C8) move an area's faces without moving a wall's centre line:
 *
 * - a mark on a whole room with a `tolerance`: each length of the room is give or take it, so
 *   each face of the room may move half of it;
 * - a mark on a wall's `thickness`: each face of the wall may move half of its tolerance, the
 *   centre line staying where it is. A thickness marked `assumed` or `scanned` with no tolerance
 *   leaves the range not stated.
 *
 * A room's range is each side times how far its face may move, added up (the rule WRT-6 gives for
 * walls marked in place). A gross range is the length of the outside walls, stretch by stretch,
 * times half the thickness tolerance: the outside face of gross external area and the inside face
 * of gross internal area each move by it. Inner walls leave both gross figures where they are.
 * The corners where two marked walls meet are left out, so it is a first figure, not a bound.
 *
 * Pure: a plan and its marks in, plain data out.
 */
import { floorOf, planMarks, planWallSides, indexPlan, wallLength, type FloorPlan, type PlanMarks } from '@ongrid/floorplan/geometry'
import type { Mark, MarkSource } from '@ongrid/floorplan/types/floorplan'
import type { SurveyRoom } from './survey'

/** What a range rests on: rooms marked give or take, and walls whose thickness is. */
export type RangeReason = 'room' | 'thickness' | 'thicknessAssumed'

export interface RangeReasonCount {
  readonly kind: RangeReason
  readonly count: number
}

/** A figure's range before it is said as a share. `plusMinus` is null when it cannot be stated. */
export interface Range {
  readonly source: MarkSource
  readonly plusMinus: number | null
  readonly reasons: readonly RangeReasonCount[]
}

/** The rule, said where a range rests on a size or a thickness. */
export const RANGE_RULE = 'Give or take on a size or a thickness: a room marked give or take has each face move half of it, and a wall whose thickness is give or take or assumed has each face move half of its tolerance, its centre line staying; the range is each side times that, added up, and for a gross area the outside walls\' length times it, corners left out. Grid\'s own rule, not a survey standard.'

/** The mark on a wall's own thickness, never on the wall as a whole. */
function thicknessMark(marks: PlanMarks, wallId: string): Mark | null {
  const mark = marks.of('wall', wallId, 'thickness')
  return mark?.value === 'thickness' ? mark : null
}

/** How far each face of a wall may move with its thickness: null when the mark leaves it unsaid. */
function thicknessMove(mark: Mark): number | null {
  if (mark.tolerance !== undefined) return mark.tolerance / 2
  return mark.source === 'assumed' || mark.source === 'scanned' ? null : 0
}

/** The reasons a range holds, with the counts, in a fixed order, none at 0. */
function reasonsOf(rooms: number, thickness: number, assumed: number): RangeReasonCount[] {
  return [
    ...(rooms > 0 ? [{ kind: 'room' as const, count: rooms }] : []),
    ...(thickness - assumed > 0 ? [{ kind: 'thickness' as const, count: thickness - assumed }] : []),
    ...(assumed > 0 ? [{ kind: 'thicknessAssumed' as const, count: assumed }] : []),
  ]
}

/**
 * A room's own range from its mark and its walls' thickness marks, or undefined when it has
 * neither. Walls' place marks (WRT-6) are read apart, by the caller.
 */
export function roomRange(room: SurveyRoom, marks: PlanMarks): Range | undefined {
  const own = marks.of('room', room.facts.id)
  const ownMove = own?.value === undefined && own?.tolerance !== undefined ? own.tolerance / 2 : 0
  let source: MarkSource | null = ownMove > 0 ? own!.source : null
  let plusMinus: number | null = 0
  const thick = new Map<string, boolean>()
  for (const edge of room.edges) {
    let move = ownMove
    if (edge.wall !== null) {
      const mark = thicknessMark(marks, edge.wall.id)
      if (mark !== null) {
        const wallMove = thicknessMove(mark)
        thick.set(edge.wall.id, mark.source === 'assumed')
        if (source === null || mark.source === 'scanned') source = mark.source
        if (wallMove === null) plusMinus = null
        else move = Math.max(move, wallMove)
      }
    }
    if (plusMinus !== null) plusMinus += edge.length * move
  }
  if (source === null) return undefined
  const assumed = [...thick.values()].filter(Boolean).length
  return { source, plusMinus, reasons: reasonsOf(ownMove > 0 ? 1 : 0, thick.size, assumed) }
}

export type GrossRange = Range

/**
 * The gross ranges of every floor from the thickness marks on its outside walls: gross internal
 * and gross external move by the same length, so one range serves both. A floor with no marked
 * outside wall has none.
 */
export function grossRanges(plan: FloorPlan, floors: readonly string[]): ReadonlyMap<string, GrossRange> {
  const out = new Map<string, GrossRange>()
  const marks = planMarks(plan)
  if (marks.all.length === 0 || !marks.all.some((m) => m.part === 'wall' && m.value === 'thickness')) return out
  const sides = planWallSides(indexPlan(plan))
  for (const floor of floors) {
    let source: MarkSource | null = null
    let plusMinus: number | null = 0
    let marked = 0
    let assumed = 0
    for (const wall of plan.walls) {
      if (floorOf(wall) !== floor) continue
      const mark = thicknessMark(marks, wall.id)
      const wallSides = sides.get(wall.id)
      if (mark === null || wallSides === undefined) continue
      const outer = wallSides.stretches.filter((s) => s.worked === 'exterior' && (s.left.length === 0 || s.right.length === 0))
      if (outer.length === 0) continue
      const length = Math.min(wallLength(wall), outer.reduce((a, s) => a + (s.to - s.from), 0))
      marked++
      if (mark.source === 'assumed') assumed++
      if (source === null || mark.source === 'scanned') source = mark.source
      const move = thicknessMove(mark)
      if (move === null) plusMinus = null
      else if (plusMinus !== null) plusMinus += length * move
    }
    if (source !== null) out.set(floor, { source, plusMinus, reasons: reasonsOf(0, marked, assumed) })
  }
  return out
}

/** A range's reasons from several, counts added by kind. */
export function addReasons(lists: readonly (readonly RangeReasonCount[])[]): RangeReasonCount[] {
  const counts = new Map<RangeReason, number>()
  for (const list of lists) for (const r of list) counts.set(r.kind, (counts.get(r.kind) ?? 0) + r.count)
  return (['room', 'thickness', 'thicknessAssumed'] as const).flatMap((kind) => (counts.has(kind) ? [{ kind, count: counts.get(kind)! }] : []))
}
