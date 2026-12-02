/**
 * WRT-112: a first layout from the brief inside a stated outline, on a planning module or none,
 * written as rooms text (WRT-2), as BRF-6's `layOut` is, so the plan is an ordinary plan.
 *
 * The outline is a rectangle: its width (east-west) and depth (north-south), or an area alone,
 * measured to the outside faces of the outside walls unless it says inside, with its south-west
 * corner where it says (the rooms' inside corner at 0,0 when it does not). An area alone is tried
 * as rectangles from a square to `layoutLongest` times as long as wide, and the best kept.
 *
 * The rooms fill it, the rows running east-west or north-south, in one of three ways:
 *
 * - one row of rooms through the outline's depth, each as deep as the outline, with no hall (a
 *   narrow house, its rooms one behind the other);
 * - one row along a hall running the outline's length, on its far side;
 * - two rows either side of the hall, every way of sharing the rooms between them tried.
 *
 * A row's rooms take its length in proportion to the area asked for each, and the rows take the
 * depth in proportion to their rooms' areas, so each room's share of the floor is its share of
 * the brief. `sizes` gives each room the length its area asks for at the row's depth, where the
 * row has it, and leaves the rest of the row to a spare room when that is at least
 * `layoutNarrowest` long, else to the row's last room. A room's area is kept when it is within
 * `briefAbout` of what was asked, the share a brief's figure is met within.
 *
 * Of every way, the one kept has the fewest rooms of a poor shape (a side shorter than
 * `layoutNarrowest`, or its own square's side when that is shorter, or longer than `layoutLongest`
 * times its width), then holds the most wishes to touch (as BRF-6 weighs them), then misses the
 * areas asked by least (each room's miss over what was asked), then is nearest a square room by
 * room, then is the first tried.
 *
 * With a planning module, each wall between two rooms, the hall's too, stands on the nearest
 * module line, counted from the outside walls' centre lines, and no room is narrower than one
 * module between centre lines. The hall is the fewest whole modules, between its walls' centre lines,
 * whose clear width (wall face to wall face) is at least the hall's width (the brief's corridor, or
 * `layoutHall`); a hall against the outside wall also takes what the outline leaves past the
 * module's last line. The outline's own sides stay where it says: an outline that is not
 * a whole number of modules leaves its last room off the module, which WRT-111 says. The text
 * starts with the module's grid line, so the grid is drawn and its modules counted.
 *
 * Each room is placed `at x,y` by its inside corner, the walls the default rule's (`ROOMS_WALLS`).
 * It places no door or window, as BRF-6 does not.
 *
 * Pure: a request in, rooms text and what it drew out.
 */
import { plotBoundary } from '../geometry/plot'
import { limit, tolerance } from '../geometry/tolerances'
import type { FloorPlan } from '../types/floorplan'
import { english, name as sayName, num, said, type Said } from '../messages/say'
import { ROOMS_WALLS } from './compile'
import { bestOrder, LayoutRefused, quote, slug, WEIGHT, type Layout, type LayoutRequest, type LayoutRoom, type PlacedRoom } from './layout'
import { f2 } from './words'
import { hallNameIn, mainSpace, spareNameIn, widened } from './layoutMain'

/** What an outline is measured to: the outside faces of its outside walls, or inside them. */
export const OUTLINE_MEASURES = ['outside', 'inside'] as const
export type OutlineMeasure = (typeof OUTLINE_MEASURES)[number]

/** The outline asked for: a width and depth, or an area alone. */
export interface OutlineAsked {
  /** East-west, in metres, or null with an area alone. */
  readonly width: number | null
  /** North-south, in metres, or null with an area alone. */
  readonly depth: number | null
  /** The area, m², when no width and depth are given. */
  readonly area: number | null
  readonly measure: OutlineMeasure
  /** Its south-west corner, as it is measured; null puts the rooms' inside corner at 0,0. */
  readonly at: readonly [number, number] | null
}

export interface OutlineRequest extends LayoutRequest {
  readonly outline: OutlineAsked
  /** The planning module the walls between rooms stand on, in metres, or null. */
  readonly module: number | null
}

export const OUTLINE_ARRANGEMENTS = ['one-row', 'row-along-hall', 'two-rows', 'off-main'] as const
export type OutlineArrangement = (typeof OUTLINE_ARRANGEMENTS)[number]
export type OutlineRuns = 'east-west' | 'north-south'

/** A room's area as asked and as drawn. */
export interface OutlineArea {
  readonly id: string
  readonly name: string
  /** m², or null for the hall Grid added and a spare room. */
  readonly asked: number | null
  readonly drawn: number
  readonly kept: boolean
}

export interface OutlineLayout extends Layout {
  readonly arrangement: OutlineArrangement
  readonly runs: OutlineRuns
  readonly module: number | null
  /** The outline to the outside faces of its outside walls, east-west by north-south. */
  readonly outside: readonly [number, number]
  /** The rooms' inside south-west corner. */
  readonly at: readonly [number, number]
  /** Whether the outline was chosen from an area alone. */
  readonly chosen: boolean
  /** Whether the outline is a whole number of modules east-west and north-south, between the outside walls' centre lines. */
  readonly onModule: { readonly width: boolean; readonly depth: boolean } | null
  readonly areas: readonly OutlineArea[]
  /** The spare rooms `sizes` added, in `rooms` too. */
  readonly spare: readonly PlacedRoom[]
  /** WRT-113: the main space every other room opens off (`off-main`), or null. */
  readonly main: PlacedRoom | null
}

const r4 = (v: number): number => Math.round(v * 10_000) / 10_000
const fmt = (v: number): string => String(r4(v))
const eps = (): number => tolerance('lengthEqual')
const asked = (room: LayoutRoom): number => (room.inside !== null ? room.inside[0] * room.inside[1] : room.area!)

/** A band across the outline: a row of rooms (their places in the request) or the hall. */
type Band = { readonly hall: true } | { readonly hall: false; readonly members: readonly number[] }

/** A room laid out in the frame of the rows: u along them, v across. */
interface Laid {
  readonly index: number | null
  readonly hall: boolean
  readonly spare: boolean
  readonly band: number
  readonly u0: number
  readonly u1: number
  readonly v0: number
  readonly v1: number
}

interface Tried {
  readonly key: readonly number[]
  readonly laid: readonly Laid[]
  readonly arrangement: OutlineArrangement
  readonly runs: OutlineRuns
  readonly inside: readonly [number, number]
  readonly orders: ReadonlyMap<number, readonly number[]>
}

/**
 * The walls between bands or rooms moved to the module's lines: `cuts` are their centre lines,
 * from `lo` (the outside wall's centre line, the grid's first line) to `hi` (the other outside
 * wall's). `least` is how far apart, centre line to centre line, the walls round each band must
 * stand at the least (a whole number of modules but for the last band, which ends at `hi`). A band
 * marked `exact` (the hall) takes its least and no more: the wall after it stands that far from
 * the one before, or, when it is the last band, the wall before it stands as far up as it can.
 * Null when the bands cannot each have it.
 */
function snapCuts(cuts: readonly number[], lo: number, hi: number, m: number, least: readonly number[], exact: readonly boolean[] = []): number[] | null {
  const up = (v: number): number => Math.max(1, Math.ceil(v / m - eps())) * m
  const out: number[] = []
  const n = cuts.length
  for (let i = 0; i < n; i++) {
    const prev = i === 0 ? lo : out[i - 1]!
    let c = lo + Math.round((cuts[i]! - lo) / m) * m
    const min = prev + up(least[i]!)
    if (exact[i] === true) c = min
    if (c < min - eps()) c = min
    // The bands after this one each take their least, the last up to the far wall.
    let after = least[n]!
    for (let j = i + 1; j < n; j++) after += up(least[j]!)
    const most = lo + Math.floor((hi - after - lo) / m + eps()) * m
    if (c > most + eps() || (i === n - 1 && exact[n] === true)) c = most
    if (c < min - eps()) return null
    out.push(r4(c))
  }
  return out
}

/**
 * How many modules a hall is between its walls' centre lines: the fewest whose clear width, less
 * `walls` (the halves of the two walls either side of it), is at least `width`, and at least one.
 */
export function hallModules(width: number, m: number, walls: number): number {
  return Math.max(1, Math.ceil((width + walls) / m - eps()))
}

/** Lengths shared in proportion to weights, with a wall between each two, over `length`. */
function shares(length: number, weights: readonly number[], wall: number): number[] {
  const free = length - (weights.length - 1) * wall
  const total = weights.reduce((s, w) => s + w, 0)
  return weights.map((w) => (free * w) / total)
}

/** The centre lines of the walls between pieces of these lengths laid from 0 with `wall` between, the outer walls `outer` thick. */
function cutsOf(lengths: readonly number[], wall: number): number[] {
  const cuts: number[] = []
  let at = 0
  for (let i = 0; i < lengths.length - 1; i++) {
    at += lengths[i]!
    cuts.push(at + wall / 2)
    at += wall
  }
  return cuts
}

/** The pieces' inside ends from the walls' centre lines, from 0 to `end`. */
function piecesOf(cuts: readonly number[], end: number, wall: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let i = 0; i <= cuts.length; i++) out.push([i === 0 ? 0 : cuts[i - 1]! + wall / 2, i === cuts.length ? end : cuts[i]! - wall / 2])
  return out
}

/** Whether a room of these sides is of a poor shape: a side too short for its area, or for the circle it must hold (WRT-113), or too long for its width. */
function poor(a: number, b: number, least: number | null | undefined = null): boolean {
  const short = Math.min(a, b)
  const long = Math.max(a, b)
  if (short <= eps()) return true
  return short < Math.max(Math.min(limit('layoutNarrowest'), Math.sqrt(a * b)), least ?? 0) - eps() || long / short > limit('layoutLongest') + eps()
}

/** Whether one key comes before another, figure by figure. */
function before(a: readonly number[], b: readonly number[]): boolean {
  const k = a.findIndex((v, i) => v !== b[i])
  return k >= 0 && a[k]! < b[k]!
}

/** The bands of each arrangement, every way of sharing two rows tried. */
function* arrangements(n: number, hallAsked: boolean, main: number | null): Generator<{ arrangement: OutlineArrangement; bands: Band[] }> {
  const all = Array.from({ length: n }, (_, i) => i)
  // WRT-113: the main space the whole length, the other rooms in one row along it, opening off it; both ways round.
  if (main !== null) {
    const others = all.filter((i) => i !== main)
    yield { arrangement: 'off-main', bands: [{ hall: false, members: [main] }, { hall: false, members: others }] }
    yield { arrangement: 'off-main', bands: [{ hall: false, members: others }, { hall: false, members: [main] }] }
  }
  if (!hallAsked) yield { arrangement: 'one-row', bands: [{ hall: false, members: all }] }
  yield { arrangement: 'row-along-hall', bands: [{ hall: false, members: all }, { hall: true }] }
  if (n < 2) return
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    // The first room stands in the first row: the other half of the ways is the same turned round.
    if ((mask & 1) === 1) continue
    const south = all.filter((i) => ((mask >> i) & 1) === 0)
    const north = all.filter((i) => ((mask >> i) & 1) === 1)
    yield { arrangement: 'two-rows', bands: [{ hall: false, members: south }, { hall: true }, { hall: false, members: north }] }
  }
}

/**
 * The outlines an area alone is tried as, to the outside faces or inside as it is measured: from a
 * square to `layoutLongest` long. WRT-113: one side with an area gives the other; one side alone
 * takes the other from the rooms' areas (`rooms`, m²) over its inside length, with a hall and none.
 */
function outlinesOf(outline: OutlineAsked, rooms: number, thick: number, hall: number): Array<{ width: number; depth: number }> {
  if (outline.width !== null && outline.depth !== null) return [{ width: outline.width, depth: outline.depth }]
  const one = outline.width ?? outline.depth
  if (one !== null) {
    const others = outline.area !== null ? [outline.area / one] : [0, hall + ROOMS_WALLS.inside].map((more) => rooms / Math.max(one - thick, eps()) + more + thick)
    return others.map((other) => (outline.width !== null ? { width: one, depth: r4(other) } : { width: r4(other), depth: one }))
  }
  const area = outline.area!
  const longest = limit('layoutLongest')
  return [1, Math.sqrt(longest), longest].map((ratio) => {
    const width = r4(Math.sqrt(area * ratio))
    return { width, depth: r4(area / width) }
  })
}

/** Lays the rooms out in the outline, as rooms text and what it drew. Refused when no way fits. */
export function layOutInOutline(request: OutlineRequest): OutlineLayout {
  const rooms = request.rooms
  if (rooms.length === 0) throw new LayoutRefused(english(said('rooms.outlineLayout.noRooms')))
  if (rooms.length > limit('layoutRooms')) throw new LayoutRefused(english(said('rooms.outlineLayout.tooMany', { count: rooms.length, most: limit('layoutRooms') })))
  const out = ROOMS_WALLS.outside
  const wall = ROOMS_WALLS.inside
  const m = request.module
  const hallDepth = request.hall?.inside !== null && request.hall?.inside !== undefined ? Math.min(...request.hall.inside) : limit('layoutHall')

  const byName = new Map<string, number[]>()
  rooms.forEach((room, i) => byName.set(room.name.trim().toLowerCase(), [...(byName.get(room.name.trim().toLowerCase()) ?? []), i]))
  const pairs = new Map<string, number>()
  for (const wish of request.touch) {
    const [a, b] = wish.rooms.map((name) => byName.get(name.trim().toLowerCase()) ?? [])
    for (const x of a!) for (const y of b!) if (x !== y) pairs.set(`${Math.min(x, y)}|${Math.max(x, y)}`, (pairs.get(`${Math.min(x, y)}|${Math.max(x, y)}`) ?? 0) + WEIGHT[wish.level])
  }
  const weight = (a: number, b: number): number => pairs.get(`${Math.min(a, b)}|${Math.max(a, b)}`) ?? 0
  const orders = new Map<string, readonly number[]>()
  const orderOf = (members: readonly number[]): readonly number[] => {
    const key = members.join(',')
    const known = orders.get(key) ?? bestOrder(members, weight).order
    orders.set(key, known)
    return known
  }

  const thick = request.outline.measure === 'outside' ? 2 * out : 0
  const main = mainSpace(rooms, request.hall)
  let best: Tried | null = null
  let tight = true
  const tried = outlinesOf(request.outline, rooms.reduce((s, r) => s + asked(r), 0), thick, hallDepth)
  for (const size of tried) {
    const inside = [r4(size.width - thick), r4(size.depth - thick)] as const
    if (inside[0] <= eps() || inside[1] <= eps()) continue
    tight = false
    for (const runs of ['east-west', 'north-south'] as const) {
      const [U, V] = runs === 'east-west' ? inside : [inside[1], inside[0]]
      for (const { arrangement, bands } of arrangements(rooms.length, request.hall !== null, main)) {
        const laid = layBands(bands, U, V)
        if (laid === null) continue
        const key = scoreOf(laid, arrangement)
        if (best === null || before(key, best.key)) best = { key, laid, arrangement, runs, inside, orders: new Map(bands.flatMap((b, i) => (b.hall ? [] : [[i, orderOf(b.members)] as const]))) }
      }
    }
  }
  const asWords = (): Said => said('rooms.outlineLayout.size', { width: num(f2(tried[0]!.width)), depth: num(f2(tried[0]!.depth)) })
  if (tight) throw new LayoutRefused(english(said(request.outline.area !== null && request.outline.width === null ? 'rooms.outlineLayout.tightArea' : 'rooms.outlineLayout.tight', { size: asWords(), area: num(f2(request.outline.area ?? 0)) })))
  if (best === null) throw new LayoutRefused(english(said(m === null ? 'rooms.outlineLayout.noWay' : 'rooms.outlineLayout.noWayModule', { size: asWords(), module: num(String(m ?? 0)) })))

  /** The bands across V and their rooms along U, or null when they do not fit or take the module. */
  function layBands(bands: readonly Band[], U: number, V: number): Laid[] | null {
    const rowsArea = (b: Band): number => (b.hall ? 0 : b.members.reduce((s, i) => s + asked(rooms[i]!), 0))
    const halls = bands.filter((b) => b.hall).length
    const free = V - halls * hallDepth - (bands.length - 1) * wall
    if (free <= eps()) return null
    const total = bands.reduce((s, b) => s + rowsArea(b), 0)
    const depths = bands.map((b) => (b.hall ? hallDepth : (free * rowsArea(b)) / total))
    let vcuts = cutsOf(depths, wall)
    if (m !== null) {
      // The hall the fewest whole modules whose clear width is the hall's width; a row a module deep, the last at least half one.
      const last = (i: number): boolean => i === bands.length - 1
      const least = bands.map((b, i) => (b.hall ? hallModules(hallDepth, m, last(i) ? wall / 2 + out / 2 : wall) * m : last(i) ? m / 2 : m))
      const snapped = snapCuts(vcuts, -out / 2, V + out / 2, m, least, bands.map((b) => b.hall))
      if (snapped === null) return null
      vcuts = snapped
    }
    const across = piecesOf(vcuts, V, wall)
    const laid: Laid[] = []
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b]!
      const [v0, v1] = across[b]!
      if (v1 - v0 <= eps()) return null
      if (band.hall) {
        laid.push({ index: null, hall: true, spare: false, band: b, u0: 0, u1: U, v0, v1 })
        continue
      }
      const order = orderOf(band.members)
      const areas = order.map((i) => asked(rooms[i]!))
      let lengths = shares(U, areas, wall)
      if (request.shape === 'sizes') {
        const kept = areas.map((a) => a / (v1 - v0))
        const used = kept.reduce((s, w) => s + w, 0) + (kept.length - 1) * wall
        if (used <= U + eps()) {
          const rest = U - used - wall
          if (rest >= limit('layoutNarrowest') - eps()) {
            lengths = [...kept, rest]
          } else lengths = [...kept.slice(0, -1), kept[kept.length - 1]! + U - used]
        }
      }
      // WRT-113: a room that must hold a turning circle is widened to it, the others giving way.
      lengths = widened(lengths, lengths.map((_, k) => (k < order.length ? rooms[order[k]!]!.narrowest ?? 0 : 0)))
      let ucuts = cutsOf(lengths, wall)
      if (m !== null) {
        const snapped = snapCuts(ucuts, -out / 2, U + out / 2, m, lengths.map((_, k) => (k === lengths.length - 1 ? m / 2 : m)))
        if (snapped === null) return null
        ucuts = snapped
      }
      const along = piecesOf(ucuts, U, wall)
      for (let k = 0; k < along.length; k++) {
        const [u0, u1] = along[k]!
        if (u1 - u0 <= eps()) return null
        laid.push({ index: k < order.length ? order[k]! : null, hall: false, spare: k >= order.length, band: b, u0, u1, v0, v1 })
      }
    }
    return laid
  }

  /** Poor shapes, then wishes held (less is better, so taken away), then the areas missed, then how far from square. */
  function scoreOf(laid: readonly Laid[], arrangement: OutlineArrangement): number[] {
    const placed = laid.filter((l) => l.index !== null)
    const poorShapes = placed.filter((l) => poor(l.u1 - l.u0, l.v1 - l.v0, rooms[l.index!]!.narrowest)).length
    // WRT-113: with a main space, a layout that adds a hall comes after one that does not.
    const needless = main !== null && laid.some((l) => l.hall) ? 1 : 0
    const offMain = (l: Laid): boolean => arrangement === 'off-main' && l.index === main
    let wishes = 0
    for (let a = 0; a < placed.length; a++) {
      for (let b = a + 1; b < placed.length; b++) {
        const x = placed[a]!
        const y = placed[b]!
        const w = weight(x.index!, y.index!)
        if (w === 0) continue
        const side = offMain(x) || offMain(y) || (x.band === y.band && (Math.abs(x.u1 + wall - y.u0) < eps() || Math.abs(y.u1 + wall - x.u0) < eps()))
        // A wish to touch holds by a shared wall in a row; one to avoid unless they share one.
        if (side === (w > 0)) wishes += Math.abs(w)
      }
    }
    const miss = placed.reduce((s, l) => s + Math.abs((l.u1 - l.u0) * (l.v1 - l.v0) - asked(rooms[l.index!]!)) / asked(rooms[l.index!]!), 0)
    const square = placed.reduce((s, l) => s + Math.max(l.u1 - l.u0, l.v1 - l.v0) / Math.min(l.u1 - l.u0, l.v1 - l.v0), 0)
    return [poorShapes, needless, -wishes, Math.round(miss * 1000), Math.round(square * 1000)]
  }

  // ---------------------------------------------------------------------------------------------
  // The rooms drawn, and the text that writes them.

  const chosen = request.outline.width === null || request.outline.depth === null
  const [W, D] = best.inside
  const at: readonly [number, number] = request.outline.at === null ? [0, 0] : [r4(request.outline.at[0] + thick / 2), r4(request.outline.at[1] + thick / 2)]
  const xy = (l: Laid): { x: number; y: number; w: number; d: number } =>
    best!.runs === 'east-west'
      ? { x: at[0] + l.u0, y: at[1] + l.v0, w: l.u1 - l.u0, d: l.v1 - l.v0 }
      : { x: at[0] + l.v0, y: at[1] + l.u0, w: l.v1 - l.v0, d: l.u1 - l.u0 }
  const used = new Set<string>()
  const placed: PlacedRoom[] = []
  const spare: PlacedRoom[] = []
  const areas: OutlineArea[] = []
  const outsideSize: [number, number] = [r4(W + 2 * out), r4(D + 2 * out)]
  const lines: string[] = [
    `# ${english(said(m === null ? 'rooms.outlineLayout.comment' : 'rooms.outlineLayout.commentModule', { width: num(f2(outsideSize[0])), depth: num(f2(outsideSize[1])), module: num(String(m ?? 0)) }))}`,
  ]
  if (m !== null) lines.push(`module ${fmt(m)} at ${fmt(at[0] - out / 2)},${fmt(at[1] - out / 2)}`)
  const rowOf = (l: Laid): PlacedRoom['row'] => (l.hall ? 'hall' : l.band === 0 ? 'south' : 'north')
  let added: PlacedRoom | null = null
  const kept = (drawn: number, wanted: number): boolean => Math.abs(drawn - wanted) <= tolerance('briefAbout') * wanted + tolerance('areaReported')
  let spareCount = 0
  // The hall first, then each row in its order.
  const ordered = [...best.laid].sort((a, b) => Number(b.hall) - Number(a.hall) || a.band - b.band || a.u0 - b.u0)
  for (const l of ordered) {
    const { x, y, w, d } = xy(l)
    const area = w * d
    if (l.hall) {
      const named = request.hall ?? { name: hallNameIn(request.language), use: 'corridor', inside: null, area: null }
      const id = slug(named.name, used)
      const wanted = request.hall === null || (named.inside === null && named.area === null) ? null : asked(named)
      const room: PlacedRoom = { id, name: named.name, index: null, row: 'hall', width: r4(w), depth: r4(d), kept: wanted === null || kept(area, wanted) }
      if (request.hall === null) added = room
      placed.push(room)
      areas.push({ id, name: named.name, asked: wanted, drawn: r4(area), kept: room.kept })
      lines.push(`room ${id} ${quote(named.name)} ${named.use ?? 'corridor'} ${fmt(w)} x ${fmt(d)} at ${fmt(x)},${fmt(y)}`)
      continue
    }
    if (l.spare) {
      spareCount++
      const name = spareNameIn(request.language, spareCount)
      const id = slug(name, used)
      const room: PlacedRoom = { id, name, index: null, row: rowOf(l), width: r4(w), depth: r4(d), kept: true }
      placed.push(room)
      spare.push(room)
      areas.push({ id, name, asked: null, drawn: r4(area), kept: true })
      lines.push(`room ${id} ${quote(name)} - ${fmt(w)} x ${fmt(d)} at ${fmt(x)},${fmt(y)}`)
      continue
    }
    const of = rooms[l.index!]!
    const id = slug(of.name, used)
    const room: PlacedRoom = { id, name: of.name, index: l.index, row: rowOf(l), width: r4(w), depth: r4(d), kept: kept(area, asked(of)) }
    placed.push(room)
    areas.push({ id, name: of.name, asked: r4(asked(of)), drawn: r4(area), kept: room.kept })
    lines.push(`room ${id} ${quote(of.name)} ${of.use ?? '-'} ${fmt(w)} x ${fmt(d)} at ${fmt(x)},${fmt(y)}`)
  }

  // A wish holds when its two rooms share a wall in a row, or one of them is the hall.
  const named = (name: string): PlacedRoom[] => placed.filter((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())
  const laidOf = new Map(ordered.map((l, k) => [placed[k]!, l] as const))
  const mainRoom = best.arrangement === 'off-main' ? (placed.find((p) => p.index === main) ?? null) : null
  const touches = (x: PlacedRoom, y: PlacedRoom): boolean => {
    if (x === y) return false
    if (x.row === 'hall' || y.row === 'hall' || x === mainRoom || y === mainRoom) return true
    const a = laidOf.get(x)!
    const b = laidOf.get(y)!
    return a.band === b.band && (Math.abs(a.u1 + wall - b.u0) < eps() || Math.abs(b.u1 + wall - a.u0) < eps())
  }
  const wishes = request.touch.filter((wish) => named(wish.rooms[0]).length > 0 && named(wish.rooms[1]).length > 0)
  const held = wishes.filter((wish) => named(wish.rooms[0]).some((x) => named(wish.rooms[1]).some((y) => touches(x, y))) === (wish.level !== 'avoid')).length
  const lineOn = (length: number): boolean => m !== null && Math.abs((length + out) / m - Math.round((length + out) / m)) * m <= tolerance('moduleOffLine')
  return {
    text: `${lines.join('\n')}\n`,
    rooms: placed,
    added,
    outline: [r4(W), r4(D)],
    touch: { wished: wishes.length, held },
    arrangement: best.arrangement,
    runs: best.runs,
    module: m,
    outside: outsideSize,
    at,
    chosen,
    onModule: m === null ? null : { width: lineOn(W), depth: lineOn(D) },
    areas,
    spare,
    main: mainRoom,
  }
}

/** The words of a layout in an outline, for the answer: how it stands and each room's area, asked and drawn. */
export function outlineLayoutLines(layout: OutlineLayout, from: Said): string[] {
  const count = layout.rooms.filter((p) => p.index !== null).length
  const hall = layout.rooms.find((p) => p.row === 'hall')
  const how = layout.arrangement === 'off-main'
    ? said('rooms.outlineLayout.offMain', { main: sayName(layout.main!.name) })
    : layout.arrangement === 'one-row'
    ? said('rooms.outlineLayout.oneRow')
    : layout.arrangement === 'row-along-hall' ? said('rooms.outlineLayout.rowAlongHall', { hall: sayName(hall!.name) }) : said('rooms.outlineLayout.twoRows', { hall: sayName(hall!.name) })
  const lines = [english(said('rooms.outlineLayout.head', {
    from, count, how, runs: layout.runs,
    width: num(f2(layout.outside[0])), depth: num(f2(layout.outside[1])),
    insideWidth: num(f2(layout.outline[0])), insideDepth: num(f2(layout.outline[1])),
    area: num(f2(layout.outline[0] * layout.outline[1])),
  }))]
  if (layout.main !== null) lines.push(english(said('rooms.outlineLayout.main', { main: sayName(layout.main.name) })))
  if (layout.chosen) lines.push(english(said('rooms.outlineLayout.chosen', { width: num(f2(layout.outside[0])), depth: num(f2(layout.outside[1])) })))
  if (layout.module !== null) {
    lines.push(english(said('rooms.outlineLayout.module', { module: num(String(layout.module)), x: num(f2(layout.at[0] - ROOMS_WALLS.outside / 2)), y: num(f2(layout.at[1] - ROOMS_WALLS.outside / 2)) })))
    const off = [...(layout.onModule!.width ? [] : ['east-west']), ...(layout.onModule!.depth ? [] : ['north-south'])]
    if (off.length > 0) lines.push(english(said('rooms.outlineLayout.moduleOff', { ways: off.join(', ') })))
  }
  if (layout.added !== null) lines.push(english(said('rooms.outlineLayout.added', { hall: sayName(layout.added.name), width: num(f2(Math.min(layout.added.width, layout.added.depth))) })))
  for (const room of layout.spare) lines.push(english(said('rooms.outlineLayout.spare', { room: sayName(room.name), area: num(f2(room.width * room.depth)) })))
  if (layout.touch.wished > 0) lines.push(english(said('rooms.outlineLayout.touch', { held: layout.touch.held, wished: layout.touch.wished })))
  const askedAll = layout.areas.reduce((s, a) => s + (a.asked ?? 0), 0)
  const drawnAll = layout.areas.reduce((s, a) => s + a.drawn, 0)
  lines.push(english(said('rooms.outlineLayout.total', { asked: num(f2(askedAll)), drawn: num(f2(drawnAll)) })))
  for (const a of layout.areas) lines.push(`  ${areaLine(layout, a)}`)
  return lines
}

/** One room's area, asked and drawn, in words. */
export function areaLine(layout: OutlineLayout, a: OutlineArea): string {
  const room = layout.rooms.find((p) => p.id === a.id)!
  const values = { room: sayName(a.name), width: num(f2(room.width)), depth: num(f2(room.depth)), drawn: num(f2(a.drawn)) }
  if (a.asked === null) return english(said('rooms.outlineLayout.areaAdded', values))
  const by = a.drawn - a.asked
  if (a.kept) return english(said('rooms.outlineLayout.areaKept', { ...values, asked: num(f2(a.asked)) }))
  return english(said(by >= 0 ? 'rooms.outlineLayout.areaMore' : 'rooms.outlineLayout.areaLess', { ...values, asked: num(f2(a.asked)), by: num(f2(Math.abs(by))) }))
}

/**
 * The outline a tool's words ask for: `<width> x <depth>`, `<area> m2` (or m²), either with
 * `inside` or `outside` after it (outside when left out), or `plot` for the plot less its
 * set-backs. Lengths in metres. Refused, in words, when it is none of them.
 */
export function readOutline(text: string): OutlineAsked | 'plot' {
  const words = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (words === 'plot') return 'plot'
  const value = '(\\d+(?:\\.\\d+)?|\\.\\d+)'
  const measure = '(?: (inside|outside))?'
  const sides = new RegExp(`^${value} ?x ?${value}${measure}$`).exec(words)
  const area = sides === null ? new RegExp(`^${value} ?(?:m2|m²)${measure}$`).exec(words) : null
  const refuse = (): never => {
    throw new LayoutRefused(english(said('rooms.outlineLayout.form', { word: text.trim() })))
  }
  if (sides !== null) {
    const [width, depth] = [Number(sides[1]), Number(sides[2])]
    if (!(width > 0) || !(depth > 0)) refuse()
    return { width, depth, area: null, measure: (sides[3] as OutlineMeasure | undefined) ?? 'outside', at: null }
  }
  if (area !== null && Number(area[1]) > 0) return { width: null, depth: null, area: Number(area[1]), measure: (area[2] as OutlineMeasure | undefined) ?? 'outside', at: null }
  return refuse()
}

/** Why the plot gives no outline: it states none, it is no rectangle square to the drawing, or its set-backs leave nothing. */
export type PlotOutlineFault = 'none' | 'shape' | 'tight'

/**
 * The plot less its set-backs as an outline to the outside faces, its south-west corner where it
 * stands: for a plot that is a rectangle square to the drawing, each side moved in by the set-back
 * asked from it (C13). Any other plot is a fault, never guessed into a rectangle.
 */
export function plotOutline(plan: Pick<FloorPlan, 'site' | 'north' | 'yAxis'>): OutlineAsked | PlotOutlineFault {
  const plot = plotBoundary(plan)
  if (plot === null) return 'none'
  if (plot.problem !== null || plot.points.length !== 4) return 'shape'
  if (!plot.edges.every((e) => Math.abs(e.from.x - e.to.x) <= eps() || Math.abs(e.from.y - e.to.y) <= eps())) return 'shape'
  const xs = plot.points.map((p) => p.x)
  const ys = plot.points.map((p) => p.y)
  let [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  for (const e of plot.edges) {
    const d = e.setback?.distance ?? 0
    if (e.outward.x < -eps()) x0 += d
    else if (e.outward.x > eps()) x1 -= d
    else if (e.outward.y < -eps()) y0 += d
    else if (e.outward.y > eps()) y1 -= d
  }
  if (x1 - x0 <= eps() || y1 - y0 <= eps()) return 'tight'
  return { width: r4(x1 - x0), depth: r4(y1 - y0), area: null, measure: 'outside', at: [r4(x0), r4(y0)] }
}
