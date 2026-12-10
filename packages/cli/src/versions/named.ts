/**
 * CMD-44: an earlier version of the plan by the name an agent gives it, for `grid_diff`'s `since`
 * and `to` and for `grid_restore`. One reading of a name, so the tools agree on what it means:
 *
 * - a marker's name, when the plan has a marker of that name (`markers.ts`);
 * - `git`, `git~N` or a commit by 7 to 40 of its hex digits (`git.ts`);
 * - `last` (or `previous`): the plan before the last change in its log (`history.ts`); CMD-83:
 *   `first`, the plan before the first change of it in the log;
 * - a revision, 12 hex digits as answers give it in `planRevision`: the plan now, a checkpoint,
 *   or a marker's text;
 * - a date, `2026-11-26`, or a date and time, `2026-11-26T10:00` (UTC unless a zone is given):
 *   the plan as it stood then, by its log; a date alone is its start.
 *
 * `phase` is no version of the file and is read by `diff.ts` itself.
 *
 * CMD-150: git is the plan's history, so a version is read from git where git has it. A version
 * the log names (first, last, a date, a revision) that a commit holds is named as that commit;
 * a revision no checkpoint keeps is looked for among the commits; and where the log can't answer
 * (no log yet, as in a fresh clone, or a date before it starts), git answers: `first` is the
 * oldest commit that holds the plan, `last` the latest committed version that differs from the
 * plan now, and a date the plan as committed then. The commits are those along the first parents
 * of `HEAD`, the latest `COMMITS_LOOKED_MAX`.
 *
 * SHT-74: the plan's issues, which the construction set's revisions are read from (`planIssues`):
 * the tags in git on commits that hold the plan, oldest first; with none, the start markers.
 */
import { historySay } from './words'
import type { Project } from '../fs/projectFiles'
import { readRevision, REVISION_DIGITS, revisionOfText } from '../edit/revision'
import { blobIdOfText, COMMIT_DIGITS, committedVersion, GIT_BACK, planCommits, planTags, type PlanCommit, type PlanCommits } from './git'
import { checkpointText, readHistory, type HistoryEntry } from './history'
import { GIT_VERSION, MarkerRefused, readMarkers, type Marker } from './markers'

/** The name of the plan before the last change in its log. */
export const LAST_VERSION = 'last'
/** CMD-83: `previous` is another word for `last`; `first` is the plan before the first change of it in the log. */
export const PREVIOUS_VERSION = 'previous'
export const FIRST_VERSION = 'first'

/** A version named that Grid can't find. One line, naming what there is. */
export class VersionRefused extends MarkerRefused {}

export type NamedVersion =
  /** CMD-57: `brief`, the brief the marker keeps; undefined when it keeps none. */
  | { readonly kind: 'marker'; readonly name: string; readonly at: string; readonly by: string | null; readonly note: string | null; readonly text: string; readonly brief?: string | null }
  | { readonly kind: 'git'; readonly ref: string; readonly commit: string; readonly branch: string | null; readonly text: string }
  /** A checkpoint, or a marker's text, by its revision; `asked` is the name it was asked by. */
  | { readonly kind: 'revision'; readonly revision: string; readonly asked: string; readonly at: string | null; readonly text: string }
  | { readonly kind: 'now'; readonly revision: string; readonly text: string }

const REVISION = new RegExp(`^[0-9a-f]{${REVISION_DIGITS}}$`)
const DATE = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:?\d\d)?)?$/

/** A date and time as a moment: UTC unless the text gives a zone. NaN when it is not one. */
export function momentOf(text: string): number {
  const m = DATE.exec(text)
  if (m === null) return NaN
  return Date.parse(`${m[1]}T${m[2] ?? '00:00'}${m[3] ?? 'Z'}`)
}

/** Whether a name is read as a date. */
export function isDateName(text: string): boolean {
  return DATE.test(text)
}

/** When a revision stopped being the plan: the last change that replaced it. */
function replacedAt(entries: readonly HistoryEntry[], revision: string): string | null {
  for (const entry of [...entries].reverse()) if (entry.before === revision) return entry.at
  return null
}

/** CMD-150: how many commits back from `HEAD` a version is looked for. */
export const COMMITS_LOOKED_MAX = 200

/** CMD-150: the plan's commits, or null when there is no repository Grid reads. */
function commitsOf(project: Project, planFile: string, stop?: (commit: PlanCommit) => boolean): PlanCommits | null {
  try {
    return planCommits(project, planFile, COMMITS_LOOKED_MAX, stop)
  } catch {
    // No repository, or one Grid can't read: git has no version here.
    return null
  }
}

/** CMD-150: the plan's text at a revision as a commit holds it; null when none of them does. */
function committedTextAt(project: Project, planFile: string, revision: string): string | null {
  const git = commitsOf(project, planFile)
  if (git === null) return null
  const read = new Set<string>()
  for (const { blob } of git.commits) {
    if (blob === null || read.has(blob)) continue
    read.add(blob)
    try {
      const text = git.text(blob)
      if (revisionOfText(text) === revision) return text
    } catch {
      // An object Grid can't read holds no version here.
    }
  }
  return null
}

/** The plan's text at a revision: now, a checkpoint, a marker's or, CMD-150, a commit's; null when none holds it. */
export function textAtRevision(project: Project, planFile: string, revision: string): string | null {
  const now = readRevision(project, planFile)
  if (now !== null && now.revision === revision) return now.text
  const kept = checkpointText(project, planFile, revision)
  if (kept !== null) return kept
  try {
    for (const marker of readMarkers(project, planFile)) if (revisionOfText(marker.text) === revision) return marker.text
  } catch {
    // A markers file Grid can't read holds no version here.
  }
  return committedTextAt(project, planFile, revision)
}

/** CMD-150: a version the log found, named as the latest commit that holds it, where one does. */
function committedAs(project: Project, planFile: string, found: NamedVersion, asked: string): NamedVersion {
  if (found.kind !== 'revision') return found
  const id = blobIdOfText(found.text)
  const git = commitsOf(project, planFile, (c) => c.blob === id)
  const hit = git?.commits.find((c) => c.blob === id)
  if (git === null || git === undefined || hit === undefined) return found
  return { kind: 'git', ref: asked, commit: hit.commit, branch: git.branch, text: found.text }
}

/**
 * CMD-150: the version the log gives, named as a commit where one holds it; where the log can't
 * answer, the commit `pick` chooses. The log's refusal stands when git has no answer either.
 */
function fromLogOrGit(project: Project, planFile: string, asked: string, fromLog: () => NamedVersion, pick: (commits: readonly PlanCommit[]) => PlanCommit | undefined): NamedVersion {
  try {
    return committedAs(project, planFile, fromLog(), asked)
  } catch (error) {
    if (!(error instanceof VersionRefused)) throw error
    const git = commitsOf(project, planFile)
    const hit = git === null ? undefined : pick(git.commits)
    if (git === null || hit === undefined || hit.blob === null) throw error
    let text: string
    try {
      text = git.text(hit.blob)
    } catch {
      throw error
    }
    return { kind: 'git', ref: asked, commit: hit.commit, branch: git.branch, text }
  }
}

function atRevision(project: Project, planFile: string, revision: string, asked: string, entries: readonly HistoryEntry[]): NamedVersion {
  const now = readRevision(project, planFile)
  if (now !== null && now.revision === revision) return { kind: 'now', revision, text: now.text }
  const text = textAtRevision(project, planFile, revision)
  if (text === null) {
    const logged = entries.some((e) => e.before === revision || e.after === revision)
    throw new VersionRefused(historySay(logged ? 'tool.history.rolledOff' : 'tool.history.noRevision', { revision }))
  }
  return { kind: 'revision', revision, asked, at: replacedAt(entries, revision), text }
}

/** The revision the plan had at a moment, by its log. */
function revisionAt(entries: readonly HistoryEntry[], moment: number, asked: string): string {
  if (entries.length === 0) throw new VersionRefused(historySay('tool.history.noLog'))
  let revision: string | null = null
  for (const entry of entries) {
    if (Date.parse(entry.at) <= moment) {
      revision = entry.after
      continue
    }
    if (revision === null) revision = entry.before
    break
  }
  if (revision === null) throw new VersionRefused(historySay('tool.history.noPlanThen', { date: asked, first: entries[0]!.at }))
  return revision
}

/** The version a name gives. Throws `VersionRefused` (or `GitUnread`) when there is none. */
export function namedVersion(project: Project, planFile: string, name: string): NamedVersion {
  const markers = readMarkers(project, planFile)
  const marker = markers.find((m) => m.name === name)
  if (marker !== undefined) return { kind: 'marker', name: marker.name, at: marker.at, by: marker.by ?? null, note: marker.note ?? null, text: marker.text, ...(marker.brief === undefined ? {} : { brief: marker.brief }) }
  if (name === GIT_VERSION || GIT_BACK.test(name)) {
    const committed = committedVersion(project, planFile, name)
    return { kind: 'git', ref: name, commit: committed.commit, branch: committed.branch, text: committed.text }
  }
  const entries = readHistory(project, planFile)
  if (name === FIRST_VERSION) {
    return fromLogOrGit(project, planFile, name, () => {
      const first = entries.find((e) => e.before !== null)
      if (first === undefined) throw new VersionRefused(historySay('tool.history.noFirst'))
      return atRevision(project, planFile, first.before!, name, entries)
    }, (commits) => commits.findLast((c) => c.blob !== null))
  }
  if (name === LAST_VERSION || name === PREVIOUS_VERSION) {
    return fromLogOrGit(project, planFile, name, () => {
      const last = entries[entries.length - 1]
      if (last === undefined) throw new VersionRefused(historySay('tool.history.noLog'))
      if (last.before === null) throw new VersionRefused(historySay('tool.history.lastWrote', { tool: last.tool }))
      return atRevision(project, planFile, last.before, name, entries)
    }, (commits) => {
      const now = readRevision(project, planFile)
      const id = now === null ? null : blobIdOfText(now.text)
      return commits.find((c) => c.blob !== null && c.blob !== id)
    })
  }
  if (REVISION.test(name) && (textAtRevision(project, planFile, name) !== null || entries.some((e) => e.before === name || e.after === name))) {
    return committedAs(project, planFile, atRevision(project, planFile, name, name, entries), name)
  }
  if (COMMIT_DIGITS.test(name)) {
    const committed = committedVersion(project, planFile, name)
    return { kind: 'git', ref: name, commit: committed.commit, branch: committed.branch, text: committed.text }
  }
  if (isDateName(name)) {
    const moment = momentOf(name)
    if (Number.isNaN(moment)) throw new VersionRefused(historySay('tool.history.badDate', { date: name }))
    return fromLogOrGit(project, planFile, name, () => atRevision(project, planFile, revisionAt(entries, moment, name), name, entries), (commits) => commits.find((c) => c.blob !== null && c.at !== null && Date.parse(c.at) <= moment))
  }
  const there = markers.length === 0 ? historySay('tool.history.noMarkers') : historySay('tool.history.markers', { names: markers.map((m) => m.name).join(', ') })
  throw new VersionRefused(historySay('tool.history.unknown', { name: JSON.stringify(name), there }))
}

/** SHT-74: one issue of the plan: a tag on a commit that holds it, or with no tag a start marker. */
export interface PlanIssue {
  /** Its name as the person gave it: the tag's (`rev-A`, `permit`) or the marker's. */
  readonly name: string
  /** When it was issued: ISO, at the offset it was written with; null when not known. */
  readonly at: string | null
  /** What it says of itself: an annotated tag's message, else its commit's first line; a marker's note, else its name. */
  readonly description: string
  /** Who issued it, as they are named there; null when not known. */
  readonly by: string | null
  /** The plan file's text at the issue. */
  readonly text: string
}

/** SHT-74: where the issues were read from. */
export type IssuesFrom = 'tags' | 'markers'

/**
 * SHT-74: the plan's issues, oldest first. The tags in the project's own repository on the
 * commits along the first parents of `HEAD` that hold the plan; where there is none (no
 * repository, one Grid can't read, or no tag), the start markers beside the plan. A version Grid
 * can't read is left out: the sheet is made either way.
 */
export function planIssues(project: Project, planFile: string): { readonly from: IssuesFrom; readonly issues: readonly PlanIssue[] } {
  let tagged: ReturnType<typeof planTags> | null = null
  try {
    tagged = planTags(project, planFile)
  } catch {
    // No repository, or one Grid can't read: the markers give the issues.
  }
  const fromTags: PlanIssue[] = []
  const texts = new Map<string, string | null>()
  for (const tag of tagged?.tags ?? []) {
    if (!texts.has(tag.blob)) {
      try {
        texts.set(tag.blob, tagged!.text(tag.blob))
      } catch {
        texts.set(tag.blob, null)
      }
    }
    const text = texts.get(tag.blob)
    if (text === null || text === undefined) continue
    fromTags.push({ name: tag.name, at: tag.at, description: tag.message ?? tag.subject, by: tag.by, text })
  }
  if (fromTags.length > 0) return { from: 'tags', issues: fromTags }
  let markers: readonly Marker[] = []
  try {
    markers = readMarkers(project, planFile)
  } catch (error) {
    if (!(error instanceof MarkerRefused)) throw error
  }
  return { from: 'markers', issues: markers.map((m) => ({ name: m.name, at: m.at, description: m.note ?? m.name, by: m.by ?? null, text: m.text })) }
}
