/**
 * Headroom over every stair flight (LVL-49).
 *
 * A flight's headroom line runs along its nosings: the middle of each riser line, at the top of
 * its riser. Over each point of it, the clear height is what lies above, less that level:
 *
 * - a floor's slab as built (`planEnvelope`, its openings cut), its underside at its top less its
 *   thickness: a stair that climbs through a floor it does not open runs into it;
 * - another flight of a stair, its soffit as a section draws it (`flightProfile`), and a landing's
 *   underside (`landingLevels`): a loft stair that starts over the top treads of the one below.
 *
 * Only what lies above the nosing counts. The figure a person needs is Grid's own
 * (`stairHeadroomLeast`, not a code figure); a caller that applies a code's figure passes it.
 * A ladder or an escalator is not walked upright and is never asked, though it still counts as
 * something over a flight. A roof over a stair is not asked here.
 *
 * Pure and total: it reads the plan and changes nothing.
 */

import type { FloorPlan } from './plan'
import { planEnvelope } from './envelope'
import { flightPieces, flightProfile, landingLevels } from './stairSection'
import type { StairFlight, StairLayout } from './stairs'
import type { Vec2 } from './vec2'
import { lerp } from './vec2'
import { pointInPolygon } from './innerPoint'
import { inPieces } from './polygons'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import { pointSaid } from './issueWords'
import type { Said } from '../messages/say'
import { name as idName, num, said } from '../messages/say'

/** What lies over a point of a flight. */
export type HeadroomOver = { readonly kind: 'slab'; readonly floor: string } | { readonly kind: 'stair'; readonly stair: string }

/** One nosing of a flight's headroom line. */
export interface HeadroomPoint {
  readonly at: Vec2
  /** The level of the nosing, in metres from the ground floor's level. */
  readonly level: number
  /** The clear height over it, or null when nothing lies above. */
  readonly clear: number | null
  readonly over: HeadroomOver | null
}

/** A flight's headroom line and where it is lowest. */
export interface FlightHeadroom {
  readonly stair: string
  /** From 1, in the stair's order of flights. */
  readonly flight: number
  readonly line: readonly HeadroomPoint[]
  /** The lowest point of the line with something over it, or null when nothing is. */
  readonly lowest: HeadroomPoint | null
}

interface Above {
  readonly over: HeadroomOver
  /** The height of its underside at a point, or null when the point is not under it. */
  bottomAt(p: Vec2): number | null
}

const inRing = (ring: readonly Vec2[], p: Vec2): boolean => pointInPolygon(p, ring)

function flightsAbove(stair: StairLayout, flightIndex: number | null): Above[] {
  const found: Above[] = []
  stair.flights.forEach((flight, k) => {
    if (k === flightIndex) return
    for (const piece of flightPieces(flight)) {
      const profile = flightProfile(stair, piece)
      const along = { x: piece.to.x - piece.from.x, y: piece.to.y - piece.from.y }
      const length = Math.hypot(along.x, along.y)
      found.push({
        over: { kind: 'stair', stair: stair.id },
        bottomAt: (p) => {
          if (!inRing(piece.outline, p)) return null
          const s = length > 0 ? ((p.x - piece.from.x) * along.x + (p.y - piece.from.y) * along.y) / length : 0
          return profile.bottomAt(Math.min(profile.length, Math.max(0, s)))
        }
      })
    }
  })
  for (const landing of stair.landings) {
    const { bottom } = landingLevels(stair, landing.risersBelow)
    found.push({ over: { kind: 'stair', stair: stair.id }, bottomAt: (p) => (inRing(landing.outline, p) ? bottom : null) })
  }
  return found
}

/** The headroom line of every flight of every stair that is walked upright, in the plan's order. */
export function stairHeadroom(plan: FloorPlan, stairs: readonly StairLayout[]): FlightHeadroom[] {
  if (stairs.length === 0) return []
  const slabs: Above[] = []
  for (const floor of planEnvelope(plan).floors) {
    const slab = floor.slab
    if (slab === null || slab.kind === 'base') continue
    const bottom = slab.top - slab.thickness
    slabs.push({ over: { kind: 'slab', floor: floor.floor }, bottomAt: (p) => (inPieces(slab.pieces, p) ? bottom : null) })
  }
  const none = tolerance('noLength')
  const answers: FlightHeadroom[] = []
  for (const stair of stairs) {
    if (stair.kind !== 'stair') continue
    stair.flights.forEach((flight: StairFlight, k) => {
      const others = stairs.flatMap((other) => flightsAbove(other, other === stair ? k : null))
      const above = [...slabs, ...others]
      const base = stair.lower.level + flight.risersBelow * stair.riserHeight
      const line = flight.riserLines.map(([a, b], j): HeadroomPoint => {
        const at = lerp(a, b, 0.5)
        const level = base + (j + 1) * stair.riserHeight
        let clear: number | null = null
        let over: HeadroomOver | null = null
        for (const candidate of above) {
          const bottom = candidate.bottomAt(at)
          if (bottom === null || bottom <= level + none) continue
          if (clear === null || bottom - level < clear) {
            clear = bottom - level
            over = candidate.over
          }
        }
        return { at, level, clear, over }
      })
      let lowest: HeadroomPoint | null = null
      for (const point of line) if (point.clear !== null && (lowest === null || point.clear < lowest.clear!)) lowest = point
      answers.push({ stair: stair.id, flight: k + 1, line, lowest })
    })
  }
  return answers
}

/** What `stair/headroom-short` says for each flight whose headroom line falls under `least`. */
export function stairHeadroomIssues(
  plan: FloorPlan,
  stairs: readonly StairLayout[],
  least: number = limit('stairHeadroomLeast')
): { readonly stair: string; readonly said: Said }[] {
  const asked: { stair: string; said: Said }[] = []
  for (const flight of stairHeadroom(plan, stairs)) {
    const point = flight.lowest
    if (point === null || point.clear === null || point.over === null || point.clear >= least - tolerance('noLength')) continue
    const values = {
      stair: idName(flight.stair),
      flight: flight.flight,
      clear: num(metresText(point.clear)),
      least: num(metresText(least)),
      at: pointSaid(metresText(point.at.x, 3), metresText(point.at.y, 3))
    }
    asked.push({
      stair: flight.stair,
      said:
        point.over.kind === 'slab'
          ? said('issue.stair/headroom-short.slab', { ...values, floor: idName(point.over.floor) })
          : said('issue.stair/headroom-short.stair', { ...values, other: idName(point.over.stair) })
    })
  }
  return asked
}
