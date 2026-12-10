/**
 * A scale figure from its recipe (LIN-3): recipe in, outline out.
 *
 * Every input a figure takes is a seeded draw: PCG32 (M. E. O'Neill, "PCG: A Family of Simple Fast
 * Space-Efficient Statistically Good Algorithms for Random Number Generation", 2014), keyed by
 * the recipe, its version, the drawing's seed, the figure's slot and the draw's name. The slot
 * names where the figure stands by what the plan knows there (`room/kitchen#run-1`), never by a
 * running count, so a change elsewhere in the plan draws no figure again. The recipe is worked
 * out by the recipe language; its parts (skeleton, pose, clothing, carry) are made here, and a
 * recipe that uses others (a pair, an audience) places each of them on the floor where its gap
 * says, each drawn from its own slot.
 *
 * The figure's own frame: x across, y the way it faces, z up, its origin on the floor at its
 * feet. A projection takes that frame to the drawing; the outline is worked out there and is
 * thinned to the drawing's scale.
 */
import { drawKey, drawOne, workOut, type PlainStep, type ReadRecipe, type Value } from '../recipes'
import { cosDeg, sinDeg } from '../recipes/maths'
import { figureRecipe } from './library'
import { bodyHulls, clothingHulls, posed, thingPieces, type Ball, type Hull, type Proportions, type Rim, type V3 } from './body'
import { FIGURE_LIMITS } from './limits'
import { finished, join, roundedRings, seenHull, seenRim, type Projection } from './outline'
import type { Box, Point } from './types'
import type { Polygon } from 'polygon-clipping'

/** What a figure is asked to be. */
export interface FigureAsk {
  /** A base recipe's id, `figure/standing`. */
  readonly recipe: string
  /** The drawing's seed: a whole number from 0 to 2^53 − 1. */
  readonly seed: number
  /** Where it stands, by what the plan knows there; its draws are keyed by it. */
  readonly slot: string
  /** Values set in place of their draws, or inputs: what it does (`act`), the seat it sits on. */
  readonly values?: Readonly<Record<string, Value>>
  /** How the figure's own frame lands on the drawing. */
  readonly projection: Projection
  /** The drawing's scale, 100 for 1:100: the outline is thinned to the paper's tolerance at it. */
  readonly scale: number
  /** It stands indoors, where no one carries an open umbrella. */
  readonly indoors?: boolean
}

/** One person of a figure. */
export interface Person {
  readonly recipe: string
  readonly stature: number
  readonly act: string
  /** Where it stands in the figure's frame, and its turn there, degrees counter-clockwise. */
  readonly at: V3
  readonly turn: number
  /** The height of its lower sole in the figure's frame, where it has a foot down; null in a wheelchair or on a bicycle. */
  readonly soles: number | null
}

/** A figure's outline, its origin at its feet. */
export interface FigureShape {
  readonly recipe: string
  readonly rings: readonly (readonly Point[])[]
  readonly people: readonly Person[]
  readonly box: Box
}

/** What one person of a figure is made of, once worked out. */
interface Made {
  readonly person: Person
  readonly body: Hull[]
  readonly clothes: Hull[]
  readonly things: Hull[]
  readonly rims: Rim[]
}

/** A slot as a draw's key can hold it. */
const keyOf = (slot: string): string => slot.replace(/\|/g, '/')

/** Every design draw of a recipe for one figure: the given values, else a draw keyed by the slot. */
export function figureValues(read: ReadRecipe, seed: number, slot: string, given: Readonly<Record<string, Value>> = {}): Record<string, Value> {
  const recipe = read.recipe
  const values: Record<string, Value> = {}
  for (const [name, draw] of Object.entries(recipe.design ?? {})) {
    values[name] = Object.hasOwn(given, name) ? given[name]! : drawOne(draw, drawKey(recipe.recipe, recipe.version, seed, keyOf(slot), name))
  }
  for (const name of Object.keys(recipe.inputs ?? {})) if (Object.hasOwn(given, name)) values[name] = given[name]!
  return values
}

const num = (v: Value | undefined, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const word = (v: Value | undefined, fallback: string): string => (typeof v === 'string' ? v : fallback)

/** Turns a point about z, `deg` counter-clockwise, then moves it by `at`. */
function placed(q: V3, deg: number, at: V3): V3 {
  const c = cosDeg(deg)
  const s = sinDeg(deg)
  return [q[0] * c - q[1] * s + at[0], q[0] * s + q[1] * c + at[1], q[2] + at[2]]
}

function placedHull(h: Hull, deg: number, at: V3): Hull {
  return { balls: h.balls.map((b): Ball => ({ c: placed(b.c, deg, at), r: b.r })), points: h.points.map((p) => placed(p, deg, at)) }
}

function placedRim(r: Rim, deg: number, at: V3): Rim {
  return { ...r, centre: placed(r.centre, deg, at), u: placed(r.u, deg, [0, 0, 0]), v: placed(r.v, deg, [0, 0, 0]) }
}

/** The people of a recipe worked out for one figure, each made of its pieces in the figure's frame. */
function made(id: string, seed: number, slot: string, given: Readonly<Record<string, Value>>, at: V3, turn: number, depth: number, indoors = false): Made[] {
  if (depth > 4) throw new RangeError('figures/too-deep')
  const read = figureRecipe(id)
  const values = figureValues(read, seed, slot, given)
  const worked = workOut(read, { values, design: seed, instance: keyOf(slot) })
  if (!worked.ok) throw new RangeError('figures/refused')
  const out: Made[] = []
  let skeleton: Record<string, Value> | null = null
  let pose: Record<string, Value> = {}
  const clothing: Record<string, Value>[] = []
  let carry: Record<string, Value> = {}
  for (const step of worked.steps as readonly PlainStep[]) {
    if ('use' in step) {
      const gap = step.place && Array.isArray(step.place['gap']) ? (step.place['gap'] as V3) : ([0, 0, 0] as V3)
      out.push(...made(step.use, seed, `${slot}/${step.name}`, step.values, placed(gap, turn, at), turn, depth + 1, indoors))
    } else if ('part' in step && 'values' in step) {
      if (step.part === 'skeleton') skeleton = { ...step.values }
      else if (step.part === 'pose') pose = { ...step.values }
      else if (step.part === 'clothing') clothing.push({ ...step.values })
      else if (step.part === 'carry') carry = { ...step.values }
    }
  }
  if (skeleton) {
    const p: Proportions = {
      stature: num(skeleton['stature'], 1.7),
      eye: num(skeleton['eye'], 0.935),
      shoulder: num(skeleton['shoulder'], 0.82),
      hip: num(skeleton['hip'], 0.52),
      knee: num(skeleton['knee'], 0.285),
      breadth: num(skeleton['breadth'], 0.285),
      build: num(skeleton['build'], 1),
      head: num(skeleton['head'], 0.13),
    }
    const hand: 1 | -1 = num(pose['hand'], 1) < 0 ? -1 : 1
    const carried = word(carry['thing'], 'none')
    const thing = indoors && carried === 'umbrella' ? 'none' : carried
    const act = word(pose['act'], 'stand')
    const joints = posed(p, {
      act,
      phase: num(pose['phase'], 0),
      weight: num(pose['weight'], 0),
      stoop: num(pose['stoop'], 0),
      seat: num(pose['seat'], 0.44),
      rise: num(pose['rise'], 0),
      going: num(pose['going'], 0.28),
      hand,
      holding: thing,
    })
    const own = turn + num(pose['turn'], 0)
    const things = thingPieces(joints, thing, num(carry['hand'], hand) < 0 ? -1 : 1)
    out.push({
      person: { recipe: id, stature: p.stature, act, at, turn: own, soles: act === 'wheelchair' || act === 'ride' ? null : at[2] + Math.min(joints.sole[0], joints.sole[1]) },
      body: bodyHulls(joints).map((h) => placedHull(h, own, at)),
      clothes: clothing.flatMap((c) => clothingHulls(joints, word(c['kind'], 'none'), num(c['length'], 0.5))).map((h) => placedHull(h, own, at)),
      things: things.hulls.map((h) => placedHull(h, own, at)),
      rims: things.rims.map((r) => placedRim(r, own, at)),
    })
  }
  return out
}

const ring = (points: readonly [number, number][]): Polygon => [[...points, points[0]!]]

/** The box round rings. */
export function boxOf(rings: readonly (readonly Point[])[]): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const r of rings) {
    for (const [x, y] of r) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  return rings.length === 0 ? [0, 0, 0, 0] : [x0, y0, x1, y1]
}

/** The people a recipe makes for one figure, without drawing them. */
export function figurePeople(recipe: string, seed: number, slot: string, values: Readonly<Record<string, Value>> = {}, indoors = false): Person[] {
  return made(recipe, seed, slot, values, [0, 0, 0], 0, 0, indoors).map((m) => m.person)
}

/**
 * A figure as a drawing sees it: its body's capsules joined and rounded by two passes of corner
 * cutting, its clothes rounded the same way over it, its things as they are, all joined, thinned
 * to the paper's tolerance at the drawing's scale and put on the micrometre grid.
 */
export function buildFigure(ask: FigureAsk): FigureShape {
  const people = made(ask.recipe, ask.seed, ask.slot, ask.values ?? {}, [0, 0, 0], 0, 0, ask.indoors ?? false)
  const p = ask.projection
  const body = join(people.flatMap((m) => m.body.map((h) => ring(seenHull(h, p)))))
  const pieces: Polygon[] = [...roundedRings(body)]
  for (const m of people) {
    for (const h of m.clothes) pieces.push(...roundedRings([ring(seenHull(h, p))]))
    for (const h of m.things) pieces.push(ring(seenHull(h, p)))
    for (const r of m.rims) pieces.push(...seenRim(r, p).map(ring))
  }
  const tolerance = (FIGURE_LIMITS.paperTolerance * ask.scale) / 1000
  const rings = finished(join(pieces), tolerance)
  return { recipe: ask.recipe, rings, people: people.map((m) => m.person), box: boxOf(rings) }
}

/**
 * Seen across a drawing, a section's or an elevation's: the figure turned `deg` degrees
 * counter-clockwise (seen from above) from facing the viewer. At 0 it is seen from the front, its
 * right hand on the drawing's left; at 90 it faces the drawing's right.
 */
export function across(deg: number): Projection {
  return { x: [-cosDeg(deg), sinDeg(deg), 0], y: [0, 0, 1] }
}

/** Seen from above, on a plan: the figure facing `facing`, a unit vector of the plan. */
export function fromAbove(facing: readonly [number, number]): Projection {
  const [fx, fy] = facing
  return { x: [fy, fx, 0], y: [-fx, fy, 0] }
}
