/**
 * ARE-135: three ways of counting floor that use the person's own numbers, beside net and gross.
 * Each is off unless a call gives it, and each gives its figure beside the net, never in place of
 * it. Grid sets none of the numbers: no country, use or building decides any of them.
 *
 * - `excludeUnder`: the net less the floor with less than this clear height over it, under a roof or
 *   a sloping ceiling the plan states (the same reading as the headroom bands). A room with neither
 *   stated has no height to read and is counted whole, and named.
 * - `outdoorFactor`: outdoor space counted at this share of its floor, added beside the net. It is
 *   the library's outdoor weighting (`outdoorWeights`) with one share for every kind.
 * - `shareCommon`: the net of the rooms in no flat (circulation, plant) shared out over the flats the
 *   plan lists, each flat's share in proportion to its net area.
 */
import { floorOf, floorRoofShape, hasSlopedCeiling, roofOverRoom, roomHeadroom, type FloorPlan } from '@ongrid/floorplan/geometry'
import { joined, name, num, said, type Speaker } from '@ongrid/floorplan/messages'
import type { OutdoorWeight } from '@ongrid/floorplan/geometry/areas'
import { OUTDOOR_KINDS, type OutdoorKind } from '@ongrid/floorplan/types/floorplan'
import type { Display } from '@ongrid/floorplan/types/units'
import type { FlatAreas, FloorAreas, PlanAreas, RoomArea } from './areas'
import { stateText } from './state'
import { areaText, lengthText } from './units'

/** What a call may ask for. */
export interface AreaOptionsAsked {
  /** Metres: leave out the floor with less than this clear height over it. */
  readonly excludeUnder?: number
  /** 0 to 1: count outdoor space at this share of its floor. */
  readonly outdoorFactor?: number
  /** Share the rooms in no flat over the flats, by their net area. */
  readonly shareCommon?: boolean
}

/** The least and most a clear height to leave out under may be, in metres. */
export const EXCLUDE_UNDER_LEAST = 0.5
export const EXCLUDE_UNDER_MOST = 6

/** Refuses a number a call gave that is out of its range; the library and the tools both say it the same way. */
export function checkAreaOptions(asked: AreaOptionsAsked): void {
  const { excludeUnder, outdoorFactor, shareCommon } = asked
  if (excludeUnder !== undefined && !(typeof excludeUnder === 'number' && Number.isFinite(excludeUnder) && excludeUnder >= EXCLUDE_UNDER_LEAST && excludeUnder <= EXCLUDE_UNDER_MOST)) {
    throw new RangeError(`excludeUnder is a clear height in metres from ${EXCLUDE_UNDER_LEAST} to ${EXCLUDE_UNDER_MOST}, such as 1.5: got ${JSON.stringify(excludeUnder)}.`)
  }
  if (outdoorFactor !== undefined && !(typeof outdoorFactor === 'number' && Number.isFinite(outdoorFactor) && outdoorFactor >= 0 && outdoorFactor <= 1)) {
    throw new RangeError(`outdoorFactor is a share of the floor from 0 to 1, such as 0.5: got ${JSON.stringify(outdoorFactor)}.`)
  }
  if (shareCommon !== undefined && typeof shareCommon !== 'boolean') throw new RangeError(`shareCommon is true or false: got ${JSON.stringify(shareCommon)}.`)
}

/** The library's outdoor weights for one share of every kind of outdoor space. */
export function outdoorWeightsFor(factor: number): Readonly<Partial<Record<OutdoorKind, OutdoorWeight>>> {
  const rule = `Outdoor space counted at ${Number((factor * 100).toFixed(2))}% of its floor, the share the call gave.`
  return Object.fromEntries(OUTDOOR_KINDS.map((kind) => [kind, { weight: factor, rule }])) as Partial<Record<OutdoorKind, OutdoorWeight>>
}

export interface ExcludeUnderFigure {
  readonly height: number
  /** The net less the floor under `height`, on the floors given. */
  readonly net: number
  /** The floor left out. */
  readonly under: number
  readonly floors: readonly { readonly floor: string; readonly net: number; readonly under: number }[]
  /** Each room that lost floor. */
  readonly rooms: readonly { readonly floor: string; readonly id: string; readonly name: string; readonly under: number }[]
  /** On a plan that lists flats, each flat's net less the floor under `height` in its rooms. */
  readonly flats: readonly { readonly id: string; readonly name: string; readonly net: number; readonly under: number }[]
  /** Rooms the net counts that state no roof or sloping ceiling over them: counted whole. */
  readonly notStated: readonly { readonly floor: string; readonly id: string; readonly name: string }[]
}

export interface OutdoorFactorFigure {
  readonly factor: number
  /** The floor of every outdoor space on the floors given. */
  readonly area: number
  /** The share of it counted. */
  readonly counted: number
  /** The net with that share added. */
  readonly withNet: number
}

export interface ShareCommonFigure {
  /** Whether the plan lists flats; without them there are no common parts to share. */
  readonly listed: boolean
  /** The net of the rooms in no flat. */
  readonly common: number
  /** The flats' net areas added up. */
  readonly flatsNet: number
  readonly flats: readonly { readonly id: string; readonly name: string; readonly net: number; readonly share: number; readonly withShare: number }[]
}

/** The options a call gave, each with its figure; a key is present only when the call gave it. */
export interface AreaOptionsFigure {
  readonly excludeUnder?: ExcludeUnderFigure
  readonly outdoorFactor?: OutdoorFactorFigure
  readonly shareCommon?: ShareCommonFigure
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

/** The floor of a room with less than `height` over it, or null when the plan states no roof or slope over it. */
function floorUnder(plan: FloorPlan, floor: string, id: string, net: number, height: number): number | null {
  const room = plan.rooms.find((r) => r.id === id && floorOf(r) === floor)
  if (room === undefined) return null
  const sloping = hasSlopedCeiling(room)
  if (!sloping && (floorRoofShape(plan, floor) === null || roofOverRoom(plan, room) === null)) return null
  const band = roomHeadroom(plan, room, undefined, [height])?.bands[0]
  if (band === undefined) return null
  return Math.min(net, Math.max(0, net - band.area))
}

/** The figures of the options a call gave, from the areas it was measured with. `counted` says which rooms the totals hold. */
export function areaOptionsFigure(plan: FloorPlan, areas: Omit<PlanAreas, 'areaOptions'>, asked: AreaOptionsAsked, counted: (room: RoomArea) => boolean): AreaOptionsFigure | undefined {
  const figure: { -readonly [K in keyof AreaOptionsFigure]: AreaOptionsFigure[K] } = {}
  if (asked.excludeUnder !== undefined) figure.excludeUnder = excludeUnderFigure(plan, areas, asked.excludeUnder, counted)
  if (asked.outdoorFactor !== undefined) {
    const area = areas.outdoor?.area ?? 0
    figure.outdoorFactor = { factor: asked.outdoorFactor, area, counted: areas.outdoor?.weighted?.area ?? 0, withNet: areas.outdoor?.weighted?.withNet ?? areas.net }
  }
  if (asked.shareCommon === true) figure.shareCommon = shareCommonFigure(areas)
  return Object.keys(figure).length === 0 ? undefined : figure
}

function excludeUnderFigure(plan: FloorPlan, areas: Omit<PlanAreas, 'areaOptions'>, height: number, counted: (room: RoomArea) => boolean): ExcludeUnderFigure {
  const rooms: { floor: string; id: string; name: string; under: number }[] = []
  const notStated: { floor: string; id: string; name: string }[] = []
  const floors = areas.floors.map((f: FloorAreas) => {
    let under = 0
    for (const room of f.rooms) {
      if (!counted(room) || room.net === null) continue
      const left = floorUnder(plan, f.floor, room.id, room.net, height)
      if (left === null) notStated.push({ floor: f.floor, id: room.id, name: room.name })
      else if (left > 0) {
        under += left
        rooms.push({ floor: f.floor, id: room.id, name: room.name, under: left })
      }
    }
    return { floor: f.floor, net: f.net - under, under }
  })
  const lost = new Map(rooms.map((r) => [`${r.floor}\u0000${r.id}`, r.under] as const))
  const floorOfRoom = new Map(plan.rooms.map((room) => [room.id, floorOf(room)] as const))
  const flats = areas.flats.map((flat: FlatAreas) => {
    const under = sum(flat.rooms.map((id) => lost.get(`${floorOfRoom.get(id) ?? ''}\u0000${id}`) ?? 0))
    return { id: flat.id, name: flat.name, net: flat.net - under, under }
  })
  const under = sum(floors.map((f) => f.under))
  return { height, net: areas.net - under, under, floors, rooms, flats, notStated }
}

function shareCommonFigure(areas: Omit<PlanAreas, 'areaOptions'>): ShareCommonFigure {
  if (areas.notInFlats === null) return { listed: false, common: 0, flatsNet: 0, flats: [] }
  const common = areas.notInFlats
  const flatsNet = sum(areas.flats.map((flat) => flat.net))
  const flats = areas.flats.map((flat) => {
    const share = flatsNet > 0 ? (common * flat.net) / flatsNet : 0
    return { id: flat.id, name: flat.name, net: flat.net, share, withShare: flat.net + share }
  })
  return { listed: true, common, flatsNet, flats }
}

const r = (v: number): number => Math.round(Number((v * 1e6).toPrecision(12))) / 1e6 + 0

/** The options' figures as data, rounded to the millimetre's square. */
export function areaOptionData(options: AreaOptionsFigure): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const under = options.excludeUnder
  if (under !== undefined) {
    out['excludeUnder'] = {
      height: under.height,
      net: r(under.net),
      under: r(under.under),
      floors: under.floors.map((f) => ({ floor: f.floor, net: r(f.net), under: r(f.under) })),
      rooms: under.rooms.map((room) => ({ floor: room.floor, id: room.id, name: room.name, under: r(room.under) })),
      ...(under.flats.length === 0 ? {} : { flats: under.flats.map((f) => ({ id: f.id, name: f.name, net: r(f.net), under: r(f.under) })) }),
      notStated: under.notStated.map((room) => ({ floor: room.floor, id: room.id, name: room.name })),
    }
  }
  const outdoor = options.outdoorFactor
  if (outdoor !== undefined) out['outdoorFactor'] = { factor: outdoor.factor, area: r(outdoor.area), counted: r(outdoor.counted), withNet: r(outdoor.withNet) }
  const share = options.shareCommon
  if (share !== undefined) {
    out['shareCommon'] = share.listed
      ? { listed: true, common: r(share.common), flatsNet: r(share.flatsNet), flats: share.flats.map((f) => ({ id: f.id, name: f.name, net: r(f.net), share: r(f.share), withShare: r(f.withShare) })) }
      : { listed: false }
  }
  return out
}

/** The options' lines for grid_areas, in the speaker's language. */
export function areaOptionLines(options: AreaOptionsFigure, units: Display, s: Speaker, several: boolean, netState?: Parameters<typeof stateText>[0]): string[] {
  const lines: string[] = []
  const under = options.excludeUnder
  if (under !== undefined) {
    lines.push(s.value(said('areas.options.excludeUnder', { height: lengthText(under.height, units), net: `${areaText(under.net, units)}${netState === undefined ? '' : stateText(netState, several, s)}`, under: areaText(under.under, units) })))
    if (under.floors.length > 1) for (const f of under.floors) lines.push(`  ${s.value(said('areas.options.excludeUnder.floor', { floor: name(f.floor), net: areaText(f.net, units), under: areaText(f.under, units) }))}`)
    for (const f of under.flats) lines.push(`  ${s.value(said('areas.options.excludeUnder.flat', { flat: name(f.name), net: areaText(f.net, units), under: areaText(f.under, units) }))}`)
    if (under.notStated.length > 0) lines.push(s.value(said('areas.options.excludeUnder.notStated', { rooms: joined(under.notStated.map((room) => name(several ? `${room.name}, ${room.floor}` : room.name)), 'join.comma') })))
  }
  const outdoor = options.outdoorFactor
  if (outdoor !== undefined) {
    const share = num(String(Number((outdoor.factor * 100).toFixed(2))))
    // Where the plan has outdoor space the answer's own lines say what it counts, kind by kind; only a plan with none needs this one.
    if (outdoor.area === 0) lines.push(s.value(said('areas.options.outdoor.none', { share })))
  }
  const common = options.shareCommon
  if (common !== undefined) {
    if (!common.listed) lines.push(s.say('areas.options.share.noFlats'))
    else {
      lines.push(s.value(said('areas.options.share', { common: areaText(common.common, units), net: areaText(common.flatsNet, units) })))
      for (const f of common.flats) lines.push(`  ${s.value(said('areas.options.share.flat', { flat: name(f.name), net: areaText(f.net, units), share: areaText(f.share, units), withShare: areaText(f.withShare, units) }))}`)
    }
  }
  return lines
}
