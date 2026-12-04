/**
 * ARE-125: the mix of a building's units by type, for any kind of building, in its own words.
 *
 * The units are the plan's own list of lettable units (`flats`, CNT-4), whatever the building
 * calls them: storage units, hotel suites, office suites, market stands. With no list, they are
 * the rooms the totals count that state the firm's own type (`roomType`, CNT-5): a hotel's rooms
 * by "King" and "Twin", a storage floor's lockers by size. Each type gives its count, its share of
 * all units, its area in all and on average, and its count and area on each floor.
 *
 * The word is the building's (`MIX_WORDS`): keys in a hotel, suites in an office, stands in a hall
 * for gatherings or culture, flats in homes, units in any other. Bedrooms are only said of flats.
 *
 * A unit is counted once, on the lowest floor it has a room on (a duplex once); its area goes to
 * each floor by its rooms there. Its area is its net, as `grid_areas` measures it.
 *
 * Pure: the survey in, figures out. The words are in the message files.
 */
import { compareIds, planFlatTypes } from '@ongrid/floorplan/geometry'
import { english, said } from '@ongrid/floorplan/messages'
import type { BuildingType } from '@ongrid/floorplan/types/floorplan'
import { notCounted, planAreas } from './areas'
import { joinStates, type AreaState } from './state'
import type { Survey } from './survey'
import { csv, sqFt } from './units'

/** What the units are called. */
export const MIX_WORDS = ['units', 'suites', 'keys', 'stands', 'flats'] as const
export type MixWord = (typeof MIX_WORDS)[number]

/** Where the units come from: the plan's flats list, the rooms' own types, or nowhere. */
export type MixSource = 'flats' | 'rooms' | 'none'

/** The word for the units of one kind of building. */
const WORD_OF_KIND: Readonly<Partial<Record<BuildingType, MixWord>>> = { hotel: 'keys', office: 'suites', assembly: 'stands', culture: 'stands', home: 'flats', flats: 'flats' }

/** A type's count and area on one floor. */
export interface MixFloor {
  readonly floor: string
  readonly floorName: string
  readonly count: number
  readonly area: number
}

/** One type of the mix. */
export interface MixRow {
  /** The type's id (a flat type's id, a room's type as written); null for the units with none. */
  readonly type: string | null
  readonly name: string
  readonly count: number
  /** Its share of all units, 0 to 1. */
  readonly share: number
  readonly area: number
  /** The area of one unit of it on average; null with none. */
  readonly each: number | null
  /** Only on flats from the list: how many are their type's mirror image. */
  readonly mirrored?: number
  /** Only when the word is flats: the bedrooms of each, when they all have as many; null when they differ. */
  readonly bedrooms?: number | null
  /** Every floor of the mix, in floor order, with its count and area of this type (0 where none stands). */
  readonly floors: readonly MixFloor[]
}

export interface UnitMix {
  readonly source: MixSource
  readonly word: MixWord
  readonly rows: readonly MixRow[]
  readonly total: { readonly count: number; readonly area: number; readonly each: number | null; readonly floors: readonly MixFloor[]; readonly state: AreaState }
  readonly rules: readonly string[]
}

/** One unit before it is grouped. */
interface Unit {
  readonly type: string | null
  readonly mirrored: boolean
  readonly bedrooms: number
  /** Its lowest floor, which it is counted on. */
  readonly floor: string
  readonly byFloor: Readonly<Record<string, number>>
  readonly area: number
}

/** The units' word, from the kind of building each floor they stand on is: one kind's, else units. */
export function mixWord(survey: Survey, floors: readonly string[], source: MixSource): MixWord {
  const own = new Map(survey.facts.building.floors.map((f) => [f.floor, f.building] as const))
  const kinds = new Set(floors.map((floor) => own.get(floor) ?? survey.facts.building.plan))
  if (kinds.size === 0 || (kinds.size === 1 && kinds.has(undefined))) return source === 'rooms' ? 'units' : 'flats'
  if (kinds.size > 1) return 'units'
  const kind = [...kinds][0]!
  return WORD_OF_KIND[kind] ?? 'units'
}

export function unitMix(survey: Survey, options: { floors?: readonly string[] } = {}): UnitMix {
  const order = survey.facts.floors
    .filter((floor) => options.floors === undefined || options.floors.includes(floor.id))
    .sort((a, b) => a.level - b.level || compareIds(a.id, b.id))
  const rank = new Map(order.map((floor, i) => [floor.id, i] as const))
  const areas = planAreas(survey, { floors: order.map((f) => f.id) })
  const uses = new Map(survey.plan.rooms.map((room) => [room.id, room.use] as const))
  const listed = (survey.plan.flats ?? []).length > 0
  let units: Unit[]
  let kinds: { type: string | null; name: string }[]
  let state: AreaState
  if (listed) {
    const flats = [...areas.flats].filter((flat) => flat.floors.length > 0).sort((a, b) => compareIds(a.id, b.id))
    units = flats.map((flat) => ({
      type: flat.type,
      mirrored: flat.mirrored,
      bedrooms: flat.rooms.filter((id) => uses.get(id) === 'bedroom').length,
      floor: [...flat.floors].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))[0]!,
      byFloor: flat.byFloor,
      area: flat.net,
    }))
    const stated = planFlatTypes(survey.plan)
    const named = [...new Set(units.map((u) => u.type).filter((t): t is string => t !== null && !stated.some((s) => s.id === t)))]
    kinds = [...stated.map((t) => ({ type: t.id as string | null, name: t.name })), ...named.map((type) => ({ type, name: type }))]
    state = joinStates(flats.map((flat) => flat.state))
  } else {
    const rooms = areas.floors.flatMap((floor) => floor.rooms.filter((room) => room.roomType !== undefined && notCounted(room) === null && room.net !== null))
    units = rooms.map((room) => ({ type: room.roomType!, mirrored: false, bedrooms: 0, floor: room.floor, byFloor: { [room.floor]: room.net! }, area: room.net! }))
    kinds = [...new Set(units.map((u) => u.type!))].map((type) => ({ type, name: type }))
    const types = new Set(units.map((u) => u.type!))
    state = joinStates(areas.floors.flatMap((floor) => Object.entries(floor.states.byRoomType ?? {}).filter(([type]) => types.has(type)).map(([, s]) => s)))
  }
  if (units.some((u) => u.type === null)) kinds.push({ type: null, name: english(said('mix.noType')) })
  const source: MixSource = listed ? 'flats' : units.length > 0 ? 'rooms' : 'none'
  const unitFloors = [...new Set(units.map((u) => u.floor))]
  const word = mixWord(survey, unitFloors.length > 0 ? unitFloors : order.map((f) => f.id), source)
  const floorsOf = (of: readonly Unit[]): MixFloor[] =>
    order.map((floor) => ({
      floor: floor.id,
      floorName: floor.name ?? floor.id,
      count: of.filter((u) => u.floor === floor.id).length,
      area: of.reduce((sum, u) => sum + (u.byFloor[floor.id] ?? 0), 0),
    }))
  const total = units.length
  const rows = kinds.map(({ type, name }): MixRow => {
    const of = units.filter((u) => u.type === type)
    const area = of.reduce((sum, u) => sum + u.area, 0)
    const bedrooms = [...new Set(of.map((u) => u.bedrooms))]
    return {
      type,
      name,
      count: of.length,
      share: total === 0 ? 0 : of.length / total,
      area,
      each: of.length === 0 ? null : area / of.length,
      ...(source === 'flats' ? { mirrored: of.filter((u) => u.mirrored).length } : {}),
      ...(word === 'flats' ? { bedrooms: bedrooms.length === 1 ? bedrooms[0]! : null } : {}),
      floors: floorsOf(of),
    }
  })
  const area = units.reduce((sum, u) => sum + u.area, 0)
  return {
    source,
    word,
    rows,
    total: { count: total, area, each: total === 0 ? null : area / total, floors: floorsOf(units), state },
    rules: [english(said('mix.rule')), english(said(`mix.rule.${word}`))],
  }
}

/** The mix as CSV: one row per type, then the total; a count and area column for each floor. */
export function unitMixCsv(mix: UnitMix): string {
  const flats = mix.source === 'flats'
  const bedrooms = mix.word === 'flats'
  const floors = mix.total.floors
  const row = (kind: string, type: string, name: string, r: Pick<MixRow, 'count' | 'area' | 'each' | 'floors'> & { share: number | null; mirrored?: number; bedrooms?: number | null }): (string | number | null)[] => [
    kind,
    type,
    name,
    r.count,
    r.share === null ? null : r.share * 100,
    r.area,
    sqFt(r.area),
    r.each,
    ...(bedrooms ? [r.bedrooms ?? null] : []),
    ...(flats ? [r.mirrored ?? null] : []),
    ...r.floors.flatMap((f) => [f.count, f.area]),
  ]
  const rows = mix.rows.map((r) => row('type', r.type ?? '', r.name, r))
  rows.push(row('total', '', `all ${mix.word}`, { ...mix.total, share: mix.total.count === 0 ? null : 1 }))
  return csv(
    ['row', 'type', 'name', mix.word, 'share %', 'area m2', 'area sq ft', 'average m2', ...(bedrooms ? ['bedrooms each'] : []), ...(flats ? ['mirrored'] : []), ...floors.flatMap((f) => [`${f.floorName} ${mix.word}`, `${f.floorName} m2`])],
    rows,
  )
}
