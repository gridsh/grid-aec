/**
 * SHT-94 (K11, F11, F13): Grid's drawings agree with the plan and with each other. Every
 * elevation, section, structure plan and roof plan is drawn from the one plan, so two that differ
 * are Grid's own fault. This check draws each the set holds as a part (`sheet/parts/`), reads it
 * (`readDrawings`): its anchors for what it prints (its level marks, its doors and windows, its
 * grid lines, its columns, the falls of its roofs) and its cut for what it draws through (a
 * section's roofs, walls, stairs and columns), and holds each against the plan (`planFacts`) and
 * the others (`compareDrawings`):
 *
 * - `drawing/level-differs`: a floor's level, a roof's eaves, ridge or top, or a parapet's top
 *   that a drawing writes or draws away from the plan's by more than `setLength`, or from the
 *   same level on another drawing; and an elevation whose roof and parapets stop short of, or
 *   rise past, the plan's highest roof or parapet;
 * - `drawing/roof-differs`: a section's roof at its cut away from the plan's roof there (its
 *   underside, along its slopes and at its eaves and ridge), a wall cut or seen beyond it drawn up
 *   past the roof's top, or a fall on the roof plan at a pitch no roof of the plan has (to
 *   `drawnPitch`);
 * - `drawing/opening-differs`: a door's or window's place across an elevation, a section or a
 *   structure plan, or its sill or head, away from the plan's by more than `setLength`, or a door
 *   or window of an outside wall that faces the side missing from the side's elevation, or one a
 *   section's line cuts missing from the section;
 * - `drawing/mirrored`: an elevation whose doors, windows, columns and grid lines run from left to
 *   right in the reverse of their order on the plan seen from outside, or a structure plan whose
 *   columns and openings run in the reverse of the plan's, across or up it;
 * - `drawing/stair-differs`: a section through a stair drawn with another number of risers than
 *   the plan's stair, a landing cut at another level, place or depth, or a top flight that does
 *   not reach the floor it serves;
 * - `drawing/post-missing`: a column a section's line cuts that the section does not draw, or one
 *   of a floor that its structure plan does not.
 *
 * Each finding names the drawing and the figure it gives, and the plan's figure with the drawings
 * that agree with it. Grid draws each drawing from the plan, so each fix is a report of the plan.
 * A plan of more walls than `chainDrawingsWallsMost` has its drawings told, not compared:
 * `drawing/not-compared` warns, as the chains check does.
 *
 * The plan's figures are worked out here from the model, not from the drawings: the floors'
 * levels as they stack (`floorElevations`), each roof as its floor states it (`floorRoofShape`,
 * `planEnvelope`), each opening on its wall's axis, each column's footprint and each stair as it
 * is laid out (`planStairs`), in the plan as it will be after the work.
 */
import {
  brokenOnFloor,
  columnFootprint,
  cross,
  dot,
  floorElevations,
  floorRoofShape,
  indexPlan,
  isCurved,
  limit,
  outdoorIds,
  planEnvelope,
  planFacade,
  planFloors,
  planGrid,
  planHasStructure,
  planInState,
  planSection,
  planStairs,
  roofHeightAt,
  soundColumns,
  stretchAt,
  tolerance,
  validatePlan,
  wallExposure,
  wallSides,
  withPatterns,
  type FacadeSide,
  type FloorRoof,
  type PlanSection,
  type RoofShapeOverFloor,
  type SectionLine,
  type StairLayout,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { COMPASS_SIDES, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { showLength, type Display } from '@ongrid/floorplan/types/units'
import type { MultiPolygon } from 'polygon-clipping'
import type { PartAnchors, PartBox, PlanAnchors, RoofAnchors, SideAnchors } from '../../sheet/parts/contract'
import { drawElevationPart } from '../../sheet/parts/elevationPart'
import { partBox } from '../../sheet/parts/layered'
import { drawFloorPart, PartRefused, type StructureOf } from '../../sheet/parts/planPart'
import { drawRoofPart } from '../../sheet/parts/roofPart'
import { drawSectionPart } from '../../sheet/parts/sectionPart'
import type { Matrix } from '../../sheet/parts/transform'
import { sheetSectionLines } from '../../sheet/sideDrawings'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

// ── What a drawing is read as ────────────────────────────────────────────────────────────────

/** What a level of a drawing marks: a floor, a sloped roof's eaves or ridge, a flat roof's top, a parapet's top, or (an elevation's) the top of its roofs and parapets. */
export type DrawnLevelKind = 'floor' | 'eaves' | 'ridge' | 'roof' | 'parapet' | 'top'

/** A level a drawing gives: what it marks, of which floor, the level it gives in metres, and the height it is drawn at, where it is drawn as a line. */
export interface DrawnLevel {
  readonly kind: DrawnLevelKind
  readonly floor: string | null
  readonly level: number
  readonly drawnAt?: number
}

/** A door or window as a drawing gives it: across it from `from` to `to`, and its sill and head in metres from the datum. */
export interface DrawnOpening {
  readonly id: string
  readonly from: number
  readonly to: number
  readonly sill: number
  readonly head: number
  /** Its head is drawn where its wall's top leaves it, not at its own: only its sill is held. */
  readonly headCut?: true
}

/** Something a drawing places across it, for the order it runs in: an opening, a column or a grid line, at its middle. */
export interface DrawnMark {
  readonly kind: 'opening' | 'column' | 'grid'
  readonly id: string
  readonly at: number
}

/** A part a section cuts, or a wall's face seen beyond the cut: its rings, `x` across and `y` up. */
export interface DrawnCut {
  readonly kind: 'roof' | 'wall' | 'beyond'
  readonly id: string
  readonly floor: string
  readonly rings: readonly (readonly Vec2[])[]
  /** A face beyond the cut: how far beyond it, in metres. */
  readonly depth?: number
}

/** A stair a section cuts or sees: the levels of the treads and landings it draws, and each piece cut, with the level of its top. */
export interface DrawnStair {
  readonly id: string
  readonly levels: readonly number[]
  readonly pieces: readonly { readonly from: number; readonly to: number; readonly top: number }[]
}

/** A drawing as read: what it gives, in metres, in its own frame across and up. */
export interface Drawing {
  readonly kind: 'elevation' | 'section' | 'structure' | 'roof'
  /** The side (`south`), the section's name, the floor of a structure plan, `all` for the roof plan. */
  readonly name: string
  readonly levels: readonly DrawnLevel[]
  readonly openings: readonly DrawnOpening[]
  /** The plan's points as the drawing measures across it: `x = (p − origin) · along`; `look` the way a section looks. */
  readonly axis: { readonly origin: Vec2; readonly along: Vec2; readonly look: Vec2; readonly length: number } | null
  readonly marks: readonly DrawnMark[]
  readonly cuts: readonly DrawnCut[]
  readonly stairs: readonly DrawnStair[]
  /** The columns it draws, by id. */
  readonly posts: readonly string[]
  /** A structure plan's columns and openings, at their middles on the plan. */
  readonly placed: readonly { readonly kind: 'opening' | 'column'; readonly id: string; readonly at: Vec2 }[]
  /** The roof plan's falls, each its pitch in degrees. */
  readonly pitches: readonly number[]
  /** The ground's level an elevation or a section draws. */
  readonly ground: number | null
}

const EMPTY: Omit<Drawing, 'kind' | 'name'> = { levels: [], openings: [], axis: null, marks: [], cuts: [], stairs: [], posts: [], placed: [], pitches: [], ground: null }

// ── Reading the drawings ─────────────────────────────────────────────────────────────────────

/** The way each side lies from the building, on the plan (north up). */
const OUT: Readonly<Record<FacadeSide, Vec2>> = { north: { x: 0, y: 1 }, east: { x: 1, y: 0 }, south: { x: 0, y: -1 }, west: { x: -1, y: 0 } }

/** Left to right as a side is seen from outside, looking back at the building: the right hand. */
export const seenAcross = (side: FacadeSide): Vec2 => ({ x: -OUT[side].y + 0, y: OUT[side].x + 0 })

/** The inverse of an affine map `[a, b, c, d, e, f]`, or null where it flattens the plane. */
function inverseOf(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f] = m
  const det = a * d - b * c
  if (Math.abs(det) <= tolerance('noArea')) return null
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}

const applied = (m: Matrix, p: { readonly x: number; readonly y: number }): Vec2 => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] })

/** A box in part millimetres back in the drawing's metres: its least and most across and up. */
function boxBack(back: Matrix, box: PartBox): { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly middle: Vec2 } {
  const a = applied(back, { x: box.x, y: box.y })
  const b = applied(back, { x: box.x + box.width, y: box.y + box.height })
  return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
}

/** A side part's doors and windows back in metres, one box round each opening's pieces. */
function openingsBack(back: Matrix, anchors: SideAnchors, headCut: ReadonlySet<string>): DrawnOpening[] {
  const byId = new Map<string, { from: number; to: number; sill: number; head: number }>()
  for (const o of anchors.openings) {
    const box = boxBack(back, o.box)
    const kept = byId.get(o.id)
    byId.set(o.id, kept === undefined ? { from: box.x0, to: box.x1, sill: box.y0, head: box.y1 } : { from: Math.min(kept.from, box.x0), to: Math.max(kept.to, box.x1), sill: Math.min(kept.sill, box.y0), head: Math.max(kept.head, box.y1) })
  }
  return [...byId].map(([id, o]) => ({ id, ...o, ...(headCut.has(id) ? { headCut: true as const } : {}) }))
}

/** The levels a side part writes, each with the height its line is drawn at; the first written for each value. */
function writtenLevels(back: Matrix, anchors: SideAnchors): Map<string, number> {
  const out = new Map<string, number>()
  for (const level of anchors.levels ?? []) {
    const key = level.value.toFixed(3)
    if (!out.has(key)) out.set(key, applied(back, { x: 0, y: level.y }).y)
  }
  return out
}

/** The height a level is drawn at, from the marks written: the one written for its value to the millimetre. */
function drawnAtOf(written: ReadonlyMap<string, number>, level: number): number | undefined {
  return written.get(level.toFixed(3))
}

/** Draws a part, or null where the plan has none of it to draw. */
function drawnOrNull<T>(draw: () => T): T | null {
  try {
    return draw()
  } catch (error) {
    if (error instanceof PartRefused) return null
    throw error
  }
}

/** The scale the drawings are read at: any draws the same figures. */
const READ_SCALE = 50

/** An elevation, read: its level marks, the top of its roofs and parapets, its doors and windows, and what runs across it. */
export function readElevation(plan: FloorPlan, side: FacadeSide, scale = READ_SCALE): Drawing | null {
  const part = drawnOrNull(() => drawElevationPart(plan, { kind: 'elevation', side, scale, layers: { levels: 'both', grids: true } }, ''))
  if (part === null) return null
  const back = inverseOf(part.anchors.transform)
  if (back === null) return null
  const anchors = part.anchors.anchors as SideAnchors
  const facade = planFacade(plan, side)
  if (facade.extent === null) return null
  const written = writtenLevels(back, anchors)
  const levels: DrawnLevel[] = facade.marks
    .filter((mark) => mark.kind !== 'ground')
    .map((mark) => {
      const at = drawnAtOf(written, mark.level)
      return { kind: mark.kind as DrawnLevelKind, floor: mark.floor, level: mark.level, ...(at === undefined ? {} : { drawnAt: at }) }
    })
  const roofTops = facade.faces.filter((face) => face.kind === 'roof' || face.kind === 'parapet' || face.kind === 'roof-plane').map((face) => face.top)
  if (roofTops.length > 0) levels.push({ kind: 'top', floor: null, level: Math.max(...roofTops) })
  const headCut = new Set(facade.faces.flatMap((face) => face.openings).filter((o) => o.outline !== undefined).map((o) => o.id))
  // Places across it from its walls' left end, as a person reads them off the drawing.
  const walls = facade.faces.filter((face) => face.kind === 'wall')
  const left = walls.length === 0 ? facade.extent.u0 : Math.min(...walls.map((face) => face.u0))
  const openings = openingsBack(back, anchors, headCut).map((o) => ({ ...o, from: o.from - left, to: o.to - left }))
  const marks: DrawnMark[] = [
    ...openings.map((o) => ({ kind: 'opening' as const, id: o.id, at: (o.from + o.to) / 2 })),
    ...facade.faces.filter((face) => face.kind === 'column' && face.column !== undefined).map((face) => ({ kind: 'column' as const, id: face.column!, at: (face.u0 + face.u1) / 2 - left })),
    ...(anchors.grids ?? []).map((grid) => ({ kind: 'grid' as const, id: `${grid.grid}:${grid.name}`, at: applied(back, { x: grid.x, y: 0 }).x - left })),
  ]
  const along = seenAcross(side)
  const origin = { x: along.x * left, y: along.y * left }
  return { ...EMPTY, kind: 'elevation', name: side, levels, openings, marks, axis: { origin, along, look: { x: -OUT[side].x, y: -OUT[side].y }, length: facade.extent.u1 - left }, ground: facade.ground.level }
}

/** A section, read: its level marks, its roofs and walls cut and seen, its doors and windows, its stairs and its columns. */
export function readSection(plan: FloorPlan, label: string, line: SectionLine, scale = READ_SCALE): Drawing | null {
  const part = drawnOrNull(() => drawSectionPart(plan, { kind: 'section', section: label, scale, layers: { levels: 'both' } }, ''))
  if (part === null) return null
  const back = inverseOf(part.anchors.transform)
  if (back === null) return null
  const anchors = part.anchors.anchors as SideAnchors
  const section = planSection(plan, line)
  const written = writtenLevels(back, anchors)
  const levels: DrawnLevel[] = []
  for (const floor of anchors.floors ?? []) levels.push({ kind: 'floor', floor: floor.floor, level: floor.level, drawnAt: applied(back, { x: 0, y: floor.y }).y })
  for (const roof of anchors.roofs ?? []) {
    const at = drawnAtOf(written, roof.level)
    levels.push({ kind: roof.line === 'top' ? 'roof' : roof.line, floor: roof.floor, level: roof.level, ...(at === undefined ? {} : { drawnAt: at }) })
  }
  for (const roof of section.roofs) if (roof.parapet !== undefined) levels.push({ kind: 'parapet', floor: roof.floor, level: roof.parapet })
  const headCut = new Set((section.aboveTop ?? []).map((a) => a.opening))
  const cuts: DrawnCut[] = [
    ...section.parts.filter((p) => p.kind === 'roof' || p.kind === 'wall').map((p) => ({ kind: p.kind as 'roof' | 'wall', id: p.id, floor: p.floor, rings: p.rings })),
    ...section.beyond.filter((face) => face.kind === 'wall' && face.pieces.length > 0).map((face) => ({ kind: 'beyond' as const, id: face.id, floor: face.floor, rings: face.pieces.map((piece) => piece.outline), depth: face.depth })),
  ]
  return {
    ...EMPTY,
    kind: 'section',
    name: label,
    levels,
    openings: openingsBack(back, anchors, headCut),
    axis: { origin: section.start, along: section.right, look: section.look, length: section.length },
    cuts,
    stairs: stairsDrawn(section),
    posts: [...new Set(section.parts.filter((p) => p.kind === 'column').map((p) => p.id))],
    ground: section.ground.level,
  }
}

/** The tops of a ring's treads and landings: the edges it runs back along, right to left, level. */
function topsOf(ring: readonly Vec2[]): { readonly level: number; readonly from: number; readonly to: number }[] {
  const out: { level: number; from: number; to: number }[] = []
  const flat = tolerance('chainSliver') / 10
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    if (Math.abs(a.y - b.y) <= flat && b.x < a.x - flat) out.push({ level: (a.y + b.y) / 2, from: b.x, to: a.x })
  }
  return out
}

/** Each stair a section cuts or sees: its treads' and landings' tops, from its cut and its faces beyond. */
function stairsDrawn(section: PlanSection): DrawnStair[] {
  const byId = new Map<string, { levels: number[]; pieces: { from: number; to: number; top: number }[] }>()
  const of = (id: string): { levels: number[]; pieces: { from: number; to: number; top: number }[] } => {
    const kept = byId.get(id) ?? { levels: [], pieces: [] }
    byId.set(id, kept)
    return kept
  }
  for (const part of section.parts.filter((p) => p.kind === 'stair')) {
    for (const ring of part.rings) {
      const tops = topsOf(ring)
      of(part.id).levels.push(...tops.map((t) => t.level))
      if (tops.length > 0) of(part.id).pieces.push({ from: Math.min(...ring.map((p) => p.x)), to: Math.max(...ring.map((p) => p.x)), top: Math.max(...tops.map((t) => t.level)) })
    }
  }
  for (const face of section.beyond.filter((f) => f.kind === 'stair')) for (const piece of face.pieces) of(face.id).levels.push(...topsOf(piece.outline).map((t) => t.level))
  return [...byId].map(([id, drawn]) => ({ id, levels: distinct(drawn.levels), pieces: drawn.pieces }))
}

/** Levels to the millimetre, each once, lowest first. */
function distinct(levels: readonly number[]): number[] {
  const out: number[] = []
  for (const level of [...levels].sort((a, b) => a - b)) if (out.length === 0 || level - out[out.length - 1]! > tolerance('setLength') / 5) out.push(level)
  return out
}

/**
 * What a floor's structure plan draws, as the structure part draws it (`sheet/parts/structurePart.ts`):
 * the floor's plan part from the plan without its fixtures. Drawn here with the plan part's own
 * drawer, not the structure part's: that one loads the structure sheet's family, and the sheets'
 * families load `grid ci`'s checks, this one among them, before they are made.
 */
const withoutFixtures: StructureOf = (plan) => {
  if (plan.items === undefined) return plan
  const { items: _items, ...rest } = plan
  void _items
  return rest
}

/** A floor's structure plan, read: its columns and its doors and windows, at their middles on the plan. */
export function readStructure(plan: FloorPlan, floor: string, scale = READ_SCALE): Drawing | null {
  if (!planHasStructure(plan)) return null
  const part = drawnOrNull(() => drawFloorPart(plan, { kind: 'plan', scale, floor, layers: { furniture: false } }, '', withoutFixtures))
  if (part === null) return null
  const back = inverseOf(part.anchors.transform)
  if (back === null) return null
  const columns = (part.drawing.columns ?? []).map((column) => ({ id: column.id, box: partBox(part.anchors.transform, column.outline) }))
  const placed = [
    ...columns.map((c) => ({ kind: 'column' as const, id: c.id, at: boxBack(back, c.box).middle })),
    ...(part.anchors.anchors as PlanAnchors).openings.map((o) => ({ kind: 'opening' as const, id: o.id, at: boxBack(back, o.box).middle })),
  ]
  return { ...EMPTY, kind: 'structure', name: floor, posts: [...new Set(columns.map((c) => c.id))], placed }
}

/** The roof plan, read: the pitch of each fall it draws. */
export function readRoofPlan(plan: FloorPlan, scale = READ_SCALE): Drawing | null {
  const part = drawnOrNull(() => drawRoofPart(plan, { kind: 'roof', scale, layers: { falls: true } }, ''))
  if (part === null) return null
  const anchors = (part.anchors as PartAnchors).anchors as RoofAnchors
  return { ...EMPTY, kind: 'roof', name: 'all', pitches: (anchors.falls ?? []).map((fall) => fall.pitch) }
}

/** Which drawings to read: the sides, the sections by name, the floors' structure plans, and the roof plan. */
export interface DrawingsAsked {
  readonly elevations?: readonly FacadeSide[]
  readonly sections?: readonly string[]
  readonly structure?: readonly string[]
  readonly roof?: boolean
}

/** The drawings asked, each read from the plan; those the plan has none of are left out. */
export function readDrawings(plan: FloorPlan, asked: DrawingsAsked, scale = READ_SCALE): Drawing[] {
  const out: Drawing[] = []
  for (const side of asked.elevations ?? []) {
    const read = readElevation(plan, side, scale)
    if (read !== null) out.push(read)
  }
  const lines = sheetSectionLines(plan)
  for (const label of asked.sections ?? []) {
    const cut = lines.find((l) => l.label === label)
    const read = cut === undefined ? null : readSection(plan, cut.label, cut.line, scale)
    if (read !== null) out.push(read)
  }
  for (const floor of asked.structure ?? []) {
    const read = readStructure(plan, floor, scale)
    if (read !== null) out.push(read)
  }
  if (asked.roof === true) {
    const read = readRoofPlan(plan, scale)
    if (read !== null) out.push(read)
  }
  return out
}

/** Every drawing Grid's own set holds of the plan: its four sides, its sections, each floor's structure plan and its roof plan. */
export function everyDrawing(plan: FloorPlan): DrawingsAsked {
  return {
    elevations: COMPASS_SIDES as readonly FacadeSide[],
    sections: sheetSectionLines(plan).map((l) => l.label),
    structure: planFloors(plan).map((f) => f.id),
    roof: true,
  }
}

// ── The plan's own figures ───────────────────────────────────────────────────────────────────

/** A roof of the plan: over which floor, at what levels, over what on plan. */
export interface PlanRoof {
  readonly floor: string
  readonly floorLevel: number
  /** The underside at the walls: a flat roof's, a sloped roof's eaves. */
  readonly bottom: number
  readonly thickness: number
  readonly shape: RoofShapeOverFloor | null
  readonly pieces: MultiPolygon
  /** LVL-31: the flat roof beside a roof over part of its floor. */
  readonly flat: { readonly pieces: MultiPolygon; readonly bottom: number } | null
  readonly eaves: number | null
  readonly ridge: number | null
  /** A flat roof's top. */
  readonly top: number | null
  readonly parapet: number | null
  /** The highest the roof, or its parapet, reaches. */
  readonly highest: number
}

/** A door or window of the plan: its ends on its wall's axis, its sill and head from the datum, and the way its wall's outside faces. */
export interface PlanOpening {
  readonly id: string
  readonly floor: string
  readonly wall: string
  readonly a: Vec2
  readonly b: Vec2
  readonly sill: number
  readonly head: number
  readonly outward: Vec2 | null
  /** The sides whose elevation shows it: its wall's outside turns to the side, and no wall of its floor stands in front of it. */
  readonly seen: readonly FacadeSide[]
  readonly thickness: number
}

export interface PlanFacts {
  readonly floors: ReadonlyMap<string, number>
  readonly roofs: readonly PlanRoof[]
  readonly openings: ReadonlyMap<string, PlanOpening>
  readonly columns: readonly { readonly id: string; readonly floor: string; readonly footprint: readonly Vec2[]; readonly at: Vec2 }[]
  readonly stairs: readonly StairLayout[]
  readonly grids: readonly { readonly id: string; readonly from: Vec2; readonly to: Vec2 }[]
  readonly pitches: readonly number[]
  /** The walls a floor's parapet rises from: its outside walls, by id. */
  readonly parapetWalls: ReadonlySet<string>
}

const middleOf = (points: readonly Vec2[]): Vec2 => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length })

/** Whether a wall's outside turns to a side: within `nearlyParallel` of the side's own way. */
function turnsTo(outward: Vec2, side: FacadeSide): boolean {
  const out = OUT[side]
  return dot(outward, out) > 0 && Math.abs(cross(outward, out)) <= tolerance('nearlyParallel')
}

/** Whether a wall stands in front of a point, looking back from a side: the way out from it toward the side crosses one. */
function hidden(from: Vec2, way: Vec2, walls: readonly FloorPlan['walls'][number][]): boolean {
  for (const wall of walls) {
    const a = { x: wall.start[0], y: wall.start[1] }
    const d = { x: wall.end[0] - a.x, y: wall.end[1] - a.y }
    const turn = cross(way, d)
    if (Math.abs(turn) <= tolerance('parallel')) continue
    const w = { x: a.x - from.x, y: a.y - from.y }
    const t = cross(w, d) / turn
    const s = cross(w, way) / turn
    if (t > 0 && s >= 0 && s <= 1) return true
  }
  return false
}

/** The plan's own figures, from the model, as it will be after the work. */
export function planFacts(stated: FloorPlan): PlanFacts {
  const plan = planInState(withPatterns(stated), 'after')
  const elevations = floorElevations(plan)
  const floors = new Map<string, number>()
  for (const [id, storey] of elevations.floors) floors.set(id, storey.floorLevel)
  const floorOf = (id: string | undefined): string => id ?? planFloors(plan)[0]?.id ?? 'ground'
  const roofs: PlanRoof[] = []
  const parapetWalls = new Set<string>()
  for (const env of planEnvelope(plan).floors) {
    const roof: FloorRoof | null = env.roof
    if (roof === null) continue
    const floorLevel = floors.get(env.floor) ?? 0
    const shape = roof.shape === null ? null : floorRoofShape(plan, env.floor)
    const sloped = shape !== null && shape.planes.length > 0
    const top = sloped ? null : roof.bottom + roof.thickness
    const parapet = roof.parapet === null ? null : roof.bottom + roof.thickness + roof.parapet.height
    if (roof.parapet !== null) for (const wall of plan.walls) if (floorOf(wall.floor) === env.floor && wall.kind === 'exterior') parapetWalls.add(wall.id)
    const ridge = sloped ? floorLevel + shape.top : null
    roofs.push({
      floor: env.floor,
      floorLevel,
      bottom: roof.bottom,
      thickness: roof.thickness,
      shape: sloped ? shape : null,
      pieces: roof.pieces,
      flat: roof.flat ?? null,
      eaves: sloped ? floorLevel + shape.roof.eaves : null,
      ridge,
      top,
      parapet,
      highest: Math.max(parapet ?? -Infinity, top ?? -Infinity, ridge === null ? -Infinity : ridge + roof.thickness),
    })
  }
  const index = indexPlan(plan)
  const outdoor = outdoorIds(plan)
  // The parts the plan's check leaves out of every drawing: a window taller than its wall, a wall that is not one.
  const broken = validatePlan(plan).broken
  const solid = plan.walls.filter((w) => w.virtual !== true && !broken.has(w.id) && !isCurved(w))
  const openings = new Map<string, PlanOpening>()
  for (const opening of plan.openings) {
    const wall = plan.walls.find((w) => w.id === opening.wall)
    if (wall === undefined || broken.has(opening.id) || broken.has(wall.id) || isCurved(wall) || wall.virtual === true) continue
    const run = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
    if (run <= tolerance('noLength')) continue
    const dir = { x: (wall.end[0] - wall.start[0]) / run, y: (wall.end[1] - wall.start[1]) / run }
    const at = (s: number): Vec2 => ({ x: wall.start[0] + dir.x * s, y: wall.start[1] + dir.y * s })
    const floor = floorOf(wall.floor)
    const level = floors.get(floor) ?? 0
    const sill = level + (opening.sill ?? 0)
    // An outside wall's face with no room indoors on it is outside; a wall with rooms on both faces, or none, faces no side.
    const sides = wallExposure(index, wall.id) === 'exterior' ? wallSides(index, wall.id) : null
    const stretch = sides === null ? null : stretchAt(sides, opening.offset + opening.width / 2)
    const indoor = (rooms: readonly string[]): number => rooms.filter((id) => !outdoor.has(id)).length
    const left = { x: -dir.y, y: dir.x }
    const outward = stretch === null ? null : indoor(stretch.left) === 0 && indoor(stretch.right) > 0 ? left : indoor(stretch.right) === 0 && indoor(stretch.left) > 0 ? { x: -left.x, y: -left.y } : null
    const a = at(opening.offset)
    const b = at(opening.offset + opening.width)
    const seen = outward === null ? [] : (COMPASS_SIDES as readonly FacadeSide[]).filter((side) => turnsTo(outward, side) && !hidden({ x: (a.x + b.x) / 2 + outward.x * wall.thickness, y: (a.y + b.y) / 2 + outward.y * wall.thickness }, OUT[side], solid.filter((w) => w.id !== wall.id && floorOf(w.floor) === floor)))
    openings.set(opening.id, { id: opening.id, floor, wall: wall.id, a, b, sill, head: sill + opening.height, outward, seen, thickness: wall.thickness })
  }
  const columns = soundColumns(plan).map((column) => {
    const footprint = columnFootprint(column)
    return { id: column.id, floor: floorOf(column.floor), footprint, at: middleOf(footprint) }
  })
  const stairs = (plan.stairs ?? []).length === 0 ? [] : planStairs(plan, brokenOnFloor).stairs
  const grids = (plan.grids ?? []).flatMap((grid) => planGrid(grid).lines.filter((line) => line.path === undefined).map((line) => ({ id: `${grid.id}:${line.name}`, from: line.from, to: line.to })))
  const pitches = roofs.flatMap((roof) => (roof.shape === null ? [] : [roof.shape.pitch]))
  return { floors, roofs, openings, columns, stairs, grids, pitches, parapetWalls }
}

// ── Comparing ────────────────────────────────────────────────────────────────────────────────

/** Whether a point lies inside a multipolygon, its holes left out (even-odd). */
function inPieces(pieces: MultiPolygon, p: Vec2): boolean {
  let inside = false
  for (const polygon of pieces) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]!
        const [xj, yj] = ring[j]!
        if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside
      }
    }
  }
  return inside
}

/** Whether a point lies inside a ring (even-odd). */
function inRing(ring: readonly Vec2[], p: Vec2): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** The lowest and highest a set of rings reaches straight up at `x`; null where none spans it. */
function spanAt(rings: readonly (readonly Vec2[])[], x: number): { readonly low: number; readonly high: number } | null {
  let low = Infinity
  let high = -Infinity
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue
      const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y)
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
  }
  return low <= high ? { low, high } : null
}

/** The places across a set of rings to read them at: halfway between each two corners. */
function samplesOf(rings: readonly (readonly Vec2[])[]): number[] {
  const xs = distinct(rings.flatMap((ring) => ring.map((p) => p.x)))
  const out: number[] = []
  for (let i = 0; i + 1 < xs.length; i++) out.push((xs[i]! + xs[i + 1]!) / 2)
  return out
}

/**
 * Where a section's roof cut stands furthest from the plan's roof: first at the plan's highest underside along the cut (its
 * ridge), then at its lowest (its eaves), then at the worst place between two corners; null where it keeps to the roof.
 */
function roofCutOff(roof: PlanRoof, axis: NonNullable<Drawing['axis']>, rings: readonly (readonly Vec2[])[], near: number): { readonly at: number; readonly drawn: number; readonly plan: number } | null {
  if (rings.length === 0) return null
  const xs = rings.flatMap((ring) => ring.map((p) => p.x))
  const from = Math.min(...xs)
  const to = Math.max(...xs)
  const planAt = (x: number): number | null => roofUndersideAt(roof, pointAt(axis, x))
  const step = tolerance('chainSliver')
  const read: { x: number; plan: number }[] = []
  for (let x = from; x <= to + step / 2; x += step) {
    const plan = planAt(Math.min(x, to))
    if (plan !== null) read.push({ x: Math.min(x, to), plan })
  }
  const off = (x: number, plan: number): { at: number; drawn: number; plan: number } | null => {
    const span = spanAt(rings, x)
    return span === null || Math.abs(span.low - plan) <= near ? null : { at: x, drawn: span.low, plan }
  }
  if (read.length > 0) {
    // The highest the plan's roof reaches along the cut, closed in on between its two neighbours.
    const top = read.reduce((best, r) => (r.plan > best.plan ? r : best), read[0]!)
    let low = top.x - step
    let high = top.x + step
    for (let i = 0; i < 40; i++) {
      const a = low + (high - low) / 3
      const b = high - (high - low) / 3
      if ((planAt(a) ?? -Infinity) < (planAt(b) ?? -Infinity)) low = a
      else high = b
    }
    const ridgeAt = (low + high) / 2
    const ridge = planAt(ridgeAt)
    const highest = ridge !== null && ridge >= top.plan ? { x: ridgeAt, plan: ridge } : top
    const bottom = read.reduce((best, r) => (r.plan < best.plan ? r : best), read[0]!)
    const first = off(highest.x, highest.plan) ?? off(bottom.x, bottom.plan)
    if (first !== null) return first
  }
  let worst: { at: number; drawn: number; plan: number } | null = null
  for (const x of samplesOf(rings)) {
    const plan = planAt(x)
    if (plan === null) continue
    const here = off(x, plan)
    if (here !== null && (worst === null || Math.abs(here.drawn - here.plan) > Math.abs(worst.drawn - worst.plan))) worst = here
  }
  return worst
}

/** The roof's underside over a point of the plan, from the datum; null where the roof does not cover it. */
export function roofUndersideAt(roof: PlanRoof, p: Vec2): number | null {
  if (roof.flat !== null && inPieces(roof.flat.pieces, p)) return roof.flat.bottom
  if (!inPieces(roof.pieces, p)) return null
  if (roof.shape === null) return roof.bottom
  if (roof.shape.cover !== null && !inPieces(roof.shape.cover, p)) return null
  return roof.floorLevel + roofHeightAt(roof.shape, p)
}

/** The point of the plan at `x` across a drawing, `depth` beyond it. */
const pointAt = (axis: NonNullable<Drawing['axis']>, x: number, depth = 0): Vec2 => ({
  x: axis.origin.x + axis.along.x * x + axis.look.x * depth,
  y: axis.origin.y + axis.along.y * x + axis.look.y * depth,
})

/** How a drawing is named in a line: `The south elevation`, `Section A`. */
function drawingNamed(drawing: Drawing, context: CiContext): Value {
  if (drawing.kind === 'elevation') return said('ci.thing.drawing.elevation', { side: said(`describe.way.${drawing.name as FacadeSide}`) })
  if (drawing.kind === 'section') return said('ci.thing.drawing.section', { section: name(drawing.name) })
  if (drawing.kind === 'structure') return said('ci.thing.drawing.structure', { floor: context.floor(drawing.name) })
  return said('ci.thing.drawing.roof')
}

/** The same drawing named inside a sentence: `the south elevation`, `section A`. */
function drawingInLine(drawing: Drawing, context: CiContext): Value {
  if (drawing.kind === 'elevation') return said('ci.drawing.elevation', { side: said(`describe.way.${drawing.name as FacadeSide}`) })
  if (drawing.kind === 'section') return said('ci.drawing.section', { section: name(drawing.name) })
  if (drawing.kind === 'structure') return said('ci.drawing.structure', { floor: context.floor(drawing.name) })
  return said('ci.drawing.roof')
}

/** What a level marks, in words: `the ridge over Ground floor`. */
function levelNamed(level: Pick<DrawnLevel, 'kind' | 'floor'>, context: CiContext): Value {
  if (level.kind === 'top' || level.floor === null) return said('ci.drawing.level.top')
  return said(`ci.drawing.level.${level.kind}`, { floor: context.floor(level.floor) })
}

/** The plan's figure for a level a drawing gives; null where the plan has none to hold it to. */
function planLevel(facts: PlanFacts, level: Pick<DrawnLevel, 'kind' | 'floor'>): number | null {
  if (level.kind === 'top') return facts.roofs.length === 0 ? null : Math.max(...facts.roofs.map((r) => r.highest))
  if (level.floor === null) return null
  if (level.kind === 'floor') return facts.floors.get(level.floor) ?? null
  const roof = facts.roofs.find((r) => r.floor === level.floor)
  if (roof === undefined) return null
  if (level.kind === 'eaves') return roof.eaves
  if (level.kind === 'ridge') return roof.ridge
  if (level.kind === 'parapet') return roof.parapet
  return roof.top
}

interface Compared {
  readonly context: CiContext
  readonly facts: PlanFacts
  readonly drawings: readonly Drawing[]
  readonly show: (metres: number) => string
}

function drawingFinding(c: Compared, code: string, drawing: Drawing, where: readonly string[], found: string, fits: string): CiFinding {
  return finding({ code, severity: 'fail', where, about: drawingNamed(drawing, c.context), found, fits, fix: fixOf(code) })
}

/** Who else gives a figure: the plan, and the other drawings that give the same. */
function alsoGiven(c: Compared, drawing: Drawing, key: Pick<DrawnLevel, 'kind' | 'floor'>, value: number, withPlan: boolean): Value {
  const near = tolerance('setLength')
  const others = c.drawings.filter((d) => d !== drawing && d.levels.some((l) => l.kind === key.kind && l.floor === key.floor && Math.abs(l.level - value) <= near))
  const named: Value[] = [...(withPlan ? [said('ci.drawing.plan')] : []), ...others.slice(0, 2).map((d) => drawingInLine(d, c.context))]
  return joined(named, 'join.comma', 'join.and')
}

/** `drawing/level-differs`: each level a drawing writes or draws away from the plan's, or from another drawing's. */
function levelFindings(c: Compared): CiFinding[] {
  const out: CiFinding[] = []
  const near = tolerance('setLength')
  for (const drawing of c.drawings) {
    const told = new Set<string>()
    for (const level of drawing.levels) {
      const key = `${level.kind}\u0000${level.floor ?? ''}`
      if (told.has(key)) continue
      const what = levelNamed(level, c.context)
      const where = level.floor === null ? [] : [level.floor]
      if (level.drawnAt !== undefined && Math.abs(level.drawnAt - level.level) > near) {
        told.add(key)
        out.push(drawingFinding(c, 'drawing/level-differs', drawing, where, words('ci.found.drawingLevelDrawn', { what, reads: c.show(level.level), drawn: c.show(level.drawnAt) }), words('ci.fits.drawingLevel', { what, given: c.show(level.level) })))
        continue
      }
      const plan = planLevel(c.facts, level)
      if (plan !== null) {
        if (Math.abs(level.level - plan) <= near) continue
        told.add(key)
        out.push(drawingFinding(c, 'drawing/level-differs', drawing, where, words('ci.found.drawingLevel', { what, drawn: c.show(level.level), given: c.show(plan), by: alsoGiven(c, drawing, level, plan, true) }), words('ci.fits.drawingLevel', { what, given: c.show(plan) })))
        continue
      }
      // A level the plan gives no figure for: held to the first other drawing that gives it.
      const other = c.drawings.find((d) => d !== drawing && c.drawings.indexOf(d) < c.drawings.indexOf(drawing) && d.levels.some((l) => l.kind === level.kind && l.floor === level.floor))
      const theirs = other?.levels.find((l) => l.kind === level.kind && l.floor === level.floor)
      if (other === undefined || theirs === undefined || Math.abs(theirs.level - level.level) <= near) continue
      told.add(key)
      out.push(drawingFinding(c, 'drawing/level-differs', drawing, where, words('ci.found.drawingLevel', { what, drawn: c.show(level.level), given: c.show(theirs.level), by: drawingInLine(other, c.context) }), words('ci.fits.drawingLevel', { what, given: c.show(theirs.level) })))
    }
  }
  return out
}

/** `drawing/roof-differs`: a section's roof cut away from the plan's roof, a wall drawn up past the roof, a fall at a pitch no roof has. */
function roofFindings(c: Compared): CiFinding[] {
  const out: CiFinding[] = []
  const near = tolerance('setLength')
  for (const drawing of c.drawings) {
    if (drawing.kind === 'roof') {
      const told = new Set<string>()
      for (const pitch of drawing.pitches) {
        if (c.facts.pitches.some((p) => Math.abs(p - pitch) <= tolerance('drawnPitch')) || told.has(pitch.toFixed(1))) continue
        told.add(pitch.toFixed(1))
        const given = joined(distinct(c.facts.pitches).map((p) => degrees(p)), 'join.comma', 'join.or')
        out.push(drawingFinding(c, 'drawing/roof-differs', drawing, [], words('ci.found.drawingPitch', { drawn: degrees(pitch), given }), words('ci.fits.drawingPitch', { given })))
      }
      continue
    }
    const axis = drawing.axis
    if (drawing.kind !== 'section' || axis === null) continue
    for (const roof of c.facts.roofs) {
      const worst = roofCutOff(roof, axis, drawing.cuts.filter((p) => p.kind === 'roof' && p.id === roof.floor).flatMap((p) => p.rings), near)
      if (worst !== null) {
        out.push(
          drawingFinding(
            c,
            'drawing/roof-differs',
            drawing,
            [roof.floor],
            words('ci.found.drawingRoof', { floor: c.context.floor(roof.floor), drawn: c.show(worst.drawn), along: c.show(worst.at), given: c.show(worst.plan), by: alsoRidge(c, drawing, roof) }),
            words('ci.fits.drawingRoof', { given: c.show(worst.plan) })
          )
        )
      }
    }
    // A wall cut, or seen beyond the cut, drawn up past the roof's top over it.
    const told = new Set<string>()
    for (const wall of drawing.cuts.filter((p) => p.kind === 'wall' || p.kind === 'beyond')) {
      if (told.has(wall.id)) continue
      const roof = c.facts.roofs.find((r) => r.floor === wall.floor)
      if (roof === undefined) continue
      if (wall.kind === 'beyond' && !alongTheCut(c.context.plan, wall.id, axis.along)) continue
      for (const x of samplesOf(wall.rings)) {
        const p = pointAt(axis, x, wall.depth ?? 0)
        const under = roofUndersideAt(roof, p)
        const span = spanAt(wall.rings, x)
        if (under === null || span === null) continue
        const roofTop = c.facts.parapetWalls.has(wall.id) && roof.parapet !== null ? roof.parapet : under + roof.thickness
        if (span.high <= roofTop + near) continue
        told.add(wall.id)
        out.push(drawingFinding(c, 'drawing/roof-differs', drawing, [wall.id], words('ci.found.drawingAboveRoof', { wall: name(wall.id), top: c.show(span.high), along: c.show(x), roof: c.show(roofTop) }), words('ci.fits.drawingAboveRoof', { wall: name(wall.id), roof: c.show(roofTop) })))
        break
      }
    }
  }
  return out
}

/** The drawings that give a roof's ridge or top as the plan does, for a roof finding to name beside the plan. */
function alsoRidge(c: Compared, drawing: Drawing, roof: PlanRoof): Value {
  const kind: DrawnLevelKind = roof.ridge !== null ? 'ridge' : 'roof'
  const value = roof.ridge ?? roof.top ?? roof.bottom
  return alsoGiven(c, drawing, { kind, floor: roof.floor }, value, true)
}

/** Whether a wall runs along a section's line, as a face beyond the cut must to be read at one depth. */
function alongTheCut(plan: FloorPlan, id: string, along: Vec2): boolean {
  const wall = plan.walls.find((w) => w.id === id)
  if (wall === undefined || isCurved(wall)) return false
  const d = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
  const run = Math.hypot(d.x, d.y)
  return run > tolerance('noLength') && Math.abs(cross(d, along)) / run <= tolerance('squareWithin')
}

const degrees = (value: number): Value => words('ci.drawing.degrees', { degrees: value.toFixed(1).replace(/\.0$/, '') })

/** Where a plan's opening runs across a drawing: its two ends on the drawing's axis. */
function acrossOf(axis: NonNullable<Drawing['axis']>, opening: PlanOpening): { readonly from: number; readonly to: number } {
  const ua = dot({ x: opening.a.x - axis.origin.x, y: opening.a.y - axis.origin.y }, axis.along)
  const ub = dot({ x: opening.b.x - axis.origin.x, y: opening.b.y - axis.origin.y }, axis.along)
  return { from: Math.min(ua, ub), to: Math.max(ua, ub) }
}

/** Whether an elevation shows an opening: its wall's outside turns to the side, nothing of its floor stands in front of it, and it stands above the ground. */
function facesSide(opening: PlanOpening, side: FacadeSide, ground: number | null): boolean {
  if (!opening.seen.includes(side)) return false
  return ground === null || opening.head > ground + tolerance('setLength')
}

/** Where a section's line crosses an opening's wall within its width, across the section; null where it does not, or runs along it. */
function cutAcross(axis: NonNullable<Drawing['axis']>, opening: PlanOpening): number | null {
  const d = { x: opening.b.x - opening.a.x, y: opening.b.y - opening.a.y }
  const run = Math.hypot(d.x, d.y)
  const turn = cross(axis.along, d)
  if (run <= tolerance('noLength') || Math.abs(turn) / run <= tolerance('squareWithin')) return null
  const w = { x: opening.a.x - axis.origin.x, y: opening.a.y - axis.origin.y }
  const t = cross(w, d) / turn
  const s = cross(w, axis.along) / turn
  const edge = tolerance('setLength') / run
  if (s <= edge || s >= 1 - edge || t < 0 || t > axis.length) return null
  return t
}

/** `drawing/opening-differs` and `drawing/mirrored`: each opening's place, sill and head, the openings a side or a cut should show, and the order things run in. */
function openingFindings(c: Compared): CiFinding[] {
  const out: CiFinding[] = []
  const near = tolerance('setLength')
  for (const drawing of c.drawings) {
    if (drawing.kind === 'structure') {
      out.push(...structureFindings(c, drawing))
      continue
    }
    const axis = drawing.axis
    if (axis === null) continue
    if (drawing.kind === 'elevation') {
      const mirror = mirroredFinding(c, drawing, axis)
      if (mirror !== null) {
        out.push(mirror)
        continue
      }
    }
    const drawn = new Map(drawing.openings.map((o) => [o.id, o]))
    for (const opening of c.facts.openings.values()) {
      const shown = drawn.get(opening.id)
      const what = c.context.opening(opening.id)
      let place: { from: number; to: number } | null = null
      if (drawing.kind === 'elevation') {
        if (!facesSide(opening, drawing.name as FacadeSide, drawing.ground)) continue
        place = acrossOf(axis, opening)
      } else {
        const at = cutAcross(axis, opening)
        if (at === null) {
          if (shown === undefined) continue
        } else if (shown === undefined) {
          out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [opening.id], words('ci.found.drawingOpeningCut', { opening: what, along: c.show(at) }), words('ci.fits.drawingOpeningMissing', { opening: what })))
          continue
        } else if (at < shown.from - near || at > shown.to + near) {
          out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [opening.id], words('ci.found.drawingOpeningCutPlace', { opening: what, from: c.show(shown.from), to: c.show(shown.to), along: c.show(at) }), words('ci.fits.drawingOpeningCutPlace', { opening: what, along: c.show(at) })))
          continue
        }
      }
      if (shown === undefined) {
        out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [opening.id], words('ci.found.drawingOpeningMissing', { opening: what }), words('ci.fits.drawingOpeningMissing', { opening: what })))
        continue
      }
      if (place !== null && (Math.abs(shown.from - place.from) > near || Math.abs(shown.to - place.to) > near)) {
        out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [opening.id], words('ci.found.drawingOpeningPlace', { opening: what, from: c.show(shown.from), to: c.show(shown.to), planFrom: c.show(place.from), planTo: c.show(place.to) }), words('ci.fits.drawingOpeningPlace', { opening: what, from: c.show(place.from), to: c.show(place.to) })))
        continue
      }
      const sillOff = Math.abs(shown.sill - opening.sill) > near
      const headOff = shown.headCut !== true && Math.abs(shown.head - opening.head) > near
      if (sillOff || headOff) {
        out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [opening.id], words('ci.found.drawingOpeningHeight', { opening: what, sill: c.show(shown.sill), head: c.show(shown.head), planSill: c.show(opening.sill), planHead: c.show(opening.head) }), words('ci.fits.drawingOpeningHeight', { opening: what, sill: c.show(opening.sill), head: c.show(opening.head) })))
      }
    }
  }
  return out
}

/** The things a drawing places across it at the plan's places, each the plan's and the drawing's, in the plan's order. */
function pairs(c: Compared, drawing: Drawing, axis: NonNullable<Drawing['axis']>): { readonly id: string; readonly plan: number; readonly drawn: number }[] {
  const out: { id: string; plan: number; drawn: number }[] = []
  const at = (p: Vec2): number => dot({ x: p.x - axis.origin.x, y: p.y - axis.origin.y }, axis.along)
  for (const mark of drawing.marks) {
    let plan: number | null = null
    if (mark.kind === 'opening') {
      const opening = c.facts.openings.get(mark.id)
      if (opening !== undefined && facesSide(opening, drawing.name as FacadeSide, drawing.ground)) plan = (at(opening.a) + at(opening.b)) / 2
    } else if (mark.kind === 'column') {
      const column = c.facts.columns.find((col) => col.id === mark.id)
      if (column !== undefined) plan = at(column.at)
    } else {
      const grid = c.facts.grids.find((g) => g.id === mark.id)
      // A grid line square to the side stands at its own place.
      if (grid !== undefined && Math.abs(at(grid.from) - at(grid.to)) <= tolerance('setLength')) plan = at(grid.from)
    }
    if (plan !== null) out.push({ id: mark.id, plan, drawn: mark.at })
  }
  return out.sort((a, b) => a.plan - b.plan)
}

/** Whether things run the other way: every two the plan sets apart run in the reverse order drawn, and at least two are set apart. */
function reversed(list: readonly { readonly plan: number; readonly drawn: number }[]): boolean {
  const near = tolerance('setLength')
  let apart = 0
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!
      const b = list[j]!
      if (b.plan - a.plan <= near) continue
      apart++
      if (b.drawn > a.drawn - near) return false
    }
  }
  return apart > 0
}

/** `drawing/mirrored` for an elevation: its openings, columns and grid lines in the reverse of the plan's order seen from outside. */
function mirroredFinding(c: Compared, drawing: Drawing, axis: NonNullable<Drawing['axis']>): CiFinding | null {
  const list = pairs(c, drawing, axis)
  if (!reversed(list)) return null
  const first = list[0]!.id
  const last = list[list.length - 1]!.id
  return drawingFinding(c, 'drawing/mirrored', drawing, [first, last], words('ci.found.drawingMirrored', { first: name(first), last: name(last) }), words('ci.fits.drawingMirrored', { first: name(first), last: name(last) }))
}

/** A structure plan: its columns and openings in the plan's order across and up it, each opening at its place along its wall. */
function structureFindings(c: Compared, drawing: Drawing): CiFinding[] {
  const out: CiFinding[] = []
  const planAt = (kind: 'opening' | 'column', id: string): Vec2 | null => {
    if (kind === 'column') return c.facts.columns.find((col) => col.id === id)?.at ?? null
    const o = c.facts.openings.get(id)
    return o === undefined ? null : { x: (o.a.x + o.b.x) / 2, y: (o.a.y + o.b.y) / 2 }
  }
  const placed = drawing.placed.flatMap((p) => {
    const plan = planAt(p.kind, p.id)
    return plan === null ? [] : [{ ...p, plan }]
  })
  for (const way of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) {
    const list = placed.map((p) => ({ id: p.id, plan: dot(p.plan, way), drawn: dot(p.at, way) })).sort((a, b) => a.plan - b.plan)
    if (!reversed(list)) continue
    const first = list[0]!.id
    const last = list[list.length - 1]!.id
    return [drawingFinding(c, 'drawing/mirrored', drawing, [first, last], words(way.x === 1 ? 'ci.found.drawingMirroredAcross' : 'ci.found.drawingMirroredUp', { first: name(first), last: name(last) }), words('ci.fits.drawingMirroredPlan', { first: name(first), last: name(last) }))]
  }
  const near = tolerance('setLength')
  for (const p of placed.filter((q) => q.kind === 'opening')) {
    const o = c.facts.openings.get(p.id)!
    const run = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y)
    const dir = { x: (o.b.x - o.a.x) / run, y: (o.b.y - o.a.y) / run }
    const off = dot({ x: p.at.x - p.plan.x, y: p.at.y - p.plan.y }, dir)
    if (Math.abs(off) <= near) continue
    out.push(drawingFinding(c, 'drawing/opening-differs', drawing, [p.id], words('ci.found.drawingOpeningAlong', { opening: c.context.opening(p.id), by: c.show(Math.abs(off)) }), words('ci.fits.drawingOpeningAlong', { opening: c.context.opening(p.id) })))
  }
  return out
}

/** `drawing/stair-differs`: each stair a section draws, its risers, its landings cut and its top flight against the plan's stair. */
function stairFindings(c: Compared): CiFinding[] {
  const out: CiFinding[] = []
  const near = tolerance('setLength')
  for (const drawing of c.drawings) {
    const axis = drawing.axis
    if (drawing.kind !== 'section' || axis === null) continue
    for (const drawn of drawing.stairs) {
      const stair = c.facts.stairs.find((s) => s.id === drawn.id)
      if (stair === undefined || stair.risers <= 0) continue
      const lower = stair.lower.level
      const upper = stair.upper.level
      const what = name(stair.id)
      const levels = drawn.levels.filter((l) => l > lower + near && l < upper + near)
      if (levels.length === 0) continue
      // The riser drawn: the least step between the floor below and the treads drawn.
      let riser = Infinity
      const steps = [lower, ...levels]
      for (let i = 1; i < steps.length; i++) riser = Math.min(riser, steps[i]! - steps[i - 1]!)
      const risers = Math.round((upper - lower) / riser)
      if (risers !== stair.risers) {
        out.push(drawingFinding(c, 'drawing/stair-differs', drawing, [stair.id], words('ci.found.drawingStairRisers', { stair: what, drawn: risers, riser: c.show(riser), given: stair.risers, planRiser: c.show(stair.riserHeight) }), words('ci.fits.drawingStairRisers', { given: stair.risers, planRiser: c.show(stair.riserHeight) })))
        continue
      }
      // Each landing the line cuts: a piece at its level across its depth.
      let landingOff = false
      for (const landing of stair.landings) {
        const across = ringAcross(axis, landing.outline)
        if (across === null) continue
        const level = lower + landing.risersBelow * stair.riserHeight
        const match = drawn.pieces.find((p) => Math.abs(p.top - level) <= near && Math.abs(p.from - across.from) <= near && Math.abs(p.to - across.to) <= near)
        if (match !== undefined) continue
        const nearest = [...drawn.pieces].sort((a, b) => overlapOf(b, across) - overlapOf(a, across))[0]
        landingOff = true
        out.push(
          drawingFinding(
            c,
            'drawing/stair-differs',
            drawing,
            [stair.id],
            nearest === undefined
              ? words('ci.found.drawingStairNoLanding', { stair: what, level: c.show(level), from: c.show(across.from), to: c.show(across.to) })
              : words('ci.found.drawingStairLanding', { stair: what, level: c.show(nearest.top), from: c.show(nearest.from), to: c.show(nearest.to), planLevel: c.show(level), planFrom: c.show(across.from), planTo: c.show(across.to) }),
            words('ci.fits.drawingStairLanding', { level: c.show(level), from: c.show(across.from), to: c.show(across.to) })
          )
        )
        break
      }
      if (landingOff) continue
      // The top flight, cut along its length, reaches the floor it serves.
      const top = stair.flights.find((f) => f.risersBelow + f.risers === stair.risers)
      if (top === undefined) continue
      const run = Math.hypot(top.to.x - top.from.x, top.to.y - top.from.y)
      const along = ringAcross(axis, top.outline)
      if (along === null || run <= tolerance('noLength') || Math.abs(cross({ x: (top.to.x - top.from.x) / run, y: (top.to.y - top.from.y) / run }, axis.along)) > tolerance('squareWithin')) continue
      const highest = Math.max(...levels)
      if (Math.abs(highest + stair.riserHeight - upper) <= near) continue
      out.push(drawingFinding(c, 'drawing/stair-differs', drawing, [stair.id], words('ci.found.drawingStairTop', { stair: what, drawn: c.show(highest + riser), floor: c.context.floor(stair.upper.floor), given: c.show(upper) }), words('ci.fits.drawingStairTop', { floor: c.context.floor(stair.upper.floor), given: c.show(upper) })))
    }
  }
  return out
}

const overlapOf = (piece: { readonly from: number; readonly to: number }, span: { readonly from: number; readonly to: number }): number => Math.max(0, Math.min(piece.to, span.to) - Math.max(piece.from, span.from))

/** Where a drawing's line runs through a ring of the plan, across the drawing; null where it misses it. */
function ringAcross(axis: NonNullable<Drawing['axis']>, ring: readonly Vec2[]): { readonly from: number; readonly to: number } | null {
  const ts: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const d = { x: b.x - a.x, y: b.y - a.y }
    const turn = cross(axis.along, d)
    if (Math.abs(turn) <= tolerance('parallel')) continue
    const w = { x: a.x - axis.origin.x, y: a.y - axis.origin.y }
    const s = cross(w, axis.along) / turn
    if (s < 0 || s > 1) continue
    ts.push(cross(w, d) / turn)
  }
  if (ts.length < 2) return null
  const from = Math.max(0, Math.min(...ts))
  const to = Math.min(axis.length, Math.max(...ts))
  if (to - from <= tolerance('setLength')) return null
  const middle = pointAt(axis, (from + to) / 2)
  return inRing(ring, middle) ? { from, to } : null
}

/** `drawing/post-missing`: a column a section's line cuts that it does not draw, or a floor's column its structure plan leaves out. */
function postFindings(c: Compared): CiFinding[] {
  const out: CiFinding[] = []
  for (const drawing of c.drawings) {
    const drawn = new Set(drawing.posts)
    if (drawing.kind === 'structure') {
      for (const column of c.facts.columns.filter((col) => col.floor === drawing.name && !drawn.has(col.id))) {
        out.push(drawingFinding(c, 'drawing/post-missing', drawing, [column.id], words('ci.found.drawingPostPlan', { column: name(column.id) }), words('ci.fits.drawingPost', { column: name(column.id) })))
      }
      continue
    }
    const axis = drawing.axis
    if (drawing.kind !== 'section' || axis === null) continue
    for (const column of c.facts.columns) {
      if (drawn.has(column.id)) continue
      const across = ringAcross(axis, column.footprint)
      if (across === null) continue
      out.push(drawingFinding(c, 'drawing/post-missing', drawing, [column.id], words('ci.found.drawingPostCut', { column: name(column.id), along: c.show((across.from + across.to) / 2) }), words('ci.fits.drawingPost', { column: name(column.id) })))
    }
  }
  return out
}

/** Every disagreement between the drawings and the plan, and between the drawings. */
export function compareDrawings(context: CiContext, facts: PlanFacts, drawings: readonly Drawing[], display: Display = context.display): CiFinding[] {
  const c: Compared = { context, facts, drawings, show: (metres) => showLength(metres, display) }
  return [...levelFindings(c), ...roofFindings(c), ...openingFindings(c), ...stairFindings(c), ...postFindings(c)]
}

/** The warning for a plan too large to draw every drawing of and compare them. */
function notCompared(walls: number): CiFinding {
  const most = limit('chainDrawingsWallsMost')
  return finding({
    code: 'drawing/not-compared',
    severity: 'warn',
    where: [],
    about: said('ci.thing.drawing.drawings'),
    found: words('ci.found.drawingsNotCompared', { walls: walls.toLocaleString('en-US'), most }),
    fits: words('ci.fits.drawingsNotCompared', { most }),
    fix: fixOf('drawing/not-compared', { most }),
  })
}

/** The drawings Grid's own set holds: the kinds its sheets draw, by family. */
function ownSetDrawings(context: CiContext, plan: FloorPlan): DrawingsAsked {
  const construction = context.set.construction
  if (construction === undefined || !('sheets' in construction)) return {}
  const families = new Set(construction.sheets.map((sheet) => sheet.family))
  const every = everyDrawing(plan)
  return {
    ...(families.has('elevations') ? { elevations: every.elevations ?? [] } : {}),
    ...(families.has('sections') ? { sections: every.sections ?? [] } : {}),
    ...(families.has('structure') ? { structure: every.structure ?? [] } : {}),
    ...(families.has('roof') ? { roof: true } : {}),
  }
}

/** The drawings a composed set holds that are drawn from the plan as it is now: its elevations, sections, structure plans and roof plan. */
export function composedDrawings(context: CiContext): DrawingsAsked {
  const composed = context.set.composed
  if (composed === undefined) return {}
  const parts = composed.set.pages.flatMap((page) => page.parts).filter((part) => part.known && part.of !== null && composed.ages.get(part)?.kind === 'fresh')
  const sides = new Set<FacadeSide>()
  const sections = new Set<string>()
  const floors = new Set<string>()
  let roof = false
  const word: Record<string, FacadeSide> = { n: 'north', e: 'east', s: 'south', w: 'west', north: 'north', east: 'east', south: 'south', west: 'west' }
  for (const part of parts) {
    if (part.kind === 'elevation' && word[part.of!.toLowerCase()] !== undefined) sides.add(word[part.of!.toLowerCase()]!)
    if (part.kind === 'section') sections.add(part.of!)
    if (part.kind === 'structure') floors.add(part.of!)
    if (part.kind === 'roof') roof = true
  }
  return { elevations: [...sides], sections: [...sections], structure: [...floors], roof }
}

function runOn(context: CiContext, asked: (plan: FloorPlan) => DrawingsAsked): CiFinding[] {
  if (context.plan.walls.length === 0) return []
  if (context.plan.walls.length > limit('chainDrawingsWallsMost')) return [notCompared(context.plan.walls.length)]
  const plan = context.plan
  const drawings = readDrawings(plan, asked(plan))
  if (drawings.length === 0) return []
  return compareDrawings(context, planFacts(plan), drawings)
}

/** SHT-94: Grid's own set: the drawings its sheets hold, compared. */
export const drawingsAgreeCheck: CiCheck = {
  name: words('ci.check.drawingsAgree'),
  sheets: true,
  run: (context) => runOn(context, (plan) => ownSetDrawings(context, plan)),
}

/** SHT-94: a composed set: the drawings it places that are drawn from the plan as it is now, compared. */
export const pagesDrawingsAgreeCheck: CiCheck = {
  name: words('ci.check.pagesDrawingsAgree'),
  composed: true,
  run: (context) => runOn(context, () => composedDrawings(context)),
}
