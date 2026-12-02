/**
 * A room cut out of another room's corner (WRT-101): "a 1.2 x 1.5 m store in the hall's north-east
 * corner". The new room takes the corner, `size` inside from east to west and `depth` inside from
 * south to north; the room keeps its id and the rest, an L. Two new walls close the corner room:
 * they meet at its inner corner and end on the centre lines of the room's two walls at that corner.
 * A door goes in the longer of them unless the call says none. The doors and windows of the room's
 * walls that fall in the new room's stretch are named as its own now; none is moved in the file,
 * for the wall they are in is listed by both rooms.
 *
 * It follows `split.ts`: rectangles square to the drawing only, the new room keeps the room's use,
 * place facts, floor and flat, and the room keeps its number and the facts that count something.
 *
 * Pure: a survey in, a patch out.
 */
import { indexPlan, tolerance, wallAxis, wallEndInOpening, withPatterns, type Wall } from '@ongrid/floorplan/geometry'
import { english, joined, name as idName, num, said as sentence } from '@ongrid/floorplan/messages'
import { countedFacts, heightStated, placeFacts } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import { surveyPlan, type Survey } from '../quantities/survey'
import { refuseCurved, type Direction, type Patch, type RoomChange } from './edits'
import { planAfter, roomNets } from './after'
import { freshId, usedIds } from './merge'
import { idHolder } from './holder'
import { EditRefused } from './refused'
import { r3 } from './seat'
import { OPPOSITE, rectangleSides } from './split'
import { withStanding, type NewWall, type StandingRequest } from './standing'

export const CORNERS = ['ne', 'nw', 'se', 'sw'] as const
export type Corner = (typeof CORNERS)[number]

const ORDER: readonly Direction[] = ['south', 'east', 'north', 'west']
const MIN = 0.3

export interface CornerRequest extends StandingRequest {
  readonly corner: Corner
  /** The new room's inside size from east to west, in metres. */
  readonly size: number
  /** The new room's inside size from south to north, in metres. */
  readonly depth: number
  readonly newRoom: { readonly id: string; readonly name: string; readonly use?: string }
  readonly name?: string
  readonly use?: string
  readonly thickness?: number
  readonly wallId?: string
  /** 0 for no door. */
  readonly doorWidth?: number
}

type Pair = [number, number]

export function cornerRoom(survey: Survey, roomId: string, request: CornerRequest): Patch {
  const plan = survey.plan
  const room = plan.rooms.find((r) => r.id === roomId)!
  const name = quoted(survey.byId.get(roomId)!.facts.name)
  const used = usedIds(survey)
  if (used.has(request.newRoom.id)) throw new EditRefused(english(sentence('edit.idTaken.newRoom', { id: idName(request.newRoom.id), holder: idHolder(plan, request.newRoom.id) })))
  if (request.wallId !== undefined && used.has(request.wallId)) throw new EditRefused(english(sentence('edit.idTaken.newWall', { id: idName(request.wallId), holder: idHolder(plan, request.wallId) })))
  const { box, sides } = rectangleSides(survey, roomId)
  const { size, depth } = request
  const t = request.thickness ?? 0.1
  const sx = request.corner.endsWith('e') ? 1 : -1
  const sy = request.corner.startsWith('n') ? 1 : -1
  const ew: Direction = sx > 0 ? 'east' : 'west'
  const ns: Direction = sy > 0 ? 'north' : 'south'
  const width = box.x1 - box.x0
  const height = box.y1 - box.y0
  const fits = (own: number, span: number): boolean => own > MIN && own + t < span - MIN
  if (!fits(size, width) || !fits(depth, height)) {
    throw new EditRefused(`${name} is ${width.toFixed(2)} m from west to east and ${height.toFixed(2)} m from south to north inside; a ${size.toFixed(2)} x ${depth.toFixed(2)} m room in its ${request.corner} corner and ${t.toFixed(2)} m walls would leave the rest less than ${MIN.toFixed(2)} m on a side. Each part needs more than ${MIN.toFixed(2)} m across.`)
  }
  // The new walls' centre lines: V runs north-south at x = cx, H runs east-west at y = cy.
  const cx = sx > 0 ? box.x1 - size - t / 2 : box.x0 + size + t / 2
  const cy = sy > 0 ? box.y1 - depth - t / 2 : box.y0 + depth + t / 2
  refuseCurved([...sides[ew], ...sides[ns]], 'splitRoom')

  const index = indexPlan(plan)
  /** Where a new wall's line meets the centre line of the room's wall on `on`. */
  const meet = (on: Direction): { wall: Wall; at: Pair } => {
    const alongY = on === 'east' || on === 'west' // that wall runs north-south, and H ends on it
    const line = alongY ? cy : cx
    for (const wall of sides[on]) {
      const axis = wallAxis(wall)
      const k = alongY ? axis.dir.y : axis.dir.x
      if (Math.abs(k) < tolerance('parallel')) continue
      const s = (line - (alongY ? axis.start.y : axis.start.x)) / k
      if (s < -0.02 || s > axis.length + 0.02) continue
      const p = { x: axis.start.x + axis.dir.x * s, y: axis.start.y + axis.dir.y * s }
      // MSG-16: the new wall must not land in a door or window of the wall it meets.
      const landing = wallEndInOpening(index, wall.id, s, t)
      if (landing) {
        const kind = landing.opening.type === 'opening' ? 'opening' : landing.opening.type
        const where = `The new wall would end inside ${kind} ${quoted(landing.opening.id)} of wall ${quoted(wall.id)}, on the ${on} side of ${name}.`
        if (landing.nearest === null) throw new EditRefused(`${where} No place along that wall is clear of its openings.`)
        const at = (alongY ? axis.start.y : axis.start.x) + k * landing.nearest
        const clear = alongY ? (sy > 0 ? box.y1 - at - t / 2 : at - box.y0 - t / 2) : (sx > 0 ? box.x1 - at - t / 2 : at - box.x0 - t / 2)
        throw new EditRefused(`${where} The nearest ${alongY ? 'depth' : 'size'} clear of it is ${clear.toFixed(2)} m; or move the ${kind} first.`)
      }
      return { wall, at: [r3(p.x), r3(p.y)] }
    }
    throw new EditRefused(`No wall of ${name} lies where the new wall would end on its ${on} side.`)
  }
  const onEw = meet(ew) // where H ends
  const onNs = meet(ns) // where V ends
  const corner: Pair = [r3(cx), r3(cy)]

  const hId = request.wallId !== undefined ? request.wallId : freshId(used, `${request.newRoom.id}-${OPPOSITE[ns]}`)
  used.add(hId)
  const vId = freshId(used, `${request.newRoom.id}-${OPPOSITE[ew]}`)
  used.add(vId)
  const sample = sides[ew][0] ?? onEw.wall
  const stated = [...ORDER.flatMap((s) => sides[s]), sample].filter((w) => w.virtual !== true && heightStated(w))
  const wallHeight = stated.length === 0 ? null : Math.max(...stated.map((w) => w.height))
  const newWall = (id: string, end: Pair): Record<string, unknown> => ({ id, start: corner, end, thickness: t, ...(wallHeight === null ? {} : { height: wallHeight }), kind: 'interior', ...(room.floor !== undefined ? { floor: room.floor } : {}) })
  const hWall = newWall(hId, onEw.at)
  const vWall = newWall(vId, onNs.at)

  // The walls of a side that lie within [lo, hi] along it, listed whole as a split lists them.
  const within = (s: Direction, lo: number, hi: number): string[] => {
    const alongX = s === 'north' || s === 'south'
    return sides[s].filter((wall) => {
      const axis = wallAxis(wall)
      const a = alongX ? [axis.start.x, axis.end.x] : [axis.start.y, axis.end.y]
      return Math.min(Math.max(...a), hi) - Math.max(Math.min(...a), lo) >= 0.02
    }).map((wall) => wall.id)
  }
  const xs: [number, number] = [box.x0, box.x1]
  const ys: [number, number] = [box.y0, box.y1]
  const inStore = (s: Direction): string[] => (s === ns ? within(s, ...(sx > 0 ? [cx, xs[1]] : [xs[0], cx]) as Pair) : within(s, ...(sy > 0 ? [cy, ys[1]] : [ys[0], cy]) as Pair))
  const inRest = (s: Direction): string[] => (s === ns ? within(s, ...(sx > 0 ? [xs[0], cx] : [cx, xs[1]]) as Pair) : within(s, ...(sy > 0 ? [ys[0], cy] : [cy, ys[1]]) as Pair))
  // Counter-clockwise from the south (C3). The two new walls close the L after the first of the corner's two sides.
  const firstCcw: Direction = ({ ne: 'east', nw: 'north', se: 'south', sw: 'west' } as const)[request.corner]
  const rest: string[] = []
  for (const s of ORDER) {
    rest.push(...(s === ew || s === ns ? inRest(s) : sides[s].map((w) => w.id)))
    if (s === firstCcw) rest.push(...(s === ew ? [hId, vId] : [vId, hId]))
  }
  const taken: string[] = []
  for (const s of ORDER) {
    if (s === ew || s === ns) taken.push(...inStore(s))
    else if (s === OPPOSITE[ns]) taken.push(hId)
    else taken.push(vId)
  }

  const said: string[] = []
  const guessed: string[] = []
  const notKept: string[] = []
  const rooms = new Map<string, RoomChange>()
  const change: RoomChange = { boundary: rest }
  if (request.name !== undefined) change.name = request.name
  if (request.use !== undefined) change.use = request.use
  rooms.set(roomId, change)
  const newUse = request.newRoom.use ?? room.use
  if (request.newRoom.use === undefined && room.use !== undefined) guessed.push(`${quoted(request.newRoom.name)} takes the use of ${name} (${quoted(room.use)}): pass new_use to give it another.`)
  const place = placeFacts(room.properties)
  const counted = countedFacts(room.properties)
  const addRooms: Record<string, unknown>[] = [{
    id: request.newRoom.id,
    name: request.newRoom.name,
    ...(newUse !== undefined ? { use: newUse } : {}),
    boundary: taken,
    ...(room.floor !== undefined ? { floor: room.floor } : {}),
    ...(room.outdoor !== undefined ? { outdoor: room.outdoor } : {}),
    ...(room.outdoor !== undefined && room.roofed !== undefined ? { roofed: room.roofed } : {}),
    ...(Object.keys(place).length > 0 ? { properties: place } : {}),
  }]
  if (Object.keys(place).length > 0) guessed.push(`${quoted(request.newRoom.name)} keeps the facts of ${name} (${Object.keys(place).map(quoted).join(', ')}): change them in the plan file where they differ.`)
  if (Object.keys(counted).length > 0) {
    const figures = joined(Object.entries(counted).map(([fact, value]) => sentence('edit.counted.figure', { fact: idName(fact), value: num(String(value)) })), 'join.comma', 'join.and')
    guessed.push(english(sentence('edit.counted.split', { new: idName(request.newRoom.name), room: idName(survey.byId.get(roomId)!.facts.name), facts: figures, roomId: idName(roomId), newId: idName(request.newRoom.id) })))
  }
  if (room.number !== undefined) guessed.push(`${name} keeps its room number ${quoted(room.number)}; ${quoted(request.newRoom.name)} has none.`)
  const hLength = Math.hypot(onEw.at[0] - corner[0], onEw.at[1] - corner[1])
  const vLength = Math.hypot(onNs.at[0] - corner[0], onNs.at[1] - corner[1])
  said.push(`New room ${quoted(request.newRoom.name)} in the ${request.corner} corner of ${name}, ${size.toFixed(2)} m east-west by ${depth.toFixed(2)} m north-south inside: wall ${quoted(hId)}, ${hLength.toFixed(2)} m, and wall ${quoted(vId)}, ${vLength.toFixed(2)} m, ${t.toFixed(2)} m thick.`)

  // The doors and windows of the room's walls at the corner that now lie in the new room.
  const inside = (wall: Wall, offset: number, width: number): boolean => {
    const axis = wallAxis(wall)
    const m = offset + width / 2
    const p = { x: axis.start.x + axis.dir.x * m, y: axis.start.y + axis.dir.y * m }
    return wall.id !== hId && wall.id !== vId && (sx > 0 ? p.x > cx : p.x < cx) && (sy > 0 ? p.y > cy : p.y < cy)
  }
  const moved = (plan.openings ?? []).filter((o) => {
    const wall = [...sides[ew], ...sides[ns]].find((w) => w.id === o.wall)
    return wall !== undefined && inside(wall, o.offset, o.width)
  })
  const kindWord = (type: string): string => (type === 'opening' ? 'opening' : type)
  for (const o of moved) said.push(`${kindWord(o.type)[0]!.toUpperCase()}${kindWord(o.type).slice(1)} ${quoted(o.id)} in wall ${quoted(o.wall)} now belongs to ${quoted(request.newRoom.name)}, not ${name}.`)
  if (moved.length === 0) said.push(`No door or window of ${name} falls in ${quoted(request.newRoom.name)}.`)

  const addOpenings: Record<string, unknown>[] = []
  const doorWidth = request.doorWidth ?? 0.8
  if (doorWidth > 0) {
    // In the longer new wall, centred; its normal side is the side the swing opens to.
    const inH = hLength >= vLength
    const length = inH ? hLength : vLength
    if (length - doorWidth < 0.1) throw new EditRefused(`A ${doorWidth.toFixed(2)} m door does not fit the longer new wall, ${length.toFixed(2)} m: pass door_width 0 for none or a narrower door.`)
    const wallId = inH ? hId : vId
    const to = inH ? onEw.at : onNs.at
    const offset = r3((length - doorWidth) / 2)
    const doorId = freshId(used, `door-${request.newRoom.id}`)
    used.add(doorId)
    // Left of the wall's direction (corner to end) is the side a swing "left" opens to.
    const dir = { x: Math.sign(to[0] - corner[0]), y: Math.sign(to[1] - corner[1]) }
    const left = { x: -dir.y, y: dir.x }
    const toStore = inH ? { x: 0, y: sy } : { x: sx, y: 0 }
    const opensInto = left.x * toStore.x + left.y * toStore.y > 0 ? request.newRoom.name : request.name ?? survey.byId.get(roomId)!.facts.name
    addOpenings.push({ id: doorId, wall: wallId, type: 'door', offset, width: doorWidth, sill: 0, height: 2.1, hinge: 'start', swing: 'left' })
    said.push(`New door ${quoted(doorId)}, ${doorWidth.toFixed(2)} m wide, centred in wall ${quoted(wallId)}.`)
    guessed.push(`Door ${quoted(doorId)} hangs from its end at the new room's inner corner and opens into ${quoted(opensInto)}: grid_change_opening changes that.`)
  }

  const flat = plan.flats?.find((f) => f.rooms.includes(roomId))
  if (flat !== undefined) said.push(`Flat ${quoted(flat.name ?? flat.id)} lists ${quoted(request.newRoom.name)} too.`)
  const flatsPlan = flat === undefined
    ? {}
    : { plan: { flats: plan.flats!.map((f) => (f === flat ? { ...f, rooms: f.rooms.flatMap((id) => (id === roomId ? [id, request.newRoom.id] : [id])) } : f)) } }
  const patch: Patch = { ...flatsPlan, walls: new Map(), openings: new Map(), removeOpenings: new Set(), rooms, said, guessed, notKept, addWalls: [hWall, vWall], addRooms, addOpenings }
  const after = surveyPlan(withPatterns(planAfter(plan, patch)))
  const nets = { before: roomNets(survey), after: roomNets(after) }
  const area = (id: string): number => nets.after.get(id) ?? 0
  const kept = request.name !== undefined ? `${name} (now ${quoted(request.name)})` : name
  said.push(`${kept}: ${(nets.before.get(roomId) ?? 0).toFixed(2)} → ${area(roomId).toFixed(2)} m²; new room ${quoted(request.newRoom.name)}: ${area(request.newRoom.id).toFixed(2)} m².`)
  const hadWindow = (s: Survey, id: string): boolean => s.byId.get(id)?.openings.some((o) => o.type === 'window') ?? false
  const beforeWindows = plan.patterns === undefined ? survey : surveyPlan(withPatterns(plan))
  if (hadWindow(beforeWindows, roomId) && !hadWindow(after, roomId)) notKept.push(`${request.name !== undefined ? quoted(request.name) : name} has no window now: ${hadWindow(after, request.newRoom.id) ? `its window is in ${quoted(request.newRoom.name)}` : 'none is left on its side'}.`)
  const walls: NewWall[] = [{ start: corner, end: onEw.at, thickness: t }, { start: corner, end: onNs.at, thickness: t }]
  return withStanding(survey, patch, [roomId, request.newRoom.id], request, walls)
}
