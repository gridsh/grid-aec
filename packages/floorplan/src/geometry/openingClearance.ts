/**
 * Openings that leave too little wall (CMD-109): a pier of wall between two openings on one wall
 * that is narrower than `pierNarrowest`, and an opening whose head stands closer than
 * `headClearance` under the top of its wall when a floor lies above. Both are only worth a look:
 * the openings still draw and nothing is left out.
 *
 * Read from the plan as it will stand after the work. A dividing line (virtual wall) and a wall
 * through floors have no such pier or head and are not read. The plan is never changed.
 */

import { planInState } from './phases'
import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import { openingSpan } from './wall'
import { limit, tolerance } from './tolerances'
import type { Issue } from './validate'
import { english, name, num, said } from '../messages/say'
import { withSaid } from './issueWords'
import { exactMetres } from './validate'

/** A note, plus the opening it is set against, so a line can name it. */
export interface ClearanceIssue extends Issue {
  /** The opening on the other side of a narrow pier. Empty for a head. */
  readonly hits: readonly string[]
}

const millimetres = (metres: number): string => String(Math.round(metres * 1000))

function note(code: 'opening/narrow-pier' | 'opening/head-near-floor-above', id: string, sentence: ReturnType<typeof said>, hits: readonly string[] = []): ClearanceIssue {
  return withSaid({ code, entity: 'opening', id, message: english(sentence), severity: 'warning', hits } as const, sentence)
}

/** The floors that have a floor of a higher level above them in the same building. */
function floorsWithOneAbove(plan: FloorPlan): ReadonlySet<string> {
  const floors = planFloors(plan)
  const out = new Set<string>()
  for (const floor of floors) {
    if (floors.some((other) => other.level > floor.level && (other.building ?? plan.building) === (floor.building ?? plan.building))) out.add(floor.id)
  }
  return out
}

/** Every narrow pier and every head close to the floor above, in plan order. Never throws. */
export function checkOpeningClearances(given: FloorPlan): readonly ClearanceIssue[] {
  const plan = planInState(given, 'after')
  const issues: ClearanceIssue[] = []
  const covered = floorsWithOneAbove(plan)
  const overrun = tolerance('openingOverrun')
  const stands = (part: { readonly phase?: string }): boolean => part.phase !== 'demolished'
  for (const wall of plan.walls) {
    if (wall.virtual || wall.through !== undefined || !stands(wall) || !Number.isFinite(wall.height)) continue
    const openings = plan.openings.filter((o) => o.wall === wall.id && stands(o) && [o.offset, o.width, o.sill, o.height].every(Number.isFinite))
    const spans = openings.map(openingSpan).sort((a, b) => a.from - b.from)
    // A pier between neighbours, along the wall. Touching openings leave none; overlapping ones are `opening/overlap`.
    for (let i = 1; i < spans.length; i++) {
      const before = spans[i - 1]!
      const after = spans[i]!
      const pier = after.from - before.to
      if (pier <= overrun || pier >= limit('pierNarrowest') - overrun) continue
      issues.push(
        note(
          'opening/narrow-pier',
          after.opening.id,
          said('issue.opening/narrow-pier', { first: name(before.opening.id), second: name(after.opening.id), wall: name(wall.id), pier: num(millimetres(pier)), limit: num(millimetres(limit('pierNarrowest'))) }),
          [before.opening.id]
        )
      )
    }
    if (!covered.has(floorOf(wall))) continue
    for (const opening of openings) {
      const left = wall.height - (opening.sill + opening.height)
      if (left < -overrun || left >= limit('headClearance') - overrun) continue
      issues.push(
        note(
          'opening/head-near-floor-above',
          opening.id,
          said('issue.opening/head-near-floor-above', { opening: name(opening.id), head: num(exactMetres(opening.sill + opening.height)), height: num(exactMetres(wall.height)), left: num(millimetres(Math.max(left, 0))), limit: num(millimetres(limit('headClearance'))) })
        )
      )
    }
  }
  return issues
}
