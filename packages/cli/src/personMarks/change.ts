/**
 * CMD-133: the changes to the marks beside the plan, each a new list from the one read, which the
 * caller writes: a mark drawn or taken out by the person on the preview page, a mark answered or
 * cleared by the agent. And the marks in words and as data, for the agent and for the page.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { planParts } from '../preview/record'
import { markWords, MarkRefused, MARKS_MAX, shapeOf, type MarksRead, type PersonMark } from './record'
import { markTouches } from './touches'
import { askData, askLine, askPoints, moveAsk, type AskInput } from './ask'

const q = (text: string): string => JSON.stringify(text)

/** What the page sends for a mark: its shape, its points in plan metres and the person's words. */
export interface MarkInput {
  readonly shape: unknown
  readonly points: unknown
  readonly text?: unknown
}

/** The marks after the person drew one on `floor`, with the new mark. Throws `MarkRefused`. */
export function drawMark(read: MarksRead, plan: FloorPlan, floor: string, input: MarkInput, now: Date = new Date()): { marks: PersonMark[]; next: number; mark: PersonMark } {
  const marks = read.record.marks
  if (marks.length >= MARKS_MAX) throw new MarkRefused(`The plan has ${MARKS_MAX} marks waiting, the most Grid keeps: ask the agent to answer and clear some first.`)
  const { shape, points } = shapeOf(input.shape, input.points)
  const text = markWords(input.text)
  if (shape === 'note' && text === null) throw new MarkRefused('A note takes a few words: type them before you click.')
  const mark: PersonMark = {
    id: `m${read.record.next}`,
    shape,
    floor,
    points,
    text,
    at: now.toISOString(),
    ...markTouches(plan, floor, shape, points),
    answer: null,
  }
  return { marks: [...marks, mark], next: read.record.next + 1, mark }
}

/** CMD-134: the marks after the person dragged a part on `floor` with the Move pen: an arrow carrying the request. Throws `MarkRefused`. */
export function drawAsk(read: MarksRead, plan: FloorPlan, floor: string, input: AskInput, now: Date = new Date()): { marks: PersonMark[]; next: number; mark: PersonMark } {
  const ask = moveAsk(plan, floor, input)
  const made = drawMark(read, plan, floor, { shape: 'arrow', points: askPoints(input), ...(input.text !== undefined ? { text: input.text } : {}) }, now)
  const mark: PersonMark = { ...made.mark, ask }
  return { marks: [...made.marks.slice(0, -1), mark], next: made.next, mark }
}

/** The marks without the ones named. Throws `MarkRefused` naming any the file has not. */
export function withoutMarks(read: MarksRead, ids: readonly string[]): PersonMark[] {
  const all = ids.includes('all')
  const missing = all ? [] : ids.filter((id) => !read.record.marks.some((mark) => mark.id === id))
  if (missing.length > 0) throw new MarkRefused(`There is no mark ${missing.map(q).join(', ')}${read.record.marks.length > 0 ? `; the marks are ${read.record.marks.map((m) => q(m.id)).join(', ')}` : '; there are no marks'}.`)
  return all ? [] : read.record.marks.filter((mark) => !ids.includes(mark.id))
}

/** The marks with one answered. Throws `MarkRefused` when the file has no such mark or the answer has no words. */
export function answeredMarks(read: MarksRead, id: string, answer: unknown): PersonMark[] {
  if (!read.record.marks.some((mark) => mark.id === id)) withoutMarks(read, [id])
  const words = markWords(answer)
  if (words === null) throw new MarkRefused('An answer takes a few words of your own.')
  return read.record.marks.map((mark) => (mark.id === id ? { ...mark, answer: words } : mark))
}

const SHAPE_WORDS = { area: 'an area', line: 'a line', arrow: 'an arrow', note: 'a note' } as const
const at = ([x, y]: readonly [number, number]): string => `(${x.toFixed(2)}, ${y.toFixed(2)})`

/** Where a mark lies, in plan metres: a note's point, a line's or arrow's ends, an area's box. */
function whereWords(mark: PersonMark): string {
  const points = mark.points
  if (mark.shape === 'note') return `at ${at(points[0]!)}`
  if (mark.shape !== 'area') return `from ${at(points[0]!)} to ${at(points[points.length - 1]!)}`
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return `round ${at([Math.min(...xs), Math.min(...ys)])} to ${at([Math.max(...xs), Math.max(...ys)])}`
}

/** One mark in a line for the agent: what, where, the room and parts it touches (a part the plan no longer has said gone), its words and answer. */
export function markLine(plan: FloorPlan, mark: PersonMark): string {
  const parts = planParts(plan)
  const name = (id: string): string => {
    const part = parts.get(id)
    return part === undefined ? `${q(id)} (gone from the plan)` : part.name ? `${q(id)} (${q(part.name)})` : q(id)
  }
  const room = mark.room === null ? 'in no room' : `about room ${name(mark.room)}`
  const others = mark.rooms.filter((id) => id !== mark.room)
  const touched = [
    ...(others.length > 0 ? [`room${others.length === 1 ? '' : 's'} ${others.map(name).join(', ')}`] : []),
    ...mark.parts.map((p) => (parts.has(p.id) || p.kind === 'site thing' ? `${p.kind} ${q(p.id)}` : `${p.kind} ${name(p.id)}`)),
  ]
  // CMD-134: a request says what to move and the call that makes it, then the words and what it touches.
  if (mark.ask !== undefined) {
    return [
      `${mark.id}: ${askLine(mark.ask, name)}${mark.text === null ? '' : ` The person wrote: ${q(mark.text)}.`}`,
      mark.answer === null ? ' Make it with that tool, or decide not to, then answer with what changed or why it did not.' : ` You answered: ${q(mark.answer)}`,
    ].join('')
  }
  const words = [
    `${mark.id}: ${SHAPE_WORDS[mark.shape]} on floor ${q(mark.floor)} ${whereWords(mark)}, ${room}${mark.text === null ? '' : `: ${q(mark.text)}`}.`,
    touched.length > 0 ? ` Touches ${touched.join(', ')}${mark.more > 0 ? ` and ${mark.more} more` : ''}.` : '',
    mark.answer === null ? '' : ` You answered: ${q(mark.answer)}`,
  ]
  return words.join('')
}

/** One mark as data, for the agent and the page. */
export function markData(mark: PersonMark): Record<string, unknown> {
  return {
    id: mark.id,
    shape: mark.shape,
    floor: mark.floor,
    points: mark.points.map((p) => [p[0], p[1]]),
    text: mark.text,
    at: mark.at,
    room: mark.room,
    rooms: [...mark.rooms],
    parts: mark.parts.map((p) => ({ id: p.id, kind: p.kind })),
    more: mark.more,
    answer: mark.answer,
    ask: mark.ask === undefined ? null : askData(mark.ask),
  }
}

/** The line other answers add when marks are waiting, or null when there are none. */
export function waitingLine(count: number): string | null {
  if (count === 0) return null
  return `The person has left ${count} mark${count === 1 ? '' : 's'} on the plan in the preview: read ${count === 1 ? 'it' : 'them'} with grid_marks.`
}
