/**
 * WRT-72: a door, window or doorless opening added to a plan that already has its walls: "put a
 * door in the bathroom's north wall", "a window in the kitchen, 0.6 from the east side", "a door
 * between the hall and the living room". It goes in one side of a room, or in the wall two rooms
 * share, placed the way rooms text places an opening (centred, or a distance from a side) and
 * refused the way `changeOpening` refuses one: no wall there, a dividing line, a curved wall, no
 * free stretch of the width. Nothing is rewritten: the patch only adds the one opening.
 *
 * LVL-38: in a wall that rises through floors (C19), the opening goes on the room's floor: it names
 * that floor (its sill measured from there), its height is held to that floor's part of the wall,
 * and only the openings at that height take up the wall's stretches.
 */
import { dot, doorKindOf, floorOf, floorRise, floorStretchHeight, handingFromRooms, kindFits, kindWords, sub, swingNeeds, tolerance, wallAxis, type HandSide, type Opening, type Wall } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, placeOf, said as sentence, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { DOOR_KINDS, WINDOW_KINDS, type OpeningKind } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import { surveyPlan, type Survey } from '../quantities/survey'
import { emptyPatch, freeStretches, freeWithin, heightThatFits, openingFitRefused, refuseCurved, wallOnSide, type Direction, type Patch } from './edits'
import { idHolder } from './holder'
import { freshId, usedIds } from './merge'
import { EditRefused, warned, type EditRefusalCode } from './refused'
import { COMPASS, r3, roomFaceAlong } from './seat'

/**
 * The size a new opening has when the request gives none: rooms text's own defaults, and MSG-44,
 * the plan's place's (a 3 ft by 6 ft 8 in door in the United States).
 */
function defaultsFor(plan: Survey['plan']): Record<Opening['type'], { readonly width: number; readonly height: number; readonly sill: number }> {
  const { door, window } = placeOf(plan).sizes
  return { door: { ...door, sill: 0 }, window, opening: { ...door, sill: 0 } }
}

export interface AddOpeningRequest {
  readonly type: Opening['type']
  /** The room whose side it goes in; with `between`, the first of the two rooms. */
  readonly room: string
  readonly side?: Direction
  /** A second room: the opening goes in the wall the two rooms share. */
  readonly between?: string
  /** A side of `room` its place is measured from, with `distance`. */
  readonly from?: Direction
  readonly distance?: number
  readonly width?: number
  readonly height?: number
  readonly sill?: number
  readonly kind?: OpeningKind
  /** A door: the room id it opens into, or "outside". */
  readonly opensInto?: string
  readonly hinged?: HandSide
  readonly seenFrom?: string
  readonly id?: string
}

/** MSG-11: a sentence of the message files, in English as the edits answer. */
const say = (key: MessageKey, values?: Record<string, Value>): string => english(sentence(key, values))
const refusalOf = (code: EditRefusalCode, key: MessageKey, values?: Record<string, Value>): EditRefused => new EditRefused(say(key, values), code)
const refuse = (code: EditRefusalCode, key: MessageKey, values?: Record<string, Value>): never => {
  throw refusalOf(code, key, values)
}

const sideName = (side: unknown): string | null => (typeof side === 'object' && side !== null && 'room' in side ? (side as { room: string }).room : side === 'outside' ? 'outside' : null)

/** The stretch of a wall, from its start, a room's sides on it cover. */
function coveredBy(survey: Survey, roomId: string, wall: Wall): [number, number] | null {
  const axis = wallAxis(wall)
  const along = survey.byId.get(roomId)!.edges.filter((edge) => edge.wall?.id === wall.id).flatMap((edge) => [dot(sub(edge.from, axis.start), axis.dir), dot(sub(edge.to, axis.start), axis.dir)])
  return along.length === 0 ? null : [Math.min(...along), Math.max(...along)]
}

/** WRT-123: how far apart two rooms are at the nearest, from their inside outlines. */
function apart(survey: Survey, a: string, b: string): number {
  const ring = (id: string): readonly { x: number; y: number }[] => survey.byId.get(id)!.polygon
  const toSegment = (p: { x: number; y: number }, s: { x: number; y: number }, e: { x: number; y: number }): number => {
    const dx = e.x - s.x
    const dy = e.y - s.y
    const along = dx * dx + dy * dy
    const k = along === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / along))
    return Math.hypot(p.x - (s.x + k * dx), p.y - (s.y + k * dy))
  }
  const nearest = (from: readonly { x: number; y: number }[], to: readonly { x: number; y: number }[]): number =>
    Math.min(Infinity, ...from.flatMap((p) => to.map((s, i) => toSegment(p, s, to[(i + 1) % to.length]!))))
  const one = ring(a)
  const two = ring(b)
  return one.length === 0 || two.length === 0 ? 0 : Math.min(nearest(one, two), nearest(two, one))
}

/** The one wall two rooms share and the stretch of it they share. */
function sharedWall(survey: Survey, a: string, b: string): { wall: Wall; lo: number; hi: number } {
  const roomName = (id: string): Value => name(survey.byId.get(id)!.facts.name)
  const wallsOf = (id: string): Wall[] => [...new Set(survey.byId.get(id)!.edges.flatMap((edge) => (edge.wall === null ? [] : [edge.wall])))]
  const inB = new Set(wallsOf(b).map((wall) => wall.id))
  const shared = wallsOf(a).filter((wall) => inB.has(wall.id)).flatMap((wall) => {
    const one = coveredBy(survey, a, wall)
    const two = coveredBy(survey, b, wall)
    if (one === null || two === null) return []
    const lo = Math.max(one[0], two[0])
    const hi = Math.min(one[1], two[1])
    return hi - lo > tolerance('noLength') ? [{ wall, lo, hi }] : []
  })
  if (shared.length === 0) refuse('edit/no-shared-wall', 'edit.refused.noSharedWall', { a: roomName(a), b: roomName(b), gap: num(apart(survey, a, b).toFixed(2)) })
  if (shared.length > 1) refuse('call/arguments', 'edit.addOpening.sharedMany', { a: roomName(a), b: roomName(b), count: shared.length, walls: shared.map((one) => quoted(one.wall.id)).join(', ') })
  const only = shared[0]!
  if (only.wall.virtual === true) refuse('edit/dividing-line', 'edit.refused.dividingLine.between', { a: roomName(a), b: roomName(b), thickness: num(only.wall.thickness.toFixed(2)) })
  refuseCurved([only.wall], 'placeOpening')
  return only
}

export function addOpening(survey: Survey, request: AddOpeningRequest): Patch {
  const plan = survey.plan
  const { type } = request
  if (request.between !== undefined && request.side !== undefined) refuse('call/arguments', 'edit.addOpening.sideOrBetween')
  if (request.between === undefined && request.side === undefined) refuse('call/arguments', 'edit.addOpening.where')
  if (request.between === request.room) refuse('call/arguments', 'edit.addOpening.sameRoom')
  if (request.distance !== undefined && request.from === undefined) refuse('call/arguments', 'edit.addOpening.distanceNeedsFrom')
  if (request.from !== undefined && request.distance === undefined) refuse('call/arguments', 'edit.addOpening.fromNeedsDistance')
  if (type !== 'door' && (request.opensInto !== undefined || request.hinged !== undefined)) refuse('call/arguments', `edit.opening.onlyDoor.${type}`)
  if (request.seenFrom !== undefined && request.hinged === undefined) refuse('call/arguments', 'edit.opening.seenFromNeedsHinged')
  if (request.kind !== undefined && !kindFits(type, request.kind)) {
    if (type === 'opening') refuse('call/arguments', 'edit.opening.kindNone')
    refuse('call/arguments', 'edit.opening.kindNot', { type, kind: request.kind, kinds: (type === 'door' ? DOOR_KINDS : WINDOW_KINDS).join(', ') })
  }

  const target = request.between !== undefined ? sharedWall(survey, request.room, request.between) : wallOnSide(survey, request.room, request.side!)
  const wall = target.wall
  const where = request.between !== undefined ? say('edit.addOpening.where.between', { a: name(survey.byId.get(request.room)!.facts.name), b: name(survey.byId.get(request.between)!.facts.name) }) : say('edit.addOpening.where.side', { side: request.side!, room: name(survey.byId.get(request.room)!.facts.name) })
  // LVL-38: the room's floor, and on a wall through floors where that floor's part of it starts.
  const roomFloor = floorOf(plan.rooms.find((r) => r.id === request.room)!)
  // The wall as the plan states it: a floor's survey holds its own stretch of a wall through floors.
  const whole = plan.walls.find((w) => w.id === wall.id) ?? wall
  const through = whole.through !== undefined && whole.through !== floorOf(whole)
  const rise = through ? floorRise(plan, whole, roomFloor) ?? 0 : 0
  const standing = through ? floorStretchHeight(plan, whole, rise === 0 ? floorOf(whole) : roomFloor) ?? wall.height : wall.height
  const size = defaultsFor(plan)[type]
  const width = request.width ?? size.width
  const sill = request.sill ?? size.sill
  // WRT-123: a height above the wall at its sill is the person's choice: made as tall as fits, and warned.
  const heightAsked = request.height ?? Math.min(size.height, standing)
  const onFloor = through ? say('edit.addOpening.onFloor', { floor: name(rise === 0 ? floorOf(whole) : roomFloor) }) : ''
  const height = heightThatFits({ type, id: request.id ?? '', sill, height: heightAsked, wall: standing, where: onFloor }).height
  const axis = wallAxis(wall)

  const guessed: string[] = []
  let offset: number
  let placed: string
  let anchor: { from: Direction; room: string } | undefined
  if (request.from !== undefined) {
    const from = request.from
    if (Math.abs(dot(axis.dir, COMPASS[from])) < 0.3) {
      const runs = Math.abs(axis.dir.x) > Math.abs(axis.dir.y) ? 'east-west' : 'north-south'
      refuse('call/arguments', 'edit.opening.runs', { wall: name(wall.id), runs: say(runs === 'east-west' ? 'edit.opening.runs.ew' : 'edit.opening.runs.ns'), ends: say(runs === 'east-west' ? 'edit.opening.ends.ew' : 'edit.opening.ends.ns'), from })
    }
    const face = roomFaceAlong(survey, request.room, wall, from, (target.lo + target.hi) / 2)
    if (face === null) throw refusalOf('call/arguments', 'edit.opening.noFace', { room: name(survey.byId.get(request.room)!.facts.name), wall: name(wall.id) })
    const distance = request.distance!
    offset = dot(axis.dir, COMPASS[from]) > 0 ? face - distance - width : face + distance
    anchor = { from, room: request.room }
    placed = say('edit.addOpening.placed.from', { distance: num(distance.toFixed(2)), from, room: name(survey.byId.get(request.room)!.facts.name) })
  } else {
    offset = (target.lo + target.hi) / 2 - width / 2
    placed = say('edit.addOpening.placed.centred', { where })
    guessed.push(`The ${type} is centred ${where}: pass from and distance to place it.`)
  }

  // A wall that is shared must hold it on the stretch both rooms have.
  const joint = tolerance('joint')
  if (request.between !== undefined && (offset < target.lo - joint || offset + width > target.hi + joint) && target.hi - target.lo >= width - joint) {
    refuse('edit/opening-fit', 'edit.addOpening.sharedOnly', { type, width: num(width.toFixed(2)), placed, from: num(offset.toFixed(2)), to: num((offset + width).toFixed(2)), wall: name(wall.id), lo: num(target.lo.toFixed(2)), hi: num(target.hi.toFixed(2)) })
  }
  // WRT-123: within the room's side, between the walls that meet it there: an opening past them would stand in them.
  const free = freeWithin(freeStretches(plan, whole, '', through ? [rise + sill, rise + sill + height] : undefined), target.lo, target.hi)
  if (!free.some(([lo, hi]) => offset >= lo - joint && offset + width <= hi + joint)) throw openingFitRefused({ type, width, placed, offset, where, hint: 'place' }, wall, free)

  const used = usedIds(survey)
  if (request.id !== undefined && used.has(request.id)) refuse('edit/refused', 'edit.addOpening.idTaken', { id: name(request.id), holder: idHolder(plan, request.id) })
  const id = request.id ?? freshId(used, `${type}-${request.room}-${request.between ?? request.side}`)
  const record: Record<string, unknown> = { id, wall: wall.id, type, offset: r3(offset), width: r3(width), sill: r3(sill), height: r3(height) }
  if (rise !== 0) record['floor'] = roomFloor
  if (request.kind !== undefined) record['kind'] = request.kind
  if (anchor !== undefined) record['anchor'] = anchor
  const label = `${type} ${quoted(id)}`
  const said = [`New ${label}, ${width.toFixed(2)} m wide, ${placed} on wall ${quoted(wall.id)}${request.from !== undefined ? ` (${where})` : ''}${rise !== 0 ? `, on floor ${quoted(roomFloor)}` : ''}.`]
  if (request.kind !== undefined) said.push(`${label} is a ${kindWords(type === 'door' ? 'door' : 'window', request.kind)}.`)

  if (type === 'door') {
    const trial = (extra: Record<string, unknown>) => ({ ...plan, openings: [...plan.openings, { ...record, ...extra } as unknown as Opening] })
    if (request.opensInto !== undefined) {
      const sides = surveyPlan(trial({})).facts.openings.get(id)?.sides.map(sideName) ?? []
      const at = sides.indexOf(request.opensInto)
      if (at < 0) {
        const names = sides.map((one) => (one === null ? sentence('edit.opening.side.nothing') : name(one)))
        refuse('call/arguments', 'edit.addOpening.opensInto', { sides: joined(names, 'join.and') })
      }
      record['swing'] = at === 0 ? 'left' : 'right'
      if (swingNeeds(doorKindOf(request.kind ?? null)).hinge) record['hinge'] = 'start'
      said.push(`${label} opens into ${request.opensInto === 'outside' ? 'the outside' : quoted(survey.facts.rooms.get(request.opensInto)?.name ?? request.opensInto)}.`)
    }
    if (request.hinged !== undefined) {
      if (record['swing'] === undefined) refuse('call/arguments', 'edit.addOpening.hingedNeedsSwing')
      const handing = handingFromRooms(trial({}) as never, record as unknown as Opening, { hinged: request.hinged, ...(request.seenFrom !== undefined ? { seenFrom: request.seenFrom } : request.opensInto !== undefined ? { seenFrom: request.opensInto } : {}) })
      if ('refused' in handing) throw new EditRefused(handing.refused)
      if (handing.hinge !== undefined) record['hinge'] = handing.hinge
      said.push(`${label} is hinged on the ${request.hinged} as seen from ${request.seenFrom === undefined ? 'the room it opens into' : request.seenFrom === 'outside' ? 'the outside' : quoted(survey.facts.rooms.get(request.seenFrom)?.name ?? request.seenFrom)}.`)
    }
    if (record['swing'] === undefined && (request.kind === undefined || swingNeeds(doorKindOf(request.kind)).hinge)) {
      guessed.push(`${label} has no swing drawn yet: grid_change_opening with opens_into and hinged hangs it, or a kind such as sliding or folding if it is not one swinging leaf.`)
    }
  }
  // The warning names the opening by the id it is given.
  return warned({ ...emptyPatch(said), guessed, addOpenings: [record] }, heightThatFits({ type, id, sill, height: heightAsked, wall: standing, where: onFloor }).warnings)
}
