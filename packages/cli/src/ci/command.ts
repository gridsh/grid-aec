/**
 * QAR-22: what `grid ci` does on the command line beyond the tool it runs: `--install-hook`, which
 * writes the git hook and checks nothing, and `--plans-only`, which checks each file named that
 * holds a plan, passes over the rest and ends with one line for them all, as the hook runs it.
 * One plan file and no such option is the reading command as every other runs, `grid_ci`'s answer.
 * QAR-24: `--repeat` is that answer, and the plan's files built twice and compared (`repeat.ts`).
 * QAR-25: `--lock` and `--since` go to the tool with every plan checked, as the hook passes them.
 * SHT-86: so do `--composed` and `--sheets`, which say which set is checked; `--repeat` builds
 * Grid's own set only when it is the one checked. SHT-98: and so does `--since-set`, the composed set
 * before a change.
 */
import { joined, name } from '@ongrid/floorplan/messages'
import { gridFileKind, holdsAPlan } from '../command/planFile'
import { PLAN_FILE_MAX_BYTES } from '../command/planText'
import { UsageError, type OptionSpecs, type ParsedArgs } from '../command/options'
import { PathRefused, type Project } from '../fs/projectFiles'
import { projectPlanFile } from '../command/init'
import { words, type CiFinding } from './finding'
import { installHook } from './hook'
import { ciLastLine, findingData } from './run'

/** The options `grid ci` takes beside its tool's. */
export const CI_OPTIONS: OptionSpecs = {
  '--install-hook': { takesValue: false, help: words('ci.option.installHook') },
  '--plans-only': { takesValue: false, help: words('ci.option.plansOnly') },
  // QAR-24: the plan's files built twice, byte for byte.
  '--repeat': { takesValue: false, help: words('ci.option.repeat') },
}

/** One plan's answer, as the tool server gives it. */
export interface CiAnswer {
  readonly text: string
  readonly data: Readonly<Record<string, unknown>>
}

/**
 * Whether a file of the project holds a plan, by its name and what it holds; a file not there, or
 * not JSON, holds none. A path outside the project is refused, as every command refuses it.
 */
function holdsPlan(project: Project, file: string): boolean {
  if (gridFileKind(file) !== null) return false
  let raw: unknown
  try {
    raw = JSON.parse(project.readText(file, PLAN_FILE_MAX_BYTES).text)
  } catch (error) {
    if (error instanceof PathRefused) throw error
    return false
  }
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) && holdsAPlan(raw as Record<string, unknown>)
}

/**
 * QAR-24: one plan's answer with what `--repeat` found: its findings after the answer's own that
 * fail, its check last in the list, and the last line counting them.
 */
function withRepeat(answer: CiAnswer, repeated: readonly CiFinding[]): CiAnswer {
  const fails = Number(answer.data['fails'] ?? 0) + repeated.length
  const findings = (answer.data['findings'] ?? []) as readonly Readonly<Record<string, unknown>>[]
  const failing = findings.filter((f) => f['severity'] === 'fail').length
  const data = {
    ...answer.data,
    pass: fails === 0,
    fails,
    findings: [...findings.slice(0, failing), ...repeated.map(findingData), ...findings.slice(failing)],
    checks: [...((answer.data['checks'] ?? []) as readonly string[]), words('ci.check.repeat')],
  }
  const lines = answer.text.replace(/\n$/, '').split('\n')
  lines.pop()
  const failWord = `${words('ci.severity.fail')} `
  const after = lines.findLastIndex((line) => line.startsWith(failWord))
  // The answer opens with the line that says which set was checked (SHT-86): the findings follow it.
  lines.splice(after >= 0 ? after + 1 : Math.min(1, lines.length), 0, ...repeated.map((f) => f.line))
  lines.push(ciLastLine({ fails }))
  return { text: lines.join('\n'), data }
}

/** QAR-25: the lock and the version it holds the plan to, and SHT-86 the set to check, as the tool takes them, from the options given. */
function lockArgs(parsed: ParsedArgs): Readonly<Record<string, unknown>> {
  const args: Record<string, unknown> = {}
  const composed = parsed.values.get('--composed')
  if (typeof composed === 'string') args['composed'] = composed
  const sheets = parsed.values.get('--sheets')
  if (typeof sheets === 'string') args['sheets'] = sheets
  const lock = parsed.values.get('--lock')
  if (typeof lock === 'string') args['lock'] = lock.split(',').map((id) => id.trim()).filter((id) => id !== '')
  const since = parsed.values.get('--since')
  if (typeof since === 'string') args['since'] = since
  // SHT-98: the composed set before the change.
  const sinceSet = parsed.values.get('--since-set')
  if (typeof sinceSet === 'string') args['since_set'] = sinceSet
  return args
}

/**
 * Runs `grid ci`'s own options. Resolves to whether to exit 3, or null when the call is the plain
 * reading command, for the caller to run as it runs every other. `answer` is given the tool's
 * other arguments for the plan (QAR-25: the lock).
 */
export async function runCiOptions(
  parsed: ParsedArgs,
  projectFolder: () => Project,
  answer: (file: string, args: Readonly<Record<string, unknown>>) => Promise<CiAnswer>,
  /** Whether the condition `--fail-on` names holds for one plan's answer. */
  failsOn: (data: Readonly<Record<string, unknown>>) => boolean,
  stdout: (text: string) => void
): Promise<boolean | null> {
  const hook = parsed.values.has('--install-hook')
  const plansOnly = parsed.values.has('--plans-only')
  if (hook) {
    const others = [...parsed.values.keys()].filter((option) => option !== '--install-hook' && option !== '--project')
    if (others.length > 0 || parsed.positionals.length > 0) throw new UsageError(words('ci.hook.alone'))
    // A hook Grid will not write over is refused as a path is (`HookRefused`), by the caller.
    stdout(`${installHook(projectFolder())}\n`)
    return false
  }
  const repeat = parsed.values.has('--repeat')
  if (repeat && plansOnly) throw new UsageError(words('ci.repeat.plansOnly'))
  if (!plansOnly) {
    if (parsed.positionals.length > 1) throw new UsageError(words('ci.files.many'))
    if (!repeat) return null
    const project = projectFolder()
    const file = parsed.positionals[0] ?? projectPlanFile(project)
    const plain = await answer(file, lockArgs(parsed))
    // The builds load only when asked for: `grid ci` alone starts without them.
    const { repeatFindings, REPEAT_KINDS } = await import('./repeat')
    // SHT-86: Grid's own set is built twice only when it is one of the sets checked; the plan's drawing always is.
    const both = withRepeat(plain, await repeatFindings(project, file, plain.data['set'] === 'composed' ? ['svg'] : REPEAT_KINDS))
    stdout(parsed.values.has('--json') ? `${JSON.stringify(both.data, null, 2)}\n` : `${both.text}\n`)
    return both.data['pass'] === false || failsOn(both.data)
  }
  const project = projectFolder()
  const plans = parsed.positionals.filter((file) => holdsPlan(project, file))
  const skipped = parsed.positionals.filter((file) => !plans.includes(file))
  const json = parsed.values.has('--json')
  const answers: { file: string; answer: CiAnswer }[] = []
  for (const file of plans) answers.push({ file, answer: await answer(file, lockArgs(parsed)) })
  const fails = answers.reduce((sum, { answer: a }) => sum + Number(a.data['fails'] ?? 0), 0)
  const warns = answers.reduce((sum, { answer: a }) => sum + Number(a.data['warns'] ?? 0), 0)
  if (json) {
    stdout(`${JSON.stringify({ pass: fails === 0, fails, warns, plans: answers.map(({ answer: a }) => a.data), skipped }, null, 2)}\n`)
  } else {
    const lines: string[] = []
    for (const { file, answer: a } of answers) lines.push(words('ci.file', { file: name(file) }), a.text)
    if (skipped.length > 0) lines.push(words('ci.plansOnly.skipped', { files: joined(skipped.map((file) => name(file)), 'join.comma', 'join.and') }))
    if (plans.length === 0) lines.push(words('ci.plansOnly.none'))
    lines.push(ciLastLine({ fails }))
    stdout(`${lines.join('\n')}\n`)
  }
  return fails > 0 || answers.some(({ answer: a }) => failsOn(a.data))
}
