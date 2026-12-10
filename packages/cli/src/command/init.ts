/**
 * `grid init [<folder>]`: starts a project folder, so every other command knows where things are.
 *
 *   <folder>/grid.json    marks the folder as a Grid project, and holds the project's id
 *   <folder>/plan.json    the plan: a starter two-room flat
 *   <folder>/exports/     where grid export writes
 *   <folder>/.gitignore   keeps exports/ and the files Grid makes out of version history
 *   <folder>/.gitattributes  names Grid's diff and merge drivers for plan files
 *
 * CMD-150: git is a plan's history, and a commit holds only the source: the plan, the brief,
 * `grid.json` and what the person decided. `.gitignore` leaves out the exports and sheets and the
 * files Grid makes itself (`GENERATED_IGNORED`); `.gitattributes` names the drivers that diff and
 * merge a plan by its parts (`*.plan.json` and `plan.json`: `diff=grid merge=grid`), with a line on
 * how to turn them on. Init changes no git setting unless asked: `grid init --git` also writes the
 * drivers into the repository's config (`GIT_DRIVERS`), and in a folder that is a Grid project
 * already it does only that and the two files. Without the drivers git diffs and merges a plan as
 * text, as before.
 *
 * A folder is a Grid project when it holds `grid.json`. Inside one, `check`, `draw` and
 * `export` read `plan.json` when no plan file is named, and `export` writes into `exports/`.
 *
 * The rules store (`@ongrid/rules/store`) keeps a project's build location and rules sheet on
 * this computer, outside the project folder, so a copy of the project never carries them. It
 * names them by the project's id, which is why `grid.json` holds one. Nothing of the store is
 * written into the folder.
 *
 * `init` never replaces a file. It refuses a folder that already holds `grid.json` or
 * `plan.json`, and writes into any other folder, empty or not, adding only its own files.
 */
import { randomUUID } from 'crypto'
import path from 'path'
import { ensureIgnored, EXPORTS_DIR, GENERATED_IGNORED } from '../export/projectExports'
import { PathRefused, quoted, startProjectFolder, type Project } from '../fs/projectFiles'
import starterPlan from './starter-plan.json'
import { UsageError, type OptionSpecs } from './options'
import { PlanRefused } from './plan'

/** The file that makes a folder a Grid project. */
export const PROJECT_FILE = 'grid.json'
/** The plan of a Grid project, beside `grid.json`. */
export const PROJECT_PLAN = 'plan.json'

export const INIT_OPTIONS: OptionSpecs = {}

/** CMD-150: `--git`, taken by `grid init` once the command passes it on as `InitAsked.git`. */
export const INIT_GIT_OPTION: OptionSpecs = {
  '--git': { takesValue: false, help: 'Also turn on Grid\'s diff and merge drivers in the git repository\'s own config. In a Grid project already, does only that.' },
}

/** What `grid init` is asked for besides the folder. */
export interface InitAsked {
  /** CMD-150: `--git`: write the drivers into the repository's config. */
  readonly git?: boolean
}

/** CMD-150: the file that names the drivers, and the lines it gets: a plan diffs and merges with Grid's. */
export const ATTRIBUTES_FILE = '.gitattributes'
export const GIT_ATTRIBUTES: readonly string[] = ['*.plan.json diff=grid merge=grid', 'plan.json diff=grid merge=grid']
const ATTRIBUTES_NOTE = '# Grid diffs and merges plans by their parts once its drivers are on: run grid init --git.'

/**
 * CMD-150: the drivers `grid init --git` adds to the repository's config, as the `git config`
 * lines in `docs/git.md` would: `grid diff --git` says what changed in the building, `grid diff
 * --textconv` reads a plan as rooms text, `grid merge-plan` merges two plans by their parts.
 */
export const GIT_DRIVERS: ReadonlyArray<readonly [section: string, lines: readonly string[]]> = [
  ['[diff "grid"]', ['\tcommand = grid diff --git', '\ttextconv = grid diff --textconv']],
  ['[merge "grid"]', ['\tname = Grid plan, merged by its parts', '\tdriver = grid merge-plan %O %A %B %P']],
]

/** Why `grid init` did not start the project. The message is one line. */
export class InitRefused extends Error {
  override readonly name = 'InitRefused'
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** The folder `init` was given: none (the folder it runs in) or one. */
export function initFolder(positionals: readonly string[]): string | undefined {
  if (positionals.length > 1) {
    throw new UsageError(`init takes one folder, but was given ${positionals.length}: ${positionals.join(', ')}`)
  }
  const folder = positionals[0]
  if (folder === '-') throw new UsageError('init takes a folder name, not standard input: name the folder.')
  return folder
}

/** What `grid init` wrote, each with one line on what it is for. */
export interface InitDone {
  readonly project: Project
  readonly madeFolder: boolean
  readonly written: ReadonlyArray<{ readonly real: string; readonly what: string }>
  /** CMD-150: `--git` in a folder that was a Grid project already: only git's files were written. */
  readonly gitOnly?: boolean
}

function writeFailed(project: Project, file: string, error: unknown): never {
  if (error instanceof PathRefused) throw error
  const code = (error as NodeJS.ErrnoException).code
  const shown = project.shown(file)
  if (code === 'EEXIST') throw new InitRefused(`${shown} appeared while grid init was running, and Grid won't replace it. Run grid init again.`)
  if (code === 'EACCES' || code === 'EPERM') throw new InitRefused(`Can't write ${shown}: permission denied.`)
  throw new InitRefused(`Can't write ${shown}: ${oneLine((error as Error).message)}`)
}

/**
 * The starter plan as it is written: two spaces, a line break at the end. `projectId`, when
 * given, is stored in the plan after its units (QAR-5): the IFC builds its identities from it.
 */
export function starterPlanText(projectId?: string): string {
  const { version, units, ...parts } = starterPlan
  const plan = projectId === undefined ? starterPlan : { version, units, projectId, ...parts }
  return `${JSON.stringify(plan, null, 2)}\n`
}

/**
 * CMD-150: the repository's config file `--git` writes the drivers into. Refused, before anything
 * is written, when no repository holds the project, or when its config is outside the project
 * folder, where Grid writes nothing: then the person or the agent runs the `git config` lines.
 */
function gitConfigFile(project: Project, where: string): string {
  const keep = project.gitKeep()
  if (keep === null) throw new InitRefused(`No git repository holds ${where}, so grid init --git has no config to turn the drivers on in. It changed nothing; make the repository (git init), then run grid init --git again.`)
  const config = path.join(keep.commonFolder, 'config')
  if (project.relative(config).startsWith('..')) {
    throw new InitRefused(`The git repository that holds ${where} keeps its config outside the project folder, where Grid writes nothing. It changed nothing; run the git config lines of docs/git.md in the repository, or run grid init --git in its top folder.`)
  }
  return config
}

/** CMD-150: adds the driver sections the config lacks. Returns whether it added any. */
function writeGitDrivers(project: Project, config: string): boolean {
  const text = project.readTextIfThere(config) ?? ''
  const missing = GIT_DRIVERS.filter(([section]) => !text.split(/\r?\n/).some((line) => line.trim() === section))
  if (missing.length === 0) return false
  const separator = text === '' || text.endsWith('\n') ? '' : '\n'
  project.appendText(config, `${separator}${missing.flatMap(([section, lines]) => [section, ...lines]).join('\n')}\n`)
  return true
}

/** CMD-150: adds the attribute lines `.gitattributes` lacks, the note first. Returns whether it added any. */
function writeAttributes(project: Project, file: string): boolean {
  if (project.isLinked(file)) return false
  const text = project.readTextIfThere(file) ?? ''
  const there = text.split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, ' '))
  const missing = GIT_ATTRIBUTES.filter((line) => !there.includes(line))
  if (missing.length === 0) return false
  const separator = text === '' || text.endsWith('\n') ? '' : '\n'
  project.appendText(file, `${separator}${[...(there.includes(ATTRIBUTES_NOTE) ? [] : [ATTRIBUTES_NOTE]), ...missing].join('\n')}\n`)
  return true
}

/** CMD-150: the ignore lines, the attributes and, with `--git`, the drivers; each written is added to `written`. */
function writeGitFiles(project: Project, config: string | null, written: Array<{ real: string; what: string }>): void {
  const at = (name: string): string => path.join(project.folder, name)
  try {
    if (ensureIgnored(project, project.folder, GENERATED_IGNORED).length > 0) {
      written.push({ real: at('.gitignore'), what: `keeps ${EXPORTS_DIR}/ and the files Grid makes out of version history` })
    }
  } catch (error) {
    writeFailed(project, at('.gitignore'), error)
  }
  try {
    if (writeAttributes(project, at(ATTRIBUTES_FILE))) written.push({ real: at(ATTRIBUTES_FILE), what: 'names Grid\'s diff and merge drivers for plan files' })
  } catch (error) {
    writeFailed(project, at(ATTRIBUTES_FILE), error)
  }
  if (config === null) return
  try {
    if (writeGitDrivers(project, config)) written.push({ real: config, what: 'turns on Grid\'s diff and merge drivers in this repository' })
  } catch (error) {
    writeFailed(project, config, error)
  }
}

export function initProject(folder: string | undefined, cwd: string, asked: InitAsked = {}): InitDone {
  const { project, made } = startProjectFolder(folder, cwd)
  const at = (name: string): string => path.join(project.folder, name)
  const where = quoted(project.shown(project.folder))

  // Every refusal comes before anything is written.
  if (project.exists(at(PROJECT_FILE))) {
    if (asked.git === true) {
      // CMD-150: a project already: --git writes git's files and the drivers, and nothing else.
      const config = gitConfigFile(project, where)
      const written: Array<{ real: string; what: string }> = []
      writeGitFiles(project, config, written)
      return { project, madeFolder: false, written, gitOnly: true }
    }
    throw new InitRefused(`${where} is already a Grid project: it holds ${PROJECT_FILE}. grid init changed nothing; run grid check there.`)
  }
  if (project.exists(at(PROJECT_PLAN))) {
    throw new InitRefused(`${where} already holds a ${PROJECT_PLAN}, and grid init never replaces a file. It changed nothing; start the project in another folder.`)
  }
  const exportsThere = project.exists(at(EXPORTS_DIR))
  if (exportsThere && project.isLinked(at(EXPORTS_DIR))) {
    throw new InitRefused(`${where} holds an ${EXPORTS_DIR} that is a link: exports go into a plain folder. grid init changed nothing.`)
  }
  const config = asked.git === true ? gitConfigFile(project, where) : null

  const written: Array<{ real: string; what: string }> = []
  // The exports folder first: a file in its place is the last thing that can refuse the folder.
  try {
    const real = project.makeFolder(at(EXPORTS_DIR))
    if (!exportsThere) written.push({ real, what: 'where grid export writes' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') {
      throw new InitRefused(`${where} holds a file named ${EXPORTS_DIR}, where the exports folder goes. grid init changed nothing; move the file, then run it again.`)
    }
    writeFailed(project, at(EXPORTS_DIR), error)
  }

  const create = (name: string, text: string, what: string): void => {
    try {
      written.push({ real: project.createFile(at(name), text), what })
    } catch (error) {
      writeFailed(project, at(name), error)
    }
  }
  // One id for the project, in the plan (for its exports) and in grid.json (for the rules store).
  const projectId = randomUUID()
  create(PROJECT_PLAN, starterPlanText(projectId), 'the plan: a starter two-room flat to change')
  writeGitFiles(project, config, written)
  // Last, so a folder is a project only once everything else is there.
  const marker = { version: '1', projectId }
  create(PROJECT_FILE, `${JSON.stringify(marker, null, 2)}\n`, 'marks the folder as a Grid project, with the id the rules store names it by')
  return { project, madeFolder: made, written }
}

/** A folder name as it can be typed after `cd`. */
function typed(folder: string): string {
  return /^[\w./-]+$/.test(folder) ? folder : JSON.stringify(folder)
}

/** What `grid init` prints. `given` is the folder as it was named, if it was. */
export function initText(done: InitDone, given: string | undefined): string {
  const { project } = done
  const names = done.written.map(({ real }) => {
    const name = project.relative(real)
    return name === EXPORTS_DIR ? `${name}/` : name
  })
  const width = Math.max(0, ...names.map((name) => name.length))
  const lines = done.written.map(({ what }, i) => `  ${names[i]!.padEnd(width + 2)}${what}`)
  if (done.gitOnly === true) {
    // CMD-150: grid init --git in a Grid project already.
    return lines.length === 0
      ? `The Grid project in ${project.shown(project.folder)} is set up for git already: grid init --git changed nothing.\n`
      : [`Set up the Grid project in ${project.shown(project.folder)} for git:`, ...lines, ''].join('\n')
  }
  return [
    `${done.madeFolder ? 'Made' : 'Started'} a Grid project in ${project.shown(project.folder)}:`,
    ...lines,
    '',
    'The rules store keeps the build location and rules sheet on this computer, outside the',
    `project folder, under the id in ${PROJECT_FILE}.`,
    '',
    given === undefined || /^\.[\\/]*$/.test(given) ? 'Next: grid check' : `Next: cd ${typed(given)} && grid check`,
    '',
  ].join('\n')
}

/**
 * The plan file of the project folder, for a command given none (CMD-18): `plan.json` in the
 * folder, whether or not it holds `grid.json`. `defaultPlanOrigin` says which it was.
 */
export function projectPlanFile(project: Project): string {
  defaultPlanOrigin(project)
  return path.join(project.folder, PROJECT_PLAN)
}

/** `project` when the folder holds `grid.json`, `folder` when the plan is the folder's by default. */
export function defaultPlanOrigin(project: Project): 'project' | 'folder' {
  const marker = path.join(project.folder, PROJECT_FILE)
  try {
    return project.readTextIfThere(marker) === null ? 'folder' : 'project'
  } catch (error) {
    if (error instanceof PathRefused) throw error
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EISDIR') return 'folder'
    throw new PlanRefused(`${PROJECT_FILE} can't be read: ${oneLine((error as Error).message)}`)
  }
}

/**
 * The refusal for a read with no plan named when the default plan is not there: it says which
 * folder and file Grid looked in and why, and what to do.
 */
export function missingDefaultPlan(project: Project, file: string): string {
  const shown = quoted(project.shown(project.folder))
  const why = defaultPlanOrigin(project) === 'project'
    ? `the project's plan is ${PROJECT_PLAN}`
    : `it holds no ${PROJECT_FILE}, so the plan is ${PROJECT_PLAN} in it`
  return `No plan was named, and ${shown} holds no ${path.basename(file)} (${why}). Name a plan file, write one here (grid write, grid_write_rooms), or start a project with grid init.`
}
