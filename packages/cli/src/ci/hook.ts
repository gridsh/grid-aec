/**
 * QAR-22: `grid ci --install-hook` writes `.git/hooks/pre-commit`, a git hook that runs
 * `grid ci --plans-only` on the JSON files a commit holds, so a commit of a plan that makes the
 * set contradict itself stops. The hook names the Grid that wrote it, as the command that ran.
 *
 * Grid writes the hook only where there is none, or over its own (the line `HOOK_MARK` in it). A
 * hook of the repository's own is left as it is: the refusal gives the one line to add to it.
 * A `.git` that is a file (a linked worktree, a submodule) keeps its hooks where Grid does not
 * write, and is refused the same way.
 *
 * QAR-25: with the environment variable `GRID_LOCK` set to the ids meant to change, the hook
 * passes them as `--lock`, with `--since git`, so one commit can say "keep everything else as it
 * is" and stop when anything else moved, changed size, went or came since the last commit.
 */
import path from 'path'
import { name } from '@ongrid/floorplan/messages'
import type { Project } from '../fs/projectFiles'
import { words } from './finding'

/** The hook's own file, in the project's `.git` folder. */
export const HOOK_FILE = path.join('.git', 'hooks', 'pre-commit')

/** The line that marks a hook as Grid's own, so Grid writes over it and no other. */
export const HOOK_MARK = '# grid ci --install-hook'

/** Why the hook was not written: the line says what to do instead. */
export class HookRefused extends Error {
  override readonly name = 'HookRefused'
}

/** A word for a POSIX shell, in single quotes when it needs them. */
export function shellWord(word: string): string {
  return /^[A-Za-z0-9_./:@%+=-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`
}

/**
 * The command that runs this Grid, as shell words: the program Node runs and Node itself, when it
 * runs from Grid's own built file (`grid.mjs`), else `grid` as found on the path.
 */
export function gridCommand(argv: readonly string[] = process.argv, node: string = process.execPath): string {
  const program = argv[1]
  if (program !== undefined && path.basename(program) === 'grid.mjs') return `${shellWord(node)} ${shellWord(program)}`
  return 'grid'
}

/**
 * The one line that runs `grid ci` on the JSON files staged for the commit: none staged checks
 * none. Names with spaces or newlines are passed whole.
 */
export function hookLine(command: string = gridCommand()): string {
  return `git -c core.quotePath=false diff --cached --name-only --diff-filter=ACMR -z -- '*.json' | xargs -0 ${command} ci --plans-only \${GRID_LOCK:+--lock "\$GRID_LOCK" --since git} --`
}

/** The hook's whole text. */
export function hookText(command: string = gridCommand()): string {
  return ['#!/bin/sh', HOOK_MARK, `# ${words('ci.hook.comment')}`, `# ${words('ci.hook.lockComment')}`, hookLine(command), ''].join('\n')
}

/** Writes the hook in the project's `.git` folder; the line to print says what was written. */
export function installHook(project: Project, command: string = gridCommand()): string {
  if (!project.exists('.git')) throw new HookRefused(words('ci.hook.noGit'))
  if (project.folderNames('.git').length === 0) throw new HookRefused(words('ci.hook.gitFile', { file: name('.git'), line: hookLine(command) }))
  const text = hookText(command)
  const there = project.readTextIfThere(HOOK_FILE)
  if (there === null) {
    project.makeFolder(path.dirname(HOOK_FILE))
    const written = project.createFile(HOOK_FILE, text, 0o777)
    return words('ci.hook.written', { file: name(project.relative(written)) })
  }
  if (!there.split('\n').includes(HOOK_MARK)) throw new HookRefused(words('ci.hook.foreign', { file: name(HOOK_FILE), line: hookLine(command) }))
  const written = project.writeFile(HOOK_FILE, text)
  return words('ci.hook.rewritten', { file: name(project.relative(written)) })
}
