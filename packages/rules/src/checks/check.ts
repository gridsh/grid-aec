/**
 * The full check: the core's plan checks, with what each looked at.
 *
 * One call, one report. The plan checks run in the core, unchanged; the full check reads each floor
 * the way the core reads it, says what every check looked at and skipped (MSG-2), holds back a
 * finding that rests on a part the reader left out (MSG-5), and says when the plan has no rooms.
 * Grid applies no figure from a building code (COD-9): every check is about the drawing's
 * geometry or the person's own figures. Pure: a plan in, plain data out. No AI, no file, no
 * network.
 */

import { checkPlanSanity, outlinedFloors, planFloors, planForFloor, planInState, type FloorPlan } from '@ongrid/floorplan/geometry'
import { drawable } from '@ongrid/floorplan/geometry/rules/check'
import type { LeftOutPart } from '@ongrid/floorplan/types/readParts'
import { coverageOf, heldCoverage, LOOKS_AT, planCheckScopes } from './coverage'
import { messages } from './messages'
import type { CheckCoverage, NotChecked, RuleFinding, RulesReport } from './types'

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export interface CheckOptions {
  /**
   * MSG-5: the walls, rooms and openings the reader left out of the plan (`readPlanParts`). A
   * finding that rests on one is held back, as one on a part the drawing check leaves out is.
   */
  readonly leftOut?: readonly LeftOutPart[]
  /**
   * CNT-10: the base plan a fit-out names (`FloorPlan.base`), as read by the caller, which reads
   * files: its walls and openings are read into the plan as existing (`mergeBase`) before any
   * check. Left out, a fit-out is checked without its shell.
   */
  readonly base?: FloorPlan
}

export function checkLocalRules(stated: FloorPlan, options: CheckOptions = {}): RulesReport {
  // CNT-10: the checks are for the building as it will be after the work.
  const plan = planInState(stated, 'after')
  const base = checkPlanSanity(plan, { leftOut: options.leftOut ?? [] })
  const floors = planFloors(plan)
  const level = new Map(floors.map((f) => [f.id, f.level] as const))
  const findings: RuleFinding[] = [...base.findings]
  const notChecked: NotChecked[] = []
  const read = new Map<string, ReturnType<typeof drawable>>()
  for (const floor of floors) read.set(floor.id, drawable(planForFloor(plan, floor.id)))
  // The plan checks' notices, floor by floor, then those about the whole plan (BRF-3: no distance
  // to the boundary measured).
  for (const floor of floors) notChecked.push(...base.notChecked.filter((notice) => notice.floor === floor.id))
  notChecked.push(...base.notChecked.filter((notice) => notice.floor === ''))
  // A plan of walls alone: no check that looks at rooms ran, and the report says so (CH-1).
  // ARE-129: a plan whose floors state outlines is massing, said once as massing.
  if (plan.rooms.length === 0) {
    const massing = outlinedFloors(plan).length > 0
    notChecked.push({ reason: 'no_rooms', floor: '', rooms: [], openings: [], message: massing ? messages.noRoomsMassing() : messages.noRooms(), ...(massing ? { massing: true as const } : {}) })
  }
  // Every check Grid has, with what it looked at; a check that looked at nothing is not listed as
  // applied (MSG-2).
  const findingsOf = (ruleId: string): number => findings.filter((f) => f.ruleId === ruleId).length
  const planScopes = planCheckScopes(plan, base, read)
  // A plan check this file does not know yet keeps no coverage, and stays listed: a test fails.
  const coverage: CheckCoverage[] = base.rules
    .filter((rule) => Object.hasOwn(LOOKS_AT, rule.id))
    .map((rule) => coverageOf(rule, planScopes.get(rule.id) ?? [], findingsOf(rule.id)))
  // MSG-5: a part whose finding was held back was not looked at, and says why.
  const heldBack = notChecked.flatMap((notice) => (notice.held ?? []).map((h) => h.finding))
  const covered = heldCoverage(coverage, heldBack)
  const looked = new Set([
    ...covered.filter((c) => c.lookedAtCount > 0).map((c) => c.ruleId),
    ...base.rules.filter((rule) => !Object.hasOwn(LOOKS_AT, rule.id)).map((rule) => rule.id)
  ])

  return {
    schemaVersion: base.schemaVersion,
    rules: base.rules.filter((rule) => looked.has(rule.id)),
    findings: findings.sort(
      (a, b) =>
        (level.get(a.floor) ?? 0) - (level.get(b.floor) ?? 0) ||
        byText(a.floor, b.floor) ||
        byText(a.code, b.code) ||
        byText(a.rooms.join(','), b.rooms.join(',')) ||
        byText(a.openings.join(','), b.openings.join(','))
    ),
    notChecked,
    limits: [...base.limits],
    coverage: covered
  }
}
