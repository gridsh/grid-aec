/**
 * CMD-82: the stages of the work, named, dated and in order. `grid_set_stages` writes them: the
 * list of stages, and which stage builds a part and which takes it out. `grid_stages` reads them
 * back: what each stage builds, takes out and builds only for a while, and the building's area
 * before the work and after each stage, measured as `grid_areas stage=… state=after` measures it.
 *
 * CMD-138 (C39): the stages are kept in the plan, its `stages`, and `grid_set_stages` writes them
 * as a change of the plan (`writeChange`), so the change log and `grid_undo` hold them. Stages an
 * older Grid kept beside the plan (`stages/file.ts`) are read until then, and the write moves
 * them into the plan and removes that file.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { planAsItStands } from '../quantities/phaseState'
import { planAreas } from '../quantities/areas'
import { surveyPlan } from '../quantities/survey'
import { isDay, STAGE_NAME_MAX, STAGE_PARTS_MAX, STAGES_MAX, stagesFileOf, stagesProblem } from '../stages/file'
import { partStages, planAtStage, stageWork, StagesRefused, temporaryOverTheWork, type PartStages, type Stage } from '../stages/model'
import { keptStages, stageAsked, stageDays, type StagesKept } from '../stages/read'
import { ID_MAX, ID_PATTERN, listSchema, nearestIdText, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type Answer, type ArgSpec, type GridTool, type ToolContext } from './toolkit'
import { emptyPatch } from '../edit/edits'
import { EDIT_OUTPUT, writeChange } from './writeTools'

const IDS = (description: string, examples: string[][]): ArgSpec => ({ type: 'array', description, examples, items: { id: true }, minItems: 1, maxItems: STAGE_PARTS_MAX })

const STAGE_ENTRY_SCHEMA = objectSchema(
  {
    id: { type: 'string', pattern: ID_PATTERN, maxLength: ID_MAX },
    name: { type: 'string', minLength: 1, maxLength: STAGE_NAME_MAX },
    start: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    end: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
  },
  ['id', 'name']
)

/** The stages as a call lists them: each with an id and a name, its days when given. */
function readStageList(value: unknown): { id: string; name: string; start?: string; end?: string }[] {
  if (!Array.isArray(value) || value.length === 0) throw new ToolRefusal('stages takes the stages in the order the work is done, each {"id", "name"} with its "start" and "end" days when known.')
  if (value.length > STAGES_MAX) throw new ToolRefusal(`stages takes at most ${STAGES_MAX} stages.`)
  return value.map((item, i) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new ToolRefusal(`stages item ${i + 1} is not an object: give {"id", "name"}.`)
    const one = item as Record<string, unknown>
    const extra = Object.keys(one).filter((key) => !['id', 'name', 'start', 'end'].includes(key))
    if (extra.length > 0) throw new ToolRefusal(`stages item ${i + 1} takes id, name, start and end only, not ${extra.slice(0, 3).join(', ')}.`)
    for (const day of ['start', 'end'] as const) if (one[day] !== undefined && (typeof one[day] !== 'string' || !isDay(one[day]))) throw new ToolRefusal(`stages item ${i + 1}'s ${day} is a day written YYYY-MM-DD, such as 2027-03-01.`)
    return { id: one['id'] as string, name: one['name'] as string, ...(one['start'] === undefined ? {} : { start: one['start'] as string }), ...(one['end'] === undefined ? {} : { end: one['end'] as string }) }
  })
}

const D = (schema: Record<string, unknown>, description: string): Record<string, unknown> => ({ ...schema, description })
const IDS_OUT = (what: string): Record<string, unknown> => D(listSchema(STRING), `The ids of the walls, openings and rooms ${what}.`)

const STAGE_OUTPUT = objectSchema({
  number: D(NUMBER, 'The stage\'s place in the work, from 1. A count.'),
  id: D(STRING, 'The stage\'s id.'),
  name: D(STRING, 'The stage\'s name.'),
  start: D(NULLABLE_STRING, 'The day the stage starts, YYYY-MM-DD; null when not given.'),
  end: D(NULLABLE_STRING, 'The day the stage ends, YYYY-MM-DD; null when not given.'),
  builds: IDS_OUT('the stage builds'),
  removes: IDS_OUT('the stage takes out'),
  temporary: IDS_OUT('the stage builds and takes out again'),
  net: D(NUMBER, 'The net area after the stage. In square metres.'),
  grossInternal: D(NULLABLE_NUMBER, 'The gross internal area after the stage; null when not measured. In square metres.'),
})

const STAGES_OUTPUT = objectSchema({
  file: D(NULLABLE_STRING, 'The file the stages are kept in, from the project folder: the plan, or the stage file an older Grid kept beside it; null when there are none.'),
  kept: D({ type: ['string', 'null'], enum: ['plan', 'beside', null] }, 'Where the stages are kept: plan (the plan\'s own stages), beside (a stage file beside the plan, read until grid_set_stages moves it in); null when there are none.'),
  before: D(objectSchema({ net: D(NUMBER, 'In square metres.'), grossInternal: D(NULLABLE_NUMBER, 'In square metres.') }), 'The net and gross internal area before the work.'),
  stages: D(listSchema(STAGE_OUTPUT), 'The stages in the order the work is done, each with what it builds and takes out and the area after it.'),
  temporary: IDS_OUT('the work builds and also takes out: temporary over the work'),
  unknown: IDS_OUT('the stages name that the plan does not have'),
})

const round = (value: number | null): number | null => (value === null ? null : Math.round(value * 100) / 100)
const m2 = (value: number | null): string => (value === null ? 'not measured' : `${value.toFixed(2)} m²`)

/** A list of parts in words: how many of each kind, and their ids up to a few. */
function partsText(parts: readonly PartStages[]): string {
  if (parts.length === 0) return 'nothing'
  const kinds = (['wall', 'opening', 'room'] as const).map((kind) => [kind, parts.filter((p) => p.kind === kind).length] as const).filter(([, n]) => n > 0)
  const counted = kinds.map(([kind, n]) => `${n} ${kind}${n === 1 ? '' : 's'}`).join(', ')
  const shown = parts.slice(0, 8).map((p) => p.id).join(', ')
  return `${counted} (${shown}${parts.length > 8 ? `, and ${parts.length - 8} more` : ''})`
}

/** The stage table: what each stage does and the area after it. */
function stagesAnswer(plan: FloorPlan, stages: readonly Stage[], file: string | null, kept: StagesKept | null, lead: string[]): Answer {
  if (stages.length === 0) {
    return { text: [...lead, 'The plan has no stages of work. Name them in order with grid_set_stages; until then its phases (existing, demolished, new) are one stage of work.'].join('\n'), data: { file, kept, before: { net: 0, grossInternal: null }, stages: [], temporary: [], unknown: [] } }
  }
  const { parts, unknown } = partStages(plan, stages)
  const areasOf = (one: FloorPlan): { net: number; grossInternal: number | null } => {
    const areas = planAreas(surveyPlan(one))
    return { net: round(areas.net)!, grossInternal: round(areas.grossInternal) }
  }
  const before = areasOf(planAsItStands(planAtStage(plan, stages, 1), 'before'))
  const lines = [...lead, `Before the work: net ${m2(before.net)}, gross internal ${m2(before.grossInternal)}.`]
  const rows = stages.map((stage, i) => {
    const work = stageWork(parts, i + 1)
    const after = areasOf(planAsItStands(planAtStage(plan, stages, i + 1), 'after'))
    const days = stageDays(stage)
    lines.push(`${i + 1}. ${stage.id} ${JSON.stringify(stage.name)}${days === null ? '' : ` (${days})`}: builds ${partsText(work.builds)}; takes out ${partsText(work.removes)}${work.temporary.length === 0 ? '' : `; builds and takes out ${partsText(work.temporary)}`}. After it: net ${m2(after.net)}, gross internal ${m2(after.grossInternal)}.`)
    const ids = (list: readonly PartStages[]): string[] => list.map((p) => p.id)
    return { number: i + 1, id: stage.id, name: stage.name, start: stage.start ?? null, end: stage.end ?? null, builds: ids(work.builds), removes: ids(work.removes), temporary: ids(work.temporary), ...after }
  })
  const temporary = parts.filter(temporaryOverTheWork).map((p) => p.id)
  if (temporary.length > 0) lines.push(`Temporary over the work (built by one stage, taken out by the same or a later one): ${temporary.slice(0, 20).join(', ')}${temporary.length > 20 ? `, and ${temporary.length - 20} more` : ''}.`)
  if (unknown.length > 0) lines.push(`The stages name parts the plan does not have: ${unknown.slice(0, 20).join(', ')}. Take them out with grid_set_stages clear.`)
  lines.push('A part no stage names keeps its phase: existing stands throughout, demolished is taken out and new is built in the first stage. Read one stage with stage on grid_areas, grid_describe, grid_view, grid_find and grid_schedule, and compare its work with grid_diff stage. Areas in square metres.')
  return { text: lines.join('\n'), data: { file, kept, before, stages: rows, temporary, unknown } }
}

/** The plan and its stages, wherever they are kept; a stage file that can't be read refused. */
function readStagesRefused(context: ToolContext, plan: unknown): { project: ReturnType<typeof readPlan>['project']; file: string; loaded: ReturnType<typeof readPlan>['loaded']; stages: Stage[]; kept: StagesKept | null } {
  const { project, file, loaded } = readPlan(context, plan)
  try {
    const read = keptStages(project, file, loaded.plan)
    return { project, file, loaded, stages: read?.stages ?? [], kept: read?.kept ?? null }
  } catch (error) {
    if (error instanceof StagesRefused) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/** The file the stages are read from, from the project folder. */
function keptIn(project: ReturnType<typeof readPlan>['project'], file: string, kept: StagesKept | null): string | null {
  if (kept === null) return null
  return project.relative(project.resolve(kept === 'plan' ? file : stagesFileOf(file)))
}

/** The stages as the plan file holds them (C39): a part list left out when empty, as the schema allows. */
function statedStages(stages: readonly Stage[]): Record<string, unknown>[] {
  return stages.map((s) => ({
    id: s.id,
    name: s.name,
    ...(s.start === undefined ? {} : { start: s.start }),
    ...(s.end === undefined ? {} : { end: s.end }),
    ...(s.builds.length === 0 ? {} : { builds: [...s.builds] }),
    ...(s.removes.length === 0 ? {} : { removes: [...s.removes] }),
  }))
}

export const stagesTool: GridTool = {
  name: 'grid_stages',
  title: 'The stages of the work',
  hint: 'read',
  description:
    'Use this when the work is done in stages and you need what each stage does or the building\'s area stage by stage: "what does phase 2 build", "the area after each stage", "which parts are temporary". '
    + 'It reads the plan\'s stages (grid_set_stages) and lists them in order, each with its days, the walls, openings and rooms it builds and takes out, what it builds and takes out again, and the net and gross internal area after it, with the area before the work first. A part no stage names keeps its phase as the first stage\'s work. '
    + 'Do not use to read one stage\'s building (stage on grid_areas, grid_describe or grid_view), to compare its work (grid_diff stage) or to set the stages (grid_set_stages). Areas are in square metres.',
  args: { plan: PLAN_ARG },
  outputSchema: STAGES_OUTPUT,
  run(args, context) {
    const { project, file, loaded, stages, kept } = readStagesRefused(context, args['plan'])
    try {
      return stagesAnswer(loaded.plan, stages, keptIn(project, file, kept), kept, [])
    } catch (error) {
      if (error instanceof StagesRefused) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}

export const setStagesTool: GridTool = {
  name: 'grid_set_stages',
  title: 'Set the stages of the work',
  hint: 'change-plan',
  description:
    'Use this when the work is done in named stages, one after another: "phase 1 is the kitchen, phase 2 the loft", "the temporary partition comes out in stage 3", "a campus built in three stages". '
    + 'stages names them in order, with their start and end days when known; it replaces the list, and a stage that keeps its id keeps its parts. stage then names the one that builds the parts in builds and takes out the parts in removes (walls, doors, windows and rooms by id); clear takes parts out of every stage. A part no stage names keeps its phase: existing stands throughout, demolished is taken out and new is built in the first stage, so make the first stage\'s edits as the plan\'s work and name only the later stages\' parts here. A door or window goes with its wall. A part built in one stage and taken out in a later one is temporary. '
    + 'It writes the stages into the plan (its stages), a change kept in the plan\'s history as every change is, and answers the stage table as grid_stages does; stages an older Grid kept beside the plan (plan.stages.json) are moved in and that file removed. A part taken out before it is built, or an id the plan does not have, is refused with nothing written. '
    + 'Do not use to mark parts existing, demolished or new for one round of work (grid_set_phase), or to change the building (the edit tools: draw the later stages\' parts first, then name them here). Areas are in square metres.',
  args: {
    plan: PLAN_ARG,
    stages: {
      type: 'object',
      description: 'The stages in the order the work is done, each {"id", "name"} with "start" and "end" days (YYYY-MM-DD) when known. Replaces the list; a stage left out is dropped with its parts. The list as kept when left out.',
      examples: [[{ id: 'phase-1', name: 'Kitchen and dining', start: '2027-03-01', end: '2027-05-31' }, { id: 'phase-2', name: 'Loft', start: '2027-06-01' }]],
      schema: { type: 'array', items: STAGE_ENTRY_SCHEMA, minItems: 1, maxItems: STAGES_MAX },
      read: (value) => readStageList(value),
    },
    stage: { type: 'string', maxLength: 80, description: 'The stage builds and removes put parts under, by id, name or number from 1. Needed with builds or removes.', examples: ['phase-2'] },
    builds: IDS('Walls, doors, windows and rooms, by id, the stage builds.', [['w-loft-1', 'loft']]),
    removes: IDS('Walls, doors, windows and rooms, by id, the stage takes out.', [['w-temp']]),
    clear: IDS('Parts, by id, to take out of every stage\'s lists, so they keep their phase again.', [['w-temp']]),
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT as { properties: Record<string, unknown> }).properties, ...(STAGES_OUTPUT as { properties: Record<string, unknown> }).properties, moved: D(NULLABLE_STRING, 'The stage file an older Grid kept beside the plan, moved into the plan and removed, from the project folder; null when there was none.') } },
  run(args, context) {
    const { project, file, loaded, stages: kept } = readStagesRefused(context, args['plan'])
    const asked = args['stages'] as ReturnType<typeof readStageList> | undefined
    const builds = (args['builds'] as string[] | undefined) ?? []
    const removes = (args['removes'] as string[] | undefined) ?? []
    const clear = new Set((args['clear'] as string[] | undefined) ?? [])
    if (asked === undefined && args['stage'] === undefined && clear.size === 0) throw new ToolRefusal('Pass stages to name the stages in order, stage with builds or removes to file parts under one, or clear.')
    if ((builds.length > 0 || removes.length > 0) && args['stage'] === undefined) throw new ToolRefusal('Pass stage: the stage that builds the parts in builds and takes out those in removes.')
    if (args['stage'] !== undefined && builds.length === 0 && removes.length === 0) throw new ToolRefusal('stage names where builds and removes go: pass builds or removes with it.')
    // The plan's own parts: an id it does not have is refused, with the nearest one.
    const plan = loaded.plan
    const known = [...new Set([...plan.walls, ...plan.openings, ...plan.rooms].map((p) => p.id))]
    const knownSet = new Set(known)
    for (const id of [...builds, ...removes]) if (!knownSet.has(id)) throw new ToolRefusal(`The plan has no wall, opening or room ${JSON.stringify(id)}.${nearestIdText(id, known)} Nothing was written.`)
    // The list: the stages asked for, each keeping the parts it had under its id.
    let stages: Stage[] = asked === undefined ? kept.map((s) => ({ ...s })) : asked.map((s) => ({ ...s, builds: kept.find((k) => k.id === s.id)?.builds ?? [], removes: kept.find((k) => k.id === s.id)?.removes ?? [] }))
    const without = (ids: readonly string[], drop: ReadonlySet<string>): string[] => ids.filter((id) => !drop.has(id))
    if (clear.size > 0) stages = stages.map((s) => ({ ...s, builds: without(s.builds, clear), removes: without(s.removes, clear) }))
    if (args['stage'] !== undefined) {
      if (stages.length === 0) throw new ToolRefusal('The plan has no stages yet: pass stages to name them in order first. Nothing was written.')
      let k: number
      try {
        k = stageAsked(stages, args['stage'] as string)
      } catch (error) {
        if (error instanceof StagesRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
        throw error
      }
      // A part is built once and taken out once: naming it again moves it to this stage.
      const built = new Set(builds)
      const removed = new Set(removes)
      stages = stages.map((s, i) => ({
        ...s,
        builds: i === k - 1 ? [...new Set([...without(s.builds, built), ...builds])] : without(s.builds, built),
        removes: i === k - 1 ? [...new Set([...without(s.removes, removed), ...removes])] : without(s.removes, removed),
      }))
    }
    const problem = stagesProblem(stages)
    if (problem !== null) throw new ToolRefusal(`The stages can't be kept: ${problem}. Nothing was written.`)
    let answer: Answer
    try {
      // Read against the plan before anything is written: a part taken out before it is built is refused.
      answer = stagesAnswer(plan, stages, null, 'plan', [])
    } catch (error) {
      if (error instanceof StagesRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
      throw error
    }
    // C39: the stages written into the plan, as a change of it; nothing else in the plan changes.
    const said = `Kept ${stages.length} stage${stages.length === 1 ? '' : 's'} of the work in the plan.`
    const made = writeChange(context, args, () => ({ ...emptyPatch([said]), plan: { stages: statedStages(stages) } }))
    // CMD-82's stage file beside the plan is read no more once the plan holds the stages: it is removed.
    const beside = stagesFileOf(file)
    let moved: string | null = null
    if (project.exists(beside)) {
      moved = project.relative(project.resolve(beside))
      try {
        project.removeFile(beside)
      } catch (error) {
        throw new ToolRefusal(`The stages are in the plan, but ${moved} beside it could not be removed: ${String((error as Error).message).replace(/\s+/g, ' ')}. Remove it; the plan's stages are read first.`, { cause: error })
      }
    }
    const written = made.data['written'] as string
    const lines = [made.text, ...(moved === null ? [] : [`Moved the stages from ${moved} into the plan and removed that file.`]), answer.text]
    return { text: lines.join('\n'), data: { ...made.data, ...answer.data, file: written, kept: 'plan', written, moved } }
  },
}

export const STAGES_TOOLS: readonly GridTool[] = [stagesTool, setStagesTool]
