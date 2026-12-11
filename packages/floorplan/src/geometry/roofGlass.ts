/**
 * MOD-5: the glazing of a window whose top follows the roof (`toRoof`), drawn exactly in 3D. Its
 * glass is the window's own shape (`openingShape`) drawn in by the width of the frame's face, and
 * its frame is one mitred prism along each edge of that shape, so the glass and the frame fill the
 * shape with no gap between them: on a gable at any pitch, at its apex too. Where an apex is so
 * sharp that a mitre would run out far past the shape, the mitre is cut short square and the corner
 * is capped, still without a gap.
 *
 * The earlier way, `underHead` (`roofOpenings.ts`), lowers boxes in strips no wider than
 * `roofGlazingStep`; the drawings keep reading those strips, and so do the colliders. This is for
 * the 3D view and the files drawn from it, as `SceneOpening.shaped`.
 *
 * Everything here is in the wall's own elevation: `u` along the wall from its start, `z` up from
 * the floor, and across the wall for the depth of each piece. Pure, and never throws.
 */
import type { Opening, Wall } from '../types/floorplan'
import type { Vec2 } from './vec2'
import type { PartPoint, PartSolid } from './facadeParts'
import type { HeadPoint } from './roofOpenings'
import { openingShape } from './roofOpenings'
import { limit, tolerance } from './tolerances'
import { openingSpan } from './wall'
import type { OpeningSetAt } from './openingSet'

/** A mitre longer than this many times the frame's face is cut short and capped. */
const MITRE_LIMIT = 3

/** One piece of the glazing in the wall's elevation: a convex polygon, counter-clockwise (`x` is `u`, `y` is `z`), with its depth across the wall. */
export interface GlazingPiece {
  readonly part: 'frame' | 'glass'
  readonly polygon: readonly Vec2[]
  readonly across: readonly [number, number]
}

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x

/** The signed area of a polygon: positive when counter-clockwise. */
export function polygonSignedArea(ring: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!]
    sum += cross(a, b)
  }
  return sum / 2
}

/** A ring without a point that repeats its neighbour. */
function distinct(ring: readonly Vec2[]): Vec2[] {
  const room = tolerance('noLength')
  const out: Vec2[] = []
  for (const p of ring) {
    const last = out[out.length - 1]
    if (last === undefined || Math.hypot(p.x - last.x, p.y - last.y) > room) out.push(p)
  }
  while (out.length > 1 && Math.hypot(out[0]!.x - out[out.length - 1]!.x, out[0]!.y - out[out.length - 1]!.y) <= room) out.pop()
  return out
}

/** Whether a counter-clockwise ring turns left at every corner. */
function isConvex(ring: readonly Vec2[]): boolean {
  const room = tolerance('noArea')
  for (let i = 0; i < ring.length; i++) {
    const [a, b, c] = [ring[i]!, ring[(i + 1) % ring.length]!, ring[(i + 2) % ring.length]!]
    if (cross(sub(b, a), sub(c, b)) < -room) return false
  }
  return true
}

/** A counter-clockwise ring cut into triangles by clipping its ears; the ring itself when it is convex. */
export function convexPieces(ring: readonly Vec2[]): Vec2[][] {
  if (ring.length < 3) return []
  if (isConvex(ring)) return [[...ring]]
  const left = [...ring]
  const out: Vec2[][] = []
  const room = tolerance('noArea')
  let guard = left.length * left.length
  while (left.length > 3 && guard-- > 0) {
    let clipped = false
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length]!, left[i]!, left[(i + 1) % left.length]!]
      if (!(cross(sub(b, a), sub(c, b)) > room)) continue
      const holds = left.some((p) => p !== a && p !== b && p !== c && cross(sub(b, a), sub(p, a)) >= 0 && cross(sub(c, b), sub(p, b)) >= 0 && cross(sub(a, c), sub(p, c)) >= 0)
      if (holds) continue
      out.push([a, b, c])
      left.splice(i, 1)
      clipped = true
      break
    }
    if (!clipped) break
  }
  if (left.length === 3 && Math.abs(polygonSignedArea(left)) > room) out.push(left)
  return out
}

/**
 * The glazing of a window that follows the roof: the frame's mitred pieces round its shape, then
 * the glass inside them (a window with a concave shape has several, each convex).
 */
export function roofGlazing(opening: Opening, wall: Wall, head: readonly HeadPoint[], setAt: OpeningSetAt | null = null): GlazingPiece[] {
  if (opening.type !== 'window' || head.length === 0 || wall.virtual === true || !(wall.thickness > 0)) return []
  const whole = distinct(openingShape(opening, head))
  if (whole.length < 3) return []
  // `openingShape` winds clockwise, as a hole in a wall is wound.
  const shape = polygonSignedArea(whole) < 0 ? [...whole].reverse() : whole
  const span = openingSpan(opening)
  const face = Math.min(limit('frameFace'), (span.to - span.from) / 4, opening.height / 4)
  const centre = setAt?.centre ?? 0
  const depth = Math.min(limit('frameDepth'), wall.thickness)
  const glass = Math.min(limit('glassThickness'), wall.thickness)
  const frameAcross: [number, number] = [centre - depth / 2, centre + depth / 2]
  const glassAcross: [number, number] = [centre - glass / 2, centre + glass / 2]

  // Each corner of the shape and where the frame's inner edge turns at it: one point (a mitre), or two (cut short at a sharp one).
  const n = shape.length
  const normals = shape.map((a, i) => {
    const d = sub(shape[(i + 1) % n]!, a)
    const length = Math.hypot(d.x, d.y)
    return { x: -d.y / length, y: d.x / length }
  })
  // Each corner of the shape: its mitre point on the frame's inner edge, and where the glass's corner is. At a sharp
  // corner the mitre runs a long way in, so the glass is cut short there (square to the bisector, a face past the
  // mitre) and the tip left over is capped in frame.
  const corners = shape.map((v, i) => {
    const [before, after] = [normals[(i + n - 1) % n]!, normals[i]!]
    const bisector = Math.max(1 + dot(before, after), tolerance('noArea'))
    const m = { x: v.x + ((before.x + after.x) / bisector) * face, y: v.y + ((before.y + after.y) / bisector) * face }
    // A mitre's length over the face is 1 / cos(half the turn): the root of 2 over `bisector`.
    const ratio = Math.sqrt(2 / bisector)
    const sum = { x: before.x + after.x, y: before.y + after.y }
    const reach = Math.hypot(sum.x, sum.y)
    if (!(cross(before, after) > 0 && ratio > MITRE_LIMIT && reach > tolerance('noLength'))) return { v, m, enters: m, leaves: m, capped: false }
    const b = { x: sum.x / reach, y: sum.y / reach }
    const q = { x: -b.y, y: b.x }
    const cut = (ratio + 1) * face
    // Where the cut meets the line `face` in from the corner's edge along this normal.
    const meet = (normal: Vec2): Vec2 => {
      const t = (face - cut * dot(b, normal)) / dot(q, normal)
      return { x: v.x + b.x * cut + q.x * t, y: v.y + b.y * cut + q.y * t }
    }
    return { v, m, enters: meet(before), leaves: meet(after), capped: true }
  })

  const pieces: GlazingPiece[] = []
  const frame = (polygon: Vec2[]): void => {
    if (Math.abs(polygonSignedArea(polygon)) > tolerance('noArea')) pieces.push({ part: 'frame', polygon: polygonSignedArea(polygon) < 0 ? [...polygon].reverse() : polygon, across: frameAcross })
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    frame([shape[i]!, shape[j]!, corners[j]!.m, corners[i]!.m])
    const c = corners[i]!
    if (c.capped) frame([c.enters, c.m, c.leaves])
  }
  const inner = distinct(corners.flatMap((c) => (c.capped ? [c.enters, c.leaves] : [c.enters])))
  if (inner.length >= 3 && polygonSignedArea(inner) > tolerance('noArea')) {
    for (const polygon of convexPieces(inner)) pieces.push({ part: 'glass', polygon, across: glassAcross })
  }
  return pieces
}

/**
 * A piece as a convex solid: its polygon drawn at each of its two depths across the wall, joined by
 * a face along each edge. `place` puts a point of the wall's elevation (`u` along, `across`, `z` up)
 * in the model; the faces are wound counter-clockwise seen from outside, whatever way that turns.
 */
export function glazingSolid(piece: GlazingPiece, place: (u: number, across: number, z: number) => PartPoint): PartSolid {
  const [a0, a1] = piece.across
  const ring = (across: number): PartPoint[] => piece.polygon.map((p) => place(p.x, across, p.y))
  const [front, back] = [ring(a0), ring(a1)]
  const faces: PartPoint[][] = [front, back]
  const m = piece.polygon.length
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m
    faces.push([front[i]!, front[j]!, back[j]!, back[i]!])
  }
  const all = [...front, ...back]
  const mid = { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all.reduce((s, p) => s + p.y, 0) / all.length, z: all.reduce((s, p) => s + p.z, 0) / all.length }
  return faces.map((face) => {
    const [p, q, r] = [face[0]!, face[1]!, face[2]!]
    const u = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }
    const v = { x: r.x - p.x, y: r.y - p.y, z: r.z - p.z }
    const normal = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x }
    const out = normal.x * (p.x - mid.x) + normal.y * (p.y - mid.y) + normal.z * (p.z - mid.z)
    return out < 0 ? [...face].reverse() : face
  })
}
