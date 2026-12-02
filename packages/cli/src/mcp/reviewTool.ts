/**
 * `grid_review_notes` (CMD-118): numbered review notes beside the plan, each with who raised it,
 * its status, the parts it is about and the version of the plan it was raised at. One call raises
 * a note, answers one (a reply, a status or both, kept in its thread with who gave it), or lists
 * them with what changed since. It writes only the review file beside the plan
 * (`review/notes.ts`), never the plan.
 */
import { MarkerRefused } from '../versions/markers'
import { PlanBusy, readRevision } from '../edit/revision'
import { ABOUT_MAX, answerNote, BY_MAX, noteStates, planIds, raiseNote, readReview, ReviewRefused, STATUSES, TEXT_MAX, type NoteState, type ReviewedPlan, type ReviewNote, type Status } from '../review/notes'
import { asRefusal, BOOLEAN, listSchema, nearestIdText, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const REVIEW_TOOL_NAME = 'grid_review_notes'

const SHOW = ['open', 'answered', 'closed', 'all'] as const

const STEP_SCHEMA = objectSchema({ by: STRING, at: STRING, text: NULLABLE_STRING, status: NULLABLE_STRING })
const NOTE_SCHEMA = objectSchema({
  number: NUMBER,
  status: STRING,
  text: STRING,
  by: STRING,
  at: STRING,
  about: listSchema(STRING),
  raised_at: { ...objectSchema({ revision: STRING, marker: { ...NULLABLE_STRING, description: 'The start marker it was raised at, or null.' }, change: { ...NULLABLE_NUMBER, description: 'The change in the plan\'s log that made the plan it was raised on: a number from 1, or null.' } }), description: 'The version of the plan it was raised at.' },
  plan_changed: { ...BOOLEAN, description: 'Whether the plan file changed since it was raised.' },
  changed: listSchema(objectSchema({ kind: STRING, id: STRING })),
  gone: listSchema(STRING),
  thread: { ...listSchema(STEP_SCHEMA), description: 'Each reply and status change, oldest first, with who gave it.' },
})

export const reviewNotesTool: GridTool = {
  name: REVIEW_TOOL_NAME,
  title: 'Review notes',
  hint: 'write-file',
  description:
    'Use this when several agents or people review one plan and need to tell who said what: raise a numbered note about some parts, answer a note by its number, or list the notes. '
    + 'raise with by (the name or role given, never guessed) and about (the ids of the parts it is about) adds note N, open, recording the plan version it was raised at (its revision, the start marker, the logged change). '
    + 'note=N with reply, status (open, answered, closed) or both, and by, adds a step to that note\'s thread; nobody\'s words are overwritten. '
    + 'With neither, it lists the open and answered notes (show=all for every note, about to keep those about some parts), each saying whether the plan and its parts changed since it was raised. '
    + 'It writes only the review file beside the plan (plan.review.json beside plan.json), never the plan. Do not use to change the plan (the edit tools), for the brief\'s open wishes (grid_write_brief) or to set a grid_check note aside (grid_mark_seen).',
  args: {
    plan: PLAN_ARG,
    raise: { type: 'string', maxLength: TEXT_MAX, description: 'A new note, in one line. Needs by.', examples: ['The hall is too narrow to turn a wheelchair'] },
    note: { type: 'number', minimum: 1, maximum: 1_000_000, description: 'The number of the note to answer, as listed. Needs by, and reply, status or both.', examples: [3] },
    reply: { type: 'string', maxLength: TEXT_MAX, description: 'A reply to the note, in one line.', examples: ['Widened to 1.2 m in the last change'] },
    status: { type: 'string', enum: STATUSES, description: 'The note\'s new status: open, answered or closed.', examples: ['answered'] },
    by: { type: 'string', maxLength: BY_MAX, description: 'Who raises or answers: the name or role given. Never guess one. Kept only beside the plan, never in an export.', examples: ['reviewer-2', 'Lead architect'] },
    about: { type: 'array', items: { id: true }, minItems: 1, maxItems: ABOUT_MAX, description: 'With raise, the ids of the parts the note is about (rooms, walls, openings, floors, items); left out for the plan as a whole. In a listing, only the notes about any of them.', examples: [['hall', 'door-bath']] },
    marker: { type: 'string', maxLength: 40, description: 'With raise, the start marker the note is raised at (grid_mark_start). The newest marker set at the plan as it is when left out.', examples: ['start'] },
    show: { type: 'string', enum: SHOW, description: 'In a listing, which notes: open, answered, closed or all. Open and answered when left out.', examples: ['all'] },
  },
  outputSchema: objectSchema({
    written: NULLABLE_STRING,
    file: STRING,
    raised: { ...NULLABLE_NUMBER, description: 'The number of the note raised, a number from 1; null when none was.' },
    answered: { ...NULLABLE_NUMBER, description: 'The number of the note answered, a number from 1; null when none was.' },
    counts: objectSchema({ open: { ...NUMBER, description: 'Open notes: a count.' }, answered: { ...NUMBER, description: 'Answered notes: a count.' }, closed: { ...NUMBER, description: 'Closed notes: a count.' } }),
    notes: listSchema(NOTE_SCHEMA),
  }),
  run(args, context) {
    const raise = args['raise'] as string | undefined
    const number = args['note'] as number | undefined
    const reply = args['reply'] as string | undefined
    const status = args['status'] as Status | undefined
    const by = args['by'] as string | undefined
    const about = (args['about'] as string[] | undefined) ?? []
    const marker = args['marker'] as string | undefined
    const show = args['show'] as (typeof SHOW)[number] | undefined
    if (raise !== undefined && number !== undefined) throw new ToolRefusal('Pass raise for a new note or note for an answer, not both.')
    if (number !== undefined && !Number.isInteger(number)) throw new ToolRefusal('note takes the whole number of a note, as listed.')
    if (number === undefined && (reply !== undefined || status !== undefined)) throw new ToolRefusal('reply and status answer a note: pass note, its number.')
    if (number !== undefined && reply === undefined && status === undefined) throw new ToolRefusal('Pass reply, status or both to answer the note.')
    if (marker !== undefined && raise === undefined) throw new ToolRefusal('marker is the start marker a new note is raised at: pass it with raise.')
    if (show !== undefined && (raise !== undefined || number !== undefined)) throw new ToolRefusal('show picks the notes listed: leave it out when raising or answering a note.')
    if ((raise !== undefined || number !== undefined) && by === undefined) throw new ToolRefusal('Pass by: the name or role given for who raises or answers. Never guess one.')
    if (number !== undefined && args['about'] !== undefined) throw new ToolRefusal('about names the parts of a new note or picks the notes listed: leave it out when answering a note.')

    const { loaded, project, file } = readPlan(context, args['plan'])
    const text = loaded.text ?? readRevision(project, file)?.text
    if (text === undefined) throw new ToolRefusal('The plan file could not be read again for its revision.')
    const reviewed: ReviewedPlan = { plan: loaded.plan, text }
    const ids = planIds(loaded.plan)
    const unknown = about.filter((id) => !ids.has(id))
    if (unknown.length > 0) throw new ToolRefusal(`about names ${unknown.length === 1 ? 'a part' : `${unknown.length} parts`} the plan does not have: ${nearestIdText(unknown[0], [...ids])}`)
    try {
      let written: string | null = null
      let raised: number | null = null
      let answered: number | null = null
      let lead: string
      if (raise !== undefined) {
        const done = raiseNote(project, file, reviewed, { text: raise, by: by!, about, ...(marker === undefined ? {} : { marker }) })
        written = done.file
        raised = done.note.number
        lead = `Raised note ${done.note.number} in ${done.file}.`
      } else if (number !== undefined) {
        const done = answerNote(project, file, { number, by: by!, ...(reply === undefined ? {} : { text: reply }), ...(status === undefined ? {} : { status }) })
        written = done.file
        answered = done.note.number
        lead = `Answered note ${done.note.number} in ${done.file}; it is ${done.note.status}.`
      } else lead = ''
      const read = readReview(project, file)
      const all = read.review.notes
      const counts = { open: 0, answered: 0, closed: 0 }
      for (const n of all) counts[n.status] += 1
      const picked = raised !== null || answered !== null
        ? all.filter((n) => n.number === (raised ?? answered))
        : all.filter((n) => (show === 'all' ? true : show === undefined ? n.status !== 'closed' : n.status === show)).filter((n) => about.length === 0 || n.about.some((id) => about.includes(id)))
      const states = noteStates(reviewed, picked)
      const head = `${read.file}: ${all.length === 0 ? 'no review notes' : `${counts.open} open, ${counts.answered} answered, ${counts.closed} closed`}.`
      const listed = raised === null && answered === null && all.length > 0 && states.length === 0 ? ['No note matches.'] : states.map(noteText)
      return {
        text: [lead, head, ...listed].filter((line) => line !== '').join('\n'),
        data: { written, file: read.file, raised, answered, counts, notes: states.map(noteData) },
      }
    } catch (error) {
      if (error instanceof ReviewRefused || error instanceof MarkerRefused || error instanceof PlanBusy) throw new ToolRefusal(error.message)
      throw asRefusal(error)
    }
  },
}

function raisedText(note: ReviewNote): string {
  const at = note.raisedAt
  return [`revision ${at.revision}`, ...(at.marker === undefined ? [] : [`marker ${at.marker}`]), ...(at.change === undefined ? [] : [`change ${at.change}`])].join(', ')
}

function noteText(state: NoteState): string {
  const { note } = state
  const about = note.about.length === 0 ? 'the plan' : note.about.join(', ')
  const since = !state.planChanged
    ? 'plan unchanged since'
    : state.changed.length === 0 && state.gone.length === 0
      ? 'plan changed since, not its parts'
      : [
          ...(state.changed.length === 0 ? [] : [`changed since: ${state.changed.map((p) => `${p.kind} ${p.id}`).join(', ')}`]),
          ...(state.gone.length === 0 ? [] : [`gone: ${state.gone.join(', ')}`]),
        ].join('; ')
  const lines = [`${note.number}. [${note.status}] ${note.by}, ${note.at.slice(0, 10)}, about ${about} (raised at ${raisedText(note)}; ${since}): ${note.text}`]
  for (const step of note.thread) {
    lines.push(`   ${step.by}, ${step.at.slice(0, 10)}${step.status === undefined ? '' : ` [${step.status}]`}${step.text === undefined ? '' : `: ${step.text}`}`)
  }
  return lines.join('\n')
}

function noteData(state: NoteState): Record<string, unknown> {
  const { note } = state
  return {
    number: note.number,
    status: note.status,
    text: note.text,
    by: note.by,
    at: note.at,
    about: note.about,
    raised_at: { revision: note.raisedAt.revision, marker: note.raisedAt.marker ?? null, change: note.raisedAt.change ?? null },
    plan_changed: state.planChanged,
    changed: state.changed.map((p) => ({ kind: p.kind, id: p.id })),
    gone: state.gone,
    thread: note.thread.map((s) => ({ by: s.by, at: s.at, text: s.text ?? null, status: s.status ?? null })),
  }
}
