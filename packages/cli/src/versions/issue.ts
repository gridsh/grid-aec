/**
 * CMD-153: an issue of the set (`grid issue <name>`, `grid_issue`): the plan as committed, tagged
 * and drawn in one step, the way a set goes to the client, to the permit office or to the builder.
 *
 * An issue is an annotated git tag on the commit `HEAD` names (`planTags` in `git.ts` reads it
 * back: its letter, its row of the revision table and the clouds of the set all come from it). It
 * is made only when the plan is the one committed, `grid ci` finds no contradiction in the set and
 * the name is new; an issue is never moved or replaced, and nothing is pushed. The tag is made by
 * the system's `git` (`Project.tagHead`), the one place Grid runs it; everything else is read by
 * Grid itself. Then the construction set is written into `exports/`, which reads the new tag as
 * its latest issue.
 */
import { name as named, say, type Language } from '@ongrid/floorplan/messages'
import { ciSetOfFile } from '../ci/read'
import { runCi } from '../ci/run'
import { languageFor } from '../command/language'
import { loadPlan, PlanRefused, type LoadedPlan } from '../command/plan'
import { GitRefused, type Project } from '../fs/projectFiles'
import { revisionLetter } from '../sheet/reviewPages'
import { sheetIntoProject } from '../sheet/sheetFile'
import { GitUnread, lastCommitted, planTags } from './git'
import { planIssues } from './named'

/** What an issue is asked for. */
export interface IssueRequest {
  /** The tag's name: `rev-A`, `permit`. */
  readonly name: string
  /** The tag's message, the issue's description in the revision table: the name when left out. */
  readonly message?: string
  /** The date on the sheets, as `grid sheet --date` takes it. */
  readonly date?: string
  readonly language?: Language
  /** The plan already read, when the caller has it (the tool server's, kept frozen). */
  readonly read?: LoadedPlan
  /** Called after each page of the set is drawn. */
  readonly onPage?: (done: number, total: number) => void
}

/** An issue made. */
export interface IssueDone {
  readonly name: string
  /** Its letter in the revision table: A for the oldest issue, B for the next. */
  readonly letter: string
  /** The commit tagged, as 40 hex digits. */
  readonly commit: string
  readonly message: string
  /** The issue before it, whose plan the clouds compare with; null for the first. */
  readonly earlier: string | null
  /** The set written, relative to the project folder. */
  readonly written: string
  readonly pages: number
  /** What `grid ci` warns of: choices to look at, which never stop an issue. */
  readonly warns: number
  /** The lines the command prints. */
  readonly lines: readonly string[]
  readonly loaded: LoadedPlan
}

/** The longest name of an issue. */
const NAME_MAX = 100

const refuse = (language: Language, key: Parameters<typeof say>[1], values: Parameters<typeof say>[2] = {}): PlanRefused => new PlanRefused(say(language, key, values))

/** The name, checked in Grid's own terms before git is asked: one word of a tag's characters, never an option. */
export function issueNameProblem(name: string): boolean {
  return name === '' || name.length > NAME_MAX || /\s/.test(name) || name.startsWith('-') || /[\u0000-\u001f\u007f]/.test(name)
}

/** Line endings as git keeps them, so a plan checked out with another ending is the plan committed. */
const unix = (text: string): string => text.replace(/\r\n/g, '\n')

/**
 * Issues the set: refuses, naming why, when the name is bad or used, the plan is not the one
 * committed or `grid ci` fails; else tags `HEAD` and writes the construction set. Refusals are
 * `PlanRefused`, each before anything is made.
 */
export async function issueSet(project: Project, planFile: string, request: IssueRequest): Promise<IssueDone> {
  const language = await languageFor(request.language)
  const { name } = request
  const quotedName = named(name)
  if (name === '') throw refuse(language, 'issue.name.empty')
  if (issueNameProblem(name)) throw refuse(language, 'issue.name.bad', { name: quotedName })
  const file = project.relative(project.resolve(planFile))

  // The plan is the plan committed: the issue is what the commit holds.
  let committed: string
  try {
    committed = lastCommitted(project, planFile).text
  } catch (error) {
    if (error instanceof GitUnread) throw refuse(language, 'issue.unread', { why: error.message })
    throw error
  }
  if (unix(project.readText(planFile).text) !== unix(committed)) throw refuse(language, 'issue.uncommitted', { file: named(file) })

  // A name is used once: Grid reads the tags itself, and git refuses the rest.
  const before = planIssues(project, planFile)
  const used = before.issues.findIndex((issue) => issue.name === name)
  if (used >= 0) throw refuse(language, 'issue.name.used', { name: quotedName, letter: revisionLetter(used) })

  const loaded = request.read ?? loadPlan(project, planFile)
  const ci = runCi(ciSetOfFile(project, planFile, loaded.plan))
  if (!ci.pass) {
    const failing = ci.findings.filter((finding) => finding.severity === 'fail').map((finding) => finding.line)
    throw refuse(language, failing.length === 1 ? 'issue.ci.one' : 'issue.ci.many', { count: failing.length, findings: failing.join(' ') })
  }

  const message = request.message ?? name
  try {
    project.tagHead(name, message)
  } catch (error) {
    if (!(error instanceof GitRefused)) throw error
    if (error.why === 'missing') throw refuse(language, 'issue.git.missing')
    if (error.why === 'name') throw refuse(language, 'issue.name.bad', { name: quotedName })
    if (error.why === 'used') throw refuse(language, 'issue.name.usedTag', { name: quotedName })
    throw refuse(language, 'issue.git.failed', { name: quotedName, why: error.detail })
  }

  // The tag as Grid reads it: its commit, its letter and the issue before it.
  const issues = planIssues(project, planFile).issues
  const index = issues.findIndex((issue) => issue.name === name)
  const commit = planTags(project, planFile).tags.find((tag) => tag.name === name)?.commit ?? ''
  const shortCommit = commit.slice(0, 7)
  let done: Awaited<ReturnType<typeof sheetIntoProject>>
  try {
    done = await sheetIntoProject(project, planFile, 'construction', null, request.language, request.date, false, { read: loaded, ...(request.onPage === undefined ? {} : { onPage: request.onPage }) })
  } catch (error) {
    throw refuse(language, 'issue.set.failed', { name: quotedName, commit: shortCommit, why: (error as Error).message.replace(/\s+/g, ' ').trim() })
  }
  const letter = revisionLetter(index)
  const earlier = index > 0 ? issues[index - 1]!.name : null
  const written = project.relative(done.written)
  const lines = [
    say(language, 'issue.done', { name: quotedName, letter, commit: shortCommit, message: named(message) }),
    earlier === null ? say(language, 'issue.done.first') : say(language, 'issue.done.earlier', { earlier: named(earlier) }),
    say(language, 'issue.done.set', { file: named(written), pages: done.pages.length }),
    ...(ci.warns === 0 ? [] : [say(language, ci.warns === 1 ? 'issue.done.warns.one' : 'issue.done.warns.many', { count: ci.warns })]),
  ]
  return { name, letter, commit, message, earlier, written, pages: done.pages.length, warns: ci.warns, lines, loaded }
}
