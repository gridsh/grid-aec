/**
 * QAR-22: the schedules match the tags. The schedules are worked out from the plan, so a tag on
 * the plan and its row can only part where the plan says two things at once:
 *
 * - `type/unknown`: a door, window or wall names a type the plan's types do not hold, so its
 *   tag is in no row of the schedule of types. It fails, naming the types that are there.
 * - `set/tag-mismatch`: an opening states its tag (its fact `mark`) and another holds the same
 *   tag first, so the schedule lists it under another. It fails, with the tag the schedule gives.
 * - `set/count-mismatch`: the plan holds doors or windows the schedule counts in no row (one on
 *   a wall of a floor the plan does not have, say). It fails, naming them.
 * - `set/type-unused`: a type in the plan's types that no part names. The schedule of types has
 *   no row for it; a list kept to choose from is a choice, so it warns.
 */
import { phaseReading, typeIssues } from '@ongrid/floorplan/geometry'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan, Opening } from '@ongrid/floorplan/types/floorplan'
import { openingSchedule } from '../../quantities/schedule'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

type TypeList = 'walls' | 'doors' | 'windows'
const LIST_OF = { wall: 'walls', door: 'doors', window: 'windows' } as const satisfies Record<string, TypeList>
const typeIds = (plan: FloorPlan, list: TypeList): string[] => (plan.types?.[list] ?? []).map((type) => type.id)

function unknownTypes(context: CiContext): CiFinding[] {
  const plan = context.plan
  // A default naming a type the plan does not hold reaches each part that takes it, named there.
  return typeIssues(plan)
    .filter((issue) => issue.code === 'type/unknown' && issue.entity !== 'plan')
    .flatMap((issue) => {
      const wall = issue.entity === 'wall' ? plan.walls.find((w) => w.id === issue.id) : undefined
      const opening = issue.entity === 'opening' ? plan.openings.find((o) => o.id === issue.id) : undefined
      const part = wall !== undefined ? 'wall' : opening?.type === 'window' ? 'window' : 'door'
      const named = wall?.wallType ?? (opening?.type === 'window' ? opening.windowType : opening?.doorType)
      if (named === undefined) return []
      const held = typeIds(plan, LIST_OF[part])
      return [
        finding({
          code: 'type/unknown',
          severity: 'fail',
          where: [issue.id],
          about: wall !== undefined ? said('thing.wall', { id: name(wall.id) }) : context.opening(issue.id),
          found: words('ci.found.typeUnknown', { type: name(named) }),
          fits: held.length === 0 ? words('ci.fits.noTypes') : words('ci.fits.types', { types: joined(held.map((id) => name(id)), 'join.comma', 'join.and') }),
          fix: fixOf('type/unknown'),
        }),
      ]
    })
}

/** The tag an opening states, as the schedule reads it: its fact `mark`, trimmed. */
const statedTag = (opening: Opening): string | null => {
  const mark = opening.properties?.['mark']
  return typeof mark === 'string' && mark.trim().length > 0 ? mark.trim() : null
}

function tagsAndCounts(context: CiContext): CiFinding[] {
  const plan = context.plan
  const rows = openingSchedule(context.survey).rows
  const markOf = new Map(rows.map((row) => [row.id, row.mark] as const))
  const out: CiFinding[] = []
  for (const opening of plan.openings) {
    const tag = statedTag(opening)
    const mark = markOf.get(opening.id)
    if (tag === null || mark === undefined || mark === tag) continue
    const holder = rows.find((row) => row.mark === tag)
    const other: Value = holder === undefined ? name(tag) : context.opening(holder.id)
    const values = { tag: name(tag), mark: name(mark), other }
    out.push(
      finding({
        code: 'set/tag-mismatch',
        severity: 'fail',
        where: holder === undefined ? [opening.id] : [opening.id, holder.id],
        about: context.opening(opening.id),
        found: words('line.set/tag-mismatch.found', values),
        fits: words('ci.fits.tag', { mark: name(mark) }),
        fix: fixOf('set/tag-mismatch', values),
      })
    )
  }
  const phases = phaseReading(plan)
  for (const type of ['door', 'window', 'opening'] as const) {
    const held = plan.openings.filter((o) => o.type === type && phases.opening(o) !== 'demolished')
    const missing = held.filter((o) => !markOf.has(o.id))
    if (missing.length === 0) continue
    const counted = held.length - missing.length
    out.push(
      finding({
        code: 'set/count-mismatch',
        severity: 'fail',
        where: missing.map((o) => o.id),
        about: words('thing.plan'),
        found: words('line.set/count-mismatch.found', { held: held.length, counted, missing: joined(missing.map((o) => name(o.id)), 'join.comma', 'join.and') }),
        fits: words('ci.fits.count', { count: held.length }),
        fix: fixOf('set/count-mismatch'),
      })
    )
  }
  return out
}

function unusedTypes(context: CiContext): CiFinding[] {
  const plan = context.plan
  const named = {
    wall: new Set(plan.walls.flatMap((w) => (w.virtual === true || w.wallType === undefined ? [] : [w.wallType]))),
    door: new Set(plan.openings.flatMap((o) => (o.type === 'door' && o.doorType !== undefined ? [o.doorType] : []))),
    window: new Set(plan.openings.flatMap((o) => (o.type === 'window' && o.windowType !== undefined ? [o.windowType] : []))),
  }
  const out: CiFinding[] = []
  for (const part of ['door', 'window', 'wall'] as const) {
    for (const id of typeIds(plan, LIST_OF[part])) {
      if (named[part].has(id)) continue
      const values = { part: words(`ci.part.${part}`) }
      out.push(
        finding({
          code: 'set/type-unused',
          severity: 'warn',
          where: [id],
          about: said(`ci.thing.type.${part}`, { id: name(id) }),
          found: words('line.set/type-unused.found', values),
          fits: words('ci.fits.unused', values),
          fix: fixOf('set/type-unused'),
        })
      )
    }
  }
  return out
}

export const schedulesCheck: CiCheck = {
  name: words('ci.check.schedules'),
  run(context) {
    return [...unknownTypes(context), ...tagsAndCounts(context), ...unusedTypes(context)]
  },
}
