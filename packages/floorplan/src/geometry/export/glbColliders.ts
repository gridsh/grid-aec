/**
 * VEW-107: simple collider boxes for a GLB, worked out from a floor's scene: a box for each solid
 * stretch of a wall between its openings, one over and one under an opening where the wall goes
 * on there, one for each item and one for each leaf of a closed door. A doorway is then open
 * between its jambs up to its head, where a mesh collider on the whole model would block it with
 * the closed leaf standing in its hole.
 *
 * A box is a node with no mesh: its translation the box's middle, its rotation a turn about up,
 * its scale the box's size (along its long side, up, across), so a unit cube collider on the node
 * is the box. No mesh, so nothing is drawn over the walls; and no physics extension, as none is
 * among glTF's ratified ones. Pure: the same scene gives the same nodes.
 *
 * Points are in the model's frame (Z up, C4) until they are written, as the meshes are.
 */

import type { Vec2 } from '../vec2'
import type { Scene3D, SceneWall, Vec3, WallBasis, WallElevation } from '../scene3d'
import type { SceneGuard } from '../guardScene'
import { tolerance } from '../tolerances'
import type { GlbFacts } from './glbFacts'
import { turnAboutUp, yUpOf, type GlbDoorMode, type GlbWallMode } from './glbNodes'
import { pieceLabel, wallPieces } from './wallPieces'

/** One collider box: on the plan, the corner it is measured from, the way its length runs, its length and its depth; then its bottom and top. */
export interface ColliderBox {
  /** The part it stands for, its node's name after it. */
  readonly label: string
  readonly middle: Vec3
  /** Its long side's direction on the plan, from +x, in radians. */
  readonly turn: number
  /** Along its long side, up and across, in metres. */
  readonly size: readonly [number, number, number]
  readonly extras: Readonly<Record<string, unknown>>
}

const round9 = (v: number): number => Math.round(v * 1e9) / 1e9 + 0

const minus = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y

/**
 * The box round points on the plan, square to `dir`, from `bottom` to `top`; null when it is
 * thinner than `noLength` any way.
 */
function boxRound(points: readonly Vec2[], dir: Vec2, bottom: number, top: number): Omit<ColliderBox, 'label' | 'extras'> | null {
  const length = Math.hypot(dir.x, dir.y)
  if (points.length === 0 || !(length > 0)) return null
  const along = { x: dir.x / length, y: dir.y / length }
  const across = { x: -along.y, y: along.x }
  const origin = points[0]!
  const us = points.map((p) => dot(minus(p, origin), along))
  const vs = points.map((p) => dot(minus(p, origin), across))
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const none = tolerance('noLength')
  if (u1 - u0 <= none || v1 - v0 <= none || top - bottom <= none) return null
  const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2]
  return {
    middle: { x: origin.x + along.x * um + across.x * vm, y: origin.y + along.y * um + across.y * vm, z: (bottom + top) / 2 },
    turn: Math.atan2(along.y, along.x),
    size: [u1 - u0, top - bottom, v1 - v0]
  }
}

/** The lowest and the highest point of the outline between u = a and u = b; null where it has none. */
function heightsBetween(outline: readonly Vec2[], a: number, b: number): readonly [number, number] | null {
  const ys: number[] = []
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!
    const q = outline[(i + 1) % outline.length]!
    if (p.x >= a && p.x <= b) ys.push(p.y)
    // Where the edge crosses either side of the stretch.
    for (const at of [a, b]) {
      if ((p.x - at) * (q.x - at) < 0) ys.push(p.y + ((q.y - p.y) * (at - p.x)) / (q.x - p.x))
    }
  }
  return ys.length === 0 ? null : [Math.min(...ys), Math.max(...ys)]
}

/** A hole's span along the wall and up it. */
const spanOf = (hole: readonly Vec2[]): { readonly a: number; readonly b: number; readonly low: number; readonly high: number } => ({
  a: Math.min(...hole.map((p) => p.x)),
  b: Math.max(...hole.map((p) => p.x)),
  low: Math.min(...hole.map((p) => p.y)),
  high: Math.max(...hole.map((p) => p.y))
})

/**
 * The boxes of one straight run of wall: its elevation cut at every opening's sides, each stretch
 * the solid bands between the openings over it. A box at an end of the wall reaches as far as the
 * farther of its faces does at that joint, so a corner is closed.
 */
function elevationBoxes(elevation: WallElevation, basis: WallBasis, label: string, extras: Readonly<Record<string, unknown>>): ColliderBox[] {
  const none = tolerance('noLength')
  const xs = elevation.outline.map((p) => p.x)
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
  const holes = elevation.holes.map(spanOf)
  const cuts = [...new Set([lo, hi, ...holes.flatMap((h) => [h.a, h.b])].filter((u) => u >= lo && u <= hi))].sort((p, q) => p - q)
  const startReach = Math.max(0, elevation.ends.start.left, elevation.ends.start.right)
  const endReach = Math.max(0, elevation.ends.end.left, elevation.ends.end.right)
  const half = elevation.thickness / 2
  const plan = (u: number, across: number): Vec2 => ({
    x: basis.origin.x + basis.along.x * u + basis.across.x * across,
    y: basis.origin.y + basis.along.y * u + basis.across.y * across
  })
  const boxes: ColliderBox[] = []
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [a, b] = [cuts[k]!, cuts[k + 1]!]
    if (b - a <= none) continue
    const heights = heightsBetween(elevation.outline, a, b)
    if (heights === null) continue
    const middle = (a + b) / 2
    const over = holes.filter((h) => h.a < middle && h.b > middle).sort((p, q) => p.low - q.low)
    // The solid bands up the stretch: below the first opening, between two, above the last.
    const bands: { from: number; to: number; part: string }[] = []
    let floor = heights[0]
    for (const hole of over) {
      bands.push({ from: floor, to: Math.min(hole.low, heights[1]), part: 'sill' })
      floor = Math.max(floor, hole.high)
    }
    bands.push({ from: floor, to: heights[1], part: over.length === 0 ? 'wall' : 'head' })
    const from = a <= none ? a - startReach : a
    const to = b >= elevation.length - none ? b + endReach : b
    const corners = [plan(from, -half), plan(to, -half), plan(to, half), plan(from, half)]
    for (const band of bands) {
      const box = boxRound(corners, minus(corners[1]!, corners[0]!), basis.origin.z + band.from, basis.origin.z + band.to)
      if (box !== null) boxes.push({ ...box, label, extras: { ...extras, gridPart: band.part, gridFrom: round9(a), gridTo: round9(b) } })
    }
  }
  return boxes
}

function wallBoxes(wall: SceneWall, floor: string, facts: GlbFacts | undefined, walls: GlbWallMode): ColliderBox[] {
  const extras = { gridId: wall.id, gridKind: 'wall', gridFloor: floor }
  // A curved wall's straight pieces are already split at its openings.
  if (wall.pieces !== undefined) return wall.pieces.flatMap((piece) => elevationBoxes(piece.elevation, piece.basis, wall.id, extras))
  const pieces = walls === 'rooms' ? wallPieces(wall, facts?.stretches.get(wall.id) ?? []) : null
  if (pieces === null) return elevationBoxes(wall.elevation, wall.basis, wall.id, extras)
  return pieces.flatMap((piece) => elevationBoxes(piece.elevation, wall.basis, pieceLabel(wall.id, piece), extras))
}

/**
 * MOD-3: the boxes of a guard: one for each stretch of it that stands (a gate leaves a gap), as long
 * as the stretch and as thick as the guard, from where it stands to its height; a guard that rakes
 * up a stair is one box from its lower foot to its higher top, which is what stops a walker.
 */
function guardBoxes(guard: SceneGuard, floor: string): ColliderBox[] {
  const dir = { x: (guard.to.x - guard.from.x) / guard.length, y: (guard.to.y - guard.from.y) / guard.length }
  const at = (s: number): Vec2 => ({ x: guard.from.x + dir.x * s, y: guard.from.y + dir.y * s })
  const half = guard.thickness / 2
  const side = { x: -dir.y * half, y: dir.x * half }
  const bottom = Math.min(guard.level, guard.level + guard.rise)
  const top = Math.max(guard.level, guard.level + guard.rise) + guard.height
  const out: ColliderBox[] = []
  for (const [a, b] of guard.runs) {
    const [p, q] = [at(a), at(b)]
    const corners = [{ x: p.x - side.x, y: p.y - side.y }, { x: q.x - side.x, y: q.y - side.y }, { x: q.x + side.x, y: q.y + side.y }, { x: p.x + side.x, y: p.y + side.y }]
    const box = boxRound(corners, minus(corners[1]!, corners[0]!), bottom, top)
    if (box !== null) out.push({ ...box, label: guard.id, extras: { gridId: guard.id, gridKind: 'guard', gridFloor: floor, gridGuard: guard.kind, gridFrom: round9(a), gridTo: round9(b) } })
  }
  return out
}

/** VEW-107: a floor's collider boxes: its walls', its items' and, with its doors closed, its doors' leaves. */
export function colliderBoxes(scene: Scene3D, ask: { readonly floor: string; readonly facts?: GlbFacts; readonly doors: GlbDoorMode; readonly walls: GlbWallMode }): ColliderBox[] {
  const { floor } = ask
  const boxes = scene.walls.flatMap((wall) => wallBoxes(wall, floor, ask.facts, ask.walls))
  // MOD-3: a railing is no wall of the scene, and every guard stops a walker as the wall did.
  for (const guard of scene.guards ?? []) boxes.push(...guardBoxes(guard, floor))
  for (const item of scene.items ?? []) {
    const points = item.blocks.flatMap((block) => block.outline)
    const [bottom, top] = [Math.min(...item.blocks.map((b) => b.bottom)), Math.max(...item.blocks.map((b) => b.top))]
    // The tightest box square to a side of one of its blocks: a round basin's facets give way to its cabinet's sides.
    const sides = item.blocks.flatMap((block) => block.outline.map((p, k) => minus(block.outline[(k + 1) % block.outline.length]!, p)))
    const tight = sides.map((side) => boxRound(points, side, bottom, top)).reduce<ReturnType<typeof boxRound>>((best, box) => (box !== null && (best === null || box.size[0] * box.size[2] < best.size[0] * best.size[2] - tolerance('noArea')) ? box : best), null)
    if (tight !== null) boxes.push({ ...tight, label: item.id, extras: { gridId: item.id, gridKind: 'item', gridFloor: floor } })
  }
  if (ask.doors === 'closed') {
    for (const opening of scene.openings) {
      if (opening.type !== 'door') continue
      for (const leaf of opening.parts.filter((p) => p.part === 'leaf')) {
        if (leaf.outline.length < 2) continue
        const box = boxRound(leaf.outline, minus(leaf.outline[1]!, leaf.outline[0]!), leaf.bottom, leaf.top)
        if (box !== null) boxes.push({ ...box, label: opening.id, extras: { gridId: opening.id, gridKind: 'door', gridFloor: floor, gridPart: 'leaf' } })
      }
    }
  }
  return boxes
}

/** VEW-107: the boxes as nodes, each named `collider_<part>`: translation, turn and scale in the file's axes, the box in its extras. */
export function colliderNodes(boxes: readonly ColliderBox[], nameOf: (prefix: string, id: string) => string): object[] {
  return boxes.map((box) => {
    const size = box.size.map(round9)
    return {
      name: nameOf('collider', box.label),
      translation: yUpOf({ x: round9(box.middle.x), y: round9(box.middle.y), z: round9(box.middle.z) }),
      rotation: turnAboutUp(box.turn),
      scale: size,
      extras: { gridCollider: 'box', gridSize: size, ...box.extras }
    }
  })
}
