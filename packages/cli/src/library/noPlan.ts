/**
 * MSG-47: `grid_measure what=library` before a plan exists. The library is Grid's own entries and
 * the office's files in the folder beside the plan; neither needs the plan, so a plan not yet
 * written (the default one, or a name still to be made) lists them with no plan's own entries.
 */
import { libraryFor } from './office'
import { libraryAnswer, LIBRARY_RULE } from './answer'
import { planFileOf, projectOf, type ToolContext } from '../mcp/toolkit'

/** The library's answer when the plan it names is not there yet, or null when it is (or another measure is asked). */
export function libraryBeforePlan(context: ToolContext, what: unknown, args: Record<string, unknown>): { text: string; data: Record<string, unknown> } | null {
  if (what !== 'library') return null
  const project = projectOf(context)
  const file = planFileOf(project, args['plan'])
  if (project.exists(file)) return null
  const { library, problems } = libraryFor(project, file, {})
  const found = libraryAnswer(library, problems, args['name'] as string | undefined)
  return { text: [...found.lines, 'No plan is written yet, so the plan\'s own entries are not listed.', LIBRARY_RULE].join('\n'), data: { what, answer: found.data, rule: LIBRARY_RULE } }
}
