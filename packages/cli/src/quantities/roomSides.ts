/**
 * CMD-123: a room's wall sides, one by one: the openings in each, its solid stretches and what
 * lies behind it, and where each bed's head stands against them and whether a door faces its foot.
 *
 * A side is a run of the room's outline in one line (its holes' too), measured along its face from
 * its first corner, going round with the floor on the left, so a wall split by a corner of the
 * room next door is still one side. An opening lies on a side when its wall is one of the side's
 * walls; its two ends are set along the side. A solid stretch is the side where a wall stands that
 * is not a line on the floor, less every opening, a window as much as a door. What lies behind is
 * the room across the wall (`against`, as the frontage measures it, ARE-111), else the outside.
 *
 * A bed's head is its back. It stands against a side running along it no further off than a
 * fixture may stand from the wall behind it and still back onto it (`setOutBacksOnto`). A door
 * (or doorless opening) of the room faces the bed when it lies in the band as wide as the bed
 * square out from its foot.
 *
 * Pure: a survey in, plain data out. The sentences are the message files' (`roomSides.*`).
 */
import {
  bearingOf,
  compassPoint,
  cross,
  dot,
  itemNameSaid,
  planOrientation,
  sub,
  tolerance,
  wallFrameAt,
  type CompassPoint,
  type Item,
  type Vec2,
  type Wall,
} from '@ongrid/floorplan/geometry'
import { english, joined, labelOfUse, name, said, type Said } from '@ongrid/floorplan/messages'
import { ALONG_WALL_SINE, type OpeningFacts } from '../describe/facts'
import { against } from './roomFrontage'
import { ON_FACE_M, roomCalled, sideNames, type RoomEdge, type Survey, type SurveyRoom } from './survey'
import { fixturesOf } from './use'

/** A stretch along a side, in metres from its first corner. */
export interface Stretch {
  readonly from: number
  readonly to: number
}

export interface SideOpening extends Stretch {
  readonly id: string
  readonly type: OpeningFacts['type']
  readonly width: number
  /** The room on its other side, or `outside` and the like. */
  readonly other: string
}

export interface SideBehind extends Stretch {
  /** The room across the wall, or null for the outside. */
  readonly room: string | null
}

export interface RoomSide {
  /** Counted from 1 round the outline, then each hole. */
  readonly number: number
  /** The way the wall lies from the room, by the plan's north. */
  readonly way: CompassPoint
  readonly start: Vec2
  readonly end: Vec2
  readonly length: number
  /** The walls it lies on, in order, each once. */
  readonly walls: readonly string[]
  readonly openings: readonly SideOpening[]
  readonly solid: readonly Stretch[]
  /** Where no wall stands, or only a line on the floor. */
  readonly open: readonly Stretch[]
  readonly behind: readonly SideBehind[]
}

/** What keeps a bed's head off one solid stretch. */
export interface HeadBreak {
  readonly kind: 'opening' | 'open' | 'end'
  readonly id: string | null
}

export interface BedHead {
  /** The side it stands against, by number; null when it stands free of every side. */
  readonly side: number | null
  /** How far off that side's face, in metres. */
  readonly gap: number | null
  readonly solid: boolean
  readonly breaks: readonly HeadBreak[]
  /** What lies behind the head's own stretch, with the length behind it. */
  readonly behind: readonly { readonly room: string | null; readonly length: number }[]
}

export interface BedFacing {
  readonly id: string
  readonly type: OpeningFacts['type']
  /** From the foot to the opening's middle, square out, in metres. */
  readonly distance: number
}

export interface SideBed {
  readonly id: string
  readonly head: BedHead
  readonly facing: readonly BedFacing[]
}

export interface RoomSides {
  readonly room: string
  /** The zone asked for, when it was measured as its room. */
  readonly zone: string | null
  readonly floor: string
  readonly northStated: boolean
  readonly sides: readonly RoomSide[]
  readonly beds: readonly SideBed[]
}

const round = (v: number): number => Math.round(v * 1e6) / 1e6
const unit = (a: Vec2, b: Vec2): Vec2 => {
  const l = Math.hypot(b.x - a.x, b.y - a.y)
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }
}

/** The intervals joined where they meet or overlap, in order. */
function union(parts: readonly Stretch[]): Stretch[] {
  const out: Stretch[] = []
  for (const p of [...parts].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1]
    if (last !== undefined && p.from <= last.to + ON_FACE_M) out[out.length - 1] = { from: last.from, to: Math.max(last.to, p.to) }
    else out.push({ ...p })
  }
  return out
}

/** `whole` less every part of `cut`, each piece longer than a face's slack. */
function less(whole: readonly Stretch[], cut: readonly Stretch[]): Stretch[] {
  let left = [...whole]
  for (const c of cut) {
    left = left.flatMap((w) => [
      ...(c.from > w.from ? [{ from: w.from, to: Math.min(w.to, c.from) }] : []),
      ...(c.to < w.to ? [{ from: Math.max(w.from, c.to), to: w.to }] : []),
    ])
  }
  return left.filter((s) => s.to - s.from > ON_FACE_M)
}

/** A run of edges in one line: its first corner, way along and its edges with where each starts. */
interface Run {
  readonly edges: { readonly edge: RoomEdge; readonly at: number }[]
  readonly start: Vec2
  readonly u: Vec2
  readonly length: number
}

/** The room's edges, ring by ring, joined into runs in a line. */
function runsOf(room: SurveyRoom): Run[] {
  const rings: RoomEdge[][] = []
  let at = 0
  for (const ring of [room.polygon, ...room.holes]) {
    rings.push(room.edges.slice(at, at + ring.length).filter((e) => e.length >= tolerance('noLength')))
    at += ring.length
  }
  const runs: Run[] = []
  for (const ring of rings) {
    if (ring.length === 0) continue
    const inLine = (a: RoomEdge, b: RoomEdge): boolean => {
      const ua = unit(a.from, a.to)
      const ub = unit(b.from, b.to)
      return Math.abs(cross(ua, ub)) <= ALONG_WALL_SINE && dot(ua, ub) > 0
    }
    // Start at an edge that does not carry on from the one before it, so no run is cut at the ring's start.
    const first = ring.findIndex((e, i) => !inLine(ring[(i - 1 + ring.length) % ring.length]!, e))
    const ordered = first <= 0 ? ring : [...ring.slice(first), ...ring.slice(0, first)]
    let current: RoomEdge[] = []
    const close = (): void => {
      if (current.length === 0) return
      const start = current[0]!.from
      const u = unit(current[0]!.from, current[0]!.to)
      let along = 0
      const edges = current.map((edge) => {
        const placed = { edge, at: along }
        along += edge.length
        return placed
      })
      runs.push({ edges, start, u, length: along })
      current = []
    }
    for (const edge of ordered) {
      if (current.length > 0 && !inLine(current[current.length - 1]!, edge)) close()
      current.push(edge)
    }
    close()
  }
  return runs
}

/** The whole room a room is part of (CNT-8: a zone is part of its room). */
function wholeOf(survey: Survey, room: SurveyRoom): SurveyRoom {
  if (room.facts.zoneOf === undefined) return room
  const of = survey.byId.get(room.facts.zoneOf)
  return of !== undefined && of.polygon.length >= 3 ? of : room
}

/** Every side of a room with its openings, solid stretches and what lies behind, and its beds. */
export function roomSides(survey: Survey, asked: SurveyRoom): RoomSides {
  const room = wholeOf(survey, asked)
  const orientation = planOrientation(survey.plan)
  const north = orientation.north ?? 0
  const wayOf = (dir: Vec2): CompassPoint => compassPoint(bearingOf(dir, orientation, north) ?? 0)
  const wallsById = new Map<string, Wall>()
  for (const e of room.edges) if (e.wall !== null) wallsById.set(e.wall.id, e.wall)
  for (const w of survey.plan.walls) if (!wallsById.has(w.id)) wallsById.set(w.id, w)
  const others = survey.rooms.filter((o) => o.facts.floor === room.facts.floor && o.facts.id !== room.facts.id && o.facts.zoneOf === undefined)

  const sides: RoomSide[] = runsOf(room).map((run, i) => {
    const along = (p: Vec2): number => dot(sub(p, run.start), run.u)
    const walls = [...new Set(run.edges.flatMap((p) => (p.edge.wall === null ? [] : [p.edge.wall.id])))]
    const standing = union(run.edges.filter((p) => p.edge.wall !== null && p.edge.wall.virtual !== true).map((p) => ({ from: p.at, to: p.at + p.edge.length })))
    const open = less([{ from: 0, to: run.length }], standing)
    const openings: SideOpening[] = []
    for (const o of room.openings) {
      const wall = wallsById.get(o.wall)
      if (wall === undefined || !walls.includes(o.wall)) continue
      const a = along(wallFrameAt(wall, o.offset).point)
      const b = along(wallFrameAt(wall, o.offset + o.width).point)
      const from = Math.max(0, Math.min(a, b))
      const to = Math.min(run.length, Math.max(a, b))
      if (to - from <= ON_FACE_M) continue
      const [one, two] = sideNames(o)
      openings.push({ id: o.id, type: o.type, width: o.width, other: one === room.facts.id ? two : one, from: round(from), to: round(to) })
    }
    openings.sort((x, y) => x.from - y.from)
    const solid = less(standing, openings)
    // Behind: each other room's stretches along each edge of the run, the rest the outside.
    const behind: SideBehind[] = []
    for (const { edge, at } of run.edges) {
      const here: SideBehind[] = []
      for (const other of others) {
        for (const e of other.edges) {
          const part = against(edge, e)
          if (part !== null) here.push({ room: other.facts.id, from: at + part[0], to: at + part[1] })
        }
      }
      const outside = less([{ from: at, to: at + edge.length }], union(here)).map((s) => ({ ...s, room: null }))
      behind.push(...here, ...outside)
    }
    behind.sort((x, y) => x.from - y.from)
    // Pieces of the same room in a row are one.
    const joinedBehind: SideBehind[] = []
    for (const b of behind) {
      const last = joinedBehind[joinedBehind.length - 1]
      if (last !== undefined && last.room === b.room && b.from <= last.to + ON_FACE_M) joinedBehind[joinedBehind.length - 1] = { ...last, to: Math.max(last.to, b.to) }
      else joinedBehind.push(b)
    }
    // A short stretch of outside between two rooms is the end of the wall between them, not the outside.
    const thickest = Math.max(0, ...room.edges.map((e) => (e.wall === null ? 0 : e.wall.thickness)))
    for (let k = joinedBehind.length - 2; k >= 1; k--) {
      const b = joinedBehind[k]!
      if (b.room === null && joinedBehind[k - 1]!.room !== null && joinedBehind[k + 1]!.room !== null && b.to - b.from <= thickest + ON_FACE_M) joinedBehind.splice(k, 1)
    }
    const at = (s: Stretch): Stretch => ({ from: round(s.from), to: round(s.to) })
    return {
      number: i + 1,
      way: wayOf({ x: run.u.y, y: -run.u.x }),
      start: run.start,
      end: { x: run.start.x + run.u.x * run.length, y: run.start.y + run.u.y * run.length },
      length: round(run.length),
      walls,
      openings,
      solid: solid.map(at),
      open: open.map(at),
      behind: joinedBehind.filter((b) => b.to - b.from > ON_FACE_M).map((b) => ({ ...at(b), room: b.room })),
    }
  })

  const { rows, itemById } = fixturesOf(survey)
  const beds: SideBed[] = []
  for (const row of rows) {
    if (row.kind !== 'bed' || row.room !== room.facts.id) continue
    const item = itemById.get(row.id)
    if (item !== undefined) beds.push(bedAgainst(item, sides, room, wallsById))
  }
  return { room: room.facts.id, zone: room === asked ? null : asked.facts.id, floor: room.facts.floor, northStated: orientation.north !== null, sides, beds }
}

/** A bed's head against the sides, and the doors in front of its foot. */
function bedAgainst(item: Item, sides: readonly RoomSide[], room: SurveyRoom, wallsById: ReadonlyMap<string, Wall>): SideBed {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const across: Vec2 = { x: Math.cos(turn), y: Math.sin(turn) }
  const front: Vec2 = { x: -Math.sin(turn), y: Math.cos(turn) }
  const [w, d] = item.size
  const centre: Vec2 = { x: item.at[0], y: item.at[1] }
  const at = (u: number, v: number): Vec2 => ({ x: centre.x + across.x * u * w + front.x * v * d, y: centre.y + across.y * u * w + front.y * v * d })
  const headA = at(-0.5, -0.5)
  const headB = at(0.5, -0.5)
  // The side behind the head: along it, the wall beyond the head, within the set-out's gap.
  let best: { side: RoomSide; gap: number; from: number; to: number } | null = null
  for (const side of sides) {
    const u = unit(side.start, side.end)
    const out: Vec2 = { x: u.y, y: -u.x }
    if (Math.abs(cross(u, across)) > ALONG_WALL_SINE || dot(out, front) >= 0) continue
    const gap = dot(sub(side.start, headA), out)
    if (gap < -tolerance('wallContact') || gap > tolerance('setOutBacksOnto')) continue
    const a = dot(sub(headA, side.start), u)
    const b = dot(sub(headB, side.start), u)
    const from = Math.min(a, b)
    const to = Math.max(a, b)
    if (Math.min(to, side.length) - Math.max(from, 0) <= ON_FACE_M) continue
    if (best === null || gap < best.gap) best = { side, gap, from, to }
  }
  let head: BedHead = { side: null, gap: null, solid: false, breaks: [], behind: [] }
  if (best !== null) {
    const { side, gap, from, to } = best
    const overlaps = (s: Stretch): boolean => Math.min(s.to, to) - Math.max(s.from, from) > ON_FACE_M
    const solid = side.solid.some((s) => s.from <= from + ON_FACE_M && s.to >= to - ON_FACE_M)
    const breaks: HeadBreak[] = [
      ...side.openings.filter(overlaps).map((o): HeadBreak => ({ kind: 'opening', id: o.id })),
      ...(side.open.some(overlaps) ? [{ kind: 'open', id: null } as const] : []),
      ...(from < -ON_FACE_M || to > side.length + ON_FACE_M ? [{ kind: 'end', id: null } as const] : []),
    ]
    const behind = side.behind.filter(overlaps).map((b) => ({ room: b.room, length: round(Math.min(b.to, to) - Math.max(b.from, from)) }))
    head = { side: side.number, gap: round(Math.max(0, gap)), solid, breaks, behind }
  }
  // The doors and doorless openings whose span reaches the band square out from the foot.
  const facing: BedFacing[] = []
  for (const o of room.openings) {
    if (o.type === 'window') continue
    const wall = wallsById.get(o.wall)
    if (wall === undefined) continue
    const ends = [wallFrameAt(wall, o.offset).point, wallFrameAt(wall, o.offset + o.width).point].map((p) => dot(sub(p, centre), across))
    const lo = Math.max(Math.min(...ends), -w / 2)
    const hi = Math.min(Math.max(...ends), w / 2)
    const distance = dot(sub(wallFrameAt(wall, o.offset + o.width / 2).point, centre), front) - d / 2
    if (hi - lo > ON_FACE_M && distance > 0) facing.push({ id: o.id, type: o.type, distance: round(distance) })
  }
  facing.sort((a, b) => a.distance - b.distance)
  return { id: item.id, head, facing }
}

type Length = (metres: number) => string

const roomSaid = (survey: Survey, id: string | null): Said => {
  if (id === null) return said('roomSides.outside')
  const room = survey.byId.get(id)
  if (room === undefined) return said('roomSides.other', { room: name(id) })
  const use = room.facts.use
  return use === undefined ? said('roomSides.room', { room: name(roomCalled(room.facts)) }) : said('roomSides.room.use', { room: name(roomCalled(room.facts)), use: labelOfUse('en', use) })
}

const kindSaid = (type: OpeningFacts['type']): Said => said(`roomSides.kind.${type}`)

/** The sides and beds in lines, in English; the closing rule is the caller's. */
export function roomSideLines(survey: Survey, found: RoomSides, L: Length): string[] {
  const room = survey.byId.get(found.room)
  const lines: string[] = [english(said('roomSides.head', { room: name(room === undefined ? found.room : roomCalled(room.facts)), floor: name(found.floor), count: found.sides.length }))]
  if (found.zone !== null) lines.push(english(said('roomSides.zone', { zone: name(found.zone), room: name(found.room) })))
  if (!found.northStated) lines.push(english(said('bedClear.north.assumed')))
  const span = (s: Stretch): Said => said('roomSides.span', { from: L(s.from), to: L(s.to) })
  for (const side of found.sides) {
    const openings = side.openings.length === 0
      ? said('roomSides.openings.none')
      : said('roomSides.openings', { list: joined(side.openings.map((o) => said('roomSides.opening', { opening: name(o.id), kind: kindSaid(o.type), width: L(o.width), span: span(o), other: roomSaid(survey, survey.byId.has(o.other) ? o.other : null) })), 'join.semicolon') })
    const longest = side.solid.reduce<Stretch | null>((m, s) => (m === null || s.to - s.from > m.to - m.from ? s : m), null)
    const solid = longest === null
      ? said('roomSides.solid.none')
      : said('roomSides.solid', { list: joined(side.solid.map((s) => said('roomSides.stretch', { span: span(s), length: L(s.to - s.from) })), 'join.comma', 'join.and'), longest: L(longest.to - longest.from) })
    const behind = said('roomSides.behind', { list: joined(side.behind.map((b) => said('roomSides.behindPart', { what: roomSaid(survey, b.room), span: span(b) })), 'join.semicolon') })
    const walls = side.walls.length === 0 ? said('roomSides.noWall') : said('roomSides.walls', { walls: joined(side.walls.map((id) => name(id)), 'join.comma', 'join.and') })
    lines.push(`- ${english(said('roomSides.side', { number: side.number, way: said(`describe.way.${side.way}`), length: L(side.length), walls, openings, solid, behind }))}`)
  }
  const { itemById } = fixturesOf(survey)
  for (const bed of found.beds) {
    const item = itemById.get(bed.id)
    const h = bed.head
    const side = found.sides.find((s) => s.number === h.side)
    const behind = joined(h.behind.map((b) => roomSaid(survey, b.room)), 'join.comma', 'join.and')
    const head = side === undefined || h.gap === null
      ? said('roomSides.head.free')
      : h.solid
        ? said('roomSides.head.solid', { side: side.number, way: said(`describe.way.${side.way}`), gap: L(h.gap), behind })
        : said('roomSides.head.broken', {
            side: side.number,
            way: said(`describe.way.${side.way}`),
            gap: L(h.gap),
            behind,
            breaks: joined(h.breaks.map((b) => (b.kind === 'opening' ? said('roomSides.break.opening', { opening: name(b.id ?? '') }) : said(`roomSides.break.${b.kind}`))), 'join.comma', 'join.and'),
          })
    const facing = bed.facing.length === 0
      ? said('roomSides.facing.none')
      : said('roomSides.facing', { list: joined(bed.facing.map((f) => said('roomSides.facingOne', { opening: name(f.id), kind: kindSaid(f.type), distance: L(f.distance) })), 'join.comma', 'join.and') })
    lines.push(`- ${english(said('roomSides.bed', { bed: item === undefined ? name(bed.id) : itemNameSaid(item), head, facing }))}`)
  }
  return lines
}

/** The sides and beds as data, compact. */
export function roomSideData(found: RoomSides): Record<string, unknown> {
  const pt = (p: Vec2): [number, number] => [round(p.x), round(p.y)]
  return {
    room: found.room,
    zone: found.zone,
    floor: found.floor,
    northStated: found.northStated,
    sides: found.sides.map((s) => ({ ...s, start: pt(s.start), end: pt(s.end), openings: s.openings.map(({ id, type, width, other, from, to }) => ({ id, type, width, other, from, to })) })),
    beds: found.beds,
  }
}
