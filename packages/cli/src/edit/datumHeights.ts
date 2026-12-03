/**
 * Heights given from one datum (LVL-51): a survey gives a building's eaves, ridge and ceilings
 * from the ground, and the plan holds them above each floor's own level (`RoofSchema`, a roof
 * part's `height`, a room's `height`). `heightsFromDatum` turns the figures given from the plan's
 * datum (0, the one a floor's `elevation` is measured from) into the figures the plan holds, by the
 * level of the floor they are on, and says each conversion. The datum is a way of giving a figure,
 * never stored: the plan file keeps one convention. Pure; the plan is read, never changed.
 */
import { floorElevations, floorOf, metresText, roomFloorOffset } from '@ongrid/floorplan/geometry'
import { english, name, num, said, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import type { FloorPlan, Roof, RoofPart } from '@ongrid/floorplan/types/floorplan'
import { EditRefused } from './refused'

/** The heights a call gives, the parts they are on and, for rooms, whether `height` is among them. */
export interface DatumRequest {
  readonly parts: readonly string[]
  readonly kind?: string
  /** A floor's roof as the words or the file give it; null takes it off. */
  readonly roof?: Roof | null
  readonly roofPart?: RoofPart
  readonly set?: Readonly<Record<string, unknown>>
}

/** The same heights as the plan holds them, and one sentence for each conversion. */
export interface DatumResult {
  readonly roof?: Roof | null
  readonly roofPart?: RoofPart
  readonly set?: Readonly<Record<string, unknown>>
  readonly lines: readonly string[]
}

const refuse = (key: MessageKey, values?: Values): never => {
  throw new EditRefused(english(said(key, values)))
}

/** A figure to the millimetre, as the plan holds lengths, with no float noise. */
const rounded = (value: number): number => Math.round(value * 1000) / 1000

const m = (value: number) => num(metresText(value))

export function heightsFromDatum(plan: FloorPlan, request: DatumRequest): DatumResult {
  const levels = floorElevations(plan).floors
  const roomIds = new Set(plan.rooms.map((r) => r.id))
  const floorIds = new Set(levels.keys())
  const lines: string[] = []
  const isRoom = (id: string): boolean => request.kind === 'room' || (request.kind === undefined && roomIds.has(id) && !floorIds.has(id))
  const roomHeight = request.set !== undefined && Object.hasOwn(request.set, 'height') && typeof request.set['height'] === 'number'
  const roofGiven = request.roof != null
  const setRoof = request.set !== undefined && typeof request.set['roof'] === 'object' && request.set['roof'] !== null ? (request.set['roof'] as Roof) : undefined
  if (!roofGiven && request.roofPart === undefined && setRoof === undefined && !roomHeight) refuse('edit.set.datum.nothing')

  /** The level the one thing converted stands at: all the floors named must agree. */
  const levelOf = (floors: readonly { id: string; at: number }[]): { level: number; floor: string } | null => {
    const first = floors[0]
    if (first === undefined) return null
    const apart = [...new Set(floors.map((f) => rounded(f.at)))]
    if (apart.length > 1) return refuse('edit.set.datum.levels', { levels: apart.map((a) => metresText(a)).join(', ') })
    return { level: first.at, floor: first.id }
  }
  const lower = (field: string, given: number, on: { level: number; floor: string }, extra = 0): number => {
    const result = rounded(given - on.level - extra)
    if (!(result > 0)) refuse('edit.set.datum.below', { field, given: m(given), floor: name(on.floor), level: m(on.level + extra) })
    lines.push(english(said('edit.set.datum.line', { field, given: m(given), result: m(result), floor: name(on.floor), level: m(on.level + extra) })))
    return result
  }

  let roof = request.roof
  let roofPart = request.roofPart
  let set = request.set
  if (roofGiven || request.roofPart !== undefined || setRoof !== undefined) {
    const floors = request.parts.flatMap((id) => (levels.has(id) ? [{ id, at: levels.get(id)!.floorLevel }] : []))
    const on = levelOf(floors)
    if (on !== null) {
      const convert = (r: Roof): Roof => ({ ...r, eaves: lower('eaves', r.eaves, on), ...(r.ridge === undefined ? {} : { ridge: lower('ridge', r.ridge, on) }) })
      if (roofGiven) roof = convert(request.roof!)
      if (setRoof !== undefined) set = { ...set, roof: convert(setRoof) }
      if (request.roofPart !== undefined) roofPart = { ...request.roofPart, height: lower(`${request.roofPart.kind} ${request.roofPart.id} height`, request.roofPart.height, on) }
    }
  }
  if (roomHeight) {
    const rooms = request.parts.filter((id) => isRoom(id))
    const others = request.parts.filter((id) => !isRoom(id))
    if (others.length > 0 && rooms.length === 0 && !roofGiven && request.roofPart === undefined && setRoof === undefined) {
      refuse('edit.set.datum.notRoom', { part: name(others[0]!) })
    }
    const on = rooms.map((id) => {
      const room = plan.rooms.find((r) => r.id === id)
      const level = room === undefined ? undefined : levels.get(floorOf(room))?.floorLevel
      return room === undefined || level === undefined ? [] : [{ id: floorOf(room), at: level + roomFloorOffset(room) }]
    }).flat()
    const level = levelOf(on)
    if (level !== null) set = { ...set, height: lower('height', request.set!['height'] as number, { level: level.level, floor: level.floor }) }
  }
  return { ...(roof === undefined ? {} : { roof }), ...(roofPart === undefined ? {} : { roofPart }), ...(set === undefined ? {} : { set }), lines }
}
