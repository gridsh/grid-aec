/**
 * The tools of `grid serve`, in the order `tools/list` gives them: the tools that read the
 * plan first, ordered by the requests they answer most often (lab entry Y-2), with the problem
 * report last of them (CMD-13), then the preview and the preview page's own call (VEW-4), the export, the sheet, the start marker
 * (WRT-8), the seen mark (MSG-10), the brief (BRF-1), Grid's words in the person's language (MSG-24),
 * undo and restore (CMD-44), and last the tools that change the plan, the site's two (CNT-41) and then the saved views last
 * of them (VEW-3).
 *
 * Every path an agent passes goes through the project's resolver (`fs/projectFiles.ts`):
 * inside the project folder or refused, with a message naming the path and the folder. The
 * project folder is fixed when the server starts.
 */
import { CanvasMissing } from '../draw/canvas'
import type { PathRefused, Project } from '../fs/projectFiles'
import { FontsMissing } from '../sheet/fonts'
import type { ResourceLink, ServerResource, ServerTool, ToolAnswer } from './protocol'
import { PREVIEW_RESOURCE_MIME, PREVIEW_RESOURCE_URI } from '@ongrid/viewer/src/page/names'
import { READ_TOOLS } from './readTools'
import { ciTool } from './ciTool'
import { issueTool } from './issueTool'
import { reportProblemTool } from './reportTool'
import { markSeenTool } from './seenTool'
import { reviewNotesTool } from './reviewTool'
import { writeBriefTool } from './briefTool'
import { wordsTool, WORDS_TOOL_NAME } from './wordsTool'
import { DEFAULT_LANGUAGE, listenForKeys, setPlanWords, type Language } from '@ongrid/floorplan/messages'
import { askedAnswerLanguage, LANGUAGE_ARG_NAME, loadShipped, serverReadsLanguage, type Spoken } from './answerLanguage'
import { closingLine, unknownLanguageLine } from './closingLine'
import { unknownLanguage } from '../command/language'
import { diffTool, markStartTool } from './diffTools'
import { drawingDiffTool } from './drawingDiffTool'
import { shapedData } from './figures'
import { checkPage, PageRefused, PAGE_ARG_NAME, WHOLE_ARG_NAME, withinBudget } from './budget'
import { DETAIL_ARG_NAME, readArgs, ToolRefusal, type AnswerSession, type GridTool, type ToolContext } from './toolkit'
import { shortText } from './shortText'
import { WRITE_TOOLS, writeRoomsDefaultTool } from './writeTools'
import { guideResources } from '../guide/resources'
import { roomsGrammarMarkdown, ROOMS_GRAMMAR_URI } from './roomsGrammar'
import { EDIT_TOOLS } from './editTools'
import { PHASE_TOOLS } from './phaseTools'
import { FIT_OUT_TOOLS } from './fitOutTool'
import { COPY_PLAN_TOOL } from './copyTool'
import { SIZES_TOOLS } from './sizesTool'
import { SWEEP_ROOMS_TOOL } from './sweepTool'
import { projectTool } from './projectTool'
import { guardedRun, revisionLine, RevisionRefused, REVISION_DATA_NAME } from './revisions'
import { saveViewTool } from './viewTool'
import { previewSyncTool, previewTool } from './previewTools'
import { marksTool } from './marksTool'
import { tidyTool } from './tidyTool'
import { setFactsTool } from './factsTool'
import { recordTapedTool } from './tapedTool'
import { groupFlatTool } from './flatTool'
import { markSourceTool } from './markTool'
import { markAccessibleTool } from './accessibleTool'
import { setFinishesTool } from './finishesTool'
import { setBuildUpsTool } from './buildUpsTool'
import { markZoneTool } from './zoneTool'
import { setDoorStateTool } from './doorStateTool'
import { changeRoomsTool } from './batchTool'
import { renameIdTool } from './renameIdTool'
import { zoneLinesTool } from './zoneLinesTool'
import { setTool } from './setTool'
import { SITE_TOOLS } from './siteTools'
import { setDatumsTool } from './datumsTool'
import { CONTEXT_TOOLS } from './contextTools'
import { LOT_TOOLS, lotsTool } from './lotTools'
import { fitOnSiteTool } from './siteFitTool'
import { setPlanTool } from './planTool'
import { setColoursTool } from './paletteTool'
import { STAIR_TOOLS } from './stairTools'
import { BUILDING_TOOLS } from './buildingTools'
import { startHomesTool } from './startHomesTool'
import { moveTool } from './moveTool'
import { shapeOutlineTool } from './outlineTool'
import { setLevelsTool } from './levelsTool'
import { linkTool } from './linkTools'
import { ITEM_TOOLS } from './itemTools'
import { PARKING_TOOLS } from './parkingTools'
import { MODULE_TOOLS } from './moduleTools'
import { placeTraceTool } from './traceTool'
import { annotateTool } from './annotateTool'
import { drawFlowTool } from './flowTool'
import { VERSION_TOOLS } from './versionTools'
import { helpTool } from './helpTool'
import { respaceRowTool } from './roomRowTool'
import { mapTool } from './mapTool'
import { partTool } from './partTool'
import { composeTool } from './composeTool'
import { figuresTool } from './figuresTool'
import { setStagesTool, stagesTool } from './stagesTools'
import { addExtensionTool } from './extensionTool'
import { commonArgDescriptions, listedDefinition } from './toolList'
import { REFUSAL_DATA_NAME, refusalRecord } from '../refusal/record'
import { inGroups, layoutAsked, type ToolGroup } from './toolGroups'
import { withPlanData } from './planDataArg'

export { EXPORT_TOOL_NAME } from './writeTools'
export { PREVIEW_TOOL_NAME } from './previewTools'

/** Every tool, in its fixed order; CMD-114: the reading tools take the plan as data too. */
export const GRID_TOOLS: readonly GridTool[] = [
  // CMD-18: what the folder holds, the first call of a session.
  projectTool,
  // CMD-52: what the short tool list leaves out, and the tool groups: listed by every server.
  helpTool,
  // WRT-8: what a change did, right after the comparison of separate plans it is told apart from.
  READ_TOOLS[0]!,
  diffTool,
  // CMD-86: the plan against a DXF or IFC drawing, right after it against an earlier version of itself.
  drawingDiffTool,
  ...READ_TOOLS.slice(1),
  // ARE-95: the lots of a community, their facts and the houses on them.
  lotsTool,
  // CMD-82: the stages of the work, each with what it builds and takes out and the area after it.
  stagesTool,
  // ARE-131: a pool or an outbuilding test-fitted on the plot, read only.
  fitOnSiteTool,
  // SHT-90: the plan's key figures, as the cover prints them, for a page composed elsewhere.
  figuresTool,
  ciTool, // QAR-22: the whole set checked against itself, before the rarest request below.
  // CMD-13: the last of the reading tools, for the rarest request: telling Grid's makers.
  reportProblemTool,
  // VEW-4: the preview the person and the agent share, then the page's own call (visibility app).
  previewTool,
  previewSyncTool,
  // CMD-133: the marks the person drew on the preview, read, answered and cleared: the marks file, never the plan.
  marksTool,
  ...WRITE_TOOLS.filter((tool) => tool.hint === 'write-file'),
  // VEW-103: a robot map, an occupancy grid, after the export and the sheet.
  mapTool,
  // SHT-79: a drawing part, an SVG of one floor and its anchors, for a page composed elsewhere.
  partTool,
  // SHT-82: the agent's own SVG pages as one PDF, with what is on each page beside it.
  composeTool,
  // WRT-8: writes the markers file beside the plan, never the plan.
  markStartTool,
  // CMD-153: an issue of the set, a git tag on the commit and the set written into exports/.
  issueTool,
  // MSG-10: writes the marks file beside the plan, never the plan: the last of the files it writes.
  markSeenTool,
  // CMD-118: numbered review notes beside the plan, never the plan: who said what, about which parts.
  reviewNotesTool,
  // BRF-1: writes the brief beside the plan, never the plan: written before the first room.
  writeBriefTool,
  // CMD-82: the stages of the work; CMD-138: written into the plan's stages (C39), never the building.
  setStagesTool,
  // MSG-24: writes Grid's words in the person's language into the plan's display, never the building.
  wordsTool,
  // CMD-44: the plan put back as it was, the last change undone or an earlier version restored, before the changes that make one.
  ...VERSION_TOOLS,
  ...WRITE_TOOLS.filter((tool) => tool.hint === 'change-plan'),
  // WRT-96: a row of rooms written with a rooms line given a new count, written as rooms text is.
  respaceRowTool,
  ...EDIT_TOOLS,
  // WRT-108: an extension across a side of the building, after the room edits.
  addExtensionTool,
  // WRT-73: phases set without hand-editing: the plan as it stands as existing, parts by id or room, one plan from two.
  ...PHASE_TOOLS,
  // WRT-75: a fit-out started on a base plan, which stays read-only.
  ...FIT_OUT_TOOLS,
  // CMD-60: a plan copied to a new option file, which the changes after it then change.
  COPY_PLAN_TOOL,
  // CMD-90: one design written in several sizes from one file, and read back with one take-off across them.
  ...SIZES_TOOLS,
  // WRT-110: typical homes started from their kind and size into new plan files, each written as rooms text is.
  startHomesTool,
  // CMD-124: one plan per row of a rooms-text template, after a plan copied to an option file.
  SWEEP_ROOMS_TOOL,
  // WRT-36: grid tidy's fixes where walls meet, the last of the changes to the building.
  tidyTool,
  // CMD-42: any other field of a part set by id, checked by the plan schema.
  setTool,
  // WRT-102: a room's, wall's, opening's or item's id changed with every place that names it.
  renameIdTool,
  // WRT-74: facts of the person's own and a room's number, which change no part of the building.
  setFactsTool,
  // WRT-97: lengths taped on site, kept beside the drawing as checks: like a fact, no part of the building.
  recordTapedTool,
  // WRT-105: rooms already written grouped into a flat: like a fact, no part of the building.
  groupFlatTool,
  // WRT-107: where values came from, given, measured, scanned or assumed: like a fact, no part of the building.
  markSourceTool,
  // WRT-107: the rooms and routes that need to be accessible: a mark of what is needed, no part of the building.
  markAccessibleTool,
  // CNT-51: the finishes of many rooms, per wall face and in height bands.
  setFinishesTool,
  // CMD-141: the plan's build-ups, layer by layer, and the walls, slabs and roofs made of them.
  setBuildUpsTool,
  // CMD-75: zones marked inside one open room, by an outline or a strip along a side, no wall drawn.
  markZoneTool,
  // ARE-104: doors marked locked, out of use or exit only, and in use again, which routes and the check follow.
  setDoorStateTool,
  // CMD-91: one change over many rooms, picked as grid_find picks them, after the finishes of many rooms.
  changeRoomsTool,
  // CMD-79: zones across the plan by lines, which split rooms, mark bulkheads and zone every room.
  zoneLinesTool,
  // LVL-21: a stair between two floors, added, changed or removed: the last of the building's changes.
  ...STAIR_TOOLS,
  // LVL-23: which floors are each building's, and the ground each stands on.
  ...BUILDING_TOOLS,
  // CMD-65: buildings, flats or rooms moved by an offset or to a line, after placing a copy of one.
  moveTool,
  // ARE-92: massing floors' outlines moved, turned and resized on every floor, after a building moved.
  shapeOutlineTool,
  // LVL-24: the floors' floor-to-floor, stacked as their levels.
  setLevelsTool,
  // LVL-37: typical floors and unit types linked, so a change reaches every copy.
  linkTool,
  // CNT-45: fixtures and furniture added against a wall, moved and taken out.
  ...ITEM_TOOLS,
  // CNT-46: rows of parking bays placed and a ramp added between two floors, after the stairs.
  ...PARKING_TOOLS,
  // LVL-33: a row of volumetric modules placed, stacked on the floors named.
  ...MODULE_TOOLS,
  // CNT-41: the plot, north and the site's things: the ground, never the building.
  ...SITE_TOOLS,
  // ARE-91: the site's named datums, and floors and pads set against them, after the site's tools.
  setDatumsTool,
  // ARE-95: the lots of a community, after the site's own tools.
  ...LOT_TOOLS,
  // CNT-60: party walls and the neighbours round the plan, after the site's tools.
  ...CONTEXT_TOOLS,
  // CNT-50: the plan's name, the site's name and address, its language, units and north, and the floors' names.
  setPlanTool,
  // VEW-139: the colours the plan keeps for a field's values, drawn by every picture coloured by it.
  setColoursTool,
  // VEW-67: the trace image under the plan, drawn only: no part of the building.
  placeTraceTool,
  // SHT-22: writing on the drawing and its sketch, never the building or the ground.
  annotateTool,
  // CMD-99: a named flow drawn through rooms and doors, a route on the drawing of its own kind.
  drawFlowTool,
  // VEW-3: changes the plan's saved views only, never the building: the last of the changes.
  saveViewTool,
].map(withPlanData)

/** MSG-39: the tools that write the language they are given into the plan, which holds only language tags. */
const WRITES_THE_LANGUAGE: ReadonlySet<string> = new Set([setPlanTool.name, WORDS_TOOL_NAME])

async function answer(tool: GridTool, raw: unknown, context: ToolContext): Promise<ToolAnswer> {
  // MSG-40: a refusal before the arguments are read is a refusal of the arguments.
  let argsRead = false
  try {
    const args = readArgs(tool, raw)
    argsRead = true
    // CMD-39: how much of the answer to give is the server's to apply, not the tool's.
    const whole = !Object.hasOwn(tool.args, WHOLE_ARG_NAME) && args[WHOLE_ARG_NAME] === true
    const page = Object.hasOwn(tool.args, PAGE_ARG_NAME) ? undefined : checkPage(args)
    if (!Object.hasOwn(tool.args, WHOLE_ARG_NAME)) delete args[WHOLE_ARG_NAME]
    if (!Object.hasOwn(tool.args, PAGE_ARG_NAME)) delete args[PAGE_ARG_NAME]
    // CMD-146: the details are the server's to give too: every line of the text, else a short one.
    // A piece of the text asked for by page is the details.
    const detail = Object.hasOwn(tool.args, DETAIL_ARG_NAME) || args[DETAIL_ARG_NAME] === true || page !== undefined
    if (!Object.hasOwn(tool.args, DETAIL_ARG_NAME)) delete args[DETAIL_ARG_NAME]
    // MSG-39: a word that is no language tag is a language Grid lacks: the call is made in English
    // and says so at its end. A tool that writes the language into the plan refuses it itself.
    const unknown = WRITES_THE_LANGUAGE.has(tool.name) ? null : unknownLanguage(args[LANGUAGE_ARG_NAME])
    if (unknown !== null) args[LANGUAGE_ARG_NAME] = DEFAULT_LANGUAGE
    // MSG-34: the answer's language, read here for a tool with no language of its own, and the
    // languages Grid ships loaded, so the plan's own can be said as soon as the tool reads it.
    const own = !serverReadsLanguage(tool)
    const asked = askedAnswerLanguage(own ? undefined : args[LANGUAGE_ARG_NAME]) ?? undefined
    if (!own) delete args[LANGUAGE_ARG_NAME]
    await loadShipped(asked ?? (own ? askedAnswerLanguage(args[LANGUAGE_ARG_NAME]) ?? undefined : undefined))
    const spoken: Spoken = {}
    const call: ToolContext = { ...context, ...(asked === undefined ? {} : { language: asked }), spoken }
    // MSG-24: no call says another plan's words: the plan a call reads hands its own (`languageFor`).
    setPlanWords(undefined)
    // CMD-41: the plan's revision on every answer about it; a change queued, locked and held to based_on.
    // The words tool writes the plan's display, so it is a change here too.
    const writes = tool.hint === 'change-plan' || tool.name === WORDS_TOOL_NAME
    // MSG-24: the keys Grid said in a language with no word for them are said once, at the end.
    const guarded = await guardedRun(tool, args, call, writes, () => listenForKeys(() => tool.run(args, call)))
    const { result: made, keys } = guarded.answer
    // MSG-34: the language the answer is in: the one asked, else the plan's, else English.
    const language: Language = (own ? askedAnswerLanguage(args[LANGUAGE_ARG_NAME]) : asked) ?? spoken.display?.language ?? DEFAULT_LANGUAGE
    // grid_words lists Grid's words for the agent to translate: it closes with no such line.
    const line = tool.name === WORDS_TOOL_NAME ? null : unknown === null ? closingLine(language, keys) : unknownLanguageLine(unknown)
    // CMD-146: said once a session, unless the details are asked for.
    const closing = line === null || (!detail && context.session?.said.has(line) === true) ? [] : [closingIn(tool, args, line)]
    if (line !== null) context.session?.said.add(line)
    const result = closing.length === 0 ? made : { ...made, text: [made.text, ...closing].join('\n') }
    // CMD-22: the figures in the data are written as the text writes them, once, here.
    const shaped = shapedData(tool, args, result.data)
    // CMD-39: kept to the size an agent's host takes, unless asked for whole; its notes in the answer's language.
    const bounded = whole ? { text: result.text, data: shaped } : withinBudget(tool, { ...args, [LANGUAGE_ARG_NAME]: language }, result.text, shaped, page)
    const revised = guarded.revision === null || guarded.file === null ? null : { revision: guarded.revision, footnote: revisionLine(guarded.file, guarded.revision) }
    // CMD-146: the text short unless the details were asked for; the data the same either way.
    const text = detail ? bounded.text : shortText(tool, args, bounded.text, bounded.data, language, context.detailAsked, closing)
    return {
      text,
      data: revised === null ? bounded.data : { ...bounded.data, [REVISION_DATA_NAME]: revised.revision },
      ...(result.image ? { image: result.image } : {}),
      ...(result.images ? { images: result.images } : {}),
      ...(result.resource ? { resource: result.resource } : {}),
      ...(revised === null ? {} : { footnote: revised.footnote }),
    }
  } catch (error) {
    if (error instanceof ToolRefusal || error instanceof RevisionRefused || error instanceof PageRefused || error instanceof CanvasMissing || error instanceof FontsMissing) {
      // MSG-40: the same refusal as a record, for a program to read without parsing the sentence.
      return { text: error.message, isError: true, data: { [REFUSAL_DATA_NAME]: refusalRecord(error, error.message, argsRead ? 'call/refused' : 'call/arguments') } }
    }
    throw error
  }
}

/**
 * MSG-39: the closing line written so an answer that is rooms text or a CSV table still reads back
 * as one: a comment in rooms text, a row of one quoted cell in a CSV table.
 */
function closingIn(tool: GridTool, args: Readonly<Record<string, unknown>>, line: string): string {
  if (args['format'] === 'csv') return `"${line.replaceAll('"', '""')}"`
  if (tool.name === 'grid_describe' && args['as'] === 'rooms') return `# ${line}`
  return line
}

let common: ReadonlySet<string> | undefined
/** CMD-52: the arguments many tools describe alike, listed short, worked out once over every tool. */
function commonDescriptions(): ReadonlySet<string> {
  common ??= commonArgDescriptions(GRID_TOOLS)
  return common
}

/**
 * CMD-68: the links to the files a call wrote, given the tool's name and its answer's data.
 * Only the HTTP server hands one in (`http.ts`); over stdio answers carry no links.
 */
export type LinkFiles = (tool: string, data: Record<string, unknown> | undefined) => readonly ResourceLink[]

export function serverTool(tool: GridTool, context: ToolContext, linkFiles?: LinkFiles): ServerTool {
  // CMD-52: the list gives each tool short; grid_help gives it whole (toolDefinition).
  const definition = listedDefinition(tool, commonDescriptions())
  return {
    definition,
    call: async (raw, request) => {
      const made = await answer(tool, raw, {
        ...context,
        ...(request?.protocolVersion === undefined ? {} : { protocolVersion: request.protocolVersion }),
        // SHT-25: how far a long call has got, when the client asked.
        ...(request?.progress === undefined ? {} : { progress: request.progress }),
      })
      if (linkFiles === undefined || made.isError === true) return made
      const links = linkFiles(tool.name, made.data)
      return links.length === 0 ? made : { ...made, links }
    },
  }
}

/**
 * The tools for a project folder, or for the reason there is none: then every call that needs
 * a file answers with that reason. CMD-52: with groups, the tools of those groups only
 * (`grid mcp --tools`), grid_project and grid_help always.
 */
export function projectTools(project: Project | PathRefused, groups?: readonly ToolGroup[], linkFiles?: LinkFiles): ServerTool[] {
  // CMD-156: grid_write_rooms takes layout=tidy, options and arrangement only when the layout group is asked for.
  const all = layoutAsked(groups) ? GRID_TOOLS : GRID_TOOLS.map((tool) => (tool.name === writeRoomsDefaultTool.name ? writeRoomsDefaultTool : tool))
  const listed = all.filter((tool) => inGroups(tool, groups))
  // CMD-146: one session for the server's tools, so what is said once a session is said once.
  const session: AnswerSession = { said: new Set() }
  const context: ToolContext = { project, session, tools: { all, listed: new Set(listed.map((tool) => tool.name)), groups: groups === undefined ? null : [...groups] } }
  return listed.map((tool) => serverTool(tool, context, linkFiles))
}

/**
 * VEW-4: the resources of `grid serve`: the preview page, an MCP App that `grid_preview` names. The
 * page is loaded only when a host reads it; it holds everything it needs, and loads nothing.
 */
export function projectResources(): ServerResource[] {
  return [
    {
      definition: {
        uri: PREVIEW_RESOURCE_URI,
        name: 'grid-preview',
        title: 'Grid preview',
        description: 'The plan in 2D and 3D, shared with the agent: the person clicks a part to select it, and the agent frames a room or picks parts out (grid_preview).',
        mimeType: PREVIEW_RESOURCE_MIME,
      },
      read: async () => ({ text: (await import('@ongrid/viewer/src/page/previewPage')).previewPageHtml(), _meta: { ui: { prefersBorder: true } } }),
    },
    // CMD-7: the guide for agents and the plan's JSON Schema.
    ...guideResources(),
    // CMD-38: the whole rooms grammar, each topic with an example.
    {
      definition: {
        uri: ROOMS_GRAMMAR_URI,
        name: 'grid-rooms-grammar',
        title: 'Rooms text: the whole grammar',
        description: 'Every line rooms text takes, by topic, with an example each: floors, copies and through, polygons, curved walls, raw parts, outdoor rooms, heights, open sides, roofs and repeated units. grid_write_rooms carries the same in its rooms argument.',
        mimeType: 'text/markdown',
      },
      read: async () => ({ text: roomsGrammarMarkdown() }),
    },
  ]
}
