/**
 * CMD-90: every size of a design written in one call, and the design's types and parts given to
 * each, so one change to a type reaches every size.
 *
 * Each size is its text with its figures put in, written by the one writer of rooms text
 * (`writeRoomsIntoProject`), so every size gets that writer's checks and answer. Every size is
 * first tried without writing (its dry run), so a size whose text fails stops the call before any
 * size is written. Then the design's types go into the file and each part named in `parts` takes
 * its type outright: a door or window takes the type's size, its own values for what the type
 * states taken out, as `grid_change_type` does with parts (its near edge stays where the text put
 * it); a wall keeps the thickness and height the text's walls lines give it, and leaves to its
 * type only what is the same. A part that takes a type by the types' `defaults` is read as any
 * plan reads it: what it states itself wins.
 *
 * Safety: a size's plan changed since the design last wrote it, or a plan already at its file
 * that the design never wrote, is refused before anything is written unless `replace` is given,
 * and named. Each size written is one entry in its own change log, so `grid_undo` on it puts back
 * the plan it replaced. The plans before the call and after it give the take-off's difference.
 */
import { ownParts, stampFor } from '@ongrid/floorplan/rooms'
import type { FloorPlan, PartTypes } from '@ongrid/floorplan/types/floorplan'
import { loadPlan, PlanRefused } from '../command/plan'
import { PLAN_FILE_MAX_BYTES } from '../command/planText'
import { RoomsRefused, writeRoomsIntoProject } from '../command/write'
import { readRevision, withPlanLock } from '../edit/revision'
import { quoted, type Project } from '../fs/projectFiles'
import { recordChange } from '../versions/history'
import {
  checkFigures,
  isDesignFile,
  mergeTypes,
  readDesign,
  readParts,
  readSizes,
  SIZES_SUFFIX,
  SizesRefused,
  textForSize,
  writeDesign,
  type Size,
  type SizesDesign,
} from './design'
import { sizesTable, tableDifference, type RowChange, type SizesTable } from './table'

/** What a call to write the sizes gives: any of it left out is the design's own. */
export interface SizesCall {
  readonly rooms?: string
  readonly sizes?: unknown
  readonly types?: unknown
  /** Part ids to type ids; a null takes the part's type away. */
  readonly parts?: unknown
  readonly replace?: boolean
  /** Who writes: the tool and the way it was called, for each size's change log. */
  readonly tool: string
  readonly via: string
}

export interface SizeDone {
  readonly size: string
  readonly file: string
  readonly rooms: number
  readonly floors: number
  /** What `grid check` lists for the size, before and after. */
  readonly toLookAt: { readonly before: number; readonly after: number }
  /** The parts that took their type outright, and the values each gave up for the type's. */
  readonly typed: readonly string[]
}

export interface SizesDone {
  readonly design: string
  readonly made: boolean
  /** What changed in the design's types and parts. */
  readonly said: readonly string[]
  readonly written: readonly SizeDone[]
  readonly table: SizesTable
  /** The difference from the plans as they were before the call; null when none was there. */
  readonly difference: readonly RowChange[] | null
}

/** A size's state against the design: as it wrote it, changed since, never written, or gone. */
export type SizeState = 'as written' | 'changed since written' | 'not written by the design' | 'not there'

/** A size's plan against the revision the design last wrote. */
export function sizeState(project: Project, design: SizesDesign, size: Size): SizeState {
  const now = project.exists(size.file) ? readRevision(project, size.file) : null
  if (now === null) return 'not there'
  const wrote = design.written?.[size.name]
  if (wrote === undefined) return 'not written by the design'
  return wrote === now.revision ? 'as written' : 'changed since written'
}

/** The plans of the sizes that are there now, read for the table; a plan that cannot be read is left out. */
export function plansOfSizes(project: Project, sizes: readonly Size[]): { readonly label: string; readonly plan: FloorPlan }[] {
  const out: { label: string; plan: FloorPlan }[] = []
  for (const size of sizes) {
    if (!project.exists(size.file)) continue
    try {
      out.push({ label: size.name, plan: loadPlan(project, size.file).plan })
    } catch (error) {
      if (!(error instanceof PlanRefused)) throw error
    }
  }
  return out
}

const OPENING_VALUES = ['width', 'height', 'sill', 'kind', 'opens'] as const
const WALL_VALUES = ['thickness', 'height'] as const

/** The part ids each list of the plan holds, to check `parts` against. */
function partLists(plan: FloorPlan): { walls: Set<string>; doors: Set<string>; windows: Set<string> } {
  return {
    walls: new Set(plan.walls.filter((w) => w.virtual !== true).map((w) => w.id)),
    doors: new Set(plan.openings.filter((o) => o.type === 'door').map((o) => o.id)),
    windows: new Set(plan.openings.filter((o) => o.type === 'window').map((o) => o.id)),
  }
}

/** Refuses a part the sizes do not hold, or one given a type of another list. */
function checkParts(parts: Readonly<Record<string, string>>, types: PartTypes | undefined, plans: readonly { readonly size: string; readonly plan: FloorPlan }[]): void {
  const listOf = (type: string): 'walls' | 'doors' | 'windows' => ((types?.walls ?? []).some((t) => t.id === type) ? 'walls' : (types?.doors ?? []).some((t) => t.id === type) ? 'doors' : 'windows')
  for (const [part, type] of Object.entries(parts)) {
    const list = listOf(type)
    const missing = plans.filter((p) => !partLists(p.plan)[list].has(part)).map((p) => p.size)
    if (missing.length === 0) continue
    const anywhere = plans.some((p) => Object.values(partLists(p.plan)).some((ids) => ids.has(part)))
    if (anywhere && missing.length === plans.length) throw new SizesRefused(`parts: ${quoted(part)} is not a ${list.slice(0, -1)}, so it takes no ${list.slice(0, -1)} type ${quoted(type)}. Nothing was written.`)
    throw new SizesRefused(`parts: ${missing.length === plans.length ? 'no size has' : `size${missing.length === 1 ? '' : 's'} ${missing.map(quoted).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no`} ${list.slice(0, -1)} ${quoted(part)}. Nothing was written.`)
  }
}

/**
 * The size's file with the design's types and its parts' types: the types block set (or taken
 * out when the design has none), every part's type set from `parts` alone, and the file stamped
 * again as Grid's own writing. Returns what each part gave up for its type.
 */
function giveTypes(project: Project, file: string, text: string, types: PartTypes | undefined, parts: Readonly<Record<string, string>>): string[] {
  const raw = JSON.parse(project.readText(file, PLAN_FILE_MAX_BYTES).text) as Record<string, unknown>
  if (types === undefined) delete raw['types']
  else raw['types'] = types
  const typed: string[] = []
  const byId = <T extends { readonly id: string }>(list: readonly T[] | undefined, id: string): T | undefined => list?.find((t) => t.id === id)
  const walls = Array.isArray(raw['walls']) ? (raw['walls'] as Record<string, unknown>[]) : []
  for (const wall of walls) {
    delete wall['wallType']
    const id = parts[wall['id'] as string]
    const type = id === undefined ? undefined : byId(types?.walls, id)
    if (type === undefined || wall['virtual'] === true) continue
    wall['wallType'] = type.id
    // The text's walls lines place the rooms: a wall keeps its thickness and height, and leaves to the type what is the same.
    for (const field of WALL_VALUES) if (wall[field] !== undefined && wall[field] === type[field]) delete wall[field]
  }
  const openings = Array.isArray(raw['openings']) ? (raw['openings'] as Record<string, unknown>[]) : []
  for (const opening of openings) {
    delete opening['doorType']
    delete opening['windowType']
    const id = parts[opening['id'] as string]
    if (id === undefined) continue
    const door = opening['type'] === 'door'
    const type: Readonly<Record<string, unknown>> | undefined = door ? byId(types?.doors, id) : opening['type'] === 'window' ? byId(types?.windows, id) : undefined
    if (type === undefined) continue
    opening[door ? 'doorType' : 'windowType'] = id
    const gave = OPENING_VALUES.filter((field) => type[field] !== undefined && opening[field] !== undefined)
    for (const field of gave) delete opening[field]
    if (gave.length > 0) typed.push(`${quoted(opening['id'] as string)} its ${gave.join(' and ')}`)
  }
  project.writeFile(file, `${JSON.stringify(raw, null, 2)}\n`)
  // Stamped again from the plan as read now, so the plan reads as Grid wrote it. The text is kept
  // only when no part gave up a value: the text's sizes are no longer the plan's where one did.
  const loaded = loadPlan(project, file, { whole: true })
  const own = loaded.base === undefined ? loaded.plan : ownParts(loaded.plan, loaded.base)
  raw['written'] = stampFor(own, typed.length === 0 ? text : undefined)
  project.writeFile(file, `${JSON.stringify(raw, null, 2)}\n`)
  return typed
}

/** Writes every size of the design, after the design is changed as the call says. */
export function writeSizes(project: Project, designFile: string, call: SizesCall): SizesDone {
  if (!isDesignFile(designFile)) throw new SizesRefused(`design must name a file ending in ${SIZES_SUFFIX}, such as cabin${SIZES_SUFFIX}: got ${quoted(designFile)}.`)
  const kept = readDesign(project, designFile)
  if (kept === null && (call.rooms === undefined || call.sizes === undefined)) throw new SizesRefused(`${quoted(designFile)} holds no design yet: give rooms (the text, with $name for each figure that changes) and sizes. Nothing was written.`)
  const rooms = call.rooms ?? kept!.rooms
  const sizes = call.sizes === undefined ? kept!.sizes : readSizes(call.sizes, designFile)
  const said: string[] = []
  let types = kept?.types
  if (call.types !== undefined) {
    const merged = mergeTypes(types, call.types)
    types = merged.types
    said.push(...merged.said)
  }
  let parts: Record<string, string> = { ...(kept?.parts ?? {}) }
  if (call.parts !== undefined) {
    if (typeof call.parts !== 'object' || call.parts === null || Array.isArray(call.parts)) throw new SizesRefused('parts is an object of part ids to type ids, such as { "w1": "W-120" }; null takes a part\'s type away.')
    for (const [part, type] of Object.entries(call.parts as Record<string, unknown>)) {
      if (type === null) {
        if (Object.hasOwn(parts, part)) said.push(`${quoted(part)} takes no type of the design's now`)
        delete parts[part]
      } else {
        if (parts[part] !== type) said.push(`${quoted(part)} takes type ${quoted(String(type))}`)
        parts[part] = type as string
      }
    }
  }
  parts = readParts(parts, types)
  checkFigures(rooms, sizes)
  for (const size of sizes) {
    if (project.resolve(size.file) === project.resolve(designFile)) throw new SizesRefused(`Size ${quoted(size.name)} would be written over the design itself. Nothing was written.`)
  }

  // Never over a change made since the design wrote a size, unless asked.
  if (call.replace !== true && kept !== null) {
    const changed = kept.sizes.filter((size) => sizes.some((s) => s.name === size.name && s.file === size.file)).map((size) => [size, sizeState(project, kept, size)] as const).filter(([, state]) => state === 'changed since written' || state === 'not written by the design')
    if (changed.length > 0) throw new SizesRefused(`${changed.map(([size, state]) => `${quoted(size.file)} (size ${quoted(size.name)}) was ${state === 'changed since written' ? 'changed since the design last wrote it' : 'not written by the design'}`).join('; ')}, and writing the sizes again would lose that. Nothing was written. Make the change in the design instead, or pass replace=true to write over it (grid_undo on that plan puts it back).`)
  }
  const fresh = sizes.filter((size) => (kept === null || !kept.sizes.some((s) => s.name === size.name && s.file === size.file)) && project.exists(size.file))
  if (call.replace !== true && fresh.length > 0) throw new SizesRefused(`${fresh.map((size) => quoted(size.file)).join(', ')} ${fresh.length === 1 ? 'holds a plan' : 'hold plans'} the design did not write. Nothing was written. Name another file for the size, or pass replace=true to write over ${fresh.length === 1 ? 'it' : 'them'}.`)

  // Every size tried first, so one that fails stops the call before any is written.
  const texts = new Map(sizes.map((size) => [size.name, textForSize(rooms, size)] as const))
  const tried: { size: string; plan: FloorPlan }[] = []
  for (const size of sizes) {
    try {
      tried.push({ size: size.name, plan: writeRoomsIntoProject(project, texts.get(size.name)!, size.file, { replace: true, dryRun: true }).plan })
    } catch (error) {
      if (error instanceof RoomsRefused) throw new SizesRefused(`Size ${quoted(size.name)}: ${error.message} No size was written.`, { cause: error })
      throw error
    }
  }
  checkParts(parts, types, tried)

  const before = plansOfSizes(project, sizes)
  const written: SizeDone[] = []
  const revisions: Record<string, string> = {}
  for (const size of sizes) {
    written.push(
      withPlanLock(project, size.file, () => {
        const was = readRevision(project, size.file)
        const done = writeRoomsIntoProject(project, texts.get(size.name)!, size.file, { replace: true })
        const typed = giveTypes(project, size.file, texts.get(size.name)!, types, parts)
        recordChange(project, size.file, was, { tool: call.tool, via: call.via })
        revisions[size.name] = readRevision(project, size.file)!.revision
        return { size: size.name, file: done.written, rooms: done.plan.rooms.length, floors: Math.max(1, done.plan.floors?.length ?? 0), toLookAt: done.toLookAt, typed }
      })
    )
  }
  const design: SizesDesign = {
    version: 1,
    rooms,
    sizes,
    ...(types === undefined ? {} : { types }),
    ...(Object.keys(parts).length === 0 ? {} : { parts }),
    written: revisions,
  }
  const designWritten = writeDesign(project, designFile, design)
  const table = sizesTable(plansOfSizes(project, sizes))
  return {
    design: designWritten,
    made: kept === null,
    said,
    written,
    table,
    difference: before.length === 0 ? null : tableDifference(sizesTable(before), table),
  }
}
