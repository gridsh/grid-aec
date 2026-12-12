/**
 * SHT-67: a tag on every wall segment, the name the plans, the take-off and the schedules print
 * for it. Grid's ids never show; the tag does.
 *
 * - A segment is a stretch of one wall between its junctions: the places where another wall
 *   meets it, its end on this wall's line (a T, drawn to the centre line or to the face, as the
 *   joints read it: within half the thicker wall and `gap`), or crossing it (an X). A wall that
 *   nothing meets is one segment. Dividing lines and railings are no walls here. The numbers are
 *   the building after the work.
 * - Each wall gets a number, its segments a letter when it has more than one: `W03`, or `W03a`,
 *   `W03b`. On each floor the outside walls (those facing outside, and party walls) come first,
 *   clockwise round the building from its north-west corner (the plan's north, else the top of
 *   the drawing), each piece of the building in turn; then every other wall, in the order the
 *   plan lists them, so a wall added to the plan takes the next number and moves no other.
 * - The floors in order (`planFloors`) each take a block of numbers: the first from W01, the
 *   next from W101, and so on (a block of a thousand when a floor has a hundred walls or more), so
 *   a wall added on one floor moves no tag on another.
 * - An outside wall's letters run clockwise; another wall's from its north-west end.
 *
 * SHT-91: one tag, one meaning.
 *
 * - The tags take a stem no door, window or opening mark of the plan begins with, and that no
 *   type id or build-up id read as a mark begins with (`wallTagStem`): the first of
 *   `WALL_TAG_STEMS` that is free. A plan whose openings are marked `D1`, `W1` has wall tags
 *   `WT01`; one whose openings are marked otherwise has `W01`.
 * - A plan with phases is tagged from the whole work, whichever state is drawn. A wall that
 *   stands after the work has its tag after it on every plan, the existing and demolition plans
 *   too, with the segments it has after the work. A wall the work removes has a tag of its own
 *   stem (`removedWallTags`): `X01`, `X02` and on, in the order the plan lists them, floor by
 *   floor in blocks as the others, its segments lettered by the walls that meet it before the
 *   work; the stem is the first of `REMOVED_TAG_STEMS` that is free. So no tag names a removed
 *   wall on one plan and a wall after the work on another. A plan read in one state finds the
 *   plan it was read from with `planReadFrom`.
 *
 * So the tags are stable: a change that leaves a wall's junctions as they were keeps its tag. A
 * door moved, a window resized, a room renamed change none; a wall added that meets `W03` cuts it
 * into `W03a` and `W03b`, takes the next free number itself, and moves nothing else. A first mark
 * that begins with the stem (the plan's first window, in a plan that had none) moves the stem.
 *
 * The tags are worked out from the plan every time and never stored. Pure: a plan in, tags out.
 */
import type { FloorPlan, Wall } from './plan'
import { indexPlan } from './plan'
import { planFloors, planForFloor } from './floors'
import { planHasPhases, planInState, planReadFrom } from './phases'
import { DEFAULT_LANGUAGE, readLanguage } from '../messages/languages'
import { say } from '../messages/say'
import { planWallSides, stretchAt, type WallSides } from './exposure'
import { planOrientation, directionOfTurn } from './orientation'
import { slabOutline, outlineKnown } from './outline'
import { wallJoints } from './joints'
import { curveFault, wallCurve } from './arc'
import { keptFor } from './kept'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, cross, dot, fromTuple, scale, signedArea, sub } from './vec2'
import { boxIndex, boxOfPoints, widenBox } from './boxIndex'
import { wallAxis, wallFrameAt, wallLength } from './wall'

/** One segment of a wall, and the tag that names it. */
export interface WallTag {
  /** What prints: `W03`, or `W03a`, `W03b` for the segments of a wall cut by junctions. */
  readonly tag: string
  /** The wall's number, shared by its segments. */
  readonly number: number
  /** The segment's letter, empty for a wall of one segment. */
  readonly letter: string
  /** The wall, by id: for the code that reads the tags. It never prints. */
  readonly wall: string
  readonly floor: string
  /** Whether the wall is an outside wall: one facing outside, or a party wall. */
  readonly outside: boolean
  /** Where the segment runs along the wall's centre line, in metres from the wall's start. */
  readonly from: number
  readonly to: number
  /** Its length along the centre line, in metres. */
  readonly length: number
  /** The centre line's points at `from`, at `to` and halfway, on the plan. */
  readonly start: Vec2
  readonly end: Vec2
  readonly middle: Vec2
  readonly thickness: number
  /** On an outside wall, the unit normal from the centre line to the outside face; null on any other. */
  readonly outward: Vec2 | null
  /**
   * On an outside wall, the outside face's ends at `from` and at `to`: at a corner of the wall's
   * own, the corner of its face, as the joints cut it. Null on any other wall.
   */
  readonly face: readonly [Vec2, Vec2] | null
}

/** The plan's compass: north and east as unit directions on the plan (north the top of the drawing when the plan states none). */
export interface CompassAxes {
  readonly north: Vec2
  readonly east: Vec2
  /** Whether the plan states its north. */
  readonly stated: boolean
}

export function compassAxes(plan: Pick<FloorPlan, 'north' | 'yAxis'>): CompassAxes {
  const orientation = planOrientation(plan)
  const north = directionOfTurn(orientation.north ?? (orientation.yAxis === 'down' ? 180 : 0))
  // With y up, east is north turned a quarter clockwise; a drawing whose y runs down is the mirror.
  const east = orientation.yAxis === 'up' ? { x: north.y, y: -north.x } : { x: -north.y, y: north.x }
  return { north, east, stated: orientation.north !== null }
}

/**
 * SHT-91: the stems a wall's tag may take, in the order they are tried: the first that no mark of
 * the plan begins with is taken (`wallTagStem`), and the last when every one is.
 */
export const WALL_TAG_STEMS = ['W', 'WT', 'WL', 'WS', 'WA'] as const

/** SHT-91: the stems a removed wall's tag may take, in the same way. */
export const REMOVED_TAG_STEMS = ['X', 'XW', 'XT', 'XR'] as const

/** A mark as its letters before its number read: `W17`, `WT-2`, `D04a`. */
const MARK_SHAPE = /^([A-Za-z]{1,3})[-.]?\d{1,4}[A-Za-z]{0,2}$/

/** A mark's or an id's letters before its number, in capitals (`W` of `W17`, `WT` of `WT-2`); null for one that reads as no mark. */
export function markStem(text: string): string | null {
  const found = MARK_SHAPE.exec(text.trim())
  return found === null ? null : found[1]!.toUpperCase()
}

/**
 * The letters before the number of every mark the plan's doors, windows and openings carry (the
 * mark one states, else its kind's letter, as the schedule gives it, `D`, `W`, `O` in English),
 * and of every door, window and wall type id and build-up id that reads as a mark.
 */
export function planMarkStems(plan: Pick<FloorPlan, 'openings' | 'display' | 'types' | 'buildUps'>): Set<string> {
  const language = readLanguage(plan.display?.language) ?? DEFAULT_LANGUAGE
  const letters = { door: say(language, 'schedule.mark.door'), window: say(language, 'schedule.mark.window'), opening: say(language, 'schedule.mark.opening') }
  const stems = new Set<string>()
  for (const opening of plan.openings) {
    const stated = opening.properties?.['mark']
    const own = typeof stated === 'string' && stated.trim() !== '' ? markStem(stated) : null
    stems.add(own ?? letters[opening.type].toUpperCase())
  }
  const ids = [...(plan.types?.walls ?? []), ...(plan.types?.doors ?? []), ...(plan.types?.windows ?? []), ...(plan.buildUps ?? [])].map((type) => type.id)
  for (const id of ids) {
    const stem = markStem(id)
    if (stem !== null) stems.add(stem)
  }
  return stems
}

/** The first stem of a list that no stem taken begins with; the last when each is. */
function freeStem(stems: readonly string[], taken: ReadonlySet<string>): string {
  return stems.find((stem) => ![...taken].some((mark) => mark.startsWith(stem))) ?? stems.at(-1)!
}

/** SHT-91: the stem the plan's wall tags take: `W`, or `WT` in a plan whose marks begin with W. */
export function wallTagStem(plan: FloorPlan): string {
  return numberingOf(plan).stem
}

/** Every wall segment of the plan after the work with its tag, floor by floor, in tag order. */
export function wallTags(plan: FloorPlan): readonly WallTag[] {
  return keptFor(plan, 'wallTags', () => {
    const numbering = numberingOf(plan)
    return numbering.floors.flatMap((floor) => floorTags(numbering, floor))
  })
}

/**
 * The tags of one floor's walls after the work, in tag order: the same as `wallTags` gives that
 * floor, working out that floor alone, and kept with a frozen plan so each drawing of the floor
 * reuses them.
 */
export function wallTagsOn(plan: FloorPlan, floor: string): readonly WallTag[] {
  const numbering = numberingOf(plan)
  if (!numbering.floors.includes(floor)) return []
  return keptFor(numbering.source, `wallTagsOn:${floor}`, () => floorTags(numbering, floor))
}

/** SHT-91: every segment of a wall the work removes, with its tag, floor by floor; none in a plan with no phases. */
export function removedWallTags(plan: FloorPlan): readonly WallTag[] {
  const numbering = numberingOf(plan)
  return numbering.floors.flatMap((floor) => removedTagsOn(numbering, floor))
}

/**
 * SHT-91: the tags a drawing of the plan prints on a floor: each wall it holds there, by its tag
 * after the work (`wallTagsOn`), and each it holds that the work removes, by its own
 * (`removedWallTags`). A plan read in one state (the existing plan, the demolition plan) gives the
 * same tag to each wall as the plan after the work.
 */
export function drawnWallTagsOn(plan: FloorPlan, floor: string): readonly WallTag[] {
  const numbering = numberingOf(plan)
  if (numbering.before === null && numbering.source === plan) return wallTagsOn(plan, floor)
  return keptFor(plan, `drawnWallTagsOn:${floor}`, () => {
    if (!numbering.floors.includes(floor)) return []
    const held = new Set(planForFloor(plan, floor).walls.map((wall) => wall.id))
    return [...wallTagsOn(plan, floor), ...removedTagsOn(numbering, floor)].filter((tag) => held.has(tag.wall))
  })
}

/** The letter of a wall's n-th segment, counted from 0: a to z, then aa, ab and on. */
export function segmentLetter(n: number): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz'
  let out = ''
  let k = n
  do {
    out = letters[k % 26]! + out
    k = Math.floor(k / 26) - 1
  } while (k >= 0)
  return out
}

/** A wall that has a body to tag: not a dividing line or a railing, with a length and finite numbers. */
function tagged(wall: Wall): boolean {
  if (wall.virtual === true || wall.railing === true) return false
  if (!(wall.thickness > 0) || !Number.isFinite(wall.thickness)) return false
  if (![...wall.start, ...wall.end].every(Number.isFinite)) return false
  if (curveFault(wall) !== null) return false
  if (wallCurve(wall)?.closed !== true && wall.start[0] === wall.end[0] && wall.start[1] === wall.end[1]) return false
  return true
}

/** One floor's walls laid out to be numbered: each wall's segments and whether it is outside. */
interface Laid {
  readonly wall: Wall
  readonly cuts: readonly number[]
  readonly length: number
  readonly outside: boolean
}

/** How a plan's floors are numbered: each floor's block, and the digits of the ground floor's numbers. */
interface Numbering {
  /** The plan the tags are worked out from: the one the plan asked was read from. */
  readonly source: FloorPlan
  /** The building after the work. */
  readonly plan: FloorPlan
  /** The building before the work, in a plan with phases; null in one with none. */
  readonly before: FloorPlan | null
  /** The walls that stand before the work and not after it, by id. */
  readonly removed: ReadonlySet<string>
  readonly compass: CompassAxes
  readonly floors: readonly string[]
  readonly digits: number
  readonly block: number
  readonly removedDigits: number
  readonly removedBlock: number
  readonly stem: string
  readonly removedStem: string
}

/** The digits a floor's numbers take: two, or more when a floor has a hundred to number or more. */
const digitsFor = (most: number): number => Math.max(2, String(most).length)

function numberingOf(asked: FloorPlan): Numbering {
  const source = planReadFrom(asked)
  return keptFor(source, 'wallTagNumbering', () => {
    const plan = planInState(source, 'after')
    const floors = planFloors(plan).map((floor) => floor.id)
    // Each floor's block holds its most walls: 100 numbers, or 1,000 when a floor has a hundred.
    const digits = digitsFor(Math.max(0, ...floors.map((floor) => planForFloor(plan, floor).walls.filter(tagged).length)))
    const before = planHasPhases(source) ? planInState(source, 'before') : null
    const after = new Set(plan.walls.map((wall) => wall.id))
    const removed = new Set((before?.walls ?? []).filter((wall) => !after.has(wall.id) && tagged(wall)).map((wall) => wall.id))
    const removedOn = (floor: string): number => (before === null || removed.size === 0 ? 0 : planForFloor(before, floor).walls.filter((wall) => removed.has(wall.id)).length)
    const removedDigits = digitsFor(Math.max(0, ...floors.map(removedOn)))
    const taken = planMarkStems(source)
    return {
      source,
      plan,
      before,
      removed,
      compass: compassAxes(plan),
      floors,
      digits,
      block: 10 ** digits,
      removedDigits,
      removedBlock: 10 ** removedDigits,
      stem: freeStem(WALL_TAG_STEMS, taken),
      removedStem: freeStem(REMOVED_TAG_STEMS, taken),
    }
  })
}

function floorTags(numbering: Numbering, floor: string): WallTag[] {
  const f = numbering.floors.indexOf(floor)
  const laid = layFloor(numbering.plan, floor, numbering.compass)
  return laid.order.flatMap((wall, i) => {
    const number = f * numbering.block + i + 1
    const text = f === 0 ? String(number).padStart(numbering.digits, '0') : String(number)
    return segmentsOf(wall, laid, number, `${numbering.stem}${text}`, numbering.compass)
  })
}

/** The removed walls of a floor, in the order the plan lists them, each cut by the walls that meet it before the work. */
function removedTagsOn(numbering: Numbering, floor: string): WallTag[] {
  const { before, removed } = numbering
  if (before === null || removed.size === 0) return []
  return keptFor(numbering.source, `removedWallTagsOn:${floor}`, () => {
    const f = numbering.floors.indexOf(floor)
    const laid = layFloor(before, floor, numbering.compass)
    const byId = new Map(laid.order.map((w) => [w.wall.id, w] as const))
    const listed = planForFloor(before, floor).walls.filter((wall) => removed.has(wall.id) && byId.has(wall.id))
    return listed.flatMap((wall, i) => {
      const number = f * numbering.removedBlock + i + 1
      const text = f === 0 ? String(number).padStart(numbering.removedDigits, '0') : String(number)
      return segmentsOf(byId.get(wall.id)!, laid, number, `${numbering.removedStem}${text}`, numbering.compass)
    })
  })
}

interface LaidFloor {
  readonly floor: string
  readonly order: readonly Laid[]
  readonly sides: ReadonlyMap<string, WallSides>
  readonly joints: ReturnType<typeof wallJoints>
  readonly rings: readonly Ring[]
}

/** One floor's walls in numbering order: the outside walls round the building, then the rest as listed. */
function layFloor(plan: FloorPlan, floor: string, compass: CompassAxes): LaidFloor {
  const slice = planForFloor(plan, floor)
  const walls = slice.walls.filter(tagged)
  const sides = planWallSides(indexPlan(slice))
  const joints = wallJoints(walls, plan)
  const cuts = junctions(walls)
  const laid: Laid[] = walls.map((wall, i) => {
    const exposure = sides.get(wall.id)?.exposure
    return { wall, cuts: cuts[i]!, length: wallLength(wall), outside: exposure === 'exterior' || exposure === 'separating' }
  })
  const rings = outlineRings(plan, floor, compass)
  const outside = laid.filter((w) => w.outside)
  const placed = outside.map((w, i) => {
    const middle = w.length / 2
    const frame = wallFrameAt(w.wall, middle)
    const way = outwardSign(w.wall, sides.get(w.wall.id), middle, rings, frame)
    const facePoint = add(frame.point, scale(frame.normal, (way * w.wall.thickness) / 2))
    const on = onRing(facePoint, rings, w.wall.thickness / 2 + tolerance('gap'))
    const en = toCompass(frame.point, compass)
    return { w, i, on, en }
  })
  placed.sort((a, b) => {
    if (a.on !== null && b.on !== null) return a.on.ring - b.on.ring || a.on.along - b.on.along || a.i - b.i
    if (a.on !== null || b.on !== null) return a.on !== null ? -1 : 1
    // Off the outline (round a courtyard): north first, then west.
    return b.en.n - a.en.n || a.en.e - b.en.e || a.i - b.i
  })
  return { floor, order: [...placed.map((p) => p.w), ...laid.filter((w) => !w.outside)], sides, joints, rings }
}

/** A point in the compass's terms: how far east and how far north. */
function toCompass(p: Vec2, compass: CompassAxes): { e: number; n: number } {
  return { e: dot(p, compass.east), n: dot(p, compass.north) }
}

/** One piece of the building's outline, clockwise from its north-west corner, with how far round each corner is. */
interface Ring {
  readonly points: readonly Vec2[]
  readonly along: readonly number[]
}

/**
 * The outer edges of the floor's outline (`slabOutline`), each clockwise from its north-west
 * corner, the pieces from the north-west one. None when the floor's walls close no floor.
 */
function outlineRings(plan: FloorPlan, floor: string, compass: CompassAxes): Ring[] {
  const outline = slabOutline(plan, floor, new Set())
  if (!outlineKnown(outline)) return []
  const rings = outline.pieces.map((piece) => {
    const raw = piece[0]!.map(([x, y]) => ({ x, y }))
    const open = raw.length > 1 && raw[0]!.x === raw.at(-1)!.x && raw[0]!.y === raw.at(-1)!.y ? raw.slice(0, -1) : raw
    const inCompass = open.map((p) => toCompass(p, compass))
    // Clockwise as a compass reads it: a ring that turns the other way is read backwards.
    const clockwise = signedArea(inCompass.map((p) => ({ x: p.e, y: p.n }))) < 0 ? open : [...open].reverse()
    const first = northWestIndex(clockwise, compass)
    const points = [...clockwise.slice(first), ...clockwise.slice(0, first)]
    const along: number[] = [0]
    for (let i = 1; i <= points.length; i++) {
      const a = points[i - 1]!
      const b = points[i % points.length]!
      along.push(along[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y))
    }
    return { points, along }
  })
  return rings.sort((a, b) => {
    const pa = toCompass(a.points[0]!, compass)
    const pb = toCompass(b.points[0]!, compass)
    return pb.n - pb.e - (pa.n - pa.e) || pb.n - pa.n
  })
}

/**
 * The outside corners of a floor of the building after the work: each piece of its outline's outer
 * edge, clockwise from its north-west corner, the pieces from the north-west one, as the outside
 * walls are numbered. A corner where the edge runs on straight is none.
 */
export function outlineCorners(plan: FloorPlan, floor: string): Vec2[][] {
  const after = planInState(plan, 'after')
  return outlineRings(after, floor, compassAxes(after)).map((ring) =>
    ring.points.filter((p, i) => {
      const a = ring.points[(i + ring.points.length - 1) % ring.points.length]!
      const b = ring.points[(i + 1) % ring.points.length]!
      const run = sub(b, a)
      const long = Math.hypot(run.x, run.y)
      return long <= tolerance('noLength') || Math.abs(cross(run, sub(p, a))) / long > tolerance('sameFace')
    })
  )
}

/** The corner furthest north-west: the most north less east, the more northern of two that tie. */
export function northWestIndex(points: readonly Vec2[], compass: CompassAxes): number {
  let best = 0
  const near = tolerance('joint')
  points.forEach((p, i) => {
    const a = toCompass(p, compass)
    const b = toCompass(points[best]!, compass)
    const lead = a.n - a.e - (b.n - b.e)
    if (lead > near || (Math.abs(lead) <= near && a.n > b.n + near)) best = i
  })
  return best
}

/** Where a point lies round the outline: which piece and how far round, when it is within `reach` of it. */
function onRing(p: Vec2, rings: readonly Ring[], reach: number): { ring: number; along: number } | null {
  let best: { ring: number; along: number } | null = null
  let nearest = Infinity
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r]!
    const n = ring.points.length
    for (let i = 0; i < n; i++) {
      const a = ring.points[i]!
      const b = ring.points[(i + 1) % n]!
      const edge = sub(b, a)
      const long = Math.hypot(edge.x, edge.y)
      if (long <= tolerance('noLength')) continue
      const t = Math.max(0, Math.min(long, dot(sub(p, a), edge) / long))
      const foot = add(a, scale(edge, t / long))
      const gap = Math.hypot(p.x - foot.x, p.y - foot.y)
      if (gap <= reach && gap < nearest) {
        nearest = gap
        best = { ring: r, along: ring.along[i]! + t }
      }
    }
  }
  return best
}

/**
 * Which face of a wall is its outside one at `s` along it: +1 the face its normal points at, -1
 * the other. The face with no room on it there; else the one with no room on it for more of the
 * wall's length; else the one whose point just past it lies off the floor's outline.
 */
function outwardSign(wall: Wall, sides: WallSides | undefined, s: number, rings: readonly Ring[], frame = wallFrameAt(wall, s)): 1 | -1 {
  if (sides !== undefined) {
    const here = stretchAt(sides, s)
    if (here !== null) {
      if (here.left.length === 0 && here.right.length > 0) return 1
      if (here.right.length === 0 && here.left.length > 0) return -1
    }
    let left = 0
    let right = 0
    for (const stretch of sides.stretches) {
      const long = stretch.to - stretch.from
      if (stretch.left.length === 0 && stretch.right.length > 0) left += long
      if (stretch.right.length === 0 && stretch.left.length > 0) right += long
    }
    if (left > right) return 1
    if (right > left) return -1
  }
  const past = wall.thickness / 2 + tolerance('gap')
  const off = (way: 1 | -1): boolean => !rings.some((ring) => inside(add(frame.point, scale(frame.normal, way * past)), ring.points))
  if (off(1) && !off(-1)) return 1
  if (off(-1) && !off(1)) return -1
  return 1
}

function inside(p: Vec2, ring: readonly Vec2[]): boolean {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

/** Where a point lies along a wall's centre line and how far off it, straight or curved; null past a curve's ends. */
function alongWall(wall: Wall, p: Vec2): { s: number; off: number } | null {
  const curve = wallCurve(wall)
  if (curve === null) {
    const axis = wallAxis(wall)
    const d = sub(p, axis.start)
    return { s: dot(d, axis.dir), off: Math.abs(cross(axis.dir, d)) }
  }
  const d = sub(p, curve.centre)
  const turned = Math.atan2(d.y, d.x) - curve.startAngle
  const turn = (((turned * Math.sign(curve.sweep)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return { s: turn * curve.radius, off: Math.abs(Math.hypot(d.x, d.y) - curve.radius) }
}

/** The way a wall runs at one of its ends, away from that end. */
function leaving(wall: Wall, end: 'start' | 'end'): { at: Vec2; dir: Vec2 } {
  const long = wallLength(wall)
  const frame = wallFrameAt(wall, end === 'start' ? 0 : long)
  return { at: frame.point, dir: end === 'start' ? frame.dir : scale(frame.dir, -1) }
}

/**
 * Where each wall is cut into segments: along its centre line, the places another wall meets it
 * (its end on this wall's line, at an angle) or crosses it, away from its own ends, in order.
 */
function junctions(walls: readonly Wall[]): number[][] {
  const apart = tolerance('gap')
  const turned = tolerance('nearlyParallel')
  const lengths = walls.map(wallLength)
  const thickest = Math.max(0, ...walls.map((wall) => wall.thickness))
  // Each wall's box, its curve's points included, widened by the most a meeting end may lie off its line.
  const boxes = walls.map((wall) => {
    const curve = wallCurve(wall)
    const r = curve?.radius ?? 0
    const points = curve === null ? [fromTuple(wall.start), fromTuple(wall.end)] : [add(curve.centre, { x: -r, y: -r }), add(curve.centre, { x: r, y: r })]
    return widenBox(boxOfPoints(points), thickest / 2 + apart)
  })
  const near = boxIndex(boxes)
  const found: number[][] = walls.map(() => [])
  walls.forEach((wall, i) => {
    const long = lengths[i]!
    const curve = wallCurve(wall)
    for (const j of near.near(boxes[i]!)) {
      if (i === j) continue
      const other = walls[j]!
      const reach = Math.max(wall.thickness, other.thickness) / 2 + apart
      if (wallCurve(other)?.closed !== true) {
        for (const end of ['start', 'end'] as const) {
          const { at, dir } = leaving(other, end)
          const on = alongWall(wall, at)
          if (on === null || on.off > reach || on.s <= apart || on.s >= long - apart) continue
          const here = wallFrameAt(wall, on.s).dir
          if (Math.abs(cross(here, dir)) < turned) continue
          found[i]!.push(on.s)
        }
      }
      // Two straight walls that cross, each carrying on past the other.
      if (curve !== null || wallCurve(other) !== null) continue
      const a = wallAxis(wall)
      const b = wallAxis(other)
      const turn = cross(a.dir, b.dir)
      if (Math.abs(turn) < turned) continue
      const gap = sub(b.start, a.start)
      const s = cross(gap, b.dir) / turn
      const t = cross(gap, a.dir) / turn
      if (s > apart && s < a.length - apart && t > apart && t < b.length - apart) found[i]!.push(s)
    }
  })
  return found.map((cuts) => {
    const sorted = [...cuts].sort((a, b) => a - b)
    const kept: number[] = []
    for (const s of sorted) if (kept.length === 0 || s - kept.at(-1)! > apart) kept.push(s)
    return kept
  })
}

/** A wall's segments with their tags: its letters clockwise on an outside wall, from its north-west end on another. */
function segmentsOf(laid: Laid, floor: LaidFloor, number: number, stem: string, compass: CompassAxes): WallTag[] {
  const { wall, cuts, length: long, outside } = laid
  const stops = [0, ...cuts, long]
  const pieces = stops.slice(1).map((to, i) => ({ from: stops[i]!, to }))
  const sides = floor.sides.get(wall.id)
  const reach = floor.joints.get(wall.id)
  const frameAt = (s: number) => wallFrameAt(wall, s)
  const ways = pieces.map((piece) => (outside ? outwardSign(wall, sides, (piece.from + piece.to) / 2, floor.rings) : 1))
  // Which way the wall runs, read as the letters run.
  const startFirst = (() => {
    const a = frameAt(0)
    const b = frameAt(long)
    if (outside) {
      // Clockwise round the building, as a compass reads it, the outside lies to the left.
      const dir = toCompass(sub(b.point, a.point), compass)
      const out = toCompass(scale(a.normal, ways[0]!), compass)
      const chord = Math.hypot(dir.e, dir.n) > tolerance('noLength') ? dir : toCompass(a.dir, compass)
      return chord.e * out.n - chord.n * out.e > 0
    }
    const pa = toCompass(a.point, compass)
    const pb = toCompass(b.point, compass)
    const lead = pa.n - pa.e - (pb.n - pb.e)
    return Math.abs(lead) > tolerance('joint') ? lead > 0 : pa.n >= pb.n
  })()
  const order = pieces.map((_, i) => i)
  if (!startFirst) order.reverse()
  const letters = new Map(order.map((piece, n) => [piece, pieces.length === 1 ? '' : segmentLetter(n)] as const))
  const tags = pieces.map((piece, i): WallTag => {
    const start = frameAt(piece.from)
    const end = frameAt(piece.to)
    const way = ways[i]!
    const half = wall.thickness / 2
    const facePoint = (frame: ReturnType<typeof frameAt>, s: number): Vec2 => {
      const onFace = add(frame.point, scale(frame.normal, way * half))
      // At the wall's own ends the face reaches as the joints cut it.
      if (reach === undefined) return onFace
      const side = way === 1 ? 'left' : 'right'
      if (s === 0) return add(onFace, scale(frame.dir, -reach.start[side]))
      if (s === long) return add(onFace, scale(frame.dir, reach.end[side]))
      return onFace
    }
    const letter = letters.get(i)!
    return {
      tag: `${stem}${letter}`,
      number,
      letter,
      wall: wall.id,
      floor: floor.floor,
      outside,
      from: piece.from,
      to: piece.to,
      length: piece.to - piece.from,
      start: start.point,
      end: end.point,
      middle: frameAt((piece.from + piece.to) / 2).point,
      thickness: wall.thickness,
      outward: outside ? scale(frameAt((piece.from + piece.to) / 2).normal, way) : null,
      face: outside ? [facePoint(start, piece.from), facePoint(end, piece.to)] : null,
    }
  })
  return order.map((i) => tags[i]!)
}
