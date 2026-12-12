/**
 * CMD-73: Grid as a library, imported and called in memory: `import { compileRooms } from 'grid-aec'`.
 * No process to start, no project folder, no file read or written, and nothing runs on import.
 * `npm run build` bundles this file into `dist/index.mjs` and writes its types, `dist/index.d.ts`,
 * which need nothing else installed (`declarations.mjs`).
 *
 * Every function takes a plan as its file holds it (an object), as Grid read it, or as JSON text,
 * and never changes it. A refusal is returned, never thrown: `{ ok: false, error }`, `error` the
 * record the tool server gives in `structuredContent.error` (docs/result-contract.md). A fault
 * inside Grid is thrown, as a bug. A change gives back the plan to keep, `file`, a new object.
 *
 * The names are the tool server's, in the words of code: `compileRooms` is `grid_write_rooms`
 * on a new plan, `checkPlan` is `grid_check`, `planAreas` is `grid_areas`, `planToSvg` is `grid draw`'s SVG.
 */
import { GRID_VERSION } from '../gridVersion'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compileRoomsText, everyProblem, keptTypes, languageOfText, problemLines, stampFor, writtenSite } from '@ongrid/floorplan/rooms'
import { FloorPlanSchema, statedItem, statedOpening, statedWall } from '@ongrid/floorplan/types/floorplan'
import { planJsonSchema as schemaOfPlan } from '@ongrid/floorplan/types/planSchema'
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import { planFloors } from '@ongrid/floorplan/geometry'
import { wallTags as tagsOfPlan, type WallTag } from '@ongrid/floorplan/geometry/wallTags'
import { settingOut as settingOutOf, type SettingOut, type SettingOutOptions } from '@ongrid/floorplan/geometry/settingOut'
import type { Language } from '@ongrid/floorplan/messages'
import { inspectPlan, type GridResult } from '@ongrid/rules'
import { fileLookOf, pictureToSvg, planPicture } from '@ongrid/viewer/src/picture'
import { planTextProblem } from '../command/planText'
import { planAreas as areasOfSurvey, type PlanAreas } from '../quantities/areas'
import { checkAreaOptions } from '../quantities/areaOptions'
import { surveyPlan } from '../quantities/survey'
import { keyFigures as keyFiguresOf, type KeyFigures } from '../quantities/keyFigures'
import { wallTakeoff as takeoffByWall, type WallTakeoff } from '../quantities/takeoff'
import { ciLines, findingData, runCi } from '../ci/run'
import { ciSetInMemory } from '../ci/read'
import { drawnChanges, type DrawnBox, type DrawnChanges } from '../sheet/set/revisions'
import { drawPart as drawPartOf, PartRefused, type Part, type PartRequest } from '../sheet/parts'
import { ToolRefusal } from '../mcp/toolkit'
import { addOpening as addOpeningPatch, type AddOpeningRequest } from '../edit/addOpening'
import { addRoom as addRoomPatch, type AddRoomRequest } from '../edit/addRoom'
import { changeOpening as changeOpeningPatch, moveRoomSide as moveRoomSidePatch, type OpeningChangeRequest } from '../edit/edits'
import { onlyThisRoom } from '../edit/jog'
import { addItem as addItemPatch, type AddItemRequest } from '../edit/items'
import { planLibrary } from '@ongrid/floorplan/library'
import { mergeRooms as mergeRoomsPatch, type MergeRequest } from '../edit/merge'
import { moveParts as movePartsPatch, type MoveRequest } from '../edit/move'
import { renameRoom as renameRoomPatch } from '../edit/rename'
import { setFields as setFieldsPatch, type SetRequest } from '../edit/set'
import { splitRoom as splitRoomPatch, type SplitRequest } from '../edit/split'
import { changeInMemory, type ChangeOptions, type Changed } from './change'
import { partNamed, readInMemory, refused, type PlanFile, type PlanInput, type Refused } from './read'

export type { Changed, ChangeOptions, FloorPlan, GridResult, PlanAreas, PlanFile, PlanInput, Refused, SettingOut, SettingOutOptions, WallTag, WallTakeoff }
export type { RefusalRecord } from '../refusal/record'
export type { DrawnBox, DrawnChanges }
export type { FigureWord, KeyFigure, KeyFigureKind, KeyFigures } from '../quantities/keyFigures'
// VEW-110: the plan as one page to embed, its drawings and its 3D model with the preview's picking.
export { planViewer, type PlanViewerOptions } from './viewer'
// SHT-82: an agent's own SVG pages made into one PDF, with what is on each page.
export { composeSetPdf, type ComposedSet, type ComposeOptions, type ComposePageInput, type SetParts } from '../sheet/compose/composeSet'
export type { PageParts, PlacedPart, PlacedText } from '../sheet/compose/sidecar'
export type { AddItemRequest, AddOpeningRequest, AddRoomRequest, MergeRequest, MoveRequest, OpeningChangeRequest, SetRequest, SplitRequest }
// CMD-147: every tool that reads or changes a plan, run in memory as the tool server runs it.
export { callTool, type CallOptions, type FilesBeside, type ToolAnswered, type ToolOptions } from './engine'
export { clientChanges, comparePlans, diffPlans, drawPlan, exportPlan, planSheet, type DrawPlanOptions, type Drawn, type FileMade } from './files'
// QAR-25: everything outside the parts named held to its place and size.
export { lockCheck, type LockCheckResult } from './lock'
// SHT-79: a drawing part's contract, for a page composed elsewhere.
export { anchorsFileOf, type ChainAsked, type DetailAnchors, type DetailPartRequest, type ElevationLayers, type ElevationPartRequest, type InteriorLayers, type InteriorPartRequest, type LayerAnchor, type LayeredLayers, type OpeningTypeAnchors, type OpeningTypeLayers, type OpeningTypePartRequest, type Part, type PartAnchors, type PartBox, type PartPoint, type PartRequest, type PlanAnchors, type PlanLayers, type PlanPartRequest, type RoofAnchors, type RoofLayers, type RoofPartRequest, type SectionLayers, type SectionPartRequest, type SettingOutAnchors, type SettingOutLayers, type SettingOutPartRequest, type SideAnchors, type SideChainAsked, type SiteAnchors, type SiteLayers, type SitePartRequest, type StructureAnchors, type StructureLayers, type StructurePartRequest, type TypeAnchors, type TypePartRequest } from '../sheet/parts'
export {
  addExtension, addRamp, addStair, addStorey, annotatePlan, changeNeighbour, changeRooms, changeSite, changeStair, changeType, changeWall, copyPlan, countPlan, describePlan,
  diffDrawing, drawFlow, exportFile, fillRoom, findInPlan, fitOnSite, furnishRooms, groupFlat, laySeats, linkParts, markAccessible, markSeen, markSource, markStart, markZone,
  measurePlan, mirrorPlan, moveItem, phaseFrom, placeBays, placeBuilding, placeFromLibrary, placeModules, placeTrace, planFields, planLots, planMap, planMarks, planSchedule,
  planSizes, planStages, planTakeoff, problemReport, rebuildWall, recordTaped, removeBuilding, removeItem, renameId, respaceRow, restoreVersion, reviewNotes,
  saveView, setBuilding, setBuildUps, setColours, setDatums, setDoorState, setFacts, setFinishes, setLevels, setLots, setPartyWall, setPhase, setPlan, setSite, setStages,
  shapeOutline, sheetFile, squareScan, startFitOut, startHomes, startWorks, stretchPlan, sweepRooms, tidyPlan, undoChange, viewPlan, writeBrief, writeBuilding, writeRooms,
  writeSizes, writeWords, zoneLines, type FolderCall, type PlanCall,
} from './tools'

/** A plan read: Grid's reading of it, frozen, with what the drawing check found. */
export interface PlanRead {
  readonly ok: true
  /** The plan as Grid reads it, every default filled in and its opening patterns expanded. */
  readonly plan: FloorPlan
  /** The drawing's problems and notes, as `grid_check` counts them under "problems in the drawing". */
  readonly issues: readonly { readonly code: string; readonly severity: string; readonly id: string; readonly message: string }[]
}

/** Reads a plan and gives Grid's reading of it, or the refusal `grid_check` would answer it with. */
export function readPlan(plan: PlanInput): PlanRead | Refused {
  try {
    const loaded = readInMemory(plan)
    return { ok: true, plan: loaded.plan, issues: loaded.issues.map((issue) => ({ code: issue.code, severity: issue.severity, id: issue.id, message: issue.message })) }
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/** Rooms text written as a new plan. */
export interface RoomsWritten {
  readonly ok: true
  /** The plan as its file would hold it: keep this one. */
  readonly file: PlanFile
  /** The plan as Grid reads it. Frozen. */
  readonly plan: FloorPlan
  /** What the text left open and Grid chose. */
  readonly guesses: readonly string[]
  /** What Grid wrote but would have the writer look at again, each with its line. */
  readonly warnings: readonly { readonly code: string; readonly line: number | null; readonly message: string }[]
}

/**
 * Writes rooms text as a new plan, as `grid_write_rooms` writes one into an empty file
 * (docs/rooms-first.md). A text with a problem is refused with its record (`rooms/syntax` and the
 * others), whose `line` is the text's line. A `base` line names a file, and is refused.
 */
export function compileRooms(text: string): RoomsWritten | Refused {
  try {
    if (typeof text !== 'string') throw new RangeError(`Rooms text is a string, not ${typeof text}.`)
    const spoken = languageOfText(text.normalize('NFC'))
    const result = compileRoomsText(spoken.text)
    if (result.plan === null) {
      const lines = problemLines(everyProblem(spoken.text, result))
      const first = result.problems[0]
      throw Object.assign(new RangeError(lines.join(' | ') || 'The rooms text could not be read.'), { code: first?.code ?? 'rooms/syntax', line: first?.line ?? null })
    }
    const problem = planTextProblem(result.plan as unknown as Record<string, unknown>)
    if (problem !== null) throw Object.assign(new RangeError(`${problem}.`), { code: 'rooms/text-limit' })
    const parsed = FloorPlanSchema.safeParse(result.plan)
    if (!parsed.success) throw Object.assign(new RangeError(parsed.error.issues[0]?.message ?? 'invalid'), { code: 'rooms/schema' })
    const plan = parsed.data
    if (plan.rooms.length === 0) throw Object.assign(new RangeError('The rooms text has no rooms.'), { code: 'rooms/empty' })
    if (plan.base !== undefined) throw Object.assign(new RangeError(`The base plan ${JSON.stringify(plan.base)} is a file, which the library does not read.`), { code: 'rooms/base' })
    // The plan file as `grid write` writes a new one: what the text states, and nothing more.
    const file: Record<string, unknown> = { version: '1', units: 'm' }
    for (const key of ['floors', 'building', 'display', 'flatTypes', 'flats', 'north', 'stairs', 'columns', 'grids', 'buildings', 'bays', 'ramps', 'annotations', 'sketch', 'buildUps'] as const) {
      if (plan[key] !== undefined) file[key] = plan[key]
    }
    if (plan.flats !== undefined) file['flatTypes'] = plan.flatTypes ?? []
    if (spoken.language !== null) file['display'] = { ...((file['display'] as Record<string, unknown> | undefined) ?? {}), language: spoken.language }
    file['walls'] = plan.walls.map(statedWall)
    file['rooms'] = plan.rooms
    file['openings'] = plan.openings.map(statedOpening)
    // The types the walls name (Grid's glazed wall type, for a `glazed` wall line), as `grid write` keeps them.
    const types = keptTypes(undefined, plan.types)
    if (types !== undefined) file['types'] = types
    if (plan.site !== undefined) file['site'] = writtenSite(undefined, plan.site)
    if (plan.items !== undefined) file['items'] = plan.items.map((item) => statedItem(item))
    if (result.name !== null && result.name !== '') file['name'] = result.name
    file['written'] = stampFor(plan, text.normalize('NFC'), GRID_VERSION)
    const copy = JSON.parse(JSON.stringify(file)) as PlanFile
    const read = readInMemory(copy)
    return {
      ok: true,
      file: copy,
      plan: read.plan,
      guesses: [...result.guesses],
      warnings: result.warnings.map((warning) => ({ code: warning.code, line: warning.line ?? null, message: warning.message })),
    }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
}

/** What `checkPlan` takes: the language of the record's words. */
export interface CheckPlanOptions {
  /** `en`, the default. Another language's words must be loaded first. */
  readonly language?: Language
  readonly decimal?: 'point' | 'comma'
}

/**
 * Checks a plan: the result record `grid_check` gives (docs/result-contract.md), with its
 * `count` and `lines`. Never refused: a plan that cannot be read gives a record with
 * `read: false` whose lines say why.
 */
export function checkPlan(plan: PlanInput, options: CheckPlanOptions = {}): GridResult {
  return inspectPlan(typeof plan === 'string' ? plan : JSON.parse(JSON.stringify(plan)), options)
}

/** What `planAreas` takes. */
export interface PlanAreasOptions {
  /** The floors to measure, by id; every floor when left out. */
  readonly floors?: readonly string[]
  /**
   * Leave out the floor with less than this clear height over it, under a roof or a sloping ceiling
   * the plan states: metres, 0.5 to 6. The answer's `areaOptions.excludeUnder` gives the net less it.
   * Your figure: Grid sets none. Off when left out.
   */
  readonly excludeUnder?: number
  /** Count outdoor space at this share of its floor, 0 to 1, beside the net (`areaOptions.outdoorFactor`). Your figure. Off when left out. */
  readonly outdoorFactor?: number
  /** Share the rooms in no flat out over the flats the plan lists, in proportion to their net area (`areaOptions.shareCommon`). Off when left out. */
  readonly shareCommon?: boolean
}

/** The plan's areas, as `grid_areas` gives them: per floor, per room, per flat and per use, each with its rule. */
export function planAreas(plan: PlanInput, options: PlanAreasOptions = {}): ({ readonly ok: true; readonly areas: PlanAreas }) | Refused {
  try {
    checkAreaOptions(options)
  } catch (error) {
    return refused(error, 'call/arguments')
  }
  try {
    const loaded = readInMemory(plan)
    return {
      ok: true,
      areas: deepFreeze(areasOfSurvey(surveyPlan(loaded.plan), {
        ...(options.floors === undefined ? {} : { floors: options.floors }),
        ...(options.excludeUnder === undefined ? {} : { excludeUnder: options.excludeUnder }),
        ...(options.outdoorFactor === undefined ? {} : { outdoorFactor: options.outdoorFactor }),
        ...(options.shareCommon === undefined ? {} : { shareCommon: options.shareCommon }),
      })),
    }
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/** What `planToSvg` takes. */
export interface PlanToSvgOptions {
  /** The floor's id; the ground floor when left out. */
  readonly floor?: string
  /** In pixels: 1200 wide when left out, the height following the plan's shape. */
  readonly width?: number
  readonly height?: number
  /** `working` (the default) or `technical`, black on white in pen weights for paper. */
  readonly look?: 'working' | 'technical'
  /** The technical look's scale, 1:N (50, 100 or 200). */
  readonly paperScale?: number
  /** Dimensions on the drawing; on when left out. */
  readonly showDimensions?: boolean
}

/** One floor of the plan drawn as SVG text, as `grid draw` writes it: on light paper. */
export function planToSvg(plan: PlanInput, options: PlanToSvgOptions = {}): ({ readonly ok: true; readonly svg: string }) | Refused {
  try {
    const loaded = readInMemory(plan)
    const asked = options
    const picture = planPicture(loaded.plan, { ...asked, look: fileLookOf(asked.look) })
    return { ok: true, svg: pictureToSvg(picture, 1, { label: false }) }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
}

/**
 * SHT-67: a tag on every wall segment, as the floor plans print them: `W01a`. Each wall is cut
 * where another meets or crosses it; the outside walls are numbered clockwise from the north-west
 * corner, then the inside walls, each floor in its own block (`W101` on the second).
 */
export function wallTags(plan: PlanInput): ({ readonly ok: true; readonly tags: readonly WallTag[] }) | Refused {
  try {
    const loaded = readInMemory(plan)
    return { ok: true, tags: deepFreeze([...tagsOfPlan(loaded.plan)]) }
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/** What `wallTakeoff` takes. */
export interface WallTakeoffOptions {
  /** The floor to measure, by id; every floor when left out. */
  readonly floor?: string
}

/**
 * SHT-68: the take-off by wall, as `grid_takeoff by=wall` gives it: every wall segment by the tag
 * the plans give it, with its centre line, each face, its height, gross area, the openings off it
 * by their marks and each face's net area, and the totals by kind and by named wall type.
 */
export function wallTakeoff(plan: PlanInput, options: WallTakeoffOptions = {}): ({ readonly ok: true; readonly takeoff: WallTakeoff }) | Refused {
  let loaded: ReturnType<typeof readInMemory>
  try {
    loaded = readInMemory(plan)
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
  try {
    const floor = options.floor === undefined ? undefined : partNamed(planFloors(loaded.plan).map((f) => f.id), options.floor, 'floor')
    return { ok: true, takeoff: deepFreeze(takeoffByWall(surveyPlan(loaded.plan), floor === undefined ? undefined : [floor])) }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
}

/** What `ciPlan` takes beside the plan: the brief and the firm's standards, each an object or its JSON text. */
export interface CiPlanOptions {
  /** The brief, as `plan.brief.json` holds it; no brief when left out. */
  readonly brief?: unknown
  /** The project's own files: the firm's standards, as `firm-standards.json` holds them, with their sheet list. */
  readonly project?: { readonly firmStandards?: unknown }
}

/** What `ciPlan` answers: the findings as `grid_ci` gives them, and its text. */
export interface CiPlanResult {
  readonly ok: true
  /** True when no finding fails. */
  readonly pass: boolean
  readonly fails: number
  readonly warns: number
  /** FIX-3: the findings accepted as design choices the plan lists (QAR-23, C48), which never fail. */
  readonly accepted: number
  readonly findings: readonly Readonly<Record<string, unknown>>[]
  readonly checks: readonly string[]
  /** The answer's lines, the last `ci: pass` or `ci: fail (n)`. */
  readonly text: string
}

/**
 * QAR-22: the set checked against itself, as `grid ci` and `grid_ci` check it: each finding with
 * the figure that would fit. It reads no file: the brief and the firm's standards are given.
 */
export function ciPlan(plan: PlanInput, options: CiPlanOptions = {}): CiPlanResult | Refused {
  try {
    const loaded = readInMemory(plan)
    const result = runCi(ciSetInMemory(loaded.plan, options))
    const text = ciLines(result).join('\n')
    return deepFreeze({ ok: true as const, pass: result.pass, fails: result.fails, warns: result.warns, accepted: result.accepted, findings: result.findings.map(findingData), checks: [...result.checks], text })
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/**
 * SHT-67: the setting-out on the plot, as the setting-out sheet gives it: E and N of every outside
 * corner and every wall segment's ends from a corner of the boundary, and each outside wall's
 * distance to the boundary line it faces.
 */
export function settingOut(plan: PlanInput, options: SettingOutOptions = {}): ({ readonly ok: true; readonly settingOut: SettingOut }) | Refused {
  let loaded: ReturnType<typeof readInMemory>
  try {
    loaded = readInMemory(plan)
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
  try {
    const floor = options.floor === undefined ? undefined : partNamed(planFloors(loaded.plan).map((f) => f.id), options.floor, 'floor')
    return { ok: true, settingOut: deepFreeze(settingOutOf(loaded.plan, { ...options, ...(floor === undefined ? {} : { floor }) })) }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
}

/**
 * SHT-79: one floor drawn as a part of a page composed elsewhere, as `grid_part` draws it: `svg`,
 * the drawing alone in millimetres from 0,0, and `anchors`, its size, the transform from plan
 * metres and where each layer falls (`docs/drawing-parts.md`). It writes no file. SHT-80: an
 * elevation, a section, the roof plan, the site plan or a room's wall the same way. SHT-81: a wall,
 * floor or roof type, a junction's detail, a door or window type, a floor's structure plan or the
 * setting-out drawing too.
 */
export function drawPart(plan: PlanInput, request: PartRequest): ({ readonly ok: true } & Part) | Refused {
  let loaded: ReturnType<typeof readInMemory>
  try {
    loaded = readInMemory(plan)
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
  try {
    // SHT-80: a plan part's floor and a room's wall's room by id, or by an id with no prefix.
    const named: PartRequest =
      (request.kind === 'plan' || request.kind === 'structure' || request.kind === 'setting-out') && request.floor !== undefined ? { ...request, floor: partNamed(planFloors(loaded.plan).map((f) => f.id), request.floor, 'floor') }
      : request.kind === 'interior' && typeof request.room === 'string' ? { ...request, room: partNamed(loaded.plan.rooms.map((r) => r.id), request.room, 'room') }
      : request
    const part = drawPartOf(loaded.plan, named, typeof plan === 'string' ? { text: plan } : {})
    return deepFreeze({ ok: true as const, svg: part.svg, anchors: part.anchors })
  } catch (error) {
    return refused(error instanceof PartRefused ? new ToolRefusal(error.message, { cause: error }) : error, 'call/arguments')
  }
}

/** What `keyFigures` takes. */
export interface KeyFiguresOptions {
  /** The language of each figure's name and words: the plan's own, or English, when left out. */
  readonly language?: Language
}

/**
 * SHT-90: the plan's key figures, as `grid_figures` gives them and Grid's own cover prints them:
 * the footprint and plot, the areas, the outdoor spaces, the storeys, the roofs' heights and
 * pitches, the glass of the walls that are mostly glass, and the counts, each with its value, unit
 * and printed text in the plan's display units, and the words it answers to (`docs/areas.md`).
 */
export function keyFigures(plan: PlanInput, options: KeyFiguresOptions = {}): ({ readonly ok: true; readonly figures: KeyFigures }) | Refused {
  try {
    const loaded = readInMemory(plan)
    return { ok: true, figures: deepFreeze(keyFiguresOf(loaded.plan, { language: options.language ?? loaded.plan.display?.language ?? 'en' })) }
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/**
 * SHT-74: what changed between two versions of a plan, drawing by drawing, as the construction
 * set's revision clouds mark it: boxes on each floor's plan (plan metres), each side's elevation
 * and each section (along and up), and the marks of the schedules' rows that changed.
 */
export function revisionChanges(earlier: PlanInput, later: PlanInput): ({ readonly ok: true; readonly changes: DrawnChanges }) | Refused {
  try {
    return { ok: true, changes: deepFreeze(drawnChanges(readInMemory(earlier).plan, readInMemory(later).plan)) }
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
}

/** The plan file's structure as a draft-07 JSON Schema, as `plan.schema.json` holds it. */
export function planJsonSchema(): Record<string, unknown> {
  return schemaOfPlan() as Record<string, unknown>
}

/** A room the call names, by id. */
const roomArg = (plan: FloorPlan, room: string, what = 'room'): string => partNamed(plan.rooms.map((r) => r.id), room, what)
/** A door, window or opening the call names, by id. */
const openingArg = (plan: FloorPlan, opening: string): string => partNamed(plan.openings.map((o) => o.id), opening, 'opening')

// --- The changes. Each answers as `grid_<name>` does, with the plan to keep in `file`. ---

/** Knocks two rooms into one, as `grid_merge_rooms`: `room` takes in `with`. */
export function mergeRooms(plan: PlanInput, request: { readonly room: string; readonly with: string } & MergeRequest & ChangeOptions): Changed | Refused {
  const { room, with: other, correction, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => mergeRoomsPatch(survey, roomArg(survey.plan, room), roomArg(survey.plan, other, 'with room'), rest))
}

/** Splits a room in two, as `grid_split_room`: the new room takes `size` metres off its `side`. */
export function splitRoom(plan: PlanInput, request: { readonly room: string } & SplitRequest & ChangeOptions): Changed | Refused {
  const { room, correction, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => splitRoomPatch(survey, roomArg(survey.plan, room), rest))
}

/** Adds a room against a side of another, as `grid_add_room`. */
export function addRoom(plan: PlanInput, request: AddRoomRequest & ChangeOptions): Changed | Refused {
  const { correction, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => addRoomPatch(survey, { ...rest, against: roomArg(survey.plan, rest.against, 'against room') }))
}

/** What `renameRoom` takes: its new name, use, finishes or whether it is heated. */
export type RenameRequest = Parameters<typeof renameRoomPatch>[2]

/** Renames a room or changes its use, as `grid_rename_room`. */
export function renameRoom(plan: PlanInput, request: { readonly room: string } & RenameRequest): Changed | Refused {
  const { room, ...rest } = request
  return changeInMemory(plan, {}, (survey) => renameRoomPatch(survey, roomArg(survey.plan, room), rest))
}

/** Moves one side of a room out (a positive `by`, in metres) or in, as `grid_move_room_side`; CMD-93: `only` moves just the room's part of the wall. */
export function moveRoomSide(plan: PlanInput, request: { readonly room: string; readonly side: string; readonly by: number; readonly only?: boolean } & ChangeOptions): Changed | Refused {
  return changeInMemory(plan, { correction: request.correction }, (survey) =>
    request.only === true ? onlyThisRoom(survey, roomArg(survey.plan, request.room), request.side)(request.by) : moveRoomSidePatch(survey, roomArg(survey.plan, request.room), request.side, request.by))
}

/** Changes a door or window, or takes it out, as `grid_change_opening`. */
export function changeOpening(plan: PlanInput, request: { readonly opening: string } & OpeningChangeRequest & ChangeOptions): Changed | Refused {
  const { opening, correction, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => changeOpeningPatch(survey, openingArg(survey.plan, opening), rest))
}

/** Adds a door, window or opening to a room's side or between two rooms, as `grid_add_opening`. */
export function addOpening(plan: PlanInput, request: AddOpeningRequest & ChangeOptions): Changed | Refused {
  const { correction, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => addOpeningPatch(survey, { ...rest, room: roomArg(survey.plan, rest.room) }))
}

/** What `placeItem` takes: an item by its library name or kind, and where it goes. */
export type PlaceItemRequest = Omit<AddItemRequest, 'name'> & { readonly item: string } & ChangeOptions

/**
 * Puts a fixture or a piece of furniture against a side of a room or in a corner of it, as
 * `grid_add_item` does: `against` a side, `corner` a corner (`north-east`), `gap` the metres left
 * between the wall's inside face and the item, 0 when left out. Its back lies on the inside face,
 * not the wall's middle line, and the clear floor it keeps in front of it is checked: where a wall,
 * another item or a door's swing cuts it short, the item is placed all the same and `worthALook`
 * says the room it needs.
 */
export function placeItem(plan: PlanInput, request: PlaceItemRequest): Changed | Refused {
  const { correction, item, room, ...rest } = request
  return changeInMemory(plan, { correction }, (survey) => addItemPatch(survey, planLibrary(survey.plan), { ...rest, name: item, ...(room === undefined ? {} : { room: roomArg(survey.plan, room) }) }))
}

/** Sets any other field of parts by id, as `grid_set`. */
export function setFields(plan: PlanInput, request: SetRequest): Changed | Refused {
  return changeInMemory(plan, {}, (_survey, _problemsOf, stated) => setFieldsPatch(stated, request))
}

/** Moves buildings, flats or rooms by an offset or to a line, as `grid_move`. */
export function moveParts(plan: PlanInput, request: MoveRequest): Changed | Refused {
  return changeInMemory(plan, {}, (survey) => movePartsPatch(survey, request))
}
