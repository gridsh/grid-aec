/**
 * CMD-75: a zone marked inside one open room, without drawing a wall: the bar, the dining and the
 * window seats of one large lounge, each named, given a use and measured. A zone is a zone as
 * CNT-8 reads one (`partOf`, `geometry/zones.ts`): a room that names its room, bounded by the
 * room's walls where it runs along them and by dividing lines of its own elsewhere, so every
 * reader that measures, counts or draws a zone (`grid_areas`, the seat count, `grid_count`, the
 * drawing, the sheet) reads it with nothing of its own.
 *
 * Where the zone is comes as an outline (its corners in plan metres, anywhere in the room) or as
 * a strip of the room along one of its sides, by its depth from that side's inside face or by the
 * share of the room's floor it takes. Each side of the zone that lies on a side of the room lists
 * that side's wall; every other side is a dividing line, which runs on to the centre line of a
 * wall it ends on, as a merge's and a split's lines do, so the corners Grid works out are the ones
 * given. A zone marked again by its id is drawn anew, its old lines taken out; `removeZone` takes
 * a zone out with the lines only it lists.
 *
 * Pure: a survey in, a patch out.
 */
import { english, name as sayName, num, said as sentence, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import { indexPlan, intersectLines, roomZones, signedArea, sub, tolerance, wallAxis, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { cutOutline, multiArea, piecesAsRings, ringOf } from '@ongrid/floorplan/geometry/polygons'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import { planAreas } from '../quantities/areas'
import { planSeating } from '../quantities/seats'
import { surveyPlan, type Survey, type SurveyRoom } from '../quantities/survey'
import type { Direction, Patch, RoomChange } from './edits'
import { planAfter } from './after'
import { freshId, usedIds } from './merge'
import { EditRefused } from './refused'
import { r3 } from './seat'

/** Where the zone is: an outline, or a strip along one side of the room by its depth or its share. */
export type ZonePlace =
  | { readonly outline: readonly (readonly [number, number])[] }
  | { readonly side: Direction; readonly depth: number }
  | { readonly side: Direction; readonly share: number }

export interface ZoneRequest {
  /** The zone's id: a new one, or a zone of the room drawn anew. Made from its name when left out. */
  readonly id?: string
  /** Its name; needed for a new zone. */
  readonly name?: string
  readonly use?: RoomUse
  readonly place: ZonePlace
}

type Geom = Parameters<typeof cutOutline>[1]

/** How far a strip's search box reaches past the room on every side, in metres: any length past the room will do. */
const PAST = 1
/** Halvings of the depth that give a share: far finer than any area Grid reports. */
const HALVINGS = 60

const areaOf = (ring: readonly Vec2[]): number => Math.abs(signedArea([...ring]))
const roomGeom = (room: SurveyRoom): Geom => [ringOf(room.polygon), ...room.holes.map((hole) => ringOf(hole))]
const floorOfRoom = (room: SurveyRoom): number => areaOf(room.polygon) - room.holes.reduce((sum, hole) => sum + areaOf(hole), 0)
const m2 = (value: number): string => `${value.toFixed(2)} m²`
const metres = (value: number): string => `${value.toFixed(2)} m`
/** A refusal said from the message files, in English as the edits answer. */
const refused = (key: MessageKey, values?: Values): EditRefused => new EditRefused(english(sentence(key, values)))
const sideWord = (side: Direction): ReturnType<typeof sentence> => sentence(`edit.side.word.${side}` as MessageKey)

/** The part of `ring` inside `geom`, in square metres; null when the shapes cannot be compared. */
function overlapArea(ring: readonly Vec2[], geom: Geom): number | null {
  const pieces = cutOutline('intersection', [ringOf(ring)], [geom])
  return pieces === null ? null : multiArea(pieces)
}

/** A ring without repeated points and without points in line with their neighbours, counter-clockwise. */
function cleaned(points: readonly Vec2[]): Vec2[] {
  const near = tolerance('wallContact')
  let ring = [...points]
  for (let changed = true; changed && ring.length > 3; ) {
    changed = false
    for (let i = 0; i < ring.length && ring.length > 3; i++) {
      const a = ring[(i + ring.length - 1) % ring.length]!
      const p = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      const span = Math.hypot(b.x - a.x, b.y - a.y)
      const off = span === 0 ? 0 : Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / span
      if (Math.hypot(p.x - a.x, p.y - a.y) <= near || off <= near) {
        ring = [...ring.slice(0, i), ...ring.slice(i + 1)]
        changed = true
        i--
      }
    }
  }
  return signedArea(ring) < 0 ? ring.reverse() : ring
}

/** The strip of the room within `depth` of its `side`, as the pieces it falls in. */
function stripOf(room: SurveyRoom, side: Direction, depth: number): { outline: Vec2[]; holes: Vec2[][] }[] | null {
  const xs = room.polygon.map((p) => p.x)
  const ys = room.polygon.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs) - PAST, Math.max(...xs) + PAST, Math.min(...ys) - PAST, Math.max(...ys) + PAST]
  const box = {
    north: [x0, Math.max(...ys) - depth, x1, y1],
    south: [x0, y0, x1, Math.min(...ys) + depth],
    east: [Math.max(...xs) - depth, y0, x1, y1],
    west: [x0, y0, Math.min(...xs) + depth, y1],
  }[side] as [number, number, number, number]
  const [a, b, c, d] = box
  const rect = [[[a, b], [c, b], [c, d], [a, d]]] as Geom
  const pieces = cutOutline('intersection', roomGeom(room), [rect])
  return pieces === null ? null : piecesAsRings(pieces)
}

/** How far the room runs from its `side` to the far side, in metres. */
function across(room: SurveyRoom, side: Direction): number {
  const values = room.polygon.map((p) => (side === 'north' || side === 'south' ? p.y : p.x))
  return Math.max(...values) - Math.min(...values)
}

/** The zone's outline, counter-clockwise, checked to lie in the room; and what the call asked for, in words. */
function zoneRing(room: SurveyRoom, place: ZonePlace): { ring: Vec2[]; asked: string } {
  const reported = tolerance('areaReported')
  if ('outline' in place) {
    if (place.outline.length < 3) throw refused('edit.zone.fewCorners')
    const ring = cleaned(place.outline.map(([x, y]) => ({ x, y })))
    if (ring.length < 3 || areaOf(ring) < reported) throw refused('edit.zone.noFloor')
    const whole = cutOutline('union', [ringOf(ring)], [])
    if (whole === null || whole.length !== 1 || Math.abs(multiArea(whole) - areaOf(ring)) >= reported) throw refused('edit.zone.crosses')
    const inside = overlapArea(ring, roomGeom(room))
    if (inside === null) throw refused('edit.zone.notCompared', { room: sayName(room.facts.name) })
    const outside = areaOf(ring) - inside
    if (outside >= reported) throw refused('edit.zone.outside', { area: num(outside.toFixed(2)), room: sayName(room.facts.name) })
    return { ring, asked: `by the outline given` }
  }
  const run = across(room, place.side)
  let depth: number
  let asked: string
  if ('depth' in place) {
    depth = place.depth
    if (depth >= run) throw refused('edit.zone.tooDeep', { room: sayName(room.facts.name), run: num(run.toFixed(2)), side: sideWord(place.side), depth: num(depth.toFixed(2)) })
    asked = `${metres(depth)} deep from its ${place.side} side`
  } else {
    if (!(place.share > 0 && place.share < 1)) throw refused('edit.zone.share')
    const want = place.share * floorOfRoom(room)
    let [lo, hi] = [0, run]
    for (let i = 0; i < HALVINGS; i++) {
      const mid = (lo + hi) / 2
      const pieces = stripOf(room, place.side, mid)
      const got = pieces === null ? 0 : pieces.reduce((sum, p) => sum + areaOf(p.outline) - p.holes.reduce((s, h) => s + areaOf(h), 0), 0)
      if (got < want) lo = mid
      else hi = mid
    }
    depth = (lo + hi) / 2
    asked = `${Math.round(place.share * 1000) / 10}% of it, ${metres(depth)} deep from its ${place.side} side`
  }
  const pieces = stripOf(room, place.side, depth)
  if (pieces === null || pieces.length === 0) throw refused('edit.zone.noStrip', { room: sayName(room.facts.name), side: sideWord(place.side) })
  if (pieces.length > 1 || pieces[0]!.holes.length > 0) {
    throw refused('edit.zone.stripSplit', { depth: num(depth.toFixed(2)), side: sideWord(place.side), room: sayName(room.facts.name), parts: pieces.length > 1 ? sentence('edit.zone.stripSplit.parts', { n: pieces.length }) : sentence('edit.zone.stripSplit.ring') })
  }
  return { ring: cleaned(pieces[0]!.outline), asked }
}

/** A side the zone may list: one of its room's walls, or a dividing line of another of its zones, along that face. */
interface Along {
  readonly from: Vec2
  readonly to: Vec2
  readonly wall: Wall
}

/** The wall a side of the zone lies along, or null for a side that needs a dividing line of its own. */
function alongOf(a: Vec2, b: Vec2, sides: readonly Along[]): Wall | null {
  const near = tolerance('wallContact')
  for (const side of sides) {
    const d = sub(side.to, side.from)
    const length = Math.hypot(d.x, d.y)
    if (length < near) continue
    const off = (p: Vec2): number => Math.abs((p.x - side.from.x) * d.y - (p.y - side.from.y) * d.x) / length
    if (off(a) > near || off(b) > near) continue
    const t = (p: Vec2): number => ((p.x - side.from.x) * d.x + (p.y - side.from.y) * d.y) / length
    const [lo, hi] = [Math.min(t(a), t(b)), Math.max(t(a), t(b))]
    if (Math.min(hi, length) - Math.max(lo, 0) > near) return side.wall
  }
  return null
}

/** A point of a dividing line moved along it to the centre line of the wall it ends on. */
function toCentre(p: Vec2, dir: Vec2, wall: Wall): Vec2 {
  if (wall.virtual === true) return p
  const axis = wallAxis(wall)
  return intersectLines({ point: p, dir }, { point: axis.start, dir: axis.dir }) ?? p
}

/** The lines only `zone` lists: its own dividing lines, taken out with it or when it is drawn anew. */
function ownLines(survey: Survey, zoneId: string): string[] {
  const zone = survey.plan.rooms.find((r) => r.id === zoneId)!
  const walls = new Map(survey.plan.walls.map((w) => [w.id, w] as const))
  return [...new Set(zone.boundary)].filter((id) => walls.get(id)?.virtual === true && !survey.plan.rooms.some((r) => r.id !== zoneId && (r.boundary.includes(id) || (r.holes ?? []).some((hole) => hole.includes(id)))))
}

/** Refused when a line about to go holds a door or window. */
function refuseOpeningsOn(survey: Survey, lines: readonly string[]): void {
  const on = survey.plan.openings.filter((o) => lines.includes(o.wall))
  if (on.length > 0) throw refused('edit.zone.lineHolds', { line: sayName(on[0]!.wall), opening: sayName(on[0]!.id) })
}

/** The zone's room, checked to be a room that may hold zones. */
function hostOf(survey: Survey, roomId: string): SurveyRoom {
  const room = survey.byId.get(roomId)
  if (room === undefined) throw refused('edit.zone.notRoom', { id: sayName(roomId) })
  const stated = survey.plan.rooms.find((r) => r.id === roomId)!
  if (room.facts.zoneOf !== undefined || stated.partOf !== undefined) throw refused('edit.zone.inZone', { room: sayName(room.facts.name), of: sayName(room.facts.zoneOf ?? stated.partOf!) })
  if (stated.outdoor !== undefined || stated.void === true) throw refused(stated.void === true ? 'edit.zone.inVoid' : 'edit.zone.inOutdoor', { room: sayName(room.facts.name) })
  if (room.polygon.length < 3) throw refused('edit.zone.noOutline', { room: sayName(room.facts.name) })
  return room
}

/** CMD-75: a zone marked in `roomId` (or drawn anew, when `request.id` is one of its zones). */
export function markZone(survey: Survey, roomId: string, request: ZoneRequest): Patch {
  const room = hostOf(survey, roomId)
  const roomName = quoted(room.facts.name)
  const stated = survey.plan.rooms.find((r) => r.id === roomId)!
  const used = usedIds(survey)
  const existing = request.id === undefined ? undefined : survey.plan.rooms.find((r) => r.id === request.id)
  if (existing !== undefined && existing.partOf !== roomId) {
    throw existing.partOf === undefined ? refused('edit.zone.idIsRoom', { id: sayName(existing.id) }) : refused('edit.zone.ofOther', { zone: sayName(existing.id), of: sayName(existing.partOf), room: sayName(room.facts.name) })
  }
  if (request.id !== undefined && existing === undefined && used.has(request.id)) throw refused('edit.zone.idTaken', { id: sayName(request.id) })
  if (existing === undefined && (request.name === undefined || request.name.trim() === '')) throw refused('edit.zone.needsName')
  const name = request.name ?? existing!.name
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'zone'
  const id = existing?.id ?? request.id ?? freshId(used, base)
  used.add(id)

  const { ring, asked } = zoneRing(room, request.place)
  const reported = tolerance('areaReported')
  // Two zones of one room never share floor (CNT-8 names it): refused here, with the figure.
  const siblings = survey.rooms.filter((r) => r.facts.zoneOf === roomId && r.facts.id !== id && r.polygon.length >= 3)
  for (const other of siblings) {
    const shared = overlapArea(ring, roomGeom(other))
    if (shared !== null && shared >= reported) throw refused('edit.zone.overlaps', { area: num(shared.toFixed(2)), other: sayName(other.facts.name), id: sayName(other.facts.id), room: sayName(room.facts.name) })
  }

  // Each side of the zone along the room's walls (or another zone's line) lists that wall.
  const along: Along[] = [...room.edges, ...siblings.flatMap((r) => r.edges.filter((e) => e.wall?.virtual === true))].flatMap((e) => (e.wall === null ? [] : [{ from: e.from, to: e.to, wall: e.wall }]))
  const sides = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return { a, b, wall: alongOf(a, b, along) }
  })
  const curved = sides.find((s) => s.wall?.arc !== undefined)
  if (curved !== undefined) throw refused('edit.zone.curved', { wall: sayName(curved.wall!.id) })
  const dropped = existing === undefined ? [] : ownLines(survey, id)
  refuseOpeningsOn(survey, dropped)
  for (const line of dropped) used.delete(line)

  const floor = stated.floor
  const boundary: string[] = []
  const addWalls: Record<string, unknown>[] = []
  for (let i = 0; i < sides.length; i++) {
    const side = sides[i]!
    let wallId: string
    if (side.wall !== null) wallId = side.wall.id
    else {
      const dir = sub(side.b, side.a)
      const length = Math.hypot(dir.x, dir.y)
      const unit = { x: dir.x / length, y: dir.y / length }
      const before = sides[(i + sides.length - 1) % sides.length]!.wall
      const after = sides[(i + 1) % sides.length]!.wall
      const start = before === null ? side.a : toCentre(side.a, unit, before)
      const end = after === null ? side.b : toCentre(side.b, unit, after)
      wallId = freshId(used, `${id}-line`)
      used.add(wallId)
      // A dividing line, written as the format fills one in: no thickness, no height (`WALL_DEFAULTS`).
      addWalls.push({ id: wallId, start: [r3(start.x), r3(start.y)], end: [r3(end.x), r3(end.y)], thickness: 0, height: 0, kind: 'interior', virtual: true, ...(floor === undefined ? {} : { floor }) })
    }
    if (boundary[boundary.length - 1] !== wallId) boundary.push(wallId)
  }
  while (boundary.length > 1 && boundary[0] === boundary[boundary.length - 1]) boundary.pop()

  const rooms = new Map<string, RoomChange>()
  const addRooms: Record<string, unknown>[] = []
  if (existing !== undefined) {
    rooms.set(id, { boundary, ...(request.name === undefined ? {} : { name: request.name }), ...(request.use === undefined ? {} : { use: request.use }) })
  } else {
    addRooms.push({ id, name, boundary, ...(request.use === undefined ? {} : { use: request.use }), ...(floor === undefined ? {} : { floor }), partOf: roomId })
  }
  const lines = addWalls.map((w) => w['id'] as string)
  const patch: Patch = {
    walls: new Map(),
    openings: new Map(),
    removeOpenings: new Set(),
    rooms,
    said: [],
    ...(dropped.length === 0 ? {} : { removeWalls: new Set(dropped) }),
    ...(addWalls.length === 0 ? {} : { addWalls }),
    ...(addRooms.length === 0 ? {} : { addRooms }),
  }

  // The zone as every reader will read it: a zone of its room, the size it was given.
  const after = planAfter(survey.plan, patch)
  const fault = roomZones(indexPlan(after)).faults.find((f) => f.zone === id)
  const now = surveyPlan(after)
  const drawn = now.byId.get(id)
  if (fault !== undefined || drawn === undefined || drawn.facts.zoneOf !== roomId || Math.abs(areaOf(drawn.polygon) - areaOf(ring)) >= reported) {
    throw refused('edit.zone.notDrawn', { room: sayName(room.facts.name) })
  }
  const areas = planAreas(now).floors.flatMap((f) => f.rooms)
  const net = areas.find((r) => r.id === id)?.net ?? null
  const roomNet = areas.find((r) => r.id === roomId)?.net ?? null
  const seating = planSeating(now)
  const counted = seating.zones.get(id) ?? { seats: 0, desks: 0, covers: 0 }
  const items = [...seating.itemZones].filter(([, zone]) => zone === id).map(([item]) => item)
  const share = net !== null && roomNet !== null && roomNet > 0 ? net / roomNet : null
  const said = [
    `${existing === undefined ? 'Marked' : 'Drew anew'} the zone ${quoted(name)} (${quoted(id)}${request.use ?? existing?.use ? `, ${request.use ?? existing!.use}` : ''}) in ${roomName}, ${asked}: ${net === null ? 'no area' : m2(net)}${share === null ? '' : `, ${Math.round(share * 1000) / 10}% of the room`}.`,
    lines.length === 0 ? `It runs along the room's walls and lines only, with no line of its own.` : `Its dividing ${lines.length === 1 ? 'line' : 'lines'} ${lines.map((l) => quoted(l)).join(', ')} divide no room: the room keeps its area, and the zone is counted in no total.`,
    items.length === 0 ? `No item stands in it.` : `In it: ${items.length} ${items.length === 1 ? 'item' : 'items'}, ${counted.seats} ${counted.seats === 1 ? 'seat' : 'seats'}, ${counted.desks} ${counted.desks === 1 ? 'desk' : 'desks'} and ${counted.covers} ${counted.covers === 1 ? 'cover' : 'covers'}.`,
  ]
  if (dropped.length > 0) said.push(`Took out its old dividing ${dropped.length === 1 ? 'line' : 'lines'} ${dropped.map((l) => quoted(l)).join(', ')}.`)
  const guessed = existing === undefined && request.id === undefined ? [`The zone's id is ${quoted(id)}, made from its name; pass zone for another.`] : []
  return {
    ...patch,
    said,
    guessed,
    extra: { zone: { id, room: roomId, name, use: request.use ?? existing?.use ?? null, area: net, share: share === null ? null : Math.round(share * 10000) / 10000, lines, items, seats: counted.seats, desks: counted.desks, covers: counted.covers } },
  }
}

/** CMD-75: a zone taken out, with the dividing lines only it lists; its room is as it was. */
export function removeZone(survey: Survey, roomId: string, zoneId: string): Patch {
  const zone = survey.plan.rooms.find((r) => r.id === zoneId)
  if (zone === undefined) throw refused('edit.zone.notRoom', { id: sayName(zoneId) })
  if (zone.partOf !== roomId) throw zone.partOf === undefined ? refused('edit.zone.isRoom', { zone: sayName(zone.name) }) : refused('edit.zone.ofOther', { zone: sayName(zone.name), of: sayName(zone.partOf), room: sayName(roomId) })
  const lines = ownLines(survey, zoneId)
  refuseOpeningsOn(survey, lines)
  return {
    walls: new Map(),
    openings: new Map(),
    removeOpenings: new Set(),
    rooms: new Map(),
    removeRooms: new Set([zoneId]),
    ...(lines.length === 0 ? {} : { removeWalls: new Set(lines) }),
    said: [`Took the zone ${quoted(zone.name)} (${quoted(zoneId)}) out of ${quoted(zone.partOf)}${lines.length === 0 ? '' : `, with its dividing ${lines.length === 1 ? 'line' : 'lines'} ${lines.map((l) => quoted(l)).join(', ')}`}; the room is as it was.`],
    extra: { zone: { id: zoneId, room: zone.partOf, removed: true, lines } },
  }
}
