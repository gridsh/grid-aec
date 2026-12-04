/**
 * CMD-119: where a room is and how big it is beside the others, as wishes of the brief the
 * drawing has to show, not met by the room being there.
 *
 * - `place`: one room's order along the walk from the way in (`first`, or `last`: at the end) and
 *   its side as you come in (`left`, `right`, `front`, `back`).
 * - `size_order`: one room `largest` or `smallest` of the rooms of its home (or of a use or name,
 *   `among`), or `larger_than` / `smaller_than` another, by net area as `grid_areas` gives it.
 *
 * The home of a room is the flat that lists it, else the plan's indoor rooms. Its way in is the
 * door from the flat to the outside or to a room not the flat's (the plan's front door first),
 * else the plan's entrance as `grid_measure what=access` finds it; the room it opens into is the
 * entry room. Rooms are walked from the entry room as `grid_measure what=route` walks a route.
 * Corridors, stairs, lifts and foyers are the way, not the rooms along it: they are not ranked.
 *
 * Pure: a plan and its survey in, lines out. Nothing is changed.
 */
import { planFlats, planForFloor, poleOfInaccessibility, tolerance, wallFrameAt, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { name, said, say } from '@ongrid/floorplan/messages'
import { readUse } from '@ongrid/floorplan/types/floorplan'
import { NAME_MAX } from '../command/planText'
import { entranceOf } from '../quantities/access'
import { entryWays, OUTSIDE, routeBetween, wayGraph } from '../quantities/measure'
import { smallMetres } from '../quantities/units'
import type { Survey, SurveyRoom } from '../quantities/survey'
import { BriefRefused, Faults, isObject, LEVELS, onlyKeys, said as saidOf, words, type Brief, type Said, type Source } from './brief'

export const PLACE_ORDERS = ['first', 'last'] as const
export type PlaceOrder = (typeof PLACE_ORDERS)[number]
export const PLACE_SIDES = ['left', 'right', 'front', 'back'] as const
export type PlaceSide = (typeof PLACE_SIDES)[number]

/** One room's order from the way in and its sides as you come in: at least one of them. */
export interface PlaceWish extends Said {
  readonly room: string
  readonly order: PlaceOrder | null
  /** At most one of left and right and one of front and back. */
  readonly side: readonly PlaceSide[]
}

export const SIZE_ORDERS = ['largest', 'smallest', 'larger_than', 'smaller_than'] as const
export type SizeOrder = (typeof SIZE_ORDERS)[number]

/** One room's size beside others: exactly one of largest, smallest, larger_than and smaller_than. */
export interface SizeOrderWish extends Said {
  readonly room: string
  readonly order: SizeOrder
  /** The other room's name, for larger_than and smaller_than. */
  readonly than: string | null
  /** For largest and smallest: the rooms of this use or name it is set against; null for its home's. */
  readonly among: string | null
}

// ---------------------------------------------------------------------------------------------
// Reading and writing

/** A place wish: a room, its order from the way in, its sides as you come in. */
export function placeWish(raw: unknown, where: string): PlaceWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object with room, and order or side`)
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['room', 'order', 'side', 'level', 'source', 'quote'], where))
  const room = faults.take(() => words(raw['room'], `${where}.room`, NAME_MAX))
  const order = faults.take(() => {
    const value = raw['order']
    if (value === undefined || value === null) return null
    if (!PLACE_ORDERS.includes(value as PlaceOrder)) throw new BriefRefused(`${where}.order must be first (nearest the way in) or last (at the end, the farthest walk)`)
    return value as PlaceOrder
  })
  const side = faults.take(() => {
    const value = raw['side']
    if (value === undefined || value === null) return []
    const sides = Array.isArray(value) ? value : [value]
    if (sides.length === 0 || sides.length > 2 || !sides.every((s) => PLACE_SIDES.includes(s as PlaceSide))) throw new BriefRefused(`${where}.side must be left, right, front or back, or two of them as a list`)
    const has = (s: PlaceSide): boolean => sides.includes(s)
    if ((has('left') && has('right')) || (has('front') && has('back')) || sides[0] === sides[1]) throw new BriefRefused(`${where}.side may name one of left and right and one of front and back`)
    return sides as PlaceSide[]
  })
  faults.take(() => {
    if (order === null && (side === null || side.length === 0) && raw['order'] === undefined && raw['side'] === undefined) throw new BriefRefused(`${where} needs order or side`)
  })
  return { room: room!, order: order ?? null, side: side ?? [], ...saidOf(raw, where, LEVELS, faults) }
}

/** A size-order wish: a room largest or smallest of others, or larger or smaller than another. */
export function sizeOrderWish(raw: unknown, where: string): SizeOrderWish {
  if (!isObject(raw)) throw new BriefRefused(`${where} must be an object with room and one of largest, smallest, larger_than and smaller_than`)
  const faults = new Faults()
  faults.take(() => onlyKeys(raw, ['room', ...SIZE_ORDERS, 'among', 'level', 'source', 'quote'], where))
  const room = faults.take(() => words(raw['room'], `${where}.room`, NAME_MAX))
  const given = SIZE_ORDERS.filter((key) => raw[key] !== undefined && raw[key] !== null)
  const order = faults.take(() => {
    if (given.length !== 1) throw new BriefRefused(`${where} must give exactly one of largest, smallest, larger_than and smaller_than`)
    return given[0]!
  })
  const than = faults.take(() => {
    if (order === 'largest' || order === 'smallest') {
      if (raw[order] !== true) throw new BriefRefused(`${where}.${order} must be true`)
      return null
    }
    return order === null ? null : words(raw[order], `${where}.${order}`, NAME_MAX)
  })
  const among = faults.take(() => {
    if (raw['among'] === undefined || raw['among'] === null) return null
    if (order !== 'largest' && order !== 'smallest') throw new BriefRefused(`${where}.among goes only with largest or smallest`)
    return words(raw['among'], `${where}.among`, NAME_MAX)
  })
  return { room: room!, order: order!, than: than ?? null, among: among ?? null, ...saidOf(raw, where, LEVELS, faults) }
}

const saidJson = (wish: Said): Record<string, unknown> => ({ level: wish.level, source: wish.source, ...(wish.quote === null ? {} : { quote: wish.quote }) })

/** The place wishes as the brief's file holds them. */
export function placeJson(wish: PlaceWish): Record<string, unknown> {
  const side = wish.side.length === 0 ? {} : { side: wish.side.length === 1 ? wish.side[0] : [...wish.side] }
  return { room: wish.room, ...(wish.order === null ? {} : { order: wish.order }), ...side, ...saidJson(wish) }
}

/** The size-order wishes as the brief's file holds them. */
export function sizeOrderJson(wish: SizeOrderWish): Record<string, unknown> {
  return { room: wish.room, [wish.order]: wish.than ?? true, ...(wish.among === null ? {} : { among: wish.among }), ...saidJson(wish) }
}

/** The wishes as a brief holds them: none left out. */
export const withRelative = (place: readonly PlaceWish[], sizeOrder: readonly SizeOrderWish[]): Pick<Brief, 'place' | 'sizeOrder'> => ({
  ...(place.length === 0 ? {} : { place }),
  ...(sizeOrder.length === 0 ? {} : { sizeOrder }),
})

// ---------------------------------------------------------------------------------------------
// Measuring

/** What the lines need of the brief's own lines module, passed in so this module stays apart. */
export interface RelativeContext {
  readonly plan: FloorPlan
  readonly survey: Survey
  readonly empty: boolean
  /** The rooms a name means, as every wish of the brief reads one. */
  roomsNamed(name: string): FloorPlan['rooms']
  /** A room's net area as `grid_areas` gives it; null when it cannot be measured. */
  netArea(room: FloorPlan['rooms'][number]): number | null
}

/** A measured line, before `lines.ts` gives it its prefix: its state, kind, body and figures. */
export interface RelativeLine {
  readonly state: 'met' | 'missed' | 'open'
  readonly wish: 'place' | 'size_order' | 'room'
  readonly said: { readonly level: Said['level'] | null; readonly source: Source | null; readonly quote: string | null }
  readonly body: string
  readonly asked: string | null
  readonly drawn: string | null
  readonly unit: string | null
  readonly rooms: readonly string[]
  readonly where: string
}

const q = (text: string): string => JSON.stringify(text)
const m = (metres: number): string => `${smallMetres(metres)} m`
const m2 = (area: number): string => `${smallMetres(area)} m²`
const askedWord = (source: Source): string => (source === 'assumed' ? 'assumed' : 'asked')
const holdsAs = (holds: boolean, level: Said['level']): 'met' | 'missed' => ((level === 'avoid' ? !holds : holds) ? 'met' : 'missed')

const CIRCULATION = new Set(['corridor', 'stair', 'lift', 'foyer'])

const roomCalled = (room: { readonly id: string; readonly name: string }): string => (room.name.trim() === '' ? room.id : room.name.trim())

/** A room's use: the one stated, else the one its whole name reads as. */
function roomUseOf(room: FloorPlan['rooms'][number]): string | null {
  if (room.use !== undefined) return room.use
  const read = readUse(room.name.trim())
  return typeof read === 'string' && read !== room.name.trim() ? read : null
}

const isIndoor = (room: SurveyRoom | undefined): room is SurveyRoom => room !== undefined && room.facts.outdoor === undefined && room.facts.void !== true && room.facts.zoneOf === undefined && room.polygon.length >= 3

interface Home {
  /** The flat's name; null for the whole plan. */
  readonly flat: string | null
  readonly rooms: readonly SurveyRoom[]
}

/** The home of a room: the flat that lists it, else the plan's indoor rooms. */
function homeOf(c: RelativeContext, room: FloorPlan['rooms'][number]): Home {
  const flat = planFlats(c.plan).find((f) => f.rooms.some((r) => r.id === room.id))
  const ids = flat === undefined ? c.survey.rooms.map((r) => r.facts.id) : flat.rooms.map((r) => r.id)
  return { flat: flat === undefined ? null : flat.name, rooms: ids.map((id) => c.survey.byId.get(id)).filter(isIndoor) }
}

interface WayIn {
  readonly door: string
  /** The room it opens into. */
  readonly room: SurveyRoom
  /** The middle of the opening, on its wall's line, and the way into the entry room. */
  readonly at: Vec2
  readonly inward: Vec2
  /** Where a walk from the way in starts: the middle of the opening on the entry room's face. */
  readonly start: Vec2
}

/** The middle of a room, where a route starts: the centre of the widest circle it holds. */
const middleOf = (room: SurveyRoom): Vec2 => poleOfInaccessibility(room.polygon, undefined, room.holes).point

/** The way into a home: its door and the room it opens into, with the frame of coming in. */
function wayIn(c: RelativeContext, home: Home): WayIn | null {
  const own = new Set(home.rooms.map((r) => r.facts.id))
  let found: { door: string; room: string } | null = null
  if (home.flat !== null) {
    const doors: { door: string; room: string }[] = []
    for (const room of home.rooms) {
      for (const way of waysFrom(c, room)) if (way.room === OUTSIDE || !own.has(way.room)) doors.push({ door: way.via, room: room.facts.id })
    }
    const front = c.plan.front?.opening
    found = doors.find((d) => d.door === front) ?? doors[0] ?? null
  } else {
    const entrance = entranceOf(c.survey)
    const door = entrance?.doors[0]
    if (entrance !== null && door !== undefined) {
      const entry = entryWays(c.survey, waysOn(c, entrance.floor)).find((e) => e.via === door)
      if (entry !== undefined) found = { door, room: entry.room }
    }
  }
  if (found === null) return null
  const room = c.survey.byId.get(found.room)
  const opening = c.survey.facts.openings.get(found.door)
  if (room === undefined || opening === undefined || room.polygon.length < 3) return null
  const wall = planForFloor(c.plan, opening.floor).walls.find((w) => w.id === opening.wall)
  if (wall === undefined) return null
  const frame = wallFrameAt(wall, opening.offset + opening.width / 2)
  const towards = sub(middleOf(room), frame.point)
  const inward = dot(frame.normal, towards) >= 0 ? frame.normal : { x: -frame.normal.x, y: -frame.normal.y }
  const half = wall.thickness / 2
  return { door: found.door, room, at: frame.point, inward, start: { x: frame.point.x + inward.x * half, y: frame.point.y + inward.y * half } }
}

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const length = (a: Vec2): number => Math.hypot(a.x, a.y)

const graphs = new WeakMap<Survey, Map<string, ReadonlyMap<string, ReadonlyArray<{ readonly room: string; readonly via: string }>>>>()

/** A floor's ways from room to room, worked out once per survey. */
function waysOn(c: RelativeContext, floor: string): ReadonlyMap<string, ReadonlyArray<{ readonly room: string; readonly via: string }>> {
  let byFloor = graphs.get(c.survey)
  if (byFloor === undefined) graphs.set(c.survey, (byFloor = new Map()))
  let found = byFloor.get(floor)
  if (found === undefined) {
    found = wayGraph(c.survey, floor).next
    byFloor.set(floor, found)
  }
  return found
}

function waysFrom(c: RelativeContext, room: SurveyRoom): ReadonlyArray<{ readonly room: string; readonly via: string }> {
  return (waysOn(c, room.facts.floor).get(room.facts.id) ?? []).filter((w) => {
    const facts = c.survey.facts.openings.get(w.via)
    return facts !== undefined && facts.type !== 'window'
  })
}

/** How the wish's room is found: one room, or why there is no line to measure yet. */
function oneRoom(c: RelativeContext, wanted: string): { room: FloorPlan['rooms'][number] } | { missing: true } | { many: FloorPlan['rooms'] } {
  const named = c.roomsNamed(wanted)
  if (named.length === 0) return { missing: true }
  if (named.length > 1) return { many: named }
  return { room: named[0]! }
}

const listed = (rooms: readonly { readonly id: string; readonly name: string }[]): string => {
  const names = rooms.slice(0, 12).map((r) => q(roomCalled(r)))
  return `${names.join(', ')}${rooms.length > 12 ? `, +${rooms.length - 12}` : ''}`
}

/** Whether a room is ranked against the others: not the way itself. */
const ranked = (room: SurveyRoom, plan: FloorPlan): boolean => {
  const r = plan.rooms.find((x) => x.id === room.facts.id)
  const use = r === undefined ? null : roomUseOf(r)
  return use === null || !CIRCULATION.has(use)
}

function placeLine(c: RelativeContext, wish: PlaceWish, where: string): RelativeLine {
  const aspects = [...(wish.order === null ? [] : [wish.order]), ...wish.side]
  const asked = say('en', 'brief.place.asked', { word: askedWord(wish.source), aspects: aspects.map((a) => say('en', `brief.place.aspect.${a}`)).join(', ') })
  const base = { wish: 'place' as const, said: wish, asked: aspects.join(' '), unit: 'm', where }
  const words = { room: name(wish.room), asked }
  const leftOpen = (body: string, rooms: readonly string[] = []): RelativeLine => ({ ...base, state: 'open', body, drawn: null, rooms })
  if (c.empty) return leftOpen(say('en', 'brief.place.nothing', words))
  const one = oneRoom(c, wish.room)
  if ('missing' in one) return { ...base, state: 'missed', body: say('en', 'brief.place.notDrawn', words), drawn: null, rooms: [] }
  if ('many' in one) return leftOpen(say('en', 'brief.place.many', { ...words, count: one.many.length, rooms: listed(one.many) }), one.many.map((r) => r.id))
  const room = c.survey.byId.get(one.room.id)
  if (!isIndoor(room)) return leftOpen(say('en', 'brief.place.notMeasured', words), [one.room.id])
  const home = homeOf(c, one.room)
  const way = wayIn(c, home)
  if (way === null) return leftOpen(say('en', 'brief.place.noWayIn', words), [one.room.id])
  const rooms = [one.room.id, way.room.facts.id]
  const drawn: string[] = []
  let holds = true
  let figure: string | null = null
  if (wish.order !== null) {
    const floor = room.facts.floor
    const set = home.rooms.filter((r) => r.facts.floor === floor && (r.facts.id === room.facts.id || ranked(r, c.plan)))
    const walked = new Map<string, number>()
    for (const r of set) {
      if (r.facts.id === way.room.facts.id) walked.set(r.facts.id, length(sub(middleOf(r), way.start)))
      else {
        const route = routeBetween(c.survey, way.room.facts.id, r.facts.id, true, { start: way.start }) ?? routeBetween(c.survey, way.room.facts.id, r.facts.id)
        if (route !== null && route.length !== null) walked.set(r.facts.id, route.length)
      }
    }
    const mine = walked.get(room.facts.id)
    if (mine === undefined) return leftOpen(say('en', 'brief.place.noWalk', { ...words, entry: name(roomCalled(way.room.facts)) }), rooms)
    const lengths = [...walked.values()]
    const eq = tolerance('lengthEqual')
    const rank = 1 + lengths.filter((l) => l < mine - eq).length
    const farthest = Math.max(...lengths)
    const nearest = Math.min(...lengths)
    holds &&= wish.order === 'last' ? mine >= farthest - eq : mine <= nearest + eq
    figure = smallMetres(mine)
    const other = [...walked].find(([, l]) => (wish.order === 'last' ? l === farthest : l === nearest))![0]
    drawn.push(say('en', wish.order === 'last' ? 'brief.place.drawn.last' : 'brief.place.drawn.first', {
      rank, count: walked.size, walked: m(mine), entry: name(roomCalled(way.room.facts)), door: name(way.door),
      other: name(roomCalled(c.survey.byId.get(other)!.facts)), length: m(wish.order === 'last' ? farthest : nearest),
    }))
  }
  const here = middleOf(room)
  const d = sub(here, way.at)
  const left0 = { x: -way.inward.y, y: way.inward.x }
  const left = c.plan.yAxis === 'down' ? { x: -left0.x, y: -left0.y } : left0
  const across = dot(d, left)
  const eq = tolerance('lengthEqual')
  for (const side of wish.side) {
    if (side === 'left' || side === 'right') {
      holds &&= side === 'left' ? across > eq : across < -eq
      drawn.push(Math.abs(across) <= eq ? say('en', 'brief.place.drawn.onLine', { door: name(way.door) }) : say('en', across > 0 ? 'brief.place.drawn.left' : 'brief.place.drawn.right', { distance: m(Math.abs(across)), door: name(way.door) }))
    } else {
      const depths = home.rooms.filter((r) => r.facts.floor === room.facts.floor).flatMap((r) => r.polygon.map((p) => dot(sub(p, way.at), way.inward)))
      const near = Math.min(0, ...depths)
      const far = Math.max(...depths)
      const mid = (near + far) / 2
      const deep = dot(d, way.inward)
      holds &&= side === 'back' ? deep > mid + eq : deep < mid - eq
      drawn.push(say('en', 'brief.place.drawn.depth', { distance: m(deep), depth: m(far - near), half: say('en', deep > mid ? 'brief.place.half.back' : 'brief.place.half.front') }))
    }
  }
  return { ...base, state: holdsAs(holds, wish.level), body: say('en', 'brief.place', { ...words, drawn: drawn.join('; ') }), drawn: figure, rooms }
}

function sizeOrderLine(c: RelativeContext, wish: SizeOrderWish, where: string): RelativeLine {
  const among = wish.among === null ? null : wish.among
  const askedKey = wish.order === 'largest' ? 'brief.sizeOrder.asked.largest' : wish.order === 'smallest' ? 'brief.sizeOrder.asked.smallest' : wish.order === 'larger_than' ? 'brief.sizeOrder.asked.larger' : 'brief.sizeOrder.asked.smaller'
  const amongWords = among === null ? said('brief.sizeOrder.among.home') : said('brief.sizeOrder.among.named', { among: name(among) })
  const asked = say('en', askedKey, { word: askedWord(wish.source), among: amongWords, other: name(wish.than ?? '') })
  const base = { wish: 'size_order' as const, said: wish, asked: wish.than === null ? wish.order : `${wish.order} ${wish.than}`, unit: 'm²', where }
  const words = { room: name(wish.room), asked }
  const leftOpen = (body: string, rooms: readonly string[] = []): RelativeLine => ({ ...base, state: 'open', body, drawn: null, rooms })
  if (c.empty) return leftOpen(say('en', 'brief.place.nothing', words))
  const one = oneRoom(c, wish.room)
  if ('missing' in one) return { ...base, state: 'missed', body: say('en', 'brief.sizeOrder.notDrawn', { ...words, missing: name(wish.room) }), drawn: null, rooms: [] }
  if ('many' in one) return leftOpen(say('en', 'brief.place.many', { ...words, count: one.many.length, rooms: listed(one.many) }), one.many.map((r) => r.id))
  const room = one.room
  const area = c.netArea(room)
  if (area === null) return leftOpen(say('en', 'brief.sizeOrder.noArea', { ...words, missing: name(roomCalled(room)) }), [room.id])
  const eq = tolerance('areaEqual')
  if (wish.than !== null) {
    const others = c.roomsNamed(wish.than).filter((r) => r.id !== room.id)
    if (others.length === 0) return { ...base, state: 'missed', body: say('en', 'brief.sizeOrder.notDrawn', { ...words, missing: name(wish.than) }), drawn: m2(area), rooms: [room.id] }
    const areas = others.map((r) => ({ r, a: c.netArea(r) }))
    const unmeasured = areas.filter((x) => x.a === null)
    if (unmeasured.length > 0) return leftOpen(say('en', 'brief.sizeOrder.noArea', { ...words, missing: name(roomCalled(unmeasured[0]!.r)) }), [room.id, ...others.map((r) => r.id)])
    const holds = areas.every((x) => (wish.order === 'larger_than' ? area > x.a! + eq : area < x.a! - eq))
    const drawn = say('en', 'brief.sizeOrder.drawn.against', { area: m2(area), others: areas.map((x) => `${q(roomCalled(x.r))} ${m2(x.a!)}`).join(', ') })
    return { ...base, state: holdsAs(holds, wish.level), body: say('en', 'brief.sizeOrder', { ...words, drawn }), drawn: smallMetres(area), rooms: [room.id, ...others.map((r) => r.id)] }
  }
  let set: FloorPlan['rooms']
  if (among === null) {
    const home = homeOf(c, room)
    set = home.rooms.filter((r) => r.facts.id === room.id || ranked(r, c.plan)).map((r) => c.plan.rooms.find((x) => x.id === r.facts.id)!).filter((r) => r !== undefined)
  } else {
    const named = c.roomsNamed(among)
    const use = readUse(among)
    const ofUse = typeof use === 'string' ? c.plan.rooms.filter((r) => roomUseOf(r) === use) : []
    set = [...new Map([...named, ...ofUse, room].map((r) => [r.id, r])).values()]
  }
  if (!set.some((r) => r.id === room.id)) set = [...set, room]
  const sized = set.map((r) => ({ r, a: c.netArea(r) })).filter((x): x is { r: FloorPlan['rooms'][number]; a: number } => x.a !== null)
  const largest = wish.order === 'largest'
  const sorted = [...sized].sort((x, y) => (largest ? y.a - x.a : x.a - y.a))
  const top = sorted[0]!
  const rank = 1 + sized.filter((x) => (largest ? x.a > area + eq : x.a < area - eq)).length
  const holds = rank === 1
  const runnerUp = sorted.find((x) => x.r.id !== room.id)
  const drawn = say('en', largest ? 'brief.sizeOrder.drawn.largest' : 'brief.sizeOrder.drawn.smallest', {
    area: m2(area), rank, count: sized.length,
    top: name(roomCalled((holds ? runnerUp ?? top : top).r)), topArea: m2((holds ? runnerUp ?? top : top).a),
    next: say('en', holds ? 'brief.sizeOrder.next' : largest ? 'brief.sizeOrder.top.largest' : 'brief.sizeOrder.top.smallest'),
  })
  return { ...base, state: holdsAs(holds, wish.level), body: say('en', 'brief.sizeOrder', { ...words, drawn }), drawn: smallMetres(area), rooms: sized.map((x) => x.r.id) }
}

/** Words in a room wish's quote that say where a room is or how big beside the others. */
const RELATIVE_WORDS = /\b(?:at the (?:very )?end|(?:on|to) the (?:left|right)|at the (?:front|back)|(?:the )?(?:largest|biggest|smallest)|(?:smaller|larger|bigger) than|first (?:room|door) (?:as|when) you (?:come|go|walk) in)\b/i

/**
 * Every place and size-order line, then an open line for each room wish whose quote says where the
 * room is or how big beside the others and that no place or size-order wish names: those words are
 * not measured by the room being there.
 */
export function relativeLines(c: RelativeContext, brief: Brief): RelativeLine[] {
  const out: RelativeLine[] = []
  ;(brief.place ?? []).forEach((wish, i) => out.push(placeLine(c, wish, `place[${i}]`)))
  ;(brief.sizeOrder ?? []).forEach((wish, i) => out.push(sizeOrderLine(c, wish, `size_order[${i}]`)))
  const covered = [...(brief.place ?? []), ...(brief.sizeOrder ?? [])].map((w) => w.room.trim().toLowerCase())
  brief.rooms.forEach((wish, i) => {
    if (wish.quote === null || wish.name === null) return
    const found = RELATIVE_WORDS.exec(wish.quote)
    if (found === null || covered.includes(wish.name.trim().toLowerCase())) return
    out.push({
      state: 'open', wish: 'room', said: { level: null, source: wish.source, quote: wish.quote },
      body: say('en', 'brief.relative.unmeasured', { room: name(wish.name), words: name(found[0]) }),
      asked: null, drawn: null, unit: null, rooms: c.roomsNamed(wish.name).map((r) => r.id), where: `rooms[${i}]`,
    })
  })
  return out
}
