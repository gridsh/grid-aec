/**
 * The report of the full check: the plan checks of the core, plus what the full check adds to
 * them (a plan with no rooms says so, and what each check looked at).
 *
 * Every type here widens the core's own, so a report from this package reads like a report from
 * the core with more in it. Plain data, so it survives `JSON.stringify`. A report never says a
 * plan complies: no findings only means these checks found nothing. Grid applies no figure from
 * a building code (COD-9): the figures a check compares a plan with are geometry, or the
 * person's own.
 */

import type { Said } from '@ongrid/floorplan/messages'
import type {
  FindingCode as PlanFindingCode,
  HeldFinding,
  NotChecked as PlanNotChecked,
  NotCheckedReason as PlanNotCheckedReason,
  RuleFinding as PlanRuleFinding,
  RulesReport as PlanRulesReport
} from '@ongrid/floorplan/geometry'

export { RULES_REPORT_SCHEMA_VERSION } from '@ongrid/floorplan/geometry'
export type { Rule, RuleSource, RouteStep } from '@ongrid/floorplan/geometry'

export type FindingCode = PlanFindingCode

export type RuleFinding = PlanRuleFinding

export type NotCheckedReason =
  | PlanNotCheckedReason
  /** MSG-2 (lab CH-1): the plan has no rooms, so no check that looks at rooms ran. About the whole plan. */
  | 'no_rooms'

export interface NotChecked extends Omit<PlanNotChecked, 'reason' | 'held'> {
  readonly reason: NotCheckedReason
  /**
   * MSG-5, only on `cannot_be_drawn`: the findings held back because they rest on a part that
   * could not be drawn, each with the parts it waits for.
   */
  readonly held?: readonly HeldFinding<RuleFinding>[]
  /** ARE-129, only on `no_rooms`: the plan is massing, its floors outlines with no rooms. */
  readonly massing?: true
}

/**
 * Why a check did not look at a part (MSG-2). Three kinds: the check could not look at it
 * (`cannot_be_drawn`, `waits_for_part`, `no_stairs`, `way_out_not_drawn`, `no_rooms`,
 * `alone_off_ground`), the check is not about it (`use_not_covered`), or it looked at it as part
 * of its room (`part_of_room`, CNT-8).
 */
export type SkipReason =
  | 'cannot_be_drawn'
  | 'no_stairs'
  | 'way_out_not_drawn'
  /** CNT-6: the floor's way out goes on through common parts the plan does not draw. */
  | 'way_out_through_common_parts'
  | 'no_rooms'
  /**
   * MSG-5: the check looked, but its finding rests on a part that could not be drawn, so it was
   * held back (`NotChecked.held`).
   */
  | 'waits_for_part'
  /** The only room on a floor off the ground: reached by a stair the plan cannot draw, so not asked for a door. */
  | 'alone_off_ground'
  /** The check is for rooms of other uses. */
  | 'use_not_covered'
  /** CNT-8: a zone of another room, which the check looks at as a whole, with the zone's use. */
  | 'part_of_room'
  /** LVL-4: the plan states no ground level for the site, so no door or window is set against it. */
  | 'no_ground_level'
  /** BRF-3: the building's outline could not be worked out, so no distance to the plot's boundary was measured. */
  | 'no_building_outline'
  /** BRF-3: the plot's boundary crosses itself or encloses no ground, so nothing is measured from it. */
  | 'boundary_not_closed'

/** Parts of one floor, by id. `floor` is empty for parts of the whole plan. */
export interface CoverageGroup {
  readonly floor: string
  readonly ids: readonly string[]
}

/** Parts a check did not look at, on one floor, and why. */
export interface CoverageSkip extends CoverageGroup {
  readonly reason: SkipReason
  /** One wording per reason, in plain words, in English. */
  readonly why: string
  /** MSG-11: `why` by key and values (`skipWhySaid`); not enumerable. */
  readonly said?: Said
}

/**
 * What one check looked at in this plan (MSG-2, lab CH-1, CH-4): the parts it looked at and the
 * parts it skipped, with the reason, each by floor. Every room of the plan is either under
 * `lookedAt` or under `skipped` of each check that looks at rooms, so an empty list of findings
 * can be read for what it is: these parts were looked at and nothing was found in them.
 */
export interface CheckCoverage {
  readonly ruleId: string
  readonly title: string
  /** What the check looks at: whole floors, rooms, doors and openings, or the edges of the plot's boundary (BRF-3), by number. */
  readonly looksAt: 'floor' | 'room' | 'door' | 'edge'
  readonly lookedAt: readonly CoverageGroup[]
  /** How many parts it looked at: the ids under `lookedAt`, counted. */
  readonly lookedAtCount: number
  readonly skipped: readonly CoverageSkip[]
  /** How many parts it skipped. */
  readonly skippedCount: number
  /** How many findings it gave. */
  readonly findings: number
}

export interface RulesReport extends Omit<PlanRulesReport, 'findings' | 'notChecked'> {
  /** Exit findings first; each by floor level, code and rooms. */
  readonly findings: readonly RuleFinding[]
  readonly notChecked: readonly NotChecked[]
  /**
   * MSG-2: what each check looked at and skipped, one entry per check Grid has, in `RULES` order,
   * whether it ran or not. `rules` lists only the checks that looked at something.
   */
  readonly coverage: readonly CheckCoverage[]
}
