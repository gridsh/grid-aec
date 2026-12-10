/**
 * Rooms changed along a curve (CMD-135): a room with a curved side split radially
 * (`grid_split_room` with `at`), and a room built along a stretch of a curved wall
 * (`grid_add_room` with `curve`).
 *
 * A curved wall is traced whole in every room that lists it (`room.ts`), so a room's corner can
 * never fall part way along one: where a new wall meets a curve, the curve is cut there, each
 * piece an arc round the same centre, and every room that listed it lists its pieces in the order
 * its outline meets them. The longest piece keeps the wall's id (CNT-59). The doors and windows
 * on it move to their piece; one a new wall would land in is refused by name.
 *
 * Pure: a survey in, a patch out.
 */
import { curveFault, curvePointAt, limit, planHasPhases, pointInPolygon, tolerance, wallCurve, wallLength, withPatterns, type Opening, type Vec2, type Wall, type WallCurve } from '@ongrid/floorplan/geometry'
import { alongCurve, curvePieces, rayMeetsWall, type CurvePiece } from '@ongrid/floorplan/geometry/curveEdits'
import { english, joined, name, num, said as sentence, type Value } from '@ongrid/floorplan/messages'
import { heightStated, placeFacts, ROOFED_BY_KIND, statedWall, wallWithEnds, type OutdoorKind } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan, type Survey } from '../quantities/survey'
import { planAfter, roomNets } from './after'
import { roomSides } from './curveWall'
import type { OpeningChange, Patch, RoomChange } from './edits'
import { idHolder } from './holder'
import { ccwBoundary, freshId, pieceIds, usedIds } from './merge'
import { checkOutdoor, RAILING_THICKNESS } from './addRoom'
import { designWarning, EditRefused, LEAST_ROOM_SIDE, warned, type DesignWarning, type EditRefusalCode } from './refused'
import { r3 } from './seat'

type Pair = [number, number]
type WallChange = Patch['walls'] extends ReadonlyMap<string, infer C> ? C : never

const r6 = (value: number): number => Number(value.toFixed(6)) + 0
const m2 = (value: number): Value => num(value.toFixed(2))
const pairOf = (p: Vec2): Pair => [r3(p.x), r3(p.y)]
const refuse = (key: Parameters<typeof sentence>[0], values: Parameters<typeof sentence>[1] = {}, code: EditRefusalCode = 'edit/refused'): never => {
  throw new EditRefused(english(sentence(key, values)), code)
}

/** A piece of a cut curve with the id it is written under. */
type NamedPiece = CurvePiece & { readonly id: string }

/** The curved wall of a room a change works along: the one named, or its only one. */
function curveOfRoom(survey: Survey, roomId: string, named: string | undefined): { wall: Wall; curve: WallCurve } {
  const room = survey.plan.rooms.find((r) => r.id === roomId)!
  const listed = [...room.boundary, ...(room.holes ?? []).flat()]
  const curved = survey.plan.walls.filter((w) => w.arc !== undefined && listed.includes(w.id))
  const room_ = name(room.name)
  if (named !== undefined) {
    const wall = survey.plan.walls.find((w) => w.id === named)
    if (wall === undefined || !listed.includes(named)) refuse('edit.curveRoom.refused.notAlong', { wall: name(named), room: room_ })
    if (wall!.arc === undefined) refuse('edit.curveRoom.refused.straight', { wall: name(named), room: room_ })
  } else if (curved.length === 0) refuse('edit.curveRoom.refused.noCurve', { room: room_ })
  else if (curved.length > 1) refuse('edit.curveRoom.refused.whichCurve', { room: room_, walls: joined(curved.map((w) => name(w.id)), 'join.comma', 'join.or') })
  const wall = named !== undefined ? survey.plan.walls.find((w) => w.id === named)! : curved[0]!
  const fault = curveFault(wall)
  if (fault !== null) throw new EditRefused(english(fault.said))
  return { wall, curve: wallCurve(wall)! }
}

/**
 * A curved wall cut at `cuts`, as a patch's parts: the piece that keeps its id changed, the others
 * added as their file will hold them, each with the wall's own stated values and its arc.
 */
function cutCurve(wall: Wall, pieces: readonly NamedPiece[]): { change: WallChange | null; add: Record<string, unknown>[] } {
  const stated = statedWall(wall) as Record<string, unknown>
  const rest: Record<string, unknown> = { ...stated }
  for (const key of ['id', 'start', 'end', 'identity', 'arc', 'face']) delete rest[key]
  const arcOf = (p: CurvePiece): { centre: Pair; sweep: number } => ({ centre: [r6(p.arc.centre.x), r6(p.arc.centre.y)], sweep: r6(p.arc.sweep) })
  let change: WallChange | null = null
  const add: Record<string, unknown>[] = []
  for (const p of pieces) {
    const ends = { start: pairOf(p.start), end: pairOf(p.end), arc: arcOf(p) }
    if (p.id === wall.id) {
      change = ends
      continue
    }
    const placed = wallWithEnds(stated, ends)
    add.push({ id: p.id, start: placed['start'], end: placed['end'], ...(placed['face'] !== undefined ? { face: placed['face'] } : {}), ...rest, arc: ends.arc })
  }
  return { change, add }
}

/** The pieces in the order a room's outline meets them: along the curve when the room is on its left. */
function inRingOrder(survey: Survey, roomId: string, wall: Wall, pieces: readonly NamedPiece[]): string[] {
  const forward = roomSides(survey, wall).get(roomId) !== 'right'
  const ids = pieces.map((p) => p.id)
  return forward ? ids : ids.reverse()
}

/**
 * The pieces in the order a wall list meets them: the piece nearer the wall listed before the
 * curve first, so the list closes whichever way it was written.
 */
function inListOrder(survey: Survey, list: readonly string[], wall: Wall, pieces: readonly NamedPiece[], roomId: string): string[] {
  const k = list.indexOf(wall.id)
  const before = survey.plan.walls.find((w) => w.id === list[(k + list.length - 1) % list.length])
  const ids = pieces.map((p) => p.id)
  if (before === undefined || before.id === wall.id) return inRingOrder(survey, roomId, wall, pieces)
  return offLine(before, pieces[0]!.start) <= offLine(before, pieces.at(-1)!.end) ? ids : ids.reverse()
}

/** Every room that lists the wall, given its pieces in its own order, but those named in `skip`. */
function listPieces(survey: Survey, wall: Wall, pieces: readonly NamedPiece[], rooms: Map<string, RoomChange>, skip: ReadonlySet<string>): void {
  for (const room of survey.plan.rooms) {
    if (skip.has(room.id)) continue
    const swap = (list: readonly string[]): string[] => list.flatMap((id) => (id === wall.id ? inListOrder(survey, list, wall, pieces, room.id) : [id]))
    // A curve round a hole of another room is left to the plan file.
    if ((room.holes ?? []).some((hole) => hole.includes(wall.id))) refuse('edit.curveRoom.refused.holes', { room: name(room.name) })
    if (!room.boundary.includes(wall.id)) continue
    const change: RoomChange = rooms.get(room.id) ?? {}
    change.boundary = swap(change.boundary ?? room.boundary)
    rooms.set(room.id, change)
  }
}

/**
 * The openings on a cut curve moved to their pieces; one that a new wall `thickness` thick at one
 * of `cuts` would land in is refused by name. `keep` decides the ones it returns as its own.
 */
function rehome(wall: Wall, curve: WallCurve, pieces: readonly NamedPiece[], cuts: readonly number[], thickness: number, openings: Map<string, OpeningChange>, plan: Survey['plan']): void {
  for (const o of plan.openings) {
    if (o.wall !== wall.id) continue
    landIn(o, wall, cuts, thickness, curve.closed ? curve.length : null)
    const home = pieces.find((p) => fits(p, o.offset, o.width)) ?? pieces.find((p) => fits(p, o.offset + curve.length, o.width))
    if (home === undefined) continue
    const base = fits(home, o.offset, o.width) ? o.offset : o.offset + curve.length
    const change: OpeningChange = { ...(home.id !== wall.id ? { wall: home.id } : {}), ...(r3(base - home.lo) !== o.offset ? { offset: r3(base - home.lo) } : {}) }
    if (Object.keys(change).length > 0) openings.set(o.id, change)
  }
}

const fits = (p: { lo: number; hi: number }, offset: number, width: number): boolean => offset >= p.lo - tolerance('joint') - tolerance('touch') && offset + width <= p.hi + tolerance('touch')

/** Refuses an opening a new wall at one of `cuts` would land in, naming it. */
function landIn(o: Opening, wall: Wall, cuts: readonly number[], thickness: number, round: number | null): void {
  for (const cut of cuts) {
    for (const at of round === null ? [cut] : [cut, cut + round, cut - round]) {
      if (o.offset < at + thickness / 2 - tolerance('touch') && o.offset + o.width > at - thickness / 2 + tolerance('touch')) {
        refuse('edit.curveRoom.refused.landsIn', { opening: name(o.id), wall: name(wall.id) })
      }
    }
  }
}

/** How near a point comes to a wall's centre line. */
function offLine(wall: Wall, q: Vec2): number {
  const curve = wallCurve(wall)
  if (curve !== null) {
    const along = alongCurve(curve, q, tolerance('wallContact'))
    return along === null ? Infinity : Math.abs(Math.hypot(q.x - curve.centre.x, q.y - curve.centre.y) - curve.radius)
  }
  const a = { x: wall.start[0], y: wall.start[1] }
  const d = { x: wall.end[0] - a.x, y: wall.end[1] - a.y }
  const len2 = d.x * d.x + d.y * d.y
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * d.x + (q.y - a.y) * d.y) / len2))
  return Math.hypot(q.x - a.x - d.x * t, q.y - a.y - d.y * t)
}

/** The rooms' areas before and after, one line each. */
function areaLines(survey: Survey, patch: Patch, ids: readonly string[], names: ReadonlyMap<string, string>): string[] {
  const after = surveyPlan(withPatterns(planAfter(survey.plan, patch)))
  const before = roomNets(survey)
  const now = roomNets(after)
  return ids.map((id) => english(sentence(before.has(id) ? 'edit.curve.area' : 'edit.curveRoom.newArea', { room: name(names.get(id) ?? id), before: m2(before.get(id) ?? 0), after: m2(now.get(id) ?? 0) })))
}

/** A new wall's height: as high as the stated walls round it, or none stated, as `split.ts` writes its new wall. */
function heightFrom(walls: readonly Wall[]): { height?: number } {
  const stated = walls.filter((w) => w.virtual !== true && heightStated(w))
  return stated.length === 0 ? {} : { height: Math.max(...stated.map((w) => w.height)) }
}

export interface SplitAlongCurveRequest {
  /** Metres along the curved wall's centre line from its start, or from its end when negative. */
  readonly at: number
  /** The curved wall, when the room has more than one. */
  readonly curve?: string
  readonly newRoom: { readonly id: string; readonly name: string; readonly use?: string }
  readonly name?: string
  readonly use?: string
  readonly thickness?: number
  readonly wallId?: string
  /** 0 for no door. */
  readonly doorWidth?: number
}

/**
 * A room split by a straight wall from a place on its curved side toward the curve's centre, to
 * where it first meets the room's other side. The new room takes the part with the stretch of
 * curve from the end `at` is measured from; the room keeps its id and the rest.
 */
export function splitAlongCurve(survey: Survey, roomId: string, request: SplitAlongCurveRequest): Patch {
  const plan = survey.plan
  const room = plan.rooms.find((r) => r.id === roomId)!
  const sRoom = survey.byId.get(roomId)!
  const roomName = name(room.name)
  if ((room.holes ?? []).length > 0) refuse('edit.curveRoom.refused.holes', { room: roomName })
  if (sRoom.polygon.length === 0) refuse('edit.curveRoom.refused.noOutline', { room: roomName })
  const used = usedIds(survey)
  if (used.has(request.newRoom.id)) refuse('edit.idTaken.newRoom', { id: name(request.newRoom.id), holder: idHolder(plan, request.newRoom.id) })
  if (request.wallId !== undefined && used.has(request.wallId)) refuse('edit.idTaken.newWall', { id: name(request.wallId), holder: idHolder(plan, request.wallId) })
  const { wall, curve } = curveOfRoom(survey, roomId, request.curve)
  const t = request.thickness ?? 0.1
  const fromEnd = request.at < 0
  const s = fromEnd ? curve.length + request.at : request.at
  const margin = t / 2 + wall.thickness / 2
  if (!curve.closed && (s <= margin || s >= curve.length - margin)) {
    refuse('edit.curveRoom.refused.atOff', { wall: name(wall.id), length: m2(curve.length), margin: m2(margin) })
  }
  const p = curvePointAt(curve, s)
  // Toward the centre or away from it: whichever way the room lies.
  const inward = { x: (curve.centre.x - p.x) / curve.radius, y: (curve.centre.y - p.y) / curve.radius }
  const probe = (dir: Vec2): boolean => pointInPolygon({ x: p.x + dir.x * (wall.thickness / 2 + t), y: p.y + dir.y * (wall.thickness / 2 + t) }, sRoom.polygon)
  const dir = probe(inward) ? inward : probe({ x: -inward.x, y: -inward.y }) ? { x: -inward.x, y: -inward.y } : null
  if (dir === null) refuse('edit.curveRoom.refused.noOutline', { room: roomName })

  // Where the new wall first meets the room's other side.
  const ring = ccwBoundary(sRoom, plan).map((id) => plan.walls.find((w) => w.id === id)!)
  let hit: { wall: Wall; t: number; along: number; point: Vec2; index: number } | null = null
  ring.forEach((other, index) => {
    for (const h of rayMeetsWall(p, dir!, other, wall.thickness / 2 + t / 2, (other.virtual === true ? 0 : other.thickness / 2) + tolerance('wallContact'))) {
      if (hit === null || h.t < hit.t - tolerance('touch')) hit = { wall: other, index, ...h }
    }
  })
  if (hit === null) refuse('edit.curveRoom.refused.noFarSide', { room: roomName, wall: name(wall.id) })
  const far = hit! as { wall: Wall; t: number; along: number; point: Vec2; index: number }
  const otherLength = wallLength(far.wall)
  const cornerReach = Math.max(far.wall.virtual === true ? 0 : far.wall.thickness, t) / 2 + tolerance('wallContact')
  const atCorner = far.wall.arc === undefined && (far.along <= cornerReach || far.along >= otherLength - cornerReach)
  if (far.wall.id === wall.id && !curve.closed) refuse('edit.curveRoom.refused.crossesCurve', { room: roomName, wall: name(wall.id) })
  const q = far.point
  const length = Math.hypot(q.x - p.x, q.y - p.y)
  if (length <= t + tolerance('touch')) refuse('edit.curveRoom.refused.noFarSide', { room: roomName, wall: name(wall.id) })

  // The curve cut at the new wall, and the curve it meets, if curved, where it meets it.
  const ownCuts = far.wall.id === wall.id ? [s, far.along] : [s]
  if (curve.closed && ownCuts.length < 2) refuse('edit.curveRoom.refused.crossesCurve', { room: roomName, wall: name(wall.id) })
  const named = (w: Wall, c: WallCurve, cuts: number[]): NamedPiece[] => pieceIds(w, curvePieces(c, cuts), used, (i) => `${w.id}-${'abc'[i] ?? i}`)
  const wallPieces = named(wall, curve, ownCuts)
  const farCurve = far.wall.id !== wall.id && far.wall.arc !== undefined ? wallCurve(far.wall) : null
  if (farCurve !== null && curveFault(far.wall) !== null) refuse('edit.curveRoom.refused.noFarSide', { room: roomName, wall: name(wall.id) })
  const farPieces = farCurve === null ? [] : named(far.wall, farCurve, [far.along])
  if (farCurve !== null && farPieces.length < 2) refuse('edit.curveRoom.refused.atCurveEnd', { wall: name(far.wall.id) })

  // The two rings. The room's list is taken counter-clockwise from the curve (C3).
  const n = ring.length
  const i = ring.findIndex((w) => w.id === wall.id)
  const turn = (k: number): Wall => ring[(i + k) % n]!
  const order = inRingOrder(survey, roomId, wall, wallPieces)
  const newWallId = request.wallId ?? freshId(used, `${request.newRoom.id}-wall`)
  used.add(newWallId)
  let first: string[]
  let second: string[]
  if (curve.closed && far.wall.id === wall.id) {
    first = [order[0]!, newWallId]
    second = [order[1]!, newWallId]
  } else {
    const j = (far.index - i + n) % n
    if (atCorner) {
      // The corner it meets is the one the wall hit shares with the wall before or after it in the ring.
      const before = turn(j - 1 + n)
      const after = turn(j + 1)
      const near = (w: Wall): number => offLine(w, q)
      const k = j === n - 1 || (j > 1 && near(before) < near(after)) ? j - 1 : j
      if (k < 1 || k > n - 2) refuse('edit.curveRoom.refused.noFarSide', { room: roomName, wall: name(wall.id) })
      second = [order[1]!, ...Array.from({ length: k }, (_, m) => turn(m + 1).id), newWallId]
      first = [order[0]!, newWallId, ...Array.from({ length: n - 1 - k }, (_, m) => turn(k + 1 + m).id)]
    } else {
      const farOrder = farCurve === null ? [far.wall.id, far.wall.id] : inRingOrder(survey, roomId, far.wall, farPieces)
      second = [order[1]!, ...Array.from({ length: j - 1 }, (_, m) => turn(m + 1).id), farOrder[0]!, newWallId]
      first = [order[0]!, newWallId, farOrder[1]!, ...Array.from({ length: n - 1 - j }, (_, m) => turn(j + 1 + m).id)]
    }
  }
  // The new room takes the part with the stretch of curve from the end `at` is measured from.
  const fromPiece = wallPieces.find((piece) => {
    const near = fromEnd ? s + margin / 2 : s - margin / 2
    const at = curve.closed ? ((near % curve.length) + curve.length) % curve.length : near
    return (piece.lo <= at && at <= piece.hi) || (piece.lo <= at + curve.length && at + curve.length <= piece.hi)
  })!
  const [taken, kept] = first.includes(fromPiece.id) ? [first, second] : [second, first]

  // The new wall, its door, and the openings on the curves moved to their pieces.
  const openings = new Map<string, OpeningChange>()
  rehome(wall, curve, wallPieces, ownCuts, t, openings, plan)
  if (farCurve !== null) rehome(far.wall, farCurve, farPieces, [far.along], t, openings, plan)
  else for (const o of plan.openings.filter((o) => o.wall === far.wall.id && !atCorner)) landIn(o, far.wall, [far.along], t, null)
  const newWall: Record<string, unknown> = { id: newWallId, start: pairOf(p), end: pairOf(q), thickness: t, ...heightFrom(ring), kind: 'interior', ...(room.floor !== undefined ? { floor: room.floor } : {}) }
  const said: string[] = [english(sentence('edit.curveRoom.split', { wall: name(newWallId), length: m2(length), thickness: m2(t), curve: name(wall.id), at: m2(Math.abs(request.at)), end: sentence(fromEnd ? 'edit.curveRoom.end' : 'edit.curveRoom.start'), meets: name(far.wall.id) }))]
  const guessed: string[] = []
  const addOpenings: Record<string, unknown>[] = []
  const doorWidth = request.doorWidth ?? 0.8
  if (doorWidth > 0) {
    if (doorWidth > length - t - tolerance('touch')) refuse('edit.curveRoom.refused.doorWide', { width: m2(doorWidth), length: m2(length) })
    const doorId = freshId(used, `door-${request.newRoom.id}`)
    used.add(doorId)
    addOpenings.push({ id: doorId, wall: newWallId, type: 'door', offset: r3((length - doorWidth) / 2), width: doorWidth, sill: 0, height: 2.1, hinge: 'start', swing: 'left' })
    said.push(english(sentence('edit.curveRoom.door', { door: name(doorId), width: m2(doorWidth) })))
    guessed.push(english(sentence('edit.curveRoom.doorGuessed', { door: name(doorId) })))
  }
  const cut = [wallPieces, farPieces].filter((pieces) => pieces.length > 1)
  for (const pieces of cut) said.push(english(sentence('edit.curveRoom.cut', { wall: name(pieces.find((piece) => survey.plan.walls.some((w) => w.id === piece.id))!.id), pieces: joined(pieces.map((piece) => name(piece.id)), 'join.comma', 'join.and') })))

  // Every other room along a cut curve lists its pieces.
  const rooms = new Map<string, RoomChange>()
  const change: RoomChange = { boundary: kept }
  if (request.name !== undefined) change.name = request.name
  if (request.use !== undefined) change.use = request.use
  rooms.set(roomId, change)
  const walls = new Map<string, WallChange>()
  const addWalls: Record<string, unknown>[] = []
  for (const [w, pieces] of [[wall, wallPieces], ...(farCurve === null ? [] : [[far.wall, farPieces]])] as [Wall, NamedPiece[]][]) {
    const parts = cutCurve(w, pieces)
    if (parts.change !== null) walls.set(w.id, parts.change)
    addWalls.push(...parts.add)
    listPieces(survey, w, pieces, rooms, new Set([roomId]))
  }
  addWalls.push(newWall)
  const newUse = request.newRoom.use ?? room.use
  if (request.newRoom.use === undefined && room.use !== undefined) guessed.push(english(sentence('edit.curveRoom.useGuessed', { room: name(request.newRoom.name), from: roomName, use: name(room.use) })))
  const place = placeFacts(room.properties)
  const addRooms = [{
    id: request.newRoom.id,
    name: request.newRoom.name,
    ...(newUse !== undefined ? { use: newUse } : {}),
    boundary: taken,
    ...(room.floor !== undefined ? { floor: room.floor } : {}),
    ...(room.outdoor !== undefined ? { outdoor: room.outdoor } : {}),
    ...(room.outdoor !== undefined && room.roofed !== undefined ? { roofed: room.roofed } : {}),
    ...(Object.keys(place).length > 0 ? { properties: place } : {}),
  }]
  const flat = plan.flats?.find((f) => f.rooms.includes(roomId))
  const flats = flat === undefined ? {} : { plan: { flats: plan.flats!.map((f) => (f === flat ? { ...f, rooms: f.rooms.flatMap((id) => (id === roomId ? [id, request.newRoom.id] : [id])) } : f)) } }
  const patch: Patch = { ...flats, walls, openings, removeOpenings: new Set(), rooms, said, guessed, addWalls, addRooms, addOpenings }
  const names = new Map([[roomId, request.name ?? room.name], [request.newRoom.id, request.newRoom.name]])
  return { ...patch, said: [...said, ...areaLines(survey, patch, [roomId, request.newRoom.id], names)] }
}

export interface AddAlongCurveRequest {
  readonly id: string
  readonly name: string
  readonly use?: string
  readonly against: string
  /** The curved wall of `against`, when it has more than one. */
  readonly curve?: string
  /** Metres along the curve's centre line from its start to the new room's first side wall's centre line; centred when left out. */
  readonly at?: number
  /** Metres along the curve's centre line between the side walls' centre lines; the whole curve when left out. */
  readonly width?: number
  /** Out from the curved wall's face to the new curve's face (inside), or centre line to centre line. */
  readonly depth: number
  readonly size?: 'inside' | 'centre'
  readonly inTheWay?: 'remove' | 'keep'
  readonly openingWidth?: number
  readonly doorWidth?: number
  /** CMD-136 (C26): the new room is outdoor space of this kind, its far sides `edge` (open when left out). */
  readonly outdoor?: OutdoorKind
  readonly roofed?: boolean
  readonly edge?: 'open' | 'railing' | 'posts'
  readonly railingHeight?: number
}

/**
 * CMD-140: where posts stand in a room along a curve: just inside the far curve and half a post in
 * from each radial side, a post at each corner and no farther apart than `porchPostSpacing` along
 * the arc (and up each side), none on the host wall, where the building carries the roof. Each is
 * given with the angle its sides turn to, in degrees. Null when the far curve is too short to hold
 * two posts between the sides.
 */
function curvePostPlaces(curve: WallCurve, sLo: number, sHi: number, near: number, far: number): { at: Vec2; angle: number }[] | null {
  const half = limit('porchPostSize') / 2
  const sign = Math.sign(curve.sweep)
  const dir = far >= near ? 1 : -1
  const rp = far - dir * half
  const inset = half / rp
  const aLo = curve.startAngle + (sign * sLo) / curve.radius + sign * inset
  const aHi = curve.startAngle + (sign * sHi) / curve.radius - sign * inset
  const span = Math.abs(aHi - aLo) * rp
  if (!(sign * (aHi - aLo) > 0) || span < limit('porchPostSize')) return null
  const bays = (length: number): number => Math.max(1, Math.ceil(length / limit('porchPostSpacing') - tolerance('touch')))
  const at = (angle: number, r: number): { at: Vec2; angle: number } => ({ at: { x: curve.centre.x + r * Math.cos(angle), y: curve.centre.y + r * Math.sin(angle) }, angle: (angle * 180) / Math.PI })
  const across = bays(span)
  const out = bays(Math.abs(rp - near))
  const places = Array.from({ length: across + 1 }, (_, i) => at(aLo + ((aHi - aLo) * i) / across, rp))
  for (const a of [aLo, aHi]) for (let i = 1; i < out; i++) places.push(at(a, near + ((rp - near) * i) / out))
  return places
}

/**
 * A room built along a stretch of a curved wall, on its side away from the room it is built
 * against: two radial side walls and a new curve round the same centre, as thick as the curved
 * wall. The curved wall is cut where the side walls meet it and the stretch between becomes an
 * inside wall.
 */
export function addRoomAlongCurve(survey: Survey, request: AddAlongCurveRequest): Patch {
  const plan = survey.plan
  const used = usedIds(survey)
  if (used.has(request.id)) refuse('edit.idTaken.newRoom', { id: name(request.id), holder: idHolder(plan, request.id) })
  const host = plan.rooms.find((r) => r.id === request.against)!
  const hostName = name(host.name)
  const { wall, curve } = curveOfRoom(survey, request.against, request.curve)
  const sides = roomSides(survey, wall)
  const hostSide = sides.get(request.against)
  if (hostSide === undefined) refuse('edit.curveRoom.refused.noOutline', { room: hostName })
  for (const [other, side] of sides) {
    if (other !== request.against && side !== hostSide) refuse('edit.curveRoom.refused.taken', { room: name(plan.rooms.find((r) => r.id === other)!.name), wall: name(wall.id) })
  }
  checkOutdoor(request)
  const outdoor = request.outdoor
  const edge = outdoor === undefined ? undefined : (request.edge ?? 'open')
  const width = request.width ?? curve.length
  const at = request.at ?? (curve.length - width) / 2
  const lo = at
  const hi = at + width
  const t = wall.virtual === true ? 0.1 : wall.thickness
  // The new room's own sides: walls like the curved one, a railing, or dividing lines with no thickness.
  const tn = edge === undefined ? t : edge === 'railing' ? RAILING_THICKNESS : 0
  if (lo < -tolerance('touch') || hi > curve.length + tolerance('touch') || (curve.closed && width >= curve.length - t)) {
    refuse('edit.curveRoom.refused.pastEnd', { wall: name(wall.id), length: m2(curve.length) })
  }
  // WRT-123: a room with no inside cannot exist; a narrow or shallow one is the person's choice, made and warned.
  const warnings: DesignWarning[] = []
  if (width - tn <= tolerance('noLength')) refuse('edit.curveRoom.refused.narrow', { width: m2(width), thickness: m2(tn) }, 'edit/no-inside')
  if (width - tn < LEAST_ROOM_SIDE - tolerance('noLength')) warnings.push(designWarning('edit/room-narrow', request.id, 'edit.warn.curveNarrow', { room: name(request.name), width: m2(width - tn), least: m2(LEAST_ROOM_SIDE) }))
  const sLo = Math.max(0, lo)
  const sHi = Math.min(curve.length, hi)
  // The new room lies on the centre's side when the host is on the other.
  const towardCentre = (hostSide === 'left') !== (curve.sweep > 0)
  const tw = wall.virtual === true ? 0 : wall.thickness
  const far = request.size === 'centre' ? request.depth : tw / 2 + request.depth + tn / 2
  const inside = request.size === 'centre' ? request.depth - tw / 2 - tn / 2 : request.depth
  if (inside <= tolerance('noLength')) refuse('edit.curveRoom.refused.shallow', { depth: m2(request.depth) }, 'edit/no-inside')
  if (inside < LEAST_ROOM_SIDE - tolerance('noLength')) warnings.push(designWarning('edit/room-narrow', request.id, 'edit.warn.curveShallow', { room: name(request.name), depth: m2(inside), least: m2(LEAST_ROOM_SIDE) }))
  const radius = curve.radius + (towardCentre ? -far : far)
  if (radius <= tn) refuse('edit.curveRoom.refused.tooDeep', { wall: name(wall.id), depth: m2(request.depth), radius: m2(curve.radius), fits: m2(Math.max(0, (request.size === 'centre' ? curve.radius - tn : curve.radius - tw / 2 - tn / 2 - tn))) }, 'edit/curve-radius')

  const point = (s: number, r: number): Vec2 => {
    const angle = curve.startAngle + (Math.sign(curve.sweep) * s) / curve.radius
    return { x: curve.centre.x + r * Math.cos(angle), y: curve.centre.y + r * Math.sin(angle) }
  }
  const ids = { lo: freshId(used, `${request.id}-side-1`), hi: '', outer: '' }
  used.add(ids.lo)
  ids.hi = freshId(used, `${request.id}-side-2`)
  used.add(ids.hi)
  ids.outer = freshId(used, `${request.id}-curve`)
  used.add(ids.outer)
  const made = {
    ...(edge === undefined
      ? { thickness: t, ...(heightStated(wall) ? { height: wall.height } : {}), kind: 'exterior' }
      : edge === 'railing'
        ? { thickness: tn, height: request.railingHeight!, kind: 'exterior', railing: true }
        : { thickness: 0, height: 0, kind: 'exterior', virtual: true }),
    ...(wall.floor !== undefined ? { floor: wall.floor } : {}),
  }
  const sweep = r6((Math.sign(curve.sweep) * (sHi - sLo) * 180) / Math.PI / curve.radius)
  const outerWall = { id: ids.outer, start: pairOf(point(sLo, radius)), end: pairOf(point(sHi, radius)), ...made, arc: { centre: [r6(curve.centre.x), r6(curve.centre.y)], sweep } }
  const newWalls = [
    { id: ids.lo, start: pairOf(point(sLo, curve.radius)), end: pairOf(point(sLo, radius)), ...made },
    outerWall,
    { id: ids.hi, start: pairOf(point(sHi, curve.radius)), end: pairOf(point(sHi, radius)), ...made },
  ]
  const outerLength = radius * Math.abs((sHi - sLo) / curve.radius)
  // CMD-140: the posts, columns (C25) of their own, turned with the curve.
  const nearRadius = curve.radius + (towardCentre ? -tw / 2 : tw / 2)
  const postPlaces = request.edge === 'posts' ? curvePostPlaces(curve, sLo, sHi, nearRadius, radius) : []
  if (postPlaces === null) refuse('edit.curveRoom.refused.posts', { width: m2(sHi - sLo), size: m2(limit('porchPostSize')) })
  const posts = (postPlaces ?? []).map(({ at, angle }, i) => {
    const id = freshId(used, `${request.id}-post-${i + 1}`)
    used.add(id)
    const turn = r3(((angle % 90) + 90) % 90)
    return { id, shape: 'square', width: limit('porchPostSize'), at: pairOf(at), ...(turn !== 0 ? { turn } : {}), ...(wall.floor !== undefined ? { floor: wall.floor } : {}) }
  })

  // The curved wall cut where the side walls meet it; the stretch between has a room on both faces.
  const cuts = curve.closed ? [sLo, sHi] : [sLo, sHi].filter((s) => s > 0.05 && s < curve.length - 0.05)
  const pieces = cuts.length === 0 ? [{ ...curvePieces(curve, [])[0]!, id: wall.id }] : pieceIds(wall, curvePieces(curve, cuts), used, (i) => `${wall.id}-${'abc'[i] ?? i}`)
  if (curve.closed && pieces.length === 0) refuse('edit.curveRoom.refused.pastEnd', { wall: name(wall.id), length: m2(curve.length) })
  const middle = (sLo + sHi) / 2
  const covered = pieces.find((p) => p.lo <= middle && middle <= p.hi) ?? pieces.find((p) => p.lo <= middle + curve.length && middle + curve.length <= p.hi)!
  const hostOutdoor = host.outdoor !== undefined
  // LVL-12: an outside wall where one of the two rooms is outdoor space; between two it stays what it was.
  const between = hostOutdoor && outdoor !== undefined ? wall.kind : hostOutdoor || outdoor !== undefined ? ('exterior' as const) : ('interior' as const)
  const walls = new Map<string, WallChange>()
  const addWalls: Record<string, unknown>[] = []
  if (pieces.length > 1) {
    const parts = cutCurve(wall, pieces)
    if (parts.change !== null) walls.set(wall.id, covered.id === wall.id ? { ...parts.change, kind: between } : parts.change)
    addWalls.push(...parts.add.map((w) => (w['id'] === covered.id ? { ...w, kind: between } : w)))
  } else {
    walls.set(wall.id, { kind: between })
  }
  const rooms = new Map<string, RoomChange>()
  if (pieces.length > 1) listPieces(survey, wall, pieces, rooms, new Set())
  const boundary = hostSide === 'left' ? [covered.id, ids.lo, ids.outer, ids.hi] : [covered.id, ids.hi, ids.outer, ids.lo]

  // The openings on the curve: on their pieces; in the covered stretch, as the call says.
  const said: string[] = []
  const openings = new Map<string, OpeningChange>()
  const removeOpenings = new Set<string>()
  const inWay = plan.openings.filter((o) => o.wall === wall.id && o.offset + o.width > sLo - tn / 2 + tolerance('touch') && o.offset < sHi + tn / 2 - tolerance('touch'))
  if (inWay.length > 0 && request.inTheWay === undefined) refuse('edit.curveRoom.refused.inTheWay', { openings: joined(inWay.map((o) => name(o.id)), 'join.comma', 'join.and') })
  const others = plan.openings.filter((o) => o.wall === wall.id && !inWay.includes(o))
  if (pieces.length > 1) rehome(wall, curve, pieces, [], 0, openings, { ...plan, openings: others })
  for (const o of inWay) {
    if (request.inTheWay === 'remove') {
      removeOpenings.add(o.id)
      said.push(english(sentence('edit.curveRoom.removed', { opening: name(o.id) })))
      continue
    }
    if (o.offset < sLo + tn / 2 - tolerance('touch') || o.offset + o.width > sHi - tn / 2 + tolerance('touch')) refuse('edit.curveRoom.refused.landsIn', { opening: name(o.id), wall: name(wall.id) })
    const offset = r3(o.offset - covered.lo)
    openings.set(o.id, { ...(covered.id !== wall.id ? { wall: covered.id } : {}), ...(offset !== o.offset ? { offset } : {}) })
    said.push(english(sentence('edit.curveRoom.kept', { opening: name(o.id), room: hostName, new: name(request.name) })))
  }

  const addOpenings: Record<string, unknown>[] = []
  const guessed: string[] = []
  const notKept: string[] = []
  // WRT-123: a door or opening wider than the new room is made as wide as fits between its side walls, and warned.
  const held = (asked: number, kind: 'door' | 'opening', id: string, fits: number): number => {
    if (asked <= fits + tolerance('touch')) return asked
    warnings.push(designWarning('edit/door-wider-than-room', id, 'edit.warn.doorWider', { kind: sentence(`edit.warn.doorWider.${kind}`), id: name(id), asked: m2(asked), room: name(request.name), inside: m2(fits) }))
    return r3(fits)
  }
  const openingAsked = request.openingWidth ?? 0
  if (openingAsked > 0) {
    const id = freshId(used, `pass-${request.id}`)
    used.add(id)
    const openingWidth = held(openingAsked, 'opening', id, sHi - sLo - tn)
    const offset = r3(middle - openingWidth / 2 - covered.lo)
    if (request.inTheWay === 'keep' && inWay.some((o) => o.offset - covered.lo < offset + openingWidth && offset < o.offset - covered.lo + o.width)) {
      const centre = middle - covered.lo
      const fits = Math.max(0, 2 * Math.min(...inWay.map((o) => Math.max(o.offset - covered.lo - centre, centre - (o.offset - covered.lo + o.width), 0))))
      refuse('edit.refused.openingsOverlap', { width: m2(openingWidth), openings: joined(inWay.map((o) => name(o.id)), 'join.comma', 'join.and'), fits: m2(fits) }, 'edit/openings-overlap')
    }
    addOpenings.push({ id, wall: covered.id, type: 'opening', offset: offset < 0 ? r3(offset + curve.length) : offset, width: openingWidth, sill: 0, height: Math.min(2.1, wall.height) })
    said.push(english(sentence('edit.curveRoom.pass', { opening: name(id), width: m2(openingWidth), room: hostName, new: name(request.name) })))
  }
  const doorAsked = request.doorWidth ?? 0
  if (doorAsked > 0) {
    const id = freshId(used, `door-${request.id}`)
    used.add(id)
    const doorWidth = held(doorAsked, 'door', id, outerLength - t)
    addOpenings.push({ id, wall: ids.outer, type: 'door', offset: r3((outerLength - doorWidth) / 2), width: doorWidth, sill: 0, height: Math.min(2.1, wall.height) })
    said.push(english(sentence('edit.curveRoom.outerDoor', { door: name(id), width: m2(doorWidth), new: name(request.name) })))
    guessed.push(english(sentence('edit.curveRoom.doorGuessed', { door: name(id) })))
  }
  if (request.at === undefined && request.width !== undefined) guessed.push(english(sentence('edit.curveRoom.centred', { new: name(request.name), wall: name(wall.id) })))

  said.unshift(
    english(sentence('edit.curveRoom.added', { new: name(request.name), depth: m2(inside), wall: name(wall.id), room: hostName, width: m2(sHi - sLo), side: sentence(towardCentre ? 'edit.curveRoom.side.in' : 'edit.curveRoom.side.out'), walls: joined(newWalls.map((w) => name(w.id)), 'join.comma', 'join.and'), thickness: m2(t) })),
    ...(pieces.length > 1 ? [english(sentence('edit.curveRoom.cut', { wall: name(wall.id), pieces: joined(pieces.map((p) => name(p.id)), 'join.comma', 'join.and') }))] : []),
  )
  if (outdoor !== undefined) {
    const wallsSaid = joined(newWalls.map((w) => name(w.id)), 'join.comma', 'join.and')
    const edgeSaid = edge === 'railing'
      ? sentence('edit.addRoom.edge.railing', { walls: wallsSaid, height: m2(request.railingHeight!), thickness: m2(tn) })
      : edge === 'posts'
        ? sentence('edit.addRoom.edge.posts', { walls: wallsSaid, count: posts.length, size: m2(limit('porchPostSize')), posts: joined(posts.map((p) => name(p.id)), 'join.comma', 'join.and') })
        : sentence('edit.addRoom.edge.open', { walls: wallsSaid })
    const roofed = request.roofed ?? ROOFED_BY_KIND.has(outdoor)
    said.splice(1, 0, english(sentence(roofed ? 'edit.addRoom.outdoor.roofed' : 'edit.addRoom.outdoor.unroofed', { room: name(request.name), kind: outdoor })), english(edgeSaid))
    if (request.roofed === undefined) guessed.push(english(sentence(roofed ? 'edit.addRoom.guessed.roofed' : 'edit.addRoom.guessed.unroofed', { room: name(request.name), kind: outdoor })))
    if (request.edge === undefined) guessed.push(english(sentence('edit.addRoom.guessed.edge', { room: name(request.name) })))
    if (posts.length > 0 && planHasPhases(plan)) notKept.push(english(sentence('edit.addRoom.posts.noPhase')))
  }
  const addRooms = [{ id: request.id, name: request.name, ...(request.use !== undefined ? { use: request.use } : {}), ...(outdoor !== undefined ? { outdoor } : {}), ...(request.roofed !== undefined ? { roofed: request.roofed } : {}), boundary, ...(wall.floor !== undefined ? { floor: wall.floor } : host.floor !== undefined ? { floor: host.floor } : {}) }]
  const patch: Patch = { walls, openings, removeOpenings, rooms, said, guessed, notKept, addWalls: [...addWalls, ...newWalls], addRooms, addOpenings, ...(posts.length > 0 ? { lists: new Map([['columns', { remove: new Set<string>(), add: posts }]]) } : {}) }
  const names = new Map([[request.against, host.name], [request.id, request.name]])
  return warned({ ...patch, said: [...said, ...areaLines(survey, patch, [request.against, request.id], names)] }, warnings)
}
