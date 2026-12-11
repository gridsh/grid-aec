/**
 * QAR-22: `grid ci` after every change. When a change makes the set contradict itself where it
 * did not before, the change's answer ends with what `grid_ci` found new, at most a few lines,
 * and its last line, `ci: fail (n)`. A change that leaves the set as consistent as it was, or
 * makes no plan Grid can read, adds nothing: it never stops or refuses a change.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { loadPlanText } from '../command/plan'
import type { Project } from '../fs/projectFiles'
import { words, type CiFinding } from './finding'
import { ciSetOfFile } from './read'
import { ciLastLine, runCi } from './run'

/** The most findings an answer names after a change; the rest are counted, for grid_ci to list. */
export const NEW_FINDINGS_MAX = 3

const keyOf = (f: CiFinding): string => `${f.code}\u0000${f.where.join('\u0000')}\u0000${f.about}`

/** The plan in a text, or null when Grid cannot read it. */
function planOf(project: Project, file: string, text: string): FloorPlan | null {
  try {
    return loadPlanText(project, file, text, project.resolve(file)).plan
  } catch {
    return null
  }
}

/**
 * The lines to end a change's answer with, when the plan after the change fails `grid ci` with a
 * finding the plan before did not have; null when it does not. `before` is null for a new plan.
 */
export function ciAfterChange(project: Project, file: string, before: string | null, after: string): string | null {
  try {
    const now = planOf(project, file, after)
    if (now === null) return null
    // SHT-97: only what fails is read here, so the checks that only warn are left out.
    const result = runCi(ciSetOfFile(project, file, now), { failsOnly: true })
    if (result.pass) return null
    const was = before === null ? null : planOf(project, file, before)
    const known = new Set(was === null ? [] : runCi(ciSetOfFile(project, file, was), { failsOnly: true }).findings.filter((f) => f.severity === 'fail').map(keyOf))
    const fresh = result.findings.filter((f) => f.severity === 'fail' && !known.has(keyOf(f)))
    if (fresh.length === 0) return null
    const lines = [words('ci.afterChange'), ...fresh.slice(0, NEW_FINDINGS_MAX).map((f) => f.line)]
    if (fresh.length > NEW_FINDINGS_MAX) lines.push(words('ci.more', { count: fresh.length - NEW_FINDINGS_MAX }))
    lines.push(ciLastLine(result))
    return lines.join('\n')
  } catch {
    // The check after a change is told, never in the change's way.
    return null
  }
}
