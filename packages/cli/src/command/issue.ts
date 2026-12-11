/**
 * CMD-153: `grid issue <name> [<plan.json>]`, an issue of the set as a git tag (`versions/issue.ts`):
 * checks that the plan is committed and that `grid ci` passes, makes the annotated tag on `HEAD`
 * with `--message`, and writes the construction set into `exports/`. Never pushes, never moves a tag.
 */
import { say } from '@ongrid/floorplan/messages'
import { openProject } from '../fs/projectFiles'
import { issueSet, type IssueDone } from '../versions/issue'
import { askedLanguage, LANG_OPTION } from './language'
import { projectPlanFile } from './init'
import { PROJECT_OPTION, textOf, UsageError, type OptionSpecs, type ParsedArgs } from './options'

export const ISSUE_OPTIONS: OptionSpecs = {
  '--plan': { takesValue: true, help: say('en', 'issue.option.plan') },
  '--message': { takesValue: true, help: say('en', 'issue.option.message') },
  '--date': { takesValue: true, help: say('en', 'issue.option.date') },
  '--json': { takesValue: false, help: say('en', 'issue.option.json') },
  ...LANG_OPTION,
  ...PROJECT_OPTION,
}

/** The command's entry in the list of commands. */
export const ISSUE_COMMAND: { readonly usage: string; readonly summary: string; readonly options: OptionSpecs; readonly hidden: true } = {
  usage: 'grid issue <name> [<plan.json>] [--plan <plan.json>] [--message <text>] [--date <date>] [--json] [--lang en|es] [--project <folder>]',
  summary: say('en', 'issue.summary'),
  options: ISSUE_OPTIONS,
  // CMD-149: left out of the overview, as the git drivers' command is.
  hidden: true,
}

/** What an issue answers, as data: the same for the command's `--json` and the tool's answer. */
export function issueData(done: IssueDone): Record<string, unknown> {
  return { tag: done.name, letter: done.letter, commit: done.commit, message: done.message, earlier: done.earlier, written: done.written, pages: done.pages, warns: done.warns }
}

/** Runs `grid issue`; the exit code is 0 when the set is issued. */
export async function runIssue(parsed: ParsedArgs, cwd: string, out: (text: string) => void): Promise<number> {
  // The plan is a word ending in .json, as grid mark takes it; the other word is the issue's name.
  const isPlan = (word: string): boolean => word.toLowerCase().endsWith('.json')
  const planWords = parsed.positionals.filter(isPlan)
  const names = parsed.positionals.filter((word) => !isPlan(word))
  if (names.length === 0) throw new UsageError(say('en', 'issue.name.empty'))
  if (names.length > 1) throw new UsageError(say('en', 'issue.name.many', { count: names.length }))
  if (planWords.length > 1 || (planWords.length === 1 && parsed.values.has('--plan'))) throw new UsageError(say('en', 'issue.plan.many'))
  const project = openProject(textOf(parsed, '--project'), cwd)
  const planFile = planWords[0] ?? textOf(parsed, '--plan') ?? projectPlanFile(project)
  const message = textOf(parsed, '--message')
  const date = textOf(parsed, '--date')
  const language = askedLanguage(textOf(parsed, '--lang'))
  const done = await issueSet(project, planFile, { name: names[0]!, ...(message === undefined ? {} : { message }), ...(date === undefined ? {} : { date }), ...(language === undefined ? {} : { language }) })
  if (parsed.values.has('--json')) out(`${JSON.stringify(issueData(done), null, 2)}\n`)
  else out(`${done.lines.join('\n')}\n`)
  return 0
}
