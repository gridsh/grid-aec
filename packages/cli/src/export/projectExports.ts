/**
 * Writes an export into the `exports/` folder beside the plan, where "Open in" keeps the copy
 * it hands to a CAD program. The folder is ignored by version history: exports are derived
 * files, and opening one in another program must not turn into a version.
 *
 * Every path goes through the project's resolver (`fs/projectFiles.ts`), so nothing lands
 * outside the project folder.
 */
import path from 'path'
import { pathProblem, type Project } from '../fs/projectFiles'

export const EXPORTS_DIR = 'exports'

const IGNORE_LINES = new Set(['exports', 'exports/', '/exports', '/exports/'])

/**
 * CMD-150: the lines `grid init` adds to `.gitignore`, so a commit holds only the source: the
 * exports and sheets (`exports/`), and the files Grid writes beside a plan of its own accord, its
 * change log, checkpoints and markers when the project is not in git yet (`versions/kept.ts`) and
 * the preview's record. The plan, the brief, `grid.json` and what the person decided stay in.
 */
export const GENERATED_IGNORED: readonly string[] = [`${EXPORTS_DIR}/`, '*.history.jsonl', '*.checkpoints/', '*.markers.json', '*.preview.json']

/** Whether a line of `.gitignore` already leaves out what `wanted` does. */
function ignores(line: string, wanted: string): boolean {
  const trimmed = line.trim()
  return wanted === `${EXPORTS_DIR}/` ? IGNORE_LINES.has(trimmed) : trimmed === wanted || trimmed === `/${wanted}`
}

/**
 * Adds each of `lines` the `.gitignore` in `folder` does not have, making the file when it isn't
 * there. Returns the lines it added.
 */
export function ensureIgnored(project: Project, folder: string, lines: readonly string[]): string[] {
  const file = path.join(folder, '.gitignore')
  // A linked .gitignore, symbolic or hard, could be a file anywhere. The export still goes
  // ahead; only the ignore line is left out.
  if (project.isLinked(file)) return []
  const text = project.readTextIfThere(file) ?? ''
  const there = text.split(/\r?\n/)
  const added = lines.filter((wanted) => !there.some((line) => ignores(line, wanted)))
  if (added.length === 0) return []
  const separator = text === '' || text.endsWith('\n') ? '' : '\n'
  project.appendText(file, `${separator}${added.join('\n')}\n`)
  return added
}

/**
 * Adds `exports/` to the `.gitignore` in `folder`, making the file when it isn't there.
 * Returns whether it added the line.
 */
export function ensureExportsIgnored(project: Project, folder: string): boolean {
  return ensureIgnored(project, folder, [`${EXPORTS_DIR}/`]).length > 0
}

/**
 * Writes `fileName` into `exports/` in `folder`, a folder of the project, replacing any
 * earlier copy with the same name. Returns the real path written.
 */
export function writeProjectExport(project: Project, folder: string, fileName: string, data: string | Uint8Array): string {
  if (!fileName || path.basename(fileName) !== fileName || fileName.startsWith('.') || pathProblem(fileName) !== null) {
    throw new Error(`Not a plain file name: ${JSON.stringify(fileName)}`)
  }
  const real = project.resolve(folder)
  const dir = project.makeFolder(path.join(real, EXPORTS_DIR))
  // Even a link that stays inside the project is refused: exports go in the plan's own folder.
  if (path.relative(real, dir) !== EXPORTS_DIR) {
    throw new Error(`the exports folder is a link to ${JSON.stringify(project.relative(dir))}: exports go into a plain exports folder beside the plan`)
  }
  ensureExportsIgnored(project, real)
  return project.writeFile(path.join(dir, fileName), data)
}
