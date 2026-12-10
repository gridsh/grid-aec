/**
 * The full check as notes a person reads on the plan.
 *
 * The notes of the core's plan checks come from the core, unchanged (`@ongrid/floorplan/notes`):
 * each title is the finding's one wording (MSG-1), the same words as its `message`, and the detail
 * says more from its code and ids. This adds what the full check says beside them: what it did
 * not cover and what no check looks at. Grid applies no figure from a building code (COD-9), so
 * every note is the core's. Pure.
 */

import { type NotCheckedReason as PlanNotCheckedReason, type FloorPlan } from '@ongrid/floorplan/geometry'
import { planNotes as planCheckNotes } from '@ongrid/floorplan/notes'
import type { RulesReport } from '../checks/types'

export type { NoteText, PlanNote, PlanNotesView } from '@ongrid/floorplan/notes'
import type { PlanNotesView } from '@ongrid/floorplan/notes'

const PLAN_REASONS: ReadonlySet<string> = new Set(['no_stairs', 'cannot_be_drawn', 'way_out_not_drawn', 'way_out_through_common_parts'] satisfies PlanNotCheckedReason[])

const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`)

export function planNotes(plan: FloorPlan, report: RulesReport): PlanNotesView {
  // The core writes the notes of its own findings; only what it was told is decided here.
  const fromCore = planCheckNotes(plan, {
    schemaVersion: report.schemaVersion,
    rules: report.rules,
    findings: report.findings,
    // The core's notes read its notices to word a room cut off from a way out not drawn.
    // MSG-5: without the findings they hold back, which the core's notes do not read.
    notChecked: report.notChecked
      .filter((n): n is typeof n & { reason: PlanNotCheckedReason } => PLAN_REASONS.has(n.reason))
      .map((n) => ({ reason: n.reason, floor: n.floor, rooms: n.rooms, openings: n.openings, message: n.message })),
    limits: []
  }).notes
  return {
    notes: fromCore,
    notChecked: report.notChecked.map((n) => sentence(n.message)),
    limits: report.limits.map(sentence)
  }
}
