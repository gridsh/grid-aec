/**
 * CNT-70: lights put in rooms. `addLights` (`grid_add_item every_room` or `rooms`) puts one light in
 * every room, or in each room named, in one change: a ceiling light or a pendant at the room's
 * middle (the point farthest from its walls, so an L-shaped room's light is in the room), hung from
 * its ceiling, its underside the room's height less its own; a wall light against the side
 * `against` names, at its own or its library entry's elevation. `hungFromCeiling` hangs a single
 * ceiling light or pendant the same way when it is given no elevation, so it never stands on the
 * floor. The room's height is read when the light is placed and written as the item's elevation.
 *
 * Every light is placed by rooms text's own reading of its words (`placeItem`), so a light added
 * here reads back as an item line. Pure: a survey in, a patch out.
 */
import { floorOf, hangsFromCeiling, indexPlan, isLightKind, itemKindWord, itemRoom, planFloors, poleOfInaccessibility, roomHeightOf, roomShapes, type FloorPlan, type Item } from '@ongrid/floorplan/geometry'
import type { FactValue, LibraryItem } from '@ongrid/floorplan/types/floorplan'
import type { Library } from '@ongrid/floorplan/library'
import { ItemRefused, placeItem, type ItemMade, type ItemSide, type ItemWords } from '@ongrid/floorplan/rooms'
import { quoted } from '../fs/projectFiles'
import type { Survey } from '../quantities/survey'
import { emptyPatch, listed, readingAfter, type Patch } from './edits'
import type { AddItemRequest } from './items'
import { EditRefused } from './refused'

/** What a call says about the lights to put in rooms. */
export interface LightsRequest {
  /** A library entry or a kind of light: `ceiling-light`, `pendant-light`, `wall-light`, or a plain word for one (`lamp`). */
  readonly name: string
  /** The rooms to light, by id. Left out, every room (of `floor`, when given) but the outdoor spaces. */
  readonly rooms?: readonly string[]
  readonly floor?: string
  /** A wall light's side of each room. */
  readonly against?: ItemSide
  readonly label?: string
  readonly size?: readonly [number, number]
  readonly height?: number
  /** Metres from each room's floor to the light's underside, in place of hanging it from the ceiling. */
  readonly elevation?: number
  readonly facts?: Readonly<Record<string, FactValue>>
}

const n2 = (value: number): string => value.toFixed(2)
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:?]$/.test(text) ? '' : '.'}`

/** The item its words give, or the refusal as an edit's. */
function placed(plan: FloorPlan, words: ItemWords, library: Library): ItemMade {
  try {
    return placeItem(plan, words, library)
  } catch (error) {
    if (error instanceof ItemRefused) throw new EditRefused(sentence(error.message))
    throw error
  }
}

/** The room's height, floor to ceiling, as the drawing's checks read it; null when none is known. */
function ceilingOf(plan: FloorPlan, room: Parameters<typeof roomHeightOf>[0]): number | null {
  if (room === null) return null
  const floor = planFloors(plan).find((f) => f.id === floorOf(room))
  return roomHeightOf(room, indexPlan(plan), floor?.height)
}

/** The elevation that hangs an item from the ceiling of the room it is in: the room's height less its own, never below the floor. */
const hungAt = (ceiling: number, item: Pick<Item, 'height'>): number => Math.round(Math.max(0, ceiling - item.height) * 1e9) / 1e9 + 0

/**
 * A single ceiling light or pendant given no elevation, hung from the ceiling of the room it goes
 * in; every other request as it is. A request that cannot be placed is left as it is, for
 * `addItem` to refuse in its own words.
 */
export function hungFromCeiling(plan: FloorPlan, library: Library, request: AddItemRequest): AddItemRequest {
  if (request.elevation !== undefined) return request
  let made: ItemMade
  try {
    made = placeItem(plan, {
      id: request.id ?? request.name,
      name: request.name,
      ...(request.size === undefined ? {} : { size: request.size }),
      ...(request.height === undefined ? {} : { height: request.height }),
      ...(request.room === undefined ? {} : { room: request.room }),
      ...(request.against === undefined ? {} : { against: request.against }),
      ...(request.at === undefined ? {} : { at: request.at }),
      ...(request.floor === undefined ? {} : { floor: request.floor }),
      ...(request.against === undefined && request.at === undefined ? { at: [0, 0] as const } : {}),
    }, library)
  } catch {
    return request
  }
  if (!hangsFromCeiling(made.item.kind) || made.item.elevation !== undefined) return request
  const room = request.room !== undefined && request.at === undefined ? (plan.rooms.find((r) => r.id === request.room) ?? null) : itemRoom(made.item, roomShapes(indexPlan(plan)))
  const ceiling = ceilingOf(plan, room)
  return ceiling === null ? request : { ...request, elevation: hungAt(ceiling, made.item) }
}

/** The light kind a name places (a library entry, a kind or a plain word for one), or null for a name that is no light. */
export function lightKindOf(plan: FloorPlan, library: Library, name: string): string | null {
  try {
    const kind = placeItem(plan, { id: 'light', name, at: [0, 0] }, library).item.kind
    return isLightKind(kind) ? kind : null
  } catch {
    return null
  }
}

/** One light per room: every room named, or every room of the plan (or its floor) but the outdoor spaces. */
export function addLights(survey: Survey, library: Library, request: LightsRequest): Patch {
  const plan = survey.plan
  const index = indexPlan(plan)
  const shapes = roomShapes(index)
  const sized = {
    ...(request.size === undefined ? {} : { size: request.size }),
    ...(request.height === undefined ? {} : { height: request.height }),
    ...(request.label === undefined ? {} : { label: request.label }),
  }
  const kind = placed(plan, { id: 'light', name: request.name, at: [0, 0], ...sized }, library).item.kind
  if (!isLightKind(kind)) throw new EditRefused(`every_room and rooms put one light in each room: ${quoted(request.name)} is a ${itemKindWord(kind)}, not a light. Give ceiling-light, pendant-light or wall-light, or place it room by room.`)
  const hung = hangsFromCeiling(kind)
  if (!hung && request.against === undefined) throw new EditRefused('A wall light goes against a side of each room: give against (north, east, south or west).')
  if (hung && request.against !== undefined) throw new EditRefused(`A ${itemKindWord(kind)} hangs at each room's middle: leave against out, or give wall-light.`)

  const named = request.rooms !== undefined
  const targets = named
    ? request.rooms!.flatMap((id) => plan.rooms.filter((r) => r.id === id))
    : plan.rooms.filter((room) => request.floor === undefined || floorOf(room) === request.floor)
  if (targets.length === 0) throw new EditRefused(request.floor === undefined ? 'The plan has no rooms to light.' : `Floor ${quoted(request.floor)} has no rooms to light.`)

  const taken = new Set([...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.items ?? []), ...(plan.columns ?? [])].map((part) => part.id))
  const lit = new Set((plan.items ?? []).filter((item) => item.kind === kind).map((item) => itemRoom(item, shapes)?.id).filter((id): id is string => id !== undefined))
  const records: Record<string, unknown>[] = []
  const copies = new Map<string, LibraryItem>()
  const ids: string[] = []
  const hungLines: string[] = []
  const notPlaced: string[] = []
  for (const room of targets) {
    const shape = shapes.find((s) => s.room.id === room.id)?.shape
    // A zone is lit by its room's light; a room Grid cannot draw has no middle or side to light.
    if (shape === undefined) {
      notPlaced.push(`${room.id}: it has no closed outline of its own`)
      continue
    }
    if (!named && room.outdoor !== undefined) {
      notPlaced.push(`${room.id}: an outdoor space`)
      continue
    }
    if (lit.has(room.id)) {
      notPlaced.push(`${room.id}: it holds a ${itemKindWord(kind)} already`)
      continue
    }
    let id = `${kind}-${room.id}`
    for (let n = 2; taken.has(id); n++) id = `${kind}-${room.id}-${n}`
    try {
      let made: ItemMade
      if (hung) {
        const middle = poleOfInaccessibility(shape.polygon, undefined, shape.holes).point
        const words: ItemWords = { id, name: request.name, at: [middle.x, middle.y], room: room.id, ...sized }
        const first = placeItem(plan, words, library)
        const ceiling = ceilingOf(plan, room)
        if (request.elevation === undefined && ceiling === null) {
          notPlaced.push(`${room.id}: Grid knows no height for it, so no ceiling to hang it from (give elevation)`)
          continue
        }
        made = placeItem(plan, { ...words, elevation: request.elevation ?? hungAt(ceiling!, first.item) }, library)
      } else {
        made = placeItem(plan, { id, name: request.name, room: room.id, against: request.against!, ...sized, ...(request.elevation === undefined ? {} : { elevation: request.elevation }) }, library)
      }
      taken.add(id)
      ids.push(id)
      const facts = request.facts === undefined || Object.keys(request.facts).length === 0 ? {} : { properties: { ...request.facts } }
      records.push({ ...made.record, ...facts })
      for (const entry of made.copy) copies.set(entry.name, entry)
      hungLines.push(`${quoted(id)} in ${quoted(room.name || room.id)} ${n2(made.item.elevation ?? 0)} m up`)
    } catch (error) {
      if (!(error instanceof ItemRefused)) throw error
      notPlaced.push(`${room.id}: ${error.message.replace(/\.$/, '')}`)
    }
  }
  if (ids.length === 0) throw new EditRefused(`No room took a ${itemKindWord(kind)}: ${notPlaced.join('; ')}.`)

  const patch: Patch = { ...emptyPatch([]), addItems: records, ...(copies.size === 0 ? {} : { addLibrary: [...copies.values()].map((entry) => ({ ...entry })) }) }
  const after = readingAfter(plan, patch)
  const first = (after.items ?? []).find((item) => item.id === ids[0])
  const size = first === undefined ? '' : ` (${n2(first.size[0])} × ${n2(first.size[1])} m, ${n2(first.height)} m high)`
  const said = [
    `Put ${ids.length} × ${itemKindWord(kind)}${size} in ${ids.length === 1 ? 'one room' : `${ids.length} rooms`}, ${hung ? "each at its room's middle, hung from its ceiling" : `each against its room's ${request.against} side`}: ${listed(hungLines, 8)}.`,
    ...(notPlaced.length === 0 ? [] : [`Left out: ${listed(notPlaced, 8)}.`]),
    'Each is a point: it takes no floor and is in no item\'s way. A GLB export writes each as a light.',
    ...(copies.size === 0 ? [] : [`The plan now holds ${[...copies.keys()].map(quoted).join(', ')} in its own library, so it reads the same without the library folder.`]),
  ]
  return { ...patch, said, extra: { item: ids[0]!, placed: ids, fits: true, worthALook: [], notPlaced } }
}
