/**
 * CMD-72: a first layout of a big brief (more rooms than BRF-6's `layOut` tries every way of
 * sharing, up to `layoutWingRooms`), as bars of rooms along corridors, written as rooms text
 * (WRT-2) with every room placed by its corner (`at x,y`), so the bars meet exactly at the
 * inside wall's thickness and the plan is an ordinary plan written from rooms text.
 *
 * - A bar is two rows of rooms, one each side of a corridor. Every row of the layout is as deep
 *   as one depth: of the sides asked, the one that keeps the most rooms' sizes, never less than
 *   the deepest room needs. A room given only an area keeps it at that depth (no side under its
 *   shortest, WRT-61). A room shallower than the row is made as deep as it: the answer names it.
 * - `rows`: bars side by side north to south, an open yard (`layoutYard`) between two, joined at
 *   their west end by a spine corridor. Of every count of bars, the squarest outline is kept.
 * - `wings`: two, three or four bars (east, west, north, south) meeting at a central hall.
 * - `court`: a ring of rooms, a corridor ring inside it and a ring of rooms facing the court, round
 *   an unroofed outdoor courtyard no narrower than `layoutYard`.
 * - Rooms fill the rows in the brief's order, each row up to its share of them, so every row is
 *   about as full. A row's end left over takes a spare room when one fits (`layoutNarrowest`),
 *   else its last room takes it up; with `sizes`, rows of bars end where their rooms end instead.
 *   A court always closes.
 * - `floors` deals the rooms over that many floors in the brief's order, every floor on the frame
 *   of the first, so floors of alike rooms are drawn alike.
 *
 * It places no door, window or stair. Pure and deterministic: the same request gives the same
 * text, byte for byte. Nothing here reads or writes a file.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { slug, type LayoutRoom, type LayoutShape, type LayoutTouch } from '@ongrid/floorplan/rooms'

export const ARRANGEMENTS = ['rows', 'wings', 'court'] as const
export type Arrangement = (typeof ARRANGEMENTS)[number]

/** Rooms text's own wall thicknesses, written out at the top of the text so it says what it draws. */
const WALLS = { outside: 0.3, inside: 0.1 } as const

export interface WingsRequest {
  readonly rooms: readonly LayoutRoom[]
  readonly touch: readonly LayoutTouch[]
  /** The brief's corridor: its name and width name the corridors, or null for Grid's. */
  readonly hall: LayoutRoom | null
  readonly shape: LayoutShape
  readonly arrangement: Arrangement
  readonly floors: number
}

/** A room as drawn: its corner and inside size, east-west by north-south. */
export interface WingRoom {
  readonly id: string
  readonly name: string
  /** Its place in the request's rooms, or null for a room Grid added. */
  readonly index: number | null
  /** What Grid added it as, or null for a room of the brief. */
  readonly added: 'corridor' | 'hall' | 'spare' | 'court' | null
  readonly floor: string
  readonly at: readonly [number, number]
  readonly width: number
  readonly depth: number
  /** Whether its size is the one asked: its inside size either way round, or its area. */
  readonly kept: boolean
}

export interface WingsLayout {
  readonly text: string
  readonly arrangement: Arrangement
  /** How many bars, wings or rings. */
  readonly bars: number
  readonly rooms: readonly WingRoom[]
  /** The rectangle round every room's inside faces and the walls between them, east-west by north-south. */
  readonly outline: readonly [number, number]
  readonly depth: number
  readonly corridor: number
  readonly floors: readonly string[]
  readonly touch: { readonly wished: number; readonly held: number }
}

/** Why a brief cannot be laid out in bars. */
export class WingsRefused extends Error {
  override readonly name = 'WingsRefused'
}

const cm = (v: number): number => Math.round(v * 100)
const r4 = (v: number): number => Math.round(v * 10_000) / 10_000
const fmt = (v: number): string => String(r4(v))
const eps = (): number => tolerance('lengthEqual')


const quote = (name: string): string => (name.includes('"') ? `'${name}'` : `"${name}"`)

/** The shortest side a room given only an area may have (WRT-61), as BRF-6 has it. */
function shortest(area: number): number {
  return r4(Math.max(Math.min(limit('layoutNarrowest'), Math.sqrt(area)), Math.sqrt(area / limit('layoutLongest'))))
}

/** The one depth every row takes: of the sides asked, the one that keeps most rooms' sizes, at least the deepest room's need. */
export function rowDepth(rooms: readonly LayoutRoom[]): number {
  const need = Math.max(0, ...rooms.map((room) => (room.inside === null ? shortest(room.area!) : Math.min(...room.inside))))
  const sized = rooms.filter((room) => room.inside !== null)
  if (sized.length === 0) return r4(Math.max(need, cm(Math.sqrt(Math.max(...rooms.map((room) => room.area!)))) / 100))
  const candidates = [...new Set(sized.flatMap((room) => room.inside!).map(r4))].filter((d) => d >= need - eps()).sort((a, b) => a - b)
  if (candidates.length === 0) return r4(need)
  const keeps = (d: number): number => sized.filter((room) => room.inside!.some((side) => cm(side) === cm(d))).length
  return candidates.reduce((best, d) => (keeps(d) > keeps(best) ? d : best))
}

/** A room's length along its row, whether its size is kept, and whether it was given only an area. */
interface Width {
  readonly w: number
  readonly kept: boolean
  readonly soft: boolean
}

/** A room's length along its row in a row of the given depth. */
function along(room: LayoutRoom, depth: number): Width {
  if (room.inside === null) {
    const w = r4(Math.max(room.area! / depth, shortest(room.area!)))
    return { w, kept: Math.abs(w * depth - room.area!) < tolerance('areaReported'), soft: true }
  }
  const [a, b] = [...room.inside].sort((x, y) => x - y) as [number, number]
  // The side as deep as the row runs across it; else the longer side runs along the row.
  if (cm(b) === cm(depth)) return { w: r4(a), kept: true, soft: false }
  if (cm(a) === cm(depth)) return { w: r4(b), kept: true, soft: false }
  return { w: r4(b <= depth + eps() ? a : b), kept: false, soft: false }
}

type Dir = 'e' | 'w' | 'n' | 's'

/** A row of rooms: from `from` along `dir`, `length` long, between `lo` and `hi` across it. */
interface Strip {
  readonly from: number
  readonly dir: Dir
  readonly lo: number
  readonly hi: number
  readonly length: number
  /** Whether its end must close (a court's), so a short end is taken up even with `sizes`. */
  readonly closes: boolean
}

/** A rectangle Grid adds whole: a corridor, the hall, the court. */
interface Block {
  readonly kind: 'corridor' | 'hall' | 'court'
  readonly x: number
  readonly y: number
  readonly w: number
  readonly d: number
}

interface Frame {
  readonly strips: readonly Strip[]
  readonly blocks: readonly Block[]
  readonly bars: number
}

const box = (strip: Strip, at: number, w: number): { x: number; y: number; w: number; d: number } => {
  const across = strip.hi - strip.lo
  switch (strip.dir) {
    case 'e': return { x: strip.from + at, y: strip.lo, w, d: across }
    case 'w': return { x: strip.from - at - w, y: strip.lo, w, d: across }
    case 'n': return { x: strip.lo, y: strip.from + at, w: across, d: w }
    case 's': return { x: strip.lo, y: strip.from - at - w, w: across, d: w }
  }
}

/** One bar along `dir` from `from`, its rows `depth` deep and its corridor `corridor` wide, `lo` its south or west face. */
function bar(from: number, dir: Dir, lo: number, length: number, depth: number, corridor: number): { strips: Strip[]; block: Block } {
  const t = WALLS.inside
  const mid = lo + depth + t
  const strips: Strip[] = [
    { from, dir, lo, hi: lo + depth, length, closes: false },
    { from, dir, lo: mid + corridor + t, hi: mid + corridor + t + depth, length, closes: false },
  ]
  const start = dir === 'e' || dir === 'n' ? from : from - length
  const block: Block = dir === 'e' || dir === 'w' ? { kind: 'corridor', x: start, y: mid, w: length, d: corridor } : { kind: 'corridor', x: mid, y: start, w: corridor, d: length }
  return { strips, block }
}

/** Bars side by side north to south, an open yard between two, a spine corridor at their west end. */
function rowsFrame(bars: number, length: number, depth: number, corridor: number): Frame {
  const t = WALLS.inside
  const thick = 2 * depth + corridor + 2 * t
  const strips: Strip[] = []
  const blocks: Block[] = []
  for (let k = 0; k < bars; k++) {
    const made = bar(corridor + t, 'e', k * (thick + limit('layoutYard')), length, depth, corridor)
    strips.push(...made.strips)
    blocks.push(made.block)
  }
  if (bars > 1) blocks.unshift({ kind: 'corridor', x: 0, y: 0, w: corridor, d: bars * thick + (bars - 1) * limit('layoutYard') })
  return { strips, blocks, bars }
}

/** Two to four bars meeting at a central hall as wide as a bar: east, west, north, then south. */
function wingsFrame(wings: number, length: number, depth: number, corridor: number): Frame {
  const t = WALLS.inside
  const thick = 2 * depth + corridor + 2 * t
  const ends: ReadonlyArray<[number, Dir]> = [[thick + t, 'e'], [-t, 'w'], [thick + t, 'n'], [-t, 's']]
  const strips: Strip[] = []
  const blocks: Block[] = [{ kind: 'hall', x: 0, y: 0, w: thick, d: thick }]
  for (const [from, dir] of ends.slice(0, wings)) {
    const made = bar(from, dir, 0, length, depth, corridor)
    strips.push(...made.strips)
    blocks.push(made.block)
  }
  return { strips, blocks, bars: wings }
}

/**
 * Rings round a court `court` by `court` m: rooms outside, a corridor ring and, with two rings,
 * rooms facing the court. The walls round the court face outdoor space, so they are outside walls.
 */
function courtFrame(rings: 1 | 2, court: number, depth: number, corridor: number): Frame {
  const t = WALLS.inside
  // From the outside face of the ring of rooms to the court's edge.
  const band = depth + t + corridor + (rings === 2 ? t + depth : 0) + WALLS.outside
  const side = 2 * band + court
  const strips: Strip[] = []
  const blocks: Block[] = []
  // A ring of rooms `depth` deep inside the square from (o, o), `s` on a side: south from the west,
  // east from the south, north from the east and west from the north, so the ring runs round.
  const ring = (o: number, s: number): void => {
    const inner = s - 2 * depth - 2 * t
    strips.push(
      { from: o, dir: 'e', lo: o, hi: o + depth, length: s, closes: true },
      { from: o + depth + t, dir: 'n', lo: o + s - depth, hi: o + s, length: inner, closes: true },
      { from: o + s, dir: 'w', lo: o + s - depth, hi: o + s, length: s, closes: true },
      { from: o + s - depth - t, dir: 's', lo: o, hi: o + depth, length: inner, closes: true },
    )
  }
  ring(0, side)
  const c = depth + t
  const cs = side - 2 * c
  blocks.push(
    { kind: 'corridor', x: c, y: c, w: cs, d: corridor },
    { kind: 'corridor', x: c + cs - corridor, y: c + corridor + t, w: corridor, d: cs - 2 * corridor - 2 * t },
    { kind: 'corridor', x: c, y: c + cs - corridor, w: cs, d: corridor },
    { kind: 'corridor', x: c, y: c + corridor + t, w: corridor, d: cs - 2 * corridor - 2 * t },
  )
  const o = c + corridor + t
  if (rings === 2) ring(o, side - 2 * o)
  blocks.push({ kind: 'court', x: band, y: band, w: court, d: court })
  return { strips, blocks, bars: rings }
}

interface Placed {
  readonly index: number | null
  readonly strip: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly d: number
  readonly kept: boolean
}

/**
 * The rooms in the strips, each strip up to its share of the rooms' length, in order. Null when
 * they do not all fit. A strip's end left over takes a spare room, or its last room given only an
 * area (else its last room) takes it up and the rooms after it move along.
 */
function fill(frame: Frame, rooms: readonly number[], widths: readonly Width[], ragged: boolean): Placed[] | null {
  const t = WALLS.inside
  const need = rooms.reduce((sum, i) => sum + widths[i]!.w + t, 0)
  const room = frame.strips.reduce((sum, s) => sum + s.length + t, 0)
  if (need > room + eps()) return null
  const share = need / room
  const placed: Placed[] = []
  let next = 0
  let used = 0
  let offered = 0
  frame.strips.forEach((strip, k) => {
    offered += strip.length + t
    const target = offered * share
    let at = 0
    const here: Array<{ index: number | null; at: number; w: number; kept: boolean }> = []
    while (next < rooms.length) {
      const i = rooms[next]!
      const w = widths[i]!.w
      const last = k === frame.strips.length - 1
      if (at + w > strip.length + eps()) break
      // Up to its share: a room goes in when more than half of it falls within the share.
      if (!last && used + w / 2 > target + eps()) break
      here.push({ index: i, at, w, kept: widths[i]!.kept })
      at += w + t
      used += w + t
      next++
    }
    const left = here.length === 0 ? strip.length : r4(strip.length - (at - t))
    if (left > eps() && !(ragged && !strip.closes)) {
      if (here.length === 0 || left >= limit('layoutNarrowest') + t) {
        here.push({ index: null, at: here.length === 0 ? 0 : at, w: here.length === 0 ? left : r4(left - t), kept: true })
      } else {
        const soft = here.map((p) => p.index !== null && widths[p.index]!.soft).lastIndexOf(true)
        const longer = soft >= 0 ? soft : here.length - 1
        here[longer] = { ...here[longer]!, w: r4(here[longer]!.w + left), kept: false }
        for (let j = longer + 1; j < here.length; j++) here[j] = { ...here[j]!, at: r4(here[j]!.at + left) }
      }
    }
    placed.push(...here.map((p) => ({ index: p.index, strip: k, ...box(strip, p.at, p.w), kept: p.kept })))
  })
  return next === rooms.length ? placed : null
}

/** The smallest frame of the arrangement that holds the rooms, of each count tried the squarest. */
function frameFor(request: WingsRequest, perFloor: readonly (readonly number[])[], widths: readonly Width[], depth: number, corridor: number): { frame: Frame; floors: Placed[][] } {
  const t = WALLS.inside
  const ragged = request.shape === 'sizes'
  const most = perFloor.reduce((a, b) => (b.length > a.length ? b : a))
  const frontage = most.reduce((sum, i) => sum + widths[i]!.w + t, 0)
  const longest = Math.max(...most.map((i) => widths[i]!.w))
  const step = 0.1
  const tryFrame = (make: (length: number) => Frame, from: number): { frame: Frame; floors: Placed[][] } | null => {
    // Upward from the shortest that could hold them, a step at a time, until every floor fits.
    for (let length = Math.max(longest, from); length < from + frontage + 50; length = r4(length + step)) {
      const frame = make(length)
      const floors = perFloor.map((rooms) => fill(frame, rooms, widths, ragged))
      if (floors.every((f) => f !== null)) return { frame, floors: floors as Placed[][] }
    }
    return null
  }
  const choices: Array<{ frame: Frame; floors: Placed[][] }> = []
  if (request.arrangement === 'rows') {
    for (let bars = 1; bars <= Math.max(1, Math.ceil(most.length / 2)); bars++) {
      const found = tryFrame((length) => rowsFrame(bars, length, depth, corridor), frontage / (2 * bars))
      if (found !== null) choices.push(found)
      // More bars than make a square only make it longer north to south.
      if (found !== null && extent(found.frame, found.floors)[1] > extent(found.frame, found.floors)[0]) break
    }
  } else if (request.arrangement === 'wings') {
    const wings = most.length >= 32 ? 4 : most.length >= 16 ? 3 : 2
    const found = tryFrame((length) => wingsFrame(wings, length, depth, corridor), frontage / (2 * wings))
    if (found !== null) choices.push(found)
  } else {
    // The court's side: at least the yard, growing until one ring, or two, hold the rooms; the smaller is kept.
    for (const rings of [1, 2] as const) {
      const found = tryFrame((court) => courtFrame(rings, court, depth, corridor), limit('layoutYard'))
      if (found !== null) choices.push(found)
    }
  }
  if (choices.length === 0) throw new WingsRefused(`no ${request.arrangement} of bars ${fmt(depth)} m deep was found to hold its rooms`)
  // The squarest, then the smallest, then the first tried.
  const key = (c: { frame: Frame; floors: Placed[][] }): number[] => {
    const [w, d] = extent(c.frame, c.floors)
    return [cm(Math.abs(w - d)), cm(w * d)]
  }
  return choices.reduce((best, c) => {
    const [a, b] = [key(c), key(best)]
    return a[0]! < b[0]! || (a[0] === b[0] && a[1]! < b[1]!) ? c : best
  })
}

/** The rectangle round every block and room of every floor. */
function extent(frame: Frame, floors: readonly (readonly Placed[])[]): [number, number] {
  const all = [...frame.blocks, ...floors.flat()]
  const xs = all.flatMap((b) => [b.x, b.x + b.w])
  const ys = all.flatMap((b) => [b.y, b.y + b.d])
  return [r4(Math.max(...xs) - Math.min(...xs)), r4(Math.max(...ys) - Math.min(...ys))]
}

/** The words for a room Grid adds, by kind, numbered when there is more than one on a floor. */
const ADDED_NAMES = { corridor: 'Corridor', hall: 'Central hall', spare: 'Spare', court: 'Court' } as const

/** Lays the rooms out in bars, as rooms text and what it drew. */
export function layOutWings(request: WingsRequest): WingsLayout {
  const rooms = request.rooms
  if (rooms.length === 0) throw new WingsRefused('there is no room with a size to place')
  if (rooms.length > limit('layoutWingRooms')) throw new WingsRefused(`it holds ${rooms.length} rooms to place, and a first layout places at most ${limit('layoutWingRooms')}`)
  const floorCount = Math.max(1, Math.min(Math.floor(request.floors), rooms.length))
  const depth = rowDepth(rooms)
  const corridor = request.hall?.inside != null ? Math.min(...request.hall.inside) : limit('layoutHall')
  const widths = rooms.map((room) => along(room, depth))
  const per = Math.ceil(rooms.length / floorCount)
  const perFloor = Array.from({ length: floorCount }, (_, f) => rooms.map((_, i) => i).slice(f * per, (f + 1) * per)).filter((list) => list.length > 0)
  const { frame, floors } = frameFor(request, perFloor, widths, depth, corridor)

  // Every room on the frame moved so the layout's south-west corner is at 0,0.
  const all = [...frame.blocks, ...floors.flat()]
  const dx = -Math.min(...all.map((b) => b.x))
  const dy = -Math.min(...all.map((b) => b.y))
  const used = new Set<string>()
  const lines: string[] = [
    `# A first layout from the brief (CMD-72): ${request.arrangement}, every row ${fmt(depth)} m deep along corridors ${fmt(corridor)} m wide. Change it and write it again.`,
    `walls outside ${WALLS.outside} inside ${WALLS.inside}`,
  ]
  const drawn: WingRoom[] = []
  const floorIds: string[] = []
  const corridorName = request.hall?.name ?? ADDED_NAMES.corridor
  const corridorUse = request.hall?.use ?? 'corridor'
  floors.forEach((placed, f) => {
    const floorId = floorCount === 1 ? 'ground' : f === 0 ? 'ground' : `floor-${f}`
    floorIds.push(floorId)
    if (floorCount > 1) lines.push(`floor ${floorId} "${f === 0 ? 'Ground floor' : `Floor ${f}`}" level ${f}`)
    const counts = { corridor: 0, hall: 0, spare: 0, court: 0 }
    const named = (kind: keyof typeof ADDED_NAMES, many: boolean): string => {
      counts[kind]++
      const base = kind === 'corridor' ? corridorName : ADDED_NAMES[kind]
      return many ? `${base} ${counts[kind]}` : base
    }
    const write = (name: string, use: string | null, x: number, y: number, w: number, d: number, extra = ''): string => {
      const id = slug(floorCount > 1 && f > 0 ? `${name} ${floorId}` : name, used)
      lines.push(`room ${id} ${quote(name)} ${use ?? '-'} ${fmt(w)} x ${fmt(d)} at ${fmt(x + dx)},${fmt(y + dy)}${extra}`)
      return id
    }
    const corridors = frame.blocks.filter((b) => b.kind === 'corridor').length
    for (const block of frame.blocks) {
      const name = named(block.kind, block.kind === 'corridor' && corridors > 1)
      const use = block.kind === 'court' ? null : block.kind === 'corridor' ? corridorUse : 'corridor'
      const id = write(name, use, block.x, block.y, block.w, block.d, block.kind === 'court' ? ' outdoor courtyard unroofed' : '')
      drawn.push({ id, name, index: null, added: block.kind, floor: floorId, at: [r4(block.x + dx), r4(block.y + dy)], width: r4(block.w), depth: r4(block.d), kept: true })
    }
    const spares = placed.filter((p) => p.index === null).length
    for (const p of placed) {
      const room = p.index === null ? null : rooms[p.index]!
      const name = room?.name ?? named('spare', spares > 1)
      const id = write(name, room === null ? null : room.use, p.x, p.y, p.w, p.d)
      const kept = room === null ? true : p.kept && (room.inside === null ? true : cm(Math.min(p.w, p.d)) === cm(Math.min(...room.inside)) && cm(Math.max(p.w, p.d)) === cm(Math.max(...room.inside)))
      drawn.push({ id, name, index: p.index, added: room === null ? 'spare' : null, floor: floorId, at: [r4(p.x + dx), r4(p.y + dy)], width: r4(p.w), depth: r4(p.d), kept: room !== null && room.inside === null ? Math.abs(p.w * p.d - room.area!) < tolerance('areaReported') : kept })
    }
  })

  // A wish holds when its two rooms stand side by side in one row, or one of them is a corridor.
  const byIndex = new Map<number, Placed>()
  floors.forEach((placed) => placed.forEach((p) => { if (p.index !== null) byIndex.set(p.index, p) }))
  const rowOf = floors.map((placed) => placed.filter((p) => p.index !== null))
  const touches = (a: number, b: number): boolean => rowOf.some((row) => row.some((p, k) => k > 0 && p.strip === row[k - 1]!.strip && ((p.index === a && row[k - 1]!.index === b) || (p.index === b && row[k - 1]!.index === a))))
  const indexOf = (name: string): number[] => rooms.flatMap((room, i) => (room.name.trim().toLowerCase() === name.trim().toLowerCase() ? [i] : []))
  const isCorridor = (name: string): boolean => request.hall !== null && request.hall.name.trim().toLowerCase() === name.trim().toLowerCase()
  const wishes = request.touch.filter((wish) => wish.rooms.every((name) => indexOf(name).length > 0 || isCorridor(name)))
  const held = wishes.filter((wish) => {
    const [a, b] = wish.rooms
    const together = isCorridor(a) || isCorridor(b) || indexOf(a).some((x) => indexOf(b).some((y) => x !== y && touches(x, y)))
    return together === (wish.level !== 'avoid')
  }).length

  return {
    text: `${lines.join('\n')}\n`,
    arrangement: request.arrangement,
    bars: frame.bars,
    rooms: drawn,
    outline: extent(frame, floors),
    depth,
    corridor,
    floors: floorIds,
    touch: { wished: wishes.length, held },
  }
}
