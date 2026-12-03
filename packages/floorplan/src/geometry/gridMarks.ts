/**
 * Structural grid lines in sections and elevations (SHT-47): where each line of a plan's grids
 * falls across a drawing that looks at the building from the side, so the drawing can stand its
 * chain line there and name it above the building, as the plan does.
 *
 * A section meets a line where its cut's line crosses it. An elevation looks along its side, so
 * it meets each line on the axis through the middle of the building that runs across the side: a
 * line square to the side stands at its own place, a skewed one where it crosses that axis. A line parallel to the drawing has no place across it and is left out, and so are the
 * rings of a radial grid, which are curves. Only grids the drawing shows a floor of are read.
 *
 * Pure: a plan in, marks out.
 */

import type { FloorPlan } from './plan'
import { gridsOn, planGrid, type PlanGridLine } from './structuralGrid'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { cross, dot, length } from './vec2'

/** One grid line as a drawing sees it: its grid, its name, and its place across the drawing in metres. */
export interface GridMark {
  readonly grid: string
  readonly name: string
  /** A section's x along its cut, from its start; an elevation's `u` across its side. */
  readonly at: number
}

/** The straight lines of the grids that name one of `floors` (or none), each with its grid's id. */
function straightLines(plan: FloorPlan, floors: readonly string[]): Array<{ grid: string; line: PlanGridLine }> {
  const seen = new Set<string>()
  const out: Array<{ grid: string; line: PlanGridLine }> = []
  for (const floor of floors.length === 0 ? [null] : floors) {
    for (const stated of gridsOn(plan, floor)) {
      if (seen.has(stated.id)) continue
      seen.add(stated.id)
      for (const line of planGrid(stated).lines) if (line.path === undefined) out.push({ grid: stated.id, line })
    }
  }
  return out
}

/**
 * Where each grid line meets the axis through `origin` along the unit vector `along`: its distance
 * along the axis, and only when the crossing lies on the line as drawn.
 */
function crossings(lines: ReturnType<typeof straightLines>, origin: Vec2, along: Vec2): Array<{ grid: string; name: string; t: number; point: Vec2 }> {
  const out: Array<{ grid: string; name: string; t: number; point: Vec2 }> = []
  const slack = tolerance('parallel')
  for (const { grid, line } of lines) {
    const d = { x: line.to.x - line.from.x, y: line.to.y - line.from.y }
    const run = length(d)
    if (run === 0) continue
    const turn = cross(d, along)
    if (Math.abs(turn / run) < tolerance('parallel')) continue
    const s = cross({ x: origin.x - line.from.x, y: origin.y - line.from.y }, along) / turn
    if (s < -slack || s > 1 + slack) continue
    const t = cross({ x: line.from.x - origin.x, y: line.from.y - origin.y }, d) / cross(along, d)
    out.push({ grid, name: line.name, t, point: { x: line.from.x + d.x * s, y: line.from.y + d.y * s } })
  }
  return out
}

/** Marks left to right, a name repeated at one place by one grid kept once. */
function ordered(marks: readonly GridMark[]): GridMark[] {
  const sorted = [...marks].sort((a, b) => a.at - b.at || a.name.localeCompare(b.name))
  return sorted.filter((m, i) => !sorted.slice(0, i).some((p) => p.grid === m.grid && p.name === m.name && Math.abs(p.at - m.at) < tolerance('samePoint')))
}

/** The grid lines a section's cut crosses, left to right: its line from `start` along the unit `right`, `length` long, through `floors`. */
export function sectionGridMarks(plan: FloorPlan, section: { readonly start: Vec2; readonly right: Vec2; readonly length: number }, floors: readonly string[]): GridMark[] {
  const slack = tolerance('samePoint')
  const found = crossings(straightLines(plan, floors), section.start, section.right).filter((c) => c.t >= -slack && c.t <= section.length + slack)
  return ordered(found.map((c) => ({ grid: c.grid, name: c.name, at: c.t })))
}

/**
 * The grid lines an elevation shows, left to right: `across` runs left to right as seen, and `u0` to `u1` is what the side spans, through
 * `floors`. Lines that stand more than a grid's overrun beyond the side are left out.
 */
export function facadeGridMarks(plan: FloorPlan, side: { readonly across: Vec2; readonly u0: number; readonly u1: number }, floors: readonly string[]): GridMark[] {
  const ends = plan.walls.flatMap((w) => [w.start, w.end]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
  if (ends.length === 0) return []
  const xs = ends.map((p) => p[0])
  const ys = ends.map((p) => p[1])
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
  const run = limit('gridOverrun')
  const found = crossings(straightLines(plan, floors), middle, side.across).map((c) => ({ ...c, u: dot(c.point, side.across) }))
  return ordered(found.filter((c) => c.u >= side.u0 - run && c.u <= side.u1 + run).map((c) => ({ grid: c.grid, name: c.name, at: c.u })))
}

/** The field a record carries its marks in: nothing when there are none. */
export const gridMarksOf = (marks: readonly GridMark[]): { gridMarks?: readonly GridMark[] } => (marks.length === 0 ? {} : { gridMarks: marks })
