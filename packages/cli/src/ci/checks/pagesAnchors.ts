/**
 * SHT-84: where a part's rooms and levels stand on a composed page, from the part's anchors
 * (`docs/drawing-parts.md`), for the checks that read the figures written beside them.
 *
 * The parts file holds a part's placing on the page (`transform`) and the map from its drawing's
 * own frame into it (`drawing`, its root group's transform). Grid draws the part again from the
 * plan as it is now, at its scale, with the layers the figures need (a plan's names, areas and
 * each room's level; an elevation's or a section's levels on both sides), and takes each anchor
 * back through that drawing's frame onto the page. The frame is the same whatever layers a part
 * was drawn with, so a part drawn with its areas or levels off still has its rooms and levels
 * where they are.
 *
 * Only a part drawn from the plan as it is now is read: one drawn from an earlier plan is
 * `pages/part-stale`, and its figures are read when it is drawn again. A part of a kind with no
 * rooms or levels (the roof plan, the site plan, a room's wall), or one with no `drawing`, has none.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { CiComposed } from '../composed'
import type { PartAnchors, PartRequest, PlanAnchors, SideAnchors } from '../../sheet/parts/contract'
import { drawElevationPart } from '../../sheet/parts/elevationPart'
import { drawPlanPart, PartRefused } from '../../sheet/parts/planPart'
import { drawSectionPart } from '../../sheet/parts/sectionPart'
import { andThen, apply, screenToPart, type Matrix, type Point } from '../../sheet/parts/transform'
import type { ComposedPart } from './pagesRead'

/** A room of a plan part: where its name is drawn, or would be, on the page. */
export interface PlacedRoom {
  readonly id: string
  readonly floor: string
  readonly name: string
  readonly at: Point
}

/** A level an elevation or a section draws: its words as Grid writes them, its value in metres, and its line on the page. */
export interface PlacedLevelLine {
  readonly words: string
  readonly value: number
  readonly from: Point
  readonly to: Point
}

/** A level a plan part writes for a room: its words, its value in metres and where it stands on the page. */
export interface PlacedLevelMark {
  readonly words: string
  readonly value: number
  readonly room: string
  readonly at: Point
}

export interface PartFigures {
  readonly rooms: readonly PlacedRoom[]
  readonly lines: readonly PlacedLevelLine[]
  readonly marks: readonly PlacedLevelMark[]
}

const NONE: PartFigures = { rooms: [], lines: [], marks: [] }

/** The inverse of an affine map, or null where it flattens the plane. */
function inverse(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f] = m
  const det = a * d - b * c
  if (Math.abs(det) < tolerance('noArea')) return null
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}

/** The part asked again, with the layers the figures need, from what the parts file says of it. */
function asked(part: ComposedPart): PartRequest | null {
  const scale = part.scale!
  if (part.kind === 'plan') return { kind: 'plan', floor: part.of!, scale, layers: { names: true, areas: true, levels: 'room' } }
  if (part.kind === 'elevation') return { kind: 'elevation', side: part.of!, scale, layers: { levels: 'both' } }
  if (part.kind === 'section') return { kind: 'section', section: part.of!, scale, layers: { levels: 'both' } }
  return null
}

/**
 * SHT-81: the plan, elevation and section drawers alone, not the parts' index, which also loads
 * the set's sheets: they load these checks, and would be read before they are made.
 */
function drawnAnchors(plan: FloorPlan, request: PartRequest): PartAnchors | null {
  if (request.kind === 'plan') return drawPlanPart(plan, request, '').anchors
  if (request.kind === 'elevation') return drawElevationPart(plan, request, '').anchors
  if (request.kind === 'section') return drawSectionPart(plan, request, '').anchors
  return null
}

const drawnOnce = new WeakMap<CiComposed, Map<string, PartAnchors | null>>()

function anchorsOf(composed: CiComposed, plan: FloorPlan, request: PartRequest): PartAnchors | null {
  let kept = drawnOnce.get(composed)
  if (kept === undefined) {
    kept = new Map()
    drawnOnce.set(composed, kept)
  }
  const key = JSON.stringify(request)
  if (!kept.has(key)) {
    try {
      kept.set(key, drawnAnchors(plan, request))
    } catch (error) {
      if (!(error instanceof PartRefused)) throw error
      kept.set(key, null)
    }
  }
  return kept.get(key)!
}

/** The rooms and levels of a part on its page; none for a part not drawn from the plan now, or one Grid cannot place. */
export function partFigures(composed: CiComposed, plan: FloorPlan, part: ComposedPart): PartFigures {
  if (!part.known || composed.ages.get(part)?.kind !== 'fresh' || part.drawing === undefined) return NONE
  const request = asked(part)
  if (request === null) return NONE
  const anchors = anchorsOf(composed, plan, request)
  if (anchors === null) return NONE
  // Anchors are in the drawing's millimetres; back through its frame (picture, y down), then through this part's frame and placing.
  const back = inverse(screenToPart(anchors.transform))
  if (back === null) return NONE
  const toPage = andThen(andThen(back, part.drawing), part.transform)
  const on = (p: Point): Point => apply(toPage, p)
  if (part.kind === 'plan') {
    const own = anchors.anchors as PlanAnchors
    return {
      rooms: own.rooms.map((room) => ({ id: room.id, floor: part.of!, name: room.name, at: on(room.label) })),
      lines: [],
      marks: (own.levels ?? []).map((level) => ({ words: level.text, value: level.level, room: level.room, at: on(level.at) })),
    }
  }
  const side = anchors.anchors as SideAnchors
  return {
    rooms: [],
    lines: (side.levels ?? []).map((level) => ({ words: level.text, value: level.value, from: on({ x: level.ends[0], y: level.y }), to: on({ x: level.ends[1], y: level.y }) })),
    marks: [],
  }
}
