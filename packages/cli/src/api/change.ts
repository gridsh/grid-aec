/**
 * CMD-73: one change to a plan in memory, as `writeChange` makes one to a file, less the file:
 * the plan read whole, surveyed, the patch worked out by the edit, made the work in a plan with
 * phases unless it is a `correction`, the items standing against a wall that moves moved with
 * it, refused when it would leave the drawing a problem it did not have, and applied to a copy
 * of the plan as stated, which keeps its rooms' numbers and the boundaries rooms text worked out.
 * The plan given is never changed: the plan given back is a new object.
 */
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { keptDerived } from '@ongrid/floorplan/rooms'
import { planInMetres } from '@ongrid/floorplan/types/units'
import { applyPatch, readingAfter, type Patch } from '../edit/edits'
import { newProblems, problemsText, type ProblemsOf } from '../edit/fit'
import { followWalls } from '../edit/items'
import { keepRoomNumbers } from '../edit/numbers'
import { phasedPatch } from '../edit/phases'
import { EditRefused } from '../edit/refused'
import { surveyPlan, type Survey } from '../quantities/survey'
import { readInMemory, refused, type PlanFile, type PlanInput, type Refused } from './read'

/** What every change takes besides its own request. */
export interface ChangeOptions {
  /**
   * In a plan with phases a change is building work: what it takes out is marked demolished and
   * what it adds new. `true` corrects the survey instead, every phase staying as it was.
   */
  readonly correction?: boolean
}

/** A change made: the plan to keep, Grid's reading of it, and what the change did, in Grid's words. */
export interface Changed {
  readonly ok: true
  /** The plan after the change as its file would hold it: keep this one, and pass it to the next call. */
  readonly file: PlanFile
  /** The plan after the change as Grid reads it, every default filled in. Frozen. */
  readonly plan: FloorPlan
  /** One line per thing changed: each a single line of text (CMD-146). */
  readonly said: readonly string[]
  /** What the request left open and Grid chose. */
  readonly guessed: readonly string[]
  /** What the change could not keep as it was. */
  readonly couldNotKeep: readonly string[]
}

/** The edit itself: the plan surveyed, a way to test a patch against the drawing, the plan as stated; a patch out. */
export type MakePatch = (survey: Survey, problemsOf: ProblemsOf, stated: FloorPlan) => Patch

/** CMD-146: a thing changed said on one line, however the edit wrote it. */
const oneLine = (said: string): string => said.replace(/\s*\n\s*/g, ' ').trim()

/** Makes one change to the plan given, in memory; refused with its record, and nothing changed. */
export function changeInMemory(input: PlanInput, options: ChangeOptions, make: MakePatch): Changed | Refused {
  try {
    // Read whole: the plan is written back, and a part the reader left out would be lost unseen.
    const loaded = readInMemory(input, { whole: true })
    const stated = loaded.plan
    const planAfter = (patch: Patch): FloorPlan => keptDerived(stated.rooms, readingAfter(stated, patch) as unknown as Record<string, unknown>) as unknown as FloorPlan
    const asWork = (patch: Patch): Patch => (options.correction === true ? patch : phasedPatch(stated, patch))
    const problemsOf: ProblemsOf = (patch) => newProblems(stated, planAfter(asWork(patch)))
    let patch = asWork(make(surveyPlan(stated), problemsOf, stated))
    patch = followWalls(stated, patch, planAfter)
    const fresh = newProblems(stated, planAfter(patch))
    if (fresh.length > 0) throw new EditRefused(`That change would break the drawing: ${problemsText(fresh)}`)
    // The file's own JSON, in metres, so a field Grid does not read is kept as it was.
    const raw = planInMetres(JSON.parse(loaded.text) as Record<string, unknown>).raw
    const file = keepRoomNumbers(stated, keptDerived(stated.rooms, applyPatch(raw, patch))) as PlanFile
    const after = readInMemory(file)
    return { ok: true, file, plan: deepFreeze(after.plan), said: patch.said.map(oneLine), guessed: [...(patch.guessed ?? [])], couldNotKeep: [...(patch.notKept ?? [])] }
  } catch (error) {
    return refused(error)
  }
}
