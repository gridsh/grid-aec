/**
 * SHT-82: `grid compose <folder>`, the SVG pages an agent composed itself made into one PDF, with
 * what is on each page beside it in `<set>.parts.json` (`sheet/compose/`). It writes those two
 * files and nothing else.
 */
import { say } from '@ongrid/floorplan/messages'
import { openProject } from '../fs/projectFiles'
import { composeData, composeFolder } from '../sheet/compose/composeFolder'
import { ComposeRefused } from '../sheet/compose/page'
import { askedLanguage, LANG_OPTION } from './language'
import { PROJECT_OPTION, textOf, UsageError, type OptionSpecs, type ParsedArgs } from './options'
import { ReadCommandRefused } from './read'

export const COMPOSE_OPTIONS: OptionSpecs = {
  '--out': { takesValue: true, help: say('en', 'compose.option.out') },
  '--title': { takesValue: true, help: say('en', 'compose.option.title') },
  '--json': { takesValue: false, help: say('en', 'compose.option.json') },
  ...LANG_OPTION,
  ...PROJECT_OPTION,
}

/** The command's entry in the list of commands. */
export const COMPOSE_COMMAND: { readonly usage: string; readonly summary: string; readonly options: OptionSpecs } = {
  usage: 'grid compose <folder> [--out <set.pdf>] [--title <text>] [--json] [--lang en|es] [--project <folder>]',
  summary: say('en', 'compose.summary'),
  options: COMPOSE_OPTIONS,
}

/** Runs `grid compose`; the exit code is 0 when the set is written. */
export async function runCompose(parsed: ParsedArgs, cwd: string, out: (text: string) => void): Promise<number> {
  if (parsed.positionals.length === 0) throw new UsageError(say('en', 'compose.folder.none'))
  if (parsed.positionals.length > 1) throw new UsageError(say('en', 'compose.folder.many', { count: parsed.positionals.length }))
  const project = openProject(textOf(parsed, '--project'), cwd)
  const pdf = textOf(parsed, '--out')
  const title = textOf(parsed, '--title')
  const language = askedLanguage(textOf(parsed, '--lang'))
  try {
    const done = await composeFolder(project, { folder: parsed.positionals[0]!, ...(pdf === undefined ? {} : { out: pdf }), ...(title === undefined ? {} : { title }), ...(language === undefined ? {} : { language }) })
    if (parsed.values.has('--json')) out(`${JSON.stringify(composeData(project, done), null, 2)}\n`)
    else out(`${done.lines.join('\n')}\n`)
    return 0
  } catch (error) {
    if (error instanceof ComposeRefused) throw new ReadCommandRefused(error.message, { cause: error })
    throw error
  }
}
