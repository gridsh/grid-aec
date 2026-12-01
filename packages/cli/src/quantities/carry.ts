/**
 * ARE-127: a long body (a bed, a stretcher, a coffin, a piano) carried along a route, turned
 * through each doorway on it.
 *
 * At each door or doorless opening the body comes out of a passage as deep as the clear floor in
 * front of the doorway (from the doorway's middle, square to its wall, to the room's outline on
 * the other side) and goes into the doorway as wide as its clear width (`doorClearanceOf`), then
 * out of the doorway into the room beyond, as deep as the clear floor in front of it there. It
 * gets through:
 *
 * - sideways, its length along the wall, when it is no longer than the doorway is wide and no
 *   wider than either side is deep; or
 * - turned, when it is no wider than the doorway and no longer than the longest body that turns
 *   from each passage into the next: for passages a and b and a body w wide, the least, over every
 *   angle θ between them, of a/sin θ + b/cos θ − w/(sin θ cos θ), tried every `carryTurnStep`.
 *
 * The doorway is taken as a passage as long as the body, so a short reveal lets a little more
 * through than this says, and the floor is measured between wall faces, the room's fixtures not
 * taken off. Pure: a survey in, numbers out.
 */
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { doorClearanceOf, doorWidthFor } from './doorWidth'
import { everyWay, routeBetween, type Route, type RouteStep } from './measure'
import type { Survey, SurveyRoom } from './survey'
import { crossingOf } from './walked'

/** The body carried. */
export interface Body {
  readonly length: number
  readonly width: number
}

/** One doorway on the way, as the body meets it. */
export interface CarryStep {
  readonly via: string
  readonly type: RouteStep['type']
  readonly from: string
  /** The room beyond, or null for outside. */
  readonly into: string | null
  /** False for a stair, a lift or a dividing line, which are not turned through here. */
  readonly measured: boolean
  /** The clear width; null when not measured. */
  readonly clear: number | null
  /** The clear depth in front of the doorway on each side, square to its wall; null outside or not measured. */
  readonly depthFrom: number | null
  readonly depthInto: number | null
  /** The longest body of the asked width that gets through; null when not measured, 0 when none does. */
  readonly longest: number | null
  readonly passes: boolean
  /** How it gets through: along the wall, turned, or not. */
  readonly how: 'sideways' | 'turned' | 'no' | 'not measured'
}

export interface CarryWay {
  readonly route: Route
  readonly steps: readonly CarryStep[]
  readonly passes: boolean
}

export interface Carry {
  readonly body: Body
  /** The way first found (the nearest way out, for outside). */
  readonly way: CarryWay
  /** When the first way does not pass and the trip is out: the nearest other way out that does, else null. */
  readonly other: CarryWay | null
  /** Other ways out tried, when the first did not pass. */
  readonly tried: number
}

/** The longest body `w` wide that turns from a passage `a` deep into one `b` deep; Infinity when either is open. */
export function longestTurning(a: number, b: number, w: number): number {
  if (w > Math.min(a, b) + tolerance('noLength')) return 0
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity
  const step = tolerance('carryTurnStep')
  let least = Infinity
  for (let t = step; t < Math.PI / 2; t += step) {
    const s = Math.sin(t)
    const c = Math.cos(t)
    least = Math.min(least, a / s + b / c - w / (s * c))
  }
  return Math.max(0, least)
}

/** From `from` along `dir` to the room's outline, or its holes: the first side met, in metres. */
function rayToOutline(room: Pick<SurveyRoom, 'polygon' | 'holes'>, from: Vec2, dir: Vec2): number {
  let best = Infinity
  for (const ring of [room.polygon, ...room.holes]) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      const ex = q.x - p.x
      const ey = q.y - p.y
      const den = dir.x * ey - dir.y * ex
      if (Math.abs(den) < tolerance('noArea')) continue
      const wx = p.x - from.x
      const wy = p.y - from.y
      const t = (wx * ey - wy * ex) / den
      const u = (wx * dir.y - wy * dir.x) / den
      const noLength = tolerance('noLength')
      if (t > noLength && u >= -noLength && u <= 1 + noLength) best = Math.min(best, t)
    }
  }
  return best
}

/** The clear depth in front of doorway `via` in `room`, square to its wall; null when the doorway is not found there. */
export function depthInFront(survey: Survey, room: string, via: string, other: string | null): number | null {
  const r = survey.byId.get(room)
  if (r === undefined || r.polygon.length < 3) return null
  const crossing = crossingOf(survey, r, via, other === null ? null : (survey.byId.get(other) ?? null))
  if (crossing === null) return null
  const depth = rayToOutline(r, crossing.near, crossing.inward)
  return Number.isFinite(depth) ? depth : null
}

function stepThrough(survey: Survey, route: Route, i: number, body: Body): CarryStep {
  const step = route.steps[i]!
  const from = route.rooms[i]!
  const into = i + 1 < route.rooms.length ? route.rooms[i + 1]! : null
  const base = { via: step.via, type: step.type, from, into }
  const unmeasured: CarryStep = { ...base, measured: false, clear: null, depthFrom: null, depthInto: null, longest: null, passes: true, how: 'not measured' }
  if (step.type !== 'door' && step.type !== 'opening') return unmeasured
  const clearance = doorClearanceOf(survey, step.via)
  const clear = clearance !== null ? doorWidthFor(clearance, 'clear') : step.width
  if (clear === null) return unmeasured
  const depthFrom = depthInFront(survey, from, step.via, into)
  const depthInto = into === null ? Infinity : depthInFront(survey, into, step.via, from)
  if (depthFrom === null || depthInto === null) return unmeasured
  const eps = tolerance('noLength')
  // Sideways only a body no shorter than it is wide: a doorway narrower than the body lets none through.
  const sideways = body.width <= Math.min(depthFrom, depthInto, clear) + eps ? clear : 0
  const turned = body.width <= clear + eps ? Math.min(longestTurning(depthFrom, clear, body.width), longestTurning(clear, depthInto, body.width)) : 0
  const longest = Math.max(sideways, turned)
  const how = body.length <= sideways + eps ? 'sideways' : body.length <= turned + eps ? 'turned' : 'no'
  return { ...base, measured: true, clear, depthFrom, depthInto: Number.isFinite(depthInto) ? depthInto : null, longest, passes: how !== 'no', how }
}

function carryAlong(survey: Survey, route: Route, body: Body): CarryWay {
  const steps = route.steps.map((_, i) => stepThrough(survey, route, i, body))
  return { route, steps, passes: steps.every((s) => s.passes) }
}

/**
 * The body carried from `from` to `to` (a room, or `outside`) by the route Grid takes there; null
 * when there is no route. When that way does not pass and the trip is out, the other ways out are
 * tried, nearest first.
 */
export function carryBody(survey: Survey, from: string, to: string, body: Body): Carry | null {
  const asked = body.length >= body.width ? body : { length: body.width, width: body.length }
  const route = routeBetween(survey, from, to)
  if (route === null) return null
  const way = carryAlong(survey, route, asked)
  if (way.passes || to !== 'outside') return { body: asked, way, other: null, tried: 0 }
  const others = everyWay(survey, from, 'outside').filter((r) => r.steps.at(-1)?.via !== route.steps.at(-1)?.via)
  for (const r of others) {
    const tried = carryAlong(survey, r, asked)
    if (tried.passes) return { body: asked, way, other: tried, tried: others.length }
  }
  return { body: asked, way, other: null, tried: others.length }
}
