/**
 * `grid_set` (CMD-42): any field of walls, rooms, floors, columns, stairs, ramps, bays and
 * structural grids set by id, each value checked by the plan schema. The change is `edit/set.ts`,
 * written through `writeChange` as every change is, so it answers with the receipt every edit
 * gives, and takes `based_on` and answers the plan's revision through the server (`revisions.ts`).
 */
import { roofOfWords, roofPartOfWords } from '@ongrid/floorplan/rooms'
import type { FloorPlan, Roof, RoofOver, RoofPart } from '@ongrid/floorplan/types/floorplan'
import { NAME_MAX } from '../command/planText'
import { heightsFromDatum } from '../edit/datumHeights'
import { SET_KINDS, setFields, type SetKind } from '../edit/set'
import { listSchema, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const SET_TOOL_NAME = 'grid_set'

/** The most fields one call sets, the most parts it names, and the longest value as JSON. */
const FIELDS_MAX = 20
const PARTS_MAX = 500
const VALUE_MAX = 50_000

/** The fields to set, by name, each value as the file holds it. */
function readSet(value: unknown): Record<string, unknown> {
  const record = value as Record<string, unknown>
  const names = Object.keys(record)
  if (names.length === 0) throw new ToolRefusal('set names no field: give at least one, or leave set out.')
  if (names.length > FIELDS_MAX) throw new ToolRefusal(`set takes at most ${FIELDS_MAX} fields in one call.`)
  for (const name of names) {
    if (name.length > NAME_MAX) throw new ToolRefusal(`A field's name in set is longer than ${NAME_MAX} characters.`)
    const text = JSON.stringify(record[name])
    if (text === undefined || record[name] === null) throw new ToolRefusal(`set gives ${name} no value: take a field out with unset.`)
    if (text.length > VALUE_MAX) throw new ToolRefusal(`The value of ${name} in set is longer than ${VALUE_MAX} characters as JSON.`)
  }
  return record
}

/** WRT-79: the roof the words of a roof line write, as the plan file holds it; null for none. */
function readRoof(value: unknown): Roof | null {
  const text = String(value).trim().replace(/^roof\s+/i, '')
  try {
    return roofOfWords(['roof', ...text.split(/[\s,]+/).filter((w) => w !== '').map((w) => w.toLowerCase())], 0)
  } catch (error) {
    if (error instanceof Error && error.name === 'RoomsStop') throw new ToolRefusal(`roof: ${error.message.replace(/^line 0: /, '')}`)
    throw error
  }
}

/** LVL-29: the canopy or brise-soleil the words of its rooms text line write. */
function readRoofPart(value: unknown): RoofPart {
  const words = String(value).trim().split(/[\s]+/).filter((w) => w !== '').map((w) => w.toLowerCase())
  try {
    return roofPartOfWords(words, 0)
  } catch (error) {
    if (error instanceof Error && error.name === 'RoomsStop') throw new ToolRefusal(`roofPart: ${error.message.replace(/^line 0: /, '')}`)
    throw error
  }
}

/**
 * LVL-31: what part of its floor a roof stands over, from its words: `open`, `rooms <id> ...`,
 * `outline x,y x,y x,y ...`, or `whole` (null: `over` is taken off, and the roof stands over the
 * whole floor).
 */
function readRoofOver(value: unknown): RoofOver | null {
  const [first, ...rest] = String(value).trim().split(/\s+/).filter((w) => w !== '')
  const word = (first ?? '').toLowerCase()
  if (word === 'whole' && rest.length === 0) return null
  if (word === 'open' && rest.length === 0) return 'open'
  if (word === 'rooms' && rest.length > 0) return { rooms: rest }
  if (word === 'outline' && rest.length >= 3) {
    const points = rest.map((pair) => pair.split(',').map(Number))
    if (points.every((p) => p.length === 2 && p.every(Number.isFinite))) return { outline: points as [number, number][] }
  }
  throw new ToolRefusal('roofOver: give open, rooms and their ids, outline and three or more x,y points, or whole.')
}

/** LVL-31: the one floor's roof standing over the part named, or over the whole floor again. */
function withOver(plan: FloorPlan, parts: readonly string[], roof: Roof | undefined, over: RoofOver | null): Roof {
  if (parts.length !== 1) throw new ToolRefusal('roofOver: name one floor in parts: a roof stands over part of one floor.')
  const on = roof ?? (plan.floors ?? []).find((f) => f.id === parts[0])?.roof
  if (on === undefined) throw new ToolRefusal(`roofOver: floor ${parts[0]} has no roof: give the roof too, such as roof mono-pitch pitch 15 eaves 2.4 high north.`)
  const next: Roof = { ...on }
  delete next.over
  return over === null ? next : { ...next, over }
}

/** WRT-79: one floor's roof lights and dormers, kept on the roof that takes its roof's place; LVL-29: its overhang and parts too; LVL-31: what it stands over; LVL-47: its vaults and towers. */
function keptOn(plan: FloorPlan, parts: readonly string[], roof: Roof | null): Roof | null {
  if (roof === null || parts.length !== 1) return roof
  const had = (plan.floors ?? []).find((f) => f.id === parts[0])?.roof
  return {
    ...roof,
    ...(had?.rooflights === undefined ? {} : { rooflights: had.rooflights }),
    ...(had?.dormers === undefined ? {} : { dormers: had.dormers }),
    ...(had?.parts === undefined ? {} : { parts: had.parts }),
    ...(had?.over === undefined ? {} : { over: had.over }),
    // LVL-47: and its domes, vaults and towers.
    ...(had?.vaults === undefined ? {} : { vaults: had.vaults }),
    ...(had?.towers === undefined ? {} : { towers: had.towers }),
  }
}

/** LVL-29: the one floor's roof with the part added, or put in place of the part with its id. */
function withPart(plan: FloorPlan, parts: readonly string[], roof: Roof | undefined, part: RoofPart): Roof {
  if (parts.length !== 1) throw new ToolRefusal('roofPart: name one floor in parts: a canopy or a brise-soleil stands out from one floor\'s walls.')
  const on = roof ?? (plan.floors ?? []).find((f) => f.id === parts[0])?.roof
  if (on === undefined) throw new ToolRefusal(`roofPart: floor ${parts[0]} has no roof to hold it: give the roof too, such as roof flat eaves 2.7.`)
  const others = (on.parts ?? []).filter((p) => p.id !== part.id)
  return { ...on, parts: [...others, part] }
}

const PART_DONE = objectSchema({ kind: STRING, id: STRING, set: { type: 'object' }, unset: listSchema(STRING) }, ['kind', 'id', 'set', 'unset'])

export const setTool: GridTool = {
  name: SET_TOOL_NAME,
  title: 'Set a field of parts by id',
  hint: 'change-plan',
  description:
    'Use this when the person asks for a follow-up no other change tool makes, on parts you can name by id: "raise the terrace 0.6 m" (a room\'s floorOffset), "the hall walls are 3.2 m high" (a wall\'s height), "the first floor stands at 3.4 m" (a floor\'s elevation), "curve this wall" (its arc), "the columns are 0.5 m" (a column\'s width), a floor\'s outline or roof (roof takes it in words: gable pitch 45 eaves 2.7 overhang 0.6; roofPart a canopy or a brise-soleil; roofOver the part of the floor it stands over), a floor\'s facadeParts (chimneys, fascias, sign bands, pilasters, stall risers, louvres), a room\'s height or ceiling. '
    + 'It sets fields of walls, rooms, floors, columns, stairs, ramps, bays, structural grids and flat types (kind=flatType, a type\'s keys) named in parts, every part taking the same values; set gives each field its whole value as the plan file holds it (lengths in metres, an object for arc, roof or ceiling), unset takes fields out. A field and its value are checked by the plan schema, and a change that would break the drawing is refused, with nothing written. It answers with what each field was and is now, and the area verdict; the plan JSON Schema (grid://schema/plan) lists every field. '
    + 'Do not use for what has its own tool: facts and room numbers (grid_set_facts), phases (grid_set_phase), a room\'s name, use, finishes or heating (grid_rename_room), a room\'s walls (grid_move_room_side, grid_split_room, grid_merge_rooms, grid_add_room), a wall\'s thickness (grid_change_wall) or its ends (grid_move_room_side), named types (grid_change_type), doors and windows (grid_change_opening), the plot, north and the site\'s things (grid_set_site, grid_change_site). It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    parts: {
      type: 'array',
      required: true,
      description: 'The parts to change, by id: walls, rooms, floors, columns, stairs, ramps, bays or structural grids, as grid_find lists them.',
      examples: [['terrace'], ['w-hall-n', 'w-hall-s'], ['first']],
      items: { id: true },
      minItems: 1,
      maxItems: PARTS_MAX,
    },
    kind: { type: 'string', enum: SET_KINDS, description: 'Which kind of part the ids name, when one id is used by two kinds (a room and a floor both called "office").', examples: ['room', 'floor'] },
    set: {
      type: 'object',
      description: 'Fields to set on every part named, by the plan file\'s field names, each with its whole new value: a number in metres, text, true or false, a list or an object.',
      examples: [{ floorOffset: 0.6 }, { height: 3.2 }, { elevation: 3.4 }, { arc: { centre: [5, 0], sweep: 90 } }],
      schema: { type: 'object', properties: {}, additionalProperties: true, maxProperties: FIELDS_MAX },
      read: (value) => readSet(value),
    },
    unset: {
      type: 'array',
      description: 'Fields to take out of every part named, so Grid reads them as unstated: a wall\'s height then comes from its floor.',
      examples: [['floorOffset'], ['height']],
      items: { maxLength: NAME_MAX },
      minItems: 1,
      maxItems: FIELDS_MAX,
    },
    roof: {
      type: 'string',
      description:
        'For floors: the roof over them in the words of a rooms text roof line, <flat|gable|hip|mono-pitch> [pitch <degrees> | ridge <m>] eaves <m> [ridge runs east-west|north-south] [high <north|east|south|west>], heights in metres above the floor\'s level to the roof\'s underside; none takes it off. With one floor named, its roof lights and dormers stay on the new roof.',
      examples: ['gable pitch 45 eaves 2.7', 'mono-pitch pitch 10 eaves 2.4 high north', 'flat eaves 3', 'hip pitch 30 eaves 2.7 overhang 0.6'],
      maxLength: NAME_MAX,
    },
    roofPart: {
      type: 'string',
      description:
        'For one floor: a canopy or a brise-soleil on its roof, in the words of a rooms text line, canopy|brise-soleil <id> <north|east|south|west> depth <m> height <m> [width <m>] [at x,y] [blades <n>]: depth out from the walls on that side, height above the floor\'s level to its underside. It is added to the roof, or takes the place of the part with its id.',
      examples: ['canopy entrance south depth 1.2 height 2.4 width 3', 'brise-soleil shade west depth 0.8 height 2.6 blades 6'],
      maxLength: NAME_MAX,
    },
    roofOver: {
      type: 'string',
      description:
        'For one floor: the part of it its roof stands over, so a roof over an extension does not span the house: open, the part with no floor above; rooms <id> ..., those rooms and their walls; or outline x,y x,y x,y, that outline; whole stands it over the whole floor again. The roof\'s eaves run round that part, and only its walls and rooms are cut to it.',
      examples: ['open', 'rooms kitchen utility', 'outline 0,8 6,8 6,12 0,12', 'whole'],
      maxLength: NAME_MAX,
    },
    from: {
      type: 'string',
      enum: ['floor', 'datum'],
      description: 'Roof and room heights from the floor\'s level (default) or from the plan\'s datum 0.',
      examples: ['datum'],
    },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), parts: listSchema(PART_DONE) } },
  run(args, context) {
    const roofGiven = args['roof'] !== undefined
    const set = args['set'] as Record<string, unknown> | undefined
    if (roofGiven && set !== undefined && Object.hasOwn(set, 'roof')) throw new ToolRefusal('Give the roof once: in roof, as words, or in set, as the plan file holds it.')
    const words = roofGiven ? readRoof(args['roof']) : undefined
    const part = args['roofPart'] === undefined ? undefined : readRoofPart(args['roofPart'])
    if (part !== undefined && ((set !== undefined && Object.hasOwn(set, 'roof')) || words === null)) throw new ToolRefusal('roofPart: give it with roof as words, or alone, never with a roof taken off or set as the plan file holds it.')
    const overGiven = args['roofOver'] !== undefined
    const over = overGiven ? readRoofOver(args['roofOver']) : undefined
    if (overGiven && ((set !== undefined && Object.hasOwn(set, 'roof')) || words === null)) throw new ToolRefusal('roofOver: give it with roof as words, or alone, never with a roof taken off or set as the plan file holds it.')
    const fromDatum = args['from'] === 'datum'
    return writeChange(context, args, (survey, _problemsOf, stated) => {
      const parts = args['parts'] as string[]
      // LVL-51: heights given from the datum are lowered by their floor's level before anything else reads them.
      const datum = fromDatum
        ? heightsFromDatum(survey.plan, {
            parts,
            ...(args['kind'] === undefined ? {} : { kind: args['kind'] as string }),
            ...(words === undefined ? {} : { roof: words }),
            ...(part === undefined ? {} : { roofPart: part }),
            ...(set === undefined ? {} : { set }),
          })
        : undefined
      const kept = words === undefined ? undefined : keptOn(stated, parts, datum?.roof !== undefined ? datum.roof : words)
      const withParts = (datum?.roofPart ?? part) === undefined ? kept : withPart(stated, parts, kept ?? undefined, (datum?.roofPart ?? part)!)
      const roof = over === undefined ? withParts : withOver(stated, parts, withParts ?? undefined, over)
      const unset = [...((args['unset'] as string[] | undefined) ?? []), ...(roofGiven && roof === null ? ['roof'] : [])]
      const fields = { ...(datum?.set ?? set ?? {}), ...(roof === undefined || roof === null ? {} : { roof }) }
      const patch = setFields(stated, {
        parts,
        ...(args['kind'] === undefined ? (roofGiven || part !== undefined || overGiven ? { kind: 'floor' as SetKind } : {}) : { kind: args['kind'] as SetKind }),
        ...(Object.keys(fields).length === 0 ? {} : { set: fields }),
        ...(unset.length === 0 ? {} : { unset }),
      })
      return datum === undefined || datum.lines.length === 0 ? patch : { ...patch, said: [...datum.lines, ...patch.said] }
    })
  },
}
