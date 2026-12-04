/**
 * CMD-117: what a person in a wheelchair, with a walker or a pram meets at a door, measured on the
 * plan as numbers, for `grid_measure what=access` (`access.ts`).
 *
 * - Each door's approaches: on each face, how deep the floor straight out from the face stays
 *   clear, as wide as the hole, and how far it runs clear along the wall beside the latch edge
 *   (the edge of the leaf away from its hinge), in a band as deep as the door is wide. The face
 *   the door swings towards is its pull side, the other its push side. Grid looks no farther than
 *   `doorApproachReach` and says "at least" when the floor is clear that far.
 * - Each corridor with each door that swings into it open: the open leaf stands square to its
 *   wall, `useOpenLeaf` thick (what an open leaf and its stop take, as the clear width reads it),
 *   a folding door's folded panels as the strip they sweep; the corridor is measured between the
 *   same two ends as with every door shut (`corridorEnds`), door by door and all at once.
 * - Doors in series: two doors of one room whose faces look at each other across it, on parallel
 *   walls and overlapping along them; the depth between their faces, and what is left with the
 *   leaves that swing into the room open (each takes its width).
 *
 * Where the plan states no swing for a door that swings, Grid guesses none: it says it cannot tell.
 * Nothing here is set against a figure, and no line says a door or a corridor is enough.
 *
 * Pure: a survey and the access answer's doors and corridors in, lines and data out.
 */
import {
  add,
  cross,
  distance,
  doorKindOf,
  doorSweeps,
  dot,
  limit,
  openingChord,
  pairLeaves,
  partWidth,
  pointInPolygon,
  scale,
  sub,
  tolerance,
  type DoorSweep,
  type Obstacle,
  type Passage,
  type PlanOpening,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { joined, name, say, type MessageKey, type Value, type Values } from '@ongrid/floorplan/messages'
import type { Opening, Wall } from '@ongrid/floorplan/types/floorplan'
import { roomCalledById, type Survey, type SurveyRoom } from './survey'
import { fixturesOf } from './use'

type Length = (metres: number) => string

/** Which face of a door: the one it swings towards, the other, or neither when it slides or states no swing. */
export type ApproachSide = 'pull' | 'push' | null

export interface ApproachFace {
  /** The room on this face, by id, or `outside`. */
  readonly room: string
  readonly side: ApproachSide
  /** How deep the floor straight out from the face is clear, as wide as the hole; null outside. */
  readonly depth: number | null
  /** True when it is clear as far as Grid looks (`doorApproachReach`): at least `depth`. */
  readonly depthAtLeast: boolean
  /** How far the floor runs clear along the wall past the latch edge; null with no latch edge, or outside. */
  readonly latch: number | null
  readonly latchAtLeast: boolean
}

export interface DoorApproach {
  readonly door: string
  readonly floor: string
  /** The face the wall's normal points at first, as the door's `between` lists its rooms. */
  readonly faces: readonly [ApproachFace, ApproachFace]
  /**
   * `stated`: it swings and the plan states how; `not-stated`: it swings and the plan does not
   * say which way; `pair`: two leaves opening together, no latch edge beside a wall; `slides`:
   * a sliding, pocket, roller or garage door, pushed and pulled on neither face.
   */
  readonly swing: 'stated' | 'not-stated' | 'pair' | 'slides'
}

export interface CorridorDoorOpen {
  readonly door: string
  /** The corridor's narrowest point from end to end with this door open; null when no way is left. */
  readonly narrowest: number | null
  readonly at: Vec2 | null
}

export interface CorridorOpen {
  readonly room: string
  /** Its narrowest point with every door shut (the access answer's), or null when Grid finds no two ends. */
  readonly shut: number | null
  /** Each door that swings into it, opened on its own. */
  readonly doors: readonly CorridorDoorOpen[]
  /** Every such door open at once, when there are two or more. */
  readonly allOpen: { readonly narrowest: number | null; readonly at: Vec2 | null } | null
  /** Doors into it that swing but state no swing: Grid cannot tell whether they swing into it. */
  readonly unknown: readonly string[]
}

export interface DoorsInSeries {
  /** The room between them. */
  readonly room: string
  readonly doors: readonly [string, string]
  /** The distance between their faces on the room's side. */
  readonly depth: number
  /** The depth less each leaf that swings into the room; null when a door states no swing. */
  readonly clear: number | null
  /** The doors whose leaves swing into the room. */
  readonly swingIn: readonly string[]
  /** The doors that swing but state no swing. */
  readonly unknown: readonly string[]
}

export interface DoorApproachData {
  readonly approaches: readonly DoorApproach[]
  readonly corridorsOpen: readonly CorridorOpen[]
  readonly inSeries: readonly DoorsInSeries[]
}

/** How the access answer measures a corridor from end to end, with extra obstacles in the way. */
export type CorridorWay = (room: SurveyRoom, obstacles: Obstacle[], opened: readonly Obstacle[]) => { way: Passage | null }

// ---------------------------------------------------------------------------------------------
// A door as the core draws it

interface DoorFrame {
  readonly opening: Opening
  readonly wall: Wall
  readonly floor: string
  readonly drawn: PlanOpening
  /** Along the hole, from the end nearer the wall's start. */
  readonly dir: Vec2
  /** The rooms on each face, the normal's first. */
  readonly sides: readonly [string, string]
  /** The sweeps, or null when it swings and the plan states too little to say where. */
  readonly sweeps: readonly DoorSweep[] | null
}

const SLIDES = new Set(['sliding', 'pocket', 'roller', 'garage'])

function frameOf(survey: Survey, id: string): DoorFrame | null {
  const opening = survey.plan.openings.find((o) => o.id === id)
  const facts = survey.facts.openings.get(id)
  const wall = opening && survey.plan.walls.find((w) => w.id === opening.wall)
  if (opening === undefined || wall === undefined || facts === undefined || opening.type !== 'door') return null
  const hole = openingChord(wall, opening.offset, opening.offset + opening.width)
  if (hole.length <= tolerance('noLength')) return null
  const drawn: PlanOpening = { id, wallId: wall.id, type: opening.type, from: hole.start, to: hole.end, normal: hole.normal, thickness: wall.virtual === true ? 0 : wall.thickness, width: opening.width }
  const sides = facts.sides.map((s) => (typeof s === 'object' ? s.room : 'outside')) as [string, string]
  const sweeps = doorSweeps(drawn, { hinge: opening.hinge ?? null, swing: opening.swing ?? null, kind: opening.kind ?? null, opens: opening.opens ?? null })
  return { opening, wall, floor: facts.floor, drawn, dir: hole.dir, sides, sweeps }
}

/** The face of the hole on one side: +1 the normal's, -1 the other. */
function faceOf(f: DoorFrame, s: 1 | -1): readonly [Vec2, Vec2] {
  const off = scale(f.drawn.normal, (s * f.drawn.thickness) / 2)
  return [add(f.drawn.from, off), add(f.drawn.to, off)]
}

/** The face the door swings towards: +1, -1, or null when it states none or does not swing. */
function swingSide(f: DoorFrame): 1 | -1 | null {
  if (SLIDES.has(doorKindOf(f.opening.kind))) return null
  if (f.opening.swing === undefined) return null
  return f.opening.swing === 'left' ? 1 : -1
}

/** How far each leaf reaches from its wall when open: an arc's radius, a folding strip's depth. */
function leafReach(sweep: DoorSweep): number {
  if (sweep.shape === 'arc') return sweep.swing.arc.radius
  const [a, , , d] = sweep.polygon
  return a === undefined || d === undefined ? 0 : distance(a, d)
}

/** The open leaves as obstacles: each swinging leaf square to its wall, `useOpenLeaf` thick, a folding strip as itself. */
function openLeaves(f: DoorFrame): Obstacle[] {
  if (f.sweeps === null) return []
  const thick = limit('useOpenLeaf')
  return f.sweeps.map((sweep, i) => {
    const id = `${f.opening.id}#open${i}`
    if (sweep.shape === 'strip') return { id, outline: sweep.polygon }
    const [pivot, tip] = sweep.swing.leaf
    const toward = { x: Math.cos(sweep.swing.arc.from), y: Math.sin(sweep.swing.arc.from) }
    const by = scale(toward, thick)
    return { id, outline: [pivot, tip, add(tip, by), add(pivot, by)] }
  })
}

// ---------------------------------------------------------------------------------------------
// Rays across the floor

type Edge = readonly [Vec2, Vec2]

/** The edges a ray across a room stops at: its outline, its holes, and every obstacle on its floor. */
function edgesIn(room: SurveyRoom, obstacles: readonly Obstacle[]): Edge[] {
  const edges: Edge[] = room.edges.map((e) => [e.from, e.to] as const)
  for (const o of obstacles) for (let i = 0; i < o.outline.length; i++) edges.push([o.outline[i]!, o.outline[(i + 1) % o.outline.length]!])
  return edges
}

/** How far a ray from `origin` along the unit `dir` goes before it meets an edge, no farther than `reach`. */
function rayLength(origin: Vec2, dir: Vec2, edges: readonly Edge[], reach: number): number {
  let best = reach
  for (const [a, b] of edges) {
    const e = sub(b, a)
    const denom = cross(dir, e)
    if (Math.abs(denom) <= tolerance('parallel')) continue
    const w = sub(a, origin)
    const t = cross(w, e) / denom
    const u = cross(w, dir) / denom
    if (t > tolerance('noLength') && u >= 0 && u <= 1 && t < best) best = t
  }
  return best
}

/** Points `useRaster` apart from `inset` to `span - inset`, both ends included. */
function stations(span: number, inset: number): number[] {
  if (span <= 2 * inset) return [span / 2]
  const step = tolerance('useRaster')
  const n = Math.max(1, Math.ceil((span - 2 * inset) / step))
  return Array.from({ length: n + 1 }, (_, i) => inset + ((span - 2 * inset) * i) / n)
}

function approachFace(survey: Survey, f: DoorFrame, s: 1 | -1, obstacles: readonly Obstacle[]): ApproachFace {
  const roomId = f.sides[s === 1 ? 0 : 1]
  const pull = swingSide(f)
  const side: ApproachSide = pull === null ? null : pull === s ? 'pull' : 'push'
  const room = survey.byId.get(roomId)
  if (room === undefined || room.polygon.length < 3) return { room: roomId, side, depth: null, depthAtLeast: false, latch: null, latchAtLeast: false }
  const reach = limit('doorApproachReach')
  const inset = tolerance('wallContact')
  const out = scale(f.drawn.normal, s)
  const [a] = faceOf(f, s)
  const edges = edgesIn(room, obstacles)
  // The depth: the shortest ray straight out from the face, across the hole.
  let depth = reach
  for (const x of stations(f.opening.width, inset)) {
    const origin = add(add(a, scale(f.dir, x)), scale(out, inset))
    depth = Math.min(depth, inset + rayLength(origin, out, edges, reach - inset))
  }
  const latch = latchOf(f, a, out, depth, edges, reach)
  return { room: roomId, side, depth, depthAtLeast: depth >= reach - tolerance('lengthEqual'), latch, latchAtLeast: latch !== null && latch >= reach - tolerance('lengthEqual') }
}

/**
 * Beside the latch edge: how far the floor runs clear along the wall from the leaf's latch edge,
 * away from its hinge, in a band out from the face as deep as the door is wide (no deeper than
 * the floor clear before it). Null for a pair opening together, a door that slides, or one that
 * states no hinge.
 */
function latchOf(f: DoorFrame, faceStart: Vec2, out: Vec2, depth: number, edges: readonly Edge[], reach: number): number | null {
  const kind = doorKindOf(f.opening.kind)
  if (SLIDES.has(kind)) return null
  const width = f.opening.width
  let leaf: number
  let hinge = f.opening.hinge
  if (kind === 'double') {
    if (f.opening.opens === undefined) return null
    hinge ??= 'start'
    leaf = pairLeaves(width, f.opening.opens)[0]
  } else {
    if (hinge === undefined) return null
    leaf = partWidth(width, f.opening.opens)
  }
  const along = hinge === 'start' ? f.dir : scale(f.dir, -1)
  const latchAt = add(faceStart, scale(f.dir, hinge === 'start' ? leaf : width - leaf))
  const inset = tolerance('wallContact')
  let run = reach
  for (const y of stations(Math.min(depth, width), inset)) run = Math.min(run, rayLength(add(latchAt, scale(out, y)), along, edges, reach))
  return run
}

// ---------------------------------------------------------------------------------------------
// The answer

export interface DoorApproachInput {
  /** The doors the access answer measured, by id. */
  readonly doors: readonly string[]
  /** The rooms it measured, by id. */
  readonly rooms: readonly string[]
  /** Its corridors, each with its narrowest point with every door shut. */
  readonly corridors: readonly { readonly room: string; readonly narrowest: number | null }[]
  /** How it measures a corridor from end to end (`corridorEnds`). */
  readonly corridorWay: CorridorWay
}

export function doorApproaches(survey: Survey, input: DoorApproachInput): DoorApproachData {
  const { obstacles } = fixturesOf(survey)
  const frames = new Map<string, DoorFrame>()
  const frame = (id: string): DoorFrame | null => {
    if (!frames.has(id)) {
      const f = frameOf(survey, id)
      if (f !== null) frames.set(id, f)
    }
    return frames.get(id) ?? null
  }

  const approaches: DoorApproach[] = []
  for (const id of input.doors) {
    const f = frame(id)
    if (f === null) continue
    const blocks = obstacles(f.floor)
    const kind = doorKindOf(f.opening.kind)
    const swing: DoorApproach['swing'] = SLIDES.has(kind) ? 'slides' : kind === 'double' && f.opening.opens === undefined ? 'pair' : f.opening.swing === undefined ? 'not-stated' : 'stated'
    approaches.push({ door: id, floor: f.floor, faces: [approachFace(survey, f, 1, blocks), approachFace(survey, f, -1, blocks)], swing })
  }

  const corridorsOpen: CorridorOpen[] = []
  for (const corridor of input.corridors) {
    const room = survey.byId.get(corridor.room)
    if (room === undefined) continue
    const into: DoorFrame[] = []
    const unknown: string[] = []
    for (const o of room.openings) {
      const f = o.type === 'door' ? frame(o.id) : null
      if (f === null || SLIDES.has(doorKindOf(f.opening.kind))) continue
      const s = swingSide(f)
      if (f.sweeps === null || s === null) {
        if (f.sides.includes(room.facts.id)) unknown.push(o.id)
        continue
      }
      if (f.sides[s === 1 ? 0 : 1] === room.facts.id && f.sweeps.length > 0) into.push(f)
    }
    if (into.length === 0 && unknown.length === 0) continue
    const blocks = obstacles(room.facts.floor)
    const measure = (opened: Obstacle[]): { narrowest: number | null; at: Vec2 | null } => {
      const { way } = input.corridorWay(room, blocks, opened)
      return way === null ? { narrowest: null, at: null } : { narrowest: way.width, at: way.at }
    }
    const shut = corridor.narrowest
    const doors = shut === null ? [] : into.map((f) => ({ door: f.opening.id, ...measure(openLeaves(f)) }))
    const allOpen = shut === null || into.length < 2 ? null : measure(into.flatMap(openLeaves))
    corridorsOpen.push({ room: room.facts.id, shut, doors, allOpen, unknown })
  }

  const inSeries: DoorsInSeries[] = []
  for (const id of input.rooms) {
    const room = survey.byId.get(id)
    if (room === undefined || room.polygon.length < 3) continue
    const faces = room.openings.flatMap((o) => {
      const f = o.type === 'door' ? frame(o.id) : null
      if (f === null) return []
      const i = f.sides.indexOf(id)
      if (i < 0) return []
      const s: 1 | -1 = i === 0 ? 1 : -1
      return [{ f, face: faceOf(f, s), inward: scale(f.drawn.normal, s) }]
    })
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        const [p, q] = [faces[i]!, faces[j]!]
        if (Math.abs(cross(p.f.dir, q.f.dir)) > tolerance('writtenParallel') || dot(p.inward, q.inward) >= 0) continue
        const depth = dot(sub(q.face[0], p.face[0]), p.inward)
        if (depth <= tolerance('lengthEqual')) continue
        const span = q.face.map((pt) => dot(sub(pt, p.face[0]), p.f.dir))
        const overlap = Math.min(p.f.opening.width, Math.max(...span)) - Math.max(0, Math.min(...span))
        if (overlap <= tolerance('lengthEqual')) continue
        const mid = scale(add(add(p.face[0], p.face[1]), add(q.face[0], q.face[1])), 0.25)
        if (!pointInPolygon(mid, room.polygon, room.holes)) continue
        const swingIn: string[] = []
        const unknown: string[] = []
        let taken = 0
        for (const { f } of [p, q]) {
          if (SLIDES.has(doorKindOf(f.opening.kind))) continue
          const s = swingSide(f)
          if (f.sweeps === null || s === null) {
            unknown.push(f.opening.id)
            continue
          }
          if (f.sides[s === 1 ? 0 : 1] !== id || f.sweeps.length === 0) continue
          swingIn.push(f.opening.id)
          taken += Math.max(...f.sweeps.map(leafReach))
        }
        inSeries.push({ room: id, doors: [p.f.opening.id, q.f.opening.id], depth, clear: unknown.length > 0 ? null : Math.max(0, depth - taken), swingIn, unknown })
      }
    }
  }
  return { approaches, corridorsOpen, inSeries }
}

// ---------------------------------------------------------------------------------------------
// The words

const at = (p: Vec2): string => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`
const en = (key: MessageKey, values?: Values): string => say('en', key, values)

/** The lines the access answer gives for the door approaches, the corridors with doors open and the doors in series, each list no longer than `cap`. */
export function doorApproachLines(survey: Survey, data: DoorApproachData, L: Length, cap: number, more: (n: number) => string): string[] {
  const lines: string[] = []
  const room = (id: string): Value => (id === 'outside' ? 'outside' : name(roomCalledById(survey, id)))
  const list = <T>(head: string, items: readonly T[], line: (item: T) => string): void => {
    if (items.length === 0) return
    lines.push(head)
    for (const item of items.slice(0, cap)) lines.push(`  ${line(item)}.`)
    if (items.length > cap) lines.push(`  ${more(items.length - cap)}`)
  }
  const unknownSaid = (doors: readonly string[]): string => en(doors.length === 1 ? 'access.open.unknown.one' : 'access.open.unknown.many', { doors: joined(doors.map(name), 'join.comma', 'join.and') })
  const sized = (metres: number, atLeast: boolean): string => (atLeast ? en('access.approach.atLeast', { length: L(metres) }) : L(metres))

  list(en('access.approach.head', { n: data.approaches.length, reach: L(limit('doorApproachReach')) }), data.approaches, (d) => {
    const faces = d.faces.map((face) => {
      const side = en(face.side === null ? 'access.approach.side.face' : face.side === 'pull' ? 'access.approach.side.pull' : 'access.approach.side.push')
      if (face.depth === null) return en('access.approach.face.outside', { side })
      const latch = face.latch === null ? '' : en('access.approach.latch', { length: sized(face.latch, face.latchAtLeast) })
      return en('access.approach.face', { side, room: room(face.room), depth: sized(face.depth, face.depthAtLeast), latch })
    })
    const note = d.swing === 'not-stated' ? en('access.approach.noSwing') : d.swing === 'pair' ? en('access.approach.pair') : d.swing === 'slides' ? en('access.approach.slides') : ''
    return en('access.approach.door', { id: name(d.door), faces: faces.join('; ') }) + note
  })

  list(en('access.open.head'), data.corridorsOpen, (c) => {
    const unknown = c.unknown.length === 0 ? '' : unknownSaid(c.unknown)
    if (c.shut === null) return en('access.open.noEnds', { room: room(c.room) }) + unknown
    const each = c.doors
      .map((d) => `; ${d.narrowest === null ? en('access.open.door.noWay', { id: name(d.door) }) : en('access.open.door', { id: name(d.door), width: L(d.narrowest), at: at(d.at!) })}`)
      .join('')
    const all = c.allOpen === null ? '' : c.allOpen.narrowest === null ? en('access.open.all.noWay', { n: c.doors.length }) : en('access.open.all', { n: c.doors.length, width: L(c.allOpen.narrowest), at: at(c.allOpen.at!) })
    return en('access.open.corridor', { room: room(c.room), shut: L(c.shut), each, all }) + unknown
  })

  list(en('access.series.head', { n: data.inSeries.length }), data.inSeries, (s) => {
    const base = { a: name(s.doors[0]), b: name(s.doors[1]), room: room(s.room), depth: L(s.depth) }
    const unknown = s.unknown.length === 0 ? '' : unknownSaid(s.unknown)
    if (s.clear === null) return en('access.series.depth', base) + unknown
    if (s.swingIn.length === 0) return en('access.series.shut', base) + unknown
    const leaves = s.swingIn.length === 1 ? en('access.series.leaves.one', { id: name(s.swingIn[0]!) }) : en('access.series.leaves.both')
    return en('access.series.open', { ...base, clear: L(s.clear), leaves }) + unknown
  })
  return lines
}
