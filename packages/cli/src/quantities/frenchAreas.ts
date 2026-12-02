/**
 * CMD-132: the three area figures people quote for a home in France, each by its own measure and
 * never one for another: the habitable area of each home, the area of each lot in a co-owned
 * building, and the floor area of each level. Per flat, per level, per building the plan names and
 * in all, each with what it leaves out, room by room.
 *
 * Made from `planAreas`' rooms (their net, use, floor and flat) and three readings of the plan the
 * core already gives: each room's floor with at least the measure's lowest height over it
 * (`roomHeadroom`, from its height, its lowered ceilings and the roof over it), the openings that
 * stairs, stair rooms, lifts and ramps cut in each slab (`planEnvelope`), and each stated stair's
 * footprint on the floor it rises from (`planStairs`). The figures each measure reads from its
 * document (the lowest height, the smallest lot, the common share) are records in
 * `packages/rules` (`FRENCH_AREA_MEASURES`), found by an AI and checked by no person.
 *
 * Per room, after `notCounted` (a zone counts with its room; outdoor space, a void and a room named
 * outside are left out):
 * - habitable: rooms in no flat, stair and lift rooms, parking, plant and comms rooms and rooms on a
 *   floor below the ground floor are left out; a counted room is less the stairs rising from it,
 *   the stair openings in it and its floor under the lowest height;
 * - lot (Carrez): the same, except that plant and comms rooms and rooms below the ground floor
 *   count, and a storage room below the ground floor (a cellar) does not;
 * - floor area: each level's gross internal area less its slab openings, the parking rooms, the
 *   floor under the lowest height and, in a building of more than one flat, the plant and comms
 *   rooms and the cellars; then, where the flats are reached through rooms in no flat, less the
 *   common share of what is left.
 * With no flats listed, the plan's rooms are one home. Pure: a plan and its areas in, figures out.
 */
import { FRENCH_AREA_MEASURES, type FrenchAreaMeasure, type PlaceAreaMeasure } from '@ongrid/rules'
import { footprintFloors, indexPlan, planForFloor, type FloorPlan, type PlanIndex } from '@ongrid/floorplan/geometry'
import { roomHeadroom } from '@ongrid/floorplan/geometry/roofs'
import { planEnvelope, type SlabOpeningKind } from '@ongrid/floorplan/geometry/envelope'
import { planStairs } from '@ongrid/floorplan/geometry/stairs'
import { joined, name, num, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { notCounted, type PlanAreas, type RoomArea } from './areas'
import { areaText } from './units'

/** Why floor is left out of a measure, whole rooms first, then parts of rooms and the common share. */
export type FrenchWhy = 'outdoor' | 'void' | 'namedOutside' | 'commonParts' | 'stair' | 'lift' | 'parking' | 'plant' | 'belowGround' | 'cellar' | 'lowHeadroom' | 'commonShare'

/** Floor a measure leaves out: a room's whole floor or a part of it, or the common share (no room). */
export interface FrenchLeftOut {
  readonly floor: string
  readonly room: string | null
  readonly why: FrenchWhy
  readonly area: number
}

/** A home: a flat the plan lists, or the plan's rooms as one when it lists none. */
export interface FrenchHome {
  readonly id: string | null
  readonly name: string | null
  readonly floors: readonly string[]
  readonly habitable: number
  readonly carrez: number
  /** The lot is under the smallest lot its measure counts. */
  readonly smallLot: boolean
}

export interface FrenchRow {
  readonly habitable: number
  readonly carrez: number
  /** Null where the level's gross internal area is not known. */
  readonly floorArea: number | null
}

export interface FrenchAreas {
  readonly measures: Readonly<Record<FrenchAreaMeasure, PlaceAreaMeasure>>
  readonly flatsListed: boolean
  readonly homes: readonly FrenchHome[]
  readonly floors: readonly (FrenchRow & { readonly id: string })[]
  readonly buildings: readonly (FrenchRow & { readonly id: string; readonly name: string })[]
  readonly total: FrenchRow
  /** More than one flat: plant, comms and cellars come off the floor area. */
  readonly collective: boolean
  /** The flats are reached through rooms in no flat: the common share comes off the floor area. */
  readonly commonServed: boolean
  readonly leftOut: Readonly<Record<FrenchAreaMeasure, readonly FrenchLeftOut[]>>
}

const STAIR_KINDS: Readonly<Record<SlabOpeningKind, FrenchWhy | null>> = { stair: 'stair', 'stair-room': 'stair', lift: 'lift', ramp: 'parking', void: null }
const PLANT_USES = new Set(['plant', 'comms'])
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

/** The figures, for a plan built in France; else null. */
export function frenchAreasOf(plan: FloorPlan, areas: PlanAreas): FrenchAreas | null {
  if (areas.reader.country !== 'FR') return null
  const measures = FRENCH_AREA_MEASURES
  const aboveGround = new Set(footprintFloors(plan))
  const below = (floor: string): boolean => aboveGround.size > 0 && !aboveGround.has(floor)

  // Who each room is in: a flat's rooms, counted or not.
  const flatOf = new Map<string, string>()
  for (const flat of areas.flats) for (const id of [...flat.rooms, ...flat.notCounted.map((n) => n.id)]) flatOf.set(id, flat.id)
  const flatsListed = areas.flats.length > 0
  const collective = areas.flats.length > 1

  // The slab openings on each floor, by the room that holds them (null: none does).
  const shown = new Set(areas.floors.map((f) => f.floor))
  const openings = new Map<string, { room: string | null; why: FrenchWhy; area: number }[]>()
  for (const f of planEnvelope(plan, { floors: [...shown] }).floors) {
    const list = (f.slab?.openings ?? []).flatMap((o) => (STAIR_KINDS[o.kind] === null ? [] : [{ room: o.room, why: STAIR_KINDS[o.kind]!, area: o.area }]))
    openings.set(f.floor, list)
  }
  // Each stated stair's flights and landings, on the room it rises from.
  const flights = new Map<string, number>()
  for (const stair of planStairs(plan, () => new Set()).stairs) {
    if (stair.lower.room === null) continue
    const at = `${stair.lower.floor}|${stair.lower.room}`
    flights.set(at, (flights.get(at) ?? 0) + stair.footprint)
  }

  // Each room's floor under the lowest height (the three records give the same one).
  const indexes = new Map<string, PlanIndex>()
  const rooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const lowFloor = (room: RoomArea, height: number): number => {
    const stated = rooms.get(room.id)
    if (stated === undefined) return 0
    let index = indexes.get(room.floor)
    if (index === undefined) {
      index = indexPlan(planForFloor(plan, room.floor))
      indexes.set(room.floor, index)
    }
    const found = roomHeadroom(plan, stated, index, [height])
    return found === null ? 0 : Math.max(0, found.area - (found.bands[0]?.area ?? found.area))
  }

  const leftOut: Record<FrenchAreaMeasure, FrenchLeftOut[]> = { habitable: [], carrez: [], floor: [] }
  const perRoom = { habitable: new Map<string, number>(), carrez: new Map<string, number>() }
  const floorRows: (FrenchRow & { id: string })[] = []

  for (const f of areas.floors) {
    const onFloor = openings.get(f.floor) ?? []
    const inRoom = (id: string): number => sum(onFloor.filter((o) => o.room === id).map((o) => o.area))
    let habitable = 0
    let carrez = 0
    const floorOff: FrenchLeftOut[] = onFloor.map((o) => ({ floor: f.floor, room: o.room, why: o.why, area: o.area }))
    for (const room of f.rooms) {
      const not = notCounted(room)
      if (not === 'zone') continue
      const net = room.net ?? 0
      const whole = (why: FrenchWhy): FrenchLeftOut => ({ floor: f.floor, room: room.id, why, area: net })
      const wholeWhy: FrenchWhy | null = not === 'outdoor' ? 'outdoor' : not === 'void' ? 'void' : not === 'outside' ? 'namedOutside' : null
      if (room.net === null) continue
      // The floor area: the gross internal area holds no outdoor space, void or room named outside; a stair or lift over the one below is a slab opening.
      if (wholeWhy === null && not !== 'shaft') {
        const take: FrenchWhy | null = room.use === 'parking' ? 'parking' : collective && room.use !== null && PLANT_USES.has(room.use) ? 'plant' : collective && room.use === 'storage' && below(f.floor) ? 'cellar' : null
        if (take !== null) floorOff.push(whole(take))
        else {
          const low = Math.min(lowFloor(room, measures.floor.figures.lowestHeight.value), Math.max(0, net - inRoom(room.id)))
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
        const low = Math.min(net - stairs, lowFloor(room, measures[measure].figures.lowestHeight.value))
        if (stairs > 0) leftOut[measure].push({ floor: f.floor, room: room.id, why: 'stair', area: stairs })
        if (low > 0) leftOut[measure].push({ floor: f.floor, room: room.id, why: 'lowHeadroom', area: low })
        const counted = net - stairs - low
        perRoom[measure].set(room.id, (perRoom[measure].get(room.id) ?? 0) + counted)
        if (measure === 'habitable') habitable += counted
        else carrez += counted
      }
    }
    leftOut.floor.push(...floorOff)
    const floorArea = f.grossInternal === null ? null : Math.max(0, f.grossInternal - sum(floorOff.map((o) => o.area)))
    floorRows.push({ id: f.floor, habitable, carrez, floorArea })
  }

  // The common share: where the flats are reached through indoor rooms in no flat.
  const commonServed = flatsListed && areas.floors.some((f) => f.rooms.some((r) => notCounted(r) === null && r.net !== null && !flatOf.has(r.id)))
  const share = measures.floor.figures.commonShare?.value ?? 0
  const floors = !commonServed || share === 0
    ? floorRows
    : floorRows.map((row) => {
        if (row.floorArea === null) return row
        const off = row.floorArea * share
        if (off > 0) leftOut.floor.push({ floor: row.id, room: null, why: 'commonShare', area: off })
        return { ...row, floorArea: row.floorArea - off }
      })

  const rowOf = (rows: readonly FrenchRow[]): FrenchRow => ({
    habitable: sum(rows.map((r) => r.habitable)),
    carrez: sum(rows.map((r) => r.carrez)),
    floorArea: rows.some((r) => r.floorArea === null) ? null : sum(rows.map((r) => r.floorArea!)),
  })
  const byId = new Map(floors.map((row) => [row.id, row] as const))
  const buildings = areas.buildings.map((b) => ({ id: b.id, name: b.name, ...rowOf(b.floors.flatMap((id) => byId.get(id) ?? [])) }))

  const smallest = measures.carrez.figures.smallestLot?.value ?? 0
  const homeOf = (id: string | null, homeName: string | null, roomIds: readonly string[], homeFloors: readonly string[]): FrenchHome => {
    const carrez = sum(roomIds.map((r) => perRoom.carrez.get(r) ?? 0))
    return { id, name: homeName, floors: homeFloors, habitable: sum(roomIds.map((r) => perRoom.habitable.get(r) ?? 0)), carrez, smallLot: carrez < smallest }
  }
  const homes = flatsListed
    ? areas.flats.map((flat) => homeOf(flat.id, flat.name, flat.rooms, flat.floors))
    : [homeOf(null, null, [...new Set([...perRoom.habitable.keys(), ...perRoom.carrez.keys()])], floors.map((row) => row.id))]

  return { measures, flatsListed, homes, floors, buildings, total: rowOf(floors), collective, commonServed, leftOut }
}

const WHY_ORDER: readonly FrenchWhy[] = ['commonParts', 'stair', 'lift', 'parking', 'plant', 'belowGround', 'cellar', 'lowHeadroom', 'outdoor', 'void', 'namedOutside', 'commonShare']

/** The figures' lines for grid_areas, in the speaker's language. */
export function frenchAreaLines(french: FrenchAreas, units: Display, s: Speaker): string[] {
  const m = french.measures
  const A = (v: number | null): string => (v === null ? s.say('frenchAreas.notKnown') : areaText(v, units))
  const fig = (measure: FrenchAreaMeasure, v: number | null): string => s.say('frenchAreas.figure', { name: m[measure].name, area: A(v) })
  const row = (where: string, r: FrenchRow): string => `  ${s.say('frenchAreas.level', { where, habitable: fig('habitable', r.habitable), carrez: fig('carrez', r.carrez), floor: fig('floor', r.floorArea) })}`
  const lines = [s.say('frenchAreas.heading')]
  for (const home of french.homes) {
    const small = home.smallLot ? s.say('frenchAreas.small', { name: m.carrez.name, smallest: num(String(m.carrez.figures.smallestLot?.value ?? 0)) }) : ''
    const where = home.name === null ? s.say('frenchAreas.wholePlan') : s.value(name(home.name))
    lines.push(`  ${s.say('frenchAreas.home', { home: where, habitable: fig('habitable', home.habitable), carrez: fig('carrez', home.carrez), small })}`)
  }
  if (french.floors.length > 1) for (const f of french.floors) lines.push(row(s.value(name(f.id)), f))
  for (const b of french.buildings) lines.push(row(s.value(name(b.name)), b))
  lines.push(row(s.say('frenchAreas.all'), french.total))
  const ofRecord = (measure: FrenchAreaMeasure) => ({ name: m[measure].name, document: m[measure].document, clause: m[measure].clause, height: num(String(m[measure].figures.lowestHeight.value)) })
  lines.push(s.say('frenchAreas.measure.habitable', ofRecord('habitable')))
  lines.push(s.say('frenchAreas.measure.carrez', { ...ofRecord('carrez'), habitable: m.habitable.name, smallest: num(String(m.carrez.figures.smallestLot?.value ?? 0)) }))
  lines.push(s.say('frenchAreas.measure.floor', { ...ofRecord('floor'), share: num(String(Math.round((m.floor.figures.commonShare?.value ?? 0) * 100))) }))
  for (const measure of ['habitable', 'carrez', 'floor'] as const) {
    const parts = WHY_ORDER.flatMap((why) => {
      const area = sum(french.leftOut[measure].filter((o) => o.why === why).map((o) => o.area))
      return area > 0 ? [said('frenchAreas.part', { why: said(`frenchAreas.why.${why}`), area: A(area) })] : []
    })
    lines.push(parts.length === 0 ? s.say('frenchAreas.leftOut.none', { name: m[measure].name }) : s.say('frenchAreas.leftOut', { name: m[measure].name, parts: joined(parts, 'join.semicolon') }))
  }
  lines.push(s.say('frenchAreas.cannotSay'))
  lines.push(s.say('frenchAreas.rule'))
  return lines
}

/** The figures as data, rounded to the millimetre's square, with each measure's record. */
export function frenchAreaData(french: FrenchAreas): Record<string, unknown> {
  const r = (v: number | null): number | null => (v === null ? null : Math.round(Number((v * 1e6).toPrecision(12))) / 1e6 + 0)
  const row = (t: FrenchRow): Record<string, number | null> => ({ habitable: r(t.habitable), carrez: r(t.carrez), floorArea: r(t.floorArea) })
  const record = (measure: FrenchAreaMeasure): Record<string, unknown> => {
    const { name: called, document, edition, clause, publisher, figures, read, status, verifiedBy } = french.measures[measure]
    return { name: called, document, edition, clause, publisher, figures, read, status, verifiedBy, leftOut: french.leftOut[measure].map((o) => ({ ...o, area: r(o.area) })) }
  }
  return {
    country: 'FR',
    measures: { habitable: record('habitable'), carrez: record('carrez'), floor: record('floor') },
    homes: french.homes.map((h) => ({ id: h.id, name: h.name, floors: h.floors, habitable: r(h.habitable), carrez: r(h.carrez), smallLot: h.smallLot })),
    floors: french.floors.map((f) => ({ floor: f.id, ...row(f) })),
    ...(french.buildings.length === 0 ? {} : { buildings: french.buildings.map((b) => ({ id: b.id, name: b.name, ...row(b) })) }),
    total: row(french.total),
    collective: french.collective,
    commonServed: french.commonServed,
  }
}
