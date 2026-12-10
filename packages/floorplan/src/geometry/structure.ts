/**
 * Structure as an architect draws it for the engineer (SHT-73, C25 reopened): which walls carry
 * load, the beams overhead, the way each slab panel spans and the foundations' outline, as one
 * floor's plan draws them. The columns and the structural grid are drawn as they always were
 * (`columns.ts`, `structuralGrid.ts`).
 *
 * - A wall that states `loadBearing` is drawn with its cut hatched, apart from the partitions.
 * - A beam is drawn dashed, as what lies over the plan's cut, as two lines its width apart: each
 *   beam of `structure.beams` under the ceiling of its floor, and each beam a grid's lines carry
 *   (SHT-42) along its line between the first and last lines across it.
 * - A slab span is drawn as one arrow on each panel it names, along the way it spans, across the
 *   middle of the panel: its own outline, else each room it names, else each room of its floor
 *   that is not outdoor. A way by name is read from the north the plan states, else the top of
 *   the drawing.
 * - A foundation's outline is drawn dashed on its floor, unstated the lowest.
 *
 * Drawn only: nothing here sizes, loads or works anything out, and none of it is in a measure or
 * a check. Pure: a plan in, lines out.
 */

import { DEFAULT_FLOOR_ID, type SpanWay } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { planFloors } from './floors'
import { gridLineSpans, gridsOn } from './structuralGrid'
import { directionOfTurn, planOrientation } from './orientation'
import { poleOfInaccessibility } from './innerPoint'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** A beam as a plan draws it: its line, its width and the two lines it is drawn with, its width apart. */
export interface StructureBeam {
  /** The beam's own id; a grid line's beam is `<grid>:<line>`. */
  readonly id: string
  /** The grid whose line carries it, or null for a beam of `structure.beams`. */
  readonly grid: string | null
  readonly path: readonly Vec2[]
  readonly width: number
  /** Its two sides, each a line along its path, half its width out from it. */
  readonly sides: readonly [readonly Vec2[], readonly Vec2[]]
}

/** A slab panel's span as a plan draws it: the panel, and the arrow along the way it spans. */
export interface StructureSpan {
  /** The span's id. */
  readonly id: string
  /** The room the panel is, or null for a panel stated by its outline. */
  readonly room: string | null
  /** The way it spans, a unit vector on the plan. */
  readonly way: Vec2
  readonly panel: readonly Vec2[]
  /** The arrow's line across the panel, and a head at each end, each a triangle with its tip first. */
  readonly arrow: { readonly from: Vec2; readonly to: Vec2 }
  readonly heads: readonly [readonly Vec2[], readonly Vec2[]]
}

/** A foundation's outline as a plan draws it, its corners in order. */
export interface StructureFoundation {
  readonly id: string
  readonly outline: readonly Vec2[]
}

/** The structure one floor's plan draws. */
export interface PlanStructure {
  /** The walls drawn hatched as carrying load, by id. */
  readonly loadBearing: readonly string[]
  readonly beams: readonly StructureBeam[]
  readonly spans: readonly StructureSpan[]
  readonly foundations: readonly StructureFoundation[]
}

/** A room as the drawing has it: its id, its outline and whether it is outdoor space. */
export interface StructureRoom {
  readonly id: string
  readonly polygon: readonly Vec2[]
  readonly outdoor?: boolean
}

/** How much of a panel's width across its middle a span's arrow takes. */
const ARROW_SHARE = 0.7
/** A head's length, as a share of its arrow's, and its half width, as a share of its length. */
const HEAD_SHARE = 0.12
const HEAD_HALF = 0.4

const point = ([x, y]: readonly [number, number]): Vec2 => ({ x, y })

/** Whether a part stated on `floor` (unstated, the ground floor) is drawn on the floor `drawn`; every part on a plan that is no one floor's. */
const onFloor = (stated: string | undefined, drawn: string | null): boolean => drawn === null || (stated ?? DEFAULT_FLOOR_ID) === drawn

/** A line's two sides, `half` out from it to its left and its right, each corner moved along the two pieces' mean normal. */
function sidesOf(path: readonly Vec2[], half: number): [Vec2[], Vec2[]] {
  const normals: Vec2[] = []
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!
    const b = path[i + 1]!
    const run = Math.hypot(b.x - a.x, b.y - a.y)
    normals.push(run === 0 ? { x: 0, y: 0 } : { x: -(b.y - a.y) / run, y: (b.x - a.x) / run })
  }
  const at = (i: number): Vec2 => {
    const before = normals[i - 1]
    const after = normals[i]
    if (before === undefined) return after!
    if (after === undefined) return before
    const mean = { x: before.x + after.x, y: before.y + after.y }
    const run = Math.hypot(mean.x, mean.y)
    // A corner's sides meet where both pieces' sides do: out along the mean normal by half over the cosine of half the turn.
    const cos = run / 2
    return run === 0 ? after : { x: mean.x / run / Math.max(cos, 0.25), y: mean.y / run / Math.max(cos, 0.25) }
  }
  const left = path.map((p, i) => ({ x: p.x + at(i).x * half, y: p.y + at(i).y * half }))
  const right = path.map((p, i) => ({ x: p.x - at(i).x * half, y: p.y - at(i).y * half }))
  return [left, right]
}

/** The beams drawn on a floor: the plan's own, then each a grid's lines carry. */
function beamsOn(plan: FloorPlan, floor: string | null): StructureBeam[] {
  const out: StructureBeam[] = []
  for (const beam of plan.structure?.beams ?? []) {
    if (!onFloor(beam.floor, floor)) continue
    const width = beam.width ?? limit('beamWidth')
    const path = [point(beam.from), point(beam.to)]
    out.push({ id: beam.id, grid: null, path, width, sides: sidesOf(path, width / 2) })
  }
  for (const grid of gridsOn(plan, floor)) {
    const spans = gridLineSpans(grid)
    for (const which of ['x', 'y'] as const) {
      const beam = grid[which].beam
      if (beam === undefined) continue
      if (beam.floors !== undefined && floor !== null && !beam.floors.includes(floor)) continue
      const named = beam.lines?.map((line) => line.trim())
      const width = beam.width ?? limit('beamWidth')
      for (const line of spans) {
        if (line.set !== which || (named !== undefined && !named.includes(line.name))) continue
        out.push({ id: `${grid.id}:${line.name}`, grid: grid.id, path: line.path, width, sides: sidesOf(line.path, width / 2) })
      }
    }
  }
  return out
}

/** The way a span runs on the plan, a unit vector: by name from the plan's north (else the top of the drawing), or degrees from the plan's x. */
export function spanWay(plan: Pick<FloorPlan, 'north' | 'yAxis'>, way: SpanWay | number): Vec2 {
  if (typeof way === 'number') {
    const a = (way * Math.PI) / 180
    return { x: Math.cos(a) + 0, y: Math.sin(a) + 0 }
  }
  const north = directionOfTurn(planOrientation(plan).north ?? 0)
  return way === 'north-south' ? north : { x: north.y + 0, y: -north.x + 0 }
}

/** Where the line through `p` along `d` leaves `ring` either way: the nearest crossing behind it and ahead of it, as distances along `d`. */
function chord(ring: readonly Vec2[], p: Vec2, d: Vec2): { back: number; ahead: number } | null {
  let back = -Infinity
  let ahead = Infinity
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const e = { x: b.x - a.x, y: b.y - a.y }
    const denom = d.x * e.y - d.y * e.x
    // An edge along the line meets it nowhere it can cross.
    if (Math.abs(denom) < tolerance('parallel') * Math.hypot(e.x, e.y)) continue
    const w = { x: a.x - p.x, y: a.y - p.y }
    const t = (w.x * e.y - w.y * e.x) / denom
    const s = (w.x * d.y - w.y * d.x) / denom
    if (s < 0 || s > 1) continue
    if (t >= 0) ahead = Math.min(ahead, t)
    else back = Math.max(back, t)
  }
  return Number.isFinite(back) && Number.isFinite(ahead) ? { back, ahead } : null
}

/** An arrow head at `tip`, pointing along `d`, `length` long. */
function head(tip: Vec2, d: Vec2, length: number): Vec2[] {
  const base = { x: tip.x - d.x * length, y: tip.y - d.y * length }
  const n = { x: -d.y * length * HEAD_HALF, y: d.x * length * HEAD_HALF }
  return [tip, { x: base.x + n.x, y: base.y + n.y }, { x: base.x - n.x, y: base.y - n.y }]
}

/** A panel's span arrow: across its widest middle along `d`, the arrow's share of the way from edge to edge. Null for a panel with no inside. */
function spanArrow(panel: readonly Vec2[], d: Vec2): Pick<StructureSpan, 'arrow' | 'heads'> | null {
  if (panel.length < 3) return null
  const inner = poleOfInaccessibility(panel)
  if (!(inner.distance > 0)) return null
  const across = chord(panel, inner.point, d)
  if (across === null) return null
  const middle = (across.back + across.ahead) / 2
  const half = ((across.ahead - across.back) * ARROW_SHARE) / 2
  const at = (t: number): Vec2 => ({ x: inner.point.x + d.x * t, y: inner.point.y + d.y * t })
  const from = at(middle - half)
  const to = at(middle + half)
  const length = 2 * half * HEAD_SHARE
  return { arrow: { from, to }, heads: [head(from, { x: -d.x, y: -d.y }, length), head(to, d, length)] }
}

/** The spans drawn on a floor: an arrow on each panel of each span stated there. */
function spansOn(plan: FloorPlan, floor: string | null, rooms: readonly StructureRoom[]): StructureSpan[] {
  const out: StructureSpan[] = []
  for (const span of plan.structure?.spans ?? []) {
    if (!onFloor(span.floor, floor)) continue
    const way = spanWay(plan, span.way)
    const panels: { room: string | null; ring: readonly Vec2[] }[] =
      span.outline !== undefined
        ? [{ room: null, ring: span.outline.map(point) }]
        : span.rooms !== undefined
          ? rooms.filter((room) => span.rooms!.includes(room.id)).map((room) => ({ room: room.id, ring: room.polygon }))
          : rooms.filter((room) => room.outdoor !== true).map((room) => ({ room: room.id, ring: room.polygon }))
    for (const panel of panels) {
      const drawn = spanArrow(panel.ring, way)
      if (drawn !== null) out.push({ id: span.id, room: panel.room, way, panel: panel.ring, ...drawn })
    }
  }
  return out
}

/** The foundations drawn on a floor: each that names it, and each that names none on the lowest floor. */
function foundationsOn(plan: FloorPlan, floor: string | null): StructureFoundation[] {
  const lowest = planFloors(plan)[0]?.id ?? DEFAULT_FLOOR_ID
  return (plan.structure?.foundations ?? [])
    .filter((foundation) => floor === null || (foundation.floor ?? lowest) === floor)
    .map((foundation) => {
      const ring = foundation.outline.map(point)
      const last = ring[ring.length - 1]!
      const closed = ring.length > 3 && last.x === ring[0]!.x && last.y === ring[0]!.y
      return { id: foundation.id, outline: closed ? ring.slice(0, -1) : ring }
    })
}

/**
 * The structure a floor's plan draws: its load-bearing walls, its beams, its slab spans and its
 * foundations. `floor` is the floor drawn (null on a plan that is no one floor's, which draws
 * every part) and `rooms` its rooms as drawn. Null when there is none of it to draw.
 */
export function floorStructure(plan: FloorPlan, floor: string | null, rooms: readonly StructureRoom[]): PlanStructure | null {
  const loadBearing = plan.walls.filter((wall) => wall.loadBearing === true && wall.virtual !== true && wall.railing !== true).map((wall) => wall.id)
  const beams = beamsOn(plan, floor)
  const spans = spansOn(plan, floor, rooms)
  const foundations = foundationsOn(plan, floor)
  if (loadBearing.length === 0 && beams.length === 0 && spans.length === 0 && foundations.length === 0) return null
  return { loadBearing, beams, spans, foundations }
}

/** Every point the structure draws through, for the drawing's extent. */
export function structureExtent(structure: PlanStructure): Vec2[] {
  return [
    ...structure.beams.flatMap((beam) => [...beam.sides[0], ...beam.sides[1]]),
    ...structure.foundations.flatMap((foundation) => foundation.outline),
  ]
}

/** Whether the plan states any structure a structure sheet draws: a load-bearing wall, a column, a grid, a beam, a slab span or a foundation. */
export function planHasStructure(plan: FloorPlan): boolean {
  const stated = plan.structure
  return (
    plan.walls.some((wall) => wall.loadBearing === true) ||
    (plan.columns ?? []).length > 0 ||
    (plan.grids ?? []).length > 0 ||
    (stated?.beams ?? []).length > 0 ||
    (stated?.spans ?? []).length > 0 ||
    (stated?.foundations ?? []).length > 0
  )
}
