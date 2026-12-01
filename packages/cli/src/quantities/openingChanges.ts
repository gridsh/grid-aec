/**
 * CMD-78: the openings existing against proposed, one row per opening paired by where it stands,
 * with its size, sill and hole area before and after, the change and its status, and the totals
 * for each face of the building, each room and the whole plan.
 *
 * Nothing here pairs anything itself: the core's `compareBuildings` lays the earlier plan on the
 * later one and writes it under the later ids (`aligned`), so an opening in both is one id. The
 * marks and the rooms on each side are the opening schedule's (`openingSchedule`), the face the
 * plan's (`planFacing`). A blocked-up opening a survey draws carries the fact `blocked: true`: it
 * is listed, and its hole is no area.
 *
 * Pure: plans in, rows out.
 */
import { compareBuildings, planFacing, planInState, tolerance, type BuildingComparison, type CompassPoint, type FloorPlan, type Opening } from '@ongrid/floorplan/geometry'
import { english, said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { roomsAsTheyStood } from '../edit/phases'
import { openingSchedule, type OpeningScheduleRow } from './schedule'
import { roomCalled, surveyPlan, type Survey } from './survey'
import { csv, csvLengths, csvLengthUnit } from './units'

/** Two sizes closer than this are one (MSG-15's `joint`; arithmetic). */
const joint = tolerance('joint')

export const OPENING_CHANGE_STATUSES = ['kept', 'widened', 'narrowed', 'altered', 'new', 'reopened', 'blocked', 'removed'] as const
export type OpeningChangeStatus = (typeof OPENING_CHANGE_STATUSES)[number]

/** An opening's figures in one version. */
export interface OpeningState {
  readonly id: string
  readonly mark: string
  readonly width: number
  readonly height: number
  readonly sill: number
  /** Width by height, none when it is blocked up. */
  readonly area: number
  /** The fact `blocked: true`: drawn, its hole filled. */
  readonly blocked: boolean
}

export interface OpeningChangeRow {
  readonly number: number
  /** Its id in the proposed plan, else in the existing one. */
  readonly id: string
  /** The proposed plan's mark; for an opening only in the existing plan, its mark there after `E-`. */
  readonly mark: string
  readonly type: Opening['type']
  readonly floor: string
  readonly floorName: string
  /** The way the face of the building it is in faces, or `inside`. */
  readonly face: CompassPoint | 'inside'
  /** The rooms or what lies on its two sides, as the schedule says them. */
  readonly between: readonly [string, string]
  /** The rooms on its sides, by id, then name. */
  readonly rooms: readonly { readonly id: string; readonly name: string }[]
  readonly existing: OpeningState | null
  readonly proposed: OpeningState | null
  /** The hole area after less before. */
  readonly change: number
  readonly status: OpeningChangeStatus
}

export interface OpeningChangeTotal {
  /** The face (`north`, `inside`) or the room's id; `all` for the plan. */
  readonly key: string
  /** The room's name; the face again for a face. */
  readonly name: string
  readonly openings: number
  readonly before: number
  readonly after: number
  readonly change: number
}

export interface OpeningChanges {
  readonly rows: readonly OpeningChangeRow[]
  readonly faces: readonly OpeningChangeTotal[]
  readonly rooms: readonly OpeningChangeTotal[]
  readonly total: OpeningChangeTotal
  readonly counts: Readonly<Record<OpeningChangeStatus, number>>
  readonly rule: string
}

export const OPENING_CHANGE_RULE = english(said('schedule.change.rule'))

const FACE_ORDER: readonly (CompassPoint | 'inside')[] = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'inside']

/** A figure in square metres, settled to a millionth so sums do not drift. */
const settle = (value: number): number => Math.round(value * 1e6) / 1e6 + 0

function isBlocked(opening: Opening | undefined): boolean {
  return opening?.properties?.['blocked'] === true
}

function stateOf(row: OpeningScheduleRow, opening: Opening | undefined): OpeningState {
  const blocked = isBlocked(opening)
  return { id: row.id, mark: row.mark, width: row.width, height: row.height, sill: row.sill, area: blocked ? 0 : settle(row.width * row.height), blocked }
}

function statusOf(before: OpeningState | null, after: OpeningState | null, wallStands: boolean): OpeningChangeStatus {
  if (before === null) return 'new'
  if (after === null) return wallStands ? 'blocked' : 'removed'
  if (before.blocked && !after.blocked) return 'reopened'
  if (!before.blocked && after.blocked) return 'blocked'
  const same = (a: number, b: number): boolean => Math.abs(a - b) <= joint
  if (same(before.width, after.width) && same(before.height, after.height) && same(before.sill, after.sill)) return 'kept'
  const change = after.area - before.area
  if (Math.abs(change) <= joint) return 'altered'
  return change > 0 ? 'widened' : 'narrowed'
}

/** Each opening's rooms by id and name, from the survey's facts. */
function roomsOf(survey: Survey): Map<string, { id: string; name: string }[]> {
  const out = new Map<string, { id: string; name: string }[]>()
  for (const floor of survey.facts.floors) {
    const named = new Map(floor.rooms.map((room) => [room.id, roomCalled(room)] as const))
    for (const opening of floor.openings) {
      const rooms = opening.sides.flatMap((side) => (typeof side === 'object' ? [{ id: side.room, name: named.get(side.room) ?? side.room }] : []))
      out.set(opening.id, rooms.filter((room, i) => rooms.findIndex((r) => r.id === room.id) === i))
    }
  }
  return out
}

/** A version as it stands, every part of it standing, so the survey reads all of it. */
function standing(plan: FloorPlan): FloorPlan {
  const existing = <T extends object>(part: T): T => ({ ...part, phase: 'existing' as const })
  return { ...plan, walls: plan.walls.map(existing), openings: plan.openings.map(existing), rooms: plan.rooms.map(existing) }
}

function facesOf(plan: FloorPlan): Map<string, CompassPoint> {
  return new Map(planFacing(plan).openings.map((o) => [o.opening, o.faces] as const))
}

/**
 * The openings of the earlier plan against `laterStated`, paired as `comparison` (of the earlier
 * plan against this one) paired them: its `aligned` plan is the earlier one under the later ids.
 * Both are read as they stand; `floors` narrows the rows and totals.
 */
export function openingChanges(laterStated: FloorPlan, comparison: BuildingComparison, floors?: readonly string[]): OpeningChanges {
  // Each version is read whole as it stands: a part the comparison holds is never left out by its phase.
  const aligned = standing(comparison.aligned)
  const later = standing(laterStated)
  const laterSurvey = surveyPlan(later)
  const earlierSurvey = surveyPlan(aligned)
  const laterRows = openingSchedule(laterSurvey).rows
  const earlierRows = openingSchedule(earlierSurvey).rows
  const laterOpenings = new Map(later.openings.map((o) => [o.id, o] as const))
  const earlierStated = new Map(aligned.openings.map((o) => [o.id, o] as const))
  const earlierById = new Map(earlierRows.map((r) => [r.id, r] as const))
  const laterIds = new Set(laterRows.map((r) => r.id))
  const laterRooms = roomsOf(laterSurvey)
  const earlierRooms = roomsOf(earlierSurvey)
  const laterFaces = facesOf(later)
  const earlierFaces = facesOf(aligned)
  // A wall stands after when the later plan has it by id, or draws it again in other pieces.
  const laterWalls = new Set(later.walls.map((w) => w.id))
  const redrawn = new Set(comparison.redrawn.flatMap((r) => r.before))
  const wallStands = (wall: string): boolean => laterWalls.has(wall) || redrawn.has(wall)

  // The earlier openings' own ids, for those the comparison wrote under a later one.
  const ownId = new Map(comparison.renamed.pairs.filter((p) => p.type === 'opening').map((p) => [p.after, p.before] as const))
  const earlierState = (row: OpeningScheduleRow): OpeningState => ({ ...stateOf(row, earlierStated.get(row.id)), id: ownId.get(row.id) ?? row.id })

  const rows: OpeningChangeRow[] = []
  const push = (row: Omit<OpeningChangeRow, 'number'>): void => {
    if (floors !== undefined && !floors.includes(row.floor)) return
    rows.push({ number: rows.length + 1, ...row })
  }
  for (const after of laterRows) {
    const was = earlierById.get(after.id)
    const before = was === undefined ? null : earlierState(was)
    const proposed = stateOf(after, laterOpenings.get(after.id))
    push({
      id: after.id, mark: after.mark, type: after.type, floor: after.floor, floorName: after.floorName,
      face: laterFaces.get(after.id) ?? 'inside', between: after.between, rooms: laterRooms.get(after.id) ?? [],
      existing: before, proposed, change: settle(proposed.area - (before?.area ?? 0)), status: statusOf(before, proposed, true),
    })
  }
  for (const was of earlierRows) {
    if (laterIds.has(was.id)) continue
    const before = earlierState(was)
    const wall = earlierStated.get(was.id)?.wall
    push({
      // An opening only in the existing plan is marked as that plan marks it, after E-, so no mark is two openings.
      id: was.id, mark: `E-${was.mark}`, type: was.type, floor: was.floor, floorName: was.floorName,
      face: earlierFaces.get(was.id) ?? 'inside', between: was.between, rooms: earlierRooms.get(was.id) ?? [],
      existing: before, proposed: null, change: settle(-before.area), status: statusOf(before, null, wall !== undefined && wallStands(wall)),
    })
  }
  return { ...openingTotals(rows), rows, rule: OPENING_CHANGE_RULE }
}

/** The totals for each face, each room and the plan, and how many rows have each status. */
export function openingTotals(rows: readonly OpeningChangeRow[]): Pick<OpeningChanges, 'faces' | 'rooms' | 'total' | 'counts'> {
  const add = (into: Map<string, { name: string; openings: number; before: number; after: number }>, key: string, name: string, row: OpeningChangeRow): void => {
    const was = into.get(key) ?? { name, openings: 0, before: 0, after: 0 }
    into.set(key, { name, openings: was.openings + 1, before: was.before + (row.existing?.area ?? 0), after: was.after + (row.proposed?.area ?? 0) })
  }
  const faces = new Map<string, { name: string; openings: number; before: number; after: number }>()
  const rooms = new Map<string, { name: string; openings: number; before: number; after: number }>()
  const all = new Map<string, { name: string; openings: number; before: number; after: number }>()
  const counts = Object.fromEntries(OPENING_CHANGE_STATUSES.map((s) => [s, 0])) as Record<OpeningChangeStatus, number>
  for (const row of rows) {
    add(faces, row.face, row.face, row)
    for (const room of row.rooms) add(rooms, room.id, room.name, row)
    add(all, 'all', 'all', row)
    counts[row.status] += 1
  }
  const total = (key: string, t: { name: string; openings: number; before: number; after: number }): OpeningChangeTotal => ({ key, name: t.name, openings: t.openings, before: settle(t.before), after: settle(t.after), change: settle(t.after - t.before) })
  return {
    faces: FACE_ORDER.filter((face) => faces.has(face)).map((face) => total(face, faces.get(face)!)),
    rooms: [...rooms].map(([key, t]) => total(key, t)),
    total: total('all', all.get('all') ?? { name: 'all', openings: 0, before: 0, after: 0 }),
    counts,
  }
}

/**
 * The plan's openings before its work against after it, paired as `grid_diff since=phase` pairs
 * them: a door widened is the old opening and the new one in its place, one row.
 */
export function openingChangesByPhase(stated: FloorPlan, floors?: readonly string[]): OpeningChanges {
  const after = planInState(stated, 'after')
  const before = roomsAsTheyStood(planInState(stated, 'before'), after)
  return openingChanges(after, compareBuildings(before, after, { phases: false, work: true }), floors)
}

/** Two plans, each as it stands after its own work, the earlier set against the later. */
export function openingChangesBetween(earlier: FloorPlan, later: FloorPlan, floors?: readonly string[]): OpeningChanges {
  const now = planInState(later, 'after')
  return openingChanges(now, compareBuildings(planInState(earlier, 'after'), now), floors)
}

/** The rows, then the totals for each face, each room and the plan, as CSV. Areas in square metres. */
export function openingChangesCsv(changes: OpeningChanges, display?: Pick<Display, 'length'>): string {
  const unit = csvLengthUnit(display)
  const sizes = (s: OpeningState | null): (number | null)[] => csvLengths(display, [s?.width ?? null, s?.height ?? null, s?.sill ?? null])
  const rows: (string | number | null)[][] = changes.rows.map((r) => [
    'opening', r.number, r.mark, r.id, r.type, r.floorName, r.face, r.between[0], r.between[1],
    ...sizes(r.existing), ...sizes(r.proposed), r.existing?.area ?? 0, r.proposed?.area ?? 0, r.change, r.status,
  ])
  // A total's row: its kind, how many openings, the face or the room, and the three areas.
  const blank = Array.from({ length: 6 }, () => null)
  const totalRow = (what: string, t: OpeningChangeTotal): (string | number | null)[] => [what, t.openings, null, what === 'room' ? t.key : null, null, null, what === 'face' ? t.key : null, what === 'room' ? t.name : null, null, ...blank, t.before, t.after, t.change, null]
  for (const t of changes.faces) rows.push(totalRow('face', t))
  for (const t of changes.rooms) rows.push(totalRow('room', t))
  rows.push(totalRow('all', changes.total))
  return csv(
    ['row', 'number', 'mark', 'id', 'type', 'floor', 'face', 'side 1', 'side 2', `width ${unit} before`, `height ${unit} before`, `sill ${unit} before`, `width ${unit} after`, `height ${unit} after`, `sill ${unit} after`, 'area m2 before', 'area m2 after', 'area m2 change', 'status'],
    rows,
  )
}
