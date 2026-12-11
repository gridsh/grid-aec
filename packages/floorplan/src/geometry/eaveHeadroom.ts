/**
 * SHT-96: headroom under the roof's edge at doors and windows.
 *
 * A floor that states a sloped roof brings the roof's underside down past its walls by the
 * overhang (`Roof.overhang`): the planes carry on over it, so the edge stands lower than the walls'
 * tops. Three findings, each Grid's own reading of the drawing, citing no document:
 *
 * - **the roof's edge low over a door** (`opening/eave-low`): the lowest point of the roof's
 *   underside over the walk in front of a door to the outside (the door's width and `stepPastFace`
 *   each side, from its outside face out to the roof's edge) stands lower than the door's head or
 *   than `walkHeadroom` over its threshold, whichever is higher. It names the edge's height, the
 *   most overhang on that side that clears it (none when no overhang would) and the eaves height
 *   that would, the pitch kept. Only where the roof runs past the wall's face over the door: with
 *   no overhang there the edge is the wall's top, `opening/head-at-roof`'s.
 * - **a head under the roof** (`opening/head-at-roof`): an opening whose head stands closer than
 *   `headClearance` under the roof's underside at either face of its wall, in a wall that meets the
 *   roof over it, as `opening/head-near-floor-above` reads a floor above. A head above the
 *   underside on the wall's line is `opening/above-roof`'s (or `opening/too-tall`'s), not this.
 * - **the roof's edge across a window** (`opening/eave-over-window`): a window in an outside wall
 *   whose head stands above the roof's edge straight out in front of it, across its width: the
 *   eave's fascia crosses it on the elevation. On a gable's verge the underside is level out to the
 *   edge, so only an eave meets a window so.
 *
 * Heights are metres above the floor's level, as the roof's and an opening's sill are. Read from
 * the plan as it will stand after the work. A dividing line, a wall through floors, a curved wall
 * and a part the check finds broken are not read. Pure, and never throws: a part that cannot be
 * read is left out.
 */

import type { FloorPlan, Opening, Wall } from './plan'
import { indexPlan } from './plan'
import { planInState } from './phases'
import { floorOf, planFloors, planForFloor } from './floors'
import { planEnvelope } from './envelope'
import { floorRoofShape, roofOverWall, roofUnderside, topBetween, undersideAlong, wallTopProfile, planeAt, type RoofShapeOverFloor } from './roofs'
import { planWallSides, stretchAt } from './exposure'
import { brokenOnFloor } from './validate'
import { metresText } from './rounding'
import type { Issue } from './validate'
import { isOutdoor } from './outdoor'
import { wallCurve } from './arc'
import { wallAxis } from './wall'
import { inPieces } from './polygons'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, scale } from './vec2'
import { english, name, num, said } from '../messages/say'
import { withSaid } from './issueWords'
import type { MultiPolygon } from 'polygon-clipping'

/** A door to the outside whose walk out passes under the roof's edge too low. */
export interface EaveLow {
  readonly floor: string
  readonly opening: string
  readonly wall: string
  /** The room inside it. */
  readonly room: string
  /** Its sill (threshold) and head, metres above the floor's level. */
  readonly sill: number
  readonly head: number
  /** The lowest the roof's underside stands over the walk in front of it, above the floor's level. */
  readonly edge: number
  /** The higher of its head and `walkHeadroom` over its threshold. */
  readonly needed: number
  /** Where that lowest point stands on the plan. */
  readonly at: Vec2
  /** The most the roof may run past the wall's face on that side and clear it; null when no overhang would. */
  readonly overhang: number | null
  /** The roof's eaves that would clear it, its pitch kept, metres above the floor's level. */
  readonly eaves: number
}

/** An opening whose head stands too close under the roof's underside at a face of its wall. */
export interface HeadAtRoof {
  readonly floor: string
  readonly opening: string
  /** What it is: a door, a window or a doorless opening. */
  readonly type: Opening['type']
  readonly wall: string
  readonly head: number
  /** The lowest the underside stands over it at either face of its wall. */
  readonly underside: number
  /** Metres between them, 0 when the head stands above the underside at a face. */
  readonly left: number
}

/** A window whose head stands above the roof's edge in front of it. */
export interface EaveOverWindow {
  readonly floor: string
  readonly opening: string
  readonly wall: string
  readonly head: number
  /** The roof's edge straight out in front of it, its lowest across the window's width. */
  readonly edge: number
  readonly at: Vec2
}

export interface EaveHeadroom {
  readonly low: readonly EaveLow[]
  readonly heads: readonly HeadAtRoof[]
  readonly windows: readonly EaveOverWindow[]
}

const NOTHING: EaveHeadroom = { low: [], heads: [], windows: [] }

/** The furthest out from a wall's face the roof's edge is looked for, in metres. */
const REACH = 20

/** The doors, heads and windows the roof's edge comes too low over. Never throws. */
export function eaveHeadroom(given: FloorPlan): EaveHeadroom {
  if (!(given.floors ?? []).some((floor) => floor.roof !== undefined)) return NOTHING
  try {
    return workOut(given)
  } catch {
    return NOTHING
  }
}

/** A figure cut down, or rounded up, to the centimetre, after a hair of arithmetic is let go. */
const down = (value: number): number => Math.floor(Number((value * 100).toFixed(6))) / 100
const up = (value: number): number => Math.ceil(Number((value * 100).toFixed(6))) / 100

function workOut(given: FloorPlan): EaveHeadroom {
  const plan = planInState(given, 'after')
  const envelope = planEnvelope(given)
  const overrun = tolerance('openingOverrun')
  const low: EaveLow[] = []
  const heads: HeadAtRoof[] = []
  const windows: EaveOverWindow[] = []
  for (const floor of planFloors(plan)) {
    if (floor.roof === undefined) continue
    const shape = floorRoofShape(plan, floor.id)
    if (shape === null) continue
    const pieces = envelope.floors.find((f) => f.floor === floor.id)?.roof?.pieces ?? []
    const slice = planForFloor(plan, floor.id)
    const broken = brokenOnFloor(slice)
    const sides = planWallSides(indexPlan(slice))
    const rooms = new Map(slice.rooms.filter((r) => floorOf(r) === floor.id).map((r) => [r.id, r] as const))
    const walls = new Map(slice.walls.filter((w) => floorOf(w) === floor.id).map((w) => [w.id, w] as const))
    for (const opening of slice.openings) {
      const wall = walls.get(opening.wall)
      if (wall === undefined || !readable(wall, opening) || broken.has(opening.id) || broken.has(wall.id)) continue
      const head = opening.sill + opening.height
      const from = Math.max(0, opening.offset)
      const to = opening.offset + opening.width
      // A head above the wall's top over it is `opening/above-roof`'s or `opening/too-tall`'s.
      const profile = wallTopProfile(plan, wall)
      const top = profile === null ? wall.height : topBetween(profile, from, to).low
      if (head > top + overrun) continue
      const axis = wallAxis(wall)
      if (to > axis.length + overrun) continue
      const point = (u: number, across: number): Vec2 => add(add(axis.start, scale(axis.dir, u)), scale(axis.normal, across))

      // 2. The head under the roof, at either face, in a wall that meets the roof over it.
      const under = roofOverWall(shape, wall)
      if (under !== null && top >= topBetween(under, from, to).low - tolerance('lengthEqual')) {
        const underside = Math.min(...[1, -1].map((side) => lowestAlong(shape, point(from, (side * wall.thickness) / 2), point(to, (side * wall.thickness) / 2))))
        const room = underside - head
        if (room < limit('headClearance') - overrun) heads.push({ floor: floor.id, opening: opening.id, type: opening.type, wall: wall.id, head, underside, left: Math.max(0, room) })
      }

      // 1 and 3: an opening in an outside wall, the roof running past its face.
      const own = sides.get(wall.id)
      const stretch = own === undefined ? null : stretchAt(own, (from + to) / 2)
      if (stretch === null || stretch.worked !== 'exterior') continue
      const inside = (ids: readonly string[]): string[] => ids.filter((id) => {
        const room = rooms.get(id)
        return room !== undefined && !isOutdoor(room) && room.void !== true
      })
      const left = inside(stretch.left)
      const right = inside(stretch.right)
      if ((left.length > 0) === (right.length > 0)) continue
      const room = (left.length > 0 ? left : right)[0]!
      const outward = left.length > 0 ? scale(axis.normal, -1) : axis.normal
      const face = (u: number): Vec2 => add(add(axis.start, scale(axis.dir, u)), scale(outward, wall.thickness / 2))

      if (opening.type === 'window') {
        const walk = walkUnder(shape, pieces, face, outward, from, to)
        if (walk === null || !(walk.edge < head - overrun)) continue
        windows.push({ floor: floor.id, opening: opening.id, wall: wall.id, head, edge: walk.edge, at: walk.edgeAt })
        continue
      }
      const step = tolerance('stepPastFace')
      const walk = walkUnder(shape, pieces, face, outward, opening.offset - step, to + step)
      if (walk === null) continue
      const needed = Math.max(head, opening.sill + limit('walkHeadroom'))
      if (!(walk.lowest < needed - overrun)) continue
      // Along the lowest point's line out from the face the underside falls by `fall` a metre.
      const fall = walk.depth > tolerance('noLength') ? (walk.faceZ - walk.lowest) / walk.depth : 0
      const most = fall > tolerance('noSlope') ? (walk.faceZ - needed) / fall : null
      low.push({
        floor: floor.id,
        opening: opening.id,
        wall: wall.id,
        room,
        sill: opening.sill,
        head,
        edge: walk.lowest,
        needed,
        at: walk.at,
        overhang: most !== null && down(most) > 0 ? down(most) : null,
        eaves: up(shape.roof.eaves + needed - walk.lowest)
      })
    }
  }
  return { low, heads, windows }
}

/** A solid, straight wall standing after the work, on its own floor, and an opening in it with every figure stated. */
function readable(wall: Wall, opening: Opening): boolean {
  if (wall.virtual === true || wall.through !== undefined || wall.phase === 'demolished' || opening.phase === 'demolished') return false
  if (![wall.height, wall.thickness, opening.offset, opening.width, opening.sill, opening.height].every(Number.isFinite)) return false
  return wallCurve(wall) === null
}

/** The lowest the roof's underside stands along a line on the plan. */
function lowestAlong(shape: RoofShapeOverFloor, a: Vec2, b: Vec2): number {
  const total = Math.hypot(b.x - a.x, b.y - a.y)
  const at = (t: number): Vec2 => ({ x: a.x + ((b.x - a.x) * t) / total, y: a.y + ((b.y - a.y) * t) / total })
  const pieces = undersideAlong(shape, a, b)
  if (pieces.length === 0) return roofUnderside(shape, a)
  return Math.min(...pieces.flatMap((piece) => [planeAt(piece.plane, at(piece.from)), planeAt(piece.plane, at(piece.to))]))
}

/** The walk under the roof out from a wall's face. */
interface Walk {
  /** The lowest the underside stands over it, where, how far out, and the underside at the face on that line. */
  readonly lowest: number
  readonly at: Vec2
  readonly depth: number
  readonly faceZ: number
  /** The lowest the roof's edge stands at its far side, and where. */
  readonly edge: number
  readonly edgeAt: Vec2
}

/**
 * The walk under the roof from `face(u)` out along `outward`, for `u` from `from` to `to` along the
 * wall: on each line out, from the face to where the roof's pieces end. Null when the roof runs
 * past the face nowhere across it.
 */
function walkUnder(shape: RoofShapeOverFloor, pieces: MultiPolygon, face: (u: number) => Vec2, outward: Vec2, from: number, to: number): Walk | null {
  if (pieces.length === 0 || !(to > from)) return null
  const step = tolerance('eaveWalkStep')
  const count = Math.max(2, Math.ceil((to - from) / step) + 1)
  const inset = tolerance('lineInside')
  let best: Walk | null = null
  let edge: { z: number; at: Vec2 } | null = null
  for (let i = 0; i < count; i++) {
    const u = from + ((to - from) * i) / (count - 1)
    const start = face(u)
    const out = (d: number): Vec2 => add(start, scale(outward, d))
    // How far out the roof reaches: walked out in steps, then halved down to the edge.
    if (!inPieces(pieces, out(Math.min(inset, step)))) continue
    let inner = 0
    while (inner < REACH && inPieces(pieces, out(inner + step))) inner += step
    let outer = inner + step
    for (let k = 0; k < 20; k++) {
      const middle = (inner + outer) / 2
      if (inPieces(pieces, out(middle))) inner = middle
      else outer = middle
    }
    const depth = inner
    if (!(depth > tolerance('lengthEqual'))) continue
    const faceZ = roofUnderside(shape, start)
    for (let d = 0; ; d = Math.min(depth, d + step)) {
      const z = roofUnderside(shape, out(d))
      if (best === null || z < best.lowest - tolerance('lengthEqual')) best = { lowest: z, at: out(d), depth: d, faceZ, edge: 0, edgeAt: start }
      if (d >= depth) break
    }
    const atEdge = roofUnderside(shape, out(depth))
    if (edge === null || atEdge < edge.z) edge = { z: atEdge, at: out(depth) }
  }
  if (best === null || edge === null) return null
  return { ...best, edge: edge.z, edgeAt: edge.at }
}

/** The three findings as the plan check's lines: each a note, with its own sentence. */
export function eaveHeadroomIssues(plan: FloorPlan): Issue[] {
  const found = eaveHeadroom(plan)
  const metres = (value: number) => num(metresText(value))
  const issues: Issue[] = []
  for (const door of found.low) {
    const fits =
      door.overhang === null
        ? said('issue.opening/eave-low.eaves', { eaves: metres(door.eaves) })
        : said('issue.opening/eave-low.both', { overhang: metres(door.overhang), eaves: metres(door.eaves) })
    const sentence = said('issue.opening/eave-low', { opening: name(door.opening), edge: metres(door.edge), needed: metres(door.needed), head: metres(door.head), walk: metres(limit('walkHeadroom')), fits })
    issues.push(withSaid({ entity: 'opening', id: door.opening, code: 'opening/eave-low', message: english(sentence), severity: 'warning' }, sentence))
  }
  for (const head of found.heads) {
    const sentence = said('issue.opening/head-at-roof', { opening: said(`thing.${head.type}`, { id: name(head.opening) }), head: metres(head.head), wall: name(head.wall), underside: metres(head.underside), left: num(String(Math.round(head.left * 1000))), limit: num(String(Math.round(limit('headClearance') * 1000))) })
    issues.push(withSaid({ entity: 'opening', id: head.opening, code: 'opening/head-at-roof', message: english(sentence), severity: 'warning' }, sentence))
  }
  for (const glazed of found.windows) {
    const sentence = said('issue.opening/eave-over-window', { opening: name(glazed.opening), head: metres(glazed.head), edge: metres(glazed.edge) })
    issues.push(withSaid({ entity: 'opening', id: glazed.opening, code: 'opening/eave-over-window', message: english(sentence), severity: 'warning' }, sentence))
  }
  return issues
}
