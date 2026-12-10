/**
 * LVL-9: the marks a plan carries for its other drawings: where a section is cut and which way it
 * looks, where each elevation is seen from, and the level of each room's floor.
 *
 * - **A section mark** is the cut line as given, with the way it looks (`planSection`'s own frame),
 *   so the plan and the section say the same.
 * - **An elevation mark** stands outside each of the plan's four main sides (`planAxes`, SHT-4: the
 *   way most of its outside walls run), `elevationMarkOffset` beyond the drawing and its
 *   dimensions, looking at the building. It is named by the way that side faces: by the north the
 *   plan states, else by the drawing's own, north at the top (CNT-3). It also names the facade
 *   that draws that side (LVL-8, `planFacade`): the side of the drawing it is seen from.
 * - **A level mark** is each drawn room's floor level: its storey's (LVL-1) and its own offset
 *   (LVL-7), with whether the plan states the storey's elevation. ARE-90: an open outdoor space
 *   on the floor the site is drawn on, stating no offset, is marked at the ground under its label
 *   when the site gives the ground a shape; and the site's spot levels and every thing that states
 *   a level are marked there too (`spots`), each at its point, a thing's at its middle.
 * - **A schedule mark** (ARE-15) is each drawn room's and opening's mark in the schedules, as the
 *   caller gives them by id (the room's number, `D1`, `W1`): a room's at its label point, an
 *   opening's on the face of its wall away from a door's swing, or on a window's room side, so it
 *   is beside the part and clear of its symbol. A part the caller gives no mark has none.
 * - **An access mark** (SHT-27) is what the access measurements found, as the caller measured it
 *   and gives it by part id with its label: each way as a line through the rooms and the doors on
 *   it, each room's turning circle at its place and size, each door's label on the face of its
 *   wall away from its schedule mark, and each step at the door or opening it is at. Only what is
 *   on the floor drawn is placed; a way that leaves the floor is drawn in the pieces on it.
 * - **A set-out mark** (CNT-67) is each fixture's set-out on the floor drawn (`itemSetOut`): its
 *   centre line, from its back to its front, a dimension from the nearer wall face at its side to
 *   that line and one from the wall face behind it to its front.
 * - **An interior elevation mark** (SHT-72) is in each drawn room the caller names, at its label
 *   point, with an arrow at each wall the caller draws in elevation, the way out through it, and
 *   the view's number; with how far the room's floor runs on under the label point, so the mark
 *   is kept inside the room.
 *
 * Pure: where each mark is, in plan metres. How a mark looks is the viewer's.
 */

import type { FloorPlan } from './plan'
import type { Bounds, PlanDrawing } from './floorplan'
import { planAxes } from './dimensions'
import { floorElevations } from './elevations'
import { planFloors } from './floors'
import { bearingOf, compassPoint, planOrientation, type CompassPoint } from './orientation'
import { roomFloorOffset } from './steps'
import { limit } from './tolerances'
import type { Vec2 } from './vec2'
import { add, dot, scale } from './vec2'
import type { SectionLine } from './section'
import type { FacadeSide } from './facade'
import { sectionFrame } from './section'
import { pointInPolygon } from './innerPoint'
import { groundSurface, statesSlope } from './groundSurface'
import { siteFloors } from './site'
import { outdoorRoofed } from './outdoor'
import { itemSetOut } from './setOut'
import type { DoorLevelMark } from './doorLevels'
import { doorLevelMarks } from './doorLevels'

export interface SectionMark {
  /** The cut line as given. */
  readonly from: Vec2
  readonly to: Vec2
  /** The way the section looks, a unit direction on the plan. */
  readonly look: Vec2
  /** The section's name on the drawing. */
  readonly label: string
}

export interface ElevationMark {
  /** The way the side of the building it looks at faces, by the compass. */
  readonly faces: CompassPoint
  /** Whether that is the north the plan states, or the drawing's top taken as north. */
  readonly northStated: boolean
  /**
   * LVL-8: the facade that draws this side, `planFacade(plan, facade)` (`grid draw --facade`): the
   * side of the drawing, north at its top, nearest the way the mark looks from.
   */
  readonly facade: FacadeSide
  /** The middle of the mark. */
  readonly at: Vec2
  /** The way it looks: at the building, a unit direction on the plan. */
  readonly look: Vec2
}

export interface LevelMark {
  readonly room: string
  /** The room's label point, which the mark is drawn under. */
  readonly at: Vec2
  /** The top of the room's floor, in metres from the ground floor's floor level. */
  readonly level: number
  /** Whether the floor states its elevation (or stands at the datum, 0); otherwise worked out. */
  readonly stated: boolean
}

/** ARE-90: a level on the site: a spot level the site states, or a site thing's level (steps' and a ramp's two at their ends). */
export interface SpotMark {
  readonly at: Vec2
  readonly level: number
  /** The site thing's id, or null for a spot level. */
  readonly thing: string | null
}

/** ARE-15: a room's or an opening's mark, tied to its row in the schedules by the part's id. */
export interface ScheduleMark {
  readonly of: 'room' | 'opening'
  readonly id: string
  /** The mark as the schedule gives it: a room's number, an opening's `D1`, `W1` or `O1`. */
  readonly mark: string
  /** A room's label point, which the mark is drawn over; an opening's middle on the face of its wall the mark stands by. */
  readonly at: Vec2
  /** For an opening, the way out from that face, a unit direction on the plan; null for a room. */
  readonly out: Vec2 | null
}

/** ARE-15: the marks to draw, by part id, as the schedules number the parts. */
export interface ScheduleMarkLabels {
  readonly rooms: ReadonlyMap<string, string>
  readonly openings: ReadonlyMap<string, string>
}

/** SHT-27: the access measurements to mark, by part id, each with its words, as the caller measured them. */
export interface AccessMarkLabels {
  /** Each way: its rooms and the doors or openings between them, in walking order, by id. */
  readonly routes: readonly { readonly to: string; readonly stops: readonly string[] }[]
  readonly turning: readonly { readonly room: string; readonly at: Vec2; readonly diameter: number; readonly label: string; readonly short: boolean }[]
  readonly doors: readonly { readonly id: string; readonly label: string; readonly short: boolean }[]
  /** Each step, by the door or opening it is at. */
  readonly steps: readonly { readonly at: string; readonly label: string; readonly short: boolean }[]
}

/** SHT-27: the access marks of one floor's drawing, placed. `short` is under (a step: over) the person's own figure. */
export interface AccessMarks {
  /** Each run of a way on this floor, as points through its rooms' label points and its doors' middles. */
  readonly routes: readonly { readonly to: string; readonly points: readonly Vec2[] }[]
  readonly turning: readonly { readonly room: string; readonly at: Vec2; readonly radius: number; readonly label: string; readonly short: boolean }[]
  /** A door's label stands at `at`, on the face of its wall `out` points from. */
  readonly doors: readonly { readonly id: string; readonly at: Vec2; readonly out: Vec2; readonly label: string; readonly short: boolean }[]
  readonly steps: readonly { readonly id: string; readonly at: Vec2; readonly out: Vec2; readonly label: string; readonly short: boolean }[]
}

/** CNT-67: one set-out dimension: from the wall face to the point it sets out, and its length in metres. */
export interface SetOutDimension {
  /** `centre` for the centre line from the face at its side, `front` for its front from the face behind it. */
  readonly measures: 'centre' | 'front'
  readonly wall: string
  readonly from: Vec2
  readonly to: Vec2
  readonly value: number
}

/** CNT-67: one fixture's set-out on the drawn floor. */
export interface SetOutMark {
  readonly id: string
  /** Its centre line, from the middle of its back to the middle of its front. */
  readonly centreLine: readonly [Vec2, Vec2]
  /** The dimensions it is set out by: none, one or both, as the faces round it allow. */
  readonly dimensions: readonly SetOutDimension[]
}

export interface DrawingMarks {
  readonly section: SectionMark | null
  /** SHT-23: further sections, each with its own name, as a sheet marks them. Empty when none is asked for. */
  readonly sections: readonly SectionMark[]
  readonly elevations: readonly ElevationMark[]
  readonly levels: readonly LevelMark[]
  /** ARE-90: the site's spot levels and things' levels, on the floor the site is drawn on, when levels are asked for. */
  readonly spots: readonly SpotMark[]
  /** ARE-15: one per drawn room and opening the schedules give a mark. */
  readonly schedule: readonly ScheduleMark[]
  /** SHT-27: null when the access marks are not asked for. */
  readonly access: AccessMarks | null
  /** CNT-67: one per fixture on the floor drawn; empty when the set-out is not asked for. */
  readonly setOut: readonly SetOutMark[]
  /** VEW-117: the ground at each outside door of the floor that has a known ground; left out or empty when not asked for. */
  readonly doorLevels?: readonly DoorLevelMark[]
  /** SHT-72: one per drawn room the caller marks; left out or empty when not asked for. */
  readonly interiors?: readonly InteriorMark[]
}

/** SHT-72: one view of an interior elevation mark: the way it looks, out through the wall drawn, and its number. */
export interface InteriorMarkView {
  /** A unit direction on the plan. */
  readonly look: Vec2
  readonly label: string
}

/** SHT-72: the interior elevations of a room to mark, by its id. */
export interface InteriorMarkAsked {
  readonly room: string
  readonly views: readonly InteriorMarkView[]
}

/** SHT-72: an interior elevation mark, placed: under the room's label point, an arrow a view. */
export interface InteriorMark {
  readonly room: string
  /** The room's label point. */
  readonly at: Vec2
  /** How far the room's floor runs on straight down the drawing from `at`, in metres. */
  readonly below: number
  readonly views: readonly InteriorMarkView[]
}

/** SHT-23: a section line with the name the section is drawn under. */
export interface NamedSectionLine {
  readonly line: SectionLine
  readonly label: string
}

export interface DrawingMarksAsked {
  readonly section?: SectionLine | null
  /** SHT-23: more section lines, each marked with its own name. */
  readonly sections?: readonly NamedSectionLine[]
  readonly elevations?: boolean
  readonly levels?: boolean
  /** ARE-15: the schedules' marks, by part id. */
  readonly schedule?: ScheduleMarkLabels | null
  /** SHT-27: the access measurements, by part id. */
  readonly access?: AccessMarkLabels | null
  /** CNT-67: each fixture's set-out from the wall faces. */
  readonly setOut?: boolean
  /** VEW-117: the level of the ground at each outside door. */
  readonly doorLevels?: boolean
  /** SHT-72: the rooms whose walls are drawn in interior elevation, each with its views. */
  readonly interiors?: readonly InteriorMarkAsked[]
}

/**
 * The marks of one floor's drawing. `around` is what the plan's picture frames before the marks
 * (the drawing and its dimensions); an elevation mark stands outside it.
 */
export function drawingMarks(plan: FloorPlan, floor: string, drawing: PlanDrawing, around: Bounds, asked: DrawingMarksAsked): DrawingMarks {
  let section: SectionMark | null = null
  if (asked.section != null) {
    section = { from: asked.section.from, to: asked.section.to, look: sectionFrame(asked.section).look, label: 'A' }
  }
  const sections: SectionMark[] = (asked.sections ?? []).map(({ line, label }) => ({ from: line.from, to: line.to, look: sectionFrame(line).look, label }))

  const elevations: ElevationMark[] = []
  if (asked.elevations === true && drawing.walls.length > 0) {
    const axes = planAxes(drawing.walls)
    const orientation = planOrientation(plan)
    const corners: Vec2[] = [around.min, { x: around.max.x, y: around.min.y }, around.max, { x: around.min.x, y: around.max.y }]
    const centre: Vec2 = { x: (around.min.x + around.max.x) / 2, y: (around.min.y + around.max.y) / 2 }
    const offset = limit('elevationMarkOffset')
    for (const side of [scale(axes.v, -1), axes.u, axes.v, scale(axes.u, -1)]) {
      const reach = Math.max(...corners.map((c) => dot(c, side))) - dot(centre, side)
      const bearing = bearingOf(side, orientation, orientation.north ?? 0) ?? 0
      elevations.push({ faces: compassPoint(bearing), northStated: orientation.north !== null, facade: facadeSideOf(side), at: add(centre, scale(side, reach + offset)), look: scale(side, -1) })
    }
  }

  const levels: LevelMark[] = []
  const spots: SpotMark[] = []
  if (asked.levels === true) {
    const storey = floorElevations(plan).floors.get(floor)
    const stated = planFloors(plan).find((f) => f.id === floor)?.elevation !== undefined || (storey?.floorLevel ?? 0) === 0
    const byId = new Map(plan.rooms.map((room) => [room.id, room] as const))
    // ARE-90: the ground's shape, read only on the floor the site is drawn on, and only when the site gives it one.
    const site = plan.site
    const surface = site !== undefined && statesSlope(plan) && siteFloors(plan).includes(floor) ? groundSurface(plan) : null
    for (const room of drawing.rooms) {
      const own = byId.get(room.id)
      const offset = own === undefined ? 0 : roomFloorOffset(own)
      const onGround = surface !== null && own !== undefined && own.floorOffset === undefined && outdoorRoofed(own) === false
      levels.push({ room: room.id, at: room.labelAt, level: onGround ? surface.at(room.labelAt) : (storey?.floorLevel ?? 0) + offset, stated })
    }
    if (site !== undefined && ((site.spotLevels ?? []).length > 0 || (site.things ?? []).some((t) => t.level !== undefined || t.levels !== undefined)) && siteFloors(plan).includes(floor)) spots.push(...spotMarks(site))
  }

  return {
    section, sections, elevations, levels, spots,
    schedule: asked.schedule == null ? [] : scheduleMarks(drawing, asked.schedule),
    access: asked.access == null ? null : accessMarks(drawing, asked.access),
    setOut: asked.setOut === true ? setOutMarks(plan, floor) : [],
    doorLevels: asked.doorLevels === true ? doorLevelMarks(plan, floor, drawing) : [],
    ...((asked.interiors ?? []).length === 0 ? {} : { interiors: interiorMarks(drawing, asked.interiors!) }),
  }
}

/** SHT-72: an interior elevation mark in each drawn room asked for, at its label point. */
function interiorMarks(drawing: PlanDrawing, asked: readonly InteriorMarkAsked[]): InteriorMark[] {
  return asked.flatMap((one) => {
    const room = drawing.rooms.find((r) => r.id === one.room)
    if (room === undefined || one.views.length === 0) return []
    return [{ room: room.id, at: room.labelAt, below: downTo(room.labelAt, room.polygon), views: one.views }]
  })
}

/** How far straight down the drawing (y falling) from `at` the outline is first met, in metres; 0 when it is not. */
function downTo(at: Vec2, polygon: readonly Vec2[]): number {
  let nearest = Infinity
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!
    if ((a.x - at.x) * (b.x - at.x) > 0 || a.x === b.x) return
    const y = a.y + ((at.x - a.x) / (b.x - a.x)) * (b.y - a.y)
    if (y <= at.y) nearest = Math.min(nearest, at.y - y)
  })
  return Number.isFinite(nearest) ? nearest : 0
}

/** CNT-67: the set-out of each fixture on `floor`: its centre line and the dimensions to it. */
function setOutMarks(plan: FloorPlan, floor: string): SetOutMark[] {
  return itemSetOut(plan, { floor, groups: ['fixture'] }).map((row) => {
    const half = scale(row.front, row.depth / 2)
    const dimensions: SetOutDimension[] = []
    if (row.side !== null) dimensions.push({ measures: 'centre', wall: row.side.wall, from: row.side.at, to: row.at, value: row.side.centre })
    if (row.back !== null) dimensions.push({ measures: 'front', wall: row.back.wall, from: row.back.at, to: row.back.frontAt, value: row.back.front })
    return { id: row.id, centreLine: [add(row.at, scale(half, -1)), add(row.at, half)], dimensions }
  })
}

/**
 * SHT-27: the access marks on the drawn floor. A way's stops are placed at a room's label point
 * and an opening's middle; a stop not on this floor breaks the way into the runs that are. A
 * door's and a step's label stand on the face away from the schedule mark's (`markSide`).
 */
function accessMarks(drawing: PlanDrawing, labels: AccessMarkLabels): AccessMarks {
  const roomAt = new Map(drawing.rooms.map((room) => [room.id, room.labelAt] as const))
  const openings = new Map(drawing.openings.map((opening) => [opening.id, opening] as const))
  const middleOf = (opening: PlanDrawing['openings'][number]): Vec2 => scale(add(opening.from, opening.to), 0.5)
  const pointOf = (id: string): Vec2 | undefined => {
    const opening = openings.get(id)
    return opening === undefined ? roomAt.get(id) : middleOf(opening)
  }
  const routes: { to: string; points: Vec2[] }[] = []
  for (const route of labels.routes) {
    let run: Vec2[] = []
    const close = (): void => {
      if (run.length >= 2) routes.push({ to: route.to, points: run })
      run = []
    }
    for (const stop of route.stops) {
      const p = pointOf(stop)
      if (p === undefined) close()
      else run.push(p)
    }
    close()
  }
  const placed = (id: string): { at: Vec2; out: Vec2 } | null => {
    const opening = openings.get(id)
    if (opening === undefined) return null
    const middle = middleOf(opening)
    const out = scale(markSide(drawing, opening, middle), -1)
    return { at: add(middle, scale(out, opening.thickness / 2)), out }
  }
  const doors: AccessMarks['doors'][number][] = []
  for (const door of labels.doors) {
    const at = placed(door.id)
    if (at !== null && !doors.some((d) => d.id === door.id)) doors.push({ id: door.id, ...at, label: door.label, short: door.short })
  }
  const steps: AccessMarks['steps'][number][] = []
  for (const step of labels.steps) {
    const at = placed(step.at)
    if (at !== null && !steps.some((s) => s.id === step.at && s.label === step.label)) steps.push({ id: step.at, ...at, label: step.label, short: step.short })
  }
  const turning = labels.turning.filter((t) => roomAt.has(t.room)).map((t) => ({ room: t.room, at: t.at, radius: t.diameter / 2, label: t.label, short: t.short }))
  return { routes, turning, doors, steps }
}

/** ARE-15: each drawn room's and opening's mark, in the drawing's order. */
function scheduleMarks(drawing: PlanDrawing, labels: ScheduleMarkLabels): ScheduleMark[] {
  const out: ScheduleMark[] = []
  for (const room of drawing.rooms) {
    const mark = labels.rooms.get(room.id)
    if (mark !== undefined) out.push({ of: 'room', id: room.id, mark, at: room.labelAt, out: null })
  }
  const seen = new Set<string>()
  for (const opening of drawing.openings) {
    const mark = labels.openings.get(opening.id)
    if (mark === undefined || seen.has(opening.id)) continue
    seen.add(opening.id)
    const middle = scale(add(opening.from, opening.to), 0.5)
    const side = markSide(drawing, opening, middle)
    out.push({ of: 'opening', id: opening.id, mark, at: add(middle, scale(side, opening.thickness / 2)), out: side })
  }
  return out
}

/**
 * The face of an opening's wall its mark stands by: a door's, away from the face it swings to
 * (C2: `left` is the face the normal points at), so the mark is clear of its leaf; a window's or
 * a doorless opening's, the face a room is on, tried one wall's thickness from the middle.
 */
function markSide(drawing: PlanDrawing, opening: PlanDrawing['openings'][number], middle: Vec2): Vec2 {
  const n = opening.normal
  if (opening.type === 'door' && opening.swing !== undefined) return opening.swing === 'left' ? scale(n, -1) : n
  const inRoom = (side: Vec2): boolean => {
    const p = add(middle, scale(side, opening.thickness))
    return drawing.rooms.some((room) => pointInPolygon(p, room.polygon, room.holes))
  }
  return inRoom(n) || !inRoom(scale(n, -1)) ? n : scale(n, -1)
}

/** The side of the drawing a direction on the plan points to most: +y is north, the drawing's top. */
function facadeSideOf(out: Vec2): FacadeSide {
  if (Math.abs(out.y) >= Math.abs(out.x)) return out.y >= 0 ? 'north' : 'south'
  return out.x >= 0 ? 'east' : 'west'
}

/** ARE-90: the site's spot levels, and each thing's level at its middle (steps' and a ramp's two at the ends of their line). */
function spotMarks(site: NonNullable<FloorPlan['site']>): SpotMark[] {
  const out: SpotMark[] = []
  for (const spot of site.spotLevels ?? []) if (Number.isFinite(spot.at[0]) && Number.isFinite(spot.at[1])) out.push({ at: { x: spot.at[0], y: spot.at[1] }, level: spot.level, thing: null })
  for (const thing of site.things ?? []) {
    const points = (thing.points ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    if (thing.levels !== undefined && points.length >= 2) {
      const [first, last] = [points[0]!, points.at(-1)!]
      out.push({ at: { x: first[0], y: first[1] }, level: thing.levels[0], thing: thing.id }, { at: { x: last[0], y: last[1] }, level: thing.levels[1], thing: thing.id })
      continue
    }
    if (thing.level === undefined) continue
    const at = thing.at !== undefined ? { x: thing.at[0], y: thing.at[1] } : points.length === 0 ? null : middleOf(points)
    if (at !== null) out.push({ at, level: thing.level, thing: thing.id })
  }
  return out
}

/** The middle of a thing's points: inside an area, on a line's middle piece. */
function middleOf(points: readonly (readonly [number, number])[]): Vec2 {
  if (points.length >= 3) {
    const ring = points.map(([x, y]) => ({ x, y }))
    const c = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length }
    if (pointInPolygon(c, ring)) return c
  }
  const i = Math.floor((points.length - 1) / 2)
  const [a, b] = [points[i]!, points[Math.min(points.length - 1, i + 1)]!]
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }
}

/** The points the marks reach on the plan, for the picture to frame them too. */
export function marksExtent(marks: DrawingMarks): Vec2[] {
  return [...(marks.section === null ? [] : [marks.section.from, marks.section.to]), ...marks.sections.flatMap((m) => [m.from, m.to]), ...marks.elevations.map((m) => m.at)]
}
