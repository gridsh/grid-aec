/**
 * CMD-138: the stages are the plan's own `stages` now (C39, `read.ts`); this file is read only for
 * a plan that has none, until `grid_set_stages` moves its stages into the plan; the file is left in
 * place and no longer read.
 *
 * CMD-82: the stages of the work, kept beside the plan in a file of their own,
 * `<plan>.stages.json` (`plan.stages.json` beside `plan.json`), as the markers and the brief are
 * kept, read and written only through `fs/projectFiles.ts` and its atomic writer. Writing it
 * never changes the plan file, its change log or a version Grid keeps (CMD-44).
 *
 * The file: `{ "version": "1", "stages": [ { "id", "name", "start"?, "end"?, "builds": [ids],
 * "removes": [ids] } ] }`, the stages in the order the work is done (`model.ts` reads them).
 */
import path from 'path'
import { ID_PATTERN } from '@ongrid/floorplan/types/floorplan'
import { PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { ID_MAX } from '../command/planText'
import { StagesRefused, type Stage } from './model'

/** The most stages a plan keeps, and the most parts one stage names. */
export const STAGES_MAX = 50
export const STAGE_PARTS_MAX = 5000
/** The longest stage name. */
export const STAGE_NAME_MAX = 80
/** The largest stage file Grid reads. */
export const STAGES_FILE_MAX_BYTES = 4 * 1024 * 1024

const STAGES_SUFFIX = '.stages.json'
const DAY = /^\d{4}-\d{2}-\d{2}$/
const ID = new RegExp(ID_PATTERN)

/** The stage file of a plan file: beside it, its name without `.json` and `.stages.json` after. */
export function stagesFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${STAGES_SUFFIX}`)
}

/** Whether a day is written `YYYY-MM-DD` and is one. */
export function isDay(text: string): boolean {
  if (!DAY.test(text)) return false
  const at = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text
}

/** Why a stage is not one Grid keeps; null when it is. */
export function stageProblem(stage: Stage, where: string): string | null {
  if (typeof stage.id !== 'string' || stage.id.length === 0 || stage.id.length > ID_MAX || !ID.test(stage.id)) return `${where} has no id Grid reads: letters, digits, dots, dashes or underscores, up to ${ID_MAX}`
  if (typeof stage.name !== 'string' || stage.name.trim().length === 0 || stage.name.length > STAGE_NAME_MAX || /[\u0000-\u001f\u007f]/.test(stage.name)) return `stage ${stage.id} has no name of 1 to ${STAGE_NAME_MAX} characters on one line`
  for (const day of ['start', 'end'] as const) {
    const value = stage[day]
    if (value !== undefined && (typeof value !== 'string' || !isDay(value))) return `stage ${stage.id}'s ${day} is not a day written YYYY-MM-DD`
  }
  if (stage.start !== undefined && stage.end !== undefined && stage.end < stage.start) return `stage ${stage.id} ends (${stage.end}) before it starts (${stage.start})`
  for (const list of ['builds', 'removes'] as const) {
    const ids = stage[list]
    if (!Array.isArray(ids) || ids.length > STAGE_PARTS_MAX || ids.some((id) => typeof id !== 'string' || id.length === 0 || id.length > ID_MAX || !ID.test(id))) return `stage ${stage.id}'s ${list} is not a list of up to ${STAGE_PARTS_MAX} ids`
  }
  return null
}

/** Why a list of stages is not one Grid keeps; null when it is. */
export function stagesProblem(stages: readonly Stage[]): string | null {
  if (stages.length > STAGES_MAX) return `it has more than ${STAGES_MAX} stages`
  const ids = new Set<string>()
  for (const [i, stage] of stages.entries()) {
    const problem = stageProblem(stage, `stage ${i + 1}`)
    if (problem !== null) return problem
    if (ids.has(stage.id)) return `it names stage ${stage.id} twice`
    ids.add(stage.id)
  }
  return null
}

function parseStages(raw: unknown, shown: string): Stage[] {
  const bad = (why: string): StagesRefused => new StagesRefused(`${shown} is not a stage file: ${why}. Remove it, or set the stages again with grid_set_stages.`)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw bad('it is not a JSON object')
  const file = raw as Record<string, unknown>
  if (file['version'] !== '1') throw bad('its version is not "1"')
  if (!Array.isArray(file['stages'])) throw bad('it has no list of stages')
  const stages: Stage[] = []
  for (const item of file['stages'] as unknown[]) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw bad('a stage is not an object')
    const s = item as Record<string, unknown>
    stages.push({
      id: s['id'] as string,
      name: s['name'] as string,
      ...(s['start'] === undefined ? {} : { start: s['start'] as string }),
      ...(s['end'] === undefined ? {} : { end: s['end'] as string }),
      builds: (s['builds'] ?? []) as string[],
      removes: (s['removes'] ?? []) as string[],
    })
  }
  const problem = stagesProblem(stages)
  if (problem !== null) throw bad(problem)
  return stages
}

/** The stages kept beside the plan file, in order; null when there is no stage file. */
export function readStages(project: Project, planFile: string): { readonly stages: Stage[]; readonly text: string } | null {
  const file = stagesFileOf(planFile)
  const shown = path.basename(file)
  let text: string
  try {
    text = project.readText(file, STAGES_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    if (error instanceof TextNotDecoded) throw new StagesRefused(`${shown} can't be read: ${error.message.replace(/\s+/g, ' ')}`)
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return null
    if (code === 'EISDIR') throw new StagesRefused(`${shown} is a folder, not a stage file.`)
    if (code === 'EFBIG') throw new StagesRefused(`${shown} is larger than ${STAGES_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a stage file.`)
    if (code === 'EACCES' || code === 'EPERM') throw new StagesRefused(`${shown} can't be read: permission denied.`)
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new StagesRefused(`${shown} is not JSON. Remove it, or set the stages again with grid_set_stages.`)
  }
  return { stages: parseStages(raw, shown), text }
}

/** The stage file written beside the plan file; its path relative to the project folder. */
export function writeStages(project: Project, planFile: string, stages: readonly Stage[]): string {
  const problem = stagesProblem(stages)
  if (problem !== null) throw new StagesRefused(`The stages can't be kept: ${problem}.`)
  const kept = stages.map((s) => ({ id: s.id, name: s.name, ...(s.start === undefined ? {} : { start: s.start }), ...(s.end === undefined ? {} : { end: s.end }), builds: [...s.builds], removes: [...s.removes] }))
  const real = project.writeFile(stagesFileOf(planFile), `${JSON.stringify({ version: '1', stages: kept }, null, 2)}\n`)
  return project.relative(real)
}
