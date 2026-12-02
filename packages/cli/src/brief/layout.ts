/**
 * BRF-6: a first layout from the brief beside the plan (BRF-1): its rooms with their sizes, and
 * the rooms it wants to touch, packed by `layOut` into rooms text and written through rooms-first
 * writing (WRT-2), so the plan is an ordinary plan written from rooms text. Each size not kept is
 * said in the brief's own words ("asked 2.4 x 3, drawn 2.40 x 3.20 m") and by how much.
 *
 * `grid_write_rooms layout=tidy|sizes` and `grid write --layout tidy|sizes` both come here. The
 * plan is written as any rooms text is: over a plan written some other way only with `replace`.
 *
 * CMD-72: a brief of more rooms than `layOut` takes, or one asked for an arrangement or floors, is
 * laid out in bars along corridors by `wings.ts` (rows, wings or a court); `writeOptions` writes
 * several of them, each its own arrangement, into option files beside the plan.
 */
import path from 'node:path'
import { limit } from '@ongrid/floorplan/geometry/tolerances'
import { areaLine, layOut, LayoutRefused, layOutInOutline, narrowestOf, outlineLayoutLines, plotOutline, type Layout, type LayoutRoom, type LayoutShape, type OutlineAsked, type PlacedRoom } from '@ongrid/floorplan/rooms'
import { english, languageOfNames, name, said, type Language } from '@ongrid/floorplan/messages'
import { loadPlan } from '../command/plan'
import { PLAN_FILE_MAX_BYTES } from '../command/planText'
import { refusePlanTarget } from '../command/planFile'
import type { Project } from '../fs/projectFiles'
import { readRevision, withPlanLock } from '../edit/revision'
import { recordChange } from '../versions/history'
import { RoomsRefused, writeRoomsIntoProject, type WriteDone } from '../command/write'
import { briefFileOf, readBrief, type Brief } from './brief'
import { ARRANGEMENTS, layOutWings, WingsRefused, type Arrangement, type WingsLayout } from './wings'

/** A size not kept, in the brief's words, and by how much its area changed (m², more when above 0). */
export interface NotKept {
  readonly room: string
  readonly name: string
  readonly text: string
  readonly by: number
}

export interface LayoutData {
  readonly shape: LayoutShape
  /** The rooms text written: change it and write it again with grid_write_rooms. */
  readonly rooms: string
  /** East-west by north-south, inside the outside walls, m. */
  readonly outline: readonly [number, number]
  /** The hall Grid added, by name, or null. */
  readonly added: string | null
  readonly notKept: readonly NotKept[]
  /** The rooms of the brief that were not placed, each with why. */
  readonly notPlaced: readonly string[]
  readonly touch: { readonly wished: number; readonly held: number }
  /** CMD-72: how the bars stand (rows, wings, court), or null for BRF-6's two rows. */
  readonly arrangement: Arrangement | null
  /** CMD-72: how many floors the rooms were dealt over. */
  readonly floors: number
  /** CMD-72: every room Grid added (corridors, the hall, spare rooms, the court), by id, name and kind. */
  readonly addedRooms: ReadonlyArray<{ readonly id: string; readonly name: string; readonly kind: string }>
}

/** CMD-72: how a first layout is asked for, past its shape. */
export interface LayoutAsked {
  readonly replace?: boolean
  readonly brief?: boolean
  readonly arrangement?: Arrangement
  readonly floors?: number
  /** WRT-112: the outline to lay the rooms out in, or `plot` for the plot less its set-backs; the brief's footprint when left out. */
  readonly outline?: OutlineAsked | 'plot'
  /** WRT-112: the planning module the walls between the rooms stand on, in metres. */
  readonly module?: number
  /** WRT-113: the call's language, which names the rooms Grid adds when the plan states none. */
  readonly language?: Language
}

const q = (text: string): string => JSON.stringify(text)
const n2 = (v: number): string => v.toFixed(2)

/** The brief's rooms as a list to place, and the ones that can't be, with why. */
function roomsOf(brief: Brief): { rooms: LayoutRoom[]; hall: LayoutRoom | null; notPlaced: string[] } {
  const rooms: LayoutRoom[] = []
  const notPlaced: string[] = []
  let hall: LayoutRoom | null = null
  const add = (room: LayoutRoom): void => {
    if (room.name.includes('"') && room.name.includes("'")) notPlaced.push(`${q(room.name)}: its name holds both kinds of quote, which rooms text cannot write.`)
    else if (room.inside === null && room.area === null) notPlaced.push(`${q(room.name)}: no size asked. Give it an area or an inside size in the brief.`)
    else if (room.use === 'corridor' && hall === null) hall = room
    else rooms.push(room)
  }
  const wishes = brief.rooms.filter((wish) => wish.level !== 'avoid' && wish.count !== 0 && wish.countAtMost !== 0)
  // WRT-113: a room's least side, the circle it must hold: its own, the brief's figure that covers it, or one its name asks for.
  const circles = brief.figures.filter((f) => f.figure === 'turning_circle')
  const circleOf = (wish: Brief['rooms'][number], roomName: string): number | null => {
    const covering = circles.filter((f) => {
      if (f.rooms.length === 0 && f.uses.length === 0 && f.fact === null && f.routes.length === 0) return true
      return f.rooms.some((r) => r.trim().toLowerCase() === roomName.trim().toLowerCase()) || (wish.use !== null && f.uses.includes(wish.use))
    })
    return narrowestOf(roomName, wish.diameter ?? (covering.length === 0 ? null : Math.max(...covering.map((f) => f.value))))
  }
  const sized = (wish: Brief['rooms'][number], roomName: string): Pick<LayoutRoom, 'inside' | 'area' | 'narrowest'> => ({ inside: wish.inside, area: wish.inside !== null ? null : (wish.area ?? wish.atLeast ?? wish.atMost), narrowest: circleOf(wish, roomName) })
  for (const wish of wishes) {
    if (wish.name === null) continue
    for (let k = 0; k < (wish.count ?? wish.countAtLeast ?? 1); k++) add({ name: wish.name, use: wish.use, ...sized(wish, wish.name) })
  }
  for (const wish of wishes) {
    if (wish.name !== null || wish.use === null) continue
    const label = wish.use.charAt(0).toUpperCase() + wish.use.slice(1)
    const names = new Set([...rooms, ...(hall === null ? [] : [hall])].map((r) => r.name.toLowerCase()))
    let n = 1
    for (let k = [...rooms].filter((r) => r.use === wish.use).length; k < (wish.count ?? wish.countAtLeast ?? 1); k++) {
      while (names.has(`${label} ${n}`.toLowerCase())) n++
      names.add(`${label} ${n}`.toLowerCase())
      add({ name: `${label} ${n}`, use: wish.use, ...sized(wish, `${label} ${n}`) })
    }
  }
  return { rooms, hall, notPlaced }
}

/** The area a room was asked to have, m². */
const askedArea = (room: LayoutRoom): number => (room.inside !== null ? room.inside[0] * room.inside[1] : room.area!)

/**
 * Writes a first layout of the brief beside `planFile` into it. Refused with `RoomsRefused` when
 * there is no brief, it can't be read, or it holds no room to place; and as any rooms text is.
 */
export function writeLayout(project: Project, planFile: string, shape: LayoutShape, options: LayoutAsked = {}): { readonly done: WriteDone; readonly layout: LayoutData; readonly lines: readonly string[] } {
  // The plan's own path first, so a refusal names it, not the brief's beside it.
  project.resolve(planFile)
  const read = briefOf(project, planFile)
  const { rooms, hall, notPlaced } = roomsOf(read.brief)
  // WRT-113: the rooms Grid adds are named in the plan's language, else the call's, else the one the brief's names are in.
  const spoken = layoutLanguage(project, planFile, options.language, [...rooms, ...(hall === null ? [] : [hall])].map((r) => r.name))
  options = { ...options, ...(spoken.language === null ? {} : { language: spoken.language }) }
  const wings = options.arrangement !== undefined || (options.floors ?? 1) > 1 || rooms.length > limit('layoutRooms')
  // WRT-112: in an outline asked for, or the brief's footprint, on a module or none.
  const footprint = read.brief.footprint
  // WRT-113: a footprint by one side and its area keeps both, its width east-west.
  const fromBrief: OutlineAsked | null = footprint === null ? null : { width: footprint.width, depth: footprint.depth, area: footprint.width !== null && footprint.depth !== null ? null : footprint.area, measure: footprint.measure ?? 'outside', at: null }
  if (options.outline !== undefined || options.module !== undefined || (fromBrief !== null && !wings)) {
    if (wings) throw new RoomsRefused('rooms/layout', english(said('rooms.outlineLayout.wings', { most: limit('layoutRooms') })))
    return writeInOutline(project, planFile, shape, options, read, { rooms, hall, notPlaced }, fromBrief)
  }
  // CMD-72: past the rooms every way of sharing is tried for, or asked for bars or floors, in bars.
  if (wings) {
    return writeWings(project, planFile, shape, options, read, { rooms, hall, notPlaced })
  }
  let layout: Layout
  try {
    layout = layOut({ rooms, hall, touch: read.brief.touch.map((wish) => ({ rooms: wish.rooms, level: wish.level })), shape, language: options.language ?? null })
  } catch (error) {
    if (error instanceof LayoutRefused) throw new RoomsRefused('rooms/layout', `No first layout was written: ${error.message}.${notPlaced.length > 0 ? ` Not placed: ${notPlaced.join(' ')}` : ''}`)
    throw error
  }
  const done = writeRoomsIntoProject(project, layout.text, planFile, recording(options, spoken))

  // Each size not kept, in the brief's line for it, and by how much.
  const notKept: NotKept[] = layout.rooms.filter((p) => !p.kept).flatMap((p: PlacedRoom) => {
    const by = p.width * p.depth - askedArea(p.index === null ? hall! : rooms[p.index]!)
    return done.brief.lines
      .filter((line) => line.wish === 'room' && line.asked !== null && line.drawn !== null && line.parts.some((part) => part.id === p.id))
      .map((line) => ({ room: p.id, name: p.name, by: Math.round(by * 100) / 100, text: `${line.text.replace(/\.$/, '')}: ${n2(Math.abs(by))} m² ${by >= 0 ? 'more' : 'less'}.` }))
  })
  const placed = layout.rooms.filter((p) => p.row !== 'hall').length
  const rows = layout.rooms.some((p) => p.row === 'north') ? 'two rows' : 'one row'
  const hallName = layout.rooms.find((p) => p.row === 'hall')
  const lines = [
    `First layout from the brief (${q(read.file)}): ${placed} room${placed === 1 ? '' : 's'} in ${rows}${hallName === undefined ? '' : ` along ${q(hallName.name)}`}, ${n2(layout.outline[0])} x ${n2(layout.outline[1])} m inside the outside walls, ${shape === 'tidy' ? 'in a rectangle' : 'every size kept, the outline stepping'}. It places no door or window: add them to the rooms text.`,
    ...(layout.main === null || layout.main === undefined ? [] : [english(said('rooms.outlineLayout.main', { main: name(layout.main.name) }))]),
    ...(layout.added === null ? [] : [`Added ${q(layout.added.name)}, ${n2(layout.added.depth)} m wide (Grid's own size, not a code figure): the brief names no corridor for the rooms to stand along.`]),
    ...(layout.touch.wished === 0 ? [] : [`Rooms the brief wants to touch or not: ${layout.touch.held} of ${layout.touch.wished} wishes hold.`]),
    ...(notKept.length === 0 ? ['Every size asked for is kept.'] : [`Sizes not kept (${notKept.length}):`, ...notKept.map((x) => `  ${x.text}`)]),
    ...(notPlaced.length === 0 ? [] : [`Not placed (${notPlaced.length}):`, ...notPlaced.map((x) => `  ${x}`)]),
    'The rooms text written, to change and write again:',
    ...layout.text.trimEnd().split('\n').map((line) => `  ${line}`),
  ]
  const data: LayoutData = {
    shape, rooms: layout.text, outline: layout.outline, added: layout.added?.name ?? null, notKept, notPlaced, touch: layout.touch,
    arrangement: null, floors: 1, addedRooms: layout.added === null ? [] : [{ id: layout.added.id, name: layout.added.name, kind: 'corridor' }],
  }
  return { done, layout: data, lines: [...done.lines, ...lines] }
}

/**
 * WRT-112: a first layout in an outline: the one asked, the plot less its set-backs, or the
 * brief's footprint, on the module asked or none, written and said room by room, asked and drawn.
 */
function writeInOutline(
  project: Project,
  planFile: string,
  shape: LayoutShape,
  options: LayoutAsked,
  read: { readonly file: string; readonly brief: Brief },
  { rooms, hall, notPlaced }: { rooms: LayoutRoom[]; hall: LayoutRoom | null; notPlaced: string[] },
  fromBrief: OutlineAsked | null,
): { readonly done: WriteDone; readonly layout: LayoutData; readonly lines: readonly string[] } {
  let outline: OutlineAsked
  let from = said('rooms.outlineLayout.fromAsked', { file: name(read.file) })
  if (options.outline === 'plot') {
    const plot = project.exists(planFile) ? plotOutline(loadPlan(project, planFile, { whole: true }).plan) : 'none'
    if (plot === 'none') throw new RoomsRefused('rooms/layout', english(said('rooms.outlineLayout.noPlot')))
    if (plot === 'shape') throw new RoomsRefused('rooms/layout', english(said('rooms.outlineLayout.plotShape')))
    if (plot === 'tight') throw new RoomsRefused('rooms/layout', `No first layout was written: ${english(said('rooms.outlineLayout.plotTight'))}.`)
    outline = plot
    from = said('rooms.outlineLayout.fromPlot', { file: name(read.file) })
  } else if (options.outline !== undefined) outline = options.outline
  else if (fromBrief !== null) {
    outline = fromBrief
    from = said('rooms.outlineLayout.fromBrief', { file: name(read.file) })
  } else throw new RoomsRefused('rooms/layout', english(said('rooms.outlineLayout.moduleAlone')))
  let laid
  try {
    laid = layOutInOutline({ rooms, hall, touch: read.brief.touch.map((wish) => ({ rooms: wish.rooms, level: wish.level })), shape, outline, module: options.module ?? null, language: options.language ?? null })
  } catch (error) {
    if (error instanceof LayoutRefused) throw new RoomsRefused('rooms/layout', `No first layout was written: ${error.message}.${notPlaced.length > 0 ? ` Not placed: ${notPlaced.join(' ')}` : ''}`)
    throw error
  }
  const done = writeRoomsIntoProject(project, laid.text, planFile, recording(options, layoutLanguage(project, planFile, options.language, [])))
  const notKept: NotKept[] = laid.areas.filter((a) => a.asked !== null && !a.kept).map((a) => ({ room: a.id, name: a.name, by: Math.round((a.drawn - a.asked!) * 100) / 100, text: areaLine(laid, a) }))
  const lines = [
    ...outlineLayoutLines(laid, from),
    ...(notPlaced.length === 0 ? [] : [`Not placed (${notPlaced.length}):`, ...notPlaced.map((x) => `  ${x}`)]),
    'The rooms text written, to change and write again:',
    ...laid.text.trimEnd().split('\n').map((line) => `  ${line}`),
  ]
  const data: LayoutData = {
    shape, rooms: laid.text, outline: laid.outline, added: laid.added?.name ?? null, notKept, notPlaced, touch: laid.touch,
    arrangement: null, floors: 1, addedRooms: [...(laid.added === null ? [] : [{ id: laid.added.id, name: laid.added.name, kind: 'corridor' }]), ...laid.spare.map((p) => ({ id: p.id, name: p.name, kind: 'spare' }))],
  }
  return { done, layout: data, lines: [...done.lines, ...lines] }
}

/**
 * WRT-113: the language a first layout names the rooms it adds in: the plan's own
 * (`display.language`), else the call's, else the one the room names are plainly in; and whether
 * the plan states none, so the write records it.
 */
function layoutLanguage(project: Project, planFile: string, asked: Language | undefined, names: readonly string[]): { readonly language: Language | null; readonly record: boolean } {
  if (project.exists(planFile)) {
    try {
      const display = (JSON.parse(project.readText(planFile, PLAN_FILE_MAX_BYTES).text) as { display?: { language?: unknown } }).display
      if (typeof display?.language === 'string') return { language: display.language, record: false }
    } catch {
      return { language: asked ?? null, record: false }
    }
  }
  const language = asked ?? languageOfNames(names)
  return { language, record: language !== null && language !== 'en' }
}

/** The write's options, with the language to record when the plan states none. */
function recording(options: LayoutAsked, spoken: { readonly language: Language | null; readonly record: boolean }): LayoutAsked {
  const rest: LayoutAsked = { ...options }
  delete (rest as { language?: Language }).language
  return spoken.record && spoken.language !== null ? { ...rest, language: spoken.language } : rest
}

/** The brief beside the plan, or the refusal that there is none to lay out. */
function briefOf(project: Project, planFile: string): { readonly file: string; readonly brief: Brief } {
  const read = readBrief(project, planFile)
  if (read.problem !== null) throw new RoomsRefused('rooms/no-brief', `No first layout was written: the brief beside the plan can't be read (${read.problem}).`)
  if (read.brief === null) throw new RoomsRefused('rooms/no-brief', `No first layout was written: there is no brief beside the plan (${q(read.file)}). Write what the person asked for there first (grid_write_brief writes it), the rooms with their sizes; the layout is made from them.`)
  return { file: read.file, brief: read.brief }
}

/** The most sizes not kept, or rooms text lines, an answer lists; the data holds them all. */
const LISTED = 24

/** CMD-72: the words for how the bars stand. */
function standing(laid: WingsLayout): string {
  if (laid.arrangement === 'rows') return laid.bars === 1 ? 'one bar of two rows along a corridor' : `${laid.bars} bars of two rows side by side, an open yard between two, joined by a corridor at their west end`
  if (laid.arrangement === 'wings') return `${laid.bars} wings of two rows meeting at a central hall`
  const court = laid.rooms.find((room) => room.added === 'court')
  return `${laid.bars === 1 ? 'a ring of rooms' : 'two rings of rooms'} round an open court${court === undefined ? '' : ` ${n2(court.width)} x ${n2(court.depth)} m`}`
}

/** CMD-72: a big brief laid out in bars and written. */
function writeWings(
  project: Project,
  planFile: string,
  shape: LayoutShape,
  options: LayoutAsked,
  read: { readonly file: string; readonly brief: Brief },
  { rooms, hall, notPlaced }: { rooms: LayoutRoom[]; hall: LayoutRoom | null; notPlaced: string[] },
): { readonly done: WriteDone; readonly layout: LayoutData; readonly lines: readonly string[] } {
  const arrangement = options.arrangement ?? 'rows'
  let laid: WingsLayout
  try {
    laid = layOutWings({ rooms, hall, touch: read.brief.touch.map((wish) => ({ rooms: wish.rooms, level: wish.level })), shape, arrangement, floors: options.floors ?? 1 })
  } catch (error) {
    if (error instanceof WingsRefused) throw new RoomsRefused('rooms/layout', `No first layout was written: ${error.message}.${notPlaced.length > 0 ? ` Not placed: ${notPlaced.join(' ')}` : ''}`)
    throw error
  }
  const done = writeRoomsIntoProject(project, laid.text, planFile, options)
  const asked = (room: LayoutRoom): string => (room.inside !== null ? `${n2(room.inside[0])} x ${n2(room.inside[1])} m` : `${n2(room.area!)} m²`)
  const notKept: NotKept[] = laid.rooms.filter((p) => p.index !== null && !p.kept).map((p) => {
    const room = rooms[p.index!]!
    const by = Math.round((p.width * p.depth - askedArea(room)) * 100) / 100
    return { room: p.id, name: p.name, by, text: `${q(p.name)}: asked ${asked(room)}, drawn ${n2(p.width)} x ${n2(p.depth)} m, ${n2(Math.abs(by))} m² ${by >= 0 ? 'more' : 'less'}.` }
  })
  const placed = laid.rooms.filter((p) => p.index !== null).length
  const added = laid.rooms.filter((p) => p.added !== null)
  const many = (kind: string, one: string, more: string): string[] => {
    const of = added.filter((p) => p.added === kind)
    if (of.length === 0) return []
    return [of.length === 1 ? `${one} (${q(of[0]!.name)})` : `${of.length} ${more} (${q(of[0]!.name)} to ${q(of[of.length - 1]!.name)})`]
  }
  const addedWords = [...many('corridor', 'a corridor', 'corridors'), ...many('hall', 'the central hall', 'central halls'), ...many('spare', 'a spare room', 'spare rooms'), ...many('court', 'the court', 'courts')]
  const textLines = laid.text.trimEnd().split('\n')
  const lines = [
    `First layout from the brief (${q(read.file)}): ${placed} room${placed === 1 ? '' : 's'} in ${standing(laid)}${laid.floors.length > 1 ? `, on ${laid.floors.length} floors alike in outline` : ''}, ${n2(laid.outline[0])} x ${n2(laid.outline[1])} m inside the outside walls. Every row is ${n2(laid.depth)} m deep along corridors ${n2(laid.corridor)} m wide. It places no door, window or stair: add them to the rooms text.`,
    `Added by Grid (its own sizes, not code figures): ${addedWords.join(', ')}. A spare room closes a row the brief's rooms do not fill.`,
    ...(laid.touch.wished === 0 ? [] : [`Rooms the brief wants to touch or not: ${laid.touch.held} of ${laid.touch.wished} wishes hold.`]),
    ...(notKept.length === 0 ? ['Every size asked for is kept.'] : [`Sizes not kept (${notKept.length}):`, ...notKept.slice(0, LISTED).map((x) => `  ${x.text}`), ...(notKept.length > LISTED ? [`  and ${notKept.length - LISTED} more, each in layout.notKept.`] : [])]),
    ...(notPlaced.length === 0 ? [] : [`Not placed (${notPlaced.length}):`, ...notPlaced.map((x) => `  ${x}`)]),
    ...(textLines.length <= LISTED ? ['The rooms text written, to change and write again:', ...textLines.map((line) => `  ${line}`)] : [`The rooms text written (${textLines.length} lines) is in layout.rooms: change it and write it again.`]),
  ]
  const data: LayoutData = {
    shape, rooms: laid.text, outline: laid.outline, added: null, notKept, notPlaced, touch: laid.touch,
    arrangement, floors: laid.floors.length, addedRooms: added.map((p) => ({ id: p.id, name: p.name, kind: p.added! })),
  }
  return { done, layout: data, lines: [...done.lines, ...lines] }
}

/** CMD-72: one option of a brief, written into its own file. */
export interface OptionData {
  readonly file: string
  readonly arrangement: Arrangement
  readonly shape: LayoutShape
  readonly outline: readonly [number, number]
  readonly floors: number
  readonly rooms: number
  readonly notKept: number
  readonly met: number
  readonly missed: number
  /** The brief's lines this option misses, in their words. */
  readonly missedLines: readonly string[]
}

/** CMD-72: the options of one brief, by count: the arrangement asked (rows when none) first, the others, then the first with the other shape. */
export function optionsOf(count: number, shape: LayoutShape, first: Arrangement = 'rows'): ReadonlyArray<{ readonly arrangement: Arrangement; readonly shape: LayoutShape }> {
  const order = [first, ...ARRANGEMENTS.filter((a) => a !== first)].map((arrangement) => ({ arrangement, shape }))
  return [...order, { arrangement: first, shape: shape === 'tidy' ? ('sizes' as const) : ('tidy' as const) }].slice(0, count)
}

/** CMD-72: the option files beside the plan: `<plan>-option-a.json` and on. */
export function optionFile(planFile: string, k: number): string {
  const ext = path.extname(planFile)
  return `${planFile.slice(0, planFile.length - ext.length)}-option-${String.fromCharCode(97 + k)}${ext || '.json'}`
}

/**
 * CMD-72: `count` options of the brief beside `planFile`, each laid out in its own arrangement and
 * written into its own file beside the plan with the brief copied beside it, each change logged
 * in that file's own log. The plan itself is not changed. An option file there already is refused,
 * before anything is written, unless `replace`.
 */
export function writeOptions(
  project: Project,
  planFile: string,
  shape: LayoutShape,
  count: number,
  options: LayoutAsked & { readonly made: { readonly tool: string; readonly via: string } },
): { readonly first: { readonly done: WriteDone; readonly layout: LayoutData }; readonly options: readonly OptionData[]; readonly lines: readonly string[] } {
  if (!Number.isInteger(count) || count < 2 || count > limit('layoutOptions')) throw new RoomsRefused('rooms/layout', `No options were written: options takes 2 to ${limit('layoutOptions')}, the most an options sheet prints side by side.`)
  project.resolve(planFile)
  briefOf(project, planFile)
  const briefBytes = project.readBytes(briefFileOf(planFile), PLAN_FILE_MAX_BYTES)
  const files = Array.from({ length: count }, (_, k) => optionFile(planFile, k))
  for (const file of files) {
    refusePlanTarget(project, file)
    if (options.replace !== true && project.exists(file)) throw new RoomsRefused('rooms/layout', `No options were written: ${q(project.relative(project.resolve(file)))} holds a plan already. Pass replace to write the options over it, or name another plan.`)
  }
  let first: { readonly done: WriteDone; readonly layout: LayoutData } | null = null
  const written: OptionData[] = []
  optionsOf(count, shape, options.arrangement).forEach((variant, k) => {
    const file = files[k]!
    withPlanLock(project, file, () => {
      const before = readRevision(project, file)
      project.writeFile(briefFileOf(file), briefBytes)
      const laid = writeLayout(project, file, variant.shape, { replace: true, brief: options.brief, arrangement: variant.arrangement, floors: options.floors })
      recordChange(project, file, before, options.made)
      first ??= laid
      const lines = laid.done.brief.lines
      written.push({
        file: laid.done.written,
        arrangement: variant.arrangement,
        shape: variant.shape,
        outline: laid.layout.outline,
        floors: laid.layout.floors,
        rooms: laid.done.result.rooms.length,
        notKept: laid.layout.notKept.length,
        met: lines.filter((line) => line.state === 'met').length,
        missed: lines.filter((line) => line.state === 'missed').length,
        missedLines: lines.filter((line) => line.state === 'missed').map((line) => line.text),
      })
    })
  })
  const lines = [
    `${count} options of the brief (${q(project.relative(project.resolve(briefFileOf(planFile))))}), each in its own file with the brief beside it; ${q(project.relative(project.resolve(planFile)))} is not changed:`,
    ...written.map((o) => `  ${q(o.file)}: ${o.arrangement}${o.shape === 'sizes' ? ', every size kept' : ''}, ${n2(o.outline[0])} x ${n2(o.outline[1])} m${o.floors > 1 ? ` on ${o.floors} floors` : ''}; the brief: ${o.met} met, ${o.missed} missed; ${o.notKept === 0 ? 'every size kept' : `${o.notKept} size${o.notKept === 1 ? '' : 's'} not kept`}.`),
    'Change one by naming it as plan, compare two with grid_compare, and print them side by side with grid_sheet layout=options.',
  ]
  return { first: first!, options: written, lines }
}
