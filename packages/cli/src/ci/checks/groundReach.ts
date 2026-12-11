/**
 * SHT-95: the ways down to the ground. A door to the outside whose floor stands more than a step
 * above the ground outside it, with no steps, ramp, deck or landing drawn in front of it, fails
 * (`opening/door-no-steps`), naming the height, the floor and the steps that would reach the
 * ground on the side it opens to; a design finding, which a plan may keep by listing it in
 * `accepted` (C48). An edge open to a drop with no guard along it (`floor/edge-unguarded`), and a
 * raised deck closed on every side with no way down but through the building
 * (`item/deck-no-way-down`), warn. The geometry is `groundReach` (`geometry/raisedEdges.ts`), as
 * `grid check` names them.
 */
import { groundReach, limit, pointSaid, type Vec2 } from '@ongrid/floorplan/geometry'
import { name, said, type MessageKey } from '@ongrid/floorplan/messages'
import { showLength } from '@ongrid/floorplan/types/units'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

export const groundReachCheck: CiCheck = {
  name: words('ci.check.groundReach'),
  run(context) {
    const found = groundReach(context.plan)
    const metres = (value: number): string => showLength(value, context.display)
    const point = (p: Vec2): string => spoken(pointSaid(showLength(p.x, context.display, { unit: false }), showLength(p.y, context.display, { unit: false })))
    const out: CiFinding[] = []
    for (const door of found.doors) {
      // As many equal risers as keep each within one step, from the door's floor to the ground.
      const risers = Math.max(1, Math.ceil(Number((door.height / limit('outsideStepMost')).toFixed(6))))
      out.push(
        finding({
          code: 'opening/door-no-steps',
          severity: 'fail',
          where: [door.opening, door.room],
          about: context.opening(door.opening),
          found: words('ci.found.doorNoSteps', { height: metres(door.height), floor: spoken(context.floor(door.floor)) }),
          fits: words('ci.fits.doorNoSteps', { way: words(`describe.way.${door.faces}` as MessageKey), risers, rise: metres(door.height / risers) }),
          fix: fixOf('opening/door-no-steps'),
        }),
      )
    }
    for (const edge of found.edges) {
      out.push(
        finding({
          code: 'floor/edge-unguarded',
          severity: 'warn',
          where: edge.wall === null ? [edge.id] : [edge.id, edge.wall],
          about: about(context, edge.kind, edge.id),
          found: words('ci.found.edgeUnguarded', { from: point(edge.from), to: point(edge.to), length: metres(edge.length), drop: metres(edge.drop), floor: spoken(context.floor(edge.floor)) }),
          fits: words('ci.fits.edgeUnguarded'),
          fix: fixOf('floor/edge-unguarded'),
        }),
      )
    }
    for (const deck of found.decks) {
      out.push(
        finding({
          code: 'item/deck-no-way-down',
          severity: 'warn',
          where: [deck.id],
          about: about(context, deck.kind, deck.id),
          found: words('ci.found.deckNoWayDown', { height: metres(deck.height), floor: spoken(context.floor(deck.floor)) }),
          fits: words('ci.fits.deckNoWayDown'),
          fix: fixOf('item/deck-no-way-down'),
        }),
      )
    }
    return out
  },
}

/** A room by its name, a placed deck by its id. */
const about = (context: CiContext, kind: 'room' | 'item', id: string) => (kind === 'room' ? context.room(id) : said('ci.thing.deck', { id: name(id) }))
