/**
 * Questions about a stair that is laid out (LVL-48): its stated risers and going, the walls its
 * walking line runs through, and the open air it runs across.
 *
 * - `stair/steps-off-stride`: the plan states the risers, and twice the riser plus the going is
 *   far from the stride (`stairStepLength`) Grid uses to choose the risers of a stair that states
 *   none (`stairStrideOff`). Only a stair is asked; a ladder or an escalator has no such going.
 * - `stair/crosses-wall`: the walking line runs through the solid body of a wall of the floor the
 *   stair climbs from. A door's or an opening's gap is open, so a stair may go through it, and so is
 *   the air over a wall whose top stands below the walking line there (a cupboard's wall sloped
 *   under the flight, WRT-106).
 * - `stair/outside-rooms`: a stretch of the walking line lies in no room of either floor the
 *   stair joins, and in no wall's body (a doorway is not open air). Both floors' rooms count, so
 *   a split level whose upper half stands in the next floor's room is not open air.
 *
 * The walking line is sampled every `lineInside`, at the middle of each step, so a line that only
 * touches a wall's face or a room's edge counts for nothing. Every finding is a warning: the stair
 * is kept. Pure and total; it reads and changes nothing.
 */

import type { FloorPlan } from './plan'
import { indexPlan, openingsOf } from './plan'
import { planForFloor } from './floors'
import type { Vec2 } from './vec2'
import { distance, lerp } from './vec2'
import { wallPlanSlices, wallPolygon } from './wall'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import type { Said } from '../messages/say'
import { joined, name as idName, num, said } from '../messages/say'
import type { StairLayout } from './stairs'

/** One finding: the code and its sentence. */
export interface StairQuestion {
  readonly code: 'stair/steps-off-stride' | 'stair/crosses-wall' | 'stair/outside-rooms'
  readonly said: Said
}

/** The rooms of a floor that can be drawn, as outlines. */
export type RoomsOn = (floor: string) => { readonly rooms: readonly { readonly outline: readonly Vec2[] }[] }

interface Shape {
  readonly ring: readonly Vec2[]
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
}

const shape = (ring: readonly Vec2[]): Shape => {
  const xs = ring.map((p) => p.x)
  const ys = ring.map((p) => p.y)
  return { ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** Even-odd ray cast, after a look at the box. */
function inside(s: Shape, p: Vec2): boolean {
  if (p.x < s.x0 || p.x > s.x1 || p.y < s.y0 || p.y > s.y1) return false
  let odd = false
  for (let i = 0, j = s.ring.length - 1; i < s.ring.length; j = i++) {
    const a = s.ring[i]!
    const b = s.ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

/** The middle of each step of at most `step` along the walking line, with how far along the whole line (0 to 1) it is. */
function samples(line: readonly Vec2[], step: number): { readonly at: Vec2; readonly along: number }[] {
  const lengths = line.slice(1).map((b, i) => distance(line[i]!, b))
  const total = lengths.reduce((sum, l) => sum + l, 0)
  const found: { at: Vec2; along: number }[] = []
  let before = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!
    const b = line[i + 1]!
    const steps = Math.max(1, Math.ceil(lengths[i]! / step))
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps
      found.push({ at: lerp(a, b, t), along: total > 0 ? (before + lengths[i]! * t) / total : 0 })
    }
    before += lengths[i]!
  }
  return found
}

/** A wall's top over its floor at the point on its axis nearest `p`: its height, sloping to `heightEnd` if it states one. */
function wallTopAt(wall: FloorPlan['walls'][number], p: Vec2): number {
  const end = wall.heightEnd
  if (end === undefined || !Number.isFinite(end)) return wall.height
  const dx = wall.end[0] - wall.start[0]
  const dy = wall.end[1] - wall.start[1]
  const squared = dx * dx + dy * dy
  const t = squared === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - wall.start[0]) * dx + (p.y - wall.start[1]) * dy) / squared))
  return wall.height + (end - wall.height) * t
}

/** What is worth a look on a stair that is laid out. Empty for an ordinary one. */
export function stairQuestions(layout: StairLayout, plan: FloorPlan, roomsOn: RoomsOn): StairQuestion[] {
  const asked: StairQuestion[] = []
  const stair = idName(layout.id)

  if (layout.kind === 'stair' && layout.risersStated) {
    const stride = 2 * layout.riserHeight + layout.going
    if (Math.abs(stride - limit('stairStepLength')) > limit('stairStrideOff')) {
      asked.push({
        code: 'stair/steps-off-stride',
        said: said('issue.stair/steps-off-stride', {
          stair,
          risers: layout.risers,
          riser: num(metresText(layout.riserHeight)),
          going: num(metresText(layout.going)),
          stride: num(metresText(stride)),
          near: num(metresText(limit('stairStepLength'))),
          off: num(metresText(limit('stairStrideOff')))
        })
      })
    }
  }

  const line = layout.line
  const step = tolerance('lineInside')
  const sampled = samples(line, step)
  const points = sampled.map((s) => s.at)
  const climbs = layout.lower.floor
  const slice = planForFloor(plan, climbs)
  const index = indexPlan(slice)

  const crossed: string[] = []
  const bodies: Shape[] = []
  for (const wall of slice.walls) {
    if (wall.virtual === true) continue
    bodies.push(shape(wallPolygon(wall)))
    const solid = wallPlanSlices(wall, openingsOf(index, wall.id)).map(shape)
    // Above a wall's top the walking line is in the air over it, not in its body.
    const climb = layout.upper.level - layout.lower.level
    const inWall = sampled.filter(({ at, along }) => climb * along < wallTopAt(wall, at) && solid.some((s) => inside(s, at))).length
    if (inWall * step > step) crossed.push(wall.id)
  }
  if (crossed.length > 0) {
    asked.push({
      code: 'stair/crosses-wall',
      said: said('issue.stair/crosses-wall', {
        stair,
        floor: idName(climbs),
        walls: joined(crossed.map((id) => idName(id)), 'join.and')
      })
    })
  }

  const rooms = [...new Set([layout.lower.floor, layout.upper.floor])].flatMap((floor) => roomsOn(floor).rooms.map((r) => shape(r.outline)))
  const open = points.filter((p) => !rooms.some((r) => inside(r, p)) && !bodies.some((b) => inside(b, p))).length
  if (open * step > step) {
    asked.push({
      code: 'stair/outside-rooms',
      said: said('issue.stair/outside-rooms', { stair, length: num(metresText(open * step)) })
    })
  }
  return asked
}
