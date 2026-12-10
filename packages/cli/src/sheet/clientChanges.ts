/**
 * CMD-148: the client's change summary, `changes.pdf`, made from two versions of the plan and
 * nothing else, so the same two versions give the same file and no model is asked for a word:
 *
 * - a cover with the project, the version the changes start from and the one they end at;
 * - one entry for each change in plain words with its figures before and after ("Kitchen 11.40 →
 *   12.10 m²", "Door D3 0.80 → 0.90 m wide"), grouped by floor, every figure in the plan's display
 *   units;
 * - for each floor with changes, its plan with the clouds of the revisions (`set/revisions.ts`)
 *   round what changed in the drawing, and each change's number at the part it is about.
 *
 * Every sentence is Grid's: the comparison's lines (`geometry/diff`) and the messages
 * (`sheet.changes.*`). Every page is under the construction set's title block (`set/titleBlock.ts`),
 * black on white.
 *
 * The entries (`clientEntries`) are pure: a comparison in, entries out.
 */
import path from 'path'
import { buildFloorPlan, floorOf, planFloors, planForFloor, withPatterns, type BuildingComparison, type FloorPlan, type Opening, type PlanChange, type Vec2 } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { english, joined, labelOfUse, say, type Language, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { plainMetres, showArea, type Display } from '@ongrid/floorplan/types/units'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { writeBesidePlan, exportBaseOf } from '../command/export'
import { languageFor, spokenPlan } from '../command/language'
import type { LoadedPlan } from '../command/plan'
import { projectWithPlace } from '../describe/site'
import { readFirm } from '../firm/standards'
import type { Project } from '../fs/projectFiles'
import { scheduleMarkLabels } from '../quantities/schedule'
import { surveyPlan } from '../quantities/survey'
import { areaOr, changeText, displayFor, lengthText } from '../quantities/units'
import type { EarlierVersion, PlanDiffRun } from '../versions/diff'
import { planIssues, type PlanIssue } from '../versions/named'
import { lead, LINE, textNode, wrap, type MeasureText } from './drawingSheet'
import { sheetDate } from './pages'
import { revisionLetter } from './reviewPages'
import { readSheetWords } from './sheetFile'
import { sheetDay } from './sheetDay'
import { placeDate } from './titleFields'
import { SET_INK, SET_PAPER, monochrome } from './set/look'
import { areaOf, framedNodes, numbered, setPaperOf, type SetPage } from './set/page'
import { drawnChanges, pageClouds, revisedPage } from './set/revisions'
import { setSettings } from './set/settings'
import { tableAreas, TABLE_TEXT, type SetColumn, type SetRow } from './set/table'
import { REVISION_PLACEHOLDER, setTitleBlock, SET_BLOCK_WIDTH, type SetRevisionRow } from './set/titleBlock'
import type { SetContext } from './set/context'

/** One change as the client reads it: a line of words, the floor it is about and, when it is about a part, where that part stands. */
export interface ClientEntry {
  /** Its number, as the list and the plan give it, from 1 over the whole document. */
  readonly number: number
  /** The floor it is about, by id; null for a change to the building or its site as a whole. */
  readonly floor: string | null
  readonly text: string
  /** Where the part it is about stands on its floor's plan, in plan metres; null when it is about no one part. */
  readonly at: Vec2 | null
}

interface RawEntry {
  readonly floor: string | null
  readonly text: string
  readonly at: Vec2 | null
}

/** The part of a drawing a position falls in: a point inside a polygon, near its top left corner. */
function insideNear(polygon: readonly Vec2[]): Vec2 | null {
  if (polygon.length === 0) return null
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const inside = (p: Vec2): boolean => {
    let within = false
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i]!
      const b = polygon[j]!
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within
    }
    return within
  }
  const step = Math.min(0.5, (maxX - minX) / 4, (maxY - minY) / 4)
  for (const p of [{ x: minX + step, y: maxY - step }, { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }]) if (inside(p)) return p
  return polygon[0]!
}

/** The words of a change's size: before and after, in the plan's display; `1.20 → 1.00 m`. */
const lengthChange = (before: number, after: number, display: Display): string => changeText(before, after, display)

/** An area before and after: `11.40 → 12.10 m²`, or each in full where the unit is not square metres. */
function areaChange(before: number, after: number, display: Display): string {
  if (plainMetres(display)) return `${before.toFixed(2)} → ${after.toFixed(2)} m²`
  return `${showArea(before, display)} → ${showArea(after, display)}`
}

/**
 * The entries of the changes between the two versions a comparison was made of: every room that
 * changed, moved, was added or was removed (an entry each, with its areas before and after), every
 * opening that changed (by its mark on the schedules), every wall whose own figures changed, and
 * the other lines of the comparison (floors, the site, types, fixtures) as the comparison words
 * them. A floor added or removed says its rooms itself; the openings and walls that merely follow
 * their rooms or walls are not changes of their own.
 */
export function clientEntries(run: PlanDiffRun, display: Display, language: Language): ClientEntry[] {
  const c: BuildingComparison = run.comparison
  const later = run.later.plan
  const earlier = c.aligned
  const least = tolerance('diffMovement')
  const slack = tolerance('diffLength')
  const areaSlack = tolerance('areaReported')
  const drawings = new Map<FloorPlan, Map<string, ReturnType<typeof buildFloorPlan>>>()
  const drawn = (plan: FloorPlan, floor: string): ReturnType<typeof buildFloorPlan> => {
    const floors = drawings.get(plan) ?? new Map<string, ReturnType<typeof buildFloorPlan>>()
    drawings.set(plan, floors)
    let one = floors.get(floor)
    if (one === undefined) {
      one = buildFloorPlan(planForFloor(withPatterns(plan), floor))
      floors.set(floor, one)
    }
    return one
  }
  const laterRooms = new Map(later.rooms.map((room) => [room.id, room] as const))
  const earlierRooms = new Map(earlier.rooms.map((room) => [room.id, room] as const))
  const roomName = (id: string): string => {
    const room = laterRooms.get(id) ?? earlierRooms.get(id)
    return room === undefined ? id : room.name || room.id
  }
  const marks = { later: scheduleMarkLabels(surveyPlan(later)), earlier: scheduleMarkLabels(surveyPlan(earlier)) }
  const changeOf = new Map(c.diff.changes.map((change) => [`${change.entity.type}:${change.entity.id}`, change] as const))
  const floorsAdded = new Set(c.diff.changes.filter((change) => change.entity.type === 'floor' && change.kind === 'added').map((change) => change.entity.id))
  const floorsRemoved = new Set(c.diff.changes.filter((change) => change.entity.type === 'floor' && change.kind === 'removed').map((change) => change.entity.id))
  // The lines the comparison words for the site, the types and the floors are kept as they are.
  const asWorded = new Set([...c.massing.lines.map((line) => english(line.said)), ...c.types.map((type) => english(type.said))])
  const raw: RawEntry[] = []
  const who = (ids: readonly string[]): Value => joined(ids.map(roomName), 'join.comma', 'join.and')

  // Rooms, one entry each, with their areas before and after. Rooms that traded names (the kitchen
  // and the dining room swapped) are read by name, the way the client knows them: the kitchen was
  // this size and now is that, wherever the comparison matched its walls.
  const count = (plan: FloorPlan, name: string): number => plan.rooms.filter((room) => room.name === name).length
  const byName = (name: string): boolean => name !== '' && count(earlier, name) === 1 && count(later, name) === 1
  const traded = new Set<string>()
  for (const verdict of c.rooms) {
    const was = earlierRooms.get(verdict.room)
    const is = laterRooms.get(verdict.room)
    if (was === undefined || is === undefined || was.name === is.name || !byName(was.name) || !byName(is.name)) continue
    traded.add(was.name)
    traded.add(is.name)
  }
  const movedWords = (by: readonly [number, number] | null): string | null => {
    if (by === null) return null
    const sides: Value[] = []
    const [dx, dy] = by
    if (Math.abs(dx) >= least) sides.push(say(language, 'sheet.changes.by', { distance: lengthText(Math.abs(dx), display), side: say(language, dx > 0 ? 'sheet.changes.side.east' : 'sheet.changes.side.west') }))
    if (Math.abs(dy) >= least) sides.push(say(language, 'sheet.changes.by', { distance: lengthText(Math.abs(dy), display), side: say(language, dy > 0 ? 'sheet.changes.side.north' : 'sheet.changes.side.south') }))
    return sides.length === 0 ? null : say(language, 'sheet.changes.moved', { by: joined(sides, 'join.and') })
  }
  const roomChange = (name: string): void => {
    const was = earlier.rooms.find((room) => room.name === name)!
    const is = later.rooms.find((room) => room.name === name)!
    const before = c.rooms.find((verdict) => verdict.room === was.id)?.before ?? null
    const after = c.rooms.find((verdict) => verdict.room === is.id)?.after ?? null
    const floor = floorOf(is)
    const polygon = (plan: FloorPlan, room: typeof is): readonly Vec2[] | undefined => drawn(plan, floorOf(room)).rooms.find((one) => one.id === room.id)?.polygon
    const centre = (points: readonly Vec2[] | undefined): Vec2 | null => {
      if (points === undefined || points.length === 0) return null
      const xs = points.map((p) => p.x)
      const ys = points.map((p) => p.y)
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
    }
    // Where it stood is where the client saw it: in the earlier plan as it was, not laid on the later one.
    const stood = run.earlier.plan.rooms.find((room) => room.name === name)
    const from = centre(stood === undefined ? polygon(earlier, was) : polygon(run.earlier.plan, stood))
    const to = centre(polygon(later, is))
    const parts: string[] = []
    const sizeChanged = before !== null && after !== null && Math.abs(after - before) > areaSlack
    if (before !== null && after !== null) parts.push(sizeChanged ? areaChange(before, after, display) : say(language, 'sheet.changes.room.same', { area: areaOr(after, display) }))
    const movedText = movedWords(from === null || to === null ? null : [to.x - from.x, to.y - from.y])
    if (movedText !== null) parts.push(movedText)
    if (was.height !== undefined && is.height !== undefined && Math.abs(was.height - is.height) > slack) parts.push(say(language, 'sheet.changes.room.height', { change: lengthChange(was.height, is.height, display) }))
    if (was.use !== undefined && is.use !== undefined && was.use !== is.use) parts.push(say(language, 'sheet.changes.room.use', { change: `${labelOfUse(language, was.use)} → ${labelOfUse(language, is.use)}` }))
    if (!sizeChanged && parts.length <= 1) return
    const poly = polygon(later, is)
    raw.push({ floor, text: `${name} ${parts.join('; ')}`, at: poly === undefined ? null : insideNear(poly) })
  }
  const told = new Set<string>()
  for (const verdict of c.rooms) {
    if (verdict.status === 'unchanged' || verdict.withFloor !== undefined) continue
    if (verdict.status === 'removed' && verdict.mergedInto !== null) continue
    const was = earlierRooms.get(verdict.room)
    const is = laterRooms.get(verdict.room)
    const room = is ?? was
    if (room === undefined) continue
    const floor = floorOf(room)
    if ((verdict.status === 'added' && floorsAdded.has(floor)) || (verdict.status === 'removed' && floorsRemoved.has(floor))) continue
    if (is !== undefined && was !== undefined && was.name !== is.name && traded.has(is.name) && traded.has(was.name)) {
      for (const name of [was.name, is.name]) {
        if (told.has(name)) continue
        told.add(name)
        roomChange(name)
      }
      continue
    }
    const plan = is === undefined ? earlier : later
    const polygon = drawn(plan, floor).rooms.find((one) => one.id === verdict.room)?.polygon
    const at = polygon === undefined ? null : insideNear(polygon)
    const subject = room.name || room.id
    const area = (m2: number | null): string => (m2 === null ? '' : areaOr(m2, display))
    if (verdict.status === 'added') {
      raw.push({ floor, text: say(language, 'sheet.changes.room.added', { room: subject, area: area(verdict.after) }), at })
      continue
    }
    if (verdict.status === 'removed') {
      raw.push({ floor, text: say(language, 'sheet.changes.room.removed', { room: subject, area: area(verdict.before) }), at })
      continue
    }
    const parts: string[] = []
    if (was !== undefined && is !== undefined && was.name !== is.name) parts.push(say(language, 'sheet.changes.room.renamed', { was: was.name || was.id }))
    const grew = verdict.before !== null && verdict.after !== null && Math.abs(verdict.after - verdict.before) > areaSlack
    if (verdict.before !== null && verdict.after !== null) {
      parts.unshift(grew ? areaChange(verdict.before, verdict.after, display) : say(language, 'sheet.changes.room.same', { area: area(verdict.after) }))
    }
    const movedText = movedWords(verdict.by)
    if (movedText !== null) parts.push(movedText)
    if (was !== undefined && is !== undefined) {
      if (was.height !== undefined && is.height !== undefined && Math.abs(was.height - is.height) > slack) parts.push(say(language, 'sheet.changes.room.height', { change: lengthChange(was.height, is.height, display) }))
      if (was.use !== undefined && is.use !== undefined && was.use !== is.use) parts.push(say(language, 'sheet.changes.room.use', { change: `${labelOfUse(language, was.use)} → ${labelOfUse(language, is.use)}` }))
    }
    if (verdict.mergedWith.length > 0) parts.push(say(language, 'sheet.changes.room.merged', { rooms: who(verdict.mergedWith) }))
    if (c.finishes.some((finish) => finish.room === verdict.room)) parts.push(say(language, 'sheet.changes.room.finishes'))
    raw.push({ floor, text: parts.length === 0 ? `${subject} ${verdict.text}` : `${subject} ${parts.join('; ')}`, at })
  }

  // The other lines: openings, walls and what the comparison words itself.
  const openingAt = (id: string, plan: FloorPlan, floor: string): Vec2 | null => {
    const opening = drawn(plan, floor).openings.find((one) => one.id === id)
    return opening === undefined ? null : { x: (opening.from.x + opening.to.x) / 2, y: (opening.from.y + opening.to.y) / 2 }
  }
  const wallAt = (id: string, plan: FloorPlan, floor: string): Vec2 | null => {
    const wall = drawn(plan, floor).walls.find((one) => one.id === id)
    return wall === undefined ? null : { x: (wall.centerline[0].x + wall.centerline[1].x) / 2, y: (wall.centerline[0].y + wall.centerline[1].y) / 2 }
  }
  const floorOfLine = (line: BuildingComparison['changes'][number]): string | null => {
    for (const entity of line.entities) {
      if (entity.type === 'floor') return entity.id
      const change = changeOf.get(`${entity.type}:${entity.id}`)
      if (change !== undefined) return change.floor
      const room = line.rooms.map((id) => laterRooms.get(id) ?? earlierRooms.get(id)).find((one) => one !== undefined)
      if (room !== undefined) return floorOf(room)
      if (entity.type === 'opening' || entity.type === 'wall') {
        for (const plan of [later, earlier]) {
          for (const floor of planFloors(plan)) {
            const one = drawn(plan, floor.id)
            if ((entity.type === 'opening' ? one.openings : one.walls).some((part) => part.id === entity.id)) return floor.id
          }
        }
      }
    }
    return null
  }
  for (const line of c.changes) {
    if (line.entities.length > 0 && line.entities.every((entity) => entity.type === 'room')) continue
    const first = line.entities[0]
    const floor = floorOfLine(line)
    const rooms = line.rooms.filter((id) => laterRooms.has(id))
    if (first === undefined || asWorded.has(line.text)) {
      raw.push({ floor, text: line.text, at: null })
      continue
    }
    if (first.type === 'opening' && line.entities.length === 1) {
      const now = later.openings.find((one) => one.id === first.id)
      const was = earlier.openings.find((one) => one.id === first.id)
      if (now !== undefined || was !== undefined) {
        const at = floor === null ? null : openingAt(first.id, now === undefined ? earlier : later, floor)
        const mark = (now === undefined ? marks.earlier : marks.later).openings.get(first.id) ?? first.id
        raw.push({ floor, text: openingText(was, now, line.text, mark, rooms, who, display, language), at })
        continue
      }
    }
    if (first.type === 'wall' && line.entities.every((entity) => entity.type === 'wall')) {
      const changes = line.entities.map((entity) => changeOf.get(`wall:${entity.id}`))
      if (changes.every((change): change is PlanChange => change !== undefined)) {
        const walls = changes[0]!.kind === 'removed' ? earlier.walls : later.walls
        const wall = walls.find((one) => one.id === first.id)
        const length = wall === undefined ? 0 : Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
        const at = floor === null ? null : wallAt(first.id, changes[0]!.kind === 'removed' ? earlier : later, floor)
        raw.push({ floor, text: wallText(changes, length, rooms, who, display, language), at })
        continue
      }
    }
    raw.push({ floor, text: line.text, at: null })
  }

  // Grouped by floor, in the plan's order, the whole building first.
  const order = [...planFloors(later), ...planFloors(earlier).filter((one) => !planFloors(later).some((other) => other.id === one.id))].map((one) => one.id)
  const rank = (floor: string | null): number => (floor === null ? -1 : order.indexOf(floor))
  return raw
    .map((entry, i) => ({ entry, i }))
    .sort((a, b) => rank(a.entry.floor) - rank(b.entry.floor) || a.i - b.i)
    .map(({ entry }, i) => ({ number: i + 1, floor: entry.floor, text: entry.text, at: entry.at }))
}

/**
 * The words of an opening's change: its mark, what changed with its figures before and after, and
 * the rooms it is in. What the comparison's own line says of the hinge, the swing and a slide is
 * read from its words; the figures come from the two openings.
 */
function openingText(before: Opening | undefined, after: Opening | undefined, line: string, mark: string, rooms: readonly string[], who: (ids: readonly string[]) => Value, display: Display, language: Language): string {
  const type = (after ?? before)!.type
  const noun = say(language, type === 'door' ? 'sheet.changes.opening.door' : type === 'window' ? 'sheet.changes.opening.window' : 'sheet.changes.opening.opening', { mark })
  const where = rooms.length === 0 ? '' : `, ${say(language, 'sheet.changes.in', { rooms: who(rooms) })}`
  if (before === undefined) return `${noun} ${say(language, 'sheet.changes.opening.added', { width: lengthText(after!.width, display) })}${where}`
  if (after === undefined) return `${noun} ${say(language, 'sheet.changes.opening.removed', { width: lengthText(before.width, display) })}${where}`
  const slack = tolerance('diffLength')
  const parts: string[] = []
  if (before.type !== after.type) parts.push(say(language, 'sheet.changes.opening.was', { type: say(language, before.type === 'door' ? 'sheet.changes.opening.type.door' : before.type === 'window' ? 'sheet.changes.opening.type.window' : 'sheet.changes.opening.type.opening') }))
  if (before.wall !== after.wall && line.includes('→')) parts.push(say(language, 'sheet.changes.opening.otherWall'))
  const slid = /moved ([\d.]+) m along its wall/.exec(line)
  if (slid !== null) parts.push(say(language, 'sheet.changes.opening.slid', { distance: lengthText(Number(slid[1]), display) }))
  for (const key of ['width', 'height'] as const) {
    if (Math.abs(before[key] - after[key]) > slack) parts.push(say(language, `sheet.changes.opening.${key}`, { change: lengthChange(before[key], after[key], display) }))
  }
  if (Math.abs(before.sill - after.sill) > slack) parts.push(say(language, 'sheet.changes.opening.sill', { change: lengthChange(before.sill, after.sill, display) }))
  if (line.includes(say('en', 'sheet.changes.match.hinge'))) parts.push(say(language, 'sheet.changes.opening.hinge'))
  if (line.includes(say('en', 'sheet.changes.match.swing'))) parts.push(say(language, 'sheet.changes.opening.swing'))
  if (parts.length === 0) parts.push(say(language, 'sheet.changes.other'))
  return `${noun} ${parts.join('; ')}${where}`
}

/** The words of a wall's change (or of several walls that changed the same way): how it moved or its figures before and after, and the rooms it is by. */
function wallText(changes: readonly PlanChange[], length: number, rooms: readonly string[], who: (ids: readonly string[]) => Value, display: Display, language: Language): string {
  const change = changes[0]!
  const noun = changes.length === 1 ? say(language, 'sheet.changes.wall.one') : say(language, 'sheet.changes.wall.many', { count: changes.length })
  const by = rooms.length === 0 ? '' : `, ${say(language, 'sheet.changes.between', { rooms: who(rooms) })}`
  if (change.kind === 'added') return `${noun} ${say(language, 'sheet.changes.wall.added', { length: lengthText(length, display) })}${by}`
  if (change.kind === 'removed') return `${noun} ${say(language, 'sheet.changes.wall.removed', { length: lengthText(length, display) })}${by}`
  const parts: string[] = []
  const motion = change.motion
  if (motion !== undefined) {
    if (motion.kind === 'translated') parts.push(say(language, 'sheet.changes.wall.moved', { distance: lengthText(Math.hypot(motion.normalDistance, motion.axialDistance), display) }))
    else if (motion.kind === 'resized') parts.push(say(language, motion.lengthDelta >= 0 ? 'sheet.changes.wall.extended' : 'sheet.changes.wall.shortened', { distance: lengthText(Math.abs(motion.lengthDelta), display) }))
    else if (motion.kind === 'rotated') parts.push(say(language, 'sheet.changes.wall.turned', { degrees: String(Math.round(Math.abs(motion.angleDeg) * 10) / 10) }))
    else parts.push(say(language, 'sheet.changes.wall.reshaped'))
  }
  for (const key of ['thickness', 'height'] as const) {
    const found = change.props.find((p) => p.key === key)
    if (found) parts.push(say(language, `sheet.changes.wall.${key}`, { change: lengthChange(Number(found.before), Number(found.after), display) }))
  }
  const known = new Set(['thickness', 'height', 'start', 'end'])
  if (change.props.some((p) => !known.has(p.key)) || parts.length === 0) parts.push(say(language, 'sheet.changes.other'))
  return `${noun} ${parts.join('; ')}${by}`
}

/** A version as the cover words it: its issue (name, letter and day, then what it says of itself), else what kind of version it is. */
function versionWords(version: EarlierVersion | null, issue: { readonly issue: PlanIssue; readonly letter: string } | null, date: (at: string | null) => string, language: Language): string {
  if (issue !== null) {
    const name = say(language, 'sheet.changes.version.issue', { name: issue.issue.name, letter: issue.letter, date: date(issue.issue.at) })
    return issue.issue.description === '' || issue.issue.description === issue.issue.name ? name : say(language, 'sheet.changes.version.said', { version: name, description: issue.issue.description })
  }
  if (version === null || version.kind === 'now') return say(language, 'sheet.changes.version.now')
  switch (version.kind) {
    case 'marker': return say(language, 'sheet.changes.version.marker', { name: version.name })
    case 'git': return say(language, 'sheet.changes.version.commit', { commit: version.commit.slice(0, 7) })
    case 'revision': return say(language, 'sheet.changes.version.revision', { revision: version.revision })
    case 'file': return say(language, 'sheet.changes.version.file', { file: path.basename(version.file) })
    case 'phase': return say(language, 'sheet.changes.version.phase')
  }
}

/** A plan's text with its spacing taken out, to tell two texts of one plan from two plans. */
function bare(text: string | undefined): string | null {
  if (text === undefined) return null
  try {
    return JSON.stringify(JSON.parse(text))
  } catch {
    return null
  }
}

/** The issue a version is: the one it is named by, else the first issue holding its plan. */
function issueOf(issues: readonly PlanIssue[], version: EarlierVersion | null, loaded: LoadedPlan): number {
  if (version !== null && version.kind === 'git' && version.ref !== undefined) {
    const named = issues.findIndex((issue) => issue.name === version.ref)
    if (named >= 0) return named
  }
  const text = bare(loaded.text)
  return text === null ? -1 : issues.findIndex((issue) => bare(issue.text) === text)
}

/** The plan's page on the sheet's paper, where its parts stand: a drawing's own view, as the clouds read it. */
function floorDrawing(nodes: readonly SvgNode[]): SvgNode | null {
  for (const node of nodes) {
    if (typeof node === 'string') continue
    if (node.tag === 'svg' && node.attrs['data-part'] === 'floor-drawing') return node
    const inner = floorDrawing(node.children.filter((child): child is SvgNode => typeof child !== 'string'))
    if (inner !== null) return inner
  }
  return null
}

/** Where a plan point lands on the paper in a floor drawing's place and view; null when the view can't be read. */
function onPaper(drawing: SvgNode): ((point: Vec2) => { x: number; y: number }) | null {
  const num = (name: string): number => Number(drawing.attrs[name])
  const box = String(drawing.attrs['viewBox'] ?? '').trim().split(/[\s,]+/).map(Number)
  const [x, y, width, height] = [num('x'), num('y'), num('width'), num('height')]
  if (box.length !== 4 || box.some((value) => !Number.isFinite(value)) || ![x, y, width, height].every(Number.isFinite)) return null
  const [bx, by, bw, bh] = box as [number, number, number, number]
  if (!(bw > 0 && bh > 0)) return null
  const scale = Math.min(width / bw, height / bh)
  const dx = x + (width - bw * scale) / 2 - bx * scale
  const dy = y + (height - bh * scale) / 2 - by * scale
  return (point) => ({ x: dx + point.x * scale, y: dy - point.y * scale })
}

const LABEL_RADIUS = 2.4
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** Each entry's number in a ring at the part it is about, on the page of its floor's plan. */
function labelNodes(page: SetPage, entries: readonly ClientEntry[]): SvgNode[] {
  const drawing = floorDrawing(page.nodes)
  const place = drawing === null ? null : onPaper(drawing)
  if (place === null) return []
  const font = String(textNode(0, 0, 1, '').attrs['font-family'])
  const taken: { x: number; y: number }[] = []
  const out: SvgNode[] = []
  for (const entry of entries) {
    if (entry.at === null) continue
    let at = place(entry.at)
    // Two numbers at one part sit side by side.
    while (taken.some((other) => Math.hypot(other.x - at.x, other.y - at.y) < 2 * LABEL_RADIUS)) at = { x: at.x + 2 * LABEL_RADIUS + 0.6, y: at.y }
    taken.push(at)
    out.push(el('g', { 'data-part': 'change-label', 'data-number': entry.number }, [
      el('circle', { cx: n(at.x), cy: n(at.y), r: LABEL_RADIUS, fill: SET_PAPER, stroke: SET_INK, 'stroke-width': n(LINE.rule) }),
      textNode(at.x, at.y + 0.3 * TABLE_TEXT, TABLE_TEXT * 0.9, String(entry.number), { 'text-anchor': 'middle', 'font-weight': 600, 'font-family': font }),
    ]))
  }
  return out
}

/** What the document is made of, before it is a PDF: its pages and what they say. */
export interface ClientChangesSet {
  readonly pages: readonly SetPage[]
  readonly entries: readonly ClientEntry[]
  /** What the changes start from and end at, as the cover words them. */
  readonly from: string
  readonly to: string
  /** The revision letter of the version the changes end at, on every cloud and title block. */
  readonly letter: string
  /** The project's name as the title block heads it. */
  readonly project: string
}

export interface ClientChangesOptions {
  readonly language?: Language
}

/** Lays out the pages of the client's changes from a comparison run: nothing is written. */
export async function clientChangesSet(project: Project, planFile: string, run: PlanDiffRun, options: ClientChangesOptions = {}): Promise<ClientChangesSet> {
  const { setPlan } = await import('./set/build')
  const { plansFamily } = await import('./set/plans')
  const { sheetMeasure } = await import('./drawingFiles')
  const firm = readFirm(project, planFile)?.sheets ?? null
  const read = run.later
  const language = await languageFor(options.language ?? (read.plan.display?.language === undefined ? firm?.language : undefined), read.plan)
  const loaded = spokenPlan(read, language)
  const words = readSheetWords(project, planFile, loaded, undefined)
  const settings = setSettings(loaded.plan, words?.sheets, firm, language)
  const plan = setPlan(loaded.plan, settings)
  const drawn: LoadedPlan = plan === loaded.plan ? loaded : { ...loaded, plan }
  const paper = setPaperOf(settings.paper)
  const { base } = exportBaseOf(planFile)
  const name = words?.name ?? loaded.plan.name ?? loaded.plan.title ?? loaded.plan.site?.name ?? base
  const projectName = projectWithPlace(name, plan, language)
  const measure: MeasureText = await sheetMeasure()
  const display = displayFor(undefined, undefined, plan, language)

  // The versions, as the plan's issues letter them.
  const { issues } = planIssues(project, planFile)
  const sinceAt = issueOf(issues, run.since, run.earlier)
  const toAt = issueOf(issues, run.to, run.later)
  const letter = revisionLetter(toAt >= 0 ? toAt : Math.max(issues.length, 1))
  const dayOf = (at: string | null): Date | null => {
    if (at === null) return null
    const day = new Date(`${at.slice(0, 10)}T00:00:00Z`)
    return Number.isNaN(day.getTime()) ? null : day
  }
  const written = (day: Date | null): string => (day === null ? '' : placeDate(day, plan) ?? sheetDate(day, language))
  const upTo = toAt >= 0 ? issues.slice(0, toAt + 1) : issues
  const table: SetRevisionRow[] = upTo.map((issue, i) => ({ letter: revisionLetter(i), date: written(dayOf(issue.at)), description: issue.description, by: issue.by ?? '' }))
  const when = (at: string | null): string => written(dayOf(at))
  const version = (at: number, kind: EarlierVersion | null): string => versionWords(kind, at >= 0 ? { issue: issues[at]!, letter: revisionLetter(at) } : null, when, language)
  const from = version(sinceAt, run.since)
  const to = version(toAt, run.to)
  // The document is dated the day of the issue it ends at, else the day it is made.
  const day = (toAt >= 0 ? dayOf(issues[toAt]!.at) : null) ?? sheetDay(undefined)
  const dateText = placeDate(day, plan) ?? sheetDate(day, language)
  const status = settings.status ?? say(language, 'sheet.status.draft')

  const context: SetContext = {
    loaded: drawn, settings, paper, language, measure, date: day, project: projectName, words, planScale: null, revisions: null,
    block: (title, scale, width) => setTitleBlock(measure, {
      project: projectName,
      client: words?.client ?? null,
      architect: words?.architect ?? null,
      title,
      scale: scale ?? say(language, 'sheet.set.index.noScale'),
      date: dateText,
      revision: REVISION_PLACEHOLDER,
      status,
      drawnBy: settings.drawnBy ?? '',
      checkedBy: settings.checkedBy ?? '',
      revisions: table,
    }, width ?? SET_BLOCK_WIDTH, language),
  }

  const entries = clientEntries(run, display, language)
  const floors = [...new Set(entries.map((entry) => entry.floor))]
  const floorName = (id: string): string => planFloors(plan).find((one) => one.id === id)?.name ?? planFloors(run.comparison.aligned).find((one) => one.id === id)?.name ?? id
  const sheets: SetPage[] = []
  const page = (title: string, content: readonly SvgNode[]): SetPage => {
    const block = context.block(title, null)
    return { family: 'changes', title, scale: null, paper, nodes: framedNodes(paper, block, content), number: '' }
  }

  // The cover: the project, what the changes start from and end at, and how many there are.
  {
    const title = say(language, 'sheet.changes.title')
    const block = context.block(title, null)
    const area = areaOf(paper, block)
    const out: SvgNode[] = []
    let top = area.y
    const lines = (text: string, size: number, bold: boolean, part: string, width: number): void => {
      for (const line of wrap(measure, text, size, width, bold)) {
        top += lead(size)
        out.push(textNode(area.x, top - 0.3 * size, size, line, { ...(bold ? { 'font-weight': 600 } : {}), 'data-part': part }))
      }
    }
    const width = area.width * 0.62
    lines(projectName, 7, true, 'cover-project', width)
    top += 6
    lines(title, 5, true, 'cover-title', width)
    top += 4
    for (const [label, value] of [['sheet.changes.from', from], ['sheet.changes.to', to]] as const) {
      lines(say(language, label).toUpperCase(), 2.2, true, 'cover-label', width)
      lines(value, 3.6, false, label === 'sheet.changes.from' ? 'cover-from' : 'cover-to', width)
      top += 3
    }
    top += 3
    const count: MessageKey = entries.length === 0 ? 'sheet.changes.count.none' : entries.length === 1 ? 'sheet.changes.count.one' : 'sheet.changes.count.many'
    lines(say(language, count, { count: entries.length }), 3.6, false, 'cover-count', width)
    if (entries.length > 0) lines(say(language, 'sheet.changes.plans'), 3, false, 'cover-note', width)
    sheets.push({ family: 'changes', title, scale: null, paper, nodes: framedNodes(paper, block, out), number: '' })
  }

  // Each floor with changes: its entries, then its plan with the clouds and the numbers.
  const clouds = drawnChanges(run.earlier.plan, run.later.plan)
  const plans = floors.some((floor) => floor !== null) ? await plansFamily.pages(context, []) : []
  const columns: SetColumn[] = [
    { heading: say(language, 'sheet.changes.number'), share: 0.8, part: 'change-number' },
    { heading: say(language, 'sheet.changes.change'), share: 9, part: 'change-text' },
  ]
  for (const floor of floors) {
    const heading = floor === null ? say(language, 'sheet.changes.whole') : floorName(floor)
    const mine = entries.filter((entry) => entry.floor === floor)
    const rows: SetRow[] = mine.map((entry) => ({ cells: [String(entry.number), entry.text] }))
    const title = say(language, 'sheet.changes.floor', { floor: heading })
    const area = areaOf(paper, context.block(title, null))
    for (const content of tableAreas(measure, heading, say(language, 'sheet.set.continued', { title: heading }), columns, rows, area)) sheets.push(page(title, [el('g', { 'data-part': 'change-list' }, content)]))
    if (floor === null) continue
    sheets.push(...plans.filter((one) => one.floor === floor))
  }

  // Numbered in turn, each page lettered with the revision the changes end at, the plans with their clouds and numbers.
  const two = (value: number): string => String(value).padStart(2, '0')
  const pages = sheets.map((one, i): SetPage => {
    const floor = one.floor
    const cloud = floor === undefined ? [] : [...pageClouds(one, clouds, letter), ...labelNodes(one, entries.filter((entry) => entry.floor === floor))]
    const lettered = revisedPage(one, letter, cloud)
    const made = numbered(lettered, `C-${two(i + 1)}`)
    return { ...made, nodes: monochrome(made.nodes) }
  })
  return { pages, entries, from, to, letter, project: projectName }
}

/** The file's name in `exports/`: `changes.pdf` for the project's own plan, `<name>-changes.pdf` for another plan file. */
export function clientChangesFile(planFile: string): string {
  return path.basename(planFile).toLowerCase() === 'plan.json' ? 'changes.pdf' : `${exportBaseOf(planFile).base}-changes.pdf`
}

/** The changes sheet written: its path, its pages and what it says. */
export interface ClientChangesDone extends ClientChangesSet {
  /** The real path written, in the project's exports folder beside the plan. */
  readonly written: string
  readonly bytes: Uint8Array
}

/** Makes the client's changes of a comparison and writes the PDF into `exports/` beside the plan, replacing an earlier copy. */
export async function clientChangesIntoProject(project: Project, planFile: string, run: PlanDiffRun, options: ClientChangesOptions = {}): Promise<ClientChangesDone> {
  const made = await clientChangesSet(project, planFile, run, options)
  const { drawingSheetPdf } = await import('./drawingFiles')
  const bytes = await drawingSheetPdf(made.pages, `${made.project}: ${made.pages[0]?.title ?? ''}`)
  const written = writeBesidePlan(project, planFile, clientChangesFile(planFile), bytes)
  return { ...made, written, bytes }
}
