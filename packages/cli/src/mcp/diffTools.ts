/**
 * WRT-8: `grid_diff` compares the plan with an earlier version of itself by what stands where,
 * and `grid_mark_start` keeps the version to compare with, so it works without git. Both read
 * and write through `fs/projectFiles.ts`; the marker is kept beside the plan
 * (`versions/markers.ts`), never in it. CMD-44: `since` and `to` name any version Grid keeps
 * (`versions/named.ts`), `show` gives the fields that changed and the change log, and a marker
 * says who set it and why. CMD-57: a marker keeps the brief beside the plan, and grid_diff says how
 * the brief changed since. QAR-25: `lock` holds every part outside the parts named to its place
 * and size, and names each that moved, changed size, went or came.
 */
import { say } from '@ongrid/floorplan/messages'
import { resolveFloor, type FloorPlan } from '@ongrid/floorplan/geometry'
import { historySay } from '../versions/words'
import { GitUnread } from '../versions/git'
import { DEFAULT_MARKER, MARKER_BY_MAX, MARKER_NAME, MARKER_NOTE_MAX, MARKERS_MAX, MarkerRefused, listMarkers, markerListText, removeMarker, setMarker } from '../versions/markers'
import { clientSince, DIFF_LINES_SHOWN, DIFF_SHOWS, diffByPhase, diffData, diffPictureTold, diffSince, diffText, withLock, type DiffShow } from '../versions/diff'
import { LockRefused } from '../ci/checks/lock'
import { clientChangesIntoProject } from '../sheet/clientChanges'
import { loadedAtStage, stageData, stageLine, type StageRead } from '../stages/read'
import { StagesRefused } from '../stages/model'
import { STAGE_ARG, STAGE_OUTPUT_FIELD } from './stageArg'
import { briefForMarker } from '../versions/briefs'
import { SEEN_NEW_OUTPUT } from '../edit/seen'
import { toolLanguage } from './answerLanguage'
import { CHANGE_RATES_ARG, ESTIMATE_CHANGE_SCHEMA, estimateChangeAnswer, ratesForTool } from './estimateChangeAnswer'
import { surveyPlan } from '../quantities/survey'
import { displayFor } from '../quantities/units'
import { asRefusal, BOOLEAN, FLOOR_ARG, floorArg, listSchema, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, projectOf, planFileOf, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

const MARKER_ARG = {
  type: 'string' as const,
  maxLength: 40,
  description: `A marker's name: 1 to 40 letters, digits, dots, dashes or underscores. ${DEFAULT_MARKER} when left out.`,
  examples: [DEFAULT_MARKER, 'before-kitchen'],
}

const refused = (error: unknown): unknown => (error instanceof MarkerRefused || error instanceof GitUnread || error instanceof StagesRefused || error instanceof LockRefused ? new ToolRefusal(error.message) : asRefusal(error))

/** Diff has already chosen which parts stand before the work. Keep them in the survey. */
function surveyBeforeWork(plan: FloorPlan) {
  const existing = <T extends object>(part: T) => ({ ...part, phase: 'existing' as const })
  return surveyPlan({ ...plan, walls: plan.walls.map(existing), openings: plan.openings.map(existing), rooms: plan.rooms.map(existing) })
}

export const diffTool: GridTool = {
  name: 'grid_diff',
  title: 'What changed since the start',
  hint: 'read',
  description:
    'Use this when you have changed the plan and need to check what the change did, after every save: "what did that change", "did anything else move", "is it the same building", "what changed since we started". '
    + 'It compares the plan with an earlier version of itself by what stands where, not by ids: the start marker set with grid_mark_start, or the version last committed in the project\'s git folder (since: git). For a plan with existing, demolished and new parts, since: phase compares it before its work with after it: what is removed is to be demolished, what is added is new. It reads both itself, so pass no plans. '
    + 'The first change Grid makes to a plan keeps the plan as it was as the marker start, unless one is there, so with no since it compares with that. Every change Grid makes keeps the plan it replaced and a line in the plan\'s change log, so since also takes first (the plan before the first change), last or previous (the plan before the last change), a revision from planRevision, a date or date and time, git~1 or a commit; to compares two earlier versions with each other. show: facts lists every field that changed, facts of the person\'s own and room numbers included; show: history lists the log\'s entries since then: who changed what, when, with which tool. '
    + 'It answers issues first (a door that now joins other rooms, a wall that now meets an opening, notes of grid_check that came and went), how the brief changed when the marker keeps it (a wish weakened, removed, added), then a short verdict room by room with how many ids were only renamed, then the changes one line each. A plan that is the earlier one mirrored or turned a quarter or half round is said to be so first, with whether every room kept its size, and compared from there. Pass rooms, the rooms you meant to edit, to have every change outside them named. With picture true (the default) it returns one picture fit to send on: a title with the plan, the floor and the version compared with, removed in red, added in green, what changed in amber (a wall or opening at its new place with its old place outlined, a room with its old and new area or name, a move with its arrow and distance), the rest pale, the changes and issues numbered as the answer lists them, a mirror or turn said, a scale bar and the north. '
    + say('en', 'tool.estimateChange.diffTool') + ' '
    + say('en', 'sheet.changes.toolSays') + ' '
    + say('en', 'tool.lock.diffSays') + ' '
    + 'Do not use to compare options or separate plans side by side (grid_compare), or to check the plan itself (grid_check). Units are metres.',
  args: {
    plan: PLAN_ARG,
    rates: CHANGE_RATES_ARG,
    since: { type: 'string', maxLength: 40, description: `What to compare with: a marker's name, git for the version last committed (git~1 the one before, or a commit by 7 to 40 hex digits), first for the plan before its first change, last (or previous) for the plan before the last change, a revision of 12 hex digits as planRevision gives it, a date (2026-11-26, its start) or date and time (2026-11-26T10:00, UTC unless a zone is given) for the plan as it stood then, or phase for a plan with existing, demolished and new parts as it stands before its work (removed is to be demolished, added is new). The marker ${DEFAULT_MARKER} when the plan has one, else git, when left out.`, examples: [DEFAULT_MARKER, 'git', 'phase', 'first', 'last', '2026-11-26'] },
    to: { type: 'string', maxLength: 40, description: 'The later version, named as since is (not phase): to compare two earlier versions with each other. The plan as it is now when left out.', examples: ['after-review', '3f9a0c12be47'] },
    against: { type: 'string', maxLength: 200, description: 'Another plan file in the project to compare the plan with, as a marker would be: a survey file against a proposal file. The file is the earlier side (removed is what only it has, added what only the plan has), read as the plan is, and rooms pair by place as for a marker. Give it instead of since and to. Left out, the plan is compared with an earlier version of itself.', examples: ['survey.json'] },
    rooms: {
      type: 'array',
      description: 'The rooms you meant to edit, by id, for the scope check: every change outside them is named. Nothing is checked when left out.',
      examples: [['kitchen'], ['bed2', 'bath']],
      items: { id: true },
      minItems: 1,
      maxItems: 50,
    },
    // QAR-25: the parts meant to change; every other part held to its place and size.
    lock: {
      type: 'array',
      description: say('en', 'tool.lock.diffArgSays'),
      examples: [['kitchen', 'dining'], ['bed2']],
      items: { id: true },
      minItems: 1,
      maxItems: 200,
    },
    show: { type: 'string', enum: DIFF_SHOWS, description: 'What to answer: all (the default), summary (issues, verdict and rooms), changes (and the change lines), issues alone, facts (every field that changed, part by part: facts, numbers and the rest) or history (the change log\'s entries since then).', examples: ['summary', 'facts', 'history'] },
    picture: { type: 'boolean', description: 'false to leave the picture out. true when left out; nothing is drawn when nothing changed.', examples: [true, false] },
    floor: { ...FLOOR_ARG, description: 'The floor to show: only the changes, rooms and openings on it are answered, and the picture draws it. The issues and the verdict stay whole. Every floor, and for the picture the first floor with a change, else the lowest, when left out.' },
    client: { type: 'boolean', description: say('en', 'sheet.changes.argSays'), examples: [true] },
    // CMD-82: one stage's work, compared as since=phase compares the plan's.
    stage: { ...STAGE_ARG, description: 'On a plan with stages of work (grid_set_stages): the stage, by id, name or number from 1, to compare the building before its work with after it, as since=phase compares a plan\'s phases: what is removed is taken out in that stage, what is added is built in it. Not with since or to.' },
  },
  outputSchema: objectSchema({
    since: objectSchema({ kind: STRING, name: NULLABLE_STRING, at: NULLABLE_STRING, commit: NULLABLE_STRING, revision: NULLABLE_STRING, by: NULLABLE_STRING, note: NULLABLE_STRING }),
    // CMD-44: the later version, null for the plan now; the fields that changed; the log's entries.
    to: { type: ['object', 'null'] },
    fields: listSchema(objectSchema({ path: STRING, kind: STRING, text: STRING })),
    fieldsTotal: NUMBER,
    history: { type: 'array' },
    verdict: STRING,
    sameBuilding: BOOLEAN,
    turn: { type: ['object', 'null'] },
    roomsFirst: BOOLEAN,
    shift: { type: 'array' },
    renamed: { type: 'object' },
    issues: listSchema(objectSchema({ code: STRING, message: STRING, entities: { type: 'array' } })),
    rooms: { type: 'array' },
    changes: { type: 'array' },
    stayed: { type: 'array' },
    movedWith: { type: 'array' },
    massing: objectSchema({ lines: listSchema(STRING), figures: { type: 'object' }, sideBySide: NULLABLE_STRING }),
    // CMD-116: the floors turned or moved whole, each with its turn in degrees and its move.
    floorMotions: { type: 'array' },
    // WRT-86: the types added, removed or changed and the parts that take them, the rooms' finishes, the curves before and after.
    types: listSchema(objectSchema({ list: STRING, type: STRING, name: STRING, status: STRING, fields: { type: 'array' }, parts: { type: 'array' }, text: STRING })),
    finishes: listSchema(objectSchema({ room: STRING, name: STRING, changes: { type: 'array' } })),
    curves: listSchema(objectSchema({ wall: STRING, before: { type: ['object', 'null'] }, after: { type: ['object', 'null'] }, text: STRING })),
    scope: objectSchema({ checked: BOOLEAN, rooms: listSchema(STRING), outside: listSchema(STRING) }),
    floor: NULLABLE_STRING,
    otherFloors: NUMBER,
    picture: { type: ['object', 'null'] },
    // CMD-57: how the brief changed since a marker that keeps it, or why it was not compared.
    brief: { type: ['object', 'null'] },
    // MSG-29: each note set aside as seen that is new again since the earlier version.
    seenNew: SEEN_NEW_OUTPUT,
    estimateChange: ESTIMATE_CHANGE_SCHEMA,
    // CMD-82: the stage compared, when one was asked.
    stage: STAGE_OUTPUT_FIELD,
    // CMD-148: with client true, the file written and its pages.
    written: NULLABLE_STRING,
    pages: NUMBER,
    // QAR-25: with lock, the parts named, whether everything else held, and each part that did not.
    lock: { type: ['object', 'null'] },
  }, ['since', 'to', 'fields', 'fieldsTotal', 'history', 'verdict', 'sameBuilding', 'turn', 'roomsFirst', 'shift', 'renamed', 'issues', 'rooms', 'changes', 'stayed', 'movedWith', 'massing', 'scope', 'floor', 'otherFloors', 'picture', 'seenNew', 'brief']),
  async run(args, context) {
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    const rates = args['rates'] === undefined ? null : ratesForTool(project, file, args['rates'])
    const show = (args['show'] as DiffShow | undefined) ?? 'all'
    const client = args['client'] === true
    let run
    let stage: StageRead | null = null
    try {
      if (args['stage'] !== undefined) {
        if (args['since'] !== undefined || args['to'] !== undefined || args['against'] !== undefined) throw new ToolRefusal('stage compares one stage\'s work, before it against after it: leave out since, to and against.')
        const staged = loadedAtStage(project, file, readPlan(context, args['plan']).loaded, args['stage'] as string)
        stage = staged.read
        run = diffByPhase(staged.loaded, args['rooms'] as string[] | undefined)
      } else {
        // CMD-148: the client's changes start from the latest issue that differs from the plan, unless told.
        const since = (args['since'] as string | undefined) ?? (client && args['against'] === undefined && args['to'] === undefined ? clientSince(project, file) : undefined)
        run = diffSince(project, file, since, args['rooms'] as string[] | undefined, args['to'] as string | undefined, args['against'] as string | undefined)
      }
      if (args['lock'] !== undefined) run = withLock(run, args['lock'] as string[])
    } catch (error) {
      throw refused(error)
    }
    // A floor that is not there is refused, picture or not (MS-19).
    const asked = floorArg(run.later.plan, args['floor'])
    // CMD-32: the floor narrows the answer as well as the picture.
    const text = [...(stage === null ? [] : [stageLine(stage)]), diffText(run, show, asked)]
    const data: Record<string, unknown> = { ...diffData(run, show, asked), ...(stage === null ? {} : { stage: stageData(stage) }) }
    if (rates !== null) {
      const units = displayFor(undefined, undefined, run.later.plan, toolLanguage(context, run.later.plan))
      const version = (one: typeof run.since): string => {
        if (one.kind === 'marker') return one.name
        if (one.kind === 'git') return one.ref ?? one.commit
        if (one.kind === 'revision') return one.asked
        if (one.kind === 'file') return one.file
        return one.kind === 'now' ? file : 'phase'
      }
      const earlier = run.since.kind === 'phase' ? surveyBeforeWork(run.earlier.plan) : surveyPlan(run.earlier.plan)
      const priced = estimateChangeAnswer(earlier, surveyPlan(run.later.plan), version(run.since), run.to === null ? file : version(run.to), rates, units, asked)
      text.push(priced.text)
      data['estimateChange'] = priced.data
    }
    const c = run.comparison
    if (client) {
      let made
      try {
        made = await clientChangesIntoProject(project, file, run, { language: toolLanguage(context, run.later.plan) })
      } catch (error) {
        throw asRefusal(error)
      }
      const language = toolLanguage(context, run.later.plan)
      const shown = project.relative(made.written)
      text.push(say(language, 'sheet.changes.written', { file: shown, pages: made.pages.length, from: made.from, to: made.to }))
      made.entries.slice(0, DIFF_LINES_SHOWN).forEach((entry) => text.push(`  ${entry.number}. ${entry.text}`))
      return { text: text.join('\n'), data: { ...data, picture: null, written: shown, pages: made.pages.length } }
    }
    const wanted = args['picture'] !== false
    let image
    let picture = null
    // CMD-61: a plan only mirrored or turned is drawn too, the turn said on it, so it never looks like no change (WRT-4).
    if (wanted && (c.changes.length > 0 || c.turn !== null)) {
      const changedFloor = c.diff.changes[0]?.floor
      const floor = resolveFloor(run.later.plan, asked ?? changedFloor)
      const { comparisonView } = await import('../draw/views')
      // MSG-34: the picture's key, its labels and its caption in the call's language, else the plan's.
      // CMD-61: with its title, the changes and issues numbered as this answer numbers them, and the turn.
      const view = await comparisonView(c, run.later.plan, floor, toolLanguage(context, run.later.plan), diffPictureTold(run, asked, floor))
      image = { data: view.png, mimeType: 'image/png' as const }
      picture = { floor: view.floor, width: view.width, height: view.height, pxPerMetre: view.pxPerMetre }
      text.push(`The picture: floor ${JSON.stringify(view.floor)}, titled with the plan, the floor and the version compared with; removed in red, added in green, what changed in amber (a wall or opening at its new place with its old place outlined, a room with its old and new area or its old and new name, a room moved with an arrow and its distance), the rest pale; each change's number and each issue's (!) at its parts, listed under it as here; a scale bar and the north; ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px. Look at it before you describe it.`)
    }
    return { text: text.join('\n'), data: { ...data, picture }, ...(image ? { image } : {}) }
  },
}

export const markStartTool: GridTool = {
  name: 'grid_mark_start',
  title: 'Mark where the work starts',
  hint: 'write-file',
  description:
    'Use this when you are about to change the plan, to keep the version grid_diff compares with afterwards: "remember where we started", "mark this version", or before any edit. '
    + `It copies the plan as it is now under a name, ${DEFAULT_MARKER} unless you name another, into the markers file beside the plan (plan.markers.json beside plan.json), never into the plan, with who set it, a note when given and the brief beside the plan. The first change Grid makes to a plan keeps it as start without being asked, unless a marker start is there. Setting a name the plan already has is refused with that marker's date and who set it, so a marker is never lost unasked: pass replace=true to put the plan as it is now in its place, or choose another name. list=true says which markers the plan has and when each was set, and writes nothing. A plan keeps the latest ${MARKERS_MAX} markers, and a new one past that rolls the oldest off. remove=true takes one off. grid_restore puts a marker's version back. `
    + 'Do not use to save or undo the plan (every change already keeps the plan it replaced: grid_undo, grid_restore since=last), or where the person keeps the plan in git and wants the last commit (grid_diff since: git needs no marker).',
  args: {
    plan: PLAN_ARG,
    name: MARKER_ARG,
    remove: { type: 'boolean', description: 'true to take the marker off. false when left out.', examples: [true] },
    list: { type: 'boolean', description: 'true to list the markers the plan keeps, each with its name, when it was set, who set it and why, and write nothing. name is not used with it. false when left out.', examples: [true] },
    replace: { type: 'boolean', description: 'true to set the marker although the plan already has one of that name, replacing that version. Left out, a name that is there is refused.', examples: [true] },
    who: { type: 'string', maxLength: MARKER_BY_MAX, description: 'Who sets the marker, as you name yourself (an agent\'s role or a person\'s initials, never a full name). Left out, it names no one.', examples: ['reviewer-1'] },
    note: { type: 'string', maxLength: MARKER_NOTE_MAX, description: 'Why the marker is set, in a few words, kept with it and said by grid_diff.', examples: ['before the second review round'] },
  },
  outputSchema: objectSchema({
    written: NULLABLE_STRING,
    name: NULLABLE_STRING,
    at: NULLABLE_STRING,
    replaced: BOOLEAN,
    removed: BOOLEAN,
    markers: listSchema(STRING),
    // CMD-44: the oldest marker, rolled off to make room; null when none was.
    rolled: NULLABLE_STRING,
    // CMD-57: whether the marker keeps a brief.
    brief: BOOLEAN,
    // CMD-81: with list=true, each marker the plan keeps, without its text; empty otherwise.
    listed: listSchema(objectSchema({ name: STRING, at: STRING, by: NULLABLE_STRING, note: NULLABLE_STRING, brief: BOOLEAN })),
  }),
  run(args, context) {
    if (args['list'] === true) {
      if (args['remove'] === true || args['replace'] === true) throw new ToolRefusal('list only reads: pass it without remove or replace.')
      try {
        const project = projectOf(context)
        const listed = listMarkers(project, planFileOf(project, args['plan']))
        return { text: markerListText(listed), data: { written: null, name: null, at: null, replaced: false, removed: false, markers: listed.map((m) => m.name), rolled: null, brief: false, listed } }
      } catch (error) {
        throw refused(error)
      }
    }
    const name = (args['name'] as string | undefined) ?? DEFAULT_MARKER
    if (!MARKER_NAME.test(name)) throw new ToolRefusal('name is 1 to 40 letters, digits, dots, dashes or underscores, starting with a letter or digit, such as start.')
    try {
      if (args['remove'] === true) {
        const project = projectOf(context)
        const file = planFileOf(project, args['plan'])
        const done = removeMarker(project, file, name)
        return { text: `Took marker ${JSON.stringify(name)} off. Markers kept in ${done.file}: ${done.names.join(', ') || 'none'}.`, data: { written: done.file, name, at: null, replaced: false, removed: true, markers: [...done.names], rolled: null, brief: false, listed: [] } }
      }
      const { project, file, loaded } = readPlan(context, args['plan'])
      const brief = briefForMarker(project, file)
      const done = setMarker(project, file, name, loaded.text ?? JSON.stringify(loaded.plan), undefined, { by: args['who'] as string | undefined, note: args['note'] as string | undefined, brief, replace: args['replace'] === true })
      const rolled = done.rolled === null ? [] : [historySay('tool.history.markerRolled', { name: { name: done.rolled.name }, max: MARKERS_MAX })]
      const briefLine = historySay(typeof brief === 'string' ? 'tool.brief.markKept' : brief === null ? 'tool.brief.markNone' : 'tool.brief.markUnread', { name })
      return {
        text: [`${done.replaced ? 'Set marker' : 'Marked'} ${JSON.stringify(name)}: the plan as it is now, kept in ${done.file}${done.replaced ? ' in place of the one before' : ''}. Markers: ${done.names.join(', ')} (at most ${MARKERS_MAX}). After the edit, grid_diff since: ${name} says what changed.`, briefLine, ...rolled].join('\n'),
        data: { written: done.file, name, at: done.marker.at, replaced: done.replaced, removed: false, markers: [...done.names], rolled: done.rolled?.name ?? null, brief: typeof brief === 'string', listed: [] },
      }
    } catch (error) {
      throw refused(error)
    }
  },
}
