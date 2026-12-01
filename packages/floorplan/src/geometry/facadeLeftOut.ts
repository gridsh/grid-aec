/**
 * VEW-95: what the plan states that an elevation does not draw, as a section lists what it took.
 *
 * An elevation draws walls, openings, slabs, roofs, columns and the ground. It draws no material,
 * no dormer, nothing below the ground, and none of the site's things or the shapes round the
 * plan. A person or an agent who describes the picture must not call it complete while the plan
 * states such a part, so each answer lists them. Pure: the plan and its facade in, plain data
 * out, neither changed. Nothing is listed for a plan that states none of them.
 */

import type { FloorPlan } from './plan'
import type { Facade } from './facade'
import { floorElevations } from './elevations'
import { planFloors } from './floors'
import { openingTypeOf, wallTypeOf } from './partTypes'
import { tolerance } from './tolerances'
import { facadePartyWalls } from './sectionContext'
import { english, joined, name, said, withSentence, type Said } from '../messages/say'

export type FacadeLeftOutKind = 'material' | 'dormer' | 'below-ground' | 'site' | 'context' | 'party-wall'

/** One kind of stated part the elevation does not draw. */
export interface FacadeLeftOut {
  readonly kind: FacadeLeftOutKind
  /** What it is about: wall, opening, dormer, floor, site thing or context shape ids. */
  readonly ids: readonly string[]
  /** In a sentence for the answer: its English. */
  readonly words: string
  /** MSG-11: the same sentence by key and values, to say in another language. Not enumerable. */
  readonly said?: Said
}

const unique = <T>(list: readonly T[]): T[] => [...new Set(list)]

export function facadeLeftOut(plan: FloorPlan, facade: Facade): readonly FacadeLeftOut[] {
  const found: FacadeLeftOut[] = []
  const list = (values: readonly string[]) => joined(values.map(name), 'join.comma', 'join.and')
  const add = (kind: FacadeLeftOutKind, ids: readonly string[], sentence: Said): void => {
    found.push(withSentence({ kind, ids, words: english(sentence) }, sentence))
  }

  // The materials the plan states for the walls and openings this side shows.
  const seenWalls = new Set(facade.walls)
  const seenOpenings = new Set(facade.openings)
  const walls = plan.walls.filter((w) => seenWalls.has(w.id)).map((w) => ({ id: w.id, material: wallTypeOf(plan, w)?.material }))
  const openings = plan.openings.filter((o) => seenOpenings.has(o.id)).map((o) => ({ id: o.id, material: openingTypeOf(plan, o)?.material }))
  const made = [...walls, ...openings].filter((part) => part.material !== undefined)
  if (made.length > 0) add('material', made.map((part) => part.id), said('drawing.facade.leftOut.material', { materials: list(unique(made.map((part) => part.material!))), ids: list(made.map((part) => part.id)) }))

  // Dormers stated on a roof.
  const dormers = (plan.floors ?? []).flatMap((floor) => (floor.roof?.dormers ?? []).map((dormer) => dormer.id))
  if (dormers.length > 0) add('dormer', dormers, said('drawing.facade.leftOut.dormer', { ids: list(dormers) }))

  // Floors whose top is at or under the lowest ground: nothing below the ground is seen.
  const levels = floorElevations(plan).floors
  const flat = tolerance('lengthEqual')
  const buried = planFloors(plan).filter((floor) => {
    const level = levels.get(floor.id)
    return level !== undefined && level.floorLevel + level.clearHeight <= facade.ground.level + flat
  })
  if (buried.length > 0) add('below-ground', buried.map((floor) => floor.id), said('drawing.facade.leftOut.belowGround', { floors: list(buried.map((floor) => floor.name || floor.id)) }))

  // The site's things and the shapes drawn round the plan.
  const things = (plan.site?.things ?? []).map((thing) => thing.id)
  if (things.length > 0) add('site', things, said('drawing.facade.leftOut.site', { ids: list(things) }))
  const context = (plan.context ?? []).map((shape) => shape.id)
  if (context.length > 0) add('context', context, said('drawing.facade.leftOut.context', { ids: list(context) }))
  // SHT-44: the party walls it shows are shared, not seen from outside; a side wholly of them says so.
  const party = facadePartyWalls(plan, facade)
  if (party !== null) add('party-wall', party.walls, party.said!)
  return found
}
