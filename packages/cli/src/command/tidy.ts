/**
 * `grid tidy <plan>`: the faults where walls meet (MSG-12), each with the fix Grid offers, and
 * with `--apply` the fixes chosen, made on the plan file.
 *
 * The faults and their fixes are `wallFaults` and `tidyPlan` in `@ongrid/floorplan`. A fix is
 * offered only after it was tried, and `tidyPlan` looks for the faults again before each one, so
 * a fix an earlier one made needless is skipped and said so. The plan file is changed as read:
 * every key it had is kept. Nothing here checks a building rule.
 */
import { keptDerived } from '@ongrid/floorplan/rooms'
import { planHasPhases, planInState, tidyPlan, wallFaults, type EditablePlan, type WallFault } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Project } from '../fs/projectFiles'
import { outsideLines } from '../quantities/outside'
import { UsageError } from './options'
import type { LoadedPlan } from './plan'

export interface TidyRequest {
  readonly apply?: string
  readonly out?: string
}

export interface TidyFault {
  readonly id: string
  readonly kind: string
  readonly floor: string
  readonly walls: readonly string[]
  readonly rooms: readonly string[]
  readonly message: string
  /** The fix in words, or null when none is offered. */
  readonly fix: string | null
  /** WRT-36: the rooms the fix would leave with no way in, which its sentence warns of. */
  readonly seals: readonly string[]
}

export interface TidyList {
  readonly faults: readonly TidyFault[]
}

export interface TidyApplied {
  readonly applied: readonly TidyFault[]
  readonly skipped: readonly { readonly id: string; readonly why: string }[]
  /** The faults the tidied plan still has. */
  readonly left: readonly TidyFault[]
  /** CMD-66: what the fixes did to the outside outline, a sentence each; empty when it stayed. */
  readonly outside: readonly string[]
  /** The plan file written, as the project shows it, or null when no fix was made. */
  readonly written: string | null
}

function shown(fault: WallFault): TidyFault {
  return {
    id: fault.id,
    kind: fault.kind,
    floor: fault.floor,
    walls: fault.walls,
    rooms: fault.rooms,
    message: fault.message,
    fix: fault.fix?.says ?? null,
    seals: fault.fix?.seals ?? [],
  }
}

/** The faults of a plan, as read, leaving out what validation could not draw. */
export function tidyList(loaded: LoadedPlan): TidyList {
  // CNT-10: the walls of a plan with phases meet as they will after the work.
  return { faults: wallFaults(planInState(loaded.plan, 'after'), { broken: loaded.broken }).map(shown) }
}

/**
 * Makes the fixes asked for on the plan file as read, and gives the file's new text. The plan
 * was read and checked by `loadPlan` first, so its text is JSON and a Grid plan.
 */
export function tidyFile(
  project: Project,
  planFile: string,
  ids: readonly string[] | 'all',
): { readonly text: string | null; readonly applied: readonly TidyFault[]; readonly skipped: TidyApplied['skipped']; readonly left: readonly TidyFault[]; readonly outside: readonly string[] } {
  // The lists the schema defaults to empty are given here only when the file leaves them out.
  const raw = { walls: [], rooms: [], openings: [], ...(JSON.parse(project.readText(planFile).text) as object) } as RawPlan
  // CNT-10: a fix joins, cuts or takes out walls of the file, which knows nothing of the states a
  // plan with phases holds, or of the shell a fit-out stands in.
  if (planHasPhases(parseFloorPlan(raw))) {
    throw new UsageError('grid_tidy with apply does not change a plan with phases or a base plan yet: its fixes would join, cut or take out walls across what stands before and after the work, or the shell. Make the fixes with the edit tools, which keep each part\'s phase and leaves the base as it is.')
  }
  const result = tidyPlan(raw, ids === 'all' ? undefined : ids, (plan) => parseFloorPlan(plan))
  // A plan written rooms first keeps its derived boundaries derived through Grid's own fixes (WRT-2).
  const tidied = keptDerived(raw.rooms, result.plan)
  const left = wallFaults(parseFloorPlan(tidied)).map(shown)
  return {
    text: result.applied.length > 0 ? `${JSON.stringify(tidied, null, 2)}\n` : null,
    applied: result.applied.map(shown),
    skipped: result.skipped,
    left,
    outside: result.applied.length > 0 ? outsideLines(parseFloorPlan(raw), parseFloorPlan(tidied)) : [],
  }
}

/** A plan file as read: what a fix changes, and every other key as it was. */
type RawPlan = EditablePlan & Record<string, unknown>

