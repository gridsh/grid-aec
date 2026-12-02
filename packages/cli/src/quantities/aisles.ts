/**
 * CMD-115: the aisles between rows of items, and the clear floor at each end of each row, in one
 * call (`grid_measure what=aisles`), for a data hall, a store, a library or a lab.
 *
 * A row is items standing on the floor, facing the same way (within `aisleSkew`), side by side:
 * each one's depth overlapping the next one's and their ends no further apart than `aisleRowJoin`.
 * It is two or more items, or one item at least `aisleRowLeast` long (a run of shelving). Curved
 * items, items hung above the plan's cut, rugs and points form no rows, and the last three bound
 * nothing.
 *
 * An aisle is the gap between two parallel rows over the length they share, with no other row
 * between them, its nearest point no wider than `aisleWidest`. It is cut across at every end of an
 * item of either row and at every corner of what stands in it (another item, a column, a wall), so
 * between two cuts each row's face is one line and everything in it runs straight: the floor
 * between the two faces, less what stands in it over the whole piece, is measured exactly, and its
 * longest clear stretch is the aisle's width there. Its kind is read from the items' facing: their
 * fronts face it, their backs do, or one row's fronts face the other's backs. Between two rows of
 * racks, fronts to fronts is said to be a cold aisle and backs to backs a hot one, the way racks
 * are usually cooled; the plan states no airflow.
 *
 * Each end of a row is measured as a side of a bed is (`bedClear.ts`): every edge that may bound it,
 * cut to the strip square out from the end item's end over its depth, the nearest point left.
 *
 * Widths and ends are set against the person's own figures in the call only (`width`,
 * `clearance`): Grid gives no figure of its own here. Grid's own measure of what is drawn, citing
 * no document.
 *
 * Pure: a survey in, plain data out. The sentences are the message files' (`aisles.*`).
 */
import {
  bearingOf,
  compassPoint,
  cross,
  dot,
  isPointKind,
  isRaised,
  itemFootprint,
  itemNameSaid,
  liesUnderfoot,
  planOrientation,
  pointInPolygon,
  sub,
  tolerance,
  type CompassPoint,
  type Item,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said, type Value } from '@ongrid/floorplan/messages'
import { boundSaid, type BedBound } from './bedClear'
import { fixturesOf } from './use'
import { roomCalled, type Survey, type SurveyRoom } from './survey'

/** What bounds a row's end, or narrows an aisle: a wall's face, the room's edge, a column or an item. */
export type AisleBound = BedBound

/** One item of a row, measured in the row's own frame. */
interface Placed {
  readonly item: Item
  /** Along the row, from its first item's middle. */
  readonly u0: number
  readonly u1: number
  /** Out from the row's first item's back to its front. */
  readonly v0: number
  readonly v1: number
}

export interface AisleRowEnd {
  /** The row's first end (where its first item's width starts) or its last. */
  readonly end: 'first' | 'last'
  /** The item at that end. */
  readonly item: string
  /** The way it faces out, by the plan's north (the top of the drawing when it states none). */
  readonly way: CompassPoint
  /** The clear floor out from the end over the end item's depth, in metres; null when nothing bounds it. */
  readonly clear: number | null
  readonly bound: AisleBound | null
  /** The person's figure, or null. */
  readonly figure: number | null
  readonly short: boolean
}

export interface AisleRow {
  /** Its number, 1 on, in the plan's order. */
  readonly row: number
  readonly floor: string
  /** The room its first item stands in, or null. */
  readonly room: string | null
  /** Its items, from its first end to its last. */
  readonly items: readonly string[]
  /** Its length along the row, end to end. */
  readonly length: number
  /** The way its items' fronts face. */
  readonly facing: CompassPoint
  readonly ends: readonly AisleRowEnd[]
}

export type AisleKind = 'fronts' | 'backs' | 'front-to-back'

export interface Aisle {
  /** Its number, 1 on. */
  readonly aisle: number
  readonly floor: string
  readonly room: string | null
  /** The two rows, by number. With `front-to-back` the first row's fronts face it. */
  readonly rows: readonly [number, number]
  readonly kind: AisleKind
  /** Between two rows of racks only: fronts to fronts is cold, backs to backs hot. */
  readonly airflow: 'cold' | 'hot' | null
  /** The length the two rows share, along them. */
  readonly length: number
  readonly narrowest: number
  readonly widest: number
  /** The middle of its clear stretch where it is narrowest, on the plan. */
  readonly at: readonly [number, number]
  /** What narrows it there, when it is not the other row's face. */
  readonly narrowedBy: AisleBound | null
  readonly figure: number | null
  readonly short: boolean
}

export interface Aisles {
  readonly rows: readonly AisleRow[]
  readonly aisles: readonly Aisle[]
  readonly northStated: boolean
}

export interface AisleAsk {
  /** One room or zone only: the rows with an item standing in it, and their aisles. */
  readonly room?: string
  /** One floor only. */
  readonly floor?: string
  /** The person's aisle width. */
  readonly width?: number
  /** The person's clear floor at each end of a row. */
  readonly clearance?: number
}

const round = (v: number): number => Math.round(v * 1e6) / 1e6
const edgesOf = (ring: readonly Vec2[]): [Vec2, Vec2][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!])
const across = (item: Item): Vec2 => {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  return { x: Math.cos(turn), y: Math.sin(turn) }
}
const frontOf = (item: Item): Vec2 => {
  const a = across(item)
  return { x: -a.y, y: a.x }
}

/** A frame: its origin, the way along a row and the way out across it. */
interface Frame {
  readonly origin: Vec2
  readonly u: Vec2
  readonly v: Vec2
}

const inFrame = (f: Frame, p: Vec2): { u: number; v: number } => ({ u: dot(sub(p, f.origin), f.u), v: dot(sub(p, f.origin), f.v) })
const onPlan = (f: Frame, u: number, v: number): Vec2 => ({ x: f.origin.x + f.u.x * u + f.v.x * v, y: f.origin.y + f.u.y * u + f.v.y * v })

function placed(f: Frame, item: Item): Placed {
  const us: number[] = []
  const vs: number[] = []
  for (const p of itemFootprint(item)) {
    const q = inFrame(f, p)
    us.push(q.u)
    vs.push(q.v)
  }
  return { item, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }
}

/** Whether two items face the same way, within `aisleSkew`. */
const sameFacing = (a: Item, b: Item): boolean => {
  const fa = frontOf(a)
  const fb = frontOf(b)
  return Math.abs(cross(fa, fb)) < tolerance('aisleSkew') && dot(fa, fb) > 0
}

/** Whether two rows run the same line, either way, within `aisleSkew`. */
const parallel = (a: Item, b: Item): boolean => Math.abs(cross(across(a), across(b))) < tolerance('aisleSkew')

/** A row while it is worked out: its first item's frame and its items, in order along it. */
interface Row {
  readonly frame: Frame
  readonly floor: string
  readonly room: string | null
  readonly items: readonly Placed[]
  readonly front: Vec2
}

/**
 * The nearest an edge comes out from a strip (from `origin`, `length` along `along`, square out
 * along `out`), within it; null when it does not reach the strip in front. An edge crossing the
 * strip's own line is at 0; its ends are kept off the strip's ends by `wallContact`, so an edge
 * the strip only meets at a corner bounds nothing.
 */
function edgeReach(origin: Vec2, along: Vec2, out: Vec2, length: number, a: Vec2, b: Vec2): number | null {
  const ua = dot(sub(a, origin), along)
  const ub = dot(sub(b, origin), along)
  const va = dot(sub(a, origin), out)
  const vb = dot(sub(b, origin), out)
  const lo = tolerance('wallContact')
  const hi = length - lo
  if (!(hi > lo)) return null
  let t0 = 0
  let t1 = 1
  const du = ub - ua
  if (Math.abs(du) < tolerance('noLength')) {
    if (ua < lo || ua > hi) return null
  } else {
    const s0 = (lo - ua) / du
    const s1 = (hi - ua) / du
    t0 = Math.max(t0, Math.min(s0, s1))
    t1 = Math.min(t1, Math.max(s0, s1))
    if (t0 > t1) return null
  }
  const v0 = va + (vb - va) * t0
  const v1 = va + (vb - va) * t1
  const behind = -tolerance('wallContact')
  if (v0 < behind && v1 < behind) return null
  return Math.max(0, Math.min(v0, v1))
}

/**
 * How far across a frame an edge reaches between `u0` and `u1` (kept off both by `wallContact`):
 * the least and the most of its `v` there, or null when it does not cross that stretch.
 */
function edgeSpan(f: Frame, a: Vec2, b: Vec2, u0: number, u1: number): [number, number] | null {
  const pa = inFrame(f, a)
  const pb = inFrame(f, b)
  const lo = u0 + tolerance('wallContact')
  const hi = u1 - tolerance('wallContact')
  if (!(hi > lo)) return null
  let t0 = 0
  let t1 = 1
  const du = pb.u - pa.u
  if (Math.abs(du) < tolerance('noLength')) {
    if (pa.u < lo || pa.u > hi) return null
  } else {
    const s0 = (lo - pa.u) / du
    const s1 = (hi - pa.u) / du
    t0 = Math.max(t0, Math.min(s0, s1))
    t1 = Math.min(t1, Math.max(s0, s1))
    if (t0 > t1) return null
  }
  const v0 = pa.v + (pb.v - pa.v) * t0
  const v1 = pa.v + (pb.v - pa.v) * t1
  return [Math.min(v0, v1), Math.max(v0, v1)]
}

/** The whole room a room is part of (CNT-8: a zone is part of its room). */
function wholeRoom(survey: Survey, id: string | null): SurveyRoom | undefined {
  if (id === null) return undefined
  const room = survey.byId.get(id)
  if (room?.facts.zoneOf !== undefined) {
    const of = survey.byId.get(room.facts.zoneOf)
    if (of !== undefined && of.polygon.length >= 3) return of
  }
  return room
}

/** Every row and every aisle between two of them, with each row's two ends. Never throws on a plan the survey reads. */
export function planAisles(survey: Survey, ask: AisleAsk = {}): Aisles {
  const fixtures = fixturesOf(survey)
  const { rows: fixtureRows, itemById, columnById, obstacles } = fixtures
  const orientation = planOrientation(survey.plan)
  const way = (dir: Vec2): CompassPoint => compassPoint(bearingOf(dir, orientation, orientation.north ?? 0) ?? 0)
  const bounding = (id: string): boolean => {
    if (columnById.has(id)) return true
    const other = itemById.get(id)
    return other !== undefined && !isRaised(other) && !liesUnderfoot(other.kind) && !isPointKind(other.kind)
  }
  const roomById = new Map(fixtureRows.map((r) => [r.id, r.room] as const))

  // The items that may stand in a row, floor by floor.
  const byFloor = new Map<string, Item[]>()
  for (const row of fixtureRows) {
    const item = itemById.get(row.id)
    if (item === undefined || item.curve !== undefined || !bounding(item.id)) continue
    if (ask.floor !== undefined && row.floor !== ask.floor) continue
    const list = byFloor.get(row.floor) ?? []
    list.push(item)
    byFloor.set(row.floor, list)
  }

  // Rows: items facing the same way, side by side, joined.
  const rows: Row[] = []
  for (const [floor, items] of byFloor) {
    const parent = items.map((_, i) => i)
    const findRoot = (i: number): number => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]!]!
        i = parent[i]!
      }
      return i
    }
    for (let i = 0; i < items.length; i++) {
      const a = items[i]!
      const frame: Frame = { origin: { x: a.at[0], y: a.at[1] }, u: across(a), v: frontOf(a) }
      const pa = placed(frame, a)
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j]!
        if (!sameFacing(a, b)) continue
        const pb = placed(frame, b)
        const depthShared = Math.min(pa.v1, pb.v1) - Math.max(pa.v0, pb.v0)
        if (depthShared <= tolerance('noLength')) continue
        const gap = Math.max(pa.u0, pb.u0) - Math.min(pa.u1, pb.u1)
        if (gap > tolerance('aisleRowJoin')) continue
        parent[findRoot(j)] = findRoot(i)
      }
    }
    const groups = new Map<number, Item[]>()
    items.forEach((item, i) => {
      const root = findRoot(i)
      groups.set(root, [...(groups.get(root) ?? []), item])
    })
    for (const group of groups.values()) {
      const first = group[0]!
      const frame0: Frame = { origin: { x: first.at[0], y: first.at[1] }, u: across(first), v: frontOf(first) }
      const ordered = group.map((item) => placed(frame0, item)).sort((p, q) => p.u0 - q.u0 || p.u1 - q.u1)
      const length = ordered[ordered.length - 1]!.u1 - ordered[0]!.u0
      if (ordered.length < 2 && length < tolerance('aisleRowLeast') - tolerance('joint')) continue
      const lead = ordered[0]!.item
      const frame: Frame = { origin: { x: lead.at[0], y: lead.at[1] }, u: across(lead), v: frontOf(lead) }
      rows.push({ frame, floor, room: roomById.get(lead.id) ?? null, items: ordered.map((p) => placed(frame, p.item)), front: frontOf(lead) })
    }
  }

  // One room or zone: the rows with an item standing in it.
  const inAsked = (row: Row): boolean => {
    if (ask.room === undefined) return true
    const asked = survey.byId.get(ask.room)
    return row.items.some(({ item }) => {
      const room = roomById.get(item.id) ?? null
      if (room === ask.room) return true
      if (asked?.facts.zoneOf !== undefined && room === asked.facts.zoneOf && asked.polygon.length >= 3) return pointInPolygon({ x: item.at[0], y: item.at[1] }, asked.polygon, asked.holes)
      return false
    })
  }

  const roomEdges = (room: string | null): { bound: AisleBound; a: Vec2; b: Vec2 }[] =>
    (wholeRoom(survey, room)?.edges ?? []).map((e) => ({ bound: { kind: e.wall === null ? 'edge' : 'wall', id: e.wall?.id ?? null }, a: e.from, b: e.to }))
  const obstacleEdges = (floor: string, leave: ReadonlySet<string>): { bound: AisleBound; ring: readonly Vec2[] }[] =>
    obstacles(floor)
      .filter((o) => !leave.has(o.id) && bounding(o.id))
      .map((o) => ({ bound: { kind: columnById.has(o.id) ? 'column' : 'item', id: o.id }, ring: o.outline }))

  // The ends of every row.
  const measured: AisleRow[] = rows.map((row, index) => {
    const own = new Set(row.items.map((p) => p.item.id))
    const bounds = [...roomEdges(row.room), ...obstacleEdges(row.floor, own).flatMap((o) => edgesOf(o.ring).map(([a, b]) => ({ bound: o.bound, a, b })))]
    const first = row.items.reduce((p, q) => (q.u0 < p.u0 ? q : p))
    const last = row.items.reduce((p, q) => (q.u1 > p.u1 ? q : p))
    const endOf = (end: 'first' | 'last'): AisleRowEnd => {
      const p = end === 'first' ? first : last
      const out: Vec2 = end === 'first' ? { x: -row.frame.u.x, y: -row.frame.u.y } : row.frame.u
      const origin = onPlan(row.frame, end === 'first' ? p.u0 : p.u1, p.v0)
      let clear: number | null = null
      let bound: AisleBound | null = null
      for (const edge of bounds) {
        const reach = edgeReach(origin, row.frame.v, out, p.v1 - p.v0, edge.a, edge.b)
        if (reach !== null && (clear === null || reach < clear - tolerance('joint'))) {
          clear = reach
          bound = edge.bound
        }
      }
      const figure = ask.clearance ?? null
      return { end, item: p.item.id, way: way(out), clear: clear === null ? null : round(clear), bound, figure, short: figure !== null && clear !== null && clear + tolerance('joint') < figure }
    }
    const length = last.u1 - first.u0
    return { row: index + 1, floor: row.floor, room: row.room, items: row.items.map((p) => p.item.id), length: round(length), facing: way(row.front), ends: [endOf('first'), endOf('last')] }
  })

  // The aisles: every two parallel rows facing across a gap with no row between.
  const aisles: Aisle[] = []
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i]!
      const b = rows[j]!
      if (a.floor !== b.floor || !parallel(a.items[0]!.item, b.items[0]!.item)) continue
      const found = aisleBetween(a, b, rows, i, j)
      if (found === null) continue
      const [near, far, sign] = found
      const nearIndex = near === a ? i : j
      const farIndex = near === a ? j : i
      const frame: Frame = { origin: near.frame.origin, u: near.frame.u, v: { x: near.frame.v.x * sign, y: near.frame.v.y * sign } }
      const nearItems = near.items.map((p) => placed(frame, p.item))
      const farItems = far.items.map((p) => placed(frame, p.item))
      const u0 = Math.max(Math.min(...nearItems.map((p) => p.u0)), Math.min(...farItems.map((p) => p.u0)))
      const u1 = Math.min(Math.max(...nearItems.map((p) => p.u1)), Math.max(...farItems.map((p) => p.u1)))
      const leave = new Set([...near.items, ...far.items].map((p) => p.item.id))
      const others = obstacleEdges(near.floor, leave)
      const walls = roomEdges(near.room)
      const cuts = new Set<number>([u0, u1])
      for (const p of [...nearItems, ...farItems]) for (const u of [p.u0, p.u1]) if (u > u0 && u < u1) cuts.add(u)
      for (const o of others) for (const p of o.ring) { const u = inFrame(frame, p).u; if (u > u0 && u < u1) cuts.add(u) }
      for (const w of walls) for (const p of [w.a, w.b]) { const u = inFrame(frame, p).u; if (u > u0 && u < u1) cuts.add(u) }
      const stations = [...cuts].sort((x, y) => x - y)
      let narrowest: { width: number; at: Vec2; by: AisleBound | null } | null = null
      let widest = 0
      for (let k = 0; k + 1 < stations.length; k++) {
        const s0 = stations[k]!
        const s1 = stations[k + 1]!
        if (s1 - s0 <= tolerance('noLength')) continue
        const mid = (s0 + s1) / 2
        const nearFace = Math.max(-Infinity, ...nearItems.filter((p) => p.u0 <= mid && p.u1 >= mid).map((p) => p.v1))
        const farFace = Math.min(Infinity, ...farItems.filter((p) => p.u0 <= mid && p.u1 >= mid).map((p) => p.v0))
        if (!Number.isFinite(nearFace) || !Number.isFinite(farFace) || farFace <= nearFace) continue
        // What stands in this piece of the aisle, as stretches across it.
        const taken: { lo: number; hi: number; bound: AisleBound }[] = []
        for (const o of others) {
          let lo = Infinity
          let hi = -Infinity
          for (const [p, q] of edgesOf(o.ring)) {
            const span = edgeSpan(frame, p, q, s0, s1)
            if (span === null) continue
            lo = Math.min(lo, span[0])
            hi = Math.max(hi, span[1])
          }
          if (hi > nearFace && lo < farFace) taken.push({ lo, hi, bound: o.bound })
        }
        for (const w of walls) {
          const span = edgeSpan(frame, w.a, w.b, s0, s1)
          if (span !== null && span[1] > nearFace && span[0] < farFace) taken.push({ lo: span[0], hi: span[1], bound: w.bound })
        }
        taken.sort((x, y) => x.lo - y.lo)
        let best = { width: -1, lo: nearFace, by: null as AisleBound | null }
        let from = nearFace
        let fromBy: AisleBound | null = null
        for (const t of taken) {
          if (t.lo > from && t.lo - from > best.width) best = { width: Math.min(t.lo, farFace) - from, lo: from, by: fromBy ?? t.bound }
          if (t.hi > from) {
            from = t.hi
            fromBy = t.bound
          }
        }
        if (farFace > from && farFace - from > best.width) best = { width: farFace - from, lo: from, by: fromBy }
        const width = Math.max(0, best.width)
        widest = Math.max(widest, width)
        if (narrowest === null || width < narrowest.width - tolerance('joint')) narrowest = { width, at: onPlan(frame, mid, best.lo + width / 2), by: best.by }
      }
      if (narrowest === null) continue
      const nearFaces = sign > 0
      const farFaces = dot(far.front, frame.v) < 0
      const kind: AisleKind = nearFaces && farFaces ? 'fronts' : !nearFaces && !farFaces ? 'backs' : 'front-to-back'
      const racks = [...near.items, ...far.items].every((p) => p.item.kind === 'rack')
      const airflow = !racks ? null : kind === 'fronts' ? 'cold' : kind === 'backs' ? 'hot' : null
      // With front to back, the row whose fronts face the aisle is named first.
      const pair: [number, number] = kind === 'front-to-back' && !nearFaces ? [farIndex + 1, nearIndex + 1] : [Math.min(nearIndex, farIndex) + 1, Math.max(nearIndex, farIndex) + 1]
      const figure = ask.width ?? null
      aisles.push({
        aisle: 0,
        floor: near.floor,
        room: near.room,
        rows: pair,
        kind,
        airflow,
        length: round(u1 - u0),
        narrowest: round(narrowest.width),
        widest: round(widest),
        at: [round(narrowest.at.x), round(narrowest.at.y)],
        narrowedBy: narrowest.by,
        figure,
        short: figure !== null && narrowest.width + tolerance('joint') < figure,
      })
    }
  }

  // One room or zone: its rows, and the aisles of any of them.
  const kept = new Set(rows.flatMap((row, i) => (inAsked(row) ? [i + 1] : [])))
  const keptRows = measured.filter((r) => kept.has(r.row))
  const keptAisles = aisles.filter((x) => kept.has(x.rows[0]) || kept.has(x.rows[1])).map((x, i) => ({ ...x, aisle: i + 1 }))
  return { rows: keptRows, aisles: keptAisles, northStated: orientation.north !== null }
}

/**
 * Whether two parallel rows face across an aisle: the near row (the one the other stands in front
 * of or behind), the far one and the way out from the near one's frame (1 its front, -1 its back);
 * null when they share too little length, stand in each other's depth, are further apart than
 * `aisleWidest` or have another row between them.
 */
function aisleBetween(a: Row, b: Row, rows: readonly Row[], i: number, j: number): [Row, Row, 1 | -1] | null {
  const pb = b.items.map((p) => placed(a.frame, p.item))
  const a0 = Math.min(...a.items.map((p) => p.v0))
  const a1 = Math.max(...a.items.map((p) => p.v1))
  const b0 = Math.min(...pb.map((p) => p.v0))
  const b1 = Math.max(...pb.map((p) => p.v1))
  const shared = Math.min(Math.max(...a.items.map((p) => p.u1)), Math.max(...pb.map((p) => p.u1))) - Math.max(Math.min(...a.items.map((p) => p.u0)), Math.min(...pb.map((p) => p.u0)))
  if (shared <= tolerance('aisleRowJoin')) return null
  let sign: 1 | -1
  let lo: number
  let hi: number
  if (b0 >= a1 - tolerance('joint')) {
    sign = 1
    lo = a1
    hi = b0
  } else if (b1 <= a0 + tolerance('joint')) {
    sign = -1
    lo = b1
    hi = a0
  } else return null
  // The nearest the two rows come, item by item where they share length.
  let nearest = Infinity
  for (const p of a.items) {
    for (const q of pb) {
      if (Math.min(p.u1, q.u1) - Math.max(p.u0, q.u0) <= tolerance('noLength')) continue
      nearest = Math.min(nearest, sign > 0 ? q.v0 - p.v1 : p.v0 - q.v1)
    }
  }
  if (!(nearest > tolerance('noLength')) || nearest > tolerance('aisleWidest') + tolerance('joint')) return null
  const u0 = Math.max(Math.min(...a.items.map((p) => p.u0)), Math.min(...pb.map((p) => p.u0)))
  const u1 = Math.min(Math.max(...a.items.map((p) => p.u1)), Math.max(...pb.map((p) => p.u1)))
  for (let k = 0; k < rows.length; k++) {
    if (k === i || k === j) continue
    const c = rows[k]!
    if (c.floor !== a.floor || !parallel(a.items[0]!.item, c.items[0]!.item)) continue
    const pc = c.items.map((p) => placed(a.frame, p.item))
    const c0 = Math.min(...pc.map((p) => p.v0))
    const c1 = Math.max(...pc.map((p) => p.v1))
    const along = Math.min(u1, Math.max(...pc.map((p) => p.u1))) - Math.max(u0, Math.min(...pc.map((p) => p.u0)))
    if (along > tolerance('noLength') && c0 >= lo - tolerance('joint') && c1 <= hi + tolerance('joint')) return null
  }
  return [a, b, sign]
}

// ---------------------------------------------------------------------------------------------
// The answer of grid_measure what=aisles

type Length = (metres: number) => string

/** The most rows and aisles listed in the answer's text; the data holds them all. */
const LISTED = 60

const wayOf = (point: CompassPoint): Said => said(`describe.way.${point}`)

/** The rule every answer of the measure states. */
export const aislesRule = (L: Length): string => english(said('aisles.rule', { join: L(tolerance('aisleRowJoin')), least: L(tolerance('aisleRowLeast')), widest: L(tolerance('aisleWidest')) }))

function against(figure: number | null, short: boolean, clear: number | null, L: Length): Value {
  if (figure === null) return ''
  return short ? said('aisles.against.short', { figure: L(figure), by: L(Math.max(0, figure - (clear ?? 0))) }) : said('aisles.against.met', { figure: L(figure) })
}

/** The rows and aisles in lines, floor by floor, in English; the closing rule is the caller's. */
export function aislesLines(survey: Survey, found: Aisles, L: Length): string[] {
  const { itemById } = fixturesOf(survey)
  const itemSaid = (id: string): Value => {
    const item = itemById.get(id)
    return item === undefined ? name(id) : itemNameSaid(item)
  }
  const roomSaid = (id: string | null): Value => {
    const room = id === null ? undefined : survey.byId.get(id)
    return room === undefined ? '' : said('aisles.room', { room: name(roomCalled(room.facts)) })
  }
  const missed = found.aisles.filter((x) => x.short).length + found.rows.reduce((n, r) => n + r.ends.filter((e) => e.short).length, 0)
  const figured = found.aisles.some((x) => x.figure !== null) || found.rows.some((r) => r.ends.some((e) => e.figure !== null))
  const lines: string[] = [english(said(figured ? 'aisles.head.figures' : 'aisles.head', { rows: found.rows.length, aisles: found.aisles.length, missed }))]
  if (!found.northStated) lines.push(english(said('aisles.north.assumed')))
  if (found.rows.length === 0) lines.push(english(said('aisles.noRows', { least: L(tolerance('aisleRowLeast')) })))
  else if (found.aisles.length === 0) lines.push(english(said('aisles.none')))
  const floors = [...new Set([...found.rows.map((r) => r.floor), ...found.aisles.map((x) => x.floor)])]
  let listed = 0
  for (const floor of floors) {
    if (floors.length > 1) lines.push(english(said('aisles.floor', { floor: name(floor) })))
    for (const x of found.aisles.filter((a) => a.floor === floor)) {
      if (listed++ >= LISTED) break
      const kind =
        x.kind === 'front-to-back'
          ? said('aisles.kind.front-to-back', { front: x.rows[0], back: x.rows[1] })
          : x.kind === 'fronts'
            ? said(x.airflow === 'cold' ? 'aisles.kind.fronts.cold' : 'aisles.kind.fronts')
            : said(x.airflow === 'hot' ? 'aisles.kind.backs.hot' : 'aisles.kind.backs')
      const by = x.narrowedBy === null ? '' : said('aisles.by', { bound: boundSaid(survey, x.narrowedBy) })
      const widest = x.widest > x.narrowest + tolerance('joint') ? said('aisles.widest', { widest: L(x.widest) }) : ''
      lines.push(`- ${english(said('aisles.aisle', { aisle: x.aisle, a: x.rows[0], b: x.rows[1], kind, length: L(x.length), narrowest: L(x.narrowest), by, widest, against: against(x.figure, x.short, x.narrowest, L) }))}`)
    }
    for (const r of found.rows.filter((row) => row.floor === floor)) {
      if (listed++ >= LISTED) break
      const items = r.items.length === 1 ? itemSaid(r.items[0]!) : said('aisles.items', { first: itemSaid(r.items[0]!), last: itemSaid(r.items[r.items.length - 1]!), count: r.items.length })
      const ends = joined(
        r.ends.map((e) => said('aisles.end', { way: wayOf(e.way), clear: e.clear === null ? said('bedClear.open') : L(e.clear), bound: boundSaid(survey, e.bound), against: against(e.figure, e.short, e.clear, L) })),
        'join.semicolon',
      )
      lines.push(`- ${english(said('aisles.row', { row: r.row, items, length: L(r.length), facing: wayOf(r.facing), room: roomSaid(r.room), ends }))}`)
    }
  }
  const total = found.rows.length + found.aisles.length
  if (total > LISTED) lines.push(english(said('aisles.more', { count: total - LISTED })))
  return lines
}

/** The rows and aisles as data. */
export function aislesData(found: Aisles): Record<string, unknown> {
  return {
    aisles: found.aisles,
    rows: found.rows,
    short: [
      ...found.aisles.filter((x) => x.short).map((x) => ({ aisle: x.aisle })),
      ...found.rows.flatMap((r) => r.ends.filter((e) => e.short).map((e) => ({ row: r.row, end: e.end }))),
    ],
    northStated: found.northStated,
  }
}
