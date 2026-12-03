/**
 * SHT-45: the stacking diagram of a building: every floor as one band at its own level, as tall
 * as its floor-to-floor, with what fills it by the kind of building it is, by its zones or by its
 * rooms' uses, its area, its keys or units, and the lift banks that serve it.
 *
 * Nothing is measured here that is not measured elsewhere: the levels are `floorElevations`', the
 * areas `planAreaFigures`', the kind of building `floorBuilding`'s, the flats `planFlats`' and the
 * lift shafts the ones `floorJoins` joins from floor to floor. This lays them out as columns of
 * bands, one column for each building the plan lists and one for the floors in none.
 *
 * - A band runs from its floor's level to the next level up in its column, else its clear height.
 *   Floors at one level share their band's width, side by side.
 * - Its area is the gross external area, else the gross internal, else the net (`measure`).
 * - Its parts: by `kind`, the whole band is its floor's kind of building; by `zone`, each counted
 *   room's `zone` fact (any capitals), else the floor's own; by `use`, each counted room's use. A
 *   room in no net figure (a zone of a room, a stair over the one below, a void, outdoor space) is
 *   in no part. A floor with no room (massing) has its kind or its own zone as one part, and no use.
 * - Its count: keys on a hotel floor, units on any other: the flats whose lowest room is on it,
 *   else the floor's stated `homes`, else, on a hotel floor, its bedrooms.
 * - A lift bank is the lift shafts that serve the same floors of one column; a shaft is the lift
 *   rooms joined from floor to floor, or a lone lift room. A shaft through floors of two buildings
 *   is in each one's column, for that building's own floors.
 *
 * Pure, and never throws on a plan the schema reads.
 */
import type { BuildingType, Floor, FloorPlan, Room } from '../types/floorplan'
import { planAreaFigures, type FloorAreaFigures, type RoomAreaFigure } from './areas'
import { planBuildings } from './buildings'
import { floorElevations } from './elevations'
import { floorJoins } from './floorJoins'
import { floorBuilding, floorHasGeometry, floorOf, planFloors } from './floors'
import { planFlats } from './flats'

/** SHT-45: what a stacking diagram's bands are coloured by. */
export const STACK_COLOURS = ['kind', 'zone', 'use'] as const
export type StackColour = (typeof STACK_COLOURS)[number]

/** The fact a room or a floor states its zone with, read in any capitals. */
export const ZONE_FACT = 'zone'

/** One part of a band: what it is by the colour asked (a kind of building, a zone, a use; '' when not said) and its area. */
export interface StackPart {
  readonly key: string
  readonly area: number
}

/** One floor as a band of the diagram. */
export interface StackBand {
  readonly floor: string
  readonly name: string
  /** Its floor level, and the next level up in its column (else its level and clear height), metres from the datum. */
  readonly bottom: number
  readonly top: number
  /** Which of the floors at its level it is, from 0, and how many there are: they share the band's width. */
  readonly slot: number
  readonly slots: number
  /** Its area, and which measure that is; null when none could be worked out. */
  readonly area: number | null
  readonly measure: 'grossExternal' | 'grossInternal' | 'net'
  /** Its parts, largest first; empty when nothing on it is said by the colour asked. */
  readonly parts: readonly StackPart[]
  /** Its kind of building, as the plan or the floor states it; null when neither does. */
  readonly kind: BuildingType | null
  /** Its keys (a hotel floor) or units (any other); null when it has none to count. */
  readonly count: { readonly what: 'keys' | 'units'; readonly n: number } | null
  /** The floor states an outline and no walls yet (BRF-4). */
  readonly massing: boolean
}

/** One building's stack: its floors from the lowest up. */
export interface StackColumn {
  /** The building's id; null for the floors in no building (every floor, on a plan that lists none). */
  readonly building: string | null
  readonly name: string | null
  readonly bands: readonly StackBand[]
}

/** The lift shafts of one column that serve the same floors. */
export interface LiftBank {
  /** The column's building, as in `StackColumn`. */
  readonly building: string | null
  /** How many shafts it holds. */
  readonly lifts: number
  /** The floors it serves, from the lowest up. */
  readonly floors: readonly string[]
  /** The lift rooms it is drawn from, by floor and id. */
  readonly rooms: readonly { readonly floor: string; readonly room: string }[]
  /** The bottom of its lowest floor's band and the top of its highest's. */
  readonly bottom: number
  readonly top: number
}

export interface StackDiagram {
  readonly colour: StackColour
  readonly columns: readonly StackColumn[]
  /** Every part's key over the whole diagram, the largest in all first, '' (not said) last. */
  readonly keys: readonly string[]
  readonly banks: readonly LiftBank[]
  /** The lowest band's bottom and the highest's top; 0 and 0 with no band. */
  readonly bottom: number
  readonly top: number
  /** The bands' areas in all (null when none is known), and their keys and units. */
  readonly totals: { readonly area: number | null; readonly keys: number; readonly units: number }
}

const finiteLevel = (floor: Floor): number => (Number.isFinite(floor.level) ? floor.level : 0)

/** A part's fact by name, in any capitals, as text; null when it states none. */
function factOf(properties: Readonly<Record<string, string | number | boolean>> | undefined, name: string): string | null {
  if (properties === undefined) return null
  for (const [fact, value] of Object.entries(properties)) if (fact.trim().toLowerCase() === name) return String(value).trim() || null
  return null
}

/** A room the net counts, and so a band's parts: no zone of a room, no stair over the one below, no void and no outdoor space. */
const counted = (room: RoomAreaFigure): boolean => !room.outside && room.zoneOf === null && room.countedWith === undefined && room.void === undefined && room.outdoor === undefined

/** Adds up areas by key, largest first, '' last. */
function partsOf(areas: ReadonlyMap<string, number>): StackPart[] {
  return [...areas].map(([key, area]) => ({ key, area })).sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || b.area - a.area || a.key.localeCompare(b.key))
}

function bandParts(colour: StackColour, figures: FloorAreaFigures | undefined, rooms: ReadonlyMap<string, Room>, floor: Floor, kind: BuildingType | null, area: number | null): StackPart[] {
  const whole = area ?? 0
  if (colour === 'kind') return [{ key: kind ?? '', area: whole }]
  const floorZone = factOf(floor.properties, ZONE_FACT)
  const own = (figures?.rooms ?? []).filter(counted)
  if (own.length === 0) return colour === 'zone' && floorZone !== null ? [{ key: floorZone, area: whole }] : []
  const sums = new Map<string, number>()
  for (const figure of own) {
    const key = colour === 'use' ? figure.use ?? '' : factOf(rooms.get(figure.id)?.properties, ZONE_FACT) ?? floorZone ?? ''
    sums.set(key, (sums.get(key) ?? 0) + figure.area)
  }
  return partsOf(sums)
}

/**
 * The stacking diagram of `plan`, its bands coloured by `colour`. A plan with nothing drawn on any
 * floor gives no column.
 */
export function stackDiagram(plan: FloorPlan, colour: StackColour = 'kind'): StackDiagram {
  const floors = planFloors(plan).filter((floor) => floorHasGeometry(plan, floor.id))
  const levels = floorElevations(plan).floors
  let figures: ReadonlyMap<string, FloorAreaFigures>
  try {
    figures = new Map(planAreaFigures(plan).floors.map((f) => [f.floor, f] as const))
  } catch {
    figures = new Map()
  }
  const rooms = new Map<string, Room>()
  for (const room of plan.rooms) if (!rooms.has(room.id)) rooms.set(room.id, room)

  // The units of a floor: the flats whose lowest room is on it, so a duplex is counted once.
  const flatsOn = new Map<string, number>()
  for (const flat of planFlats(plan)) {
    const lowest = flat.floors[0]
    if (lowest !== undefined) flatsOn.set(lowest, (flatsOn.get(lowest) ?? 0) + 1)
  }

  // One column for each building the plan lists, in its order, and one for the floors in none.
  const listed = planBuildings(plan)
  const holder = new Map(listed.flatMap((b) => b.floors.map((f) => [f, b.id] as const)))
  const groups: { building: string | null; name: string | null; floors: Floor[] }[] = listed.map((b) => ({ building: b.id, name: b.name, floors: floors.filter((f) => holder.get(f.id) === b.id) }))
  groups.push({ building: null, name: null, floors: floors.filter((f) => !holder.has(f.id)) })

  const bandOf = new Map<string, StackBand>()
  const columns: StackColumn[] = []
  for (const group of groups) {
    if (group.floors.length === 0) continue
    const at = (floor: Floor): { bottom: number; clear: number } => {
      const level = levels.get(floor.id)
      return { bottom: level?.floorLevel ?? 0, clear: level?.clearHeight ?? 0 }
    }
    const ordered = [...group.floors].sort((a, b) => at(a).bottom - at(b).bottom || finiteLevel(a) - finiteLevel(b))
    const bottoms = [...new Set(ordered.map((f) => at(f).bottom))]
    const bands: StackBand[] = []
    for (const floor of ordered) {
      const { bottom, clear } = at(floor)
      const next = bottoms.find((b) => b > bottom)
      const sharing = ordered.filter((f) => at(f).bottom === bottom)
      const f = figures.get(floor.id)
      const gross = f?.grossExternal ?? f?.grossInternal ?? null
      const area = gross ?? (f === undefined ? null : f.net)
      const measure = f?.grossExternal != null ? 'grossExternal' : f?.grossInternal != null ? 'grossInternal' : 'net'
      const kind = floorBuilding(plan, floor.id) ?? null
      const hotel = kind === 'hotel'
      const homes = floor.homes
      const bedrooms = hotel ? plan.rooms.filter((r) => floorOf(r) === floor.id && r.use === 'bedroom' && r.partOf === undefined).length : 0
      const n = flatsOn.get(floor.id) ?? homes ?? (bedrooms > 0 ? bedrooms : null)
      const band: StackBand = {
        floor: floor.id,
        name: floor.name,
        bottom,
        top: next ?? bottom + Math.max(clear, 0),
        slot: sharing.indexOf(floor),
        slots: sharing.length,
        area,
        measure,
        parts: bandParts(colour, f, rooms, floor, kind, area),
        kind,
        count: n === null ? null : { what: hotel ? 'keys' : 'units', n },
        massing: f?.massing === true,
      }
      bands.push(band)
      bandOf.set(floor.id, band)
    }
    columns.push({ building: group.building, name: group.name, bands })
  }

  const all = columns.flatMap((c) => c.bands)
  const keyAreas = new Map<string, number>()
  for (const band of all) for (const part of band.parts) keyAreas.set(part.key, (keyAreas.get(part.key) ?? 0) + part.area)
  const known = all.map((b) => b.area).filter((a): a is number => a !== null)
  return {
    colour,
    columns,
    keys: partsOf(keyAreas).map((p) => p.key),
    banks: liftBanks(plan, bandOf, holder),
    bottom: all.length === 0 ? 0 : Math.min(...all.map((b) => b.bottom)),
    top: all.length === 0 ? 0 : Math.max(...all.map((b) => b.top)),
    totals: {
      area: known.length === 0 ? null : known.reduce((a, b) => a + b, 0),
      keys: all.reduce((n, b) => n + (b.count?.what === 'keys' ? b.count.n : 0), 0),
      units: all.reduce((n, b) => n + (b.count?.what === 'units' ? b.count.n : 0), 0),
    },
  }
}

/** The lift banks: the shafts `floorJoins` joins, or lone lift rooms, grouped by column and the floors they serve. */
function liftBanks(plan: FloorPlan, bandOf: ReadonlyMap<string, StackBand>, holder: ReadonlyMap<string, string>): LiftBank[] {
  const lifts = plan.rooms.filter((room) => room.use === 'lift' && bandOf.has(floorOf(room)))
  if (lifts.length === 0) return []
  const node = (floor: string, room: string): string => `${floor}\u0000${room}`
  const parent = new Map<string, string>()
  const find = (a: string): string => {
    let at = a
    while (parent.get(at) !== at) at = parent.get(at)!
    parent.set(a, at)
    return at
  }
  for (const room of lifts) parent.set(node(floorOf(room), room.id), node(floorOf(room), room.id))
  let joins: readonly { kind: string; lower: { floor: string; room: string }; upper: { floor: string; room: string } }[] = []
  try {
    joins = floorJoins(plan).joins
  } catch {
    joins = []
  }
  for (const join of joins) {
    if (join.kind !== 'lift') continue
    const a = node(join.lower.floor, join.lower.room)
    const b = node(join.upper.floor, join.upper.room)
    if (!parent.has(a) || !parent.has(b)) continue
    parent.set(find(a), find(b))
  }
  const shafts = new Map<string, { floor: string; room: string }[]>()
  for (const room of lifts) {
    const root = find(node(floorOf(room), room.id))
    shafts.set(root, [...(shafts.get(root) ?? []), { floor: floorOf(room), room: room.id }])
  }
  const banks = new Map<string, { building: string | null; floors: string[]; rooms: { floor: string; room: string }[]; lifts: number }>()
  // A shaft through floors of two buildings is drawn in each one's column, for its own floors.
  const inColumns = [...shafts.values()].flatMap((rooms) => {
    const byColumn = new Map<string | null, { floor: string; room: string }[]>()
    for (const r of rooms) {
      const column = holder.get(r.floor) ?? null
      byColumn.set(column, [...(byColumn.get(column) ?? []), r])
    }
    return [...byColumn].map(([building, own]) => ({ building, rooms: own }))
  })
  for (const { building, rooms } of inColumns) {
    const served = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => bandOf.get(a)!.bottom - bandOf.get(b)!.bottom)
    const key = `${building ?? ''}\u0000${served.join('\u0000')}`
    const bank = banks.get(key) ?? { building, floors: served, rooms: [], lifts: 0 }
    bank.rooms.push(...rooms)
    bank.lifts += 1
    banks.set(key, bank)
  }
  return [...banks.values()]
    .map((bank) => ({
      ...bank,
      bottom: Math.min(...bank.floors.map((f) => bandOf.get(f)!.bottom)),
      top: Math.max(...bank.floors.map((f) => bandOf.get(f)!.top)),
    }))
    .sort((a, b) => a.bottom - b.bottom || b.top - a.top)
}
