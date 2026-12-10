/**
 * ARE-98: `grid_measure what=route` with many starts or many targets: one table of routes
 * (`quantities/routeTable.ts`), in words, as CSV, and drawn with each route as an arrow and its
 * length. The single route answers as before when none of these arguments is given.
 */
import { limit, planFloors } from '@ongrid/floorplan/geometry'
import { name, say } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { drawPlan } from '../draw/drawPlan'
import { csv, csvLengths, csvLengthUnit, ownLengthText } from '../quantities/units'
import type { Survey } from '../quantities/survey'
import { roomNames, routeArrows, routeTable, routeTableHeader, routeTableLines, routeTableRows, RouteTableRefused, type RouteTableEnds, type RouteTableRequest } from '../quantities/routeTable'
import { floorArg, roomArg, ToolRefusal, type Answer, type ArgSpecs } from './toolkit'

/** The arguments only the table takes. */
export const ROUTE_TABLE_ARGS = ['from_rooms', 'from_use', 'to_rooms', 'to_use', 'nearest', 'at_most', 'format', 'picture'] as const

/** The rows a text answer lists; format csv gives them all. */
const ROWS_IN_TEXT = 60

/** The table's arguments on `grid_measure`, beside the single route's. */
export const ROUTE_TABLE_ARG_SPECS: ArgSpecs = {
  from_rooms: { type: 'array', items: { id: true }, minItems: 1, maxItems: limit('routeTableMost'), description: 'For route, a table of routes: the room ids the routes start from, each walked to its target (to, to_rooms or to_use).', examples: [['bed-1', 'bed-2', 'bed-3']] },
  from_use: { type: 'string', use: true, description: 'For route, a table of routes: every room of this use is a start (on floor, when given), such as bedroom.', examples: ['bedroom', 'studio'] },
  to_rooms: { type: 'array', items: { id: true }, minItems: 1, maxItems: limit('routeTableMost'), description: 'For route, a table of routes: the room ids each start is walked to; with nearest, only the nearest of them.', examples: [['lounge', 'staff-base']] },
  to_use: { type: 'string', use: true, description: 'For route, a table of routes: every room of this use is a target, such as stair or kitchen; with nearest, each start\'s nearest one.', examples: ['stair', 'kitchen'] },
  nearest: { type: 'boolean', description: 'For a table of routes: keep each start\'s nearest target only, by walked length. To "outside" it is always the nearest way out. false when left out.', examples: [true] },
  at_most: { type: 'number', length: true, description: 'For a table of routes: the person\'s own longest walk, such as 25: each route is said within or over it, as their figure. No rule is applied.', examples: [25, 45], minimum: 0.05, maximum: 100_000 },
  format: { type: 'string', enum: ['text', 'csv'], description: 'For a table of routes: text, the routes in words (the default), or csv, one row per route (from, to, length, narrowest and its width, via, floors, your figure), its header on line 1.', examples: ['csv'] },
  picture: { type: 'boolean', description: 'For a table of routes: true also returns the floor (floor, else the first start\'s) drawn with each route on it as an arrow from where it starts, its length at its middle.', examples: [true] },
}

/** The table's arguments asked for. */
export function routeTableAsked(args: Readonly<Record<string, unknown>>): readonly string[] {
  return ROUTE_TABLE_ARGS.filter((key) => args[key] !== undefined)
}

/** Refused before the plan is read: a table's arguments on a measure that is not a route, and arguments that cannot go together. */
export function checkRouteTableArgs(what: string, args: Readonly<Record<string, unknown>>): void {
  const asked = routeTableAsked(args)
  if (asked.length === 0) return
  if (what !== 'route') throw new ToolRefusal(say('en', 'route.table.refuse.notRoute', { what, args: asked.join(', ') }))
  const starts = (['room', 'from', 'from_rooms', 'from_use'] as const).filter((key) => args[key] !== undefined)
  const targets = (['to', 'to_rooms', 'to_use'] as const).filter((key) => args[key] !== undefined)
  if (starts.length === 0) throw new ToolRefusal(say('en', 'route.table.refuse.noStart'))
  if (targets.length === 0) throw new ToolRefusal(say('en', 'route.table.refuse.noTarget'))
  if (starts.length > 1 && !(starts.length === 2 && starts.includes('room') && starts.includes('from') && args['room'] === args['from'])) throw new ToolRefusal(say('en', 'route.table.refuse.twoStarts', { args: starts.join(', ') }))
  if (targets.length > 1) throw new ToolRefusal(say('en', 'route.table.refuse.twoTargets', { args: targets.join(', ') }))
  const single = (['x', 'y', 'start', 'end'] as const).filter((key) => args[key] !== undefined)
  if (single.length > 0) throw new ToolRefusal(say('en', 'route.table.refuse.single', { args: single.join(', ') }))
}

interface TableCall {
  readonly args: Readonly<Record<string, unknown>>
  readonly survey: Survey
  readonly units: Display
  readonly L: (metres: number) => string
}

const RULE = say('en', 'route.table.rule')

/** The table answered, or refused in one line. */
export function routeTableAnswer({ args, survey, units, L }: TableCall): Answer | Promise<Answer> {
  const plan = survey.plan
  const onFloor = floorArg(plan, args['floor'])
  const start = (args['room'] ?? args['from']) as string | undefined
  const from: RouteTableRequest['from'] = args['from_use'] !== undefined
    ? { use: args['from_use'] as string, ...(onFloor === undefined ? {} : { floor: onFloor }) }
    : { rooms: args['from_rooms'] !== undefined ? (args['from_rooms'] as string[]).map((id) => roomArg(plan, id, 'from_rooms')) : [roomArg(plan, start, 'room')] }
  const to: RouteTableEnds = args['to_use'] !== undefined
    ? { use: args['to_use'] as string }
    : args['to_rooms'] !== undefined
      ? { rooms: (args['to_rooms'] as string[]).map((id) => roomArg(plan, id, 'to_rooms')) }
      : args['to'] === 'outside' ? { outside: true } : { rooms: [roomArg(plan, args['to'], 'to')] }
  let table: ReturnType<typeof routeTable>
  try {
    table = routeTable(survey, { from, to, nearest: args['nearest'] === true, ...(args['at_most'] === undefined ? {} : { atMost: args['at_most'] as number }) })
  } catch (error) {
    if (error instanceof RouteTableRefused) throw new ToolRefusal(error.message)
    throw error
  }
  const width = args['width'] as number | undefined
  const narrow = width === undefined ? [] : table.rows.filter((r) => r.narrowest !== null && r.narrowest.width < width)
  const widthLines = width === undefined ? [] : [say('en', 'route.table.width', { width: ownLengthText(width, units) }), ...(narrow.length === 0 ? [] : [say('en', 'route.table.widthShort', { width: ownLengthText(width, units), rooms: roomNames(survey, narrow.map((r) => r.from)) })])]
  const data = {
    what: 'route',
    answer: {
      table: true,
      from: table.from,
      to: table.to,
      nearest: table.nearest,
      walked: table.walked,
      rows: table.rows,
      unreached: table.unreached,
      ...(table.atMost === null ? {} : { yours: { atMost: table.atMost, over: table.rows.filter((r) => r.withinYours === false).map((r) => r.from) } }),
      ...(width === undefined ? {} : { width, narrower: narrow.map((r) => ({ from: r.from, to: r.to, via: r.narrowest!.via, width: r.narrowest!.width })) }),
    },
    rule: RULE,
  }
  if (args['format'] === 'csv') {
    const text = csv(routeTableHeader(csvLengthUnit(units)), routeTableRows(survey, table, (metres) => csvLengths(units, metres)))
    return { text, data: { ...data, answer: { ...data.answer, csv: text } } }
  }
  const lines = [...routeTableLines(survey, table, L, ROWS_IN_TEXT), ...widthLines, RULE]
  if (args['picture'] !== true) return { text: lines.join('\n'), data }
  const floor = onFloor ?? table.rows.find((r) => r.floors.length > 0)?.floors[0] ?? planFloors(plan)[0]!.id
  const drawn = routeArrows(plan, table, floor, L)
  const floorName = planFloors(plan).find((f) => f.id === floor)?.name ?? floor
  const pictureLines = [
    say('en', 'route.table.picture', { count: drawn.drawn, floor: name(floorName) }),
    ...(drawn.left.length === 0 ? [] : [say('en', 'route.table.notDrawn', { floor: name(floorName), rooms: roomNames(survey, drawn.left.map((r) => r.from)) })]),
  ]
  return drawPlan(drawn.plan, { format: 'png', floor }).then((png) => ({ text: [...lines, ...pictureLines].join('\n'), data: { ...data, answer: { ...data.answer, picture: { floor, drawn: drawn.drawn, notDrawn: drawn.left.map((r) => r.from) } } }, image: { data: png, mimeType: 'image/png' as const } }))
}
