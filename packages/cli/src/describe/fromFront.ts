/**
 * MSG-49: the home said from its front door, `grid describe --length front`, for a person who
 * knows it that way and reads no drawing. Front, back, left and right are as you stand at the
 * front door facing in; no compass point and no coordinate is said.
 *
 * The frame comes from the plan's front (C7): the outside face of the front door's stretch of
 * wall, or of the front wall's longest outside stretch (`planFacing`). A plan that names no front
 * is said from the first door the walk (VEW-9) comes in by from outside, and says so. Left and
 * right are the building's: a plan whose y runs down the page is read the right way round, as
 * the walk reads it.
 *
 * The rooms come in the walk's order, so the words follow the way round the home. Each room is
 * placed on its floor by its middle, in thirds from front to back and from left to right; a room
 * running over most of the floor's depth or width is said to. What is in each of its walls is
 * the walk's `thingsIn`, asked from the room's middle facing from the front to the back.
 *
 * Nothing here checks anything. Pure: a survey and its walk in, words out.
 */
import { dot, planFacing, poleOfInaccessibility, type Vec2 } from '@ongrid/floorplan/geometry'
import { num, say, type MessageKey, type Value, type Values } from '@ongrid/floorplan/messages'
import { wayGraph } from '../quantities/measure'
import type { Survey, SurveyRoom } from '../quantities/survey'
import { PersonNames, type Words } from './card'
import { fixtureSpots, personThing, thingsIn, type FloorWalk, type PlanWalk, type WalkStop, type WalkThing } from './walk'

/** A room whose middle is within this share of the floor's depth (or width) from its front (or left) is at the front (on the left). Words for a person, not a check. */
const THIRD = 1 / 3
/** A room that runs over this share of the floor's depth (or width) is said to run from front to back (across the whole width). Words for a person, not a check. */
const MOST = 2 / 3

/** The way into the home: from the front to the back, on the drawing. */
export interface FrontFrame {
  /** The unit direction from the front to the back. */
  readonly inward: Vec2
  /** What the front is: the front door the plan names, its front wall, or the walk's way in. */
  readonly by: 'door' | 'wall' | 'way in'
  /** The front door's id, when the front is a door. */
  readonly door: string | null
  /** The room the front door leads into. */
  readonly room: string | null
}

const leftOf = (f: Vec2): Vec2 => ({ x: -f.y, y: f.x })

/** The frame the plan's front gives, else the walk's first way in from outside; null when there is neither. */
export function frontFrame(survey: Survey, walk: PlanWalk): FrontFrame | null {
  const stops = walk.floors.flatMap((floor) => floor.stops)
  const facingOf = planFacing(survey.plan)
  const front = facingOf.front
  if (front !== null && !('missing' in front)) {
    const facing = facingOf.walls.filter((w) => w.wall === front.wall)
    let stretch = [...facing].sort((a, b) => b.to - b.from - (a.to - a.from))[0]
    if (front.part === 'opening') {
      const opening = survey.plan.openings.find((o) => o.id === front.id)
      const s = opening === undefined ? null : opening.offset + opening.width / 2
      stretch = facing.find((w) => s !== null && w.from <= s && s <= w.to) ?? stretch
    }
    if (stretch !== undefined) {
      const inward = { x: -stretch.outward.x, y: -stretch.outward.y }
      if (front.part === 'opening') {
        const room = stops.find((stop) => stop.via === front.id && stop.from === 'outside')?.room ?? null
        return { inward, by: 'door', door: front.id, room }
      }
      return { inward, by: 'wall', door: null, room: null }
    }
  }
  const way = stops.find((stop) => stop.from === 'outside' && stop.via !== null)
  if (way === undefined) return null
  const h = (way.heading * Math.PI) / 180
  return { inward: { x: Math.sin(h), y: Math.cos(h) }, by: 'way in', door: way.viaKind === 'door' ? way.via : null, room: way.room }
}

type Depth = 'front' | 'middle' | 'back' | 'whole'
type Side = 'left' | 'middle' | 'right' | 'whole'

/** Where a room lies on its floor, in the frame. */
export interface FrontPlace {
  readonly depth: Depth
  readonly side: Side
  /** Its size from left to right and from front to back. */
  readonly wide: number
  readonly deep: number
}

interface Span {
  readonly lo: number
  readonly hi: number
}

const spanOf = (points: readonly Vec2[], along: (p: Vec2) => number): Span => {
  const values = points.map(along)
  return { lo: Math.min(...values), hi: Math.max(...values) }
}

function share<T extends string>(room: Span, middle: number, floor: Span, low: T, high: T): T | 'middle' | 'whole' {
  const size = floor.hi - floor.lo
  if (size <= 0) return 'middle'
  if ((room.hi - room.lo) / size > MOST) return 'whole'
  const at = (middle - floor.lo) / size
  return at < THIRD ? low : at > 1 - THIRD ? high : 'middle'
}

/** A room's place on its floor: `floorPoints` are every point of the floor's rooms. */
export function frontPlace(room: SurveyRoom, floorPoints: readonly Vec2[], frame: FrontFrame, mirror: number): FrontPlace {
  const f = frame.inward
  const l = leftOf(f)
  const depthOf = (p: Vec2): number => dot(p, f)
  // Left is +: mirrored, the drawing's left is the building's right.
  const leftward = (p: Vec2): number => mirror * dot(p, l)
  const middle = poleOfInaccessibility(room.polygon, undefined, room.holes).point
  const deep = spanOf(room.polygon, depthOf)
  const across = spanOf(room.polygon, leftward)
  const floorDeep = spanOf(floorPoints, depthOf)
  const floorAcross = spanOf(floorPoints, leftward)
  const depth = share(deep, depthOf(middle), floorDeep, 'front', 'back')
  // Across from left (the high side) to right.
  const flipped = share({ lo: -across.hi, hi: -across.lo }, -leftward(middle), { lo: -floorAcross.hi, hi: -floorAcross.lo }, 'left', 'right')
  return { depth, side: flipped, wide: across.hi - across.lo, deep: deep.hi - deep.lo }
}

/** A length in metres: two decimals at most, no trailing zeros. */
function m(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(Object.is(rounded, -0) ? 0 : rounded)
}
const fig = (value: number): Value => num(m(value))
const t = (w: Words, key: MessageKey, values?: Values): string => say(w.language, key, values, w.options)

function whereWords(place: FrontPlace, w: Words): string {
  if (place.depth === 'middle' && place.side === 'middle') return t(w, 'describe.home.where.centre')
  if (place.depth === 'whole' && place.side === 'whole') return t(w, 'describe.home.where.all')
  return t(w, 'describe.home.where', { depth: t(w, `describe.home.depth.${place.depth}`), side: t(w, `describe.home.side.${place.side}`) })
}

function cameWords(stop: WalkStop, floor: FloorWalk, frame: FrontFrame, names: PersonNames, w: Words): string {
  if (stop.from === null) return t(w, floor.start === 'stair' ? 'describe.home.came.stair' : 'describe.home.came.start')
  const wide: Values = stop.viaWidth === null ? {} : { width: fig(stop.viaWidth) }
  const via =
    stop.viaKind === null
      ? ''
      : stop.viaKind === 'open side'
        ? t(w, 'describe.walk.via.openSide')
        : t(w, `describe.walk.via.${stop.viaKind === 'door' ? 'door' : 'opening'}${stop.viaWidth === null ? '' : '.wide'}` as MessageKey, wide)
  if (stop.from === 'outside') return stop.via !== null && stop.via === frame.door ? t(w, 'describe.home.came.frontDoor') : t(w, 'describe.home.came.outside', { via })
  return t(w, 'describe.home.came.room', { room: names.room(stop.from), via })
}

const WALL_KEY: Record<'front' | 'back' | 'left' | 'right', MessageKey> = {
  front: 'describe.home.wall.front',
  back: 'describe.home.wall.back',
  left: 'describe.home.wall.left',
  right: 'describe.home.wall.right',
}

/** The home from its front door, in the person's words. */
export function frontText(survey: Survey, walk: PlanWalk, w: Words): string {
  const lines: string[] = []
  const frame = frontFrame(survey, walk)
  if (frame === null) {
    lines.push(t(w, 'describe.home.none'))
    return `${lines.join('\n')}\n`
  }
  const names = new PersonNames(survey.facts, w)
  const room = frame.room === null ? '' : names.room(frame.room)
  lines.push(frame.by === 'door' ? t(w, 'describe.home.intro.door', { room }) : frame.by === 'wall' ? t(w, 'describe.home.intro.wall') : t(w, 'describe.home.intro.wayIn', { room }))
  lines.push(t(w, frame.door === null ? 'describe.home.frame.wall' : 'describe.home.frame.door'))
  lines.push(t(w, 'describe.home.sizes'))
  if (walk.floors.length > 1) lines.push(t(w, 'describe.home.floors'))
  const mirror = walk.mirrored ? -1 : 1
  const fixtures = fixtureSpots(survey)
  const thing = (x: WalkThing): string => (x.id === frame.door ? t(w, 'describe.home.thing.frontDoor') : personThing(x, names, w))
  for (const floor of walk.floors) {
    lines.push('')
    if (floor.repeats !== null) {
      lines.push(t(w, 'describe.home.repeats', { floor: names.floor(floor.floor), of: names.floor(floor.repeats) }))
      continue
    }
    lines.push(t(w, floor.stops.length === 1 ? 'describe.home.floor.one' : 'describe.home.floor.many', { floor: names.floor(floor.floor), count: floor.stops.length }))
    const floorPoints = survey.rooms.filter((r) => r.facts.floor === floor.floor && r.facts.zoneOf === undefined).flatMap((r) => r.polygon)
    const ways = wayGraph(survey, floor.floor)
    floor.stops.forEach((stop, i) => {
      const at = survey.byId.get(stop.room)
      if (at === undefined || at.polygon.length < 3) return
      const place = frontPlace(at, floorPoints, frame, mirror)
      lines.push(
        t(w, 'describe.home.room', {
          n: i + 1,
          room: names.room(stop.room),
          where: whereWords(place, w),
          wide: fig(place.wide),
          deep: fig(place.deep),
          area: num((Math.round(stop.area * 10) / 10).toFixed(1)),
          came: cameWords(stop, floor, frame, names, w),
        })
      )
      const middle = poleOfInaccessibility(at.polygon, undefined, at.holes).point
      const things = thingsIn(survey, ways, at, middle, frame.inward, null, mirror, fixtures)
      // Facing from the front to the back: ahead is the room's back wall, behind it its front wall.
      const walls = { front: things.behind, back: things.ahead, left: things.left, right: things.right }
      for (const side of ['front', 'left', 'right', 'back'] as const) {
        if (walls[side].length > 0) lines.push(`   ${t(w, WALL_KEY[side], { things: walls[side].map(thing).join(t(w, 'join.semicolon')) })}`)
      }
      if (things.inRoom.length > 0) lines.push(`   ${t(w, 'describe.home.inRoom', { things: things.inRoom.map(thing).join(t(w, 'join.semicolon')) })}`)
    })
    if (floor.notReached.length > 0) lines.push(t(w, 'describe.walk.notReached', { rooms: floor.notReached.map((id) => names.room(id)).join(t(w, 'join.comma')) }))
  }
  lines.push('')
  lines.push(t(w, 'describe.home.close'))
  return `${lines.join('\n')}\n`
}
