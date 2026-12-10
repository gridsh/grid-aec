/**
 * VEW-113: an interior elevation: one wall of one room seen square on from inside, the drawing a
 * designer makes for every kitchen and bathroom. Worked out here from what Grid already knows, so
 * the viewer draws it and works out nothing:
 *
 * - the face: the sides of the room's inside outline (its slab, C3) that face the way asked, the
 *   longest of them and every side on its line, as one face; or the sides on the wall named. `u`
 *   runs along it from its left end as seen standing in the room to its right, `z` up from the
 *   room's own floor. With `yAxis` down the drawing is the building's mirror image, and the face
 *   is turned back to how it is seen.
 * - its height: the room's stated `height`, else its storey's clear height less its floor offset.
 *   A sloped roof over it is not followed.
 * - each door, window and opening in the walls the face lies on, clipped to the face.
 * - each item in the room whose blocks (`itemSolid`, as the section and the 3D view stand it) come
 *   within `interiorElevationReach` of the face, block by block.
 * - the finishes on it: VEW-78's linings of the room (`roomLinings`), the room's own and each band.
 * - its dimension chains, in the shape the section's are drawn in (VEW-89).
 *
 * SHT-72: `roomFaces` lists every face of a room there is to draw, for a set's interior elevations.
 *
 * On the plan as it will be after the work (CNT-10), opening patterns expanded (LVL-8).
 * Pure: no DOM, no network.
 */
import type { FloorPlan, Room, Wall } from '../types/floorplan'
import type { Dimension, DimensionKind } from './dimensions'
import { floorElevations } from './elevations'
import { floorOf } from './floors'
import { roomLinings, wallOfSide } from './interior'
import { itemKindDefinition } from './itemKinds'
import { itemRoom, itemSolid, roomShapes } from './items'
import { COMPASS_POINTS, bearingOf, compassPoint, planOrientation, type CompassPoint } from './orientation'
import { withPatterns } from './patterns'
import { planInState } from './phases'
import { indexPlan, roomWallIds } from './plan'
import { roomSlab } from './scene3d'
import { roomFloorOffset } from './steps'
import { bearingDirection } from './sunShade'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { wallAxis } from './wall'

/** A door, window or opening in the face, in the face's terms. */
export interface InteriorOpening {
  readonly id: string
  readonly type: 'door' | 'window' | 'opening'
  readonly wall: string
  readonly u0: number
  readonly u1: number
  /** Metres above the room's floor: its sill and its head. */
  readonly bottom: number
  readonly top: number
}

/** One block of an item, seen on the face. */
export interface InteriorBlock {
  readonly u0: number
  readonly u1: number
  readonly bottom: number
  readonly top: number
}

/** An item standing against the face. */
export interface InteriorItem {
  readonly id: string
  readonly kind: string
  /** Its label, else its kind's word. */
  readonly words: string
  /** How far its nearest point stands from the face, in metres. */
  readonly depth: number
  readonly u0: number
  readonly u1: number
  readonly bottom: number
  readonly top: number
  readonly blocks: readonly InteriorBlock[]
}

/** A finish on the face: the room's own on one wall, or a band (CNT-51). */
export interface InteriorFinish {
  readonly finish: string
  readonly band: boolean
  readonly wall: string
  readonly u0: number
  readonly u1: number
  readonly bottom: number
  readonly top: number
}

/** What one end of an elevation's dimension is at. */
export type InteriorEndKind = 'floor' | 'ceiling' | 'corner' | 'sill' | 'head' | 'side' | 'band'

export interface InteriorEnd {
  readonly kind: InteriorEndKind
  /** The room's id for the floor, ceiling and corners; the opening's for its sides, sill and head; the finish for a band. */
  readonly id: string
}

export interface InteriorDimension extends Dimension {
  readonly ends: readonly [InteriorEnd, InteriorEnd]
}

/** A chain: `detail` and `height` up the face's left side, `openings` and `width` under it. */
export interface InteriorChain {
  readonly kind: 'detail' | 'height' | 'openings' | 'width'
  readonly axis: 'vertical' | 'horizontal'
  readonly dimensions: readonly InteriorDimension[]
}

export interface InteriorElevation {
  readonly room: string
  readonly name: string
  readonly floor: string
  /** What was asked: a compass point or a wall id. */
  readonly asked: string
  /** The way the face looks out of the room, as the compass reads it (north the top of the drawing when the plan states none). */
  readonly faces: CompassPoint
  readonly northStated: boolean
  /** The walls the face lies on, left to right. */
  readonly walls: readonly string[]
  /** On the plan: the face's left and right ends as seen from inside. */
  readonly left: Vec2
  readonly right: Vec2
  readonly width: number
  readonly height: number
  readonly heightStated: boolean
  readonly openings: readonly InteriorOpening[]
  readonly items: readonly InteriorItem[]
  readonly finishes: readonly InteriorFinish[]
  readonly chains: readonly InteriorChain[]
}

/** Why there is no elevation: no room shape to stand in, a wall not the room's, or no face that way. */
export interface InteriorRefusal {
  readonly refused: 'no-shape' | 'not-the-rooms' | 'no-face'
  readonly room: string
  /** The faces the room has: each way it looks out, and each wall it lies on. */
  readonly faces: readonly { readonly faces: CompassPoint; readonly walls: readonly string[] }[]
}

interface Side {
  readonly a: Vec2
  readonly b: Vec2
  readonly length: number
  /** Unit normal out of the room. */
  readonly out: Vec2
  readonly wall: Wall | null
}

const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y

/** The room's outline's sides, the room on the left of each. */
function sidesOf(polygon: readonly Vec2[], walls: readonly Wall[]): Side[] {
  const ring = signedArea(polygon) >= 0 ? [...polygon] : [...polygon].reverse()
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (!(length > tolerance('noLength'))) return []
    return [{ a, b, length, out: { x: (b.y - a.y) / length, y: -(b.x - a.x) / length }, wall: wallOfSide(a, b, walls) }]
  })
}

/** The north bearings are read by: the plan's, else the top of the drawing. */
function northOf(plan: Pick<FloorPlan, 'north' | 'yAxis'>): number {
  const o = planOrientation(plan)
  return o.north ?? (o.yAxis === 'down' ? 180 : 0)
}

const facing = (plan: FloorPlan, out: Vec2): CompassPoint => compassPoint(bearingOf(out, planOrientation(plan), northOf(plan)) ?? 0)

/** The room's faces, by the way each looks out, with the walls each lies on, for a refusal. */
function facesOf(plan: FloorPlan, sides: readonly Side[]): InteriorRefusal['faces'] {
  const by = new Map<CompassPoint, Set<string>>()
  for (const side of sides) {
    const way = facing(plan, side.out)
    const walls = by.get(way) ?? new Set<string>()
    if (side.wall !== null) walls.add(side.wall.id)
    by.set(way, walls)
  }
  return COMPASS_POINTS.filter((p) => by.has(p)).map((p) => ({ faces: p, walls: [...by.get(p)!] }))
}

interface Point {
  readonly at: number
  readonly end: InteriorEnd
}

const RANK: Record<InteriorEndKind, number> = { floor: 4, ceiling: 4, corner: 4, sill: 3, head: 3, side: 3, band: 2 }

/** The points in order, those closer than `chainSliver` made one, the better end kept. */
function merged(points: readonly Point[]): Point[] {
  const near = tolerance('chainSliver')
  const out: Point[] = []
  for (const p of [...points].sort((a, b) => a.at - b.at || RANK[b.end.kind] - RANK[a.end.kind])) {
    const last = out[out.length - 1]
    if (last !== undefined && p.at - last.at < near) {
      if (RANK[p.end.kind] > RANK[last.end.kind]) out[out.length - 1] = { at: last.at, end: p.end }
      continue
    }
    out.push(p)
  }
  return out
}

function chainOf(kind: InteriorChain['kind'], axis: InteriorChain['axis'], points: readonly Point[], measure: DimensionKind): InteriorChain {
  const at = (v: number): Vec2 => (axis === 'vertical' ? { x: 0, y: v } : { x: v, y: 0 })
  const normal: Vec2 = axis === 'vertical' ? { x: -1, y: 0 } : { x: 0, y: -1 }
  const dimensions: InteriorDimension[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const from = at(a.at)
    const to = at(b.at)
    dimensions.push({
      id: `elevation-${kind}-${i - 1}`,
      kind: measure,
      from,
      to,
      value: b.at - a.at,
      normal,
      offset: 0,
      labelAt: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
      measuredTo: ['face', 'face'],
      side: axis === 'vertical' ? 'left' : 'bottom',
      ends: [a.end, b.end]
    })
  }
  return { kind, axis, dimensions }
}

/**
 * The interior elevation of `roomId`'s wall that looks `wall` (a compass point, by the plan's north,
 * else the top of the drawing) or lies on the wall of that id, or why there is none.
 */
export function roomElevation(stated: FloorPlan, roomId: string, wall: string): InteriorElevation | InteriorRefusal {
  const plan = withPatterns(planInState(stated, 'after'))
  const index = indexPlan(plan)
  const room = plan.rooms.find((r) => r.id === roomId)
  const slab = room === undefined ? null : roomSlab(room, index)
  if (room === undefined || slab === null) return { refused: 'no-shape', room: roomId, faces: [] }
  const roomWalls = roomWallIds(room)
    .map((id) => index.wallsById.get(id))
    .filter((w): w is Wall => w !== undefined && w.virtual !== true)
  const sides = sidesOf(slab.polygon, roomWalls)
  const refusal = (refused: InteriorRefusal['refused']): InteriorRefusal => ({ refused, room: room.id, faces: facesOf(plan, sides) })

  // The side the face is taken from: the longest that looks within 45° of the way asked, or on the wall named.
  let chosen: readonly Side[]
  if ((COMPASS_POINTS as readonly string[]).includes(wall)) {
    const way = bearingDirection(plan, COMPASS_POINTS.indexOf(wall as CompassPoint) * 45)
    chosen = sides.filter((s) => dot(s.out, way) > Math.SQRT1_2 + tolerance('writtenParallel'))
  } else {
    if (!roomWalls.some((w) => w.id === wall)) return refusal('not-the-rooms')
    chosen = sides.filter((s) => s.wall?.id === wall)
  }
  const longest = chosen.reduce<Side | null>((best, s) => (best === null || s.length > best.length ? s : best), null)
  if (longest === null) return refusal('no-face')
  const out = longest.out
  const line = dot(out, longest.a)
  const reach = tolerance('liningOnFace')
  const onFace = sides.filter((s) => 1 - dot(s.out, out) < tolerance('writtenParallel') && Math.abs(dot(s.a, out) - line) <= reach && Math.abs(dot(s.b, out) - line) <= reach)

  // Seen from inside, looking out: the right hand is the way out turned a quarter clockwise; on a mirrored drawing, the other way.
  const mirror = planOrientation(plan).yAxis === 'down' ? -1 : 1
  const rightward = { x: out.y * mirror, y: -out.x * mirror }
  const ends = onFace.flatMap((s) => [s.a, s.b])
  const across = ends.map((p) => dot(p, rightward))
  const u0 = Math.min(...across)
  const width = Math.max(...across) - u0
  const u = (p: Vec2): number => dot(p, rightward) - u0
  const pointAt = (value: number): Vec2 => ends[across.indexOf(value)]!
  const left = pointAt(Math.min(...across))
  const right = pointAt(Math.max(...across))

  const offset = roomFloorOffset(room)
  const own = room.height !== undefined && Number.isFinite(room.height) && room.height > 0
  const storey = floorElevations(plan).floors.get(floorOf(room))?.clearHeight ?? 0
  const height = own ? room.height! : Math.max(0, storey - offset)
  const clipU = (a: number, b: number): [number, number] => [Math.max(0, Math.min(a, b)), Math.min(width, Math.max(a, b))]
  const clipZ = (a: number, b: number): [number, number] => [Math.max(0, a), Math.min(height, b)]

  const faceWalls: Wall[] = []
  for (const s of [...onFace].sort((p, q) => Math.min(u(p.a), u(p.b)) - Math.min(u(q.a), u(q.b)))) {
    if (s.wall !== null && !faceWalls.includes(s.wall)) faceWalls.push(s.wall)
  }
  const wallIds = new Set(faceWalls.map((w) => w.id))

  const openings: InteriorOpening[] = []
  for (const wallOn of faceWalls) {
    const axis = wallAxis(wallOn)
    for (const opening of plan.openings) {
      if (opening.wall !== wallOn.id) continue
      const p0 = { x: axis.start.x + axis.dir.x * opening.offset, y: axis.start.y + axis.dir.y * opening.offset }
      const p1 = { x: p0.x + axis.dir.x * opening.width, y: p0.y + axis.dir.y * opening.width }
      const [a, b] = clipU(u(p0), u(p1))
      const [bottom, top] = clipZ(opening.sill - offset, opening.sill + opening.height - offset)
      if (b - a > tolerance('noLength') && top > bottom) openings.push({ id: opening.id, type: opening.type, wall: wallOn.id, u0: a, u1: b, bottom, top })
    }
  }
  openings.sort((p, q) => p.u0 - q.u0)

  // Items in the room near the face, farthest first, so a nearer one is drawn over it.
  const shapes = roomShapes(index)
  const items: InteriorItem[] = []
  for (const item of plan.items ?? []) {
    if (floorOf(item) !== floorOf(room) || itemRoom(item, shapes)?.id !== room.id) continue
    const solid = itemSolid(item)
    const points = solid.flatMap((block) => block.outline)
    if (points.length === 0) continue
    const depth = Math.max(0, Math.min(...points.map((p) => line - dot(p, out))))
    if (depth > tolerance('interiorElevationReach')) continue
    const blocks = solid.flatMap((block) => {
      const us = block.outline.map(u)
      const [a, b] = clipU(Math.min(...us), Math.max(...us))
      const [bottom, top] = clipZ(block.bottom, block.top)
      return b > a && top > bottom ? [{ u0: a, u1: b, bottom, top }] : []
    })
    if (blocks.length === 0) continue
    items.push({
      id: item.id,
      kind: item.kind,
      words: item.label ?? itemKindDefinition(item.kind)?.word ?? item.kind,
      depth,
      u0: Math.min(...blocks.map((b) => b.u0)),
      u1: Math.max(...blocks.map((b) => b.u1)),
      bottom: Math.min(...blocks.map((b) => b.bottom)),
      top: Math.max(...blocks.map((b) => b.top)),
      blocks
    })
  }
  items.sort((p, q) => q.depth - p.depth || p.u0 - q.u0)

  // The room's finishes on the face's walls, from the linings the 3D view draws.
  const drawn = new Set(plan.walls.map((w) => w.id))
  const finishes: InteriorFinish[] = roomLinings(room as Room, slab, index, drawn, height).flatMap((lining) => {
    if (!wallIds.has(lining.wall)) return []
    if (Math.abs(dot(lining.from, out) - line) > reach || Math.abs(dot(lining.to, out) - line) > reach) return []
    const [a, b] = clipU(u(lining.from), u(lining.to))
    const [bottom, top] = clipZ(lining.bottom - offset, lining.top - offset)
    return b - a > tolerance('noLength') && top > bottom ? [{ finish: lining.finish, band: lining.band, wall: lining.wall, u0: a, u1: b, bottom, top }] : []
  })

  // The chains: up the left side, the floor, each sill and head, each band's edges and the ceiling,
  // then the whole height; under it, the corners and each opening's sides, then the whole width.
  const chains: InteriorChain[] = []
  if (width > tolerance('noLength') && height > tolerance('noLength')) {
    const floor: Point = { at: 0, end: { kind: 'floor', id: room.id } }
    const ceiling: Point = { at: height, end: { kind: 'ceiling', id: room.id } }
    const within = (p: Point): boolean => p.at > 0 && p.at < height
    const detail = merged([
      floor,
      ceiling,
      ...openings.flatMap((o) => [{ at: o.bottom, end: { kind: 'sill' as const, id: o.id } }, { at: o.top, end: { kind: 'head' as const, id: o.id } }]).filter(within),
      ...finishes.filter((f) => f.band).flatMap((f) => [{ at: f.bottom, end: { kind: 'band' as const, id: f.finish } }, { at: f.top, end: { kind: 'band' as const, id: f.finish } }]).filter(within)
    ])
    if (detail.length > 2) chains.push(chainOf('detail', 'vertical', detail, 'opening'))
    chains.push(chainOf('height', 'vertical', [floor, ceiling], 'overall'))
    const leftEnd: Point = { at: 0, end: { kind: 'corner', id: room.id } }
    const rightEnd: Point = { at: width, end: { kind: 'corner', id: room.id } }
    const sidesAlong = merged([
      leftEnd,
      rightEnd,
      ...openings.flatMap((o) => [{ at: o.u0, end: { kind: 'side' as const, id: o.id } }, { at: o.u1, end: { kind: 'side' as const, id: o.id } }])
    ])
    if (sidesAlong.length > 2) chains.push(chainOf('openings', 'horizontal', sidesAlong, 'opening'))
    chains.push(chainOf('width', 'horizontal', [leftEnd, rightEnd], 'overall'))
  }

  return {
    room: room.id,
    name: room.name,
    floor: floorOf(room),
    asked: wall,
    faces: facing(plan, out),
    northStated: planOrientation(plan).north !== null,
    walls: faceWalls.map((w) => w.id),
    left,
    right,
    width,
    height,
    heightStated: own,
    openings,
    items,
    finishes,
    chains
  }
}

/** SHT-72: one wall face of a room, as a set of interior elevations draws each. */
export interface RoomFace {
  /** The way the face looks out of the room, as the compass reads it. */
  readonly faces: CompassPoint
  /** The wall to ask `roomElevation` for: the one under the face's longest side. */
  readonly wall: string
  /** The way out of the room through the face, a unit direction on the plan. */
  readonly out: Vec2
}

/**
 * SHT-72: every wall face of `roomId` there is to draw from inside, one a line of walls: the
 * sides of its outline on a solid wall, those on one line taken as one face, as `roomElevation`
 * takes them. A side on a virtual wall or on no wall (a room open to the next) is no face. In
 * the compass's order from north, clockwise; none when the room has no shape.
 */
export function roomFaces(stated: FloorPlan, roomId: string): RoomFace[] {
  const plan = withPatterns(planInState(stated, 'after'))
  const index = indexPlan(plan)
  const room = plan.rooms.find((r) => r.id === roomId)
  const slab = room === undefined ? null : roomSlab(room, index)
  if (room === undefined || slab === null) return []
  const roomWalls = roomWallIds(room)
    .map((id) => index.wallsById.get(id))
    .filter((w): w is Wall => w !== undefined && w.virtual !== true)
  const reach = tolerance('liningOnFace')
  const lines: Side[][] = []
  for (const side of sidesOf(slab.polygon, roomWalls)) {
    if (side.wall === null) continue
    const line = lines.find((group) => 1 - dot(group[0]!.out, side.out) < tolerance('writtenParallel') && Math.abs(dot(side.a, side.out) - dot(group[0]!.a, side.out)) <= reach)
    if (line === undefined) lines.push([side])
    else line.push(side)
  }
  const faces = lines.map((group) => {
    const longest = group.reduce((best, s) => (s.length > best.length ? s : best))
    return { faces: facing(plan, longest.out), wall: longest.wall!.id, out: longest.out }
  })
  return faces
    .map((face, i) => ({ face, i }))
    .sort((p, q) => COMPASS_POINTS.indexOf(p.face.faces) - COMPASS_POINTS.indexOf(q.face.faces) || p.i - q.i)
    .map(({ face }) => face)
}

/** Whether `roomElevation` refused. */
export function isInteriorRefusal(value: InteriorElevation | InteriorRefusal): value is InteriorRefusal {
  return 'refused' in value
}
