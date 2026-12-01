/**
 * CMD-86: a plan compared with a DXF or IFC drawing (`grid diff --against`, `grid_diff_drawing`):
 * the rooms, walls and openings that differ from it by more than a distance, in Grid's room words.
 *
 * The drawing is read as `grid write --from` reads it (`drawing/`), so a plan written from a
 * drawing and compared with it again agrees. Both stand where they are drawn: nothing is moved or
 * turned to fit.
 *
 * - Floors: a DXF is one floor, compared with the floor asked for, else the plan's default one;
 *   each storey of an IFC with the plan's floor of its name, else of its elevation, else of its
 *   place in order.
 * - Rooms are paired by the source the plan keeps as a fact (`handle`, `guid`), else by place: a
 *   point well inside the drawn room lies in the plan's room. A pair differs when a corner of
 *   either outline is further than `within` from the other outline, or the drawing names it
 *   otherwise.
 * - Openings are paired by source, else by the nearest within `drawingSearch`, one of the same
 *   kind first. A pair differs when it stands more than `within` apart along its wall, is on
 *   another wall, is wider or narrower by more than `within`, or is of another kind.
 * - Walls by their faces, sampled every `step` along each wall. A stretch of a face that is in no
 *   opening, inside no other wall, beside no drawn opening and has no drawn wall line within
 *   `within` differs; so does a stretch of a drawn wall line inside no wall of the plan. A wall
 *   that differs along both faces with a drawn wall beside it is said to stand that far from it,
 *   and that drawn wall's lines are not said again. Stretches shorter than
 *   `drawingLineShortest` are where walls meet, and are not said.
 *
 * Pure: a plan and a drawing in, the differences out.
 */
import {
  indexPlan,
  planFloors,
  planForFloor,
  planHasPhases,
  planInState,
  poleOfInaccessibility,
  resolveFloor,
  tryRoomPolygon,
  wallFrameAt,
  wallLength,
  wallSegments,
  type FloorPlan,
  type PlanIndex,
  type Wall,
} from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import type { Opening, Room } from '@ongrid/floorplan/types/floorplan'
import { cross, dist, dot, folded, inside, signedArea, sub, unit, add, mul, type Drawing, type DrawnOpening, type DrawnRoom, type P } from '../drawing/model'

export type DrawingPart = 'room' | 'wall' | 'opening'
/** `differs`: both have it, apart; `plan`: only the plan has it; `drawing`: only the drawing. */
export type DrawingStatus = 'differs' | 'plan' | 'drawing'

export interface DrawingDifference {
  /** Its number, as the answer lists it and the picture rings it. */
  readonly n: number
  readonly part: DrawingPart
  readonly status: DrawingStatus
  /** The plan's floor it is on. */
  readonly floor: string
  /** The plan's part, by id, when the plan has it. */
  readonly id: string | null
  /** The drawing's part, by its handle or GlobalId, when the drawing has it and states one. */
  readonly source: string | null
  /** Where it is, on the plan, for the picture's ring. */
  readonly at: P
  /** The largest distance apart, in metres, when there is one. */
  readonly by: number | null
  readonly text: string
}

export interface FloorPair {
  /** The plan's floor. */
  readonly floor: string
  readonly name: string
  /** The drawing's storey (`''` for a DXF's one floor), or null when the drawing has none for it. */
  readonly storey: string | null
  readonly storeyName: string | null
}

export interface DrawingComparison {
  readonly within: number
  readonly floors: readonly FloorPair[]
  readonly differences: readonly DrawingDifference[]
  /** What was found alike, on the floors compared. */
  readonly alike: { readonly rooms: number; readonly walls: number; readonly openings: number }
  /** What each holds, on the floors compared. */
  readonly counted: {
    readonly plan: { readonly rooms: number; readonly walls: number; readonly openings: number }
    readonly drawing: { readonly rooms: number; readonly walls: number; readonly openings: number }
  }
  /** Nothing of the drawing lies where the plan has anything: it is drawn elsewhere. */
  readonly elsewhere: boolean
  /** What else to say: the floor chosen, storeys left out. One sentence each. */
  readonly notes: readonly string[]
}

export interface AgainstOptions {
  /** How far apart counts as differing, in metres: `drawingApart` when left out. */
  readonly within?: number
  /** The plan's floor to compare with a DXF, or the one floor of an IFC to compare. */
  readonly floor?: string
}

/** The words for a direction on the plan (x east, y north). */
const COMPASS: readonly (readonly [string, P])[] = [
  ['east', [1, 0]], ['north-east', [Math.SQRT1_2, Math.SQRT1_2]], ['north', [0, 1]], ['north-west', [-Math.SQRT1_2, Math.SQRT1_2]],
  ['west', [-1, 0]], ['south-west', [-Math.SQRT1_2, -Math.SQRT1_2]], ['south', [0, -1]], ['south-east', [Math.SQRT1_2, -Math.SQRT1_2]],
]
export const compassWord = (v: P): string => COMPASS.reduce((best, c) => (dot(v, c[1]) > dot(v, best[1]) ? c : best))[0]

const metres = (v: number): string => `${v.toFixed(2)} m`
const squareMetres = (v: number): string => `${v.toFixed(2)} m²`
const point = (p: P): string => `(${p[0].toFixed(2)}, ${p[1].toFixed(2)})`
const q = (text: string): string => JSON.stringify(text)
const KIND_WORD: Readonly<Record<string, string>> = { door: 'door', window: 'window', opening: 'doorless opening' }

const tuple = (v: { readonly x: number; readonly y: number }): P => [v.x, v.y]

/** How far a point is from a segment. */
function toSegment(p: P, a: P, b: P): number {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  if (l2 === 0) return dist(p, a)
  const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2))
  return dist(p, add(a, mul(ab, t)))
}

/** How far a point is from a ring's edges. */
function toRing(p: P, ring: readonly P[]): number {
  let best = Infinity
  for (let i = 0; i < ring.length; i++) best = Math.min(best, toSegment(p, ring[i]!, ring[(i + 1) % ring.length]!))
  return best
}

/** The corner of either ring furthest from the other ring, and how far. */
function ringsApart(a: readonly P[], b: readonly P[]): { by: number; at: P } {
  let by = 0
  let at: P = a[0] ?? [0, 0]
  for (const p of a) {
    const d = toRing(p, b)
    if (d > by) [by, at] = [d, p]
  }
  for (const p of b) {
    const d = toRing(p, a)
    if (d > by) [by, at] = [d, p]
  }
  return { by, at }
}

/** A point well inside a ring. */
function innerPoint(ring: readonly P[]): P {
  return tuple(poleOfInaccessibility(ring.map(([x, y]) => ({ x, y }))).point)
}

/** A part's source as the plan keeps it: the fact `grid write --from` writes, or its IFC identity. */
function sourceOf(part: { readonly properties?: Readonly<Record<string, unknown>> | undefined; readonly identity?: { readonly guid?: string | undefined } | undefined }, fact: string): string | null {
  const value = part.properties?.[fact]
  if (typeof value === 'string' && value !== '') return value
  return part.identity?.guid ?? null
}

/** The plan's floors paired with the drawing's storeys. */
function pairFloors(plan: FloorPlan, drawing: Drawing, asked: string | undefined): { pairs: FloorPair[]; notes: string[] } {
  const floors = planFloors(plan)
  const nameOf = (id: string): string => floors.find((f) => f.id === id)?.name ?? id
  const notes: string[] = []
  if (drawing.floors.length === 0) {
    const floor = asked ?? resolveFloor(plan)
    if (asked === undefined && floors.length > 1) notes.push(`The drawing has one floor: it is compared with the plan's floor ${q(floor)} (${nameOf(floor)}); pass floor for another.`)
    return { pairs: [{ floor, name: nameOf(floor), storey: '', storeyName: null }], notes }
  }
  const left = new Set(floors.map((f) => f.id))
  const paired = new Map<string, string>()
  const take = (storey: string, floor: string | undefined): void => {
    if (floor === undefined || !left.has(floor) || paired.has(storey)) return
    paired.set(storey, floor)
    left.delete(floor)
  }
  for (const s of drawing.floors) take(s.key, floors.find((f) => left.has(f.id) && folded(f.name ?? f.id).trim() === folded(s.name).trim())?.id)
  for (const s of drawing.floors) {
    if (s.elevation === null) continue
    take(s.key, floors.find((f) => left.has(f.id) && f.elevation !== undefined && Math.abs(f.elevation - s.elevation!) <= tolerance('drawingApart'))?.id)
  }
  drawing.floors.forEach((s, i) => take(s.key, floors[i] !== undefined && left.has(floors[i]!.id) ? floors[i]!.id : undefined))
  let pairs: FloorPair[] = drawing.floors.flatMap((s) => {
    const floor = paired.get(s.key)
    return floor === undefined ? [] : [{ floor, name: nameOf(floor), storey: s.key, storeyName: s.name }]
  })
  const unpaired = drawing.floors.filter((s) => !paired.has(s.key))
  if (unpaired.length > 0) notes.push(`The drawing's storeys ${unpaired.map((s) => q(s.name)).join(', ')} have no floor in the plan, so they are not compared.`)
  if (left.size > 0) pairs = [...pairs, ...[...left].map((floor) => ({ floor, name: nameOf(floor), storey: null, storeyName: null }))]
  if (asked !== undefined) pairs = pairs.filter((p) => p.floor === asked)
  const order = new Map(floors.map((f, i) => [f.id, i]))
  pairs.sort((a, b) => (order.get(a.floor) ?? 0) - (order.get(b.floor) ?? 0))
  return { pairs, notes }
}

/** A plan room's outline on the floor compared, for naming walls and openings by their rooms. */
interface RoomRing {
  readonly room: Room
  readonly ring: readonly P[]
}

/** The rooms either side of a wall at `p`, its normal `normal`, `t` thick: left first, each once. */
function roomsBeside(rooms: readonly RoomRing[], p: P, normal: P, t: number): string[] {
  const off = t / 2 + tolerance('drawingLineShortest')
  const names = [1, -1].flatMap((side) => rooms.filter((r) => inside(r.ring, add(p, mul(normal, side * off)))).map((r) => r.room.name))
  return [...new Set(names)]
}

/** A plan's wall at `p`, by the rooms either side there: "the wall between Kitchen and Hall", "the outside wall of Kitchen", "wall w3". */
function wallWords(rooms: readonly RoomRing[], wall: Wall, p: P, normal: P): string {
  const names = roomsBeside(rooms, p, normal, wall.virtual === true ? 0 : wall.thickness)
  if (names.length >= 2) return `the wall between ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} (${wall.id})`
  if (names.length === 1) return `the outside wall of ${names[0]} (${wall.id})`
  return `wall ${wall.id}`
}

function openingWords(rooms: readonly RoomRing[], opening: Opening, wall: Wall, p: P, normal: P): string {
  const kind = KIND_WORD[opening.type] ?? opening.type
  const names = roomsBeside(rooms, p, normal, wall.virtual === true ? 0 : wall.thickness)
  if (names.length >= 2) return `the ${kind} between ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} (${opening.id})`
  if (names.length === 1) return `the ${kind} of ${names[0]} (${opening.id})`
  return `${kind} ${opening.id}`
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** A plan wall as straight pieces of axis, with its thickness, for the bodies and the faces. */
interface WallBody {
  readonly wall: Wall
  readonly t: number
  readonly pieces: readonly (readonly [P, P])[]
}

/** Whether a point is inside a wall's body, its ends run on by `reach`, give or take `within`. */
function inBody(body: WallBody, p: P, within: number, reach: number): boolean {
  for (const [a, b] of body.pieces) {
    const L = dist(a, b)
    if (L === 0) continue
    const u = unit(sub(b, a))
    const s = dot(sub(p, a), u)
    if (s < -reach || s > L + reach) continue
    if (Math.abs(cross(u, sub(p, a))) <= body.t / 2 + within) return true
  }
  return false
}

interface DrawnLine {
  readonly a: P
  readonly b: P
  readonly source: string
}

/** Runs of `true` in samples taken every `step`: their first and last index. */
function runs(flags: readonly boolean[]): [number, number][] {
  const out: [number, number][] = []
  let start = -1
  for (let i = 0; i <= flags.length; i++) {
    if (i < flags.length && flags[i]) {
      if (start < 0) start = i
    } else if (start >= 0) {
      out.push([start, i - 1])
      start = -1
    }
  }
  return out
}

interface Found {
  readonly part: DrawingPart
  readonly status: DrawingStatus
  readonly id: string | null
  readonly source: string | null
  readonly at: P
  readonly by: number | null
  readonly text: string
}

/** One floor of the plan against one storey of the drawing. */
function compareFloor(plan: FloorPlan, drawing: Drawing, pair: FloorPair, within: number): { found: Found[]; alike: { rooms: number; walls: number; openings: number }; counted: DrawingComparison['counted']; overlap: boolean } {
  const slice = planForFloor(plan, pair.floor)
  const index = indexPlan(slice)
  const fact = drawing.format === 'dxf' ? 'handle' : 'guid'
  const key = pair.storey
  const drawnRooms = key === null ? [] : drawing.rooms.filter((r) => r.floor === key && r.outline.length >= 3)
  const drawnOpenings = key === null ? [] : drawing.openings.filter((o) => o.floor === key)
  const drawnWalls = key === null ? [] : drawing.walls.filter((w) => w.floor === key)
  const search = tolerance('drawingSearch')
  const shortest = tolerance('drawingLineShortest')
  const found: Found[] = []
  let overlap = false

  // Rooms.
  const planRooms = slice.rooms.flatMap((room) => {
    const polygon = tryRoomPolygon(room, index)
    if (polygon === null || polygon.length < 3) return []
    const ring = polygon.map(tuple)
    return [{ room, ring, area: Math.abs(signedArea(ring)), source: sourceOf(room, fact) }]
  })
  type PlanRoom = (typeof planRooms)[number]
  const roomPair = new Map<DrawnRoom, PlanRoom>()
  const usedRooms = new Set<PlanRoom>()
  for (const d of drawnRooms) {
    if (d.source === null) continue
    const r = planRooms.find((x) => !usedRooms.has(x) && x.source === d.source)
    if (r !== undefined) {
      roomPair.set(d, r)
      usedRooms.add(r)
    }
  }
  for (const d of drawnRooms) {
    if (roomPair.has(d)) continue
    const pole = innerPoint(d.outline)
    const candidates = planRooms.filter((x) => !usedRooms.has(x) && inside(x.ring, pole))
    const r = candidates.find((x) => inside(d.outline, innerPoint(x.ring))) ?? candidates[0]
    if (r !== undefined) {
      roomPair.set(d, r)
      usedRooms.add(r)
    }
  }
  let alikeRooms = 0
  for (const d of drawnRooms) {
    const r = roomPair.get(d)
    const drawnArea = Math.abs(signedArea(d.outline))
    if (r === undefined) {
      const pole = innerPoint(d.outline)
      const host = planRooms.find((x) => inside(x.ring, pole))
      const named = d.name === null ? 'a room with no name' : `the room ${q(d.name)}`
      found.push({
        part: 'room',
        status: 'drawing',
        id: null,
        source: d.source,
        at: pole,
        by: null,
        text: `${capital(named)} of the drawing, ${squareMetres(drawnArea)} as drawn round ${point(pole)}, is not in the plan${host === undefined ? '' : `: it lies in ${host.room.name} (${host.room.id})`}.`,
      })
      continue
    }
    overlap = true
    const apart = ringsApart(r.ring, d.outline)
    const renamed = d.name !== null && folded(d.name).trim() !== folded(r.room.name).trim()
    if (apart.by <= within && !renamed) {
      alikeRooms++
      continue
    }
    const parts = [
      ...(apart.by > within ? [`its outline is up to ${metres(apart.by)} from the drawing's, at ${point(apart.at)}: ${squareMetres(r.area)} in the plan, ${squareMetres(drawnArea)} as drawn`] : []),
      ...(renamed ? [`the drawing names it ${q(d.name!)}`] : []),
    ]
    found.push({ part: 'room', status: 'differs', id: r.room.id, source: d.source, at: apart.by > within ? apart.at : innerPoint(r.ring), by: apart.by > within ? apart.by : null, text: `${r.room.name} (${r.room.id}): ${parts.join('; ')}.` })
  }
  for (const r of planRooms) {
    if (usedRooms.has(r)) continue
    found.push({ part: 'room', status: 'plan', id: r.room.id, source: r.source, at: innerPoint(r.ring), by: null, text: `${r.room.name} (${r.room.id}), ${squareMetres(r.area)} in the plan, is not in the drawing.` })
  }

  // Openings.
  const walls = slice.walls
  const wallOf = new Map(walls.map((w) => [w.id, w]))
  const planOpenings = slice.openings.flatMap((o) => {
    const wall = wallOf.get(o.wall)
    if (wall === undefined) return []
    const frame = wallFrameAt(wall, o.offset + o.width / 2)
    return [{ o, wall, at: tuple(frame.point), dir: tuple(frame.dir), normal: tuple(frame.normal), source: sourceOf(o, fact) }]
  })
  type PlanOpening = (typeof planOpenings)[number]
  const openingPair = new Map<DrawnOpening, PlanOpening>()
  const usedOpenings = new Set<PlanOpening>()
  for (const d of drawnOpenings) {
    if (d.source === null) continue
    const p = planOpenings.find((x) => !usedOpenings.has(x) && x.source === d.source)
    if (p !== undefined) {
      openingPair.set(d, p)
      usedOpenings.add(p)
    }
  }
  const near = drawnOpenings
    .filter((d) => !openingPair.has(d))
    .flatMap((d) => planOpenings.filter((p) => !usedOpenings.has(p) && dist(p.at, d.at) <= search).map((p) => ({ d, p, score: dist(p.at, d.at) + (p.o.type === d.kind ? 0 : search) })))
    .sort((a, b) => a.score - b.score)
  for (const { d, p } of near) {
    if (openingPair.has(d) || usedOpenings.has(p)) continue
    openingPair.set(d, p)
    usedOpenings.add(p)
  }
  let alikeOpenings = 0
  /** The words of the plan's wall nearest a point, within the search, named where the point is. */
  const nearestWall = (at: P): string | null => {
    let best: string | null = null
    let bestD = search
    for (const w of walls) {
      if (w.virtual === true) continue
      for (const s of wallSegments(w)) {
        const a = tuple(s.start)
        const d = toSegment(at, a, tuple(s.end))
        if (d >= bestD) continue
        const along = Math.min(s.length, Math.max(0, dot(sub(at, a), tuple(s.dir))))
        best = wallWords(planRooms, w, add(a, mul(tuple(s.dir), along)), tuple(s.normal))
        bestD = d
      }
    }
    return best
  }
  for (const d of drawnOpenings) {
    const p = openingPair.get(d)
    if (p === undefined) {
      const w = nearestWall(d.at)
      found.push({
        part: 'opening',
        status: 'drawing',
        id: null,
        source: d.source,
        at: d.at,
        by: null,
        text: `A ${KIND_WORD[d.kind]} ${metres(d.width)} wide in the drawing, at ${point(d.at)}, is not in the plan${w === null ? '' : `: it stands in ${w}`}.`,
      })
      continue
    }
    overlap = true
    const v = sub(p.at, d.at)
    const along = Math.abs(dot(v, p.dir))
    const across = Math.abs(cross(p.dir, v))
    const t = p.wall.virtual === true ? 0 : p.wall.thickness
    const moved = along > within
    const elsewhere = across > t / 2 + within
    const wider = Math.abs(p.o.width - d.width) > within
    const kind = p.o.type !== d.kind
    if (!moved && !elsewhere && !wider && !kind) {
      alikeOpenings++
      continue
    }
    const parts = [
      ...(elsewhere ? [`it is in another wall than the drawing's, ${metres(dist(p.at, d.at))} ${compassWord(v)} of where the drawing has it`] : moved ? [`it stands ${metres(along)} ${compassWord(mul(p.dir, dot(v, p.dir)))} of where the drawing has it, along its wall`] : []),
      ...(wider ? [`${metres(p.o.width)} wide in the plan, ${metres(d.width)} as drawn`] : []),
      ...(kind ? [`the drawing has a ${KIND_WORD[d.kind]} there`] : []),
    ]
    const by = Math.max(elsewhere ? dist(p.at, d.at) : moved ? along : 0, wider ? Math.abs(p.o.width - d.width) : 0)
    found.push({ part: 'opening', status: 'differs', id: p.o.id, source: d.source, at: p.at, by: by > 0 ? by : null, text: `${capital(openingWords(planRooms, p.o, p.wall, p.at, p.normal))}: ${parts.join('; ')}.` })
  }
  for (const p of planOpenings) {
    if (usedOpenings.has(p)) continue
    found.push({ part: 'opening', status: 'plan', id: p.o.id, source: p.source, at: p.at, by: null, text: `${capital(openingWords(planRooms, p.o, p.wall, p.at, p.normal))}, ${metres(p.o.width)} wide, is not in the drawing.` })
  }

  // Walls, by their faces.
  const lines: DrawnLine[] = drawnWalls.flatMap((w) => [
    ...w.faces.map(([a, b]) => ({ a, b, source: w.source })),
    ...(w.footprint === null ? [] : w.footprint.map((a, i) => ({ a, b: w.footprint![(i + 1) % w.footprint!.length]!, source: w.source }))),
  ]).filter((l) => dist(l.a, l.b) > 0)
  const solid = walls.filter((w) => w.virtual !== true && w.thickness > 0)
  const bodies: WallBody[] = solid.map((wall) => ({ wall, t: wall.thickness, pieces: wallSegments(wall).map((s) => [tuple(s.start), tuple(s.end)] as const) }))
  const reach = Math.max(0, ...bodies.map((b) => b.t)) / 2
  const step = shortest / 4
  const claimed = new Set<DrawnLine>()
  let alikeWalls = 0
  const nearLine = (p: P): boolean => lines.some((l) => toSegment(p, l.a, l.b) <= within)
  for (const body of bodies) {
    const { wall, t } = body
    const L = wallLength(wall)
    if (!(L > 0)) continue
    const others = bodies.filter((b) => b !== body)
    const own = slice.openings.filter((o) => o.wall === wall.id)
    const straight = wall.arc === undefined
    const w0: P = [wall.start[0], wall.start[1]]
    const u = straight ? unit(sub([wall.end[0], wall.end[1]], w0)) : null
    // The stretches along the wall where the drawing has an opening: its gap is said by the opening.
    const drawnGaps = straight
      ? drawnOpenings.flatMap((d) => {
          const s = dot(sub(d.at, w0), u!)
          return Math.abs(cross(u!, sub(d.at, w0))) <= t / 2 + within && s >= -d.width && s <= L + d.width ? [[s - d.width / 2 - within, s + d.width / 2 + within] as const] : []
        })
      : []
    const n = Math.max(1, Math.round(L / step))
    const sides = [1, -1].map((side) => {
      const needed: boolean[] = []
      const missing: boolean[] = []
      for (let i = 0; i < n; i++) {
        const s = ((i + 0.5) * L) / n
        const frame = wallFrameAt(wall, s)
        const p = add(tuple(frame.point), mul(tuple(frame.normal), (side * t) / 2))
        const need = !own.some((o) => s >= o.offset - within && s <= o.offset + o.width + within) && !drawnGaps.some(([a, b]) => s >= a && s <= b) && !others.some((b) => inBody(b, p, -within, 0))
        needed.push(need)
        missing.push(need && !nearLine(p))
      }
      const total = needed.filter(Boolean).length * (L / n)
      const gone = runs(missing).filter(([a, b]) => (b - a + 1) * (L / n) >= shortest)
      const goneLength = gone.reduce((sum, [a, b]) => sum + (b - a + 1) * (L / n), 0)
      return { side, total, gone, goneLength }
    })
    if (sides.every((s) => s.gone.length === 0)) {
      if (sides.some((s) => s.total > 0)) alikeWalls++
      continue
    }
    overlap = overlap || sides.some((s) => s.goneLength < s.total)
    const mid = tuple(wallFrameAt(wall, L / 2).point)
    const wordsAt = (s: number): string => {
      const frame = wallFrameAt(wall, s)
      return wallWords(planRooms, wall, tuple(frame.point), tuple(frame.normal))
    }
    const words = wordsAt(L / 2)
    const whole = sides.every((s) => s.total > 0 && s.goneLength >= s.total - shortest)
    if (whole && straight) {
      // A drawn wall beside it: the two drawn lines along it, either side, whose gap is nearest its thickness.
      const normal: P = [-u![1], u![0]]
      const beside = lines.filter((l) => {
        if (Math.abs(cross(u!, unit(sub(l.b, l.a)))) > within / Math.max(dist(l.a, l.b), within)) return false
        const sa = dot(sub(l.a, w0), u!)
        const sb = dot(sub(l.b, w0), u!)
        if (Math.min(L, Math.max(sa, sb)) - Math.max(0, Math.min(sa, sb)) < shortest) return false
        return Math.abs(dot(sub(l.a, w0), normal)) <= search
      })
      const offsets = beside.map((l) => ({ l, o: (dot(sub(l.a, w0), normal) + dot(sub(l.b, w0), normal)) / 2 }))
      let best: { a: (typeof offsets)[number]; b: (typeof offsets)[number] } | null = null
      for (const a of offsets) for (const b of offsets) if (b.o - a.o > within && (best === null || Math.abs(b.o - a.o - t) < Math.abs(best.b.o - best.a.o - t))) best = { a, b }
      if (best !== null && Math.abs(best.b.o - best.a.o - t) <= search) {
        const centre = (best.a.o + best.b.o) / 2
        // The drawn wall's lines, its faces and what is drawn inside it (a door's jambs), are said here.
        for (const l of lines) {
          const [oa, ob] = [dot(sub(l.a, w0), normal), dot(sub(l.b, w0), normal)]
          const [sa, sb] = [dot(sub(l.a, w0), u!), dot(sub(l.b, w0), u!)]
          if (Math.min(oa, ob) >= best.a.o - within && Math.max(oa, ob) <= best.b.o + within && Math.max(sa, sb) >= -reach && Math.min(sa, sb) <= L + reach) claimed.add(l)
        }
        const thick = Math.abs(best.b.o - best.a.o - t) > within ? `, and the drawing's is ${metres(best.b.o - best.a.o)} thick, the plan's ${metres(t)}` : ''
        found.push({ part: 'wall', status: 'differs', id: wall.id, source: best.a.l.source, at: mid, by: Math.abs(centre), text: `${capital(words)} stands ${metres(Math.abs(centre))} ${compassWord(mul(normal, -centre))} of where the drawing has it${thick}.` })
        continue
      }
      if (offsets.length > 0) {
        const nearest = offsets.reduce((a, b) => (Math.abs(a.o) <= Math.abs(b.o) ? a : b))
        found.push({ part: 'wall', status: 'plan', id: wall.id, source: null, at: mid, by: null, text: `${capital(words)}, ${metres(L)} long, is not in the drawing: its nearest drawn line along it is ${metres(Math.max(0, Math.abs(nearest.o) - t / 2))} ${compassWord(mul(normal, Math.sign(nearest.o)))} of its face.` })
        continue
      }
    }
    if (whole) {
      found.push({ part: 'wall', status: 'plan', id: wall.id, source: null, at: mid, by: null, text: `${capital(words)}, ${metres(L)} long, is not in the drawing.` })
      continue
    }
    // Stretches of one face or both: a face drawn elsewhere, or a wall drawn shorter.
    const parts: string[] = []
    let at = mid
    let by: number | null = null
    for (const s of sides) {
      for (const [a, b] of s.gone) {
        const from = (a * L) / n
        const to = ((b + 1) * L) / n
        const frame = wallFrameAt(wall, (from + to) / 2)
        const p = add(tuple(frame.point), mul(tuple(frame.normal), (s.side * t) / 2))
        at = p
        const face = compassWord(mul(tuple(frame.normal), s.side))
        // The nearest drawn line beside that stretch of face, within the search.
        let nearest: number | null = null
        for (const l of lines) {
          const d = toSegment(p, l.a, l.b)
          if (d <= search && (nearest === null || d < nearest)) nearest = d
        }
        if (nearest !== null) by = Math.max(by ?? 0, nearest)
        parts.push(`its ${face} face has no drawn line for ${metres(to - from)}, from ${metres(from)} to ${metres(to)} along it${nearest === null ? '' : ` (the nearest drawn line is ${metres(nearest)} away)`}`)
      }
    }
    const first = sides.flatMap((x) => x.gone)[0]!
    found.push({ part: 'wall', status: 'differs', id: wall.id, source: null, at, by, text: `${capital(wordsAt(((first[0] + first[1] + 1) / 2) * (L / n)))}: ${parts.join('; ')}.` })
  }

  // The drawing's wall lines that lie in no wall of the plan.
  const strays: { a: P; b: P; source: string }[] = []
  for (const l of lines) {
    if (claimed.has(l)) continue
    const L = dist(l.a, l.b)
    const n = Math.max(1, Math.round(L / step))
    const u = unit(sub(l.b, l.a))
    const out: boolean[] = []
    for (let i = 0; i < n; i++) {
      const p = add(l.a, mul(u, ((i + 0.5) * L) / n))
      const hit = bodies.some((b) => inBody(b, p, within, reach))
      if (hit) overlap = true
      out.push(!hit)
    }
    for (const [a, b] of runs(out)) {
      if ((b - a + 1) * (L / n) < shortest) continue
      strays.push({ a: add(l.a, mul(u, (a * L) / n)), b: add(l.a, mul(u, ((b + 1) * L) / n)), source: l.source })
    }
  }
  // Two stray lines side by side are one wall's two faces.
  const done = new Set<number>()
  const roomAt = (p: P): string => {
    const r = planRooms.find((x) => inside(x.ring, p))
    return r === undefined ? 'outside the plan\'s rooms' : `in ${r.room.name} (${r.room.id})`
  }
  strays.forEach((s, i) => {
    if (done.has(i)) return
    done.add(i)
    const u = unit(sub(s.b, s.a))
    const L = dist(s.a, s.b)
    const twin = strays.findIndex((o, j) => {
      if (done.has(j)) return false
      const off = [o.a, o.b].map((p) => cross(u, sub(p, s.a)))
      if (Math.abs(off[0]! - off[1]!) > within || Math.abs(off[0]!) > Math.min(search, 4 * reach) || Math.abs(off[0]!) <= within) return false
      const [s0, s1] = [dot(sub(o.a, s.a), u), dot(sub(o.b, s.a), u)].sort((x, y) => x - y) as [number, number]
      return Math.min(L, s1) - Math.max(0, s0) >= shortest
    })
    const midpoint = mul(add(s.a, s.b), 0.5)
    if (twin >= 0) {
      done.add(twin)
      const o = strays[twin]!
      const thick = Math.abs(cross(u, sub(o.a, s.a)))
      const centre = mul(add(midpoint, mul(add(o.a, o.b), 0.5)), 0.5)
      found.push({ part: 'wall', status: 'drawing', id: null, source: s.source, at: centre, by: null, text: `A wall of the drawing, ${metres(Math.max(L, dist(o.a, o.b)))} long and ${metres(thick)} thick, from ${point(s.a)} to ${point(s.b)}, is not in the plan: it stands ${roomAt(centre)}.` })
      return
    }
    found.push({ part: 'wall', status: 'drawing', id: null, source: s.source, at: midpoint, by: null, text: `A wall line of the drawing, ${metres(L)} long, from ${point(s.a)} to ${point(s.b)}, is not on any wall of the plan: it lies ${roomAt(midpoint)}.` })
  })

  const counted = {
    plan: { rooms: planRooms.length, walls: solid.length, openings: planOpenings.length },
    drawing: { rooms: drawnRooms.length, walls: drawnWalls.length, openings: drawnOpenings.length },
  }
  return { found, alike: { rooms: alikeRooms, walls: alikeWalls, openings: alikeOpenings }, counted, overlap }
}

const PART_ORDER: Readonly<Record<DrawingPart, number>> = { room: 0, wall: 1, opening: 2 }

/**
 * The plan compared with the drawing, floor by floor: what differs by more than `within`, each
 * numbered, rooms first, then walls, then openings. A plan with phases is compared as it stands
 * after its work.
 */
export function compareWithDrawing(whole: FloorPlan, drawing: Drawing, options: AgainstOptions = {}): DrawingComparison {
  const within = options.within ?? tolerance('drawingApart')
  const plan = planHasPhases(whole) ? planInState(whole, 'after') : whole
  const { pairs, notes } = pairFloors(plan, drawing, options.floor)
  const differences: DrawingDifference[] = []
  const alike = { rooms: 0, walls: 0, openings: 0 }
  const counted = { plan: { rooms: 0, walls: 0, openings: 0 }, drawing: { rooms: 0, walls: 0, openings: 0 } }
  let overlap = false
  for (const pair of pairs) {
    if (pair.storey === null) notes.push(`The plan's floor ${q(pair.floor)} (${pair.name}) has no storey in the drawing, so its parts are listed as not in it.`)
    const one = compareFloor(plan, drawing, pair, within)
    overlap = overlap || one.overlap
    for (const k of ['rooms', 'walls', 'openings'] as const) {
      alike[k] += one.alike[k]
      counted.plan[k] += one.counted.plan[k]
      counted.drawing[k] += one.counted.drawing[k]
    }
    const sorted = [...one.found].sort((a, b) => PART_ORDER[a.part] - PART_ORDER[b.part])
    for (const f of sorted) differences.push({ ...f, n: differences.length + 1, floor: pair.floor })
  }
  const drawnAny = counted.drawing.rooms + counted.drawing.walls + counted.drawing.openings > 0
  const planAny = counted.plan.rooms + counted.plan.walls + counted.plan.openings > 0
  const elsewhere = drawnAny && planAny && !overlap
  if (elsewhere) {
    const box = (pts: readonly P[]): string => {
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      return `${point([Math.min(...xs), Math.min(...ys)])} to ${point([Math.max(...xs), Math.max(...ys)])}`
    }
    const drawn = [...drawing.rooms.flatMap((r) => r.outline), ...drawing.walls.flatMap((w) => w.faces.flat()), ...drawing.walls.flatMap((w) => w.footprint ?? [])]
    const planned = plan.walls.flatMap((w) => [[w.start[0], w.start[1]] as P, [w.end[0], w.end[1]] as P])
    if (drawn.length > 0 && planned.length > 0) notes.push(`Nothing of the drawing lies where the plan has a part: the drawing runs from ${box(drawn)}, the plan from ${box(planned)}. Grid compares them where they stand, so a drawing at another origin, scale or turn differs everywhere: check its unit (units for a DXF) and where it was drawn.`)
  }
  return { within, floors: pairs, differences, alike, counted, elsewhere, notes }
}

/** Grid's words for a whole comparison: one line of what was compared, the notes, then each difference by its number. */
export function againstLines(comparison: DrawingComparison, planShown: string, drawingShown: string, drawing: Drawing): string[] {
  const c = comparison
  const differ = (part: DrawingPart): number => c.differences.filter((d) => d.part === part).length
  const floors = c.floors.map((f) => (f.storeyName === null || f.storey === null ? q(f.floor) : `${q(f.floor)} with ${q(f.storeyName)}`)).join(', ')
  const head = `Compared ${planShown} with ${drawingShown} (${drawing.format.toUpperCase()}, in ${drawing.unit.name}), ${c.floors.length === 1 ? 'floor' : 'floors'} ${floors}, to within ${metres(c.within)}.`
  const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
  const tally = `${count(differ('room'), 'room')}, ${count(differ('wall'), 'wall')} and ${count(differ('opening'), 'opening')} differ; ${count(c.alike.rooms, 'room')}, ${count(c.alike.walls, 'wall')} and ${count(c.alike.openings, 'opening')} are alike.`
  const lines = [head, c.differences.length === 0 ? `The plan and the drawing agree to within ${metres(c.within)}: ${count(c.alike.rooms, 'room')}, ${count(c.alike.walls, 'wall')} and ${count(c.alike.openings, 'opening')} alike.` : tally, ...c.notes]
  const heading: Readonly<Record<DrawingPart, string>> = { room: 'Rooms', wall: 'Walls', opening: 'Doors, windows and openings' }
  const many = c.floors.length > 1
  for (const floor of c.floors) {
    const here = c.differences.filter((d) => d.floor === floor.floor)
    if (here.length === 0) continue
    if (many) lines.push(`Floor ${q(floor.floor)} (${floor.name}):`)
    for (const part of ['room', 'wall', 'opening'] as const) {
      const of = here.filter((d) => d.part === part)
      if (of.length === 0) continue
      lines.push(`${heading[part]}:`)
      for (const d of of) lines.push(`  ${d.n}. ${d.text}`)
    }
  }
  return lines
}

