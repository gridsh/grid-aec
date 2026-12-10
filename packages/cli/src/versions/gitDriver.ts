/**
 * CMD-151: git's diff driver and textconv for plan files, so `git diff` on a plan says what
 * changed in the building, and `git log -p` and `git blame` read it as rooms text, instead of
 * hundreds of lines of JSON.
 *
 * With `diff.grid.command` set to `grid diff --git`, git runs the driver once for each plan file
 * that changed, naming the path and the two versions as files of its own (a copy in its temporary
 * folder, the file in the working tree, or `/dev/null` for a side that is not there). The driver
 * prints the path and the comparison's change lines (`compareBuildings`, the same words as
 * `grid diff`), in the plan's display units, and nothing else: no issues, no verdict, no label.
 * With `diff.grid.textconv` set to `grid diff --textconv`, git runs it on each version and diffs
 * what it prints: the plan as rooms text, as `grid describe --as rooms` writes it.
 *
 * Git names these files where it puts them, outside any project folder, so each is read through
 * a project opened at its own folder (`fs/projectFiles.ts`), and only read: nothing is written and
 * no program is run. A file that is not a plan Grid reads is
 * diffed as plain text (`textDiff.ts`), and textconv prints it as it is: the driver never stops
 * git with an error.
 */
import path from 'path'
import { alikeTexts, compareBuildings, metresText, type BuildingComparison, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said } from '@ongrid/floorplan/messages'
import { FloorPlanSchema } from '@ongrid/floorplan/types/floorplan'
import { plainMetres, type Display } from '@ongrid/floorplan/types/units'
import { decodeText } from '../fs/textEncoding'
import { openProject } from '../fs/projectFiles'
import { loadPlanText, type LoadedPlan } from '../command/plan'
import { PLAN_FILE_MAX_BYTES } from '../command/planText'
import { describeRooms } from '../command/describe'
import { languageFor, spokenPlan } from '../command/language'
import { areaText, changeText, displayFor, lengthText } from '../quantities/units'
import { fieldChangesOfTexts } from './fields'
import { unifiedDiff } from './textDiff'
import { historySay } from './words'

/** The name git gives a side of a change that is not there: a file added or deleted. */
export const NO_FILE = '/dev/null'

/** One version of the file, as git names it: its text, or null for a side that is not there; `unread` says why it could not be read. */
interface Side {
  readonly text: string | null
  readonly unread?: string
}

/**
 * A file git names, as text; null for `/dev/null`. Its bytes are read through a project opened
 * at its own folder, relative to `cwd`, where git runs the driver. Bytes that are not text are
 * read one character a byte, so they are still diffed as the file holds them.
 */
function readSide(file: string, cwd: string): Side {
  if (file === NO_FILE) return { text: null }
  let bytes: Uint8Array
  try {
    bytes = openProject(path.dirname(file), cwd, 'project').readBytes(path.basename(file), PLAN_FILE_MAX_BYTES)
  } catch (error) {
    return { text: null, unread: (error as Error).message.split('\n')[0]! }
  }
  try {
    return { text: decodeText(bytes).text }
  } catch {
    return { text: Buffer.from(bytes).toString('latin1') }
  }
}

/** The plan a version's text holds, or null when it holds none Grid reads. */
function planOf(text: string, shown: string): LoadedPlan | null {
  try {
    return loadPlanText(null, shown, text, shown)
  } catch {
    return null
  }
}

/** A plan with nothing in it: the side of a plan file added or deleted. */
const nothing = (): FloorPlan => FloorPlanSchema.parse({ walls: [], rooms: [], openings: [] })

const FIGURE = '(\\d+(?:\\.\\d+)?)'
/** A quoted name or id, whose figures are its own and stay as written. */
const QUOTED = /("(?:[^"\\]|\\.)*")/

/**
 * A line of the comparison, written in metres as `grid diff` writes it, with its figures in the
 * display's units: `3.80 × 3.18 m` as `12'-6" × 10'-5"`, `11.40 m² → 12.08 m²` in square feet.
 * In metres it is the line as it is. Names and ids, quoted, are left as they are.
 */
export function lineInDisplay(line: string, display: Display): string {
  if (plainMetres(display)) return line
  const length = (m: string): string => lengthText(Number(m), display)
  // Each rule: a pattern, and how its one or two figures are written.
  const rules: readonly [RegExp, (a: string, b: string) => string][] = [
    [new RegExp(`${FIGURE} m² → ${FIGURE} m²`, 'g'), (a, b) => `${areaText(Number(a), display)} → ${areaText(Number(b), display)}`],
    [new RegExp(`${FIGURE} m²`, 'g'), (a) => areaText(Number(a), display)],
    [new RegExp(`${FIGURE} × ${FIGURE} m(?![\\w²])`, 'g'), (a, b) => `${length(a)} × ${length(b)}`],
    [new RegExp(`${FIGURE} → ${FIGURE} m(?![\\w²])`, 'g'), (a, b) => changeText(Number(a), Number(b), display)],
    [new RegExp(`${FIGURE} to ${FIGURE} m(?![\\w²])`, 'g'), (a, b) => `${length(a)} to ${length(b)}`],
    [new RegExp(`${FIGURE} m(?![\\w²])`, 'g'), (a) => length(a)],
  ]
  return line
    .split(QUOTED)
    .map((part, i) => {
      if (i % 2 === 1) return part
      // Each figure is written once: what one rule wrote is not read again by the next.
      const done: string[] = []
      let text = part
      for (const [pattern, write] of rules) {
        text = text.replace(pattern, (_whole, a: string, b: unknown) => {
          done.push(write(a, typeof b === 'string' ? b : ''))
          return `\u0000${done.length - 1}\u0000`
        })
      }
      return text.replace(/\u0000(\d+)\u0000/g, (_whole, n: string) => done[Number(n)]!)
    })
    .join('')
}

/**
 * A plan written rooms first has walls that follow its rooms, so the comparison names no wall a
 * room grew or shrank by (WRT-19). The driver names the walls on its outline that moved across
 * their line: `because wall "ext-north" moved 0.18 m`, after the room's areas.
 */
function withMovedWalls(comparison: BuildingComparison, later: FloorPlan): (line: string, room: string | null) => string {
  if (!comparison.roomsFirst) return (line) => line
  const moved = new Map<string, number>()
  for (const change of comparison.diff.changes) {
    if (change.entity.type !== 'wall' || change.kind !== 'modified' || change.motion?.kind !== 'translated') continue
    if (change.props.some((p) => p.key === 'thickness')) continue
    moved.set(change.entity.id, Math.abs(change.motion.normalDistance))
  }
  const verdicts = new Map(comparison.rooms.map((v) => [v.room, v] as const))
  const rooms = new Map(later.rooms.map((r) => [r.id, r] as const))
  return (line, room) => {
    const verdict = room === null ? undefined : verdicts.get(room)
    const outline = room === null ? undefined : rooms.get(room)
    if (verdict === undefined || outline === undefined || verdict.status !== 'changed' || verdict.walls.length > 0) return line
    const walls = [...new Set(outline.boundary)].filter((id) => moved.has(id)).sort()
    if (walls.length === 0) return line
    const because = english(said('diff.cause', { walls: joined(walls.map((id) => said('diff.cause.moved', { wall: name(id), by: num(metresText(moved.get(id)!)) })), 'join.comma', 'join.and') }))
    // After the areas and sizes, where the comparison says a cause in a plan drawn wall by wall.
    const areas = /\d m² → [\d.]+ m²(?: \([^()]*\))?/.exec(line)
    if (areas === null) return `${line}, ${because}`
    const end = areas.index + areas[0].length
    return `${line.slice(0, end)}, ${because}${line.slice(end)}`
  }
}

/** The lines that say how the building changed from `earlier` to `later`, in `later`'s display units. */
export function buildingLines(earlier: FloorPlan, later: FloorPlan, shown: FloorPlan = later, texts?: { readonly earlier: string; readonly later: string }): { readonly changed: boolean; readonly lines: readonly string[]; readonly fields: number } {
  const comparison = compareBuildings(earlier, later)
  const display = displayFor(undefined, undefined, shown)
  const said = withMovedWalls(comparison, later)
  const lines: string[] = []
  if (comparison.turnLine !== null) lines.push(comparison.turnLine)
  const changes = comparison.changes.map((c) => said(c.text, c.entities.length === 1 && c.entities[0]!.type === 'room' ? c.entities[0]!.id : null))
  // MSG-36: like changes on many parts or floors are one line, as grid diff says them.
  lines.push(...alikeTexts(changes))
  if (lines.length > 0) return { changed: true, lines: lines.map((line) => lineInDisplay(line, display)), fields: 0 }
  // Nothing that stands changed: the facts and numbers, and any other field, that did.
  const fields = texts === undefined ? { changes: [], total: 0 } : fieldChangesOfTexts(texts.earlier, texts.later)
  return { changed: false, lines: fields.changes.map((f) => f.text), fields: fields.total }
}

/** What git names when it runs the driver: the path, and each side's file. */
export interface GitDiffCall {
  readonly path: string
  readonly oldFile: string
  readonly newFile: string
  /** A file git found renamed or copied: the path it has now. */
  readonly newPath?: string
}

/**
 * What `git diff` prints for one plan file: its path and how the building changed, one line
 * each. A version that is no plan Grid reads makes the whole file a plain text diff.
 */
export function gitDiffText(call: GitDiffCall, cwd: string): string {
  const shownA = call.oldFile === NO_FILE ? NO_FILE : `a/${call.path}`
  const shownB = call.newFile === NO_FILE ? NO_FILE : `b/${call.newPath ?? call.path}`
  const before = readSide(call.oldFile, cwd)
  const after = readSide(call.newFile, cwd)
  const unread = before.unread ?? after.unread
  if (unread !== undefined) return `${historySay('tool.git.unread', { file: call.path, why: unread })}\n`
  if (before.text === after.text) return ''
  const file = call.newPath === undefined || call.newPath === call.path ? call.path : historySay('tool.git.renamed', { before: call.path, after: call.newPath })
  const earlier = before.text === null ? null : planOf(before.text, call.path)
  const later = after.text === null ? null : planOf(after.text, call.newPath ?? call.path)
  if ((before.text !== null && earlier === null) || (after.text !== null && later === null)) {
    return unifiedDiff(before.text ?? '', after.text ?? '', { a: shownA, b: shownB })
  }
  const shown = (later ?? earlier)!.plan
  const done = buildingLines(earlier?.plan ?? nothing(), later?.plan ?? nothing(), shown, before.text !== null && after.text !== null ? { earlier: before.text, later: after.text } : undefined)
  const heading = before.text === null
    ? historySay('tool.git.added', { file })
    : after.text === null
      ? historySay('tool.git.removed', { file })
      : done.changed
        ? historySay(done.lines.length === 1 ? 'tool.git.changedOne' : 'tool.git.changed', { file, count: done.lines.length })
        : done.fields === 0
          ? historySay('tool.git.sameFields', { file })
          : historySay(done.fields === 1 ? 'tool.git.fieldsOne' : 'tool.git.fields', { file, count: done.fields })
  return `${[heading, ...done.lines.map((line) => `  ${line}`)].join('\n')}\n`
}

/** What `git diff` prints for a plan file git could not merge: there are not two versions to compare yet. */
export function gitUnmergedText(path: string): string {
  return `${historySay('tool.git.unmerged', { file: path })}\n`
}

/**
 * What git diffs a version of a plan file as: the plan as rooms text, as `grid describe --as
 * rooms` writes it, in the plan's language, without its `based on` line, whose revision differs
 * in every version. A file that is no plan Grid reads is printed as it is.
 */
export async function textconvText(file: string, cwd: string): Promise<string> {
  const side = readSide(file, cwd)
  if (side.unread !== undefined) return `${historySay('tool.git.unread', { file, why: side.unread })}\n`
  const text = side.text ?? ''
  const loaded = planOf(text, file)
  if (loaded === null) return text
  const language = await languageFor(undefined, loaded.plan)
  return describeRooms(spokenPlan(loaded, language), { language }).replace(/^based on [0-9a-f]+\n/m, '')
}
