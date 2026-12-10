/**
 * CMD-150: where Grid keeps a plan's own history: its change log (`history.ts`), its checkpoints
 * and its markers (`markers.ts`).
 *
 * Git is a plan's history, and a commit holds only the source. So in a project inside a git
 * repository these files are kept in the repository's git folder, under `.git/grid/`, at the
 * plan's place in the work tree: `plans/flat.json` keeps `.git/grid/plans/flat.history.jsonl`,
 * `.git/grid/plans/flat.checkpoints/` and `.git/grid/plans/flat.markers.json`. Git never commits
 * what is in its own folder, so undo and the markers work between commits and nothing of them is
 * committed. Outside git they are kept beside the plan, as before: `flat.history.jsonl` beside
 * `flat.json`.
 *
 * A project that kept them beside the plan before it was in git still reads them there until
 * Grid writes the new ones: the change log is carried over whole on the next change, the markers
 * on the next marker set.
 *
 * Every path goes through `fs/projectFiles.ts`, which allows that one folder outside the project.
 */
import path from 'path'
import type { Project } from '../fs/projectFiles'

/** The plan file's name without `.json`: `plan.json` is `plan`. */
export function planStem(planFile: string): string {
  const name = path.basename(planFile)
  return name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
}

/** The file of a plan's own beside it: `plan.json` and `.history.jsonl` give `plan.history.jsonl` beside it. */
export function besideFileOf(planFile: string, suffix: string): string {
  return path.join(path.dirname(planFile), `${planStem(planFile)}${suffix}`)
}

/**
 * Where a plan's file of that kind is kept: under `.git/grid/` in a git repository, else beside
 * the plan (`besideFileOf`).
 */
export function keptFileOf(project: Project, planFile: string, suffix: string): string {
  const beside = besideFileOf(planFile, suffix)
  const keep = project.gitKeep()
  if (keep === null) return beside
  let real: string
  try {
    real = project.resolve(planFile)
  } catch {
    return beside
  }
  const place = path.relative(keep.top, path.dirname(real))
  if (place.startsWith('..') || path.isAbsolute(place)) return beside
  return path.join(keep.folder, place, `${planStem(real)}${suffix}`)
}

/** Whether the plan's files are kept in the git folder rather than beside it. */
export function keptInGit(project: Project, planFile: string, suffix: string): boolean {
  return keptFileOf(project, planFile, suffix) !== besideFileOf(planFile, suffix)
}

/**
 * A kept file's path as an answer names it: relative to the project folder when it is inside it,
 * else from the git folder's name, `.git/grid/...`, so no answer says where the disk keeps it.
 */
export function keptShown(project: Project, real: string): string {
  const keep = project.gitKeep()
  const relative = project.relative(real)
  if (keep === null || !relative.startsWith('..')) return relative
  return ['.git', path.relative(keep.gitFolder, real).split(path.sep).join('/')].join('/')
}
