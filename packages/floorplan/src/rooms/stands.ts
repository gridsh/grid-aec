/**
 * Rooms and stands standing free inside a hall (WRT-111): a booth, a stand, a kiosk or a cleanroom
 * bay that stands away from the hall's walls, which a room's corner cut-out cannot say.
 *
 *   room <id> "<name>" <use|-> <w> x <d> in <room> at x,y [number "<n>"] [type "<t>"]
 *       a room standing in another, its south-west corner at x,y from the drawing's origin, read as a
 *       zone of that room (CNT-8's `partOf`): the hall stays one room, measured, reached and
 *       counted whole, and the zone is named and measured inside it, in no total
 *   stands|booths <w>x<d> row <letter> <n> <east|west|north|south> at x,y [gap <g>] [rows <k>]
 *          [aisle <a>] [in <room>] [use <use>]
 *       n stands of <w> by <d> (east-west by north-south) in a row from x,y, the first stand's
 *       south-west corner, each next the gap past the one before the way the row runs; with rows,
 *       k rows lettered on from <letter>, each the aisle past the one before (north of a row that
 *       runs east or west, east of one that runs north or south). Each stand is a zone of the hall
 *       (the room named after `in`, else the room that holds the row), numbered <letter><k>
 *       (`A1`), with the id `stand-a1` (`booth-a1`) and the room type `stand` (`booth`)
 *
 * Each zone is added to the plan once its hall's walls are worked out: a side along one of the
 * hall's walls lists that wall, every other side is a dividing line of the zone's own (a virtual
 * wall), shared by stands back to back and run on to the centre line of a wall it ends on, as
 * `grid_mark_zone` draws one. A zone line is not a room the compiler places: no later line names it.
 *
 * Refused: a hall not on the zone's floor, a zone not wholly in its hall, stands that overlap each
 * other or another zone, an id already used. Said (`rooms/aisle-blocked`): an aisle a row states
 * that another zone stands in, or that runs out of the hall.
 *
 * The figures: on each floor the stands and booths by number, and in each hall its floor, the floor
 * of its zones and what is left for circulation, the hall less its zones.
 *
 * Pure: words in, zones out; a plan in, a plan with its zones out.
 */
import polygonClipping, { type Pair } from 'polygon-clipping'
import { readUse, safeParseFloorPlan, type FloorPlan, type Room, type RoomUse, type Wall } from '../types/floorplan'
import { english, joined, num, said, type MessageKey, type Values } from '../messages/say'
import { indexPlan, type PlanIndex } from '../geometry/plan'
import { roomFloorArea, tryRoomPolygon } from '../geometry/room'
import { floorOf } from '../geometry/floors'
import { tolerance } from '../geometry/tolerances'
import type { Vec2 } from '../geometry/vec2'
import { f2, isPointWord, metres, numberOf, pointOf, RoomsStop, type PlainNumbers } from './words'
import type { WrittenPlan } from './compile'

/** The first word of the lines that lay out stands. */
export const STAND_LINE_WORDS: readonly string[] = ['stands', 'booths']

/** WRT-111: whether a room line is a room standing in another: `... in <room> at x,y`. */
export function isZoneLine(t: readonly string[]): boolean {
  const k = t.indexOf('in', 4)
  return k > 0 && t[k + 1] !== undefined && t[k + 2] === 'at'
}

/** One zone to add once the walls are worked out. */
interface ZoneDraft {
  readonly line: number
  readonly id: string
  readonly name: string
  readonly use: RoomUse | undefined
  readonly floor: string
  /** The hall as written; null to find the room that holds it. */
  readonly hall: string | null
  readonly box: readonly [number, number, number, number]
  readonly number?: string
  readonly roomType?: string
  /** A stand's kind and row, for the counts and the aisles. */
  readonly stand?: { readonly kind: 'stand' | 'booth'; readonly row: string }
}

/** An aisle a stands line keeps clear: its strip and the row it is in front of. */
interface Aisle {
  readonly line: number
  readonly floor: string
  readonly row: string
  readonly width: number
  readonly box: readonly [number, number, number, number]
  /** The stands of the row whose front it is, which it may touch. */
  readonly of: readonly string[]
}

/** One hall's figures. */
export interface HallFigures {
  readonly hall: string
  readonly floor: string
  readonly area: number
  readonly zones: number
  readonly stands: number
  readonly zoneArea: number
  /** The hall's floor less its zones'. */
  readonly circulation: number
}

/** One floor's stands and booths, by number. */
export interface FloorStands {
  readonly floor: string
  readonly kind: 'stand' | 'booth'
  readonly numbers: readonly string[]
}

/** WRT-111: the zones standing free and the stands, for the result and the answer. */
export interface StandFigures {
  readonly floors: readonly FloorStands[]
  readonly halls: readonly HallFigures[]
}

/** A note the zones make, as the compiler records its others. */
export interface StandNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

const refuse = (at: number, key: MessageKey, values: Values = {}): never => {
  throw new RoomsStop('rooms/zone', english(said(key, { line: at, ...values })), at)
}

const COMPASS = ['east', 'west', 'north', 'south'] as const
type Compass = (typeof COMPASS)[number]

/** A size written `<w>x<d>` or `<w> x <d>`, from word i: the two lengths and the word after. */
function sizeAt(t: readonly string[], i: number, at: number, plain: PlainNumbers, form: MessageKey): { w: number; d: number; next: number } {
  const one = /^(.+)[x×](.+)$/.exec(t[i] ?? '')
  let [ws, ds, next]: [string | undefined, string | undefined, number] = [undefined, undefined, i]
  if (one !== null) [ws, ds, next] = [one[1], one[2], i + 1]
  else if (['x', '×', 'by'].includes(t[i + 1] ?? '')) [ws, ds, next] = [t[i], t[i + 2], i + 3]
  if (ws === undefined || ds === undefined) return refuse(at, form)
  const w = numberOf(ws, at, plain)
  const d = numberOf(ds, at, plain)
  if (!(w > 0) || !(d > 0)) return refuse(at, form)
  return { w, d, next }
}

/** The label of the row after `row`: B after A, A2 after A1. */
function nextRow(row: string, at: number): string {
  if (/^[A-Ya-y]$/.test(row)) return String.fromCharCode(row.charCodeAt(0) + 1)
  const digits = /^(.*?)(\d+)$/.exec(row)
  if (digits !== null) return `${digits[1]}${Number(digits[2]) + 1}`
  return refuse(at, 'rooms.stands.rowsLabel', { row })
}

/** WRT-111: the zone lines and stands lines of a text, read as the compiler meets them. */
export class StandLines {
  private readonly zones: ZoneDraft[] = []
  private readonly aisles: Aisle[] = []

  get written(): boolean {
    return this.zones.length > 0
  }

  /** `room <id> "<name>" <use|-> <w> x <d> in <room> at x,y [number "<n>"] [type "<t>"]`. */
  room(t: readonly string[], at: number, plain: PlainNumbers, floor: string): void {
    const [, id, name, useWord] = t as [string, string, string, string]
    const use = useWord === '-' ? undefined : (readUse(useWord) as RoomUse | undefined)
    if (useWord !== '-' && typeof use !== 'string') refuse(at, 'rooms.zone.form')
    const { w, d, next } = sizeAt(t, 4, at, plain, 'rooms.zone.form')
    let i = next
    let hall: string | null = null
    let corner: [number, number] | null = null
    let number: string | undefined
    let roomType: string | undefined
    while (i < t.length) {
      const word = t[i]!
      if (word === 'in' && t[i + 1] !== undefined && hall === null) {
        hall = t[i + 1]!
        i += 2
      } else if (word === 'at' && t[i + 1] !== undefined && isPointWord(t[i + 1]!) && corner === null) {
        corner = pointOf(t[i + 1]!, at, plain)
        i += 2
      } else if (word === 'number' && t[i + 1] !== undefined && number === undefined) {
        number = t[i + 1]!
        i += 2
      } else if (word === 'type' && t[i + 1] !== undefined && roomType === undefined) {
        roomType = t[i + 1]!
        i += 2
      } else refuse(at, 'rooms.zone.word', { word })
    }
    if (hall === null || corner === null) return refuse(at, 'rooms.zone.form')
    this.zones.push({ line: at, id, name, use, floor, hall, box: [corner[0], corner[1], corner[0] + w, corner[1] + d], ...(number === undefined ? {} : { number }), ...(roomType === undefined ? {} : { roomType }) })
  }

  /** `stands|booths <w>x<d> row <letter> <n> <way> at x,y [gap <g>] [rows <k>] [aisle <a>] [in <room>] [use <use>]`. */
  stands(t: readonly string[], at: number, plain: PlainNumbers, floor: string): void {
    const kind = t[0] === 'booths' ? 'booth' : 'stand'
    const { w, d, next } = sizeAt(t, 1, at, plain, 'rooms.stands.form')
    if (t[next] !== 'row' || t[next + 1] === undefined) return refuse(at, 'rooms.stands.form')
    const first = t[next + 1]!
    const count = Number(t[next + 2])
    if (!Number.isInteger(count) || count < 1) return refuse(at, 'rooms.stands.count', { word: t[next + 2] ?? '' })
    const way = t[next + 3] as Compass
    if (!COMPASS.includes(way)) return refuse(at, 'rooms.stands.form')
    let i = next + 4
    let corner: [number, number] | null = null
    let gap = 0
    let rows = 1
    let aisle: number | null = null
    let hall: string | null = null
    let use: RoomUse | undefined
    const seen = new Set<string>()
    while (i < t.length) {
      const word = t[i]!
      const value = t[i + 1]
      if (value === undefined || seen.has(word)) return refuse(at, 'rooms.stands.form')
      seen.add(word)
      if (word === 'at' && isPointWord(value)) corner = pointOf(value, at, plain)
      else if (word === 'gap') gap = numberOf(value, at, plain)
      else if (word === 'aisle') aisle = numberOf(value, at, plain)
      else if (word === 'rows') {
        rows = Number(value)
        if (!Number.isInteger(rows) || rows < 1) return refuse(at, 'rooms.stands.count', { word: value })
      } else if (word === 'in') hall = value
      else if (word === 'use') {
        const read = readUse(value)
        if (typeof read !== 'string') return refuse(at, 'rooms.stands.form')
        use = read as RoomUse
      } else return refuse(at, 'rooms.zone.word', { word })
      i += 2
    }
    if (corner === null) return refuse(at, 'rooms.stands.form')
    if (gap < 0 || (aisle !== null && aisle < 0)) return refuse(at, 'rooms.stands.form')
    if (rows > 1 && aisle === null) return refuse(at, 'rooms.stands.aisleNeeded', { rows })
    const runsX = way === 'east' || way === 'west'
    const sign = way === 'east' || way === 'north' ? 1 : -1
    let row = first
    for (let r = 0; r < rows; r++) {
      const across = r * ((runsX ? d : w) + (aisle ?? 0))
      const ids: string[] = []
      for (let k = 0; k < count; k++) {
        const along = sign * k * ((runsX ? w : d) + gap)
        const x = corner[0] + (runsX ? along : across)
        const y = corner[1] + (runsX ? across : along)
        const label = `${row}${k + 1}`
        const id = `${kind}-${label.toLowerCase()}`
        ids.push(id)
        this.zones.push({ line: at, id, name: english(said(kind === 'booth' ? 'rooms.stands.booth' : 'rooms.stands.stand', { number: label })), use, floor, hall, box: [x, y, x + w, y + d], number: label, roomType: kind, stand: { kind, row } })
      }
      if (aisle !== null && aisle > 0) {
        // The strip in front of the row: north of a row running east or west, east of one running north or south.
        const boxes = this.zones.slice(-count).map((z) => z.box)
        const lo = Math.min(...boxes.map((b) => (runsX ? b[0] : b[1])))
        const hi = Math.max(...boxes.map((b) => (runsX ? b[2] : b[3])))
        const front = runsX ? corner[1] + across + d : corner[0] + across + w
        const box: [number, number, number, number] = runsX ? [lo, front, hi, front + aisle] : [front, lo, front + aisle, hi]
        this.aisles.push({ line: at, floor, row, width: aisle, box, of: ids })
      }
      if (r + 1 < rows) row = nextRow(row, at)
    }
  }

  /**
   * The plan with every zone added, once its walls are worked out: or the problems that refuse it.
   * `taken` holds the ids the plan uses already.
   */
  finish(plan: WrittenPlan): { plan: WrittenPlan; problems: StandNote[]; warnings: StandNote[]; figures: StandFigures | null } {
    const problems: StandNote[] = []
    const warnings: StandNote[] = []
    const read = safeParseFloorPlan(plan)
    if (read === null || this.zones.length === 0) return { plan, problems, warnings, figures: null }
    const index = indexPlan(read)
    const problem = (line: number, key: MessageKey, values: Values): void => {
      problems.push({ code: 'rooms/zone', line, message: english(said(key, { line, ...values })) })
    }
    const taken = new Set<string>([...plan.walls, ...plan.rooms, ...plan.openings].map((x) => x.id))
    const floorsOf = new Map<string, string>(read.rooms.map((r) => [r.id, floorOf(r)]))
    const halls = read.rooms.filter((r) => r.partOf === undefined)
    const outlines = new Map<string, Vec2[]>()
    for (const room of halls) {
      const outline = tryRoomPolygon(room, index)
      if (outline !== null) outlines.set(room.id, outline)
    }
    const placed: Array<{ zone: ZoneDraft; id: string; hall: Room }> = []
    for (const zone of this.zones) {
      const hall = this.hallOf(zone, halls, outlines)
      if (hall === null) {
        problem(zone.line, zone.hall === null ? 'rooms.stands.noHall' : 'rooms.zone.noHall', { id: zone.id, hall: zone.hall ?? '', floor: zone.floor })
        continue
      }
      const outside = this.outsideArea(zone.box, outlines.get(hall.id)!)
      if (outside > tolerance('areaReported')) {
        problem(zone.line, 'rooms.zone.outside', { id: zone.id, hall: hall.id, area: num(f2(outside)) })
        continue
      }
      // A zone id written on two floors takes its floor's id in front on the later one, as a room's does.
      let id = zone.id
      const other = floorsOf.get(id)
      if (other !== undefined && other !== zone.floor) id = `${zone.floor}-${zone.id}`
      if (taken.has(id)) {
        problem(zone.line, 'rooms.zone.taken', { id: zone.id })
        continue
      }
      const clash = placed.find((p) => p.zone.floor === zone.floor && overlap(p.zone.box, zone.box) > tolerance('areaReported'))
      if (clash !== undefined) {
        problem(zone.line, 'rooms.zone.overlap', { id, other: clash.id, area: num(f2(overlap(clash.zone.box, zone.box))) })
        continue
      }
      taken.add(id)
      floorsOf.set(id, zone.floor)
      placed.push({ zone, id, hall })
    }
    if (problems.length > 0) return { plan, problems, warnings, figures: null }
    // The aisles each row keeps clear: no other zone in them, and inside the hall.
    for (const aisle of this.aisles) {
      const rowZones = placed.filter((p) => aisle.of.includes(p.zone.id) && p.zone.line === aisle.line)
      const hall = rowZones[0]?.hall
      const crossing = placed.filter((p) => p.zone.floor === aisle.floor && !rowZones.includes(p) && overlap(p.zone.box, aisle.box) > tolerance('areaReported')).map((p) => p.id)
      const out = hall === undefined ? 0 : this.outsideArea(aisle.box, outlines.get(hall.id)!)
      if (crossing.length > 0) warnings.push({ code: 'rooms/aisle-blocked', line: aisle.line, message: english(said('rooms.stands.aisleBlocked', { line: aisle.line, row: aisle.row, width: num(f2(aisle.width)), ids: joined(crossing, 'join.comma') })) })
      else if (hall !== undefined && out > tolerance('areaReported')) warnings.push({ code: 'rooms/aisle-blocked', line: aisle.line, message: english(said('rooms.stands.aisleOut', { line: aisle.line, row: aisle.row, width: num(f2(aisle.width)), hall: hall.id })) })
    }
    const walls: Array<WrittenPlan['walls'][number]> = []
    const segments = new Map<string, string>()
    const rooms: Array<WrittenPlan['rooms'][number]> = []
    for (const { zone, id, hall } of placed) {
      const [x0, y0, x1, y1] = zone.box
      const corners: Vec2[] = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ]
      const hallWalls = [...hall.boundary, ...(hall.holes ?? []).flat()].map((w) => index.wallsById.get(w)).filter((w): w is Wall => w !== undefined && w.arc === undefined && w.virtual !== true)
      const boundary = ['s', 'e', 'n', 'w'].map((side, k) => {
        const a = corners[k]!
        const b = corners[(k + 1) % 4]!
        const along = hallWalls.find((wall) => onFace(wall, a, b))
        if (along !== undefined) return along.id
        const [p, q] = [reach(a, b, hallWalls), reach(b, a, hallWalls)]
        const key = segmentKey(p, q)
        const known = segments.get(key)
        if (known !== undefined) return known
        const wallId = `${id}-${side}`
        segments.set(key, wallId)
        walls.push({ id: wallId, start: [r4(p.x), r4(p.y)], end: [r4(q.x), r4(q.y)], thickness: 0, height: 0, kind: 'interior', virtual: true, ...(hall.floor === undefined ? {} : { floor: hall.floor }) })
        return wallId
      })
      rooms.push({
        id,
        name: zone.name,
        ...(zone.use === undefined ? {} : { use: zone.use }),
        boundary,
        ...(hall.floor === undefined ? {} : { floor: hall.floor }),
        partOf: hall.id,
        ...(zone.roomType === undefined ? {} : { roomType: zone.roomType }),
        ...(zone.number === undefined ? {} : { number: zone.number }),
      } as WrittenPlan['rooms'][number])
    }
    // The figures: the stands on each floor, and each hall's floor less its zones'.
    const floors: FloorStands[] = []
    for (const p of placed) {
      if (p.zone.stand === undefined) continue
      const known = floors.find((f) => f.floor === p.zone.floor && f.kind === p.zone.stand!.kind)
      if (known !== undefined) (known.numbers as string[]).push(p.zone.number!)
      else floors.push({ floor: p.zone.floor, kind: p.zone.stand.kind, numbers: [p.zone.number!] })
    }
    const hallFigures: HallFigures[] = []
    for (const hall of [...new Set(placed.map((p) => p.hall))]) {
      const own = placed.filter((p) => p.hall === hall)
      const floor = roomFloorArea(hall, index, outlines.get(hall.id)!)
      const zoneArea = own.reduce((sum, p) => sum + (p.zone.box[2] - p.zone.box[0]) * (p.zone.box[3] - p.zone.box[1]), 0)
      hallFigures.push({ hall: hall.id, floor: floorOf(hall), area: floor, zones: own.length, stands: own.filter((p) => p.zone.stand !== undefined).length, zoneArea, circulation: floor - zoneArea })
    }
    return { plan: { ...plan, walls: [...plan.walls, ...walls], rooms: [...plan.rooms, ...rooms] }, problems, warnings, figures: { floors, halls: hallFigures } }
  }

  /** The room the zone stands in: the one named on its floor, else the smallest that holds it. */
  private hallOf(zone: ZoneDraft, halls: readonly Room[], outlines: ReadonlyMap<string, Vec2[]>): Room | null {
    const own = halls.filter((r) => floorOf(r) === zone.floor && outlines.has(r.id))
    if (zone.hall !== null) return own.find((r) => r.id === zone.hall) ?? own.find((r) => r.id === `${zone.floor}-${zone.hall}`) ?? null
    const holding = own.filter((r) => this.outsideArea(zone.box, outlines.get(r.id)!) <= tolerance('areaReported'))
    holding.sort((a, b) => ringArea(outlines.get(a.id)!) - ringArea(outlines.get(b.id)!))
    return holding[0] ?? null
  }

  /** How much of the box lies outside the outline, in square metres. */
  private outsideArea(box: readonly [number, number, number, number], outline: readonly Vec2[]): number {
    const pieces = polygonClipping.difference([boxRing(box)], [outline.map((p) => [p.x, p.y] as Pair)])
    return pieces.reduce((sum, polygon) => sum + polygon.reduce((s, ring, k) => s + (k === 0 ? 1 : -1) * ringArea(ring.map(([x, y]) => ({ x, y }))), 0), 0)
  }
}

const r4 = (v: number): number => Number(metres(v))

function boxRing(box: readonly [number, number, number, number]): Pair[] {
  const [x0, y0, x1, y1] = box
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]
}

function ringArea(ring: readonly Vec2[]): number {
  return Math.abs(ring.reduce((sum, p, i) => sum + p.x * ring[(i + 1) % ring.length]!.y - ring[(i + 1) % ring.length]!.x * p.y, 0)) / 2
}

/** The floor two boxes share, in square metres. */
function overlap(a: readonly [number, number, number, number], b: readonly [number, number, number, number]): number {
  return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
}

/** A segment's key whichever way it runs, to the tenth of a millimetre. */
function segmentKey(a: Vec2, b: Vec2): string {
  const [p, q] = [`${metres(a.x)},${metres(a.y)}`, `${metres(b.x)},${metres(b.y)}`]
  return p < q ? `${p}|${q}` : `${q}|${p}`
}

/** A wall's centre line: a point, its unit direction, its length and its half thickness. */
function lineOf(wall: Wall): { p: Vec2; u: Vec2; length: number; half: number } {
  const d = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
  const length = Math.hypot(d.x, d.y) || 1
  return { p: { x: wall.start[0], y: wall.start[1] }, u: { x: d.x / length, y: d.y / length }, length, half: wall.thickness / 2 }
}

/** Where a point stands from a wall's centre line: across it and along it. */
function standing(wall: Wall, point: Vec2): { across: number; along: number; line: ReturnType<typeof lineOf> } {
  const line = lineOf(wall)
  const d = { x: point.x - line.p.x, y: point.y - line.p.y }
  return { across: Math.abs(d.x * line.u.y - d.y * line.u.x), along: d.x * line.u.x + d.y * line.u.y, line }
}

/** Whether the side from a to b lies on one face of the wall, within its length. */
function onFace(wall: Wall, a: Vec2, b: Vec2): boolean {
  const near = tolerance('wallContact')
  return [a, b].every((p) => {
    const at = standing(wall, p)
    return Math.abs(at.across - at.line.half) <= near && at.along >= -at.line.half - near && at.along <= at.line.length + at.line.half + near
  })
}

/** The end `a` of a dividing line from b to a, run on to the centre line of a wall whose face it ends on. */
function reach(a: Vec2, b: Vec2, walls: readonly Wall[]): Vec2 {
  const near = tolerance('wallContact')
  const d = { x: a.x - b.x, y: a.y - b.y }
  const length = Math.hypot(d.x, d.y) || 1
  const u = { x: d.x / length, y: d.y / length }
  for (const wall of walls) {
    const at = standing(wall, a)
    if (at.line.half <= 0 || Math.abs(at.across - at.line.half) > near) continue
    if (at.along < -near || at.along > at.line.length + near) continue
    // Only a wall the line meets end on: the line runs across it, not along it.
    if (Math.abs(u.x * at.line.u.x + u.y * at.line.u.y) > tolerance('writtenParallel')) continue
    return { x: a.x + u.x * at.line.half, y: a.y + u.y * at.line.half }
  }
  return a
}

/** The numbers of a floor's stands, each row's run of numbers as its first to its last. */
function numbersSaid(numbers: readonly string[]): ReturnType<typeof joined> {
  const runs: string[][] = []
  for (const n of numbers) {
    const last = runs[runs.length - 1]
    const prev = last?.[last.length - 1]
    const [, row, k] = /^(.*?)(\d+)$/.exec(n) ?? [n, n, '']
    const [, prow, pk] = prev === undefined ? [] : (/^(.*?)(\d+)$/.exec(prev) ?? [])
    if (last !== undefined && prow === row && k !== '' && pk !== undefined && Number(k) === Number(pk) + 1) last.push(n)
    else runs.push([n])
  }
  return joined(
    runs.map((run) => (run.length === 1 ? run[0]! : said('rooms.stands.answer.range', { first: run[0]!, last: run[run.length - 1]! }))),
    'join.comma'
  )
}

/** WRT-111: the answer's lines for the stands and the rooms standing free in their halls. */
export function standsAnswer(figures: StandFigures): string[] {
  const lines = [english(said('rooms.stands.answer'))]
  for (const floor of figures.floors) {
    lines.push(`  ${english(said(floor.kind === 'booth' ? 'rooms.stands.answer.booths' : 'rooms.stands.answer.stands', { floor: floor.floor, count: floor.numbers.length, numbers: numbersSaid(floor.numbers) }))}`)
  }
  for (const hall of figures.halls) {
    lines.push(
      `  ${english(said('rooms.stands.answer.hall', { hall: hall.hall, area: num(f2(hall.area)), zoneArea: num(f2(hall.zoneArea)), zones: hall.zones, stands: hall.stands, circulation: num(f2(hall.circulation)) }))}`
    )
  }
  return lines
}

// ---------------------------------------------------------------------------------------------
// The read-back: a zone standing free in its hall, read as its own line

/** WRT-111: the zones of a plan a room line `... in <hall> at x,y` gives back, set apart from the rest. */
export interface FreeZones {
  /** The plan without them and the dividing lines only they list. */
  readonly rest: FloorPlan
  /** Their lines, by floor. */
  readonly lines: ReadonlyMap<string, readonly string[]>
  readonly rooms: ReadonlySet<string>
  readonly walls: ReadonlySet<string>
  /** Each zone and each of its own lines as the plan has them, to check a writing gives them back. */
  readonly kept: ReadonlyMap<string, string>
}

/** The fields of a zone room the line writes; a zone with any other is not given back by one. */
const ZONE_FIELDS: ReadonlySet<string> = new Set(['id', 'name', 'use', 'boundary', 'floor', 'partOf', 'roomType', 'number'])
/** The fields of a dividing line the line writes. */
const LINE_FIELDS: ReadonlySet<string> = new Set(['id', 'start', 'end', 'thickness', 'height', 'kind', 'virtual', 'floor'])

const zoneKept = (room: { readonly [key: string]: unknown }): string => JSON.stringify(['id', 'name', 'use', 'boundary', 'floor', 'partOf', 'roomType', 'number'].map((k) => room[k] ?? null))
const lineKept = (wall: { readonly id: string; readonly start: readonly number[]; readonly end: readonly number[]; readonly floor?: string }): string =>
  JSON.stringify([wall.id, ...wall.start.map(metres), ...wall.end.map(metres), wall.floor ?? null])

const quoted = (text: string): string => (text.includes('"') ? `'${text}'` : `"${text}"`)

/**
 * WRT-111: the zones of the plan that stand free in their hall as a room line writes them: a
 * rectangle square to the drawing, each side on one of the hall's walls or a dividing line no room
 * but such a zone lists, and no field the line has no word for. Null when the plan has none.
 */
export function freeZones(plan: FloorPlan): FreeZones | null {
  if (!plan.rooms.some((r) => r.partOf !== undefined)) return null
  const index = indexPlan(plan)
  const byId = new Map(plan.rooms.map((r) => [r.id, r]))
  const candidates = plan.rooms.filter((zone) => {
    const hall = zone.partOf === undefined ? undefined : byId.get(zone.partOf)
    if (hall === undefined || hall.partOf !== undefined || floorOf(hall) !== floorOf(zone)) return false
    if (Object.keys(zone).some((k) => !ZONE_FIELDS.has(k)) || zone.name.includes('"') && zone.name.includes("'")) return false
    return zone.boundary.length === 4
  })
  const zoneIds = new Set(candidates.map((z) => z.id))
  const listedBy = new Map<string, string[]>()
  for (const room of plan.rooms) for (const id of [...room.boundary, ...(room.holes ?? []).flat()]) listedBy.set(id, [...(listedBy.get(id) ?? []), room.id])
  const lines = new Map<string, string[]>()
  const rooms = new Set<string>()
  const walls = new Set<string>()
  const kept = new Map<string, string>()
  for (const zone of candidates) {
    const hall = byId.get(zone.partOf!)!
    const hallWalls = new Set([...hall.boundary, ...(hall.holes ?? []).flat()])
    const own = zone.boundary.filter((id) => !hallWalls.has(id))
    const fit = zone.boundary.every((id) => {
      const wall = index.wallsById.get(id)
      if (wall === undefined) return false
      if (hallWalls.has(id)) return wall.virtual !== true
      return wall.virtual === true && Object.keys(wall).every((k) => LINE_FIELDS.has(k)) && (listedBy.get(id) ?? []).every((r) => zoneIds.has(r))
    })
    const outline = fit ? tryRoomPolygon(zone, index) : null
    if (outline === null || outline.length !== 4) continue
    const xs = outline.map((p) => p.x)
    const ys = outline.map((p) => p.y)
    const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    const square = outline.every((p) => (Math.abs(p.x - x0) <= tolerance('joint') || Math.abs(p.x - x1) <= tolerance('joint')) && (Math.abs(p.y - y0) <= tolerance('joint') || Math.abs(p.y - y1) <= tolerance('joint')))
    if (!square) continue
    const floor = floorOf(zone)
    const words = [
      `room ${zone.id} ${quoted(zone.name)} ${zone.use ?? '-'} ${metres(x1 - x0)} x ${metres(y1 - y0)} in ${hall.id} at ${metres(x0)},${metres(y0)}`,
      ...(zone.number === undefined ? [] : [`number ${quoted(zone.number)}`]),
      ...(zone.roomType === undefined ? [] : [`type ${quoted(zone.roomType)}`]),
    ]
    lines.set(floor, [...(lines.get(floor) ?? []), words.join(' ')])
    rooms.add(zone.id)
    kept.set(zone.id, zoneKept(zone))
    for (const id of own) {
      walls.add(id)
      kept.set(id, lineKept(index.wallsById.get(id)!))
    }
  }
  if (rooms.size === 0) return null
  const rest: FloorPlan = { ...plan, rooms: plan.rooms.filter((r) => !rooms.has(r.id)), walls: plan.walls.filter((w) => !walls.has(w.id)) }
  return { rest, lines, rooms, walls, kept }
}

/**
 * WRT-111: the zone lines put in a text, each floor's at the end of that floor's lines, and the
 * line each line of the text with them was in the text without them (null for a zone line).
 */
export function withZoneLines(text: string, free: FreeZones): { text: string; lineBefore: (line: number) => number | null } {
  const lines: Array<{ text: string; was: number | null }> = text
    .replace(/\n$/, '')
    .split('\n')
    .map((t, i) => ({ text: t, was: i + 1 }))
  const floorAt = (id: string): number => lines.findIndex((l) => new RegExp(`^floor ${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(l.text))
  // From the last floor to the first, so each insertion leaves the places before it as they are.
  const order = [...free.lines.keys()].sort((a, b) => floorAt(b) - floorAt(a))
  for (const floor of order) {
    const start = floorAt(floor)
    const next = start < 0 ? -1 : lines.findIndex((l, i) => i > start && /^floor\s/.test(l.text))
    lines.splice(next < 0 ? lines.length : next, 0, ...free.lines.get(floor)!.map((t) => ({ text: t, was: null })))
  }
  return { text: `${lines.map((l) => l.text).join('\n')}\n`, lineBefore: (line) => lines[line - 1]?.was ?? null }
}

/**
 * WRT-111: a writing of the text with zone lines, its zones set apart again: the plan as the rest
 * of the reading compares it, and whether every zone and its own lines came back as they were.
 */
export function withoutZonesAgain(plan: WrittenPlan, free: FreeZones): { plan: WrittenPlan; same: boolean } {
  const rooms = plan.rooms.filter((r) => free.rooms.has(r.id))
  const walls = plan.walls.filter((w) => free.walls.has(w.id))
  const same =
    rooms.length === free.rooms.size &&
    walls.length === free.walls.size &&
    rooms.every((r) => free.kept.get(r.id) === zoneKept(r as unknown as { readonly [key: string]: unknown })) &&
    walls.every((w) => free.kept.get(w.id) === lineKept(w))
  return { plan: { ...plan, rooms: plan.rooms.filter((r) => !free.rooms.has(r.id)), walls: plan.walls.filter((w) => !free.walls.has(w.id)) }, same }
}
