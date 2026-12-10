/**
 * CMD-44: the plan's change log and its checkpoints, beside the plan.
 *
 * Every change Grid makes to a plan file keeps the plan it replaced and says what it did, so a
 * change can be taken back (`restore.ts`) and anyone can read who changed what, without a marker
 * set beforehand:
 *
 * - The log, `<plan>.history.jsonl` (`plan.history.jsonl` beside `plan.json`): one JSON object a
 *   line, only ever added to (`Project.appendText`), never rewritten:
 *
 *     {"seq":3,"at":"2026-11-26T10:00:00.000Z","by":"agent-2","via":"grid serve","tool":"grid_set_facts",
 *      "before":"3f9a0c12be47","after":"8d1e…","verdict":"…","lines":["…"],"more":0,"fields":["…"],"fieldsMore":0}
 *
 *   `before` and `after` are the plan's revisions (`edit/revision.ts`); `before` is null for a
 *   change that wrote a plan where there was none. `lines` are the building's change lines as
 *   `grid_diff` says them, `fields` every field that changed (`fields.ts`), facts and numbers
 *   included, each list bounded with the count left out. An undo names the entry it undid
 *   (`undoes`), a restore what it put back (`restored`).
 * - The checkpoints, `<plan>.checkpoints/<revision>.json`: the plan file's text as it was on disk
 *   before each change, whole, so a person can put one back by copying a file. At most
 *   `CHECKPOINTS_MAX` are kept; the oldest by the log is removed. The log keeps its entries.
 *
 * Both are read and written only through `fs/projectFiles.ts`. The plan knows nothing of them,
 * and no export, sheet or drawing reads them. CMD-150: in a project inside a git repository both
 * are kept under `.git/grid/` instead of beside the plan (`kept.ts`), so nothing of them is
 * committed; a log kept beside the plan before is carried over on the next change.
 */
import path from 'path'
import { compareBuildings } from '@ongrid/floorplan/geometry'
import { withOutside } from '../quantities/outside'
import { PathRefused, type Project } from '../fs/projectFiles'
import { loadPlanText } from '../command/plan'
import { readRevision, REVISION_DIGITS, revisionOfText, type PlanAtRevision } from '../edit/revision'
import { fieldChangesOfTexts } from './fields'
import { briefForMarker } from './briefs'
import { DEFAULT_MARKER, MARKERS_MAX, readMarkers, setMarker } from './markers'
import { besideFileOf, keptFileOf } from './kept'
import { historySay } from './words'

/** What the file names add to the plan's name. */
export const HISTORY_SUFFIX = '.history.jsonl'
export const CHECKPOINTS_SUFFIX = '.checkpoints'

/** The most checkpoints a plan keeps. */
export const CHECKPOINTS_MAX = 50

/** The most building change lines and field lines an entry keeps; the rest are counted. */
export const ENTRY_LINES_MAX = 40
export const ENTRY_FIELDS_MAX = 60

/** The largest log Grid reads. */
export const HISTORY_FILE_MAX_BYTES = 64 * 1024 * 1024

/** A plan text larger than this is logged by its fields only: the building comparison would take too long. */
const COMPARED_BYTES_MAX = 4 * 1024 * 1024

/** The longest name of who made a change. */
export const BY_MAX = 60

const REVISION = new RegExp(`^[0-9a-f]{${REVISION_DIGITS}}$`)

export interface HistoryEntry {
  /** Its place in the log, from 1. */
  readonly seq: number
  /** When it was made, as an ISO date and time. */
  readonly at: string
  /** Who made it, as they named themselves; null when they did not. */
  readonly by: string | null
  /** What made it: `grid serve`, `grid edit`, `grid write`. */
  readonly via: string
  /** The tool or command. */
  readonly tool: string
  /** The plan's revision before, null when there was no plan; after. */
  readonly before: string | null
  readonly after: string
  readonly verdict: string | null
  readonly lines: readonly string[]
  readonly more: number
  readonly fields: readonly string[]
  readonly fieldsMore: number
  /** The entry an undo undid. */
  readonly undoes?: number
  /** What a restore put back, as it was named. */
  readonly restored?: string
}

/** Who made a change and with what. */
export interface ChangeMade {
  readonly tool: string
  readonly via: string
  readonly by?: string | null | undefined
  readonly undoes?: number
  readonly restored?: string
}

/** The log of a plan file: `plan.json` has `plan.history.jsonl` beside it, or under `.git/grid/` in git (CMD-150). */
export function historyFileOf(project: Project, planFile: string): string {
  return keptFileOf(project, planFile, HISTORY_SUFFIX)
}

/** The checkpoints folder of a plan file: `plan.json` has `plan.checkpoints/` beside it, or under `.git/grid/` in git. */
export function checkpointsFolderOf(project: Project, planFile: string): string {
  return keptFileOf(project, planFile, CHECKPOINTS_SUFFIX)
}

/** The checkpoint of one revision. */
export function checkpointFileOf(project: Project, planFile: string, revision: string): string {
  return path.join(checkpointsFolderOf(project, planFile), `${revision}.json`)
}

/** CMD-150: a log's text, or null when there is none. */
function logText(project: Project, file: string): string | null {
  try {
    return project.readText(file, HISTORY_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    return null
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])

function entryOf(raw: unknown): HistoryEntry | null {
  if (!isRecord(raw)) return null
  const { seq, at, by, via, tool, before, after } = raw
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null
  if (typeof tool !== 'string' || typeof after !== 'string' || !REVISION.test(after)) return null
  if (before !== null && (typeof before !== 'string' || !REVISION.test(before))) return null
  return {
    seq,
    at,
    by: typeof by === 'string' ? by : null,
    via: typeof via === 'string' ? via : '',
    tool,
    before: before as string | null,
    after,
    verdict: typeof raw['verdict'] === 'string' ? raw['verdict'] : null,
    lines: strings(raw['lines']),
    more: typeof raw['more'] === 'number' ? raw['more'] : 0,
    fields: strings(raw['fields']),
    fieldsMore: typeof raw['fieldsMore'] === 'number' ? raw['fieldsMore'] : 0,
    ...(typeof raw['undoes'] === 'number' ? { undoes: raw['undoes'] } : {}),
    ...(typeof raw['restored'] === 'string' ? { restored: raw['restored'] } : {}),
  }
}

/** The plan's log, oldest first; none when there is no log. A line Grid can't read is skipped. */
export function readHistory(project: Project, planFile: string): HistoryEntry[] {
  const file = historyFileOf(project, planFile)
  const beside = besideFileOf(planFile, HISTORY_SUFFIX)
  // CMD-150: a log kept beside the plan before the project was in git is read until the next change carries it over.
  const text = logText(project, file) ?? (file === beside || project.exists(file) ? null : logText(project, beside))
  if (text === null) return []
  const out: HistoryEntry[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    try {
      const entry = entryOf(JSON.parse(line))
      if (entry !== null) out.push(entry)
    } catch {
      // A line cut short by a stop in the middle of writing it: the others still read.
    }
  }
  return out
}

/** The plan's text at a revision, from its checkpoint; null when none is kept. */
export function checkpointText(project: Project, planFile: string, revision: string): string | null {
  if (!REVISION.test(revision)) return null
  const kept = checkpointFileOf(project, planFile, revision)
  // CMD-150: and one kept beside the plan before the project was in git.
  const beside = path.join(besideFileOf(planFile, CHECKPOINTS_SUFFIX), `${revision}.json`)
  for (const file of kept === beside ? [kept] : [kept, beside]) {
    try {
      const text = project.readTextIfThere(file)
      if (text !== null && revisionOfText(text) === revision) return text
    } catch {
      // A checkpoint Grid can't read keeps no version.
    }
  }
  return null
}

function bounded(all: readonly string[], max: number): { kept: string[]; more: number } {
  return { kept: all.slice(0, max), more: Math.max(0, all.length - max) }
}

/** What changed between two texts of the plan, as the log keeps it. */
function changeLines(project: Project, planFile: string, before: string | null, after: PlanAtRevision): Pick<HistoryEntry, 'verdict' | 'lines' | 'more' | 'fields' | 'fieldsMore'> {
  if (before === null) return { verdict: null, lines: [], more: 0, fields: [], fieldsMore: 0 }
  const fields = fieldChangesOfTexts(before, after.text)
  const keptFields = bounded(fields.changes.map((c) => c.text), ENTRY_FIELDS_MAX)
  let verdict: string | null = null
  let lines: { kept: string[]; more: number } = { kept: [], more: 0 }
  if (before.length <= COMPARED_BYTES_MAX && after.text.length <= COMPARED_BYTES_MAX) {
    try {
      const earlier = loadPlanText(project, planFile, before, after.real, { whole: true })
      const later = loadPlanText(project, planFile, after.text, after.real, { whole: true })
      const comparison = compareBuildings(earlier.plan, later.plan)
      // CMD-66: an undo or a restore answers with this verdict, so it names the outside outline too.
      verdict = withOutside(comparison.verdict, earlier.plan, later.plan, { whole: comparison.turn !== null, redrawn: comparison.turn === null })
      lines = bounded(comparison.changes.map((c) => c.text), ENTRY_LINES_MAX)
    } catch {
      // A plan Grid can't read on one side is logged by its fields only.
    }
  }
  return { verdict, lines: lines.kept, more: lines.more, fields: keptFields.kept, fieldsMore: keptFields.more + (fields.total - fields.changes.length) }
}

/** Removes the checkpoints past `CHECKPOINTS_MAX`, the oldest by the log first. */
function rollCheckpoints(project: Project, planFile: string, entries: readonly HistoryEntry[]): void {
  const kept = new Set<string>()
  for (const entry of [...entries].reverse()) {
    if (entry.before === null) continue
    if (kept.has(entry.before)) continue
    if (kept.size < CHECKPOINTS_MAX) {
      kept.add(entry.before)
      continue
    }
    try {
      if (project.exists(checkpointFileOf(project, planFile, entry.before))) project.removeFile(checkpointFileOf(project, planFile, entry.before))
    } catch {
      // Left for the next change to remove.
    }
  }
}

/**
 * CMD-83: the first change of a plan that existed keeps the plan as it was as the marker `start`,
 * so a comparison has a baseline without anyone setting a marker. Never replaces a marker, never
 * rolls one off: nothing is written when `start` is there, when the markers can't be read or
 * when the plan keeps `MARKERS_MAX` already. Never throws.
 */
function keepStart(project: Project, planFile: string, before: PlanAtRevision, entries: readonly HistoryEntry[], by: string | null, at: string): void {
  try {
    if (entries.some((e) => e.before !== null)) return
    const markers = readMarkers(project, planFile)
    if (markers.some((m) => m.name === DEFAULT_MARKER) || markers.length >= MARKERS_MAX) return
    setMarker(project, planFile, DEFAULT_MARKER, before.text, at, { ...(by === null ? {} : { by }), note: historySay('tool.history.autoNote'), brief: briefForMarker(project, planFile) })
  } catch {
    // A marker Grid could not keep is no reason to refuse a change already written.
  }
}

/**
 * Records a change to the plan file: when its text now differs from `before`, the text it had is
 * kept as a checkpoint and one entry is added to the log. Nothing is written when the file did not
 * change (a change written to another file). Never throws for the log: a change already written is
 * not refused afterwards; the entry is returned, or null.
 */
export function recordChange(project: Project, planFile: string, before: PlanAtRevision | null, made: ChangeMade, at: string = new Date().toISOString()): HistoryEntry | null {
  try {
    const after = readRevision(project, planFile)
    if (after === null || (before !== null && after.revision === before.revision)) return null
    const entries = readHistory(project, planFile)
    if (before !== null && checkpointText(project, planFile, before.revision) === null) project.writeFile(checkpointFileOf(project, planFile, before.revision), before.text)
    const by = typeof made.by === 'string' && made.by.trim() !== '' ? made.by.trim().slice(0, BY_MAX) : null
    if (before !== null) keepStart(project, planFile, before, entries, by, at)
    const entry: HistoryEntry = {
      seq: (entries[entries.length - 1]?.seq ?? 0) + 1,
      at,
      by,
      via: made.via,
      tool: made.tool,
      before: before?.revision ?? null,
      after: after.revision,
      ...changeLines(project, planFile, before?.text ?? null, after),
      ...(made.undoes === undefined ? {} : { undoes: made.undoes }),
      ...(made.restored === undefined ? {} : { restored: made.restored }),
    }
    appendEntry(project, planFile, `${JSON.stringify(entry)}\n`)
    rollCheckpoints(project, planFile, [...entries, entry])
    return entry
  } catch {
    return null
  }
}

/**
 * Adds a line to the log. CMD-150: a log not there yet is written whole, making the folders it
 * needs (`.git/grid/` in git), starting with the log kept beside the plan when there is one.
 */
function appendEntry(project: Project, planFile: string, line: string): void {
  const file = historyFileOf(project, planFile)
  if (project.exists(file)) {
    project.appendText(file, line)
    return
  }
  const beside = besideFileOf(planFile, HISTORY_SUFFIX)
  const carried = (file === beside ? null : logText(project, beside)) ?? ''
  project.writeFile(file, `${carried === '' || carried.endsWith('\n') ? carried : `${carried}\n`}${line}`)
}

/** Runs a change and records it: for `grid edit` and `grid write`, which run without the server. */
export async function recorded<T>(project: Project, planFile: string, made: ChangeMade, run: () => T | Promise<T>): Promise<T> {
  let before: PlanAtRevision | null = null
  try {
    before = readRevision(project, planFile)
  } catch {
    before = null
  }
  const answer = await run()
  recordChange(project, planFile, before, made)
  return answer
}
