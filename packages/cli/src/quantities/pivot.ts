/**
 * CMD-94: `grid_count`'s two-way counts and ratios, on top of `groupParts` (`query.ts`).
 *
 * - `splitGroups`: each group of `by` split again by a second field (`then_by`), so "area per
 *   department per floor" is one call: every cell is a group of its own, counted and summed the
 *   way a group is.
 * - `ratiosOf`: a group's sums over its total of another field (`per`): square metres per seat,
 *   per person, per desk. None where that total is 0 or no part gives it.
 * - `textInSums`: the text a summed field holds on some parts (`"TBC"`), by value and count, so an
 *   answer names it instead of counting it only as a part with none.
 *
 * Pure: the parts asked of in, plain data out.
 */
import { factText } from '@ongrid/floorplan/types/floorplan'
import { fieldName, groupParts, type Asked, type Field, type Group, type Part } from './query'
import type { AreaUnit } from '@ongrid/floorplan/types/units'

/** One group of `by`, with its parts split by `then_by`. */
export interface SplitGroup {
  readonly value: Group['value']
  readonly split: readonly Group[]
}

/**
 * Each group's parts split by a second field, in the order of `groups`; a cell's groups are
 * ordered as `groupParts` orders them, "not stated" last.
 */
export function splitGroups(asked: Asked, parts: readonly Part[], groups: readonly Group[], thenBy: Field, sums: readonly Field[], areaUnit: AreaUnit = 'm2'): SplitGroup[] {
  const byId = new Map(parts.map((part) => [part.id, part] as const))
  return groups.map((group) => {
    const own = group.ids.flatMap((id) => {
      const part = byId.get(id)
      return part === undefined ? [] : [part]
    })
    return { value: group.value, split: groupParts(asked, own, thenBy, sums, areaUnit) }
  })
}

/** Each summed field over the group's total of `per`, rounded as a sum is; null where that total is 0. */
export function ratiosOf(asked: Asked, parts: readonly Part[], ids: readonly string[], sums: Readonly<Record<string, number>>, per: Field): Record<string, number | null> {
  const wanted = new Set(ids)
  let total = 0
  for (const part of parts) {
    if (!wanted.has(part.id)) continue
    const value = asked.value(part, per)
    if (typeof value === 'number') total += value
  }
  return Object.fromEntries(Object.entries(sums).map(([name, sum]) => [name, total === 0 ? null : Math.round((sum / total) * 10000) / 10000]))
}

/** The text values a summed field holds, by field name: each value with how many parts give it, most first. */
export function textInSums(asked: Asked, parts: readonly Part[], sums: readonly Field[]): Record<string, { value: string; count: number }[]> {
  const out: Record<string, { value: string; count: number }[]> = {}
  for (const field of sums) {
    const seen = new Map<string, number>()
    for (const part of parts) {
      const value = asked.value(part, field)
      if (value === null || typeof value === 'number' || Array.isArray(value)) continue
      const words = factText(value as string | boolean)
      seen.set(words, (seen.get(words) ?? 0) + 1)
    }
    if (seen.size > 0) out[fieldName(field)] = [...seen].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
  }
  return out
}
