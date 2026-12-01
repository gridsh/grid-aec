/**
 * CNT-9: asking across the plan's parts by any field: what Grid works out (an area, a width, the
 * rooms beside a wall) or a fact of the person's own (a fire rating, a department, a head count).
 * The three tools `grid_fields`, `grid_find` and `grid_count` are written on this file.
 *
 * A part is a wall, a door, a window, a doorless opening, a room or a floor, and (CNT-45) a fixture
 * or a piece of furniture, and (CMD-53) a column, and (WRT-90) one of the site's things, and (ARE-118) a parking bay, asked of only when a tool asks for them (`askPlan`). A condition is one
 * line, `<field> <test>`: `fire rating is missing`, `department = Sales`, `area >= 20`,
 * `width < 900 mm`, `name contains office`. A part with no value for a field meets only `is
 * missing`; every other test needs a value. Text is matched whatever its capitals. A fact is
 * named as the plan names it, matched whatever its capitals, spaces or dashes (`factKey`); where
 * one has the name of a field Grid works out, `properties.<name>` asks for the fact.
 *
 * Grid checks nothing against a fact: it finds, counts and sums them as the plan gives them.
 *
 * Pure: a survey in, plain data out.
 */
import { bayKindOf, bayRoom, columnDepth, columnFloorIds, columnRise, columnRoom, compareIds, flatOfRoom, floorOf, indexPlan, itemKindDefinition, itemRoom, phaseReading, planDoorTypes, planFacing, planFlats, planFloors, planForFloor, planWindowTypes, roomColumns, roomShapes, siteThingMeasures, soundBays, soundColumns, tolerance, wallLength } from '@ongrid/floorplan/geometry'
import { columnDepth, columnFloorIds, floodDatum, floorElevations, groundLevel, columnRise, columnRoom, compareIds, flatOfRoom, floorOf, indexPlan, itemKindDefinition, itemRoom, phaseReading, planDoorTypes, planFacing, planFlats, planFloors, planForFloor, planWindowTypes, roomColumns, roomShapes, siteThingMeasures, soundColumns, tolerance, wallLength } from '@ongrid/floorplan/geometry'
import { factKey, factOf, factText, type FloorPlan, type FactValue, type Phase, type Room } from '@ongrid/floorplan/types/floorplan'
import { say } from '@ongrid/floorplan/messages'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { LengthRefused, readLength, type AreaUnit } from '@ongrid/floorplan/types/units'
import { notCountedRooms, planAreas, roomKey, type RoomNotCounted } from './areas'
import { isoMoment } from './dates'
import { roomHeight } from './measure'
import { roomGroupField } from './roomGroups'
import { planRepeats } from './repeats'
import { planSeating, seatingOf, type Seating } from './seats'
import { surveyPlan, type Survey } from './survey'
import { doorStateOf, KEPT_FACTS, partGeometry, type Point, type Ring } from './geometry'
import { sqFt } from './units'
import { lotsFigures, readHouses, type LotFigures, type ReadHouse } from './lots'

/** The parts that carry facts of the person's own (`grid_set_facts`). */
export const FACT_PART_KINDS = ['wall', 'door', 'window', 'opening', 'room', 'floor'] as const
/** CNT-45: and the plan's fixtures and furniture, which the query tools ask of too; CNT-52: and its points; CMD-53: and its columns; WRT-90: and the site's things; ARE-118: and its parking bays; ARE-95: and its lots. */
export const PART_KINDS = [...FACT_PART_KINDS, 'fixture', 'furniture', 'point', 'column', 'site', 'bay', 'lot'] as const
export type PartKind = (typeof PART_KINDS)[number]
const ITEMS: readonly PartKind[] = ['fixture', 'furniture', 'point']
/** CNT-52: the kind of part an item is asked of as, by its group. */
const itemPart = (kind: string): PartKind => {
  const group = itemKindDefinition(kind)?.group
  return group === 'furniture' ? 'furniture' : group === 'point' ? 'point' : 'fixture'
}
const isItemPart = (kind: PartKind): boolean => kind === 'fixture' || kind === 'furniture' || kind === 'point'

/** VEW-80: `point` and `polygon` are coordinates in metres, which only `is set` and `is missing` test. */
export type FieldType = 'text' | 'number' | 'yes-no' | 'list' | 'point' | 'polygon'
export type Value = string | number | boolean | readonly string[] | Point | readonly Ring[] | null

/** VEW-80: a field whose values are coordinates. */
export function isGeometryField(field: Field): boolean {
  return field.from === 'grid' && (field.info.type === 'point' || field.info.type === 'polygon')
}

/** A field that can be asked about. */
export interface FieldInfo {
  readonly name: string
  readonly type: FieldType | 'mixed'
  /** `m` or `m²` for a measure; null for anything else, and for every fact of the person's own. */
  readonly unit: 'm' | 'm²' | null
  /** The kinds of part that have it. */
  readonly kinds: readonly PartKind[]
  /** `grid` for what the plan states or Grid works out; `yours` for a fact of the person's own. */
  readonly from: 'grid' | 'yours'
  readonly about: string
}

/** A fact of the person's own as `grid_fields` lists it. */
export interface FactInfo extends FieldInfo {
  /** How many parts carry it. */
  readonly count: number
  /** Its values, at most `FACT_VALUES_SHOWN`, most carried first; text and yes or no only. */
  readonly values: readonly string[]
  /** True when a field Grid works out has the same name: ask for it as `properties.<name>`. */
  readonly shadowed: boolean
}

export const FACT_VALUES_SHOWN = 12

const OPENINGS: readonly PartKind[] = ['door', 'window', 'opening']
const ALL: readonly PartKind[] = PART_KINDS
const PHASE_KINDS: readonly PartKind[] = ['wall', ...OPENINGS, 'room']
const GEOMETRY_KINDS: readonly PartKind[] = ['room', 'wall', ...OPENINGS, ...ITEMS]
/** CMD-53: what stands in a room, asked of by the room: the items and the columns. */
const STANDING: readonly PartKind[] = [...ITEMS, 'column']
/** CMD-74: the parts a room is read through: a door, the one opening with a direction. */
const THROUGH_KINDS: readonly PartKind[] = ['door']
/** ARE-118: and the bays, which stand in a room by their middle too. */
const IN_A_ROOM: readonly PartKind[] = [...STANDING, 'bay']

/** The fields Grid states or works out, in the order `grid_fields` lists them. */
export const GRID_FIELDS: readonly FieldInfo[] = [
  { name: 'id', type: 'text', unit: null, kinds: ALL, from: 'grid', about: 'Its id in the plan.' },
  { name: 'kind', type: 'text', unit: null, kinds: ALL, from: 'grid', about: 'wall, door, window, opening (doorless), room, floor, fixture (it takes floor: a toilet, a bath), furniture (it can be moved: a bed, a sofa), point (an extinguisher, an exit), column, site (one of the site\'s things: a fence, a lawn, a car park), lot (one of a community\'s lots) or bay (a parking bay).' },
  { name: 'floor', type: 'text', unit: null, kinds: ALL, from: 'grid', about: 'The id of the floor it is on; a floor\'s own id.' },
  { name: 'name', type: 'text', unit: null, kinds: ['room', 'floor'], from: 'grid', about: 'Its name in the plan.' },
  { name: 'number', type: 'text', unit: null, kinds: ['room', 'bay'], from: 'grid', about: 'The room number the plan states, if any; a bay\'s number as marked.' },
  { name: 'use', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'What the room is for, as the plan states it.' },
  { name: 'room type', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The firm\'s own type for the room ("B2 double bedroom"), as the plan states it.' },
  { name: 'tenure', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'Who the room is for: private, shared, common or commercial, as the plan states it.' },
  { name: 'flat', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The id of the flat the room is in, from the plan\'s flats list; none for a room in no flat.' },
  { name: 'flat type', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The type of the flat the room is in: its name, else its id.' },
  // CMD-76: the type Grid finds for a room that repeats (`repeats.ts`).
  { name: 'repeat type', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The type Grid finds for the room, as grid_schedule of=types gives it: the type of its flat or unit, else its own by use, size, openings and finishes; none for a zone, a void or outdoor space.' },
  { name: 'area', type: 'number', unit: 'm²', kinds: ['room', 'floor', 'site', 'lot'], from: 'grid', about: 'Net floor area, as grid_areas measures it; none for a room Grid could not draw; a site thing\'s ground, as grid_measure what=site gives it; a lot\'s ground, as grid_lots gives it.' },
  { name: 'height', type: 'number', unit: 'm', kinds: ['wall', ...OPENINGS, 'room', 'floor', ...STANDING], from: 'grid', about: 'A wall\'s or opening\'s height; a room\'s as grid_measure gives it; a floor\'s stated clear height; an item\'s from the floor to its top; how high a column rises above its own floor.' },
  { name: 'width', type: 'number', unit: 'm', kinds: [...OPENINGS, ...STANDING, 'bay'], from: 'grid', about: 'The opening in the wall, as the plan states it; an item\'s width along its back; a column\'s side, or a round one\'s diameter; a bay\'s size across.' },
  { name: 'sill', type: 'number', unit: 'm', kinds: OPENINGS, from: 'grid', about: 'Height of the opening\'s bottom above the floor.' },
  { name: 'length', type: 'number', unit: 'm', kinds: ['wall', 'site', 'bay'], from: 'grid', about: 'Along its centre line, end to end; a site thing\'s line, a path\'s middle or a shape\'s edge; a bay\'s size along, the way a car drives in.' },
  { name: 'thickness', type: 'number', unit: 'm', kinds: ['wall'], from: 'grid', about: 'As the plan states it.' },
  { name: 'wall kind', type: 'text', unit: null, kinds: ['wall'], from: 'grid', about: 'exterior, interior or partition, as the plan states it.' },
  { name: 'virtual', type: 'yes-no', unit: null, kinds: ['wall'], from: 'grid', about: 'yes for a dividing line, which has no material.' },
  { name: 'wall', type: 'text', unit: null, kinds: OPENINGS, from: 'grid', about: 'The id of the wall it is in.' },
  { name: 'rooms', type: 'list', unit: null, kinds: ['wall', ...OPENINGS, ...IN_A_ROOM], from: 'grid', about: 'The ids of the rooms beside it; an opening\'s two sides, "outside" where no room is; the room an item or a bay stands in; every room a column stands in, on every floor it rises through.' },
  { name: 'level', type: 'number', unit: null, kinds: ['floor'], from: 'grid', about: 'The floor\'s place in the stack: 0 the ground floor, 1 the floor above.' },
  // CNT-76: where a floor stands, in the plan's own levels, for finding and counting floors by level.
  { name: 'elevation', type: 'number', unit: 'm', kinds: ['floor'], from: 'grid', about: 'The floor\'s finished floor level in metres from the plan\'s datum (the ground floor\'s level 0 unless the plan states otherwise), as the plan stacks it: a floor that states no elevation stands on the one below.' },
  { name: 'height above ground', type: 'number', unit: 'm', kinds: ['floor'], from: 'grid', about: 'How far the floor\'s finished floor level stands over the ground under it (its building\'s pad or the site\'s ground), negative below the ground.' },
  { name: 'freeboard', type: 'number', unit: 'm', kinds: ['floor'], from: 'grid', about: 'How far the floor\'s finished floor level stands above the highest flood level the plan\'s site names (`site.datums`), negative below it; none when the plan names no flood level. The figure is the person\'s own; Grid checks nothing against it.' },
  { name: 'phase', type: 'text', unit: null, kinds: PHASE_KINDS, from: 'grid', about: say('en', 'query.field.phase') },
  { name: 'stage', type: 'text', unit: null, kinds: PHASE_KINDS, from: 'grid', about: say('en', 'query.field.stage') },
  // CNT-51: a room's or zone's finishes, as the plan states them.
  { name: 'floor finish', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The finish of its floor, as the plan names it.' },
  { name: 'wall finish', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The finish of its walls\' inside faces, as the plan names it.' },
  { name: 'ceiling finish', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'The finish of its ceiling, as the plan names it.' },
  { name: 'skirting finish', type: 'text', unit: null, kinds: ['room'], from: 'grid', about: 'Its skirting as the plan names it; none when it states no skirting.' },
  { name: 'band finishes', type: 'list', unit: null, kinds: ['room'], from: 'grid', about: 'The finishes of its bands and of the wall faces finished apart, each once.' },
  // CNT-45: the plan's fixtures and furniture.
  { name: 'item kind', type: 'text', unit: null, kinds: ITEMS, from: 'grid', about: 'What the item is: a fixture (toilet, basin, shower, bath, kitchen-run, or equipment such as rack or seat), furniture (bed, table, chair, sofa, storage, armchair, stool, desk, rug, plant) or a point (extinguisher, aed, call-point, first-aid, sensor, desk-point, spawn, camera, you-are-here, hose-reel, fire-door, exit, refuge, assembly-point).' },
  { name: 'label', type: 'text', unit: null, kinds: [...STANDING, 'site', 'lot'], from: 'grid', about: 'What the drawing calls the item, its own or its library entry\'s; a column\'s own; a site thing\'s, else its kind\'s word; a lot\'s name on the drawing.' },
  // WRT-90: the site's things.
  { name: 'site kind', type: 'text', unit: null, kinds: ['site'], from: 'grid', about: 'What the site thing is: fence, gate, path, paving, tree, pool, parking, lawn, road, hedge, light, other and the rest grid_change_site lists.' },
  { name: 'bays', type: 'number', unit: null, kinds: ['site'], from: 'grid', about: 'The bays a car park holds, as the plan states them.' },
  // ARE-95: a community's lots, their words and the house on each, as grid_lots gives them.
  { name: 'status', type: 'text', unit: null, kinds: ['lot'], from: 'grid', about: 'A lot\'s status in the person\'s words: available, reserved, sold.' },
  { name: 'lot type', type: 'text', unit: null, kinds: ['lot'], from: 'grid', about: 'A lot\'s type in the person\'s words: standard, corner, premium.' },
  { name: 'view', type: 'text', unit: null, kinds: ['lot'], from: 'grid', about: 'A lot\'s view in the person\'s words: lake, park, golf.' },
  { name: 'house plan', type: 'text', unit: null, kinds: ['lot'], from: 'grid', about: 'The house plan placed on the lot, by its file; none for an empty lot.' },
  { name: 'storeys', type: 'number', unit: null, kinds: ['lot'], from: 'grid', about: 'The storeys of the house on the lot: its floors at or above its ground floor.' },
  { name: 'bedrooms', type: 'number', unit: null, kinds: ['lot'], from: 'grid', about: 'The rooms used as bedrooms in the house on the lot.' },
  { name: 'house net', type: 'number', unit: 'm²', kinds: ['lot'], from: 'grid', about: 'The net floor area of the house on the lot, as grid_areas measures its plan.' },
  { name: 'house gross internal', type: 'number', unit: 'm²', kinds: ['lot'], from: 'grid', about: 'The gross internal area of the house on the lot, as grid_areas measures its plan.' },
  { name: 'house footprint', type: 'number', unit: 'm²', kinds: ['lot'], from: 'grid', about: 'The ground the house on the lot covers, its floors seen from above.' },
  { name: 'lot coverage', type: 'number', unit: null, kinds: ['lot'], from: 'grid', about: 'The house\'s footprint over the lot\'s area, 0 to 1.' },
  { name: 'library', type: 'text', unit: null, kinds: ITEMS, from: 'grid', about: 'The library entry it was placed from, by name.' },
  { name: 'room', type: 'text', unit: null, kinds: IN_A_ROOM, from: 'grid', about: 'The id of the room it stands in: the one that holds the middle of its footprint, on a column\'s own floor.' },
  // CMD-53: the room it stands in by its name and use, so a question by the kind of room needs no ids.
  { name: 'room name', type: 'text', unit: null, kinds: IN_A_ROOM, from: 'grid', about: 'The name of the room it stands in, as room gives it.' },
  { name: 'room use', type: 'text', unit: null, kinds: IN_A_ROOM, from: 'grid', about: 'What the room it stands in is for, as the plan states it.' },
  { name: 'depth', type: 'number', unit: 'm', kinds: STANDING, from: 'grid', about: 'From its back to its front; a square column\'s other side.' },
  { name: 'turn', type: 'number', unit: null, kinds: IN_A_ROOM, from: 'grid', about: 'Degrees counter-clockwise; 0 puts an item\'s back to -y, and a bay\'s length along y.' },
  // ARE-118: what a bay is for.
  { name: 'bay kind', type: 'text', unit: null, kinds: ['bay'], from: 'grid', about: 'What the bay is for: standard (when it states none), ev, accessible, parent-child, motorcycle, compact or van.' },
  // CMD-53: the plan's columns (C25).
  { name: 'column shape', type: 'text', unit: null, kinds: ['column'], from: 'grid', about: 'square or round.' },
  { name: 'floors', type: 'list', unit: null, kinds: ['column'], from: 'grid', about: 'The ids of the floors it stands on: its own, then each it rises through.' },
  { name: 'clearance', type: 'number', unit: 'm', kinds: ITEMS, from: 'grid', about: 'The clear floor it keeps in front of it.' },
  // ARE-67: the seats, desks and covers the furniture gives (`seats.ts`), per item and in totals.
  { name: 'item zone', type: 'text', unit: null, kinds: ITEMS, from: 'grid', about: 'The id of the zone of its room it stands in, if any. Named so to leave a fact called zone to the person.' },
  { name: 'seats', type: 'number', unit: null, kinds: [...ITEMS, 'room', 'floor'], from: 'grid', about: 'The seats an item gives (a chair one, a sofa or pew one per 0.6 m of width unless its label says), or a room\'s, zone\'s or floor\'s total of them, as grid_measure what=seats counts them.' },
  { name: 'desks', type: 'number', unit: null, kinds: [...ITEMS, 'room', 'floor'], from: 'grid', about: 'A desk is one; a room\'s, zone\'s or floor\'s total of them.' },
  { name: 'covers', type: 'number', unit: null, kinds: [...ITEMS, 'room', 'floor'], from: 'grid', about: 'The seats an item gives when it stands at a table; a room\'s, zone\'s or floor\'s total of them.' },
  // CMD-94: the people the occupancy file beside the plan seats, counted and never named.
  { name: 'occupants', type: 'number', unit: null, kinds: ['room', 'floor'], from: 'grid', about: 'How many people the occupancy file beside the plan seats in the room, or on the floor; none without that file.' },
  // VEW-80: each part's geometry in the plan's frame (`geometry.ts`), as grid_export format=geojson writes it.
  { name: 'polygon', type: 'polygon', unit: 'm', kinds: GEOMETRY_KINDS, from: 'grid', about: 'Its outline as rings of [x, y] in metres, in the plan\'s frame: a room\'s inside outline then its holes, a wall\'s solid runs with the openings taken out, an opening\'s hole through its wall, an item\'s footprint.' },
  { name: 'centre', type: 'point', unit: 'm', kinds: GEOMETRY_KINDS, from: 'grid', about: 'A point [x, y]: on a room\'s floor where its name is drawn, halfway along a wall, an opening\'s middle on its wall\'s centre line, an item\'s middle.' },
  { name: 'centroid', type: 'point', unit: 'm', kinds: GEOMETRY_KINDS, from: 'grid', about: 'The middle of its area [x, y], which may lie outside a room that is not convex.' },
  { name: 'clear width', type: 'number', unit: 'm', kinds: ['door', 'opening'], from: 'grid', about: 'What the open door leaves clear, past its open leaf and any fixture in front of it, as grid_measure what=access measures it; a doorless opening\'s free width.' },
  { name: 'glazed', type: 'yes-no', unit: null, kinds: ['wall', 'door', 'window'], from: 'grid', about: 'yes for glass: a window unless its type says not, a door or wall whose type is glazed or of glass.' },
  { name: 'opening kind', type: 'text', unit: null, kinds: ['door', 'window'], from: 'grid', about: 'The kind of door or window as the plan states it or its type fills it: single, double, sliding, pocket, folding, roller, garage, fixed or high-level; none when it states none. Asked also as door kind or window kind.' },
  { name: 'opening type', type: 'text', unit: null, kinds: ['door', 'window'], from: 'grid', about: 'The name of the door or window type it takes (its id when the type has no name); none when it takes none. Asked also as door type or window type.' },
  { name: 'side', type: 'text', unit: null, kinds: OPENINGS, from: 'grid', about: 'The side of the building it faces, as grid_measure what=facing gives it: north, north-east, east and so on; none for an opening not in an outside wall.' },
  { name: 'door state', type: 'text', unit: null, kinds: ['door'], from: 'grid', about: 'Whether it is normally open, closed, automatic or held open, as the fact door state the person sets with grid_set_facts gives it.' },
  // CMD-74: the rooms on a door's two sides by its direction, and any room field or fact read through it.
  { name: 'from room', type: 'text', unit: null, kinds: THROUGH_KINDS, from: 'grid', about: 'The id of the room on the side the door opens from, by the swing the plan states; "outside" where no room is; none for a door that states no swing. Read a room field or fact through it as from.<name>.' },
  { name: 'into room', type: 'text', unit: null, kinds: THROUGH_KINDS, from: 'grid', about: 'The id of the room the door opens into, by the swing the plan states. Read a room field or fact through it as into.<name>, and the difference into less from as across.<name>: across.pressure.' },
]

/**
 * CMD-74: a room field or fact read through a door: the room it opens from (`from.<name>`), the
 * room it opens into (`into.<name>`), or the value into less the value from (`across.<name>`).
 */
export interface Through {
  readonly side: ThroughSide
  readonly field: Field
}
export type ThroughSide = 'from' | 'into' | 'across'
const THROUGH_SIDES: readonly ThroughSide[] = ['from', 'into', 'across']

/** One part of the plan, as the query tools see it. */
export interface Part {
  readonly kind: PartKind
  readonly id: string
  readonly floor: string
  readonly facts: Readonly<Record<string, FactValue>>
  readonly phase?: Phase
  /** CNT-8, only on a zone: the room it is part of. It has no number of its own and is counted in no total. */
  readonly zoneOf?: string
  /** CMD-53, only on a column: every floor it stands on, its own first, which a floor picks it on. */
  readonly floors?: readonly string[]
}

/** Why a question was refused, in Grid's words, never repeating what was sent. */
export class QueryRefused extends Error {
  override readonly name = 'QueryRefused'
}

/** The plan read for the query tools: its parts, and each field's values worked out on first use. */
export interface Asked {
  readonly survey: Survey
  readonly parts: readonly Part[]
  /** The value of a field for a part, worked out once. */
  value(part: Part, field: Field): Value
  /**
   * CNT-27: why a room part is in no total of grid_areas' net (a zone, a stair or lift room counted
   * with its shaft's lowest, a void, outdoor space), or null for a room the net counts and any other part.
   */
  counting(part: Part): RoomNotCounted | null
}

/** A field as a question names it: one Grid works out, or a fact of the person's own. */
export type Field = { readonly from: 'grid'; readonly info: FieldInfo; readonly through?: Through } | { readonly from: 'yours'; readonly name: string }

function openingKind(type: 'door' | 'window' | 'opening'): PartKind {
  return type
}

/**
 * Every part of the plan, in one order whatever the file's: floors, then each kind by id. CNT-45:
 * with `items`, its fixtures, furniture and points (CNT-52) last, with their facts; a change of facts
 * leaves them out: an item is given its facts as it is added (`grid_add_item`). CMD-53: with
 * `columns`, the columns the drawing's checks keep (`soundColumns`), after the items; a column
 * carries no facts.
 */
export function askPlan(survey: Survey, options: { readonly items?: boolean; readonly columns?: boolean; readonly site?: boolean; readonly bays?: boolean; readonly stated?: FloorPlan; readonly houses?: ReadHouse; readonly occupants?: ReadonlyMap<string, number> | null } = {}): Asked {
  const plan = survey.plan
  const stated = options.stated ?? plan
  const phases = phaseReading(stated)
  let before: Survey | undefined
  const beforeWork = (): Survey => (before ??= surveyPlan(stated, 'before'))
  const wallFloor = new Map(stated.walls.map((w) => [w.id, floorOf(w)] as const))
  const parts: Part[] = []
  const byId = <T extends { id: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => compareIds(a.id, b.id))
  for (const floor of planFloors(stated)) parts.push({ kind: 'floor', id: floor.id, floor: floor.id, facts: floor.properties ?? {} })
  const zoneOf = new Map(survey.rooms.flatMap((room) => (room.facts.zoneOf === undefined ? [] : [[room.facts.id, room.facts.zoneOf] as const])))
  for (const room of byId(stated.rooms)) {
    const phase = phases.room(room)
    const of = zoneOf.get(room.id) ?? (phase === 'demolished' && room.partOf !== undefined ? beforeWork().byId.get(room.id)?.facts.zoneOf : undefined)
    parts.push({ kind: 'room', id: room.id, floor: floorOf(room), facts: room.properties ?? {}, phase, ...(of === undefined ? {} : { zoneOf: of }) })
  }
  for (const wall of byId(stated.walls)) parts.push({ kind: 'wall', id: wall.id, floor: floorOf(wall), facts: wall.properties ?? {}, phase: phases.wall(wall) })
  for (const opening of byId(stated.openings)) parts.push({ kind: openingKind(opening.type), id: opening.id, floor: wallFloor.get(opening.wall) ?? 'ground', facts: opening.properties ?? {}, phase: phases.opening(opening) })
  const items = new Map((options.items === true ? plan.items ?? [] : []).map((item) => [item.id, item] as const))
  for (const item of byId([...items.values()])) parts.push({ kind: itemPart(item.kind), id: item.id, floor: floorOf(item), facts: item.properties ?? {} })
  const columns = new Map((options.columns === true ? soundColumns(plan) : []).map((column) => [column.id, column] as const))
  for (const column of byId([...columns.values()])) parts.push({ kind: 'column', id: column.id, floor: floorOf(column), facts: {}, floors: columnFloorIds(plan, column) })
  // WRT-90: the site's things, on the ground floor's plan they are drawn on, measured as drawn.
  const siteFigures = new Map(options.site === true ? siteThingMeasures(plan, { boundary: null, footprint: null }).things.map((t) => [t.id, t] as const) : [])
  const siteThings = new Map((options.site === true ? plan.site?.things ?? [] : []).map((thing) => [thing.id, thing] as const))
  const groundFloor = (planFloors(stated).find((f) => f.level === 0) ?? planFloors(stated)[0])?.id ?? 'ground'
  for (const thing of byId([...siteThings.values()])) parts.push({ kind: 'site', id: thing.id, floor: groundFloor, facts: {} })
  // ARE-95: the site's lots, with their facts, and the house on each read only when asked of.
  const lots = new Map((options.site === true ? plan.site?.lots ?? [] : []).map((lot) => [lot.id, lot] as const))
  for (const lot of byId([...lots.values()])) parts.push({ kind: 'lot', id: lot.id, floor: groundFloor, facts: lot.properties ?? {} })
  let lotFigures: Map<string, LotFigures> | null = null
  const lotOf = (id: string): LotFigures | undefined => {
    lotFigures ??= new Map(lotsFigures(plan, options.houses === undefined ? new Map() : readHouses(plan, options.houses)).lots.map((lot) => [lot.id, lot] as const))
    return lotFigures.get(id)
  }
  // ARE-118: the bays the drawing's checks keep, after the site's things; a bay carries no facts.
  const bays = new Map((options.bays === true ? soundBays(plan) : []).map((bay) => [bay.id, bay] as const))
  for (const bay of byId([...bays.values()])) parts.push({ kind: 'bay', id: bay.id, floor: floorOf(bay), facts: {} })
  let index: ReturnType<typeof indexPlan> | null = null
  const planIndex = (): ReturnType<typeof indexPlan> => (index ??= indexPlan(plan))
  let shapes: ReturnType<typeof roomShapes> | null = null
  // CMD-53: the room an item or a column stands in, on its own floor.
  const roomStoodIn = (part: Part): Room | null => {
    shapes ??= roomShapes(planIndex())
    if (part.kind === 'bay') return bayRoom(bays.get(part.id)!, shapes)
    return part.kind === 'column' ? columnRoom(columns.get(part.id)!, shapes) : itemRoom(items.get(part.id)!, shapes)
  }
  // CMD-53: every room each column stands in, on any floor, a column on a room line in both.
  let columnRooms: Map<string, string[]> | null = null
  const roomsOfColumn = (id: string): string[] => {
    if (columnRooms === null) {
      columnRooms = new Map()
      for (const room of plan.rooms) for (const column of roomColumns(room, planIndex())) columnRooms.set(column, [...(columnRooms.get(column) ?? []), room.id])
    }
    return [...new Set(columnRooms.get(id) ?? [])].sort(compareIds)
  }

  const walls = new Map(stated.walls.map((w) => [w.id, w] as const))
  const rooms = new Map(stated.rooms.map((r) => [r.id, r] as const))
  const openings = new Map(stated.openings.map((o) => [o.id, o] as const))
  const floors = new Map(planFloors(stated).map((f) => [f.id, f] as const))
  let areas: Map<string, number | null> | null = null
  let floorAreas: Map<string, number> | null = null
  let left: Map<string, RoomNotCounted> | null = null
  const beside = new Map<Survey, Map<string, string[]>>()
  let flatsOf: ReturnType<typeof flatOfRoom> | null = null
  let flatTypes: Map<string, string | null> | null = null
  let seating: Seating | null = null
  const seatingNow = (): Seating => (seating ??= planSeating(survey))
  const storeys = new Map<string, ReturnType<typeof planForFloor>>()
  const cache = new Map<string, Value>()

  const measured = (): { areas: Map<string, number | null>; floorAreas: Map<string, number>; left: Map<string, RoomNotCounted> } => {
    if (areas === null || floorAreas === null || left === null) {
      const figures = planAreas(survey)
      // CNT-27: by floor and id, as the figures list them.
      areas = new Map(figures.floors.flatMap((f) => f.rooms.map((r) => [roomKey(f.floor, r.id), r.net] as const)))
      floorAreas = new Map(figures.floors.map((f) => [f.floor, f.net] as const))
      left = notCountedRooms(figures)
    }
    return { areas, floorAreas, left }
  }
  const areaOf = (part: Part): number | null => {
    const m = measured()
    return part.kind === 'floor' ? m.floorAreas.get(part.id) ?? null : m.areas.get(roomKey(part.floor, part.id)) ?? null
  }
  const roomsBeside = (wall: string, state: Survey): string[] => {
    let byWall = beside.get(state)
    if (byWall === undefined) {
      byWall = new Map()
      for (const room of state.rooms) {
        for (const id of new Set(room.edges.flatMap((edge) => (edge.wall === null ? [] : [edge.wall.id])))) {
          byWall.set(id, [...(byWall.get(id) ?? []), room.facts.id])
        }
      }
      beside.set(state, byWall)
    }
    return [...(byWall.get(wall) ?? [])].sort(compareIds)
  }
  // CNT-4: the flat a room is in, by the plan's flats list; the one whose id comes first when two hold it.
  const flatOf = (room: string): { id: string; type: string | null } | null => {
    if (flatsOf === null || flatTypes === null) {
      const flats = planFlats(plan)
      flatsOf = flatOfRoom(flats)
      flatTypes = new Map(flats.map((flat) => [flat.id, flat.typeName ?? flat.type] as const))
    }
    const id = flatsOf.get(room)
    return id === undefined ? null : { id, type: flatTypes.get(id) ?? null }
  }
  const storey = (floor: string): ReturnType<typeof planForFloor> => {
    let found = storeys.get(floor)
    if (found === undefined) {
      found = planForFloor(plan, floor)
      storeys.set(floor, found)
    }
    return found
  }

  // CMD-94: a room's people by its id, a floor's those of its rooms; none without an occupancy file.
  const occupantsOf = (part: Part): number | null => {
    const counts = options.occupants
    if (counts === undefined || counts === null) return null
    if (part.kind === 'room') return counts.get(part.id) ?? 0
    return parts.filter((p) => p.kind === 'room' && p.floor === part.id).reduce((sum, p) => sum + (counts.get(p.id) ?? 0), 0)
  // CNT-76: each floor's finished floor level, its height over the ground and its freeboard, worked out once and only when asked.
  let levels: Map<string, { elevation: number; 'height above ground': number; freeboard: number | null }> | null = null
  const floorLevels = (): Map<string, { elevation: number; 'height above ground': number; freeboard: number | null }> => {
    if (levels === null) {
      const settle = (value: number): number => Number(value.toPrecision(12)) + 0
      const elevations = floorElevations(plan)
      const above = groundLevel(plan, elevations).above
      const flood = floodDatum(plan)
      levels = new Map()
      for (const id of floors.keys()) {
        const level = elevations.floors.get(id)?.floorLevel
        if (level === undefined || !Number.isFinite(level)) continue
        levels.set(id, { elevation: settle(level), 'height above ground': settle(above.get(id) ?? 0), freeboard: flood === null ? null : settle(level - flood.level) })
      }
    return levels
  }

  // ARE-87: the way each opening in an outside wall faces, worked out once and only when asked.
  let sides: Map<string, string> | null = null
  const sideOf = (id: string): string | null => {
    sides ??= new Map(planFacing(plan, planIndex()).openings.map((o) => [o.opening, o.faces] as const))
    return sides.get(id) ?? null
  }

  const gridValue = (part: Part, name: string): Value => {
    if (name === 'polygon' || name === 'centre' || name === 'centroid') {
      // VEW-80: of the building after the work; a demolished part has none.
      const geometry = partGeometry(survey)
      const shape = part.kind === 'room' ? geometry.room(part.id) : part.kind === 'wall' ? geometry.wall(part.id) : isItemPart(part.kind) ? geometry.item(part.id) : geometry.opening(part.id)
      return shape === null ? null : shape[name]
    }
    if (name === 'clear width') return partGeometry(survey).opening(part.id)?.clearWidth ?? null
    if (name === 'glazed') return part.kind === 'wall' ? partGeometry(survey).wall(part.id)?.glazed ?? null : partGeometry(survey).opening(part.id)?.glazed ?? null
    if (name === 'door state') return doorStateOf({ properties: part.facts })
    if (name === 'occupants') return occupantsOf(part)
    if (name === 'id') return part.id
    if (name === 'kind') return part.kind
    if (name === 'floor') return part.floor
    if (name === 'phase' || name === 'stage') return part.phase ?? null
    if (name === 'seats' || name === 'desks' || name === 'covers' || name === 'item zone') {
      const counted = seatingNow()
      if (isItemPart(part.kind)) {
        if (name === 'item zone') return counted.itemZones.get(part.id) ?? null
        return counted.byItem.get(part.id)?.[name] ?? 0
      }
      if (name === 'item zone') return null
      if (part.kind === 'floor') return counted.floors.get(part.id)?.[name] ?? 0
      return seatingOf(counted, part.id)?.[name] ?? 0
    }
    if (part.kind === 'floor') {
      const floor = floors.get(part.id)!
      if (name === 'name') return floor.name
      if (name === 'level') return floor.level
      if (name === 'height') return floor.height ?? null
      if (name === 'elevation' || name === 'height above ground' || name === 'freeboard') return floorLevels().get(part.id)?.[name] ?? null
      if (name === 'area') return areaOf(part)
      return null
    }
    if (part.kind === 'room') {
      const room = rooms.get(part.id)!
      if (name === 'name') return room.name
      // CNT-8: a zone is numbered by its room; a number it states is kept, not read.
      if (name === 'number') return part.zoneOf === undefined ? room.number ?? null : null
      if (name === 'use') return room.use ?? null
      if (name === 'room type') return room.roomType ?? null
      if (name === 'tenure') return room.tenure ?? null
      if (name === 'flat') return flatOf(room.id)?.id ?? null
      if (name === 'flat type') return flatOf(room.id)?.type ?? null
      if (name === 'repeat type') return planRepeats(survey, stated).typeOfRoom.get(room.id) ?? null
      if (name === 'area') return areaOf(part)
      if (name === 'height') {
        const slice = part.phase === 'demolished' ? planForFloor(beforeWork().plan, part.floor) : storey(part.floor)
        return roomHeight(slice, part.id).value
      }
      if (name === 'floor finish') return room.finishes?.floor ?? null
      if (name === 'wall finish') return room.finishes?.walls ?? null
      if (name === 'ceiling finish') return room.finishes?.ceiling ?? null
      if (name === 'skirting finish') return room.finishes?.skirting === false ? 'none' : room.finishes?.skirting ?? null
      if (name === 'band finishes') return [...new Set([...(room.finishes?.bands ?? []).map((band) => band.finish), ...(room.finishes?.faces ?? []).map((face) => face.finish)])]
      return null
    }
    if (part.kind === 'wall') {
      const wall = walls.get(part.id)!
      // Along a curved wall's curve (CNT-18).
      if (name === 'length') return wallLength(wall)
      if (name === 'thickness') return wall.thickness
      if (name === 'height') return wall.height
      if (name === 'wall kind') return wall.kind
      if (name === 'virtual') return wall.virtual === true
      if (name === 'rooms') return roomsBeside(wall.id, part.phase === 'demolished' ? beforeWork() : survey)
      return null
    }
    if (part.kind === 'site') {
      const thing = siteThings.get(part.id)!
      const figure = siteFigures.get(part.id)
      if (name === 'site kind') return thing.kind
      if (name === 'label') return figure?.label ?? thing.label ?? null
      if (name === 'length') return figure?.length ?? null
      if (name === 'area') return figure?.area ?? null
      if (name === 'bays') return thing.bays ?? null
      return null
    }
    if (part.kind === 'lot') {
      const lot = lots.get(part.id)!
      if (name === 'label') return lot.label ?? null
      if (name === 'status') return lot.status ?? null
      if (name === 'lot type') return lot.type ?? null
      if (name === 'view') return lot.view ?? null
      if (name === 'house plan') return lot.house?.plan ?? null
      const figures = lotOf(part.id)
      if (name === 'area') return figures === undefined || figures.crosses ? null : figures.area
      const house = figures?.house
      if (house === undefined || house === null || 'why' in house) return null
      if (name === 'storeys') return house.storeys
      if (name === 'bedrooms') return house.bedrooms
      if (name === 'house net') return house.net
      if (name === 'house gross internal') return house.grossInternal
      if (name === 'house footprint') return house.footprint
      if (name === 'lot coverage') return house.coverage
      return null
    }
    if (name === 'room') return roomStoodIn(part)?.id ?? null
    if (name === 'room name') return roomStoodIn(part)?.name ?? null
    if (name === 'room use') return roomStoodIn(part)?.use ?? null
    if (part.kind === 'bay') {
      const bay = bays.get(part.id)!
      if (name === 'number') return bay.number ?? null
      if (name === 'bay kind') return bayKindOf(bay)
      if (name === 'rooms') return roomStoodIn(part) === null ? [] : [roomStoodIn(part)!.id]
      if (name === 'width') return bay.width
      if (name === 'length') return bay.length
      if (name === 'turn') return bay.turn ?? 0
      return null
    }
    if (part.kind === 'column') {
      const column = columns.get(part.id)!
      if (name === 'column shape') return column.shape
      if (name === 'floors') return part.floors ?? [part.floor]
      if (name === 'rooms') return roomsOfColumn(column.id)
      if (name === 'label') return column.label ?? null
      if (name === 'width') return column.width
      if (name === 'depth') return columnDepth(column)
      if (name === 'height') return columnRise(plan, column)
      if (name === 'turn') return column.turn ?? 0
      return null
    }
    if (isItemPart(part.kind)) {
      const item = items.get(part.id)!
      if (name === 'item kind') return item.kind
      if (name === 'label') return item.label ?? null
      if (name === 'library') return item.library ?? null
      if (name === 'rooms') return roomStoodIn(part) === null ? [] : [roomStoodIn(part)!.id]
      if (name === 'width') return item.size[0]
      if (name === 'depth') return item.size[1]
      if (name === 'height') return item.height
      if (name === 'turn') return item.turn ?? 0
      if (name === 'clearance') return item.clearance ?? null
      return null
    }
    const opening = openings.get(part.id)!
    if (name === 'width') return opening.width
    if (name === 'height') return opening.height
    if (name === 'sill') return opening.sill
    if (name === 'wall') return opening.wall
    if (name === 'opening kind') return opening.kind ?? null
    if (name === 'opening type') {
      const id = opening.type === 'door' ? opening.doorType : opening.type === 'window' ? opening.windowType : undefined
      if (id === undefined) return null
      const named = opening.type === 'door' ? planDoorTypes(plan).get(id) : planWindowTypes(plan).get(id)
      return named?.name ?? id
    }
    if (name === 'side') return part.phase === 'demolished' ? null : sideOf(opening.id)
    if (name === 'rooms') return openingSides(part)
    if (name === 'from room' || name === 'into room') return doorWay(part)?.[name === 'from room' ? 'from' : 'into'] ?? null
    return null
  }

  // An opening's two sides: each room's id, else what lies there (`outside`).
  const openingSides = (part: Part): string[] => {
    const state = part.phase === 'demolished' ? beforeWork() : survey
    const sides = state.facts.openings.get(part.id)?.sides
    if (sides === undefined) return []
    return sides.map((side) => (typeof side === 'object' ? side.room : side))
  }
  // CMD-74: a door's two sides by the swing the plan states, as the schedule's handing reads it
  // (`handingInRooms`): the side its normal points at when it swings left, else the other. A door
  // that states no swing has no direction, and Grid does not guess one.
  const doorWay = (part: Part): { readonly from: string; readonly into: string } | null => {
    if (part.kind !== 'door') return null
    const swing = openings.get(part.id)?.swing
    const sides = openingSides(part)
    if (swing === undefined || sides.length !== 2) return null
    const [left, right] = sides as [string, string]
    return swing === 'left' ? { from: right, into: left } : { from: left, into: right }
  }
  // The room part a side names, on the door's own floor first; none past a face with no room.
  const roomParts = new Map(parts.filter((p) => p.kind === 'room').map((p) => [`${p.floor}\u0000${p.id}`, p] as const))
  const roomPartsById = new Map(parts.filter((p) => p.kind === 'room').map((p) => [p.id, p] as const))
  const roomPart = (id: string, floor: string): Part | null => roomParts.get(`${floor}\u0000${id}`) ?? roomPartsById.get(id) ?? null
  const throughValue = (part: Part, through: Through): Value => {
    const way = doorWay(part)
    if (way === null) return null
    const read = (side: 'from' | 'into'): Value => {
      const room = roomPart(way[side], part.floor)
      return room === null ? null : value(room, through.field)
    }
    if (through.side !== 'across') return read(through.side)
    const from = amountOf(read('from'))
    const into = amountOf(read('into'))
    if (from === null || into === null || from.unit !== into.unit) return null
    return into.amount - from.amount
  }

  const value = (part: Part, field: Field): Value => {
    if (field.from === 'yours') return factOf({ properties: part.facts }, field.name) ?? null
    if (!field.info.kinds.includes(part.kind)) return null
    const key = `${part.kind}\u0000${part.id}\u0000${field.info.name}`
    if (cache.has(key)) return cache.get(key)!
    const found = field.through === undefined ? gridValue(part, field.info.name) : throughValue(part, field.through)
    cache.set(key, found)
    return found
  }

  return {
    survey,
    parts,
    value,
    counting(part) {
      return part.kind === 'room' ? measured().left.get(roomKey(part.floor, part.id)) ?? null : null
    },
  }
}

/**
 * CMD-74: a value as an amount for a difference: a number, or text that is a number with a unit
 * after it (`"15 Pa"`), its unit kept so two amounts in different units are never taken apart.
 */
export function amountOf(value: Value): { readonly amount: number; readonly unit: string } | null {
  if (typeof value === 'number') return Number.isFinite(value) ? { amount: value, unit: '' } : null
  if (typeof value !== 'string') return null
  const read = /^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([^\d\s.+-][^\d]*)?$/.exec(value)
  if (read === null) return null
  return { amount: Number(read[1]), unit: fold(read[2] ?? '') }
}

// ---------------------------------------------------------------------------------------------
// What can be asked

/** The facts of the person's own the parts carry, by name, first met first. */
export function factInfos(asked: Asked, kinds?: readonly PartKind[]): FactInfo[] {
  const found = new Map<string, { name: string; kinds: Set<PartKind>; types: Set<string>; count: number; values: Map<string, number> }>()
  for (const part of asked.parts) {
    if (kinds !== undefined && !kinds.includes(part.kind)) continue
    for (const [name, value] of Object.entries(part.facts)) {
      const key = factKey(name)
      const entry = found.get(key) ?? { name, kinds: new Set<PartKind>(), types: new Set<string>(), count: 0, values: new Map<string, number>() }
      entry.kinds.add(part.kind)
      entry.types.add(typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'yes-no' : 'text')
      entry.count += 1
      if (typeof value !== 'number') entry.values.set(factText(value), (entry.values.get(factText(value)) ?? 0) + 1)
      found.set(key, entry)
    }
  }
  // VEW-80: a field that reads a fact of the same name does not hide it.
  const kept = new Set(Object.values(KEPT_FACTS).map(factKey))
  const grid = new Set(GRID_FIELDS.map((f) => factKey(f.name)).filter((key) => !kept.has(key)))
  return [...found.values()].map((entry) => ({
    name: entry.name,
    type: entry.types.size === 1 ? ([...entry.types][0] as FieldType) : 'mixed',
    unit: null,
    kinds: PART_KINDS.filter((kind) => entry.kinds.has(kind)),
    from: 'yours',
    about: 'A fact of your own, as the plan gives it.',
    count: entry.count,
    values: [...entry.values.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, FACT_VALUES_SHOWN).map(([value]) => value),
    shadowed: grid.has(factKey(entry.name)),
  }))
}

/** CNT-57: the fields a room is grouped by that Grid states, whose values grid_fields lists. */
export const ROOM_GROUP_FIELDS = ['room type', 'tenure', 'flat type'] as const

/**
 * CNT-57: the values the rooms state for each of `ROOM_GROUP_FIELDS`, most stated first, with how
 * many rooms state one; a zone is its room's, so it is left out. Only the fields a room states.
 */
export function roomGroupValues(asked: Asked): Map<string, { count: number; values: string[] }> {
  const out = new Map<string, { count: number; values: string[] }>()
  for (const name of ROOM_GROUP_FIELDS) {
    const field: Field = { from: 'grid', info: GRID_FIELDS.find((f) => f.name === name)! }
    const seen = new Map<string, number>()
    let count = 0
    for (const part of asked.parts) {
      if (part.kind !== 'room' || part.zoneOf !== undefined) continue
      const value = asked.value(part, field)
      if (typeof value !== 'string') continue
      count += 1
      seen.set(value, (seen.get(value) ?? 0) + 1)
    }
    if (count === 0) continue
    out.set(name, { count, values: [...seen.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, FACT_VALUES_SHOWN).map(([value]) => value) })
  }
  return out
}

/** Every name a question may use, for a refusal's nearest name. */
function knownNames(asked: Asked): string[] {
  return [...GRID_FIELDS.map((f) => f.name), ...factInfos(asked).map((f) => f.name)]
}

/** ARE-87: the words a person asks an opening's kind and type by; `type` alone is a room's. */
const OPENING_WORDS: Readonly<Record<string, string>> = {
  [factKey('door kind')]: 'opening kind',
  [factKey('window kind')]: 'opening kind',
  [factKey('door type')]: 'opening type',
  [factKey('window type')]: 'opening type',
}

/** The field an opening word names, unless a fact of the plan has that name. */
function openingWord(asked: Asked, wanted: string): string | null {
  const field = OPENING_WORDS[factKey(wanted)]
  return field === undefined || factInfos(asked).some((f) => factKey(f.name) === factKey(wanted)) ? null : field
}

/**
 * The field a question names: one Grid works out by its name, `properties.<name>` for a fact, or
 * a fact by its name. Unknown, it is refused with the nearest name the plan has, never the name sent.
 */
export function fieldOf(asked: Asked, name: string, argument: string): Field {
  const wanted = name.trim()
  const grid = GRID_FIELDS.find((f) => f.name === (openingWord(asked, wanted) ?? wanted.toLowerCase()) || factKey(f.name) === factKey(wanted))
  if (wanted.toLowerCase().startsWith('properties.')) return { from: 'yours', name: wanted.slice('properties.'.length) }
  if (grid !== undefined) return { from: 'grid', info: grid }
  const fact = factInfos(asked).find((f) => factKey(f.name) === factKey(wanted))
  if (fact !== undefined) return { from: 'yours', name: fact.name }
  const through = /^(from|into|across)\.(.+)$/i.exec(wanted)
  if (through !== null) return throughField(asked, through[1]!.toLowerCase() as ThroughSide, through[2]!, argument)
  // CNT-57: a room's group by the word a person uses (`type` for the room type), a fact's name first.
  const group = roomGroupField(wanted)
  // CMD-76: `type` on a plan where no room states a room type is the type Grid finds.
  if (group === 'room type' && factKey(wanted) !== factKey(group) && !statesRoomType(asked)) return { from: 'grid', info: GRID_FIELDS.find((f) => f.name === 'repeat type')! }
  if (group !== null) return { from: 'grid', info: GRID_FIELDS.find((f) => f.name === group)! }
  const near = likelyId(wanted, knownNames(asked))
  throw new QueryRefused(`${argument} names no field of the plan and no fact any part carries.${near === null ? '' : ` The nearest is ${JSON.stringify(near)}.`} grid_fields lists them.`)
}

/**
 * CMD-74: a room field or a fact read through a door (`from.pressure`, `into.area`,
 * `across.pressure`). What follows the dot is named as any field is; one a room does not have, a
 * field of coordinates, a second reading through, or a difference of what is not a number is refused.
 */
function throughField(asked: Asked, side: ThroughSide, name: string, argument: string): Field {
  const field = fieldOf(asked, name, argument)
  const shownName = JSON.stringify(fieldName(field))
  if (field.from === 'grid') {
    if (field.through !== undefined) throw new QueryRefused(`${argument} reads through a door twice: after ${THROUGH_SIDES.map((s) => `${s}.`).join(', ')} name one room field or fact.`)
    if (!field.info.kinds.includes('room')) throw new QueryRefused(`${argument} reads ${shownName} through a door, but a room has no such field: name a room field or fact, as grid_fields kind=room lists them.`)
    if (isGeometryField(field)) throw new QueryRefused(`${argument} reads ${shownName} through a door, which holds coordinates: ask for it of the rooms instead.`)
  }
  const type = fieldType(asked, field)
  if (side === 'across' && type !== 'number' && type !== 'mixed' && !(field.from === 'yours' && type === 'text')) {
    throw new QueryRefused(`${argument} takes a difference of ${shownName}, which holds ${type === 'list' ? 'a list' : type === 'yes-no' ? 'yes or no' : 'text'}: read it on each side with from. and into. instead.`)
  }
  const info: FieldInfo = {
    name: `${side}.${fieldName(field)}`,
    type: side === 'across' ? 'number' : type,
    unit: unitOf(field),
    kinds: THROUGH_KINDS,
    from: 'grid',
    about: side === 'across' ? 'The value of the room the door opens into less that of the room it opens from.' : `The value of the room the door opens ${side}.`,
  }
  return { from: 'grid', info, through: { side, field } }
}

/** CMD-74: one door's two sides by its direction, a room field or fact on each and the difference. */
export interface DoorAcross {
  /** The field or fact as the answer names it. */
  readonly field: string
  /** The room it opens from and that room's value; null for a door that states no swing. */
  readonly from: { readonly room: string; readonly value: Value } | null
  readonly into: { readonly room: string; readonly value: Value } | null
  /** Into less from; null when either is not a number, or they are in different units. */
  readonly difference: number | null
  /** The unit of a field Grid works out (`m`, `m²`); null for a fact of the person's own. */
  readonly unit: 'm' | 'm²' | null
}

/**
 * CMD-74: for the door schedule, each door's sides and a room field or fact read on both, by the
 * same fields grid_find reads (`from.<name>`, `into.<name>`, `across.<name>`). A field of text has
 * no difference, and is not refused for it here.
 */
export function doorsAcross(asked: Asked, name: string, argument: string): { readonly field: string; readonly doors: Map<string, DoorAcross> } {
  const fromField = fieldOf(asked, `from.${name}`, argument)
  const intoField = fieldOf(asked, `into.${name}`, argument)
  let acrossField: Field | null
  try {
    acrossField = fieldOf(asked, `across.${name}`, argument)
  } catch (error) {
    if (!(error instanceof QueryRefused)) throw error
    acrossField = null
  }
  const field = fieldName((fromField as { through: Through }).through.field)
  const fromRoom: Field = { from: 'grid', info: GRID_FIELDS.find((f) => f.name === 'from room')! }
  const intoRoom: Field = { from: 'grid', info: GRID_FIELDS.find((f) => f.name === 'into room')! }
  const out = new Map<string, DoorAcross>()
  for (const part of asked.parts) {
    if (part.kind !== 'door') continue
    const from = asked.value(part, fromRoom)
    const into = asked.value(part, intoRoom)
    const way = typeof from === 'string' && typeof into === 'string'
    const difference = acrossField === null ? null : asked.value(part, acrossField)
    out.set(part.id, {
      field,
      from: way ? { room: from, value: shown(asked.value(part, fromField)) } : null,
      into: way ? { room: into, value: shown(asked.value(part, intoField)) } : null,
      difference: typeof difference === 'number' ? (shown(difference) as number) : null,
      unit: unitOf(fromField),
    })
  }
  return { field, doors: out }
}

/** CMD-76: whether any room of the plan states a room type. */
function statesRoomType(asked: Asked): boolean {
  const field: Field = { from: 'grid', info: GRID_FIELDS.find((f) => f.name === 'room type')! }
  return asked.parts.some((part) => part.kind === 'room' && typeof asked.value(part, field) === 'string')
}

/** A field's name as an answer gives it: Grid's own, or the fact's as the plan names it. */
export function fieldName(field: Field): string {
  return field.from === 'grid' ? field.info.name : field.name
}

/** What a field holds, for a test or a sum: a number, text, yes or no, or a list. */
export function fieldType(asked: Asked, field: Field): FieldInfo['type'] {
  if (field.from === 'grid') return field.info.type
  return factInfos(asked).find((f) => factKey(f.name) === factKey(field.name))?.type ?? 'text'
}

// ---------------------------------------------------------------------------------------------
// Conditions

export type Test = 'missing' | 'set' | '=' | '!=' | '<' | '<=' | '>' | '>=' | 'contains'

export interface Condition {
  readonly field: Field
  readonly test: Test
  readonly value: string | null
}

/** The rule every answer of grid_find and grid_count states. */
export const QUERY_RULE =
  'A part with no value for a field meets only "is missing"; every other test needs a value. Text is matched whatever its capitals. Facts are the plan\'s own: Grid checks nothing against them.'

const TESTS = /^(.+?)\s*(!=|>=|<=|=|>|<)\s*(.+)$/

/** One condition, `<field> <test> [value]`, read; refused by its place in the list, never repeating it. */
export function readCondition(asked: Asked, text: string, place: string): Condition {
  const line = text.trim()
  const word = /^(.+?)\s+is\s+(missing|not set|set)$/i.exec(line)
  if (word !== null) {
    const test = word[2]!.toLowerCase() === 'set' ? 'set' : 'missing'
    return { field: fieldOf(asked, word[1]!, place), test, value: null }
  }
  const contains = /^(.+?)\s+contains\s+(.+)$/i.exec(line)
  if (contains !== null) {
    const field = fieldOf(asked, contains[1]!, place)
    if (isGeometryField(field)) throw new QueryRefused(geometryTests(field, place))
    return { field, test: 'contains', value: contains[2]!.trim() }
  }
  const compared = TESTS.exec(line)
  if (compared === null) {
    throw new QueryRefused(`${place} is not a condition Grid reads: write a field and a test, as "fire rating is missing", "department = Sales", "area >= 20" or "name contains office".`)
  }
  const field = fieldOf(asked, compared[1]!, place)
  const test = compared[2] as Test
  const type = fieldType(asked, field)
  if (isGeometryField(field)) throw new QueryRefused(geometryTests(field, place))
  // CMD-94: a date written the ISO way is compared as a date, whatever the field holds.
  if ((test === '<' || test === '<=' || test === '>' || test === '>=') && type !== 'number' && type !== 'mixed' && !(type === 'text' && isoMoment(compared[3]!) !== null)) {
    throw new QueryRefused(`${place} compares ${JSON.stringify(fieldName(field))} as a number, but it holds ${type === 'list' ? 'a list' : type === 'yes-no' ? 'yes or no' : 'text'}: use = or != instead.`)
  }
  return { field, test, value: compared[3]!.trim() }
}

/** VEW-80: a condition on coordinates, refused with the two tests that apply. */
function geometryTests(field: Field, place: string): string {
  return `${place} tests ${JSON.stringify(fieldName(field))}, which holds coordinates: only "is set" and "is missing" test it. Ask for it in fields instead.`
}

// CMD-30: in one form (NFC) on both sides, so a name written before with a combining accent is still found.
const fold = (text: string): string => text.normalize('NFC').trim().toLowerCase()

/** A number the person typed for a field: a length may carry its unit (`900 mm`, `3'`). */
function numberOf(field: Field, text: string): number | null {
  if (field.from === 'grid' && field.info.unit === 'm') {
    try {
      return readLength(text, 'point')
    } catch (error) {
      if (error instanceof LengthRefused) return null
      throw error
    }
  }
  const n = Number(text.replace(/\s*m²?$|\s*m2$/i, ''))
  return Number.isFinite(n) && text.trim() !== '' ? n : null
}

function yesNo(text: string): boolean | null {
  const word = fold(text)
  return word === 'yes' || word === 'true' ? true : word === 'no' || word === 'false' ? false : null
}

function equal(field: Field, value: Exclude<Value, null>, wanted: string): boolean {
  if (Array.isArray(value)) return (value as readonly unknown[]).some((item) => typeof item === 'string' && fold(item) === fold(wanted))
  if (typeof value === 'number') {
    const n = numberOf(field, wanted)
    if (n === null) return false
    return field.from === 'grid' && field.info.unit !== null ? Math.abs(value - n) <= tolerance('noLength') : value === n
  }
  if (typeof value === 'boolean') return yesNo(wanted) === value
  // CMD-94: two ISO dates are one when they name one moment.
  const [day, wantedDay] = [isoMoment(value as string), isoMoment(wanted)]
  if (day !== null && wantedDay !== null) return day === wantedDay
  return fold(value as string) === fold(wanted)
}

/** Whether a part meets one condition. */
export function meets(asked: Asked, part: Part, condition: Condition): boolean {
  const value = asked.value(part, condition.field)
  const missing = value === null || (Array.isArray(value) && value.length === 0)
  if (condition.test === 'missing') return missing
  if (condition.test === 'set') return !missing
  if (missing) return false
  const wanted = condition.value!
  switch (condition.test) {
    case '=':
      return equal(condition.field, value, wanted)
    case '!=':
      return !equal(condition.field, value, wanted)
    case 'contains': {
      const words = Array.isArray(value) ? (value as readonly string[]) : [typeof value === 'string' ? value : factText(value as number | boolean)]
      return words.some((word) => fold(word).includes(fold(wanted)))
    }
    default: {
      // CMD-94: a date given is compared with a date stated; a value that is no date does not meet it.
      const day = isoMoment(wanted)
      if (day !== null && typeof value === 'string') {
        const stated = isoMoment(value)
        return stated !== null && ordered(condition.test, stated, day)
      }
      if (typeof value !== 'number') return false
      const n = numberOf(condition.field, wanted)
      if (n === null) return false
      return ordered(condition.test, value, n)
    }
  }
}

function ordered(test: Test, value: number, wanted: number): boolean {
  if (test === '<') return value < wanted
  if (test === '<=') return value <= wanted
  if (test === '>') return value > wanted
  return value >= wanted
}

/** A number in a condition that cannot be read is refused before the parts are looked at. */
export function checkCondition(condition: Condition, place: string): void {
  if (condition.value === null) return
  const numeric = condition.test === '<' || condition.test === '<=' || condition.test === '>' || condition.test === '>='
  if (numeric && numberOf(condition.field, condition.value) === null && isoMoment(condition.value) === null) {
    const unit = condition.field.from === 'grid' && condition.field.info.unit === 'm' ? ', in metres or with its unit, as 0.9 or 900 mm' : ''
    throw new QueryRefused(`${place} compares with something that is not a number: give a number${unit}.`)
  }
}

// ---------------------------------------------------------------------------------------------
// Finding and counting

export interface Selection {
  readonly kinds?: readonly PartKind[]
  readonly floor?: string
  /** A room by id: the room, the walls beside it and the openings into it. */
  readonly room?: string
  readonly where?: readonly string[]
  readonly fields?: readonly Field[]
  /** ARE-75: every part, before and after the work, as a question about phases picks them. */
  readonly bothStates?: boolean
}

export function isPhaseField(field: Field): boolean {
  return field.from === 'grid' && (field.info.name === 'phase' || field.info.name === 'stage')
}

/** The parts a selection picks, in the parts' order. Phase questions include both states. */
export function select(asked: Asked, selection: Selection): Part[] {
  const conditions = (selection.where ?? []).map((text, i) => {
    const condition = readCondition(asked, text, `where item ${i + 1}`)
    checkCondition(condition, `where item ${i + 1}`)
    return condition
  })
  const includesDemolition = selection.bothStates === true || selection.fields?.some(isPhaseField) === true || conditions.some(({ field }) => isPhaseField(field))
  const rooms: Field = { from: 'grid', info: GRID_FIELDS.find((f) => f.name === 'rooms')! }
  return asked.parts.filter((part) => {
    if (!includesDemolition && part.phase === 'demolished') return false
    if (selection.kinds !== undefined && !selection.kinds.includes(part.kind)) return false
    // CMD-53: a column is on every floor it stands on.
    if (selection.floor !== undefined && !(part.floors ?? [part.floor]).includes(selection.floor)) return false
    if (selection.room !== undefined) {
      const inRoom = part.kind === 'room' ? part.id === selection.room : (asked.value(part, rooms) as readonly string[] | null)?.includes(selection.room) === true
      if (!inRoom) return false
    }
    return conditions.every((condition) => meets(asked, part, condition))
  })
}

/** A value as an answer's data gives it: a list as a list, a length to the millimetre. */
export function shown(value: Value): Value {
  if (typeof value === 'number') return Math.round(value * 10000) / 10000
  return value
}

/** VEW-80: whether a value is coordinates (a point, or rings of points) rather than a list of words. */
export function isCoordinates(value: Value): value is Point | readonly Ring[] {
  return Array.isArray(value) && value.length > 0 && typeof value[0] !== 'string'
}

/** A group's value as text, for the answer and the key: "not stated" for none. */
export function valueWords(value: Value): string {
  if (value === null) return 'not stated'
  if (isCoordinates(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  return String(value)
}

export interface Group {
  /** The value the parts share; null for the parts with none. */
  readonly value: Value
  readonly count: number
  /** Each field summed over the group's parts that have a value for it. */
  readonly sums: Readonly<Record<string, number>>
  /** How many of the group's parts have no value for each field summed. */
  readonly missing: Readonly<Record<string, number>>
  readonly ids: readonly string[]
}

/**
 * CNT-24: a number as it is printed, so equal sizes are one group. An area is printed to the
 * hundredth of a square metre (`areaReported`'s figure) and a length to the millimetre; any other
 * number keeps the four decimals `shown` gives.
 */
export function printedValue(field: Field | null, value: number, areaUnit: AreaUnit = 'm2'): number {
  const unit = field === null ? null : unitOf(field)
  // CNT-57: on a plan read in square feet an area prints, so groups, to the whole square foot.
  if (unit === 'm²' && areaUnit === 'ft2') return Math.round(Math.round(sqFt(value)) / sqFt(1) * 10000) / 10000
  const decimals = unit === 'm²' ? 2 : unit === 'm' ? 3 : 4
  const scale = 10 ** decimals
  // Round the digits that print, not the binary value: 13.495 prints as 13.50 whatever its error.
  const rounded = Math.round(Number((Math.abs(value) * scale).toPrecision(12))) / scale
  return value < 0 ? -rounded : rounded
}

/**
 * The parts grouped by one field's value, each group with its count, its sums and its ids, the
 * largest first and "not stated" last; one group of all of them when no field is given.
 */
export function groupParts(asked: Asked, parts: readonly Part[], by: Field | null, sums: readonly Field[], areaUnit: AreaUnit = 'm2'): Group[] {
  if (by !== null && isGeometryField(by)) throw new QueryRefused(`by names a field of coordinates (${JSON.stringify(fieldName(by))}): group by a field with one value per part, and ask for it in grid_find's fields.`)
  const groups = new Map<string, { value: Value; parts: Part[] }>()
  for (const part of parts) {
    const raw = by === null ? null : asked.value(part, by)
    const value = typeof raw === 'number' ? printedValue(by, raw, areaUnit) : raw
    if (Array.isArray(value)) throw new QueryRefused(`by names a field that holds a list (${JSON.stringify(fieldName(by!))}): group by a field with one value per part, or find by it with where.`)
    const key = value === null ? '\u0000none' : typeof value === 'string' ? `t:${fold(value)}` : `${typeof value}:${String(value)}`
    const group = groups.get(key) ?? { value, parts: [] }
    group.parts.push(part)
    groups.set(key, group)
  }
  const out = [...groups.values()].map((group): Group => {
    const total: Record<string, number> = {}
    const missing: Record<string, number> = {}
    for (const field of sums) {
      const name = fieldName(field)
      total[name] = 0
      missing[name] = 0
      for (const part of group.parts) {
        const value = asked.value(part, field)
        if (typeof value === 'number') total[name] += value
        else missing[name] += 1
      }
      total[name] = Math.round(total[name]! * 10000) / 10000
    }
    return { value: shown(group.value), count: group.parts.length, sums: total, missing, ids: group.parts.map((p) => p.id) }
  })
  return out.sort((a, b) => (a.value === null ? 1 : 0) - (b.value === null ? 1 : 0) || b.count - a.count || valueWords(a.value).localeCompare(valueWords(b.value)))
}

/** Checks that each field to sum holds numbers. */
export function checkSums(asked: Asked, fields: readonly Field[]): void {
  for (const field of fields) {
    const type = fieldType(asked, field)
    if (type !== 'number' && type !== 'mixed') throw new QueryRefused(`sum names ${JSON.stringify(fieldName(field))}, which holds ${type === 'list' ? 'a list' : type === 'yes-no' ? 'yes or no' : type === 'point' || type === 'polygon' ? 'coordinates' : 'text'}: only a field of numbers can be summed. Count the parts by it with by instead.`)
  }
}

/** The unit of a field's values, for a sum: Grid's own; none for a fact of the person's own. */
export function unitOf(field: Field): 'm' | 'm²' | null {
  return field.from === 'grid' ? field.info.unit : null
}
