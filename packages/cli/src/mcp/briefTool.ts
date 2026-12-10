/**
 * `grid_write_brief` (BRF-1, lab AA-11): the agent writes what the person asked for, in one
 * call, before the first room: room areas and counts, inside sizes, the footprint, rooms that
 * must or must not touch, and the person's own figures, each with a level, the person's words
 * beside it and whether it was given or assumed, and what is still open. It writes only the
 * brief beside the plan (`brief/brief.ts`), never the plan. After that, every change to the plan
 * answers with each line met or missed (`brief/lines.ts`). CMD-57: a write over a brief kept, whole
 * or one wish at a time, says what it replaced, weakened and removed, and gives the old brief back.
 */
import { ROOM_USES } from '@ongrid/floorplan/types/floorplan'
import { BAY_KINDS_STATED } from '@ongrid/floorplan/types/floorplan'
import { BriefRefused, GROSS_TOLERANCE_MAX, ITEMS_MAX, OCCUPANTS_MAX, REACH_MAX, SEATING_MAX, SEATING_WHATS, FIGURE_NAMES, FIGURES, FIGURES_HEADING, FOOTPRINT_BOUNDS, FOOTPRINT_MEASURES, HEIGHT_DATUMS, DATUM_LEVEL_TOP, RATIO_MEASURES, SCOPED_FIGURES, type FigureName, LEVELS, changeBrief, briefJson, parseBriefLines, QUOTE_MAX, briefFileOf, readBrief, SOURCES, writeBrief, type Brief, type BriefChange, type BriefParts, type RefusedLine } from '../brief/brief'
import { PLACE_ORDERS, PLACE_SIDES } from '../brief/relative'
import { briefLines, briefText, MAT } from '../brief/lines'
import { MIX_BEDROOMS_MAX, MIX_HOMES_MAX } from '../brief/mix'
import { HOME_KINDS } from '../quantities/homeCount'
import { DOOR_MEASURES } from '../quantities/doorWidth'
import { PEOPLE_SCHEMA } from './lettableArgs'
import { briefChangeData, briefChangeText, compareBriefs, lessCount } from '../versions/briefs'
import { historySay } from '../versions/words'

/** What each figure's value is, in the tool's schema. */
const VALUE_SAYS: Readonly<Record<FigureName, string>> = {
  door_width: 'The smallest size, metres.',
  corridor_width: 'The smallest size, metres.',
  turning_circle: 'The smallest size, metres.',
  step: 'The highest step at a door, metres: 0 for none.',
  ceiling_height: 'The smallest size, metres.',
  clear_height: 'The smallest clear height, metres, from a room\'s floor to the lowest beam, services zone or ceiling over it.',
  plot_coverage: 'The most of the plot the building may cover, seen from above, as a percentage (40 for 40%).',
  floor_area_ratio: 'The most gross floor area, every floor at or above the ground floor, over the plot area (1.2).',
  building_height: 'The highest the building may stand, metres from the ground to the top of its roof.',
  bays: 'The fewest parking bays the plan draws, as grid_takeoff counts them: in all, or on the floor or of the kind named.',
  parking_per_home: 'The fewest parking spaces per home, the spaces the floors state over the homes they state: 0 for none.',
  seats: 'The fewest seats in the whole plan, counted from the furniture as grid_measure what=seats counts them.',
  desks: 'The fewest desks in the whole plan.',
  covers: 'The fewest covers, seats at a table, in the whole plan.',
  efficiency: 'The least efficiency of the whole plan, lettable over gross internal, as a percentage (80 for 80%).',
  homes: 'The fewest homes, as grid_schedule of=homes counts them (flats, and the houses and townhouses no flat holds), with the homes massing floors state.',
  storeys: 'Exactly how many storeys: the floors at or above the ground floor.',
  bed_side_clear: 'The least clear floor at each side of every bed, metres, square out over its whole length.',
  bed_foot_clear: 'The least clear floor at the foot of every bed, metres, square out over its whole width.',
  // ARE-119
  window_sill: 'The highest window sill above its floor, metres: 0 for windows down to the floor.',
  // CMD-130
  gross_area: 'The least gross area of each flat, m², as quoted where the plan will be built (in China its building area).',
  lift_car: 'The least inside width of every lift car, metres, across its door; depth beside it.',
  // ARE-122
  plan_gross_area: 'About this gross area of the whole plan, m², the person\'s own total ("112 m² in all"), not each flat\'s (gross_area): its line says where the drawn floor goes beyond the rooms.',
}
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { loadPlan } from '../command/plan'
import { NAME_MAX } from '../command/planText'
import { PathRefused } from '../fs/projectFiles'
import { asRefusal, BOOLEAN, listSchema, NULLABLE_STRING, objectSchema, PLAN_ARG, planFileOf, projectOf, STRING, ToolRefusal, type GridTool } from './toolkit'

export const BRIEF_TOOL_NAME = 'grid_write_brief'

const SAID = {
  level: { type: 'string', enum: LEVELS, description: 'must, should, or avoid: a wish for the drawing not to hold it.' },
  source: { type: 'string', enum: SOURCES, description: 'given: the person said it, and quote keeps their words; assumed: you assumed it, for the person to confirm.' },
  quote: { type: 'string', maxLength: QUOTE_MAX, description: 'The person\'s own words for this wish, as they said them.' },
  document: { type: 'string', maxLength: 120, description: 'A given wish that came from a document the person handed over (a listing, a brochure, a survey): its name. Stands in for quote, and is never for an assumed wish.' },
  drawn_otherwise: { type: 'string', maxLength: QUOTE_MAX, description: 'Why the drawing differs from what the person or their document gave, in your words.' },
} as const

const NAME = { type: 'string', maxLength: NAME_MAX } as const
const SIZE = { type: 'number', exclusiveMinimum: 0 } as const
// ARE-69: a fact of the person's own a wish or a figure is for.
const FACT = {
  type: 'object',
  properties: { name: { ...NAME, description: 'The fact\'s name, as the rooms carry it in properties (department).' }, value: { type: ['string', 'number', 'boolean'], description: 'Its value (Surgery); left out, any.' } },
  required: ['name'],
  additionalProperties: false,
} as const
const ROUTES = {
  type: 'array',
  maxItems: 500,
  items: { type: 'object', properties: { from: { ...NAME, description: 'A room, by name or id; left out, the entrance.' }, to: { ...NAME, description: 'A room, by name or id.' } }, required: ['to'], additionalProperties: false },
  description: 'The ways the figure is for: the doors and rooms on the way with fewest rooms between, on one floor.',
} as const

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    rooms: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: {
          name: { ...NAME, description: 'One room, by the name it will have in the plan.' },
          use: { type: 'string', maxLength: 64, description: `Or the rooms of a use, with count for how many: one of ${ROOM_USES.join(', ')}, or a word that plainly means one in the person's language (cocina), kept as that use.` },
          count: { type: 'integer', minimum: 0, maximum: 1000, description: 'Exactly how many rooms of that name or use.' },
          count_at_least: { type: 'integer', minimum: 0, maximum: 1000, description: 'At least this many rooms of that name or use ("at least 4 toilet rooms"): a count, never at_least.' },
          count_at_most: { type: 'integer', minimum: 0, maximum: 1000, description: 'At most this many rooms of that name or use.' },
          area: { ...SIZE, description: 'About this net area, m².' },
          at_least: { ...SIZE, description: 'A net area of at least this, m². Square metres only: for how many rooms use count_at_least.' },
          at_most: { ...SIZE, description: 'A net area of at most this, m². Square metres only: for how many rooms use count_at_most.' },
          inside: { type: 'array', items: SIZE, minItems: 2, maxItems: 2, description: 'About this inside size, metres, either way round.' },
          // ARE-69: the rooms' area together, their floor and fact, the rooms inside each, a diameter.
          total_area: { ...SIZE, description: 'About this net area of all the rooms of the name or use together, m² ("about 30,000 m² of offices"): one line, not one per room.' },
          total_at_least: { ...SIZE, description: 'At least this net area of the rooms together, m².' },
          total_at_most: { ...SIZE, description: 'At most this net area of the rooms together, m².' },
          floor: { ...NAME, description: 'Only the rooms on this floor, by id or name: a wish per floor.' },
          fact: { ...FACT, description: 'Only the rooms carrying this fact of the person\'s own: a wish per department.' },
          with_inner: { type: 'boolean', description: 'true to measure each room with the rooms whose only way in is through it (its en-suite, a wardrobe).' },
          diameter: { ...SIZE, description: 'About this diameter, metres: the widest circle the room holds, for a round room or courtyard.' },
          // ARE-119: fixtures per room, a door to a named room, and the people each room is for.
          items: {
            type: 'array',
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                kind: { type: 'string', maxLength: 64, description: 'A kind of fixture (toilet, basin, shower) or a plain word for one (WC).' },
                count: { type: 'integer', minimum: 0, maximum: ITEMS_MAX, description: 'Exactly this many in each room.' },
                at_least: { type: 'integer', minimum: 0, maximum: ITEMS_MAX, description: 'At least this many in each room.' },
                at_most: { type: 'integer', minimum: 0, maximum: ITEMS_MAX, description: 'At most this many in each room.' },
                per_occupants: { type: 'integer', minimum: 1, maximum: OCCUPANTS_MAX, description: 'Or one in the whole plan per this many of the people the rooms are for ("a WC per 10 children": 10); needs occupants.' },
              },
              required: ['kind'],
              additionalProperties: false,
            },
            description: 'The fixtures each room holds, counted where the middle of each stands (with the rooms inside it when with_inner).',
          },
          door_to: { ...NAME, description: 'A room, by name or id, each room has a door straight into: "a garden door from every group room".' },
          occupants: { type: 'integer', minimum: 1, maximum: OCCUPANTS_MAX, description: 'How many people each room is for (20 children).' },
          area_per_occupant: { ...SIZE, description: 'At least this net area per person in each room, m²; needs occupants.' },
          // ARE-67: the furniture's seats, desks and covers in the rooms the wish means, together.
          ...Object.fromEntries(SEATING_WHATS.flatMap((what) => {
            const of = what === 'covers' ? 'covers (seats at a table)' : what
            return [
              [what, { type: 'integer', minimum: 0, maximum: SEATING_MAX, description: `Exactly this many ${of} in the room, or in all the rooms of the name or use together, counted from the furniture.` }],
              [`${what}_at_least`, { type: 'integer', minimum: 0, maximum: SEATING_MAX, description: `At least this many ${of} ("a cafe for 24": ${what}_at_least 24).` }],
              [`${what}_at_most`, { type: 'integer', minimum: 0, maximum: SEATING_MAX, description: `At most this many ${of}.` }],
            ]
          })),
          ...SAID,
        },
        required: ['level', 'source'],
        additionalProperties: false,
      },
    },
    footprint: {
      type: 'object',
      properties: {
        width: { ...SIZE, description: 'Outside size one way, metres.' },
        depth: { ...SIZE, description: 'Outside size the other way, metres.' },
        area: { ...SIZE, description: 'The ground floor\'s gross external area, m², or with measure inside its gross internal area.' },
        measure: { type: 'string', enum: FOOTPRINT_MEASURES, description: 'outside (to the outside face of the walls) or inside (inside the outside walls). Left out, outside.' },
        bound: { type: 'string', enum: FOOTPRINT_BOUNDS, description: 'Whether the figures are about (the default), at_most or at_least what is given; a plan within an at_most is met.' },
        level: { type: 'string', enum: ['must', 'should'] },
        source: SAID.source,
        quote: SAID.quote,
        document: SAID.document,
        drawn_otherwise: SAID.drawn_otherwise,
      },
      required: ['level', 'source'],
      additionalProperties: false,
    },
    touch: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: { rooms: { type: 'array', items: NAME, minItems: 2, maxItems: 2, description: 'Two rooms\' names.' }, ...SAID },
        required: ['rooms', 'level', 'source'],
        additionalProperties: false,
      },
    },
    // ARE-106: two openings in line (must, should) or kept out of line (avoid), as grid_measure what=sightline measures it.
    in_line: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: { openings: { type: 'array', items: NAME, minItems: 2, maxItems: 2, description: 'Two doors, windows or openings, by id: in line when some of the second is seen straight through the first.' }, ...SAID },
        required: ['openings', 'level', 'source'],
        additionalProperties: false,
      },
    },
    // CMD-119: one room's order and side from the way in, and its size beside others.
    place: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: {
          room: { ...NAME, description: 'One room\'s name.' },
          order: { type: 'string', enum: PLACE_ORDERS, description: 'first: the nearest walk from the way in; last: at the end, the farthest.' },
          side: { anyOf: [{ type: 'string', enum: PLACE_SIDES }, { type: 'array', items: { type: 'string', enum: PLACE_SIDES }, minItems: 1, maxItems: 2 }], description: 'As you come in: left or right of the line in, and the front or back half.' },
          ...SAID,
        },
        required: ['room', 'level', 'source'],
        additionalProperties: false,
      },
    },
    size_order: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: {
          room: { ...NAME, description: 'One room\'s name.' },
          largest: { type: 'boolean', const: true },
          smallest: { type: 'boolean', const: true },
          larger_than: { ...NAME, description: 'Another room\'s name.' },
          smaller_than: { ...NAME, description: 'Another room\'s name.' },
          among: { ...NAME, description: 'With largest or smallest: the rooms of this use or name, not its home\'s.' },
          ...SAID,
        },
        required: ['room', 'level', 'source'],
        additionalProperties: false,
      },
    },
    figures: {
      type: 'object',
      description: FIGURES_HEADING,
      properties: Object.fromEntries(FIGURE_NAMES.map((figure) => [figure, {
        type: 'object',
        properties: {
          value: { type: 'number', minimum: FIGURES[figure].least, maximum: FIGURES[figure].top, description: VALUE_SAYS[figure] },
          ...(SCOPED_FIGURES.includes(figure) ? {
            rooms: { type: 'array', items: NAME, maxItems: 500, description: 'The rooms it is for, by name; a door is for them when it opens into one. Every room when no scope is given.' },
            uses: { type: 'array', items: { type: 'string', maxLength: 64 }, maxItems: 100, description: 'The rooms of these uses.' },
            fact: { ...FACT, description: 'The rooms carrying this fact of the person\'s own.' },
            routes: ROUTES,
          } : {}),
          ...(figure === 'bays' ? {
            floor: { type: 'string', maxLength: 200, description: 'Only the bays on this floor, by id or name. Every floor when left out.' },
            kind: { type: 'string', enum: [...BAY_KINDS_STATED], description: 'Only the bays of this kind (standard when a bay states none). Every kind when left out.' },
          } : {}),
          ...(figure === 'door_width' ? { measure: { type: 'string', enum: DOOR_MEASURES, description: 'The width the figure is for: clear (what the open door leaves, leaf by leaf), leaf (the leaf it opens by) or hole (the hole in the wall). Left out, clear.' } } : {}),
          // ARE-100: what a height limit is measured from.
          ...(figure === 'building_height' ? { datum: {
            type: 'object',
            description: 'What the height is measured from, kept apart from the site\'s ground: ground (each building\'s own ground, as when left out), level (a level you state), road (the road crown, at a level you state) or grade (the average of the finished ground round each building, as the plan states it). A level is metres from the plan\'s 0, the ground floor\'s floor level. Every building is measured against the limit on its own.',
            properties: { from: { type: 'string', enum: HEIGHT_DATUMS }, level: { type: 'number', minimum: -DATUM_LEVEL_TOP, maximum: DATUM_LEVEL_TOP } },
            required: ['from'],
            additionalProperties: false,
          } } : {}),
          ...(figure === 'gross_area' ? { shared_coefficient: { type: 'number', minimum: 0, maximum: 1, description: 'The person\'s shared-area coefficient, each flat\'s share of the common parts over its unit floor area (0.25). Left out, the common parts as drawn.' } } : {}),
          // LVL-41: a lift car's depth, and its car door when the person gives one.
          ...(figure === 'lift_car' ? {
            depth: { ...SIZE, maximum: FIGURES[figure].top, description: 'The least inside depth of the car, metres.' },
            door: { ...SIZE, maximum: FIGURES[figure].top, description: 'The least clear width of its car door, metres; left out, door_width is used.' },
          } : {}),
          ...(figure === 'floor_area_ratio' ? { measure: { type: 'string', enum: RATIO_MEASURES, description: 'The gross measure the ratio is set by. Left out, the usual one for the plan\'s place, else gross external, said as assumed.' } } : {}),
          // ARE-122: the gross measure a total is set by, and how far from it is met.
          ...(figure === 'plan_gross_area' ? {
            measure: { type: 'string', enum: RATIO_MEASURES, description: 'gross_internal or gross_external. Left out, the usual one for the plan\'s place, else gross internal, said as assumed.' },
            tolerance: { type: 'number', exclusiveMinimum: 0, maximum: GROSS_TOLERANCE_MAX, description: 'Met within this percentage of value; left out, 5.' },
          } : {}),
          level: { type: 'string', enum: ['must', 'should'] },
          source: SAID.source,
          quote: SAID.quote,
          document: SAID.document,
          drawn_otherwise: SAID.drawn_otherwise,
        },
        required: ['value', 'level', 'source'],
        additionalProperties: false,
      }])),
      additionalProperties: false,
    },
    // ARE-98: rooms within a walk of the nearest of others, or of the nearest way out.
    reach: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: {
          from: { ...NAME, description: 'The rooms it is for: a room\'s name, or a use such as bedroom for every room of it.' },
          to: { ...NAME, description: 'What each is walked to, the nearest of them: a room\'s name, a use such as staff-base or stair, or outside for the nearest way out.' },
          within: { type: 'number', exclusiveMinimum: 0, maximum: REACH_MAX, description: 'The longest walk, metres, walked as grid_measure what=route walks it.' },
          level: { type: 'string', enum: ['must', 'should'] },
          source: SAID.source,
          quote: SAID.quote,
          document: SAID.document,
          drawn_otherwise: SAID.drawn_otherwise,
        },
        required: ['from', 'to', 'within', 'level', 'source'],
        additionalProperties: false,
      },
    },
    // CMD-129: the target mix of homes, as grid_schedule of=homes counts them.
    mix: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: {
          bedrooms: { type: 'integer', minimum: 0, maximum: MIX_BEDROOMS_MAX, description: 'The layout: homes with this many bedrooms, 0 for studios.' },
          kind: { type: 'string', enum: HOME_KINDS, description: 'Only homes of this kind, as grid_schedule of=homes reads it from the drawing.' },
          homes: { type: 'integer', minimum: 0, maximum: MIX_HOMES_MAX, description: 'How many, exactly. Give homes or share.' },
          share: { type: 'number', exclusiveMinimum: 0, maximum: 100, description: 'The percentage of all the homes; met by that share rounded either way.' },
          level: { type: 'string', enum: ['must', 'should'] },
          source: SAID.source,
          quote: SAID.quote,
          document: SAID.document,
          drawn_otherwise: SAID.drawn_otherwise,
        },
        required: ['level', 'source'],
        additionalProperties: false,
      },
    },
    // ARE-68: who the building is for, for the area per person in grid_areas and grid_compare.
    people: PEOPLE_SCHEMA,
    // SHT-66: false when the person wants no renders: no 3D still or view on any sheet.
    renders: { type: 'boolean', description: 'false when the person wants no renders: no 3D still or view on any sheet. True or left out, the sheets carry them.' },
    open: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: { quote: SAID.quote, about: { type: 'string', maxLength: QUOTE_MAX, description: 'What is still to ask, in your words.' } },
        required: ['quote'],
        additionalProperties: false,
      },
    },
  },
  additionalProperties: false,
}

const EXAMPLE = {
  rooms: [
    { name: 'Bathroom 1', area: 4.5, level: 'must', source: 'given', quote: 'a small bathroom, 4.5 square metres' },
    { use: 'bedroom', count: 3, level: 'must', source: 'given', quote: 'three bedrooms' },
    { name: 'Kitchen', inside: [3, 4], level: 'should', source: 'assumed' },
    { name: 'Dining', seats_at_least: 8, level: 'should', source: 'given', quote: 'a table for eight' },
  ],
  footprint: { width: 10, depth: 12, level: 'should', source: 'given', quote: 'the plot takes about 10 by 12' },
  touch: [{ rooms: ['Kitchen', 'Bathroom 1'], level: 'avoid', source: 'given', quote: 'not the bathroom next to the kitchen' }],
  figures: { door_width: { value: 0.8, level: 'must', source: 'given', quote: 'my chair needs 80 cm doors' } },
  open: [{ quote: 'somewhere to work from home', about: 'its size, and which room' }],
}

const REFUSED = objectSchema({ where: STRING, problem: STRING, line: STRING })

const LINE = objectSchema({
  state: { type: 'string', enum: ['met', 'missed', 'open', 'differs'] },
  wish: STRING,
  level: NULLABLE_STRING,
  source: NULLABLE_STRING,
  quote: NULLABLE_STRING,
  document: NULLABLE_STRING,
  drawnOtherwise: NULLABLE_STRING,
  asked: NULLABLE_STRING,
  drawn: NULLABLE_STRING,
  unit: NULLABLE_STRING,
  parts: listSchema(objectSchema({ kind: STRING, id: STRING })),
  text: STRING,
  where: NULLABLE_STRING,
})

/** The brief's lines in an answer's data, on every change to the plan (BRF-1). */
export const BRIEF_OUTPUT = {
  type: 'object',
  properties: { file: NULLABLE_STRING, problem: NULLABLE_STRING, lines: listSchema(LINE) },
  required: ['file', 'problem', 'lines'],
}

/**
 * The plan as it is, or null when there is none yet: a brief is written before the first room.
 * A plan that is there and that Grid refuses is refused here, as by every tool, and nothing is
 * written.
 */
function planNow(project: ReturnType<typeof projectOf>, file: string): FloorPlan | null {
  return project.exists(file) ? loadPlan(project, file).plan : null
}

/** ARE-52: the lines left out, each with why and the line as sent, for the agent to mend and send again. */
function refusedText(refused: readonly RefusedLine[]): string[] {
  if (refused.length === 0) return []
  return [
    `${refused.length === 1 ? '1 line was' : `${refused.length} lines were`} left out and not written; mend ${refused.length === 1 ? 'it' : 'them'} and send the whole brief again with replace: true:`,
    ...refused.map((line) => `- ${line.where}: ${line.problem}. As sent: ${line.line}`),
  ]
}

/** CMD-57: a brief as this tool's brief takes it, so it can be passed back: the file's form without its version and heading. */
function briefArg(brief: Brief): Record<string, unknown> {
  const json = briefJson(brief)
  delete json['version']
  const figures = json['figures'] as Record<string, unknown> | undefined
  if (figures !== undefined) delete figures['heading']
  return json
}

export const writeBriefTool: GridTool = {
  name: BRIEF_TOOL_NAME,
  title: 'Write the brief',
  hint: 'write-file',
  description:
    'Use this when the person says what they want, before you draw the first room: in one call, write the brief from their words, each wish with its level (must, should, avoid), its source (given, with the person\'s words in quote, or assumed, for them to confirm), and what is still open. '
    + 'It holds room areas (m²) and counts, inside sizes and the footprint in metres, rooms that must touch or must not (avoid), a target mix of homes (mix: 30% 2-bed, 12 townhouses, by layout and kind, as grid_schedule of=homes counts them), rooms within a walk of the nearest of others or of the way out (reach: every bedroom within 25 m walk of a staff base, measured after every change as grid_measure what=route walks it, said as the person\'s figure), two openings in line or kept out of line (in_line, avoid: "the front door not straight onto the balcony door", as grid_measure what=sightline measures it), a room\'s order and side from the way in (place: order last, side left for "at the very end on the left") and its size beside others (size_order: largest, smallest, larger_than, smaller_than), met only as drawn, and under figures the person\'s own figures, theirs and not from any code or standard: door_width, corridor_width, turning_circle, step, ceiling_height, clear_height (to the lowest beam or services zone over a room) and lift_car (the least car of every lift, value its width with depth and door, set against the car each lift room states in liftCar, which grid_set sets), and the site limits plot_coverage (%), floor_area_ratio (with the gross measure it is set by), building_height (m) and parking_per_home, and the whole plan\'s seats, desks and covers (seats at a table). A room wish takes seats, desks and covers too (exactly, _at_least, _at_most), for the room, a zone, or all the rooms of a name or use together, counted from the furniture as grid_measure what=seats counts them; a wish for numbered rooms ("Phone booths", count 6) counts the rooms named "Phone booth 1" and on, or of that room type. A figure Grid does not know is refused with the ones it knows. A line that is wrong (a given wish with no quote, a number out of range) refuses only that line: the others are written, and the answer returns the refused line with why, in refused, for you to mend and send again with replace: true; a brief with no line Grid can read writes nothing. '
    + `It writes only the brief beside the plan (plan.brief.json beside plan.json), never the plan. A brief already there is not replaced unless replace is true: read it first (leave brief out), then write the whole brief with what changed. It answers with each line met or missed against the plan as drawn, measured as grid_areas and grid_measure measure, and a size written in a room's name (12 m², 6 tatami, a mat taken as ${MAT.width} × ${MAT.length} m) is read against the room until the brief gives one. Leave brief out to read the brief and its lines and write nothing. `
    + 'A room wish takes total_area (the rooms of a use together, one line), floor and fact (a wish per floor or department), with_inner (a room with its en-suite) and diameter; items (fixtures per room, or per_occupants), door_to (a door to a named room or outdoor space), occupants and area_per_occupant; a figure measured room by room or door by door takes rooms, uses, fact or routes (window_sill too); efficiency, homes, storeys and plan_gross_area (a whole-plan total) are figures too; many rooms missed the same way come as one line. To add, remove or change one wish, pass add, remove or update with the place each line names in where, and no brief. '
    + 'Every change to the plan then answers with the same lines. Do not use to change the plan (grid_write_rooms and the edit tools), for a rule from a code (grid_check), or to say a plan is allowed: a line met says only that the drawing holds what was asked.',
  args: {
    plan: { ...PLAN_ARG, description: 'The plan file the brief is for, as a path inside the project folder; it need not be written yet. The project\'s own plan.json when left out.' },
    replace: { type: 'boolean', description: 'true to write over a brief that is already beside the plan. false when left out: the brief there is kept and the call is refused.', examples: [true] },
    brief: {
      type: 'object',
      description: 'What the person asked for: rooms, footprint, touch, reach, mix, figures and open, any of them. Left out, the brief already kept is read and nothing is written.',
      examples: [EXAMPLE],
      schema: BRIEF_SCHEMA,
      read: (value) => {
        try {
          return parseBriefLines(value, { versionNeeded: false })
        } catch (error) {
          if (error instanceof BriefRefused) throw new ToolRefusal(`The brief was not written: ${error.message}.`)
          throw error
        }
      },
    },
    // ARE-69: one wish added, removed or changed in the brief kept, with no replace.
    add: {
      type: 'object',
      description: 'Wishes to add to the brief kept, as brief holds them: rooms, touch, reach and open go after the ones there; footprint, a figure or people replace theirs. Needs no replace, and no brief.',
      examples: [{ open: [{ quote: 'a bike store by the door', about: 'its size' }] }],
      schema: { type: 'object', properties: BRIEF_SCHEMA.properties, additionalProperties: false },
      read: (value) => value,
    },
    remove: {
      type: 'array',
      description: 'Wishes to take out of the brief kept, by the place each line names in where: rooms[2], touch[0], reach[0], open[1], footprint, figures.door_width, people.',
      examples: [['rooms[2]', 'figures.step']],
      items: { maxLength: 80 },
      minItems: 1,
      maxItems: 500,
    },
    update: {
      type: 'object',
      description: 'One wish of the brief kept changed field by field, by its place (where on its line): with holds the fields to set, a field set to null taken out.',
      examples: [{ where: 'rooms[0]', with: { area: 5, quote: 'make the bathroom 5 square metres' } }],
      schema: {
        type: 'object',
        properties: { where: { type: 'string', maxLength: 80, description: 'The wish\'s place: rooms[0], touch[0], footprint, figures.door_width.' }, with: { type: 'object', description: 'The fields to set; null takes one out.' } },
        required: ['where', 'with'],
        additionalProperties: false,
      },
      read: (value) => {
        const v = value as { where?: unknown; with?: unknown }
        if (typeof v?.where !== 'string' || typeof v.with !== 'object' || v.with === null || Array.isArray(v.with)) throw new ToolRefusal('update needs where, a wish\'s place, and with, the fields to set.')
        return value
      },
    },
  },
  outputSchema: objectSchema({
    written: NULLABLE_STRING,
    file: STRING,
    planDrawn: BOOLEAN,
    problem: NULLABLE_STRING,
    refused: listSchema(REFUSED),
    lines: listSchema(LINE),
    // CMD-57: what a write replaced: each wish changed, and the brief kept before; null when none was.
    replaced: { type: ['object', 'null'] },
  }),
  run(args, context) {
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    try {
      // The plan's own path first, so a refusal names it as the call gave it.
      project.resolve(file)
      const parts = args['brief'] as BriefParts | undefined
      const given = parts?.brief
      const plan = planNow(project, file)
      let brief: Brief | null
      let written: string | null = null
      let problem: string | null = null
      const refused: RefusedLine[] = [...(parts?.refused ?? [])]
      let briefFile: string
      // CMD-57: the brief there before a write, to say what the write replaced.
      let before: Brief | null = null
      const change: BriefChange = { ...(args['add'] === undefined ? {} : { add: args['add'] }), ...(args['remove'] === undefined ? {} : { remove: args['remove'] as string[] }), ...(args['update'] === undefined ? {} : { update: args['update'] as BriefChange['update'] & object }) }
      const changing = Object.keys(change).length > 0
      if (changing && given !== undefined) throw new ToolRefusal('Pass brief to write the whole brief, or add, remove and update to change the brief kept: not both.')
      if (changing) {
        // ARE-69: the brief kept, changed one wish at a time; with none kept, add starts one.
        const read = readBrief(project, file)
        if (read.problem !== null) throw new ToolRefusal(`The brief was not changed: ${read.problem}. Write it whole with brief and replace: true.`)
        let parts: BriefParts
        try {
          parts = read.brief === null
            ? (change.remove !== undefined || change.update !== undefined
              ? (() => { throw new BriefRefused(`there is no brief beside the plan (${JSON.stringify(read.file)}) to remove from or update; pass add or brief`) })()
              : parseBriefLines(change.add ?? {}, { versionNeeded: false }))
            : changeBrief(read.brief, change)
        } catch (error) {
          if (error instanceof BriefRefused) throw new ToolRefusal(`The brief was not changed: ${error.message}.`)
          throw error
        }
        before = read.brief
        brief = parts.brief
        refused.push(...parts.refused)
        written = writeBrief(project, file, brief)
        briefFile = written
      } else if (given === undefined) {
        const read = readBrief(project, file)
        brief = read.brief
        problem = read.problem
        briefFile = read.file
        // Reading writes nothing, so with no brief to read the plan must be there.
        if (brief === null && !project.exists(file)) throw new ToolRefusal(`There is no plan ${JSON.stringify(file)} and no brief beside it: pass brief to write one from the person's words.`)
      } else {
        brief = given
        const there = project.exists(briefFileOf(file)) ? readBrief(project, file) : null
        if (args['replace'] !== true && there !== null) {
          throw new ToolRefusal(`There is already a brief beside the plan (${JSON.stringify(there.file)}), and it was not changed. Leave brief out to read it, then pass the whole brief with what changed and replace: true.`)
        }
        before = there?.brief ?? null
        written = writeBrief(project, file, given)
        briefFile = written
      }
      const changes = written !== null && before !== null ? compareBriefs(before, brief) : null
      const replacedText = changes === null ? [] : [
        ...briefChangeText(changes, historySay('tool.brief.replacedHeading', { count: changes.length, less: lessCount(changes) }), historySay('tool.brief.replacedSame'), 40),
        ...(changes.length === 0 ? [] : [historySay('tool.brief.replacedBack')]),
      ]
      const replaced = changes === null || before === null ? null : { changes: briefChangeData(changes), previous: briefArg(before) }
      const lines = briefLines(plan, brief)
      const head = written !== null
        ? [changing ? `Changed the brief ${JSON.stringify(written)} beside the plan; the plan is as it was.` : `Wrote the brief ${JSON.stringify(written)} beside the plan; the plan is as it was.`, ...replacedText, ...refusedText(refused)]
        : brief === null
          ? [problem ?? `There is no brief beside the plan yet (${JSON.stringify(briefFile)}): pass brief to write one from the person's words.`]
          : [`Read the brief ${JSON.stringify(briefFile)}; nothing was written.`]
      const text = [...head, ...(plan === null ? ['The plan is not written yet, so every line is open until the rooms are drawn.'] : []), ...briefText(lines, brief === null ? null : briefFile, { quotes: true })]
      return { text: text.join('\n'), data: { written, file: briefFile, planDrawn: plan !== null, problem, refused, lines, replaced } }
    } catch (error) {
      if (error instanceof BriefRefused || error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
      throw asRefusal(error)
    }
  },
}
