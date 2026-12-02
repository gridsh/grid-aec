/**
 * CMD-134: a drag in the preview turned into a request the agent carries out.
 *
 * The person drags a wall, a door, a window, an opening or a room near one of its sides with the
 * preview's Move pen. The page never writes the plan: it sends the part's id and the drag's two
 * points, and this module works out what the drag asks for, the way the part can move: a straight
 * wall across its run, a room's side straight out or in, a door or window along its wall. The
 * move is the drag along that way, rounded to `askStep`, with the compass word rooms text uses
 * (north the top of the drawing), and the call that would make it with Grid's usual tools, so the
 * agent makes the change with their checks, then answers the mark with what changed or why not.
 *
 * The request is kept on a mark (`record.ts`), an arrow from the drag's start to its end, in the
 * marks file beside the plan, never in it.
 */
import { dot, planForFloor, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { planIdText } from '@ongrid/floorplan/types/floorplan'
import { partBounds } from '../draw/partBoxes'
import { nearestWord, SIDE_WORDS, type SideWord } from '../edit/sideNames'
import { planParts } from '../preview/record'
import { surveyPlan, type RoomEdge } from '../quantities/survey'
import { MarkRefused } from './record'

/** What a drag can take hold of. */
export const ASK_KINDS = ['wall', 'room side', 'door', 'window', 'opening'] as const
export type AskKind = (typeof ASK_KINDS)[number]

/** The call that would make the change, with Grid's usual tools. */
export interface AskCall {
  readonly tool: string
  readonly args: Readonly<Record<string, string | number>>
}

/** What a drag asks for, worked out once when the person lets go. */
export interface MoveAsk {
  /** The part dragged: a wall, a door, a window or an opening, or the room whose side was dragged. */
  readonly part: string
  readonly kind: AskKind
  /** The wall that moves (a wall, a room's side), or the wall the door or window lies on. */
  readonly wall: string
  /** The way the part moves, as rooms text names it. */
  readonly way: SideWord
  /** The move asked for, rounded to `askStep`, in metres. */
  readonly about: number
  /** The drag along that way, as measured, in metres. */
  readonly dragged: number
  /** A room's side: whether the room grows. A wall: the room beside it that grows, or null. */
  readonly grows: string | null
  /** A door or window: another wall the drag ended on, or null. */
  readonly onto: string | null
  /** The call that would make the change, or null when there is none to give. */
  readonly call: AskCall | null
}

/** What the page sends for a drag: the part under the pointer when it went down, and where the drag began and ended, in plan metres. */
export interface AskInput {
  readonly part: unknown
  readonly from: unknown
  readonly to: unknown
  readonly text?: unknown
}

const q = (text: string): string => JSON.stringify(text)
const round3 = (n: number): number => Math.round(n * 1000) / 1000
const minus = (v: Vec2): Vec2 => ({ x: -v.x, y: -v.y })

/** The unit normal out of a room across one of its edges (the floor is on its left). */
const outOf = (edge: RoomEdge): Vec2 => ({ x: (edge.to.y - edge.from.y) / edge.length, y: -(edge.to.x - edge.from.x) / edge.length })

function distanceToEdge(p: Vec2, edge: RoomEdge): number {
  const dx = edge.to.x - edge.from.x
  const dy = edge.to.y - edge.from.y
  const t = Math.max(0, Math.min(1, ((p.x - edge.from.x) * dx + (p.y - edge.from.y) * dy) / (edge.length * edge.length)))
  return Math.hypot(p.x - (edge.from.x + t * dx), p.y - (edge.from.y + t * dy))
}

function pointOf(value: unknown, name: string): Vec2 {
  const ok = Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e6)
  if (!ok) throw new MarkRefused(`A drag's ${name} is [x, y] in plan metres.`)
  return { x: round3((value as number[])[0]!), y: round3((value as number[])[1]!) }
}

/** A move along `axis` (a unit vector) by the drag `d`: the way it goes, the drag along it and the move rounded to `askStep`. */
function along(axis: Vec2, d: Vec2, what: string): { way: Vec2; dragged: number; about: number } {
  const step = tolerance('askStep')
  const signed = dot(d, axis)
  const about = round3(Math.round(Math.abs(signed) / step) * step)
  if (about === 0) throw new MarkRefused(`The drag moves ${what} less than ${round3(step / 2)} m the way it can move; drag it farther, or draw an arrow instead.`)
  return { way: signed >= 0 ? axis : minus(axis), dragged: round3(Math.abs(signed)), about }
}

/**
 * What a drag of `input.part` from `input.from` to `input.to` asks for on `floor`. Throws
 * `MarkRefused` for a part the floor has not, one that cannot be dragged, a curved wall, and a drag
 * that rounds to nothing.
 */
export function moveAsk(plan: FloorPlan, floor: string, input: AskInput): MoveAsk {
  if (!planIdText(input.part)) throw new MarkRefused('A drag starts on a part: its id, as the drawing gives it.')
  const id = input.part as string
  const from = pointOf(input.from, 'start')
  const to = pointOf(input.to, 'end')
  const d = { x: to.x - from.x, y: to.y - from.y }
  const part = planParts(plan).get(id)
  if (part === undefined || !part.floors.includes(floor)) throw new MarkRefused(`Floor ${q(floor)} has no part ${q(id)} to drag.`)
  const slice = planForFloor(plan, floor)

  if (part.kind === 'wall') {
    const wall = slice.walls.find((w) => w.id === id)!
    if (wall.arc !== undefined) throw new MarkRefused(`Wall ${q(id)} is curved and cannot be dragged; draw an arrow instead.`)
    const run = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
    const length = Math.hypot(run.x, run.y)
    const move = along({ x: -run.y / length, y: run.x / length }, d, `wall ${q(id)}`)
    // The rooms beside it: the one it moves away from grows.
    const beside = surveyPlan(plan).rooms.filter((r) => r.facts.floor === floor).flatMap((room) => room.edges.filter((e) => e.wall?.id === id && e.length > 0).slice(0, 1).map((edge) => ({ room: room.facts.id, out: outOf(edge) })))
    const growing = beside.find((b) => dot(b.out, move.way) > 0)
    const shrinking = beside.find((b) => dot(b.out, move.way) < 0)
    const call: AskCall | null = growing !== undefined
      ? { tool: 'grid_move_room_side', args: { room: growing.room, side: id, by: move.about } }
      : shrinking !== undefined ? { tool: 'grid_move_room_side', args: { room: shrinking.room, side: id, by: -move.about } } : null
    return { part: id, kind: 'wall', wall: id, way: nearestWord(move.way), about: move.about, dragged: move.dragged, grows: growing?.room ?? null, onto: null, call }
  }

  if (part.kind === 'room') {
    const room = surveyPlan(plan).byId.get(id)
    const edges = (room?.edges ?? []).filter((e) => e.wall !== null && e.length > 0)
    if (room === undefined || edges.length === 0) throw new MarkRefused(`Room ${q(id)} has no side on a wall to drag.`)
    const edge = edges.reduce((best, e) => (distanceToEdge(from, e) < distanceToEdge(from, best) ? e : best))
    const wall = edge.wall!
    if (wall.arc !== undefined) throw new MarkRefused(`The side of room ${q(id)} nearest the drag is the curved wall ${q(wall.id)}, which cannot be dragged; draw an arrow instead.`)
    const out = outOf(edge)
    const move = along(out, d, `the side of room ${q(id)} on wall ${q(wall.id)}`)
    const grows = dot(move.way, out) > 0
    return { part: id, kind: 'room side', wall: wall.id, way: nearestWord(move.way), about: move.about, dragged: move.dragged, grows: grows ? id : null, onto: null, call: { tool: 'grid_move_room_side', args: { room: id, side: wall.id, by: grows ? move.about : -move.about } } }
  }

  if (part.kind === 'door' || part.kind === 'window' || part.kind === 'opening') {
    const opening = slice.openings.find((o) => o.id === id)!
    const wall = slice.walls.find((w) => w.id === opening.wall)
    if (wall === undefined || wall.arc !== undefined) throw new MarkRefused(`${part.kind === 'opening' ? 'Opening' : part.kind === 'door' ? 'Door' : 'Window'} ${q(id)} is on a curved wall and cannot be dragged; draw an arrow instead.`)
    // Dropped on another wall: that wall, and no call, since which room's side it goes to is the agent's to choose.
    const reach = tolerance('markReach')
    const onto = partBounds(plan, floor).find((b) => b.kind === 'wall' && b.id !== wall.id && to.x >= b.bounds.min.x - reach && to.x <= b.bounds.max.x + reach && to.y >= b.bounds.min.y - reach && to.y <= b.bounds.max.y + reach && !pointNearWall(to, wall, reach))
    const run = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
    const length = Math.hypot(run.x, run.y)
    const axis = { x: run.x / length, y: run.y / length }
    if (onto !== undefined) {
      const dragged = round3(Math.hypot(d.x, d.y))
      return { part: id, kind: part.kind, wall: wall.id, way: nearestWord({ x: d.x / (dragged || 1), y: d.y / (dragged || 1) }), about: round3(Math.round(dragged / tolerance('askStep')) * tolerance('askStep')), dragged, grows: null, onto: onto.id, call: null }
    }
    const move = along(axis, d, `${part.kind} ${q(id)}`)
    const by = dot(move.way, axis) > 0 ? move.about : -move.about
    const distance = round3(Math.min(Math.max(0, opening.offset + by), Math.max(0, length - opening.width)))
    return { part: id, kind: part.kind, wall: wall.id, way: nearestWord(move.way), about: move.about, dragged: move.dragged, grows: null, onto: null, call: { tool: 'grid_change_opening', args: { opening: id, from: 'start', distance } } }
  }
  throw new MarkRefused(`A drag moves a wall, a door, a window, an opening or a room's side; ${q(id)} is ${part.kind === 'fixture' ? 'an item, which grid_add_item moves' : `a ${part.kind}`}. Draw an arrow instead.`)
}

/** Whether a point lies within `reach` of a straight wall's centre line, its thickness included. */
function pointNearWall(p: Vec2, wall: { readonly start: readonly [number, number]; readonly end: readonly [number, number]; readonly thickness: number }, reach: number): boolean {
  const a = { x: wall.start[0], y: wall.start[1] }
  const edge: RoomEdge = { from: a, to: { x: wall.end[0], y: wall.end[1] }, length: Math.hypot(wall.end[0] - a.x, wall.end[1] - a.y), wall: null }
  return distanceToEdge(p, edge) <= wall.thickness / 2 + reach
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const metres = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e6

/** A request as read from the marks file, or null when it has not the shape it should. */
export function askOf(raw: unknown): MoveAsk | null {
  if (!isObject(raw)) return null
  const { part, kind, wall, way, about, dragged, grows, onto, call } = raw
  if (!planIdText(part) || !(ASK_KINDS as readonly unknown[]).includes(kind) || !planIdText(wall) || !(SIDE_WORDS as readonly unknown[]).includes(way) || !metres(about) || !metres(dragged)) return null
  const callArgs = isObject(call) && typeof call['tool'] === 'string' && /^grid_[a-z_]+$/.test(call['tool']) && isObject(call['args'])
    ? Object.entries(call['args']).filter(([key, value]) => /^[a-z_]+$/.test(key) && (planIdText(value) || metres(value)))
    : null
  return {
    part: part as string,
    kind: kind as AskKind,
    wall: wall as string,
    way: way as SideWord,
    about,
    dragged,
    grows: planIdText(grows) ? (grows as string) : null,
    onto: planIdText(onto) ? (onto as string) : null,
    call: callArgs === null ? null : { tool: (call as { tool: string }).tool, args: Object.fromEntries(callArgs) as Record<string, string | number> },
  }
}

const WAY_WORDS: Readonly<Record<SideWord, string>> = { north: 'north', east: 'east', south: 'south', west: 'west', ne: 'north-east', nw: 'north-west', se: 'south-east', sw: 'south-west' }

/** The call in the words an agent types it in: `grid_move_room_side` with room "living", side "spine", by 0.4. */
export function callWords(call: AskCall): string {
  return `${call.tool} with ${Object.entries(call.args).map(([key, value]) => `${key} ${typeof value === 'number' ? value : q(value)}`).join(', ')}`
}

/**
 * The request in words, for the agent: what to move, which way and roughly how far, and the call
 * that would make it. `name` words a part by id, saying when the plan no longer has it.
 */
export function askLine(ask: MoveAsk, name: (id: string) => string): string {
  const way = WAY_WORDS[ask.way]
  const what = ask.kind === 'room side' ? `the side of room ${name(ask.part)} on wall ${name(ask.wall)}` : `${ask.kind} ${name(ask.part)}`
  const how = ask.kind === 'door' || ask.kind === 'window' || ask.kind === 'opening' ? ` along wall ${name(ask.wall)}` : ''
  const head = ask.onto !== null
    ? `a request to move ${what} from wall ${name(ask.wall)} onto wall ${name(ask.onto)}, about ${ask.about} m ${way} (dragged ${ask.dragged} m)`
    : `a request to move ${what} about ${ask.about} m ${way}${how} (dragged ${ask.dragged} m)`
  const grows = ask.kind === 'room side'
    ? ` The room ${ask.grows !== null ? 'grows' : 'shrinks'}.`
    : ask.kind === 'wall' && ask.grows !== null ? ` Room ${name(ask.grows)} grows.` : ''
  const call = ask.call === null ? ' Choose the call that makes it.' : ` The call that makes it: ${callWords(ask.call)}.`
  return `${head}.${grows}${call}`
}

/** The request as data, for the agent and the page. */
export function askData(ask: MoveAsk): Record<string, unknown> {
  return { part: ask.part, kind: ask.kind, wall: ask.wall, way: ask.way, about: ask.about, dragged: ask.dragged, grows: ask.grows, onto: ask.onto, call: ask.call === null ? null : { tool: ask.call.tool, args: { ...ask.call.args } } }
}

/** The arrow a request is drawn as: from where the drag began to where it ended. */
export function askPoints(input: AskInput): Array<[number, number]> {
  const from = pointOf(input.from, 'start')
  const to = pointOf(input.to, 'end')
  return [[from.x, from.y], [to.x, to.y]]
}
