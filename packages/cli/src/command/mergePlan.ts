/**
 * CMD-152: `grid merge-plan %O %A %B %P`, git's merge driver for plan files. Git runs it, in the
 * top folder of the work tree, when both branches of a merge changed a plan file whose
 * attributes say `merge=grid`: with the common ancestor's version (%O), ours (%A), theirs (%B)
 * and the file's path (%P). It merges the three part by part (`versions/merge.ts`), writes the
 * plan over ours and exits 0, or, where a part was changed both ways, leaves that part as ours,
 * says each conflict with both sides' changes and exits 1, for git to stop the merge there.
 *
 * Ours or theirs that is no plan (a merge left unfinished, text that is not JSON) is not merged:
 * the file stays ours, and the command says why and exits 1. `docs/commands.md` gives the git
 * config lines.
 */
import { english, say } from '@ongrid/floorplan/messages'
import { openProject, type Project } from '../fs/projectFiles'
import { mergedText, mergePlanTexts, type MergeVersions } from '../versions/merge'
import { sideSaid } from '../versions/mergeWords'
import { UsageError, type OptionSpecs } from './options'
import { PlanRefused } from './plan'
import { PLAN_FILE_MAX_BYTES } from './planText'

/** Exit 0: merged, nothing left for a person. */
const MERGED = 0
/** Exit 1: a conflict, or a side that is no plan: git stops the merge at this file. */
const CONFLICTED = 1

/** The command's entry in the list of commands: git runs it, so `grid --help` leaves it out. */
export const MERGE_PLAN_COMMAND: { readonly usage: string; readonly summary: string; readonly options: OptionSpecs; readonly hidden: true } = {
  usage: 'grid merge-plan <ancestor> <ours> <theirs> [<path>]',
  summary: say('en', 'merge.summary'),
  options: {},
  hidden: true,
}

/** A file git named, as text; an error says which and why. */
function readNamed(project: Project, file: string): string {
  try {
    return project.readText(file, PLAN_FILE_MAX_BYTES).text
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === undefined) throw error
    throw new PlanRefused(say('en', 'merge.read', { file, why: (error as Error).message }))
  }
}

/**
 * Merges the plan files git names in `positionals`: the ancestor, ours and theirs, then the path.
 * Writes the merged plan over ours and says what it did. Returns the exit code.
 */
export function runMergePlan(positionals: readonly string[], cwd: string, out: (text: string) => void): number {
  if (positionals.length < 3 || positionals.length > 4) throw new UsageError(say('en', 'merge.files', { count: positionals.length }))
  const [baseFile, oursFile, theirsFile, named] = positionals as [string, string, string, string | undefined]
  const project = openProject(undefined, cwd)
  const file = named ?? oursFile
  const texts: MergeVersions<string> = { base: readNamed(project, baseFile), ours: readNamed(project, oursFile), theirs: readNamed(project, theirsFile) }
  const outcome = mergePlanTexts(texts, file)
  if (outcome.kind === 'unread') {
    out(`${say('en', 'merge.unread', { file, side: sideSaid(outcome.side), why: outcome.why })}\n`)
    return CONFLICTED
  }
  if (!outcome.asOurs) project.writeFile(oursFile, mergedText(outcome.plan))
  if (outcome.conflicts.length === 0) {
    out(`${outcome.taken === 0 ? say('en', 'merge.clean.none', { file }) : say('en', 'merge.clean', { file, count: outcome.taken })}\n`)
    return MERGED
  }
  const count = outcome.conflicts.length
  const head = count === 1 ? say('en', 'merge.conflicts.one', { file }) : say('en', 'merge.conflicts.many', { file, count })
  out(`${[head, ...outcome.conflicts.map((conflict) => `  ${english(conflict.said)}`)].join('\n')}\n`)
  return CONFLICTED
}
