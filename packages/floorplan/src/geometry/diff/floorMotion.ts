/**
 * CMD-116: a floor turned or moved whole between two versions, said as one change.
 *
 * A tower written again at another twist turns every floor above the first, each a little more
 * than the one below. Compared part by part, each of its rooms is a change of the same area and
 * each of its walls a turn of its own, and the one change is lost among them. So each floor in
 * both versions is tried as one rigid piece: one turn about the middle of its points and one
 * move, fitted by least squares to its walls' ends and its outline's corners (the 2D Kabsch fit).
 * The floor moved whole when
 *
 * - every point lands within `diffPlace` of its pair under that one motion;
 * - it turned (a move alone does not land every point within `diffPlace`), or its middle moved at
 *   least `diffMovement`, the least move a room line says;
 * - the id diff has no change on it but walls' ends and the rooms' areas that follow from them:
 *   no room added or removed, none renamed, given another use or another area. Its walls are
 *   paired by place under the motion, either way round, whatever their ids (a wall named by the
 *   side it faces may take another name once turned), each with nothing of its own changed. A
 *   door or window that stands where its wall took it went with the floor; one that moved along
 *   its wall, or changed, is still a change of its own.
 *
 * Such a floor is one line, and floors next to each other in the order `planFloors` gives, turned
 * the same way and moved alike, are one line together: "Floors "f01" to "f09" turned 1° to 9°
 * counter-clockwise, 1° more each floor up, areas unchanged". The comparison then leaves the
 * floor's own wall, room, opening and outline lines out (`building.ts`).
 *
 * Pure: plans in, plain data out. The words are keys of the message files (`diff.floorMotion.*`).
 */

import type { FloorPlan, Wall } from '../plan'
import { floorOf, planFloors } from '../floors'
import { metresText, rounded } from '../rounding'
import { tolerance } from '../tolerances'
import { joined, name, num, said, type Said, type Value } from '../../messages/say'
import type { PlanDiff } from './types'
import { wallProps } from './props'

type Point = readonly [number, number]

/** One floor that turned or moved whole. */
export interface FloorMotion {
  /** The later id. */
  readonly floor: string
  readonly name: string
  /** How far it turned about its middle, in degrees counter-clockwise; 0 for a move alone. */
  readonly degrees: number
  /** How far its middle moved, in metres east and north on the drawing. */
  readonly by: readonly [number, number]
  /** Its middle in the later version: the middle of its walls' ends and outline's corners. */
  readonly about: readonly [number, number]
  /** Its walls, by id in either version: each stands where the floor took a wall of the other. */
  readonly walls: readonly string[]
  /** The doors and windows on it, by id, that went with it; any other on it is a change of its own. */
  readonly openings: readonly string[]
}

/** Floors next to each other that moved alike, said in one line. */
export interface FloorMotionGroup {
  /** By later id, from the lowest. */
  readonly floors: readonly string[]
  readonly said: Said
}

/** The walls of `floor` in `plan`, by id. */
function wallsOn(plan: FloorPlan, floor: string): Map<string, Wall> {
  return new Map(plan.walls.filter((w) => floorOf(w) === floor).map((w) => [w.id, w] as const))
}

/** The middle of each opening in `plan` on one of `walls`, by opening id, along its wall's centre line. */
function openingMiddles(plan: FloorPlan, walls: ReadonlyMap<string, Wall>): Map<string, Point> {
  const middles = new Map<string, Point>()
  for (const opening of plan.openings) {
    const wall = walls.get(opening.wall)
    if (wall === undefined) continue
    const [s, e] = [wall.start, wall.end]
    const length = Math.hypot(e[0] - s[0], e[1] - s[1])
    if (length === 0) continue
    const along = (opening.offset + opening.width / 2) / length
    middles.set(opening.id, [s[0] + (e[0] - s[0]) * along, s[1] + (e[1] - s[1]) * along])
  }
  return middles
}

type Pair = readonly [Point, Point]

interface Fit {
  readonly angle: number
  readonly from: Point
  readonly to: Point
}

/** The one turn and move that lays each earlier point on its later pair, best by least squares. */
function fitMotion(pairs: readonly Pair[]): Fit {
  const n = pairs.length
  const from = pairs.reduce<Point>((s, [a]) => [s[0] + a[0] / n, s[1] + a[1] / n], [0, 0])
  const to = pairs.reduce<Point>((s, [, b]) => [s[0] + b[0] / n, s[1] + b[1] / n], [0, 0])
  let dotSum = 0
  let crossSum = 0
  for (const [a, b] of pairs) {
    const ax = a[0] - from[0]
    const ay = a[1] - from[1]
    const bx = b[0] - to[0]
    const by = b[1] - to[1]
    dotSum += ax * bx + ay * by
    crossSum += ax * by - ay * bx
  }
  return { angle: Math.atan2(crossSum, dotSum), from, to }
}

/** Where `fit` lays an earlier point; with `turned` false, moved alone. */
function laid(fit: Fit, p: Point, turned = true): Point {
  const x = p[0] - fit.from[0]
  const y = p[1] - fit.from[1]
  const angle = turned ? fit.angle : 0
  return [Math.cos(angle) * x - Math.sin(angle) * y + fit.to[0], Math.sin(angle) * x + Math.cos(angle) * y + fit.to[1]]
}

/** Whether `fit` lays every earlier point within `diffPlace` of its later pair. */
function lands(fit: Fit, pairs: readonly Pair[], turned = true): boolean {
  const near = tolerance('diffPlace')
  return pairs.every(([a, b]) => {
    const at = laid(fit, a, turned)
    return Math.hypot(at[0] - b[0], at[1] - b[1]) <= near
  })
}

/** The outline's corners paired in order, from each later corner and either way round. */
function outlinePairings(before: readonly Point[], after: readonly Point[]): Pair[][] {
  const n = after.length
  const ways: Pair[][] = []
  for (const step of [1, -1]) {
    for (let start = 0; start < n; start++) ways.push(before.map((p, i) => [p, after[(((start + step * i) % n) + n) % n]!] as const))
  }
  return ways
}

/**
 * Whether the id diff has nothing on `floor` but where its walls stand: no room added or removed,
 * none with another name or use, and none whose area changed. Its walls are paired by place
 * (`pairWalls`), its doors and windows each their own (`floorMotions`).
 */
function onlyMovedOn(diff: PlanDiff, floor: string): boolean {
  const slack = tolerance('areaReported')
  const rooms = diff.changes.every((change) => {
    if (change.floor !== floor || change.entity.type !== 'room') return true
    return change.kind === 'modified' && change.props.every((p) => p.key === 'boundary')
  })
  const areas = diff.areas.every((a) => a.floor !== floor || (a.before !== null && a.after !== null && Math.abs(a.after - a.before) <= slack))
  return rooms && areas
}

const middle = (w: Wall): Point => [(w.start[0] + w.end[0]) / 2, (w.start[1] + w.end[1]) / 2]

/**
 * Each earlier wall paired with the later wall standing where `fit` lays it, either way round,
 * with nothing of its own changed: its ends paired, or null when a wall has no such pair.
 */
function pairWalls(fit: Fit, before: ReadonlyMap<string, Wall>, after: ReadonlyMap<string, Wall>, epsilon: number): Pair[] | null {
  if (before.size !== after.size) return null
  const near = tolerance('diffPlace')
  const free = new Map(after)
  const pairs: Pair[] = []
  const close = (p: Point, q: Point): boolean => Math.hypot(p[0] - q[0], p[1] - q[1]) <= near
  for (const wall of before.values()) {
    const s = laid(fit, wall.start)
    const e = laid(fit, wall.end)
    let found: Wall | null = null
    let kept = true
    // Its own id first, then any wall standing there.
    for (const other of [free.get(wall.id), ...free.values()]) {
      if (other === undefined) continue
      const same = close(s, other.start) && close(e, other.end)
      const swapped = close(s, other.end) && close(e, other.start)
      if (!same && !swapped) continue
      if (wallProps(wall, other, epsilon).some((p) => p.key !== 'start' && p.key !== 'end')) continue
      found = other
      kept = same
      break
    }
    if (found === null) return null
    free.delete(found.id)
    pairs.push(...(kept ? [[wall.start, found.start] as const, [wall.end, found.end] as const] : [[wall.start, found.end] as const, [wall.end, found.start] as const]))
  }
  return pairs
}

/**
 * First fits to try: by the walls' middles under their ids with the outline's corners, then one
 * earlier wall laid on each later wall as long, either way round, so a floor whose walls all took
 * new names is found too.
 */
function firstFits(before: ReadonlyMap<string, Wall>, after: ReadonlyMap<string, Wall>, outline: readonly Pair[]): Fit[] {
  const shared: Pair[] = [...after.values()].flatMap((w) => {
    const was = before.get(w.id)
    return was === undefined ? [] : [[middle(was), middle(w)] as const]
  })
  const fits: Fit[] = []
  if (shared.length + outline.length >= 2) fits.push(fitMotion([...shared, ...outline]))
  const one = before.get([...after.keys()].find((id) => before.has(id)) ?? '') ?? before.values().next().value
  if (one === undefined) return fits
  const length = (w: Wall): number => Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
  const near = tolerance('diffPlace')
  const same = [...after.values()].filter((w) => w.id === one.id)
  for (const other of [...same, ...after.values()]) {
    if (Math.abs(length(other) - length(one)) > 2 * near) continue
    fits.push(fitMotion([[one.start, other.start], [one.end, other.end]]))
    fits.push(fitMotion([[one.start, other.end], [one.end, other.start]]))
  }
  return fits
}

/**
 * Each floor in both versions that turned or moved whole, from the lowest. `earlier` is the
 * earlier plan as the comparison laid it on the later one (`aligned`), `diff` the id diff of the two.
 */
export function floorMotions(earlier: FloorPlan, later: FloorPlan, diff: PlanDiff): FloorMotion[] {
  const before = new Map(planFloors(earlier).map((f) => [f.id, f] as const))
  const found: FloorMotion[] = []
  for (const floor of planFloors(later)) {
    const was = before.get(floor.id)
    if (was === undefined || !onlyMovedOn(diff, floor.id)) continue
    const wallsBefore = wallsOn(earlier, floor.id)
    const wallsAfter = wallsOn(later, floor.id)
    if (wallsBefore.size !== wallsAfter.size) continue
    const outlineBefore = was.outline ?? null
    const outlineAfter = floor.outline ?? null
    if ((outlineBefore === null) !== (outlineAfter === null)) continue
    if (outlineBefore !== null && outlineAfter !== null && outlineBefore.length !== outlineAfter.length) continue
    const ways = outlineBefore === null || outlineAfter === null ? [[]] : outlinePairings(outlineBefore, outlineAfter)
    let fit: Fit | null = null
    let pairs: Pair[] = []
    search: for (const way of ways) {
      for (const rough of firstFits(wallsBefore, wallsAfter, way)) {
        const ends = pairWalls(rough, wallsBefore, wallsAfter, diff.epsilon)
        if (ends === null || ends.length + way.length < 2) continue
        const tried = fitMotion([...ends, ...way])
        if (lands(tried, [...ends, ...way])) {
          fit = tried
          pairs = [...ends, ...way]
          break search
        }
      }
    }
    if (fit === null) continue
    const by: Point = [fit.to[0] - fit.from[0], fit.to[1] - fit.from[1]]
    const unturned = lands(fit, pairs, false)
    if (unturned && Math.hypot(by[0], by[1]) < tolerance('diffMovement')) continue
    // The doors and windows that stand where the floor took them, their own figures as they were
    // but for their wall and offset; any other is a change of its own.
    const openingsBefore = openingMiddles(earlier, wallsBefore)
    const own = new Map(diff.changes.filter((c) => c.entity.type === 'opening').map((c) => [c.entity.id, c] as const))
    const openings = [...openingMiddles(later, wallsAfter)].flatMap(([id, at]) => {
      const then = openingsBefore.get(id)
      const change = own.get(id)
      if (then === undefined || (change !== undefined && (change.kind !== 'modified' || change.props.some((p) => p.key !== 'offset' && p.key !== 'wall')))) return []
      return lands(fit!, [[then, at]]) ? [id] : []
    })
    const walls = [...new Set([...wallsBefore.keys(), ...wallsAfter.keys()])].sort()
    found.push({ floor: floor.id, name: floor.name || floor.id, degrees: unturned ? 0 : (fit.angle * 180) / Math.PI, by, about: fit.to, walls, openings: openings.sort() })
  }
  return found
}

/** "4.00 m west and 1.00 m north", by the sides of the drawing; null for no move. */
function wayWords(dx: number, dy: number): Value | null {
  const least = tolerance('diffMovement')
  const parts: Value[] = []
  if (Math.abs(dx) >= least) parts.push(said(dx > 0 ? 'diff.massing.east' : 'diff.massing.west', { distance: num(metresText(Math.abs(dx))) }))
  if (Math.abs(dy) >= least) parts.push(said(dy > 0 ? 'diff.massing.north' : 'diff.massing.south', { distance: num(metresText(Math.abs(dy))) }))
  return parts.length === 0 ? null : joined(parts, 'join.comma', 'join.and')
}

/** Degrees as a turn is said: to a tenth, no trailing zero. */
const degreesText = (value: number): string => String(rounded(Math.abs(value), 1))

/** The words of a floor's move, as a key that floors moved alike share. */
function moveKey(motion: FloorMotion): string {
  const least = tolerance('diffMovement')
  const step = (v: number): string => (Math.abs(v) >= least ? metresText(v) : '0')
  return `${step(motion.by[0])}:${step(motion.by[1])}`
}

/** Which way a floor turned: 1 counter-clockwise, -1 clockwise, 0 not at all (to a tenth of a degree). */
function wayOf(motion: FloorMotion): number {
  const shown = rounded(motion.degrees, 1)
  return shown > 0 ? 1 : shown < 0 ? -1 : 0
}

/** How a group of floors moved, in words: the turn, its range and step, and the move. */
function howSaid(group: readonly FloorMotion[]): Said {
  const first = group[0]!
  const way = wayOf(first)
  const move = wayWords(first.by[0], first.by[1])
  if (way === 0) return said('diff.floorMotion.moved', { by: move ?? '' })
  const direction = said(way > 0 ? 'diff.floorMotion.counterClockwise' : 'diff.floorMotion.clockwise')
  const shown = group.map((m) => degreesText(m.degrees))
  let turn: Said
  if (shown.every((d) => d === shown[0])) turn = said('diff.floorMotion.turned', { degrees: num(shown[0]!), way: direction })
  else {
    const steps = group.slice(1).map((m, i) => rounded(Math.abs(m.degrees) - Math.abs(group[i]!.degrees), 1))
    const range = { from: num(shown[0]!), to: num(shown[shown.length - 1]!), way: direction }
    const even = steps.every((s) => s === steps[0]) && steps[0] !== 0
    turn = even
      ? said(steps[0]! > 0 ? 'diff.floorMotion.turned.more' : 'diff.floorMotion.turned.less', { ...range, step: num(degreesText(steps[0]!)) })
      : said('diff.floorMotion.turned.range', range)
  }
  return move === null ? turn : said('diff.floorMotion.turnedMoved', { turn, by: move })
}

/**
 * The floors that moved whole, next to each other in the later plan's order of floors, turned the
 * same way and moved alike, one line each group.
 */
export function floorMotionLines(motions: readonly FloorMotion[], later: FloorPlan): FloorMotionGroup[] {
  const byId = new Map(motions.map((m) => [m.floor, m] as const))
  const groups: FloorMotion[][] = []
  let open: FloorMotion[] | null = null
  for (const floor of planFloors(later)) {
    const motion = byId.get(floor.id)
    if (motion === undefined) {
      open = null
      continue
    }
    const last = open?.[open.length - 1]
    if (open !== null && last !== undefined && wayOf(last) === wayOf(motion) && moveKey(last) === moveKey(motion)) open.push(motion)
    else {
      open = [motion]
      groups.push(open)
    }
  }
  return groups.map((group) => {
    const how = howSaid(group)
    // Floors written by one repeat may share a name: their ids tell them apart.
    const names = new Set(group.map((m) => m.name))
    const label = (m: FloorMotion): Value => name(names.size === group.length ? m.name : m.floor)
    const words = group.length === 1
      ? said('diff.floorMotion.one', { floor: label(group[0]!), how })
      : said('diff.floorMotion.many', { first: label(group[0]!), last: label(group[group.length - 1]!), how })
    return { floors: group.map((m) => m.floor), said: words }
  })
}
