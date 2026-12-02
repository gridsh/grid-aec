/**
 * CMD-133: `grid_marks`, the agent's side of the marks the person draws on the preview: read
 * them, answer one in a sentence the page shows under it, and clear the ones acted on. It
 * writes the marks file beside the plan (`personMarks/record.ts`), never the plan.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { PathRefused, type Project } from '../fs/projectFiles'
import { answeredMarks, drawAsk, drawMark, markData, markLine, waitingLine, withoutMarks, type MarkInput } from '../personMarks/change'
import { MarkRefused, MARK_POINTS_MAX, MARKS_MAX, MARK_TEXT_MAX, readMarks, shapeOf, writeMarks, type MarksRead, type PersonMark } from '../personMarks/record'
import type { AskInput } from '../personMarks/ask'
import { listSchema, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const MARKS_TOOL_NAME = 'grid_marks'

const q = (text: string): string => JSON.stringify(text)

const MARK_SCHEMA = {
  type: 'object',
  properties: {
    id: STRING,
    shape: STRING,
    floor: STRING,
    points: { type: 'array' },
    text: { type: ['string', 'null'] },
    at: STRING,
    room: { type: ['string', 'null'] },
    rooms: listSchema(STRING),
    parts: { type: 'array' },
    more: NUMBER,
    answer: { type: ['string', 'null'] },
    ask: { type: ['object', 'null'] },
  },
}

export const marksTool: GridTool = {
  name: MARKS_TOOL_NAME,
  title: 'Person\'s marks',
  hint: 'write-file',
  description:
    'Use this when the person has drawn on Grid\'s preview (an area, a line, an arrow or a note such as "bigger here" or "door here?"), or says "what I marked", to read their marks: each by id with its shape, floor, words, the room it is about and the rooms, walls, doors, windows and items it touches, and its points in metres (y up). '
    + 'A mark with ask is a request the person made by dragging a wall, a room\'s side, a door or a window: the part, the way, about how far, and the call that makes it; make it with that tool (its checks may refuse it), or decide not to, then answer with what changed or why it did not. '
    + 'Act on a mark with the tools that change the plan, then answer it (mark and answer, one short sentence the person sees under the mark) and clear it (clear, by id, or ["all"]) once you have acted on it. '
    + `The marks are kept beside the plan in <plan>.marks.json, at most ${MARKS_MAX}; they are never part of the plan, and this tool changes nothing in it. `
    + 'Do not use to show the person something (grid_preview), to put a note on the drawing itself (grid_annotate), or to read what they clicked (grid_preview).',
  args: {
    plan: PLAN_ARG,
    mark: { type: 'string', id: true, description: 'A mark\'s id, as this tool listed it: the one to answer, or the one to read alone.', examples: ['m3'] },
    answer: { type: 'string', maxLength: 500, description: `With mark: your answer in one short sentence of your own, shown under the mark in the preview. Cut to ${MARK_TEXT_MAX} characters.`, examples: ['Moved the kitchen wall 600 mm east.'] },
    clear: { type: 'array', description: 'The ids of the marks you have acted on, taken off the preview; ["all"] clears every mark.', examples: [['m1', 'm3'], ['all']], items: { id: true }, minItems: 1, maxItems: MARKS_MAX },
  },
  outputSchema: objectSchema({
    marks: listSchema(MARK_SCHEMA),
    waiting: NUMBER,
    answered: { type: ['string', 'null'] },
    cleared: listSchema(STRING),
    revision: NUMBER,
    planFile: STRING,
    marksFile: STRING,
  }),
  run(args, context) {
    const { project, file: named, loaded } = readPlan(context, args['plan'])
    const plan = loaded.plan
    let file: string
    let read: MarksRead
    try {
      file = project.relative(project.resolve(named))
      read = readMarks(project, file)
    } catch (error) {
      if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
    const id = args['mark'] as string | undefined
    const answer = args['answer'] as string | undefined
    const clear = args['clear'] as string[] | undefined
    if (answer !== undefined && id === undefined) throw new ToolRefusal('answer goes with mark, the id of the mark it answers.')
    let marks: readonly PersonMark[] = read.record.marks
    const cleared: string[] = []
    try {
      if (answer !== undefined) marks = answeredMarks(read, id!, answer)
      else if (id !== undefined) withoutMarks(read, [id])
      if (clear !== undefined) {
        const before = marks
        marks = withoutMarks({ ...read, record: { ...read.record, marks: before } }, clear)
        cleared.push(...before.filter((m) => !marks.includes(m)).map((m) => m.id))
      }
    } catch (error) {
      if (error instanceof MarkRefused) throw new ToolRefusal(error.message)
      throw error
    }
    const changed = answer !== undefined || clear !== undefined
    let revision = read.record.revision
    if (changed) {
      try {
        revision = writeMarks(project, file, read, marks).revision
      } catch (error) {
        if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') throw new ToolRefusal('The marks file beside the plan could not be written: permission denied.')
        throw error
      }
    }
    const shown = id !== undefined && clear === undefined ? marks.filter((m) => m.id === id) : marks
    const lines: string[] = []
    if (answer !== undefined) lines.push(`Answered ${q(id!)}; the person sees your answer under the mark.`)
    if (clear !== undefined) lines.push(cleared.length === 0 ? 'There were no marks to clear.' : `Cleared ${cleared.map(q).join(', ')}.`)
    if (read.problem !== null) lines.push(`${read.problem}; it is taken as empty, and written afresh on the next change.`)
    if (marks.length === 0) lines.push('The person has no marks waiting on the plan.')
    else {
      if (shown === marks) lines.push(`The person has ${marks.length} mark${marks.length === 1 ? '' : 's'} waiting on the plan:`)
      lines.push(...shown.map((m) => markLine(plan, m)))
      if (!changed) lines.push('Act on each with the tools that change the plan, then answer it and clear it.')
    }
    return {
      text: lines.join('\n'),
      data: { marks: shown.map(markData), waiting: marks.length, answered: answer !== undefined ? id! : null, cleared, revision, planFile: file, marksFile: read.file },
    }
  },
}

/** The argument the preview page draws a mark with. */
export const MARK_ARG = {
  type: 'object',
  description: 'A mark the person drew on the 2D drawing of the floor shown: its shape (area, line, arrow or note), its points in plan metres (y up; an area\'s outline, a line\'s or an arrow\'s run with the head last, a note\'s one point) and their words.',
  examples: [{ shape: 'note', points: [[2.1, 3.4]], text: 'door here?' }],
  schema: {
    type: 'object',
    properties: {
      shape: { type: 'string', enum: ['area', 'line', 'arrow', 'note'] },
      points: { type: 'array', maxItems: MARK_POINTS_MAX, items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } },
      text: { type: 'string', maxLength: 500 },
    },
    required: ['shape', 'points'],
    additionalProperties: false,
  },
  read(value: unknown) {
    const mark = value as Record<string, unknown>
    if (Object.keys(mark).some((key) => !['shape', 'points', 'text'].includes(key))) throw new ToolRefusal('mark takes shape, points and text.')
    try {
      shapeOf(mark['shape'], mark['points'])
    } catch (error) {
      if (error instanceof MarkRefused) throw new ToolRefusal(error.message)
      throw error
    }
    return mark
  },
} as const

/** CMD-134: the argument the preview page sends a drag with the Move pen in. */
export const ASK_ARG = {
  type: 'object',
  description: 'A part the person dragged with the Move pen on the 2D drawing of the floor shown: its id (a wall, a door, a window, an opening, or a room for its nearest side), where the drag began and ended in plan metres (y up), and their words. Kept as a request on an arrow mark; the plan is not changed.',
  examples: [{ part: 'spine', from: [4.6, 2], to: [5.02, 2] }],
  schema: {
    type: 'object',
    properties: {
      part: { type: 'string', maxLength: 200 },
      from: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
      to: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
      text: { type: 'string', maxLength: 500 },
    },
    required: ['part', 'from', 'to'],
    additionalProperties: false,
  },
  read(value: unknown) {
    const ask = value as Record<string, unknown>
    if (Object.keys(ask).some((key) => !['part', 'from', 'to', 'text'].includes(key))) throw new ToolRefusal('ask takes part, from, to and text.')
    return ask
  },
} as const

/** What the page's call did with the marks, and the marks on the floor it shows. */
export interface PageMarks {
  readonly revision: number
  readonly marks: ReadonlyArray<Record<string, unknown>>
  readonly waiting: number
  /** The mark just drawn, in a line for the host to tell the agent, or null. */
  readonly drawn: string | null
}

/**
 * CMD-133: the page's side, for `grid_preview_sync`: a mark the person drew on `floor`, or one
 * they took out (`unmark`), written to the marks file; and the marks on that floor for the page.
 */
export function pageMarks(project: Project, file: string, plan: FloorPlan, floor: string, mark: unknown, unmark: string | undefined, ask?: unknown): PageMarks {
  try {
    let read = readMarks(project, file)
    let drawn: string | null = null
    try {
      if (unmark !== undefined) {
        const marks = withoutMarks(read, [unmark])
        read = { ...read, record: writeMarks(project, file, read, marks) }
      }
      if (mark !== undefined) {
        const input = mark as MarkInput
        const made = drawMark(read, plan, floor, input)
        read = { ...read, record: writeMarks(project, file, read, made.marks, made.next) }
        drawn = markLine(plan, made.mark)
      }
      // CMD-134: a drag with the Move pen, kept as a request on an arrow.
      if (ask !== undefined) {
        const made = drawAsk(read, plan, floor, ask as AskInput)
        read = { ...read, record: writeMarks(project, file, read, made.marks, made.next) }
        drawn = markLine(plan, made.mark)
      }
    } catch (error) {
      if (error instanceof MarkRefused) throw new ToolRefusal(error.message)
      throw error
    }
    const marks = read.record.marks
    return { revision: read.record.revision, marks: marks.filter((m) => m.floor === floor).map(markData), waiting: marks.length, drawn }
  } catch (error) {
    if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') throw new ToolRefusal('The marks file beside the plan could not be written: permission denied.')
    throw error
  }
}

/** CMD-133: for grid_preview's read, the line saying marks are waiting, or null; a marks file that cannot be reached says nothing. */
export function marksWaitingLine(project: Project, file: string): string | null {
  try {
    return waitingLine(readMarks(project, file).record.marks.length)
  } catch (error) {
    if (error instanceof PathRefused) return null
    throw error
  }
}
