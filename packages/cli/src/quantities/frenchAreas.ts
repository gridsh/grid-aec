/**
 * CMD-132: the three area figures people quote for a home in France, each by its own measure and
 * never one for another: the habitable area of each home, the area of each lot in a co-owned
 * building, and the floor area of each level. Per flat, per level, per building the plan names and
 * in all, each with what it leaves out, room by room.
 *
 * Grid holds no figure from a law, a code or a standard. The figures the measures turn on (the
 * height under which floor is not counted, the smallest lot, the share taken off for common parts)
 * are the person's, given on the call (`french_figures`) with where they come from. A measure whose
 * figure is not given gives no figure, and the answer names the figures it needs:
 * - habitable: the lowest height;
 * - lot: the lowest height and the smallest lot;
 * - floor area: the lowest height and, where the flats are reached through rooms in no flat, the
 *   common share.
 *
 * Made from `planAreas`' rooms (their net, use, floor and flat) and three readings of the plan the
 * core already gives: each room's floor with at least the lowest height over it (`roomHeadroom`,
 * from its height, its lowered ceilings and the roof over it), the openings that stairs, stair
 * rooms, lifts and ramps cut in each slab (`planEnvelope`), and each stated stair's footprint on the
 * floor it rises from (`planStairs`). Per room, after `notCounted` (a zone counts with its room;
 * outdoor space, a void and a room named outside are left out):
 * - habitable: rooms in no flat, stair and lift rooms, parking, plant and comms rooms and rooms on a
 *   floor below the ground floor are left out; a counted room is less the stairs rising from it,
 *   the stair openings in it and its floor under the lowest height;
 * - lot: the same, except that plant and comms rooms and rooms below the ground floor count, and a
 *   storage room below the ground floor (a cellar) does not;
 * - floor area: each level's gross internal area less its slab openings, the parking rooms, the
 *   floor under the lowest height and, in a building of more than one flat, the plant and comms
 *   rooms and the cellars; then, where the flats are reached through rooms in no flat, less the
 *   common share of what is left.
 * With no flats listed, the plan's rooms are one home. Pure: a plan, its areas and the person's
 * figures in, figures out.
 */
import { footprintFloors, indexPlan, planForFloor, type FloorPlan, type PlanIndex } from '@ongrid/floorplan/geometry'
import { roomHeadroom } from '@ongrid/floorplan/geometry/roofs'
import { planEnvelope, type SlabOpeningKind } from '@ongrid/floorplan/geometry/envelope'
import { planStairs } from '@ongrid/floorplan/geometry/stairs'
import { joined, name, num, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { notCounted, type PlanAreas, type RoomArea } from './areas'
import { areaText } from './units'

export type FrenchMeasure = 'habitable' | 'carrez' | 'floor'
export const FRENCH_MEASURES: readonly FrenchMeasure[] = ['habitable', 'carrez', 'floor']

/** The person's figures, from the document they measure by, with where they come from. */
export interface FrenchFigures {
  /** In metres: floor with less height over it is not counted. */
  readonly lowestHeight?: number
  /** In square metres: a lot under it gets no lot area. */
  readonly smallestLot?: number
  /** From 0 to 1: taken off the floor area where the flats are reached through common parts. */
  readonly commonShare?: number
  readonly source: string
}

/** A figure a measure needs, by the argument's own name. */
export type FrenchFigure = 'lowest_height' | 'smallest_lot' | 'common_share'

/** Why floor is left out of a measure, whole rooms first, then parts of rooms and the common share. */
export type FrenchWhy = 'outdoor' | 'void' | 'namedOutside' | 'commonParts' | 'stair' | 'lift' | 'parking' | 'plant' | 'belowGround' | 'cellar' | 'lowHeadroom' | 'commonShare'

/** Floor a measure leaves out: a room's whole floor or a part of it, or the common share (no room). */
export interface FrenchLeftOut {
  readonly floor: string
  readonly room: string | null
  readonly why: FrenchWhy
  readonly area: number
}

/** A home: a flat the plan lists, or the plan's rooms as one when it lists none. Null where a figure is needed. */
export interface FrenchHome {
  readonly id: string | null
  readonly name: string | null
  readonly floors: readonly string[]
  readonly habitable: number | null
  readonly carrez: number | null
  /** The lot is under the person's smallest lot, so it has no lot area. */
  readonly smallLot: boolean
}

/** Null where a figure is needed, or where the level's gross internal area is not known. */
export interface FrenchRow {
  readonly habitable: number | null
  readonly carrez: number | null
  readonly floorArea: number | null
}

export interface FrenchAreas {
  readonly figures: FrenchFigures | null
  /** The figures each measure needs and was not given; empty where it has them. */
  readonly needs: Readonly<Record<FrenchMeasure, readonly FrenchFigure[]>>
  readonly flatsListed: boolean
  readonly homes: readonly FrenchHome[]
  readonly floors: readonly (FrenchRow & { readonly id: string })[]
  readonly buildings: readonly (FrenchRow & { readonly id: string; readonly name: string })[]
  readonly total: FrenchRow
  /** More than one flat: plant, comms and cellars come off the floor area. */
  readonly collective: boolean
  /** The flats are reached through rooms in no flat: the common share comes off the floor area. */
  readonly commonServed: boolean
  /** Empty for a measure that gives no figure. */
  readonly leftOut: Readonly<Record<FrenchMeasure, readonly FrenchLeftOut[]>>
}

const STAIR_KINDS: Readonly<Record<SlabOpeningKind, FrenchWhy | null>> = { stair: 'stair', 'stair-room': 'stair', lift: 'lift', ramp: 'parking', void: null, hollow: null }
const PLANT_USES = new Set(['plant', 'comms'])
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

/** The figures, for a plan built in France; else null. */
export function frenchAreasOf(plan: FloorPlan, areas: PlanAreas, figures?: FrenchFigures): FrenchAreas | null {
  if (areas.reader.country !== 'FR') return null
  const height = figures?.lowestHeight
  const aboveGround = new Set(footprintFloors(plan))
  const below = (floor: string): boolean => aboveGround.size > 0 && !aboveGround.has(floor)

  // Who each room is in: a flat's rooms, counted or not.
  const flatOf = new Map<string, string>()
  for (const flat of areas.flats) for (const id of [...flat.rooms, ...flat.notCounted.map((n) => n.id)]) flatOf.set(id, flat.id)
  const flatsListed = areas.flats.length > 0
  const collective = areas.flats.length > 1
  // The common share: where the flats are reached through indoor rooms in no flat.
  const commonServed = flatsListed && areas.floors.some((f) => f.rooms.some((r) => notCounted(r) === null && r.net !== null && !flatOf.has(r.id)))

  const needs: Record<FrenchMeasure, FrenchFigure[]> = {
    habitable: height === undefined ? ['lowest_height'] : [],
    carrez: [...(height === undefined ? ['lowest_height' as const] : []), ...(figures?.smallestLot === undefined ? ['smallest_lot' as const] : [])],
    floor: [...(height === undefined ? ['lowest_height' as const] : []), ...(commonServed && figures?.commonShare === undefined ? ['common_share' as const] : [])],
  }
  const given = (measure: FrenchMeasure): boolean => needs[measure].length === 0

  // The slab openings on each floor, by the room that holds them (null: none does).
  const openings = new Map<string, { room: string | null; why: FrenchWhy; area: number }[]>()
  // Each stated stair's flights and landings, on the room it rises from.
  const flights = new Map<string, number>()
  if (height !== undefined) {
    for (const f of planEnvelope(plan, { floors: areas.floors.map((row) => row.floor) }).floors) {
      openings.set(f.floor, (f.slab?.openings ?? []).flatMap((o) => (STAIR_KINDS[o.kind] === null ? [] : [{ room: o.room, why: STAIR_KINDS[o.kind]!, area: o.area }])))
    }
    for (const stair of planStairs(plan, () => new Set()).stairs) {
      if (stair.lower.room === null) continue
      const at = `${stair.lower.floor}|${stair.lower.room}`
      flights.set(at, (flights.get(at) ?? 0) + stair.footprint)
    }
  }

  // Each room's floor under the lowest height.
  const indexes = new Map<string, PlanIndex>()
  const rooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const lowFloor = (room: RoomArea, at: number): number => {
    const stated = rooms.get(room.id)
    if (stated === undefined) return 0
    let index = indexes.get(room.floor)
    if (index === undefined) {
      index = indexPlan(planForFloor(plan, room.floor))
      indexes.set(room.floor, index)
    }
    const found = roomHeadroom(plan, stated, index, [at])
    return found === null ? 0 : Math.max(0, found.area - (found.bands[0]?.area ?? found.area))
  }

  const leftOut: Record<FrenchMeasure, FrenchLeftOut[]> = { habitable: [], carrez: [], floor: [] }
  const perRoom = { habitable: new Map<string, number>(), carrez: new Map<string, number>() }
  const floorRows: { id: string; habitable: number; carrez: number; floorArea: number | null }[] = []

  for (const f of areas.floors) {
    if (height === undefined) break
    const onFloor = openings.get(f.floor) ?? []
    const inRoom = (id: string): number => sum(onFloor.filter((o) => o.room === id).map((o) => o.area))
    let habitable = 0
    let carrez = 0
    const floorOff: FrenchLeftOut[] = onFloor.map((o) => ({ floor: f.floor, room: o.room, why: o.why, area: o.area }))
    for (const room of f.rooms) {
      const not = notCounted(room)
      if (not === 'zone' || room.net === null) continue
      const net = room.net
      const whole = (why: FrenchWhy): FrenchLeftOut => ({ floor: f.floor, room: room.id, why, area: net })
      const wholeWhy: FrenchWhy | null = not === 'outdoor' ? 'outdoor' : not === 'void' ? 'void' : not === 'outside' ? 'namedOutside' : null
      // The floor area: the gross internal area holds no outdoor space, void or room named outside; a stair or lift over the one below is a slab opening.
      if (wholeWhy === null && not !== 'shaft') {
        const take: FrenchWhy | null = room.use === 'parking' ? 'parking' : collective && room.use !== null && PLANT_USES.has(room.use) ? 'plant' : collective && room.use === 'storage' && below(f.floor) ? 'cellar' : null
        if (take !== null) floorOff.push(whole(take))
        else {
          const low = Math.min(lowFloor(room, height), Math.max(0, net - inRoom(room.id)))
          if (low > 0) floorOff.push({ floor: f.floor, room: room.id, why: 'lowHeadroom', area: low })
        }
      }
      // The habitable and lot areas, room by room.
      for (const measure of ['habitable', 'carrez'] as const) {
        const why: FrenchWhy | null =
          wholeWhy ??
          (flatsListed && !flatOf.has(room.id) ? 'commonParts' : null) ??
          (room.use === 'stair' || not === 'shaft' ? 'stair' : null) ??
          (room.use === 'lift' ? 'lift' : null) ??
          (room.use === 'parking' ? 'parking' : null) ??
          (measure === 'habitable' && room.use !== null && PLANT_USES.has(room.use) ? 'plant' : null) ??
          (measure === 'habitable' && below(f.floor) ? 'belowGround' : null) ??
          (measure === 'carrez' && room.use === 'storage' && below(f.floor) ? 'cellar' : null)
        if (why !== null) {
          leftOut[measure].push(whole(why))
          continue
        }
        const stairs = Math.min(net, inRoom(room.id) + (flights.get(`${f.floor}|${room.id}`) ?? 0))
        const low = Math.min(net - stairs, lowFloor(room, height))
        if (stairs > 0) leftOut[measure].push({ floor: f.floor, room: room.id, why: 'stair', area: stairs })
        if (low > 0) leftOut[measure].push({ floor: f.floor, room: room.id, why: 'lowHeadroom', area: low })
        const counted = net - stairs - low
        perRoom[measure].set(room.id, (perRoom[measure].get(room.id) ?? 0) + counted)
        if (measure === 'habitable') habitable += counted
        else carrez += counted
      }
    }
    leftOut.floor.push(...floorOff)
    floorRows.push({ id: f.floor, habitable, carrez, floorArea: f.grossInternal === null ? null : Math.max(0, f.grossInternal - sum(floorOff.map((o) => o.area))) })
  }

  const share = commonServed ? (figures?.commonShare ?? 0) : 0
  const floors = areas.floors.map((f): FrenchRow & { id: string } => {
    const row = floorRows.find((r) => r.id === f.floor)
    if (row === undefined) return { id: f.floor, habitable: null, carrez: null, floorArea: null }
    let floorArea = given('floor') ? row.floorArea : null
    if (floorArea !== null && share > 0) {
      leftOut.floor.push({ floor: f.floor, room: null, why: 'commonShare', area: floorArea * share })
      floorArea -= floorArea * share
    }
    return { id: f.floor, habitable: row.habitable, carrez: given('carrez') ? row.carrez : null, floorArea }
  })
  for (const measure of FRENCH_MEASURES) if (!given(measure)) leftOut[measure] = []

  const add = (values: readonly (number | null)[]): number | null => (values.some((v) => v === null) ? null : sum(values.map((v) => v!)))
  const rowOf = (rows: readonly FrenchRow[]): FrenchRow => ({ habitable: add(rows.map((r) => r.habitable)), carrez: add(rows.map((r) => r.carrez)), floorArea: add(rows.map((r) => r.floorArea)) })
  const byId = new Map(floors.map((row) => [row.id, row] as const))
  const buildings = areas.buildings.map((b) => ({ id: b.id, name: b.name, ...rowOf(b.floors.flatMap((id) => byId.get(id) ?? [])) }))

  const homeOf = (id: string | null, homeName: string | null, roomIds: readonly string[], homeFloors: readonly string[]): FrenchHome => {
    const lot = sum(roomIds.map((r) => perRoom.carrez.get(r) ?? 0))
    const smallLot = given('carrez') && lot < (figures?.smallestLot ?? 0)
    return {
      id,
      name: homeName,
      floors: homeFloors,
      habitable: given('habitable') ? sum(roomIds.map((r) => perRoom.habitable.get(r) ?? 0)) : null,
      carrez: given('carrez') && !smallLot ? lot : null,
      smallLot,
    }
  }
  const homes = flatsListed
    ? areas.flats.map((flat) => homeOf(flat.id, flat.name, flat.rooms, flat.floors))
    : [homeOf(null, null, [...new Set([...perRoom.habitable.keys(), ...perRoom.carrez.keys()])], floors.map((row) => row.id))]

  return { figures: figures ?? null, needs, flatsListed, homes, floors, buildings, total: rowOf(floors), collective, commonServed, leftOut }
}

const WHY_ORDER: readonly FrenchWhy[] = ['commonParts', 'stair', 'lift', 'parking', 'plant', 'belowGround', 'cellar', 'lowHeadroom', 'outdoor', 'void', 'namedOutside', 'commonShare']

/** The figures' lines for grid_areas, in the speaker's language. */
export function frenchAreaLines(french: FrenchAreas, units: Display, s: Speaker): string[] {
  const named = (measure: FrenchMeasure): string => s.say(`frenchAreas.name.${measure}`)
  const A = (v: number | null): string => (v === null ? s.say('frenchAreas.notGiven') : areaText(v, units))
  const fig = (measure: FrenchMeasure, v: number | null): string => s.say('frenchAreas.figure', { name: named(measure), area: A(v) })
  const row = (where: string, r: FrenchRow): string => `  ${s.say('frenchAreas.level', { where, habitable: fig('habitable', r.habitable), carrez: fig('carrez', r.carrez), floor: fig('floor', r.floorArea) })}`
  const lines = [s.say('frenchAreas.heading')]
  const f = french.figures
  if (f !== null) {
    const parts = [
      ...(f.lowestHeight === undefined ? [] : [said('frenchAreas.yours.height', { height: num(String(f.lowestHeight)) })]),
      ...(f.smallestLot === undefined ? [] : [said('frenchAreas.yours.lot', { area: num(String(f.smallestLot)) })]),
      ...(f.commonShare === undefined ? [] : [said('frenchAreas.yours.share', { share: num(String(Math.round(f.commonShare * 1000) / 10)) })]),
    ]
    lines.push(s.say('frenchAreas.yours', { figures: joined(parts, 'join.comma'), source: name(f.source) }))
  }
  for (const measure of FRENCH_MEASURES) {
    const missing = french.needs[measure]
    if (missing.length > 0) lines.push(s.say('frenchAreas.needs', { name: named(measure), figures: joined(missing.map((m) => name(m)), 'join.and') }))
  }
  for (const home of french.homes) {
    const small = home.smallLot ? s.say('frenchAreas.small', { name: named('carrez') }) : ''
    const where = home.name === null ? s.say('frenchAreas.wholePlan') : s.value(name(home.name))
    lines.push(`  ${s.say('frenchAreas.home', { home: where, habitable: fig('habitable', home.habitable), carrez: fig('carrez', home.carrez), small })}`)
  }
  if (french.floors.length > 1) for (const fl of french.floors) lines.push(row(s.value(name(fl.id)), fl))
  for (const b of french.buildings) lines.push(row(s.value(name(b.name)), b))
  lines.push(row(s.say('frenchAreas.all'), french.total))
  for (const measure of FRENCH_MEASURES) lines.push(s.say(`frenchAreas.measure.${measure}`, { name: named(measure), habitable: named('habitable') }))
  for (const measure of FRENCH_MEASURES) {
    if (french.needs[measure].length > 0) continue
    const parts = WHY_ORDER.flatMap((why) => {
      const area = sum(french.leftOut[measure].filter((o) => o.why === why).map((o) => o.area))
      return area > 0 ? [said('frenchAreas.part', { why: said(`frenchAreas.why.${why}`), area: A(area) })] : []
    })
    lines.push(parts.length === 0 ? s.say('frenchAreas.leftOut.none', { name: named(measure) }) : s.say('frenchAreas.leftOut', { name: named(measure), parts: joined(parts, 'join.semicolon') }))
  }
  lines.push(s.say('frenchAreas.cannotSay'))
  lines.push(s.say('frenchAreas.rule'))
  return lines
}

/** The figures as data, rounded to the millimetre's square. */
export function frenchAreaData(french: FrenchAreas): Record<string, unknown> {
  const r = (v: number | null): number | null => (v === null ? null : Math.round(Number((v * 1e6).toPrecision(12))) / 1e6 + 0)
  const row = (t: FrenchRow): Record<string, number | null> => ({ habitable: r(t.habitable), carrez: r(t.carrez), floorArea: r(t.floorArea) })
  const f = french.figures
  return {
    country: 'FR',
    figures: f === null ? null : { source: f.source, ...(f.lowestHeight === undefined ? {} : { lowestHeight: f.lowestHeight }), ...(f.smallestLot === undefined ? {} : { smallestLot: f.smallestLot }), ...(f.commonShare === undefined ? {} : { commonShare: f.commonShare }) },
    needs: french.needs,
    leftOut: Object.fromEntries(FRENCH_MEASURES.map((m) => [m, french.leftOut[m].map((o) => ({ ...o, area: r(o.area) }))])),
    homes: french.homes.map((h) => ({ id: h.id, name: h.name, floors: h.floors, habitable: r(h.habitable), carrez: r(h.carrez), smallLot: h.smallLot })),
    floors: french.floors.map((fl) => ({ floor: fl.id, ...row(fl) })),
    ...(french.buildings.length === 0 ? {} : { buildings: french.buildings.map((b) => ({ id: b.id, name: b.name, ...row(b) })) }),
    total: row(french.total),
    collective: french.collective,
    commonServed: french.commonServed,
  }
}
