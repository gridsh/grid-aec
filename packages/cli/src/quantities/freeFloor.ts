/**
 * CMD-96: what stands on the floor and takes it from a room's free floor: the fixtures, as before
 * (CNT-12), and the furniture placed in the plan, which a person furnishing a lounge or a shop
 * reads as taken too. A rug lies underfoot and takes none; an item hung above the floor takes
 * none. Also the words the rules use for what a measure kept clear of, counted by kind, so no
 * rule says the plan holds no furniture when it does.
 */
import { INDICATOR_NOTE, isRaised, itemKindDefinition, liesUnderfoot, soundColumns, type FloorPlan, type Item } from '@ongrid/floorplan/geometry'
import { ENGLISH_SPEAKER, type Speaker } from '@ongrid/floorplan/messages'
import { fixtureCountText } from './fixtures'

/** Whether an item takes the floor it stands on from its room's free floor: a fixture, or furniture other than a rug, neither hung above the floor. */
export function standsOnFloor(item: Item): boolean {
  if (isRaised(item)) return false
  const group = itemKindDefinition(item.kind)?.group
  return group === 'fixture' || (group === 'furniture' && !liesUnderfoot(item.kind))
}

/** Whether an item is furniture that stands on the floor. */
export function furnitureStanding(item: Item): boolean {
  return itemKindDefinition(item.kind)?.group === 'furniture' && standsOnFloor(item)
}

/** Whether the plan holds a piece of furniture that stands on the floor. */
export function holdsFurniture(plan: FloorPlan): boolean {
  return (plan.items ?? []).some(furnitureStanding)
}

/**
 * What the way for a body and the use indicators keep clear of (`fixturesOf` in `use.ts`), counted
 * by kind: every item but a rug, and the columns. "1 shower, 4 sofas, 2 columns".
 */
export function clearOfText(plan: FloorPlan, rows: readonly { readonly kind: string }[], s: Speaker = ENGLISH_SPEAKER): string | null {
  const counts: Record<string, number> = {}
  for (const row of rows) if (!liesUnderfoot(row.kind)) counts[row.kind] = (counts[row.kind] ?? 0) + 1
  const columns = soundColumns(plan).length
  const parts = [...(Object.keys(counts).length === 0 ? [] : [fixtureCountText(counts, s)]), ...(columns === 0 ? [] : [`${columns} ${s.say(columns === 1 ? 'freeFloor.column' : 'freeFloor.columns')}`])]
  return parts.length === 0 ? null : parts.join(', ')
}

/**
 * The rule said under a measure that keeps clear of what stands (CNT-13's indicators, ARE-45's
 * way for a body): what it kept clear of, counted by kind, and whether the plan holds furniture.
 */
export function indicatorRule(plan: FloorPlan, rows: readonly { readonly kind: string }[], s: Speaker = ENGLISH_SPEAKER): string {
  const items = clearOfText(plan, rows, s) ?? s.say('freeFloor.nothing')
  return s.say(holdsFurniture(plan) ? 'use.rule.furniture' : 'use.rule.noFurniture', { note: s.text(INDICATOR_NOTE), items })
}

/** What the rooms on a way are kept clear of, in a few words: "fixtures", or "fixtures and furniture" on a plan that holds furniture. */
export function standingWords(plan: FloorPlan, s: Speaker = ENGLISH_SPEAKER): string {
  return s.say(holdsFurniture(plan) ? 'freeFloor.standing.both' : 'freeFloor.standing.fixtures')
}
