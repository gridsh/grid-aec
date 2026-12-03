/**
 * SHT-56: the floors a section cuts at different levels that nothing joins. A stair or a ramp the
 * plan states joins its two floors, and a chain of them joins the floors along it. Floors that both
 * hold a room used as a stair or a lift are taken as joined: the section says on its own when such
 * a room has no stair stated (`no-stair`).
 */

import type { FloorPlan } from './plan'
import { floorOf } from './floors'
import { tolerance } from './tolerances'

export interface CutLevel {
  readonly floor: string
  readonly level: number
}

export interface UnjoinedPair {
  readonly lower: string
  readonly upper: string
}

/** Each neighbouring pair of the cut levels, at different heights, that nothing joins. `cut` in any order. */
export function unjoinedLevels(plan: FloorPlan, cut: readonly CutLevel[]): UnjoinedPair[] {
  const sorted = [...cut].sort((a, b) => a.level - b.level)
  const parent = new Map<string, string>()
  const find = (id: string): string => {
    let root = id
    while ((parent.get(root) ?? root) !== root) root = parent.get(root)!
    parent.set(id, root)
    return root
  }
  const join = (a: string, b: string): void => {
    parent.set(find(a), find(b))
  }
  for (const link of [...(plan.stairs ?? []), ...(plan.ramps ?? [])]) join(link.from, link.to)
  const served = [...new Set(plan.rooms.filter((r) => r.use === 'stair' || r.use === 'lift').map((r) => floorOf(r)))]
  for (const floor of served.slice(1)) join(served[0]!, floor)
  const pairs: UnjoinedPair[] = []
  for (let i = 0; i + 1 < sorted.length; i++) {
    const lower = sorted[i]!
    const upper = sorted[i + 1]!
    if (upper.level - lower.level <= tolerance('sameFloorLevel')) continue
    if (find(lower.floor) !== find(upper.floor)) pairs.push({ lower: lower.floor, upper: upper.floor })
  }
  return pairs
}
