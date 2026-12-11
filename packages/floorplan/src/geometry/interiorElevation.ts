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
 * - SHT-93: its outline (`outline`, `topLine`), the face as it stands under the room's real ceiling:
 *   over each point along it, its top is the lowest of the room's stated ceiling (its `height`, or
 *   the sloping ceiling it states, C36), the underside of the roof over that point of the face (the
 *   roof the sections cut, its dormers raising it, `undersideAlong`), and the top of the wall the
 *   point lies on (its own height, or its sloping top; a wall that rises to the roof has the roof
 *   for its top). An eaves wall's face is a rectangle to the roof at its inner face, a gable's a
 *   pentagon along the slopes, a face under a lean-to slopes, one under a flat ceiling is flat.
 *   Under a roof and with no stated height, the roof's top, not the storey's, is the most it can
 *   be, as the headroom reads it. `height` is the outline's highest point.
 * - SHT-93: the glass of each stretch of the face on a glazed wall (`glass`), cut to the outline,
 *   with its mullions and transoms at its type's spacing, as a facade draws them (`curtainGrid`).
 * - each door, window and opening in the walls the face lies on, clipped to the face.
 * - each item in the room whose blocks (`itemSolid`, as the section and the 3D view stand it) come
 *   within `interiorElevationReach` of the face, block by block.
 * - the finishes on it: VEW-78's linings of the room (`roomLinings`), the room's own and each band.
 * - its dimension chains, in the shape the section's are drawn in (VEW-89). SHT-93: the height
 *   chain stands at the face's low end; where the outline rises, a second (`peak`) at its highest
 *   point; both from the floor.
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
import { outdoorRoofed } from './outdoor'
import { withPatterns } from './patterns'
import { planInState } from './phases'
import { indexPlan, roomWallIds } from './plan'
import { roomSlab } from './scene3d'
import { roomFloorOffset } from './steps'
import { bearingDirection } from './sunShade'
import { tolerance } from './tolerances'
import { roomCeilingPlane } from './ceilingSlope'
import { curtainGrid, curtainWallOf, type CurtainMember } from './curtainWall'
import { hasSlopingTop, planeAt, risesToRoof, roofOverRoom, undersideAlong } from './roofs'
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

/**
 * A chain: `detail` and `height` up the face's low end (its left side when both ends stand as
 * high), `openings` and `width` under it; SHT-93: `peak` from the floor to the outline's highest
 * point, where it rises above the low end.
 */
export interface InteriorChain {
  readonly kind: 'detail' | 'height' | 'peak' | 'openings' | 'width'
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
  /** SHT-93: the outline's highest point. */
  readonly height: number
  readonly heightStated: boolean
  /**
   * SHT-93: the face's outline in its own terms (`x` is `u`, `y` the height over the room's
   * floor), counter-clockwise from the floor's left end: (0, 0), (width, 0), then its top from
   * right to left. Four points, the rectangle `width` by `height`, under a flat ceiling.
   */
  readonly outline: readonly Vec2[]
  /** SHT-93: the outline's top, left to right; two points at one `u` where it steps. */
  readonly topLine: readonly Vec2[]
  /** SHT-93: the glass of the stretches on a glazed wall. */
  readonly glass: readonly InteriorGlass[]
  readonly openings: readonly InteriorOpening[]
  readonly items: readonly InteriorItem[]
  readonly finishes: readonly InteriorFinish[]
  readonly chains: readonly InteriorChain[]
}

/** SHT-93: a glazed wall's glass on the face, cut to its outline, with its members. */
export interface InteriorGlass {
  readonly wall: string
  readonly u0: number
  readonly u1: number
  /** The glass's outline in the face's terms, as the face's outline is given. */
  readonly outline: readonly Vec2[]
  /** Its upright members by `u`, and its cross members by height, each over the glass. */
  readonly mullions: readonly CurtainMember[]
  readonly transoms: readonly CurtainMember[]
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

/** A chain along `points`; a vertical one stands at `u` along the face, its figures on the side `toward` (-1 left, 1 right). */
function chainOf(kind: InteriorChain['kind'], axis: InteriorChain['axis'], points: readonly Point[], measure: DimensionKind, u = 0, toward: -1 | 1 = -1): InteriorChain {
  const at = (v: number): Vec2 => (axis === 'vertical' ? { x: u, y: v } : { x: v, y: 0 })
  const normal: Vec2 = axis === 'vertical' ? { x: toward, y: 0 } : { x: 0, y: -1 }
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
      side: axis === 'vertical' ? (toward === 1 ? 'right' : 'left') : 'bottom',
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
  const topLine = faceTop(plan, room, onFace, { rightward, out, u0, line, width }, own, Math.max(0, storey - offset), offset)
  const height = Math.max(...topLine.map((p) => p.y))
  const outline = outlineOf(topLine, width)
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

  // SHT-93: a glazed wall's stretch of the face is glass, cut to the outline, in its members.
  const glass: InteriorGlass[] = []
  for (const wallOn of faceWalls) {
    const spacing = curtainWallOf(plan, wallOn)
    if (spacing === null) continue
    const along = onFace.filter((s) => s.wall === wallOn).flatMap((s) => [u(s.a), u(s.b)])
    const [a, b] = clipU(Math.min(...along), Math.max(...along))
    if (!(b - a > tolerance('noLength'))) continue
    const pieces = underFace(topLine, a, b, 0, height) ?? [[{ x: a, y: 0 }, { x: b, y: 0 }, { x: b, y: height }, { x: a, y: height }]]
    for (const piece of pieces) {
      const grid = curtainGrid({ u0: a, u1: b, bottom: 0, top: height, outline: piece.map((p): [number, number] => [p.x, p.y]) }, spacing)
      glass.push({ wall: wallOn.id, u0: a, u1: b, outline: piece, mullions: grid.mullions, transoms: grid.transoms })
    }
  }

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

  // The chains: up the face's low end (SHT-93; its left when both stand as high), the floor, each
  // sill and head, each band's edges and the ceiling there, then the whole height there; where the
  // outline rises, the floor to its highest point; under it, the corners and each opening's sides,
  // then the whole width.
  const chains: InteriorChain[] = []
  if (width > tolerance('noLength') && height > tolerance('noLength')) {
    const leftTop = topLine[0]!.y
    const rightTop = topLine[topLine.length - 1]!.y
    const lowRight = rightTop < leftTop - tolerance('chainSliver')
    const low = lowRight ? rightTop : leftTop
    const lowU = lowRight ? width : 0
    const toward = lowRight ? 1 : -1
    const floor: Point = { at: 0, end: { kind: 'floor', id: room.id } }
    const ceiling: Point = { at: low, end: { kind: 'ceiling', id: room.id } }
    const within = (p: Point): boolean => p.at > 0 && p.at < low
    if (low > tolerance('noLength')) {
      const detail = merged([
        floor,
        ceiling,
        ...openings.flatMap((o) => [{ at: o.bottom, end: { kind: 'sill' as const, id: o.id } }, { at: o.top, end: { kind: 'head' as const, id: o.id } }]).filter(within),
        ...finishes.filter((f) => f.band).flatMap((f) => [{ at: f.bottom, end: { kind: 'band' as const, id: f.finish } }, { at: f.top, end: { kind: 'band' as const, id: f.finish } }]).filter(within)
      ])
      if (detail.length > 2) chains.push(chainOf('detail', 'vertical', detail, 'opening', lowU, toward))
      chains.push(chainOf('height', 'vertical', [floor, ceiling], 'overall', lowU, toward))
    }
    if (height - low > tolerance('chainSliver')) {
      const at = peakAt(topLine, height)
      const side = at >= width - tolerance('noLength') ? 1 : -1
      chains.push(chainOf('peak', 'vertical', [floor, { at: height, end: { kind: 'ceiling', id: room.id } }], 'overall', at, side))
    }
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
    outline,
    topLine,
    glass,
    openings,
    items,
    finishes,
    chains
  }
}

/** The face's line on the plan: `u` along it to the right, from `u0`, on the line `line` metres out. */
interface FaceLine {
  readonly rightward: Vec2
  readonly out: Vec2
  readonly u0: number
  readonly line: number
  readonly width: number
}

/** A bound on the face's top: `a + b·u` over `from` to `to` along it. */
interface Bound {
  readonly from: number
  readonly to: number
  readonly a: number
  readonly b: number
}

/** Two lengths or heights closer than this are one; a point this near the line through its neighbours is on it. */
const SAME = tolerance('lengthEqual')

/**
 * SHT-93: the face's top, left to right, over the room's floor: over each point the lowest of the
 * room's stated ceiling (its height, or its sloping ceiling), the roof's underside over that point
 * of the face, and the top of the wall the point lies on. Only the points where it turns, and two
 * at one `u` where it steps (a dormer's side, two walls of different heights).
 */
function faceTop(plan: FloorPlan, room: Room, onFace: readonly Side[], face: FaceLine, own: boolean, storey: number, offset: number): Vec2[] {
  const { rightward, out, u0, line, width } = face
  const at = (u: number): Vec2 => ({ x: rightward.x * (u + u0) + out.x * line, y: rightward.y * (u + u0) + out.y * line })
  const along = (plane: { readonly gx: number; readonly gy: number }): number => plane.gx * rightward.x + plane.gy * rightward.y
  // As the section reads a room: open to the sky, nothing over it; a sloped roof only, as a flat one stands at the storey's top.
  const open = room.void === true || outdoorRoofed(room) === false
  const over = open ? null : roofOverRoom(plan, room)
  const roof = over !== null && (over.planes.length > 0 || over.dormers.length > 0) ? over : null
  const slope = open ? null : roomCeilingPlane(room)
  const cap = own ? room.height! : roof !== null ? roof.top - offset : slope !== null ? Number.POSITIVE_INFINITY : storey
  const bounds: Bound[] = []
  if (Number.isFinite(cap)) bounds.push({ from: 0, to: width, a: cap, b: 0 })
  if (slope !== null) bounds.push({ from: 0, to: width, a: planeAt(slope, at(0)), b: along(slope) })
  if (roof !== null) {
    for (const piece of undersideAlong(roof, at(0), at(width))) bounds.push({ from: piece.from, to: piece.to, a: planeAt(piece.plane, at(0)) - offset, b: along(piece.plane) })
  }
  for (const side of onFace) {
    const wall = side.wall
    if (wall === null || wall.through !== undefined || (roof !== null && risesToRoof(plan, wall))) continue
    const ua = dot(side.a, rightward) - u0
    const ub = dot(side.b, rightward) - u0
    const topOf = (p: Vec2): number => {
      if (!hasSlopingTop(wall)) return wall.height - offset
      const axis = wallAxis(wall)
      const t = axis.length > 0 ? ((p.x - axis.start.x) * axis.dir.x + (p.y - axis.start.y) * axis.dir.y) / axis.length : 0
      return wall.height + (wall.heightEnd! - wall.height) * Math.max(0, Math.min(1, t)) - offset
    }
    const za = topOf(side.a)
    const zb = topOf(side.b)
    const b = Math.abs(ub - ua) > tolerance('noLength') ? (zb - za) / (ub - ua) : 0
    bounds.push({ from: Math.max(0, Math.min(ua, ub)), to: Math.min(width, Math.max(ua, ub)), a: za - b * ua, b })
  }
  const slack = tolerance('noLength')
  const breaks = [...new Set([0, width, ...bounds.flatMap((bound) => [bound.from, bound.to]).filter((u) => u > 0 && u < width)])].sort((p, q) => p - q)
  const points: Vec2[] = []
  for (let i = 0; i + 1 < breaks.length; i++) {
    const x0 = breaks[i]!
    const x1 = breaks[i + 1]!
    if (!(x1 - x0 > slack)) continue
    const active = bounds.filter((bound) => bound.from <= x0 + slack && bound.to >= x1 - slack)
    const z = (u: number): number => (active.length === 0 ? 0 : Math.max(0, Math.min(...active.map((bound) => bound.a + bound.b * u))))
    const xs = [x0, x1]
    for (let j = 0; j < active.length; j++) {
      for (let k = j + 1; k < active.length; k++) {
        const db = active[j]!.b - active[k]!.b
        if (Math.abs(db) < tolerance('noSlope')) continue
        const cross = (active[k]!.a - active[j]!.a) / db
        if (cross > x0 + slack && cross < x1 - slack) xs.push(cross)
      }
    }
    // Where the top meets the floor between two of its points.
    for (const bound of active) {
      if (Math.abs(bound.b) < tolerance('noSlope')) continue
      const ground = -bound.a / bound.b
      if (ground > x0 + slack && ground < x1 - slack) xs.push(ground)
    }
    const run = [...new Set(xs)].sort((p, q) => p - q).map((u) => ({ x: u, y: z(u) }))
    const last = points[points.length - 1]
    if (last !== undefined && Math.abs(last.x - run[0]!.x) <= slack && Math.abs(last.y - run[0]!.y) <= SAME) run.shift()
    points.push(...run)
  }
  return turnsOf(points)
}

/** The points where a line turns: one on the straight line between its neighbours is left out. */
function turnsOf(points: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last !== undefined && Math.abs(last.x - p.x) <= SAME && Math.abs(last.y - p.y) <= SAME) continue
    const before = out[out.length - 2]
    if (before !== undefined && last !== undefined) {
      const dx = p.x - before.x
      const dy = p.y - before.y
      const length = Math.hypot(dx, dy)
      if (length > 0 && Math.abs((last.x - before.x) * dy - (last.y - before.y) * dx) / length <= SAME) out.pop()
    }
    out.push(p)
  }
  return out
}

/** The face's outline from its top: the floor left to right, then the top right to left. */
function outlineOf(topLine: readonly Vec2[], width: number): Vec2[] {
  return turnsOf([{ x: 0, y: 0 }, { x: width, y: 0 }, ...[...topLine].reverse(), { x: 0, y: 0 }]).slice(0, -1)
}

/** Where along the face its top is highest: the middle of the highest stretch. */
function peakAt(topLine: readonly Vec2[], height: number): number {
  const first = topLine.findIndex((p) => p.y >= height - SAME)
  let last = first
  while (last + 1 < topLine.length && topLine[last + 1]!.y >= height - SAME) last++
  return (topLine[first]!.x + topLine[last]!.x) / 2
}

/** SHT-93: the face's top at `u` along it, the lower of the two where it steps there. */
export function faceTopAt(topLine: readonly Vec2[], u: number): number {
  let found = Number.POSITIVE_INFINITY
  for (let i = 0; i + 1 < topLine.length; i++) {
    const a = topLine[i]!
    const b = topLine[i + 1]!
    if (u < Math.min(a.x, b.x) - SAME || u > Math.max(a.x, b.x) + SAME) continue
    const z = b.x - a.x > SAME ? a.y + ((b.y - a.y) * (u - a.x)) / (b.x - a.x) : Math.min(a.y, b.y)
    found = Math.min(found, z)
  }
  if (Number.isFinite(found)) return found
  return topLine.length === 0 ? 0 : u <= topLine[0]!.x ? topLine[0]!.y : topLine[topLine.length - 1]!.y
}

/** SHT-93: the lowest the face's top stands between `from` and `to` along it. */
export function faceLowest(topLine: readonly Vec2[], from: number, to: number): number {
  const a = Math.min(from, to)
  const b = Math.max(from, to)
  return Math.min(faceTopAt(topLine, a), faceTopAt(topLine, b), ...topLine.filter((p) => p.x > a && p.x < b).map((p) => p.y))
}

/** The top's height just right of `u` (`side` 1) or just left of it (-1): where it steps at `u`, that side's. */
function topBeside(topLine: readonly Vec2[], u: number, side: 1 | -1): number {
  let z = faceTopAt(topLine, u)
  for (let i = 0; i < topLine.length; i++) {
    const next = topLine[i + side]
    if (next !== undefined && Math.abs(topLine[i]!.x - u) <= SAME && (next.x - u) * side > SAME) z = topLine[i]!.y
  }
  return z
}

/**
 * SHT-93: the rectangle from `u0` to `u1` and `bottom` to `top`, cut to the face's outline: null when
 * it lies wholly under the face's top, else the pieces of it under it (none when it lies wholly
 * above), each counter-clockwise from its bottom left, in the face's terms.
 */
export function underFace(topLine: readonly Vec2[], u0: number, u1: number, bottom: number, top: number): Vec2[][] | null {
  const a = Math.min(u0, u1)
  const b = Math.max(u0, u1)
  if (faceLowest(topLine, a, b) >= top - SAME) return null
  // The top over the stretch, a step's two points at one place, from its left end to its right.
  const raw: Vec2[] = [{ x: a, y: topBeside(topLine, a, 1) }, ...topLine.filter((p) => p.x > a + SAME && p.x < b - SAME), { x: b, y: topBeside(topLine, b, -1) }]
  // Cut where it crosses the rectangle's top and its bottom, then held under its top.
  const line: Vec2[] = []
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i]!
    const q = raw[i + 1]
    line.push(p)
    if (q === undefined || q.x - p.x <= SAME) continue
    const crossings = [top, bottom].flatMap((level) => ((p.y - level) * (q.y - level) < 0 ? [p.x + ((level - p.y) / (q.y - p.y)) * (q.x - p.x)] : []))
    for (const x of crossings.sort((m, n) => m - n)) line.push({ x, y: p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x) })
  }
  const pieces: Vec2[][] = []
  let run: Vec2[] = []
  const close = (): void => {
    if (run.length >= 2 && run[run.length - 1]!.x - run[0]!.x > SAME) {
      const piece = turnsOf([{ x: run[0]!.x, y: bottom }, { x: run[run.length - 1]!.x, y: bottom }, ...[...run].reverse(), { x: run[0]!.x, y: bottom }]).slice(0, -1)
      if (piece.length >= 3) pieces.push(piece)
    }
    run = []
  }
  for (const p of line) {
    if (p.y < bottom - SAME) {
      close()
      continue
    }
    run.push({ x: p.x, y: Math.min(top, p.y) })
  }
  close()
  return pieces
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
