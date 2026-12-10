/**
 * BRF-1: the brief, what the person asked for, kept in a file of its own beside the plan.
 *
 * `<plan>.brief.json` (`plan.brief.json` beside `plan.json`), read and written only through
 * `fs/projectFiles.ts`. The plan knows nothing of it, and no export, sheet or drawing reads it:
 * the person's words stay with the person's project. SHT-64: a sheet prints its lines only when
 * asked to (`--include brief`).
 *
 *   {
 *     "version": "1",
 *     "rooms": [
 *       { "name": "Bathroom 1", "area": 4.5, "level": "must", "source": "given", "quote": "a small bathroom, about 4.5 square metres" },
 *       { "use": "bedroom", "count": 3, "level": "must", "source": "given", "quote": "three bedrooms" }
 *     ],
 *     "footprint": { "width": 10, "depth": 12, "level": "should", "source": "assumed" },
 *     "touch": [{ "rooms": ["Kitchen", "Living room"], "level": "must", "source": "given", "quote": "the kitchen open to the living room" }],
 *     "in_line": [{ "openings": ["front-door", "balcony-door"], "level": "avoid", "source": "given", "quote": "the front door not straight onto the balcony door" }],
 *     "figures": {
 *       "heading": "The person's own figures: theirs, not from any code or standard.",
 *       "door_width": { "value": 0.8, "level": "must", "source": "given", "quote": "my chair needs 80 cm doors" }
 *     },
 *     "open": [{ "quote": "somewhere to work from home", "about": "its size, and which room" }],
 *     "people": { "pupils": 420, "covers": { "count": 80, "rooms": ["Dining hall"] } }
 *   }
 *
 * ARE-68: `people` is who the building, or some of its rooms, is for: a fact the area answers give
 * the area per one of, not a wish, so no line measures it.
 *
 * Every wish carries a level (`must`, `should`, `avoid`) and where it came from, in WRT-6's
 * words (`MARK_SOURCES`): `given` by the person, with their words beside it, or `assumed` by whoever wrote the
 * brief, for the person to confirm. What the person said with no figure yet is `open`.
 *
 * The figures under `figures` are the person's own, never a code's: the file and every answer
 * say so under their heading. A figure Grid does not know is refused with the ones it knows.
 * A refusal names the place and never repeats the text.
 */
import path from 'path'
import { BAY_KINDS_STATED, MARK_SOURCES, ROOM_USES, readItemKind, readUse, type MarkSource } from '@ongrid/floorplan/types/floorplan'
import { isItemKind, itemKinds } from '@ongrid/floorplan/geometry'
import { PathRefused, quoted, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { NAME_MAX } from '../command/planText'
import { reasonProblem } from '../seen/marks'
import { DOOR_MEASURES, type DoorMeasure } from '../quantities/doorWidth'
import { readPeople, type PeopleFigures } from '../quantities/lettable'
import { mixFields, mixJson, MixRefused, type MixWish } from './mix'
import { placeJson, placeWish, sizeOrderJson, sizeOrderWish, withRelative, type PlaceWish, type SizeOrderWish } from './relative'

/** What the file name adds to the plan's name. */
export const BRIEF_SUFFIX = '.brief.json'
/** The largest brief Grid reads. */
export const BRIEF_FILE_MAX_BYTES = 1024 * 1024
/** CMD-122: the longest name a wish may give its document. */
const DOCUMENT_MAX = 120
/** The keys every wish takes to say where it came from. */
const SAID_KEYS = ['level', 'source', 'quote', 'document', 'drawn_otherwise'] as const

/** The longest quote a wish may keep: the person's words, a sentence or two. */
export const QUOTE_MAX = 300
/** The most wishes of one kind a brief may hold. */
export const WISHES_MAX = 500

/** How much a wish matters to the person. `avoid` is a wish for the drawing not to hold it. */
export const LEVELS = ['must', 'should', 'avoid'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Where a wish came from, in WRT-6's own words (`MARK_SOURCES`, the plan's marks): `given` by the
 * person, or `assumed` by whoever wrote the brief. A wish is said, not taped or captured, so the
 * other two, `measured` and `scanned`, are for the plan's values and not for a brief.
 */
export type Source = Extract<MarkSource, 'given' | 'assumed'>
const WISH_SOURCES: ReadonlySet<MarkSource> = new Set<Source>(['given', 'assumed'])
export const SOURCES: readonly Source[] = MARK_SOURCES.filter((source): source is Source => WISH_SOURCES.has(source))

/** The heading the person's figures sit under, in the file and in every answer. */
export const FIGURES_HEADING = "The person's own figures: theirs, not from any code or standard."

/**
 * The person's own figures Grid knows how to measure, and how: each is a smallest size, but a
 * step, which is a largest height. BRF-4 adds the person's site limits (`site`): a largest plot
 * coverage (a percentage), floor area ratio, building height (metres), and a smallest number of
 * parking spaces per home. `least` and `top` bound the value; a value of `least` itself is
 * refused but for a step (no sill) and parking (none per home).
 */
const SEATING_TOP = 100_000

export const FIGURES = {
  door_width: { what: 'door width', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'the clear width every door and doorless opening leaves, leaf by leaf, unless the figure says leaf or hole (measure)' },
  corridor_width: { what: 'corridor width', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'each room used as a corridor at its narrowest point from end to end, clear of fixtures' },
  turning_circle: { what: 'turning circle', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'the widest circle each room holds (or the rooms the figure names), in the empty room' },
  step: { what: 'step at a door', most: true, unit: 'm', least: 0, top: 100, site: false, measures: 'the sill of every door and doorless opening above its floor' },
  ceiling_height: { what: 'ceiling height', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'each room\'s height, as grid_measure gives it' },
  // SHT-42: the height free under the lowest thing over a room: a downstand beam, a services zone, a lowered ceiling or the ceiling.
  clear_height: { what: 'clear height', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'each room\'s clear height, from its floor to the lowest soffit over it: a beam\'s underside, a services zone\'s, a lowered ceiling\'s or the ceiling' },
  // BRF-4: the person's own site limits, each set against the plan as it is drawn, massing or walls.
  plot_coverage: { what: 'plot coverage', most: true, unit: '%', least: 0, top: 100, site: true, measures: 'the building seen from above, every floor at or above the ground floor, against the plot\'s area, as grid_measure what=site gives it' },
  floor_area_ratio: { what: 'floor area ratio', most: true, unit: '', least: 0, top: 100, site: true, measures: 'the gross area of every floor at or above the ground floor, by the measure named, against the plot\'s area' },
  building_height: { what: 'building height', most: true, unit: 'm', least: 0, top: 1000, site: true, measures: 'from the ground to the top of the highest roof' },
  parking_per_home: { what: 'parking per home', most: false, unit: 'spaces per home', least: 0, top: 100, site: true, measures: 'the parking spaces the floors state against the homes they state' },
  // ARE-67: the person's own targets for the whole plan's seats, desks and covers, counted from the furniture (`quantities/seats.ts`).
  seats: { what: 'seats', most: false, unit: 'seats', least: 0, top: SEATING_TOP, site: false, measures: 'the seats the furniture gives in the whole plan, as grid_measure what=seats counts them' },
  desks: { what: 'desks', most: false, unit: 'desks', least: 0, top: SEATING_TOP, site: false, measures: 'the desks in the whole plan, as grid_measure what=seats counts them' },
  covers: { what: 'covers', most: false, unit: 'covers', least: 0, top: SEATING_TOP, site: false, measures: 'the seats at a table in the whole plan, as grid_measure what=seats counts them' },
  // ARE-69: the whole plan's efficiency, homes and storeys.
  efficiency: { what: 'efficiency', most: false, unit: '%', least: 0, top: 100, site: false, measures: 'the lettable area over the gross internal area of the whole plan, as grid_areas gives it' },
  homes: { what: 'homes', most: false, unit: 'homes', least: 0, top: SEATING_TOP, site: false, measures: 'the homes grid_schedule of=homes counts, flats and the houses no flat holds, with the homes massing floors state' },
  storeys: { what: 'storeys', most: false, unit: 'storeys', least: 0, top: 500, site: false, measures: 'the floors at or above the ground floor, exactly' },
  // CNT-66: the clear floor the person wants at each side and at the foot of every bed (`quantities/bedClear.ts`).
  bed_side_clear: { what: 'bed side clear', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'the clear floor square out from each side of each bed, over its whole length, as grid_measure what=beds gives it' },
  bed_foot_clear: { what: 'bed foot clear', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'the clear floor square out from the foot of each bed, over its whole width, as grid_measure what=beds gives it' },
  // ARE-119: the highest window sill, room by room.
  window_sill: { what: 'window sill', most: true, unit: 'm', least: 0, top: 100, site: false, measures: 'the sill of every window above its floor' },
  // CMD-130: the least gross area of each flat, as it is quoted where the plan will be built (`quantities/chinaAreas.ts`).
  gross_area: { what: 'gross area', most: false, unit: 'm²', least: 0, top: 1_000_000, site: false, measures: 'each flat\'s gross area as quoted where the plan will be built: in China its building area, its share of the common parts by the brief\'s shared_coefficient or else as drawn; elsewhere its area to the middle of its party walls and the outside face of its outer walls; with no flats listed, the whole plan\'s gross external area' },
  // CMD-128: the fewest parking bays the plan draws: in all, on one floor or of one kind.
  bays: { what: 'parking bays', most: false, unit: 'bays', least: 0, top: SEATING_TOP, site: false, measures: 'the parking bays the plan draws, as grid_takeoff counts them, in all or on the floor or of the kind the figure names' },
  // LVL-41: the least car of every lift: its width (value), depth and, when given, car door clear width.
  lift_car: { what: 'lift car', most: false, unit: 'm', least: 0, top: 100, site: false, measures: 'the car each lift states on its rooms (liftCar): its inside width, its depth and its car door' },
  // ARE-122: the whole plan's gross area, about a figure and within a tolerance, by the measure named (`grossAreaWish`).
  plan_gross_area: { what: 'gross area of the whole plan', most: false, unit: 'm²', least: 0, top: 10_000_000, site: false, measures: 'the gross internal or gross external area of the whole plan, by the measure named, as grid_areas gives it' },
} as const
export type FigureName = keyof typeof FIGURES
export const FIGURE_NAMES = Object.keys(FIGURES) as FigureName[]

/** ARE-67: what the furniture is counted for: seats, desks and covers. */
export const SEATING_WHATS = ['seats', 'desks', 'covers'] as const
export type SeatingWhat = (typeof SEATING_WHATS)[number]
export const isSeatingFigure = (figure: FigureName): figure is SeatingWhat => (SEATING_WHATS as readonly string[]).includes(figure)

/** ARE-69: the figures counted in whole numbers, and the one asked exactly. */
export const COUNTED_FIGURES: readonly FigureName[] = ['homes', 'storeys', 'bays']
export const EXACT_FIGURES: readonly FigureName[] = ['storeys']

/** ARE-69: the figures measured room by room or door by door, which may be scoped to some rooms, uses, a fact or routes. */
export const SCOPED_FIGURES: readonly FigureName[] = ['door_width', 'corridor_width', 'turning_circle', 'step', 'ceiling_height', 'window_sill', 'bed_side_clear', 'bed_foot_clear', 'clear_height']

/** ARE-119: the figures a value of 0 is a wish for: no step at a door, no parking, a window down to the floor. */
const ZERO_FIGURES: readonly FigureName[] = ['step', 'parking_per_home', 'window_sill']

/** ARE-69: a fact of the person's own a wish is for: the rooms carrying it (`department`, `ward`), with this value when given. */
export interface FactScope {
  readonly name: string
  readonly value: string | number | boolean | null
}

/** ARE-69: a way between two rooms, by name or id; from the entrance when `from` is null. */
export interface RouteScope {
  readonly from: string | null
  readonly to: string
}

/** ARE-67: the most seats, desks or covers a wish may ask for. */
export const SEATING_MAX = SEATING_TOP

/** ARE-67: a target for a room's seats, desks or covers: exactly, at least or at most, as a count of rooms is. */
export interface SeatingTarget {
  readonly exactly: number | null
  readonly atLeast: number | null
  readonly atMost: number | null
}

/** Why a brief was refused. One line, naming the place, never repeating the text. */
export class BriefRefused extends Error {
  override readonly name = 'BriefRefused'
}

/** What every wish says about itself. */
export interface Said {
  readonly level: Level
  readonly source: Source
  /** The person's words for it; needed when it is given. */
  readonly quote: string | null
  /** CMD-122: the document the person handed over that gave it (a listing, a brochure), by name; only on a given wish. */
  readonly document?: string
  /** CMD-122: why the drawing differs from what the document or the person gave. */
  readonly drawnOtherwise?: string
}

/** A wish about one room (by name) or the rooms of a use. */
export interface RoomWish extends Said {
  readonly name: string | null
  readonly use: string | null
  readonly count: number | null
  /** ARE-33: at least / at most this many rooms of the name or use. Counts, never areas. */
  readonly countAtLeast: number | null
  readonly countAtMost: number | null
  /** About this net area, m². */
  readonly area: number | null
  readonly atLeast: number | null
  readonly atMost: number | null
  /** About this inside size, either way round, m. */
  readonly inside: readonly [number, number] | null
  /** ARE-67: the seats, desks and covers the furniture of the rooms it means gives, together. */
  readonly seats: SeatingTarget | null
  readonly desks: SeatingTarget | null
  readonly covers: SeatingTarget | null
  /** ARE-69: the net area of all the rooms it means together, about this, m²; or at least and at most. */
  readonly totalArea: number | null
  readonly totalAtLeast: number | null
  readonly totalAtMost: number | null
  /** ARE-69: only the rooms on this floor, by id or name. */
  readonly floor: string | null
  /** ARE-69: only the rooms carrying this fact of the person's own. */
  readonly fact: FactScope | null
  /** ARE-69: each room measured with the rooms inside it, those whose only way in is through it (an en-suite). */
  readonly withInner: boolean
  /** ARE-69: about this diameter, m: the widest circle the room holds. */
  readonly diameter: number | null
  /** ARE-119: the fixtures each room holds, or one per so many of its people. */
  readonly items: readonly ItemWish[]
  /** ARE-119: a room, by name or id, each room has a door straight into (an outdoor space). */
  readonly doorTo: string | null
  /** ARE-119: how many people each room is for. */
  readonly occupants: number | null
  /** ARE-119: at least this net area per person in each room, m². */
  readonly areaPerOccupant: number | null
}

/** ARE-119: a fixture a room wish asks for, by kind: a count in each room, or one per so many people. */
export interface ItemWish {
  /** A kind Grid holds, as the plan reads one (`WC` is a toilet). */
  readonly kind: string
  readonly count: number | null
  readonly atLeast: number | null
  readonly atMost: number | null
  /** One of the kind in the whole plan for at most this many of the people the wish's rooms are for. */
  readonly perOccupants: number | null
}

/** ARE-119: the most fixtures of one kind a room wish may ask for, and the most people a room may be for. */
export const ITEMS_MAX = 1000
export const OCCUPANTS_MAX = 100_000

/** ARE-69: a footprint measured to the outside face of the walls (gross external) or inside them (gross internal). */
export const FOOTPRINT_MEASURES = ['outside', 'inside'] as const
export type FootprintMeasure = (typeof FOOTPRINT_MEASURES)[number]

/** CMD-110: the footprint's figures are about, at most or at least what is said. */
export const FOOTPRINT_BOUNDS = ['about', 'at_most', 'at_least'] as const
export type FootprintBound = (typeof FOOTPRINT_BOUNDS)[number]

export interface FootprintWish extends Said {
  readonly width: number | null
  readonly depth: number | null
  readonly area: number | null
  /** ARE-69: outside unless the brief says inside. */
  readonly measure: FootprintMeasure | null
  /** CMD-110: about unless the brief says at_most or at_least; null when it says nothing. */
  readonly bound: FootprintBound | null
}

/** Two rooms that must touch (`must`, `should`) or must not (`avoid`). */
export interface TouchWish extends Said {
  readonly rooms: readonly [string, string]
}

/**
 * ARE-98: every room `from` names (a name, or a use) within a walk of `within` metres of the
 * nearest room `to` names, or of the nearest way out (`outside`), walked as grid_measure walks a
 * route. The person's own figure, never a code's.
 */
export interface ReachWish extends Said {
  readonly from: string
  readonly to: string
  readonly within: number
}

/** ARE-98: the longest walk a reach wish may ask for, in metres. */
export const REACH_MAX = 100_000

/** ARE-106: two openings, by id, to be in line (`must`, `should`) or out of line (`avoid`): some of the second seen straight through the first, as grid_measure what=sightline measures it. */
export interface InLineWish extends Said {
  readonly openings: readonly [string, string]
}

/** BRF-4: the gross measure a floor area ratio is set by, as the brief writes it. */
export const RATIO_MEASURES = ['gross_external', 'gross_internal'] as const
export type RatioMeasure = (typeof RATIO_MEASURES)[number]

export interface FigureWish extends Said {
  readonly figure: FigureName
  readonly value: number
  /** For a figure measured room by room: the rooms it is for, by name. Every room when empty and no other scope is given. */
  readonly rooms: readonly string[]
  /** ARE-69: the rooms of these uses. */
  readonly uses: readonly string[]
  /** ARE-69: the rooms carrying this fact. */
  readonly fact: FactScope | null
  /** ARE-69: the rooms and doors on these ways. */
  readonly routes: readonly RouteScope[]
  /** For a floor area ratio: the gross measure it is set by; null when the brief names none. */
  readonly measure: RatioMeasure | null
  /** ARE-27: for a door width, the width it is for (`measure` in the file): clear, leaf or hole. Null when the brief names none, read as clear. */
  readonly door: DoorMeasure | null
  /** ARE-100: for a building height, what it is measured from; left out or null, each building's own ground. */
  readonly datum?: HeightDatum | null
  /** CMD-130: for a gross area, the person's shared-area coefficient (0 to 1); left out or null, none stated. */
  readonly sharedCoefficient?: number | null
  /** CMD-128: for bays, only the bays on this floor, by id or name. */
  readonly floor?: string | null
  /** CMD-128: for bays, only the bays of this kind. */
  readonly kind?: string | null
  /** LVL-41: for a lift car, its least depth and car door clear width (`depth`, `door` in the file); `value` is its width. */
  readonly lift?: LiftCarAsked
  /** ARE-122: for the whole plan's gross area, how far from it is met, a percentage; null or left out, the brief's own about (`briefAbout`). */
  readonly tolerance?: number | null
}

/** LVL-41: what a lift car figure asks beside its width. */
export interface LiftCarAsked {
  readonly depth: number
  readonly door: number | null
}

/**
 * ARE-100: what a height limit is measured from, kept apart from the site's ground: each
 * building's own ground (`ground`), a level the person states (`level`), the road crown at a
 * level the person states (`road`), or the average of the finished ground round each building
 * (`grade`). A level is in metres from the plan's 0, the ground floor's floor level.
 */
export const HEIGHT_DATUMS = ['ground', 'level', 'road', 'grade'] as const
export type HeightDatumFrom = (typeof HEIGHT_DATUMS)[number]
export interface HeightDatum {
  readonly from: HeightDatumFrom
  /** For `level` and `road`: the level, m from the plan's 0; null for the others. */
  readonly level: number | null
}
/** ARE-100: the datums that need a level stated with them. */
export const LEVEL_DATUMS: readonly HeightDatumFrom[] = ['level', 'road']
/** ARE-100: how far from the plan's 0 a datum's level may lie, either way, m. */
export const DATUM_LEVEL_TOP = 1000

/** What the person said that has no figure yet: still to ask. */
export interface OpenWish {
  readonly quote: string
  /** What is still to ask, in the agent's words. */
  readonly about: string | null
}

export interface Brief {
  readonly version: '1'
  readonly rooms: readonly RoomWish[]
  readonly footprint: FootprintWish | null
  readonly touch: readonly TouchWish[]
  /** ARE-106: openings in line or out of line; left out when the brief holds none. */
  readonly inLine?: readonly InLineWish[]
  readonly figures: readonly FigureWish[]
  readonly open: readonly OpenWish[]
  /** ARE-98: rooms within a walk of the nearest of others, or of the nearest way out. Left out when the brief has none. */
  readonly reach?: readonly ReachWish[]
  /** ARE-68: who the building, or some of its rooms, is for (pupils, covers, keys…): a fact for the area per person, not a wish. */
  readonly people?: PeopleFigures
  /** CMD-129: the target mix of homes by layout and kind. Left out when the brief has none. */
  readonly mix?: readonly (MixWish & Said)[]
  /** CMD-119: rooms by their order and side from the way in; left out when the brief holds none. */
  readonly place?: readonly PlaceWish[]
  /** CMD-119: rooms by their size beside others; left out when the brief holds none. */
  readonly sizeOrder?: readonly SizeOrderWish[]
  /** SHT-66: false when the person wants no renders: no 3D still or view on any sheet. Left out otherwise. */
  readonly renders?: false
}

/** The brief file of a plan file: beside it, its name without `.json` and `.brief.json` after. */
export function briefFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${BRIEF_SUFFIX}`)
}

// ---------------------------------------------------------------------------------------------
// Reading the brief's contents

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const KEY = /^[A-Za-z0-9._-]{1,64}$/

function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function onlyKeys(value: Record<string, unknown>, keys: readonly string[], where: string): void {
  const unknown = Object.keys(value).filter((key) => !keys.includes(key))
  if (unknown.length === 0) return
  const named = unknown.length === 1 && KEY.test(unknown[0]!) ? ` (${quoted(unknown[0]!)})` : ''
  throw new BriefRefused(`${where} holds a field Grid does not know${named}: it may hold only ${listOf(keys)}`)
}

export function words(value: unknown, where: string, max: number): string {
  if (typeof value !== 'string') throw new BriefRefused(`${where} must be text`)
  const problem = reasonProblem(value, max)
  if (problem !== null) throw new BriefRefused(`${where} ${problem}`)
  return value
}

function size(value: unknown, where: string, unit: 'm' | 'm²', max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    throw new BriefRefused(`${where} must be a number of ${unit === 'm' ? 'metres' : 'square metres'} above 0 and at most ${max.toLocaleString('en-US')}`)
  }
  return value
}

function optional<T>(raw: Record<string, unknown>, key: string, read: (value: unknown) => T): T | null {
  return raw[key] === undefined || raw[key] === null ? null : read(raw[key])
}

/**
 * MSG-33: every fault of one wish, not only the first. `take` reads one part, keeping its fault
 * and giving null; `done` refuses the wish with all of them, joined, when there are any.
 */
export class Faults {
  readonly found: string[] = []
  take<T>(read: () => T): T | null {
    try {
      return read()
    } catch (error) {
      if (!(error instanceof BriefRefused)) throw error
      this.found.push(error.message)
      return null
    }
  }
  done(): void {
    if (this.found.length > 0) throw new BriefRefused(this.found.join('; '))
  }
}

export function said(raw: Record<string, unknown>, where: string, levels: readonly Level[] = LEVELS, faults: Faults = new Faults()): Said {
  const level = raw['level']
  faults.take(() => {
    if (!levels.includes(level as Level)) throw new BriefRefused(`${where}.level must be one of ${listOf([...levels])}`)
  })
  const source = raw['source']
  faults.take(() => {
    if (!SOURCES.includes(source as Source)) throw new BriefRefused(`${where}.source must be given (the person said it) or assumed (for the person to confirm)`)
  })
  const quoteFaults = faults.found.length
  const quote = faults.take(() => optional(raw, 'quote', (value) => words(value, `${where}.quote`, QUOTE_MAX)))
  // CMD-122: a document the person handed over, and why the drawing differs from it.
  const document = faults.take(() => optional(raw, 'document', (value) => words(value, `${where}.document`, DOCUMENT_MAX)))
  const drawnOtherwise = faults.take(() => optional(raw, 'drawn_otherwise', (value) => words(value, `${where}.drawn_otherwise`, QUOTE_MAX)))
  faults.take(() => {
    if (document !== null && source !== 'given') throw new BriefRefused(`${where}.document is for a given wish: a wish you assumed came from no document`)
  })
  faults.take(() => {
    if (source === 'given' && quote === null && document === null && faults.found.length === quoteFaults) throw new BriefRefused(`${where} is given, so it keeps the person's words in quote`)
  })
  faults.done()
  return { level: level as Level, source: source as Source, quote, ...(document === null ? {} : { document }), ...(drawnOtherwise === null ? {} : { drawnOtherwise }) }
}

function list(raw: unknown, where: string): unknown[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new BriefRefused(`${where} must be a list`)
  if (raw.length > WISHES_MAX) throw new BriefRefused(`${where} holds ${raw.length.toLocaleString('en-US')} items; it may hold at most ${WISHES_MAX}`)
  return raw
}

/** ARE-33: the largest whole number an at_least or at_most on a use wish may be without an area unit said, before it reads as a count. */
const COUNT_LIKE_MAX = 30
/** An area unit in the person's words: m², m2, sqm, square, metre, meter, sq ft, feet. */
const AREA_UNIT = /m²|m2|sq\s?m|sqm|square|metre|meter|\bsq\b|\bft\b|feet|foot|tatami|㎡/i

const ROOM_KEYS = [
  'name', 'use', 'count', 'count_at_least', 'count_at_most', 'area', 'at_least', 'at_most', 'inside',
  ...SEATING_WHATS.flatMap((what) => [what, `${what}_at_least`, `${what}_at_most`]),
  'total_area', 'total_at_least', 'total_at_most', 'floor', 'fact', 'with_inner', 'diameter',
  'items', 'door_to', 'occupants', 'area_per_occupant',
  ...SAID_KEYS,
] as const

/** ARE-69: a fact a wish or a figure is for, `{ "name": "department", "value": "Surgery" }`; the value left out means any. */
function factScope(value: unknown, where: string): FactScope {
  if (!isObject(value)) throw new BriefRefused(`${where} must be an object with the fact's name, and its value when only one`)
  onlyKeys(value, ['name', 'value'], where)
  const name = words(value['name'], `${where}.name`, NAME_MAX)
  const v = value['value']
  if (v !== undefined && v !== null && typeof v !== 'boolean' && !(typeof v === 'number' && Number.isFinite(v))) words(v, `${where}.value`, NAME_MAX)
  return { name, value: v === undefined ? null : (v as FactScope['value']) }
}

/** ARE-69: the ways a figure is for, each `{ "from": "Ward", "to": "Theatre" }`, from the entrance when from is left out. */
function routeScopes(value: unknown, where: string): RouteScope[] {
  return list(value, where).map((route, i) => {
    const at = `${where}[${i}]`
    if (!isObject(route)) throw new BriefRefused(`${at} must be an object with to, a room's name, and from, another, or left out for the entrance`)
    onlyKeys(route, ['from', 'to'], at)
    return { from: optional(route, 'from', (v) => words(v, `${at}.from`, NAME_MAX)), to: words(route['to'], `${at}.to`, NAME_MAX) }
  })
}

/** ARE-69: the room uses a figure is for, each a use or a word that plainly means one. */
function usesOf(value: unknown, where: string): string[] {
  return list(value, where).map((raw, i) => {
    const read = readUse(raw)
    if (typeof read !== 'string' || !ROOM_USES.includes(read as never)) throw new BriefRefused(`${where}[${i}] must be one of the room uses`)
    return read
  })
}

/** ARE-119: the fixtures a room wish asks for, each `{ "kind": "WC", "count": 3 }` or `{ "kind": "WC", "per_occupants": 10 }`. */
function itemWishes(value: unknown, where: string): ItemWish[] {
  return list(value, where).map((raw, i) => {
    const at = `${where}[${i}]`
    if (!isObject(raw)) throw new BriefRefused(`${at} must be an object with kind and count, at_least, at_most or per_occupants`)
    const faults = new Faults()
    faults.take(() => onlyKeys(raw, ['kind', 'count', 'at_least', 'at_most', 'per_occupants'], at))
    const kind = faults.take(() => {
      const read = readItemKind(raw['kind'])
      if (typeof read !== 'string' || !isItemKind(read)) throw new BriefRefused(`${at}.kind must be a kind of fixture Grid holds: ${itemKinds('fixture').join(', ')}`)
      return read
    })
    const whole = (key: string, least: number, max: number) => faults.take(() => optional(raw, key, (v) => {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < least || v > max) throw new BriefRefused(`${at}.${key} must be a whole number from ${least} to ${max.toLocaleString('en-US')}`)
      return v
    }))
    const count = whole('count', 0, ITEMS_MAX)
    const atLeast = whole('at_least', 0, ITEMS_MAX)
    const atMost = whole('at_most', 0, ITEMS_MAX)
    const perOccupants = whole('per_occupants', 1, OCCUPANTS_MAX)
    faults.take(() => {
      const counted = count !== null || atLeast !== null || atMost !== null
      if (counted === (perOccupants !== null)) throw new BriefRefused(`${at} gives count, at_least or at_most, how many in each room, or per_occupants, one for so many people: one of the two`)
      if (count !== null && (atLeast !== null || atMost !== null)) throw new BriefRefused(`${at} gives count, exactly how many, or at_least and at_most: not both`)
      if (atLeast !== null && atMost !== null && atLeast > atMost) throw new BriefRefused(`${at}.at_least is more than its at_most`)
    })
    faults.done()
    return { kind: kind!, count, atLeast, atMost, perOccupants }
  })
}

function roomWish(raw: unknown, where: string): RoomWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object`)
  // MSG-33: each part read on its own, so the wish is refused with all its faults at once.
  const faults = new Faults()
  const check = (fault: () => void): void => void faults.take(fault)
  check(() => onlyKeys(raw, ROOM_KEYS, where))
  const name = faults.take(() => optional(raw, 'name', (value) => words(value, `${where}.name`, NAME_MAX)))
  // MSG-22: a use in the person's own word (`cocina`, `Flur`) is kept as the use it means.
  const use = faults.take(() => optional(raw, 'use', (value) => {
    const read = readUse(value)
    if (typeof read !== 'string' || !ROOM_USES.includes(read as never)) throw new BriefRefused(`${where}.use must be one of the room uses, or a word that plainly means one: ${ROOM_USES.join(', ')}`)
    return read
  }))
  const given = (key: string): boolean => raw[key] !== undefined && raw[key] !== null
  check(() => {
    if (!given('name') && !given('use')) throw new BriefRefused(`${where} names a room (name) or the rooms of a use (use)`)
  })
  const whole = (key: string, max = 1000) => faults.take(() => optional(raw, key, (value) => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) throw new BriefRefused(`${where}.${key} must be a whole number from 0 to ${max.toLocaleString('en-US')}`)
    return value
  }))
  const count = whole('count')
  const countAtLeast = whole('count_at_least')
  const countAtMost = whole('count_at_most')
  check(() => {
    if (count !== null && (countAtLeast !== null || countAtMost !== null)) throw new BriefRefused(`${where} gives count, exactly how many, or count_at_least and count_at_most: not both`)
    if (countAtLeast !== null && countAtMost !== null && countAtLeast > countAtMost) throw new BriefRefused(`${where}.count_at_least is more than its count_at_most`)
  })
  const area = faults.take(() => optional(raw, 'area', (value) => size(value, `${where}.area`, 'm²', 100_000)))
  const atLeast = faults.take(() => optional(raw, 'at_least', (value) => size(value, `${where}.at_least`, 'm²', 100_000)))
  const atMost = faults.take(() => optional(raw, 'at_most', (value) => size(value, `${where}.at_most`, 'm²', 100_000)))
  check(() => {
    // ARE-33: at_least and at_most are square metres. A whole number of a few, on the rooms of a use, with
    // no area unit in the person's words, is a count in the wrong field: refused, naming the right ones.
    if (!given('name') && use !== null && [atLeast, atMost].some((v) => v !== null && Number.isInteger(v) && v <= COUNT_LIKE_MAX) && !AREA_UNIT.test(raw['quote'] === undefined || raw['quote'] === null ? '' : String(raw['quote']))) {
      throw new BriefRefused(`${where} gives at_least or at_most, which are square metres, as a small whole number on the rooms of a use: for how many rooms use count_at_least or count_at_most, and for a size say its unit in quote`)
    }
    if (area !== null && (atLeast !== null || atMost !== null)) throw new BriefRefused(`${where} gives area, a size about which the room is, or at_least and at_most: not both`)
    if (atLeast !== null && atMost !== null && atLeast > atMost) throw new BriefRefused(`${where}.at_least is more than its at_most`)
  })
  const inside = faults.take(() => optional(raw, 'inside', (value) => {
    if (!Array.isArray(value) || value.length !== 2) throw new BriefRefused(`${where}.inside must be two sizes in metres, as [3, 4]`)
    return [size(value[0], `${where}.inside[0]`, 'm', 1000), size(value[1], `${where}.inside[1]`, 'm', 1000)] as const
  }))
  // ARE-67: a room's seats, desks and covers, each read as a count of rooms is.
  const target = (what: SeatingWhat): SeatingTarget | null => {
    const exactly = whole(what, SEATING_MAX)
    const least = whole(`${what}_at_least`, SEATING_MAX)
    const most = whole(`${what}_at_most`, SEATING_MAX)
    check(() => {
      if (exactly !== null && (least !== null || most !== null)) throw new BriefRefused(`${where} gives ${what}, exactly how many, or ${what}_at_least and ${what}_at_most: not both`)
      if (least !== null && most !== null && least > most) throw new BriefRefused(`${where}.${what}_at_least is more than its ${what}_at_most`)
    })
    return exactly === null && least === null && most === null ? null : { exactly, atLeast: least, atMost: most }
  }
  const seats = target('seats')
  const desks = target('desks')
  const covers = target('covers')
  // ARE-69: the rooms' net area together, the floor and the fact they are on, the rooms inside each, a diameter.
  const totalArea = faults.take(() => optional(raw, 'total_area', (value) => size(value, `${where}.total_area`, 'm²', 10_000_000)))
  const totalAtLeast = faults.take(() => optional(raw, 'total_at_least', (value) => size(value, `${where}.total_at_least`, 'm²', 10_000_000)))
  const totalAtMost = faults.take(() => optional(raw, 'total_at_most', (value) => size(value, `${where}.total_at_most`, 'm²', 10_000_000)))
  check(() => {
    if (totalArea !== null && (totalAtLeast !== null || totalAtMost !== null)) throw new BriefRefused(`${where} gives total_area, about which the rooms are together, or total_at_least and total_at_most: not both`)
    if (totalAtLeast !== null && totalAtMost !== null && totalAtLeast > totalAtMost) throw new BriefRefused(`${where}.total_at_least is more than its total_at_most`)
  })
  const floor = faults.take(() => optional(raw, 'floor', (value) => words(value, `${where}.floor`, NAME_MAX)))
  const fact = faults.take(() => optional(raw, 'fact', (value) => factScope(value, `${where}.fact`)))
  const withInner = faults.take(() => optional(raw, 'with_inner', (value) => {
    if (typeof value !== 'boolean') throw new BriefRefused(`${where}.with_inner must be true or false`)
    return value
  })) ?? false
  const diameter = faults.take(() => optional(raw, 'diameter', (value) => size(value, `${where}.diameter`, 'm', 10_000)))
  // ARE-119: the fixtures, a door to a named room, and the people each room is for.
  const items = faults.take(() => itemWishes(raw['items'], `${where}.items`)) ?? []
  const doorTo = faults.take(() => optional(raw, 'door_to', (value) => words(value, `${where}.door_to`, NAME_MAX)))
  const occupants = whole('occupants', OCCUPANTS_MAX)
  const areaPerOccupant = faults.take(() => optional(raw, 'area_per_occupant', (value) => size(value, `${where}.area_per_occupant`, 'm²', 10_000)))
  check(() => {
    if (occupants === 0) throw new BriefRefused(`${where}.occupants must be a whole number from 1 to ${OCCUPANTS_MAX.toLocaleString('en-US')}`)
    if (occupants === null && (areaPerOccupant !== null || items.some((item) => item.perOccupants !== null))) throw new BriefRefused(`${where} gives area_per_occupant or an item per_occupants, so it gives occupants, how many people each room is for`)
  })
  const saying = said(raw, where, LEVELS, faults)
  return { name, use, count, countAtLeast, countAtMost, area, atLeast, atMost, inside, seats, desks, covers, totalArea, totalAtLeast, totalAtMost, floor, fact, withInner, diameter, items, doorTo, occupants, areaPerOccupant, ...saying }
}

function footprintWish(raw: unknown): FootprintWish {
  const where = 'footprint'
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object`)
  // MSG-33: every fault of the footprint at once.
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['width', 'depth', 'area', 'measure', 'bound', ...SAID_KEYS], where))
  const width = faults.take(() => optional(raw, 'width', (value) => size(value, `${where}.width`, 'm', 10_000)))
  const depth = faults.take(() => optional(raw, 'depth', (value) => size(value, `${where}.depth`, 'm', 10_000)))
  const area = faults.take(() => optional(raw, 'area', (value) => size(value, `${where}.area`, 'm²', 1_000_000)))
  const given = (key: string): boolean => raw[key] !== undefined && raw[key] !== null
  faults.take(() => {
    if (given('width') !== given('depth')) throw new BriefRefused(`${where} gives width and depth together, the outside sizes either way round`)
    if (!given('width') && !given('area')) throw new BriefRefused(`${where} gives width and depth, area, or both`)
  })
  // ARE-69: outside the walls unless the brief says inside.
  const measure = faults.take(() => optional(raw, 'measure', (m) => {
    if (!FOOTPRINT_MEASURES.includes(m as FootprintMeasure)) throw new BriefRefused(`${where}.measure must be ${FOOTPRINT_MEASURES.join(' or ')}`)
    return m as FootprintMeasure
  }))
  const bound = faults.take(() => optional(raw, 'bound', (b) => {
    if (!FOOTPRINT_BOUNDS.includes(b as FootprintBound)) throw new BriefRefused(`${where}.bound must be ${FOOTPRINT_BOUNDS.join(', ')}`)
    return b as FootprintBound
  }))
  return { width, depth, area, measure, bound, ...said(raw, where, ['must', 'should'], faults) }
}

function touchWish(raw: unknown, where: string): TouchWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object`)
  // MSG-33: every fault of the wish at once.
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['rooms', ...SAID_KEYS], where))
  const pair = faults.take(() => {
    const rooms = raw['rooms']
    if (!Array.isArray(rooms) || rooms.length !== 2) throw new BriefRefused(`${where}.rooms must be two rooms' names`)
    const first = faults.take(() => words(rooms[0], `${where}.rooms[0]`, NAME_MAX))
    const second = faults.take(() => words(rooms[1], `${where}.rooms[1]`, NAME_MAX))
    return [first!, second!] as const
  })
  return { rooms: pair!, ...said(raw, where, LEVELS, faults) }
}

function reachWish(raw: unknown, where: string): ReachWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object with from, to and within`)
  // MSG-33: every fault of the wish at once.
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['from', 'to', 'within', ...SAID_KEYS], where))
  const from = faults.take(() => words(raw['from'], `${where}.from`, NAME_MAX))
  const to = faults.take(() => words(raw['to'], `${where}.to`, NAME_MAX))
  const within = faults.take(() => size(raw['within'], `${where}.within`, 'm', REACH_MAX))
  return { from: from!, to: to!, within: within!, ...said(raw, where, ['must', 'should'], faults) }
}

/** CMD-129: a target mix wish: homes of a layout and kind, by count or share (`mix.ts`). */
function mixWish(raw: unknown, where: string): MixWish & Said {
  const faults = new Faults()
  const fields = faults.take(() => {
    try {
      return mixFields(raw, where)
    } catch (error) {
      if (error instanceof MixRefused) throw new BriefRefused(error.message)
      throw error
    }
  })
  if (fields === null) faults.done()
  for (const fault of fields!.faults) faults.take(() => { throw new BriefRefused(fault) })
  return { ...fields!.wish, ...said(raw as Record<string, unknown>, where, ['must', 'should'], faults) }
}

/** CMD-129: the mix wishes, left out of the brief when there are none. */
const mixOf = (mix: readonly (MixWish & Said)[]): Pick<Brief, 'mix'> => (mix.length === 0 ? {} : { mix })

/** ARE-106: two openings in line, or kept out of line, by their ids. */
function inLineWish(raw: unknown, where: string): InLineWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object`)
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['openings', ...SAID_KEYS], where))
  const pair = faults.take(() => {
    const openings = raw['openings']
    if (!Array.isArray(openings) || openings.length !== 2) throw new BriefRefused(`${where}.openings must be two openings' ids`)
    const first = faults.take(() => words(openings[0], `${where}.openings[0]`, NAME_MAX))
    const second = faults.take(() => words(openings[1], `${where}.openings[1]`, NAME_MAX))
    if (first !== null && second !== null && first === second) throw new BriefRefused(`${where}.openings names one opening twice`)
    return [first!, second!] as const
  })
  return { openings: pair!, ...said(raw, where, LEVELS, faults) }
}

/** ARE-106: the in-line wishes, as a brief holds them: none left out. */
const withInLine = (inLine: readonly InLineWish[]): Pick<Brief, 'inLine'> => (inLine.length === 0 ? {} : { inLine })

function figureWishes(raw: unknown): FigureWish[] {
  if (raw === undefined || raw === null) return []
  if (!isObject(raw)) throw new BriefRefused('figures must be an object, each of the person\'s figures by its name')
  const out: FigureWish[] = []
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'heading') continue
    if (!FIGURE_NAMES.includes(key as FigureName)) {
      const named = KEY.test(key) ? ` ${quoted(key)}` : ''
      throw new BriefRefused(`figures names a figure Grid does not know${named}. The figures it knows: ${listOf([...FIGURE_NAMES])}`)
    }
    const figure = key as FigureName
    const where = `figures.${figure}`
    if (!isObject(value)) throw new BriefRefused(`${where} must be an object with value, level and source`)
    // ARE-122: the whole plan's gross area is read on its own.
    if (figure === 'plan_gross_area') {
      out.push(grossAreaWish(value, where))
      continue
    }
    // MSG-33: every fault of the figure at once.
    const faults = new Faults()
    // ARE-69: a figure measured room by room or door by door may be for some rooms, uses, a fact or routes.
    const scoped = SCOPED_FIGURES.includes(figure) ? ['rooms', 'uses', 'fact', 'routes'] : []
    const extra = [...scoped, ...(figure === 'floor_area_ratio' || figure === 'door_width' ? ['measure'] : []), ...(figure === 'lift_car' ? ['depth', 'door'] : []), ...(figure === 'building_height' ? ['datum'] : []), ...(figure === 'gross_area' ? ['shared_coefficient'] : []), ...(figure === 'bays' ? ['floor', 'kind'] : [])]
    faults.take(() => onlyKeys(value, ['value', ...extra, ...SAID_KEYS], where))
    const v = value['value']
    const { unit, least, top } = FIGURES[figure]
    faults.take(() => {
      if ((isSeatingFigure(figure) || COUNTED_FIGURES.includes(figure)) && (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > top)) throw new BriefRefused(`${where}.value must be a whole number of ${unit} from 1 to ${top.toLocaleString('en-US')}`)
      // A step may be none at all, no sill, and so may the parking a home needs.
      const zero = ZERO_FIGURES.includes(figure)
      if (typeof v !== 'number' || !Number.isFinite(v) || v < least || v > top || (v === least && !zero)) {
        const of = unit === 'm' ? 'a number of metres' : unit === '%' ? 'a percentage of the plot' : unit === '' ? 'a ratio, the floor area over the plot area,' : `a number of ${unit}`
        throw new BriefRefused(`${where}.value must be ${of}${zero ? ` from ${least}` : ` above ${least}`} to ${top.toLocaleString('en-US')}`)
      }
    })
    const rooms = (faults.take(() => list(value['rooms'], `${where}.rooms`)) ?? []).map((room, i) => faults.take(() => words(room, `${where}.rooms[${i}]`, NAME_MAX))!)
    const uses = faults.take(() => usesOf(value['uses'], `${where}.uses`)) ?? []
    const fact = faults.take(() => optional(value, 'fact', (f) => factScope(f, `${where}.fact`)))
    const routes = faults.take(() => routeScopes(value['routes'], `${where}.routes`)) ?? []
    const measure = figure !== 'floor_area_ratio' ? null : faults.take(() => optional(value, 'measure', (m) => {
      if (!RATIO_MEASURES.includes(m as RatioMeasure)) throw new BriefRefused(`${where}.measure must be ${RATIO_MEASURES.join(' or ')}`)
      return m as RatioMeasure
    }))
    // ARE-27: a door width is for the clear width unless the brief says leaf or hole.
    const door = figure !== 'door_width' ? null : faults.take(() => optional(value, 'measure', (m) => {
      if (!DOOR_MEASURES.includes(m as DoorMeasure)) throw new BriefRefused(`${where}.measure must be clear, leaf or hole`)
      return m as DoorMeasure
    }))
    // ARE-100: a height limit may say what it is measured from.
    const datum = figure !== 'building_height' ? null : faults.take(() => optional(value, 'datum', (d) => heightDatum(d, `${where}.datum`)))
    // CMD-130: a gross area may carry the person's shared-area coefficient.
    const sharedCoefficient = figure !== 'gross_area' ? null : faults.take(() => optional(value, 'shared_coefficient', (k) => {
      if (typeof k !== 'number' || !Number.isFinite(k) || k < 0 || k > 1) throw new BriefRefused(`${where}.shared_coefficient must be a number from 0 to 1`)
      return k
    }))
    // CMD-128: a bay target may be for one floor or one kind of bay.
    const bayFloor = figure !== 'bays' ? null : faults.take(() => optional(value, 'floor', (f) => words(f, `${where}.floor`, NAME_MAX)))
    const bayKind = figure !== 'bays' ? null : faults.take(() => optional(value, 'kind', (k) => {
      if (!(BAY_KINDS_STATED as readonly string[]).includes(k as string)) throw new BriefRefused(`${where}.kind must be ${listOf([...BAY_KINDS_STATED]).replace(/ and ([^ ]+)$/, ' or $1')}`)
      return k as string
    }))
    // LVL-41: a lift car gives its depth beside its width, and may give its car door.
    const lift = figure !== 'lift_car' ? null : faults.take((): LiftCarAsked => {
      const depth = optional(value, 'depth', (d) => size(d, `${where}.depth`, 'm', FIGURES.lift_car.top))
      if (depth === null) throw new BriefRefused(`${where} needs depth, the car's inside depth, beside value, its inside width`)
      return { depth, door: optional(value, 'door', (d) => size(d, `${where}.door`, 'm', FIGURES.lift_car.top)) }
    })
    const saying = said(value, where, ['must', 'should'], faults)
    out.push({ figure, value: v as number, rooms, uses, fact, routes, measure, door, ...(lift === null ? {} : { lift }), ...(datum === null ? {} : { datum }), ...(sharedCoefficient === null || sharedCoefficient === undefined ? {} : { sharedCoefficient }), ...(bayFloor == null ? {} : { floor: bayFloor }), ...(bayKind == null ? {} : { kind: bayKind }), ...saying })
  }
  return out
}

/** ARE-100: a height limit's datum: `from`, and a level for a stated level or the road crown. */
function heightDatum(raw: unknown, where: string): HeightDatum {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object with from (${listOf([...HEIGHT_DATUMS])}) and, for level or road, level`)
  onlyKeys(raw, ['from', 'level'], where)
  const from = raw['from']
  if (!HEIGHT_DATUMS.includes(from as HeightDatumFrom)) throw new BriefRefused(`${where}.from must be ${listOf([...HEIGHT_DATUMS]).replace(/ and /, ' or ')}`)
  const level = raw['level']
  if (!LEVEL_DATUMS.includes(from as HeightDatumFrom)) {
    if (level !== undefined && level !== null) throw new BriefRefused(`${where}.level is only for level or road: ${String(from)} is worked out from the plan`)
    return { from: from as HeightDatumFrom, level: null }
  }
  if (typeof level !== 'number' || !Number.isFinite(level) || Math.abs(level) > DATUM_LEVEL_TOP) throw new BriefRefused(`${where}.level must be a number of metres from the plan's 0 (the ground floor's floor level), within ${DATUM_LEVEL_TOP} either way`)
  return { from: from as HeightDatumFrom, level }
}

/** ARE-122: the most a gross area's tolerance may be, a percentage. */
export const GROSS_TOLERANCE_MAX = 50

/**
 * ARE-122: the whole plan's gross area, the person's own total ("112 m² in all"): about `value`
 * m², met within `tolerance` per cent (the brief's own about when left out), by `measure`,
 * gross internal or gross external (the usual one for the plan's place when left out).
 */
function grossAreaWish(value: Record<string, unknown>, where: string): FigureWish {
  const faults = new Faults()
  faults.take(() => onlyKeys(value, ['value', 'measure', 'tolerance', ...SAID_KEYS], where))
  const area = faults.take(() => size(value['value'], `${where}.value`, 'm²', FIGURES.plan_gross_area.top))
  const tolerance = faults.take(() => optional(value, 'tolerance', (t) => {
    if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0 || t > GROSS_TOLERANCE_MAX) throw new BriefRefused(`${where}.tolerance must be a percentage above 0 and at most ${GROSS_TOLERANCE_MAX}`)
    return t
  }))
  const measure = faults.take(() => optional(value, 'measure', (m) => {
    if (!RATIO_MEASURES.includes(m as RatioMeasure)) throw new BriefRefused(`${where}.measure must be ${RATIO_MEASURES.join(' or ')}`)
    return m as RatioMeasure
  }))
  const saying = said(value, where, ['must', 'should'], faults)
  return { figure: 'plan_gross_area', value: area!, rooms: [], uses: [], fact: null, routes: [], measure, door: null, tolerance, ...saying }
}

function openWish(raw: unknown, where: string): OpenWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object with the person's words in quote`)
  // MSG-33: every fault of the wish at once.
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['quote', 'about'], where))
  const quote = faults.take(() => words(raw['quote'], `${where}.quote`, QUOTE_MAX))
  const about = faults.take(() => optional(raw, 'about', (value) => words(value, `${where}.about`, QUOTE_MAX)))
  faults.done()
  return { quote: quote!, about }
}

/** ARE-68: the brief's figures for who the building is for, when it gives them. */
function briefPeople(raw: unknown): Pick<Brief, 'people'> {
  if (raw === undefined || raw === null) return {}
  const read = readPeople(raw, 'people')
  if (typeof read === 'string') throw new BriefRefused(read)
  return Object.keys(read).length === 0 ? {} : { people: read }
}

/** The brief's contents, checked. Refused with the first place that is wrong. A file's `version` must be "1"; a tool call's may be left out. */
export function parseBrief(raw: unknown, options: { readonly versionNeeded?: boolean } = {}): Brief {
  if (!isObject(raw)) throw new BriefRefused('it must be a JSON object with rooms, footprint, touch, figures or open')
  onlyKeys(raw, ['version', 'rooms', 'footprint', 'touch', 'in_line', 'figures', 'open', 'people', 'reach', 'mix', 'place', 'size_order', 'renders'], 'the brief')
  if ((options.versionNeeded !== false || raw['version'] !== undefined) && raw['version'] !== '1') throw new BriefRefused('version must be "1"')
  const brief: Brief = {
    version: '1',
    rooms: list(raw['rooms'], 'rooms').map((wish, i) => roomWish(wish, `rooms[${i}]`)),
    footprint: raw['footprint'] === undefined || raw['footprint'] === null ? null : footprintWish(raw['footprint']),
    touch: list(raw['touch'], 'touch').map((wish, i) => touchWish(wish, `touch[${i}]`)),
    ...withInLine(list(raw['in_line'], 'in_line').map((wish, i) => inLineWish(wish, `in_line[${i}]`))),
    figures: figureWishes(raw['figures']),
    open: list(raw['open'], 'open').map((wish, i) => openWish(wish, `open[${i}]`)),
    ...briefPeople(raw['people']),
    ...reachOf(list(raw['reach'], 'reach').map((wish, i) => reachWish(wish, `reach[${i}]`))),
    ...mixOf(list(raw['mix'], 'mix').map((wish, i) => mixWish(wish, `mix[${i}]`))),
    ...withRelative(list(raw['place'], 'place').map((wish, i) => placeWish(wish, `place[${i}]`)), list(raw['size_order'], 'size_order').map((wish, i) => sizeOrderWish(wish, `size_order[${i}]`))),
    ...rendersOf(raw['renders']),
  }
  if (brief.renders === false) return brief
  if (brief.rooms.length + brief.touch.length + (brief.inLine?.length ?? 0) + brief.figures.length + brief.open.length + (brief.reach?.length ?? 0) + (brief.mix?.length ?? 0) + (brief.place?.length ?? 0) + (brief.sizeOrder?.length ?? 0) === 0 && brief.footprint === null && brief.people === undefined) {
    throw new BriefRefused('it holds no wish: give rooms, footprint, touch, figures or open')
  }
  return brief
}

/** SHT-66: `renders`, only `false` said (no renders); true or left out is the same, so it is kept out. */
function rendersOf(value: unknown): Pick<Brief, 'renders'> {
  if (value === undefined || value === null || value === true) return {}
  if (value !== false) throw new BriefRefused('renders must be false (no renders on any sheet), or left out')
  return { renders: false }
}

/** ARE-98: the reach wishes, left out of the brief when there are none. */
const reachOf = (reach: readonly ReachWish[]): Pick<Brief, 'reach'> => (reach.length === 0 ? {} : { reach })

/** ARE-52: a line of a brief that was refused: where it is, why, and the line as it was sent. */
export interface RefusedLine {
  readonly where: string
  readonly problem: string
  /** The line as the caller sent it, as JSON text, for the caller to mend and send again. */
  readonly line: string
}

/** ARE-52: what a brief call holds: the lines that read, and the lines that did not. */
export interface BriefParts {
  readonly brief: Brief
  readonly refused: readonly RefusedLine[]
}

function lineText(value: unknown): string {
  const text = JSON.stringify(value) ?? 'null'
  return text.length > 1000 ? `${text.slice(0, 1000)}…` : text
}

/**
 * ARE-52: a brief call's contents read line by line. A wish that is wrong is left out and
 * returned with its place and why, every fault of it named (MSG-33); the others are kept. A field
 * the brief does not take, a list that is no list or too long, and figures that are no object are
 * refused lines of their own too (MSG-33). A fault that leaves nothing to read (not an object, a
 * wrong version, no valid wish at all) still throws `BriefRefused`; with no valid wish it names
 * every refused line.
 */
export function parseBriefLines(raw: unknown, options: { readonly versionNeeded?: boolean } = {}): BriefParts {
  if (!isObject(raw)) throw new BriefRefused('it must be a JSON object with rooms, footprint, touch, figures or open')
  if ((options.versionNeeded !== false || raw['version'] !== undefined) && raw['version'] !== '1') throw new BriefRefused('version must be "1"')
  const refused: RefusedLine[] = []
  const top = ['version', 'rooms', 'footprint', 'touch', 'in_line', 'figures', 'open', 'people', 'reach', 'mix', 'place', 'size_order', 'renders']
  for (const key of Object.keys(raw).filter((k) => !top.includes(k))) {
    try {
      onlyKeys({ [key]: raw[key] }, top, 'the brief')
    } catch (error) {
      if (!(error instanceof BriefRefused)) throw error
      refused.push({ where: KEY.test(key) ? key : '…', problem: error.message, line: lineText(raw[key]) })
    }
  }
  const each = <T>(key: string, read: (wish: unknown, where: string) => T): T[] => {
    const out: T[] = []
    let wishes: unknown[]
    try {
      wishes = list(raw[key], key)
    } catch (error) {
      if (!(error instanceof BriefRefused)) throw error
      refused.push({ where: key, problem: error.message, line: lineText(raw[key]) })
      return out
    }
    wishes.forEach((wish, i) => {
      const where = `${key}[${i}]`
      try {
        out.push(read(wish, where))
      } catch (error) {
        if (!(error instanceof BriefRefused)) throw error
        refused.push({ where, problem: error.message, line: lineText(wish) })
      }
    })
    return out
  }
  const rooms = each('rooms', roomWish)
  const touch = each('touch', touchWish)
  const inLine = each('in_line', inLineWish)
  const open = each('open', openWish)
  const reach = each('reach', reachWish)
  const mix = each('mix', mixWish)
  const place = each('place', placeWish)
  const sizeOrder = each('size_order', sizeOrderWish)
  let footprint: FootprintWish | null = null
  if (raw['footprint'] !== undefined && raw['footprint'] !== null) {
    try {
      footprint = footprintWish(raw['footprint'])
    } catch (error) {
      if (!(error instanceof BriefRefused)) throw error
      refused.push({ where: 'footprint', problem: error.message, line: lineText(raw['footprint']) })
    }
  }
  const figures: FigureWish[] = []
  const given = raw['figures']
  if (given !== undefined && given !== null) {
    if (!isObject(given)) refused.push({ where: 'figures', problem: 'figures must be an object, each of the person\'s figures by its name', line: lineText(given) })
    for (const [key, value] of Object.entries(isObject(given) ? given : {})) {
      if (key === 'heading') continue
      try {
        figures.push(...figureWishes({ [key]: value }))
      } catch (error) {
        if (!(error instanceof BriefRefused)) throw error
        refused.push({ where: `figures.${KEY.test(key) ? key : '…'}`, problem: error.message, line: lineText(value) })
      }
    }
  }
  let people: Pick<Brief, 'people'> = {}
  try {
    people = briefPeople(raw['people'])
  } catch (error) {
    if (!(error instanceof BriefRefused)) throw error
    refused.push({ where: 'people', problem: error.message, line: lineText(raw['people']) })
  }
  let renders: Pick<Brief, 'renders'> = {}
  try {
    renders = rendersOf(raw['renders'])
  } catch (error) {
    if (!(error instanceof BriefRefused)) throw error
    refused.push({ where: 'renders', problem: error.message, line: lineText(raw['renders']) })
  }
  const brief: Brief = { version: '1', rooms, footprint, touch, ...withInLine(inLine), figures, open, ...people, ...reachOf(reach), ...mixOf(mix), ...withRelative(place, sizeOrder), ...renders }
  if (brief.renders === false) return { brief, refused }
  if (rooms.length + touch.length + inLine.length + figures.length + open.length + reach.length + mix.length + place.length + sizeOrder.length === 0 && footprint === null && people.people === undefined) {
    if (refused.length === 0) throw new BriefRefused('it holds no wish: give rooms, footprint, touch, figures or open')
    throw new BriefRefused(refused.map((r) => r.problem).join('; and '))
  }
  return { brief, refused }
}

const factJson = (f: FactScope): Record<string, unknown> => (f.value === null ? { name: f.name } : { name: f.name, value: f.value })

/** The brief as its file holds it: the keys the file takes, the person's figures under their heading. */
export function briefJson(brief: Brief): Record<string, unknown> {
  const s = (wish: Said): Record<string, unknown> => ({ level: wish.level, source: wish.source, ...(wish.quote === null ? {} : { quote: wish.quote }), ...(wish.document === undefined ? {} : { document: wish.document }), ...(wish.drawnOtherwise === undefined ? {} : { drawn_otherwise: wish.drawnOtherwise }) })
  const some = <T>(key: string, value: T | null): Record<string, T> => (value === null ? {} : { [key]: value })
  const out: Record<string, unknown> = { version: '1' }
  if (brief.rooms.length > 0) {
    out['rooms'] = brief.rooms.map((w) => ({
      ...some('name', w.name), ...some('use', w.use), ...some('count', w.count), ...some('count_at_least', w.countAtLeast), ...some('count_at_most', w.countAtMost), ...some('area', w.area),
      ...some('at_least', w.atLeast), ...some('at_most', w.atMost), ...some('inside', w.inside === null ? null : [...w.inside]),
      ...Object.fromEntries(SEATING_WHATS.flatMap((what) => {
        const t = w[what]
        return t === null ? [] : [...(t.exactly === null ? [] : [[what, t.exactly]]), ...(t.atLeast === null ? [] : [[`${what}_at_least`, t.atLeast]]), ...(t.atMost === null ? [] : [[`${what}_at_most`, t.atMost]])]
      })),
      ...some('total_area', w.totalArea), ...some('total_at_least', w.totalAtLeast), ...some('total_at_most', w.totalAtMost),
      ...some('floor', w.floor), ...some('fact', w.fact === null ? null : factJson(w.fact)), ...(w.withInner ? { with_inner: true } : {}), ...some('diameter', w.diameter),
      ...(w.items.length > 0 ? { items: w.items.map((i) => ({ kind: i.kind, ...some('count', i.count), ...some('at_least', i.atLeast), ...some('at_most', i.atMost), ...some('per_occupants', i.perOccupants) })) } : {}),
      ...some('door_to', w.doorTo), ...some('occupants', w.occupants), ...some('area_per_occupant', w.areaPerOccupant),
      ...s(w),
    }))
  }
  if (brief.footprint !== null) {
    const f = brief.footprint
    out['footprint'] = { ...some('width', f.width), ...some('depth', f.depth), ...some('area', f.area), ...some('measure', f.measure), ...some('bound', f.bound), ...s(f) }
  }
  if (brief.touch.length > 0) out['touch'] = brief.touch.map((w) => ({ rooms: [...w.rooms], ...s(w) }))
  if ((brief.inLine?.length ?? 0) > 0) out['in_line'] = brief.inLine!.map((w) => ({ openings: [...w.openings], ...s(w) }))
  if (brief.figures.length > 0) {
    out['figures'] = {
      heading: FIGURES_HEADING,
      ...Object.fromEntries(brief.figures.map((w) => [w.figure, {
        value: w.value, ...(w.rooms.length > 0 ? { rooms: [...w.rooms] } : {}), ...(w.uses.length > 0 ? { uses: [...w.uses] } : {}),
        ...some('fact', w.fact === null ? null : factJson(w.fact)), ...(w.routes.length > 0 ? { routes: w.routes.map((r) => ({ ...some('from', r.from), to: r.to })) } : {}),
        ...some('measure', w.measure ?? w.door), ...some('floor', w.floor ?? null), ...some('kind', w.kind ?? null),
        ...(w.datum === undefined || w.datum === null ? {} : { datum: { from: w.datum.from, ...some('level', w.datum.level) } }),
        ...(w.lift === undefined ? {} : { depth: w.lift.depth, ...some('door', w.lift.door) }),
        ...some('tolerance', w.tolerance ?? null), ...some('shared_coefficient', w.sharedCoefficient ?? null), ...s(w),
      }])),
    }
  }
  if (brief.open.length > 0) out['open'] = brief.open.map((w) => ({ quote: w.quote, ...some('about', w.about) }))
  if (brief.reach !== undefined && brief.reach.length > 0) out['reach'] = brief.reach.map((w) => ({ from: w.from, to: w.to, within: w.within, ...s(w) }))
  if (brief.mix !== undefined && brief.mix.length > 0) out['mix'] = brief.mix.map((w) => ({ ...mixJson(w), ...s(w) }))
  if ((brief.place?.length ?? 0) > 0) out['place'] = brief.place!.map(placeJson)
  if ((brief.sizeOrder?.length ?? 0) > 0) out['size_order'] = brief.sizeOrder!.map(sizeOrderJson)
  if (brief.renders === false) out['renders'] = false
  if (brief.people !== undefined) out['people'] = Object.fromEntries(Object.entries(brief.people).map(([kind, f]) => [kind, f.rooms === undefined ? f.count : { count: f.count, rooms: [...f.rooms] }]))
  return out
}

// ---------------------------------------------------------------------------------------------
// ARE-69: one wish added, removed or changed

/** A change to the brief kept: wishes added, wishes removed by their place, and one wish's fields changed. */
export interface BriefChange {
  /** Wishes to add, as a brief holds them: rooms, touch and open are added after the ones kept; footprint, a figure and people replace theirs. */
  readonly add?: unknown
  /** Places of wishes to remove, as the lines name them: "rooms[2]", "touch[0]", "open[1]", "reach[0]", "footprint", "figures.door_width", "people". */
  readonly remove?: readonly string[]
  /** One wish's fields changed by its place; a field set to null is taken out. */
  readonly update?: { readonly where: string; readonly with: Readonly<Record<string, unknown>> }
}

const PLACE = /^(rooms|touch|in_line|open|reach|mix|place|size_order)\[(\d{1,4})\]$|^(footprint|people)$|^figures\.([a-z_]{1,64})$/

/** Where a place points in the brief's JSON: a list and an index, or a key of an object. */
function placeIn(json: Record<string, unknown>, place: string): { readonly holder: Record<string, unknown> | unknown[]; readonly key: string | number } {
  const match = PLACE.exec(place)
  const named = /^[A-Za-z0-9._[\]-]{1,80}$/.test(place) ? ` ${quoted(place)}` : ''
  if (match === null) throw new BriefRefused(`the place${named} is not one of a brief's: rooms[0], touch[0], open[0], reach[0], place[0], size_order[0], footprint, figures.<name> or people`)
  if (match[1] !== undefined) {
    const items = json[match[1]]
    const i = Number(match[2])
    if (!Array.isArray(items) || i >= items.length) throw new BriefRefused(`the brief kept has no wish at${named}: it holds ${Array.isArray(items) ? items.length : 0} in ${match[1]}`)
    return { holder: items, key: i }
  }
  if (match[3] !== undefined) {
    if (json[match[3]] === undefined) throw new BriefRefused(`the brief kept has no ${match[3]}`)
    return { holder: json, key: match[3] }
  }
  const figures = json['figures']
  if (!isObject(figures) || figures[match[4]!] === undefined || match[4] === 'heading') throw new BriefRefused(`the brief kept has no figure at${named}`)
  return { holder: figures, key: match[4]! }
}

/**
 * ARE-69: the brief kept, changed: the update first, then the removals, then what is added, every
 * place naming the wish in the brief as kept. The result is read whole again, line by line, so a
 * wish made wrong is refused as any line is. Refused when a place is not in the brief, or nothing
 * is left.
 */
export function changeBrief(kept: Brief, change: BriefChange): BriefParts {
  const json = JSON.parse(JSON.stringify(briefJson(kept))) as Record<string, unknown>
  if (change.update !== undefined) {
    const { holder, key } = placeIn(json, change.update.where)
    const now = (holder as Record<string | number, unknown>)[key]
    if (!isObject(now)) throw new BriefRefused(`${change.update.where} cannot be changed field by field: remove it and add it again`)
    const next: Record<string, unknown> = { ...now }
    for (const [field, value] of Object.entries(change.update.with)) {
      if (value === null) delete next[field]
      else next[field] = value
    }
    ;(holder as Record<string | number, unknown>)[key] = next
  }
  const removals = [...new Set(change.remove ?? [])].map((place) => ({ place, ...placeIn(json, place) }))
  // Indexes from the last, so each place names the wish as kept.
  const index = (r: { readonly key: string | number }): number => (typeof r.key === 'number' ? r.key : -1)
  for (const r of [...removals].sort((a, b) => index(b) - index(a))) {
    if (Array.isArray(r.holder)) r.holder.splice(r.key as number, 1)
    else delete r.holder[r.key as string]
  }
  if (isObject(json['figures']) && Object.keys(json['figures']).every((k) => k === 'heading')) delete json['figures']
  if (change.add !== undefined && change.add !== null) {
    if (!isObject(change.add)) throw new BriefRefused('add must be an object, the wishes to add as a brief holds them')
    for (const [key, value] of Object.entries(change.add)) {
      if (key === 'rooms' || key === 'touch' || key === 'in_line' || key === 'open' || key === 'reach' || key === 'mix' || key === 'place' || key === 'size_order') {
        json[key] = [...(Array.isArray(json[key]) ? json[key] as unknown[] : []), ...(Array.isArray(value) ? value : [value])]
      } else if (key === 'figures' && isObject(value)) {
        json['figures'] = { ...(isObject(json['figures']) ? json['figures'] : {}), ...value }
      } else {
        json[key] = value
      }
    }
  }
  return parseBriefLines(json)
}

// ---------------------------------------------------------------------------------------------
// The file

function oneLine(message: string): string {
  return message.replace(/\s+/g, ' ').trim()
}

/** The brief file as read: its path in the project, the brief, and why it could not be read. */
export interface BriefRead {
  /** The brief file, relative to the project folder. */
  readonly file: string
  /** Null when there is no brief, or it could not be read. */
  readonly brief: Brief | null
  /** Why the file could not be read, when it is there and wrong. */
  readonly problem: string | null
}

/**
 * Reads the brief beside `planFile`, inside the project. No file is no brief. A file that can't
 * be read gives no brief and says why, so an edit never fails on it. A path the project refuses
 * throws `PathRefused`.
 */
export function readBrief(project: Project, planFile: string): BriefRead {
  const file = briefFileOf(planFile)
  const shown = path.basename(file)
  const relative = project.relative(project.resolve(file))
  let text: string
  try {
    text = project.readText(file, BRIEF_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    if (error instanceof TextNotDecoded) return { file: relative, brief: null, problem: `${shown}: ${oneLine(error.message)}` }
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return { file: relative, brief: null, problem: null }
    if (code === 'EISDIR') return { file: relative, brief: null, problem: `${shown} is a folder, not a brief` }
    if (code === 'EFBIG') return { file: relative, brief: null, problem: `${shown} is larger than ${BRIEF_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a brief` }
    if (code === 'EACCES' || code === 'EPERM') return { file: relative, brief: null, problem: `${shown} can't be read: permission denied` }
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    // The parser's message quotes the text around the fault, and the text holds the person's words.
    return { file: relative, brief: null, problem: `${shown} is not JSON` }
  }
  try {
    return { file: relative, brief: parseBrief(raw), problem: null }
  } catch (error) {
    if (error instanceof BriefRefused) return { file: relative, brief: null, problem: `${shown} is not a brief: ${error.message}` }
    throw error
  }
}

/** Writes the brief beside `planFile`, replacing the one there. Returns its path in the project. */
export function writeBrief(project: Project, planFile: string, brief: Brief): string {
  const file = briefFileOf(planFile)
  try {
    return project.relative(project.writeFile(file, `${JSON.stringify(briefJson(brief), null, 2)}\n`))
  } catch (error) {
    if (error instanceof PathRefused) throw error
    const code = (error as NodeJS.ErrnoException).code
    const why = code === 'EACCES' || code === 'EPERM' ? ': permission denied' : code === 'EISDIR' ? ': it is a folder' : code === 'ENOENT' ? ': its folder does not exist' : `: ${oneLine((error as Error).message)}`
    throw new BriefRefused(`Can't write ${path.basename(file)}${why}.`)
  }
}
