/**
 * Grid rules: the plan checks and the front door (COD-9: Grid applies no figure from a building code).
 *
 * `inspectPlan` is the front door (MSG-1): it reads a plan, runs every check and returns one
 * record with one list and one count, and never throws. `docs/result-contract.md` is its
 * contract. `checkLocalRules` here is the full check it runs: the plan checks of
 * `@ongrid/floorplan` (`checkPlanSanity` there) with what each looked at, in one report. Only this
 * package exports a `checkLocalRules`. The atomic writer, which writes files, is a separate entry
 * (`@ongrid/rules/atomicWrite`), so this one stays free of Node.
 */

export * from './checks'
export * from './result'
export { planNotes } from './notes/notes'
export type { NoteText, PlanNote, PlanNotesView } from './notes/notes'
