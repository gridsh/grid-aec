/**
 * SHT-74: the revisions of the construction set, from the plan's issues (`versions/named.ts`,
 * `planIssues`): the tags in git on commits that hold the plan, else its start markers.
 *
 * - The revision table: every issue up to the plan being drawn, lettered A, B, C in the order of
 *   history, with its day, what it says of itself and who issued it. It goes in the title block
 *   of every sheet (`titleBlock.ts`).
 * - Each sheet's letter: the latest issue whose changes reached what that sheet draws. A sheet
 *   unchanged since A stays at A.
 * - The clouds: round what changed since the issue compared with (the last issue whose plan
 *   differs from the plan drawn, or the one `grid sheet --since` names), on each plan, elevation
 *   and section, each with the letter of the revision in a triangle beside it; a schedule marks
 *   its changed rows with the letter.
 *
 * What changed is read from what is drawn, not from ids: each drawing's parts as boxes (walls by
 * their axes and thickness, openings, fixtures, columns and stairs on a plan; faces and openings
 * on an elevation; parts cut and faces beyond on a section), runs of touching boxes of one kind
 * joined, so a wall cut in two where another meets it is the same wall when the meeting point
 * moves. A box of one version that the other does not have is a change.
 *
 * Pure: plans in, letters, boxes and nodes out. The same issues give the same sheets.
 */
import { buildFloorPlan, planFacade, planFloors, planForFloor, planSection, withPatterns, type FloorPlan, type NamedSectionLine, type Vec2 } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { COMPASS_SIDES } from '@ongrid/floorplan/types/floorplan'
import { revisionCloudNodes, type CloudBox } from '@ongrid/viewer/src/picture/clouds'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { openingSchedule, roomSchedule } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { LINE, textNode } from '../drawingSheet'
import { revisionLetter } from '../reviewPages'
import { sheetSectionLines } from '../sideDrawings'
import { SET_INK, SET_PAPER } from './look'
import type { SetPage } from './page'
import { REVISION_PLACEHOLDER } from './titleBlock'

/** A box in a drawing's own metres: a plan's x and y, an elevation's across and up, a section's along and up. */
export interface DrawnBox {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/** What changed between two versions of the plan, drawing by drawing. Empty lists where nothing did. */
export interface DrawnChanges {
  /** By floor id: the boxes on its plan, in plan metres (y up). */
  readonly plans: Readonly<Record<string, readonly DrawnBox[]>>
  /** By side (`north`, `east`, `south`, `west`): the boxes on its elevation, across and up. */
  readonly elevations: Readonly<Record<string, readonly DrawnBox[]>>
  /** By the section's letter: the boxes on it, along its line and up. */
  readonly sections: Readonly<Record<string, readonly DrawnBox[]>>
  /** The marks of the schedules' rows that changed or are new. */
  readonly schedules: { readonly openings: readonly string[]; readonly rooms: readonly string[] }
}

/** One part of a drawing: what kind it is, and its box. */
interface Part {
  readonly key: string
  readonly box: DrawnBox
}

const eps = (): number => tolerance('diffLength')
const near = (a: number, b: number): boolean => Math.abs(a - b) <= eps()
const sameBox = (a: DrawnBox, b: DrawnBox): boolean => near(a.minX, b.minX) && near(a.minY, b.minY) && near(a.maxX, b.maxX) && near(a.maxY, b.maxY)
/** A figure as a key holds it: to the millimetre. */
const mm = (value: number): string => (Math.round(value * 1000) / 1000).toFixed(3)

function boxOf(points: readonly Vec2[]): DrawnBox | null {
  if (points.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

const grown = (box: DrawnBox, by: number): DrawnBox => ({ minX: box.minX - by, minY: box.minY - by, maxX: box.maxX + by, maxY: box.maxY + by })
const union = (a: DrawnBox, b: DrawnBox): DrawnBox => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) })

/** Two boxes of a run: the same height and touching along x, or the same width and touching along y. */
function joins(a: DrawnBox, b: DrawnBox): boolean {
  const e = eps()
  const alongX = near(a.minY, b.minY) && near(a.maxY, b.maxY) && a.minX <= b.maxX + e && b.minX <= a.maxX + e
  const alongY = near(a.minX, b.minX) && near(a.maxX, b.maxX) && a.minY <= b.maxY + e && b.minY <= a.maxY + e
  return alongX || alongY
}

/** The parts with each run of touching boxes of one kind joined into one. */
function runs(parts: readonly Part[]): Part[] {
  const byKey = new Map<string, DrawnBox[]>()
  for (const part of parts) byKey.set(part.key, [...(byKey.get(part.key) ?? []), part.box])
  const out: Part[] = []
  for (const [key, boxes] of byKey) {
    const left = [...boxes]
    let joined = true
    while (joined) {
      joined = false
      for (let i = 0; i < left.length && !joined; i++) {
        for (let j = i + 1; j < left.length; j++) {
          if (!joins(left[i]!, left[j]!)) continue
          left[i] = union(left[i]!, left.splice(j, 1)[0]!)
          joined = true
          break
        }
      }
    }
    out.push(...left.map((box) => ({ key, box })))
  }
  return out
}

const byPlace = (a: DrawnBox, b: DrawnBox): number => a.minX - b.minX || a.minY - b.minY || a.maxX - b.maxX || a.maxY - b.maxY

/** The boxes one version draws that the other does not, from both, in order of place. */
function changedBoxes(before: readonly Part[], after: readonly Part[]): DrawnBox[] {
  const left = runs(before)
  const out: DrawnBox[] = []
  for (const part of runs(after)) {
    const i = left.findIndex((other) => other.key === part.key && sameBox(other.box, part.box))
    if (i >= 0) left.splice(i, 1)
    else out.push(part.box)
  }
  return [...out, ...left.map((part) => part.box)].sort(byPlace)
}

/** A floor's plan as parts: walls by their axes and thickness, openings, fixtures, columns, stairs and ramps. */
function planParts(plan: FloorPlan, floor: string): Part[] {
  const drawing = buildFloorPlan(planForFloor(withPatterns(plan), floor))
  const parts: Part[] = []
  const add = (key: string, box: DrawnBox | null): void => {
    if (box !== null) parts.push({ key, box })
  }
  for (const wall of drawing.walls) {
    const axis = boxOf(wall.centerline)
    add(`wall|${wall.virtual ? 'virtual' : wall.exposure}|${mm(wall.thickness)}|${wall.phase ?? ''}|${wall.railing === true ? 'railing' : ''}|${wall.low === true ? 'low' : ''}`, axis === null ? null : grown(axis, wall.thickness / 2))
  }
  for (const opening of drawing.openings) {
    const span = boxOf([opening.from, opening.to, ...(opening.path ?? []).map((station) => station.point)])
    add(`opening|${opening.type}|${opening.kind ?? ''}|${opening.hinge ?? ''}|${opening.swing ?? ''}|${JSON.stringify(opening.opens ?? null)}|${mm(opening.width)}`, span === null ? null : grown(span, opening.thickness / 2))
  }
  for (const item of drawing.items) add(`item|${item.kind}|${item.label}`, boxOf(item.outline))
  for (const column of drawing.columns ?? []) add(`column|${column.label ?? ''}`, boxOf(column.outline))
  for (const stair of drawing.stairs) add(`stair|${stair.id}`, boxOf([...stair.flights.flatMap((flight) => flight.outline), ...stair.landings.flat()]))
  for (const ramp of drawing.ramps ?? []) add(`ramp|${ramp.id}`, boxOf(rampPoints(ramp)))
  return parts
}

/** Every point a ramp's drawing holds, whatever its shape. */
function rampPoints(ramp: unknown): Vec2[] {
  const out: Vec2[] = []
  const walk = (value: unknown, depth: number): void => {
    if (depth > 6 || value === null || typeof value !== 'object') return
    if (Array.isArray(value)) {
      for (const one of value) walk(one, depth + 1)
      return
    }
    const point = value as { x?: unknown; y?: unknown }
    if (typeof point.x === 'number' && typeof point.y === 'number') {
      out.push({ x: point.x, y: point.y })
      return
    }
    for (const one of Object.values(value)) walk(one, depth + 1)
  }
  walk(ramp, 0)
  return out
}

/** The rooms whose name or use changed: a box round each, as the plan draws it now. */
function roomRenames(before: FloorPlan, after: FloorPlan, floor: string): DrawnBox[] {
  const earlier = new Map(before.rooms.map((room) => [room.id, room]))
  const drawn = new Map(buildFloorPlan(planForFloor(withPatterns(after), floor)).rooms.map((room) => [room.id, room]))
  const out: DrawnBox[] = []
  for (const room of after.rooms) {
    const was = earlier.get(room.id)
    const at = drawn.get(room.id)
    if (was === undefined || at === undefined) continue
    if (was.name === room.name && was.use === room.use) continue
    const box = boxOf(at.polygon)
    if (box !== null) out.push(box)
  }
  return out
}

/** An elevation as parts: its faces by kind, floor and plane, and its openings. */
function elevationParts(plan: FloorPlan, side: (typeof COMPASS_SIDES)[number]): Part[] {
  const facade = planFacade(plan, side)
  const parts: Part[] = []
  for (const face of facade.faces) {
    parts.push({ key: `face|${face.kind}|${face.floor}|${face.tier}|${mm(face.depth)}|${face.edge ?? ''}`, box: { minX: face.u0, minY: face.bottom, maxX: face.u1, maxY: face.top } })
    for (const opening of face.openings) {
      parts.push({ key: `opening|${opening.type}|${opening.window?.kind ?? ''}|${opening.blocked === undefined ? '' : 'blocked'}`, box: { minX: opening.u0, minY: opening.bottom, maxX: opening.u1, maxY: opening.top } })
    }
  }
  return parts
}

/** A section as parts: what it cuts, by kind and floor, its openings, and the faces beyond by kind and depth. */
function sectionParts(plan: FloorPlan, cut: NamedSectionLine): Part[] {
  const section = planSection(plan, cut.line)
  const parts: Part[] = []
  const rings = (key: string, of: readonly (readonly Vec2[])[]): void => {
    for (const ring of of) {
      const box = boxOf(ring)
      if (box !== null) parts.push({ key, box })
    }
  }
  for (const part of [...section.parts, ...section.glass, ...section.items]) rings(`cut|${part.kind}|${part.floor}|${part.glazed === true ? 'glazed' : ''}`, part.rings)
  for (const opening of section.openings) parts.push({ key: `opening|${opening.type}`, box: { minX: Math.min(opening.from, opening.to), minY: opening.sill, maxX: Math.max(opening.from, opening.to), maxY: opening.head } })
  for (const face of section.beyond) {
    const key = `beyond|${face.kind}|${mm(face.depth)}`
    rings(key, face.pieces.map((piece) => piece.outline))
    if (face.edge !== null) rings(key, [face.edge])
  }
  return parts
}

/** A schedule's rows as the set prints them, by mark: the figures to the millimetre. */
function scheduleRows(plan: FloorPlan): { openings: Map<string, string>; rooms: Map<string, string> } {
  const survey = surveyPlan(plan)
  const openings = new Map(openingSchedule(survey).rows.map((r) => [r.mark, JSON.stringify([r.type, r.kind, mm(r.width), mm(r.height), mm(r.sill), r.between, r.floor])]))
  const rooms = new Map(roomSchedule(survey).rows.map((r) => [r.mark, JSON.stringify([r.name, r.use, r.floor, r.area === null ? null : (Math.round(r.area * 100) / 100).toFixed(2), r.height === null ? null : mm(r.height), r.finishes ?? null])]))
  return { openings, rooms }
}

const changedRows = (before: Map<string, string>, after: Map<string, string>): string[] => [...after].filter(([mark, row]) => before.get(mark) !== row).map(([mark]) => mark)

/**
 * SHT-74: what changed between two versions of the plan, drawing by drawing, as the construction
 * set draws them: each floor's plan, each side's elevation and each section the later plan's
 * sheets cut (along the same lines in both), and the schedules' rows.
 */
export function drawnChanges(before: FloorPlan, after: FloorPlan): DrawnChanges {
  const floors = [...new Set([...planFloors(before), ...planFloors(after)].map((floor) => floor.id))]
  const has = (plan: FloorPlan, floor: string): boolean => planFloors(plan).some((one) => one.id === floor)
  const plans: Record<string, DrawnBox[]> = {}
  for (const floor of floors) {
    const earlier = has(before, floor) ? planParts(before, floor) : []
    const later = has(after, floor) ? planParts(after, floor) : []
    plans[floor] = [...changedBoxes(earlier, later), ...(has(before, floor) && has(after, floor) ? roomRenames(before, after, floor) : [])]
  }
  const elevations: Record<string, DrawnBox[]> = {}
  for (const side of COMPASS_SIDES) elevations[side] = changedBoxes(elevationParts(before, side), elevationParts(after, side))
  const sections: Record<string, DrawnBox[]> = {}
  for (const cut of sheetSectionLines(after)) sections[cut.label] = changedBoxes(sectionParts(before, cut), sectionParts(after, cut))
  const rowsBefore = scheduleRows(before)
  const rowsAfter = scheduleRows(after)
  return {
    plans,
    elevations,
    sections,
    schedules: { openings: changedRows(rowsBefore.openings, rowsAfter.openings), rooms: changedRows(rowsBefore.rooms, rowsAfter.rooms) },
  }
}

const NO_CHANGE: DrawnChanges = { plans: {}, elevations: {}, sections: {}, schedules: { openings: [], rooms: [] } }

/** One issue as the set is handed it: its words, the plan at it as Grid reads it (null when it can't), and its text. */
export interface SetIssueInput {
  readonly name: string
  /** ISO, at the offset it was written with; null when not known. */
  readonly at: string | null
  readonly description: string
  readonly by: string | null
  readonly plan: FloorPlan | null
  readonly text: string
}

/** One row of the revision table. */
export interface SetIssue {
  readonly letter: string
  readonly name: string
  readonly at: string | null
  readonly description: string
  readonly by: string | null
}

export interface SetRevisions {
  /** Every issue, oldest first: the revision table. */
  readonly issues: readonly SetIssue[]
  /** What each issue changed from the one before; null for the first, which every sheet starts at. */
  readonly steps: readonly (DrawnChanges | null)[]
  /** The clouds: the issue compared with, the letter they carry and what changed since; null when nothing is compared. */
  readonly clouds: { readonly since: SetIssue; readonly letter: string; readonly changes: DrawnChanges } | null
}

/** A plan's text as its parts, whatever its spacing: two texts of one plan read the same. */
function sameText(a: string, b: string): boolean {
  if (a === b) return true
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b))
  } catch {
    return false
  }
}

/**
 * SHT-74: the set's revisions from the issues, oldest first, and the plan drawn (`now`, with its
 * text). The plan drawn is the issue at the end of the list whose plan it is (the first of them
 * when several issues hold it), else no issue yet. The clouds compare it with the issue `since`
 * (its index) when given, else the last issue whose plan differs from it, and carry the letter
 * of the issue drawn, or the next letter when the plan drawn is no issue yet.
 */
export function setRevisions(issues: readonly SetIssueInput[], now: { readonly plan: FloorPlan; readonly text: string }, since?: number): SetRevisions {
  const rows: SetIssue[] = issues.map((issue, i) => ({ letter: revisionLetter(i), name: issue.name, at: issue.at, description: issue.description, by: issue.by }))
  const steps = issues.map((issue, i): DrawnChanges | null => {
    if (i === 0) return null
    const before = issues[i - 1]!
    if (sameText(before.text, issue.text)) return NO_CHANGE
    return before.plan === null || issue.plan === null ? NO_CHANGE : drawnChanges(before.plan, issue.plan)
  })
  let drawn = issues.length
  while (drawn > 0 && sameText(issues[drawn - 1]!.text, now.text)) drawn--
  const compared = since ?? drawn - 1
  const letter = revisionLetter(drawn < issues.length ? drawn : issues.length)
  const against = compared >= 0 ? issues[compared] : undefined
  const clouds = against === undefined || against.plan === null ? null : { since: rows[compared]!, letter, changes: drawnChanges(against.plan, now.plan) }
  return { issues: rows, steps, clouds }
}

/** What a drawing on a sheet is, by the changes it reads: `plan:<floor>`, `elevation:<side>` or `section:<letter>`. */
export type DrawnView = string

/** The boxes a view's changes hold. */
function boxesOf(changes: DrawnChanges, view: DrawnView): readonly DrawnBox[] {
  const [kind, name] = [view.slice(0, view.indexOf(':')), view.slice(view.indexOf(':') + 1)]
  const of = kind === 'plan' ? changes.plans : kind === 'elevation' ? changes.elevations : kind === 'section' ? changes.sections : {}
  return of[name] ?? []
}

/** The drawings on a page, each its node and what it draws: a plan's floor drawing, and the elevations and sections the set names. */
function drawingsOn(page: SetPage): { node: SvgNode; view: DrawnView }[] {
  const out: { node: SvgNode; view: DrawnView }[] = []
  const walk = (nodes: readonly SvgChild[]): void => {
    for (const node of nodes) {
      if (typeof node === 'string') continue
      if (node.tag === 'svg') {
        const part = node.attrs['data-part']
        if (part === 'floor-drawing' && page.floor !== undefined) out.push({ node, view: `plan:${page.floor}` })
        else if (part === 'side-drawing' && typeof node.attrs['data-view'] === 'string') out.push({ node, view: node.attrs['data-view'] })
        continue
      }
      walk(node.children)
    }
  }
  walk(page.nodes)
  return out
}

/** The schedules' titles, as the set heads their sheets, to tell one schedule from the other. */
export interface ScheduleTitles {
  readonly openings: string
  readonly rooms: string
}

const anyBox = (of: Readonly<Record<string, readonly DrawnBox[]>>): boolean => Object.values(of).some((boxes) => boxes.length > 0)

/** Whether the changes reach what a page draws: its drawings when it has some, else what its family draws. */
export function pageTouched(page: SetPage, changes: DrawnChanges, titles: ScheduleTitles): boolean {
  const drawings = drawingsOn(page)
  if (drawings.length > 0) return drawings.some(({ view }) => boxesOf(changes, view).length > 0)
  switch (page.family) {
    case 'elevations': return anyBox(changes.elevations)
    case 'sections': return anyBox(changes.sections)
    case 'schedules':
      if (page.title === titles.openings) return changes.schedules.openings.length > 0
      if (page.title === titles.rooms) return changes.schedules.rooms.length > 0
      return anyBox(changes.plans)
    default:
      return page.floor === undefined ? anyBox(changes.plans) : (changes.plans[page.floor]?.length ?? 0) > 0
  }
}

/** The page's letter: the latest issue whose changes reached it, else the first issue's. */
export function pageLetter(page: SetPage, revisions: SetRevisions, titles: ScheduleTitles): string {
  for (let i = revisions.steps.length - 1; i >= 1; i--) {
    const step = revisions.steps[i]
    if (step !== null && step !== undefined && pageTouched(page, step, titles)) return revisions.issues[i]!.letter
  }
  return revisions.issues[0]!.letter
}

/** The latest of letters, by the order of the issues. */
export function latestLetter(letters: readonly string[], revisions: SetRevisions): string {
  const order = revisions.issues.map((issue) => issue.letter)
  return letters.reduce((best, letter) => (order.indexOf(letter) > order.indexOf(best) ? letter : best), revisions.issues[0]!.letter)
}

/** How a cloud is drawn on the paper, in millimetres: its margin round what changed, its arcs, its line and its triangle. */
export const CLOUD_MM = { margin: 2.5, arc: 4, triangle: 5, text: 2.5 } as const

/** Where a nested drawing's view lands on the paper: its box, and the scale and shift from its view's units. */
function placement(node: SvgNode): { x: number; y: number; width: number; height: number; scale: number; dx: number; dy: number } | null {
  const num = (name: string): number => Number(node.attrs[name])
  const box = String(node.attrs['viewBox'] ?? '').trim().split(/[\s,]+/).map(Number)
  const [x, y, width, height] = [num('x'), num('y'), num('width'), num('height')]
  if (box.length !== 4 || box.some((v) => !Number.isFinite(v)) || ![x, y, width, height].every(Number.isFinite)) return null
  const [bx, by, bw, bh] = box as [number, number, number, number]
  if (!(bw > 0 && bh > 0)) return null
  const scale = Math.min(width / bw, height / bh)
  return { x, y, width, height, scale, dx: x + (width - bw * scale) / 2 - bx * scale, dy: y + (height - bh * scale) / 2 - by * scale }
}

/** Boxes on the paper that overlap joined into one, until none do. */
function joinOverlapping(boxes: readonly CloudBox[]): CloudBox[] {
  const left = [...boxes]
  let joined = true
  while (joined) {
    joined = false
    for (let i = 0; i < left.length && !joined; i++) {
      for (let j = i + 1; j < left.length; j++) {
        const a = left[i]!
        const b = left[j]!
        if (a.x > b.x + b.width || b.x > a.x + a.width || a.y > b.y + b.height || b.y > a.y + a.height) continue
        const x = Math.min(a.x, b.x)
        const y = Math.min(a.y, b.y)
        left[i] = { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
        left.splice(j, 1)
        joined = true
        break
      }
    }
  }
  return left.sort((a, b) => a.x - b.x || a.y - b.y)
}

/** The clouds on a page, in paper millimetres: one round each group of changes on each of its drawings, kept inside the drawing. */
export function pageClouds(page: SetPage, changes: DrawnChanges, letter: string): SvgNode[] {
  const font = String(textNode(0, 0, 1, '').attrs['font-family'])
  const out: SvgNode[] = []
  for (const { node, view } of drawingsOn(page)) {
    const boxes = boxesOf(changes, view)
    const at = placement(node)
    if (boxes.length === 0 || at === null) continue
    const onPaper = boxes.flatMap((box): CloudBox[] => {
      // The drawing's y runs up, its view's down.
      const left = Math.max(at.x, at.dx + box.minX * at.scale - CLOUD_MM.margin)
      const top = Math.max(at.y, at.dy - box.maxY * at.scale - CLOUD_MM.margin)
      const right = Math.min(at.x + at.width, at.dx + box.maxX * at.scale + CLOUD_MM.margin)
      const bottom = Math.min(at.y + at.height, at.dy - box.minY * at.scale + CLOUD_MM.margin)
      return right > left && bottom > top ? [{ x: left, y: top, width: right - left, height: bottom - top }] : []
    })
    for (const box of joinOverlapping(onPaper)) {
      out.push(...revisionCloudNodes(box, letter, { ink: SET_INK, paper: SET_PAPER, font, line: LINE.frame, arc: CLOUD_MM.arc, triangle: CLOUD_MM.triangle, text: CLOUD_MM.text }))
    }
  }
  return out
}

function withLetter(children: readonly SvgChild[], letter: string): SvgChild[] {
  return children.map((child) => (typeof child === 'string' ? (child === REVISION_PLACEHOLDER ? letter : child) : { ...child, children: withLetter(child.children, letter) }))
}

/** The page with its letter in its title block and its clouds over its drawings. */
export function revisedPage(page: SetPage, letter: string, clouds: readonly SvgNode[] = []): SetPage {
  return { ...page, revision: letter, nodes: [...(withLetter(page.nodes, letter) as SvgNode[]), ...clouds] }
}

/**
 * SHT-74: the set's pages of one family with their revisions: each its letter, and the clouds
 * over its drawings when what it draws changed since the issue compared with.
 */
export function revisedPages(pages: readonly SetPage[], revisions: SetRevisions, titles: ScheduleTitles): SetPage[] {
  const { clouds } = revisions
  return pages.map((page) => {
    const drawn = clouds === null ? [] : pageClouds(page, clouds.changes, clouds.letter)
    return revisedPage(page, pageLetter(page, revisions, titles), drawn)
  })
}
