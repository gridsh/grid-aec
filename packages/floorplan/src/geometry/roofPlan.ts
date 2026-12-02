/**
 * VEW-118: the roof plan: every roof of the plan seen from above, as lines of its own kinds, read
 * from the roofs the envelope already lays (`planEnvelope`) and nothing laid here.
 *
 * Each roof is cut into facets, one per plane of its underside. Where two facets on different
 * planes share an edge, the planes meet: level and the roof falling away on both sides, a ridge;
 * sloped and falling away, a hip; the roof rising on both sides (where the higher of two wings
 * stands), a valley; two level planes at different heights, a step. An edge no other facet shares
 * is the roof's edge: along a parapet, a parapet; along the outline of a floor standing higher, an
 * abutment, where the roof meets that floor's walls; level with the plane falling to it, eaves;
 * level with the plane rising to it, the high edge of a mono-pitch, read as its ridge; sloped, a
 * verge; round a canopy or a brise-soleil, an edge. The edges round a rooflight are the rooflight's.
 *
 * Every sloped facet that is no part of the roof gets one fall: a point inside it, the way down on
 * plan and its pitch. A flat roof states no fall, so none is given. Heights are levels: the floor's
 * level plus the underside's height there, as the envelope gives the planes.
 *
 * Pure arithmetic on the envelope's numbers, and never throws.
 */

import type { FloorPlan } from './plan'
import { planEnvelope, type FloorRoof, type RoofFacetPieces } from './envelope'
import { floorElevations } from './elevations'
import { planFloors } from './floors'
import { computeBounds, type Bounds } from './floorplan'
import { boxOfRings, inPieces, piecesAsRings, pointInside } from './polygons'
import type { MultiPolygon } from 'polygon-clipping'
import { planeAt, type RoofPlane } from './roofs'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import type { RoofShape } from './plan'

/** The kinds of line a roof plan draws. */
export const ROOF_LINE_KINDS = ['ridge', 'hip', 'valley', 'eaves', 'verge', 'step', 'abutment', 'parapet', 'edge'] as const
export type RoofLineKind = (typeof ROOF_LINE_KINDS)[number]

/** One line of the roof plan, on one floor's roof, with the underside's level at each end. */
export interface RoofPlanLine {
  readonly kind: RoofLineKind
  readonly floor: string
  readonly from: Vec2
  readonly to: Vec2
  readonly levels: readonly [number, number]
}

/** The way down one sloped plane of a roof: a point inside it, a unit direction on plan, its pitch in degrees and its level there. */
export interface RoofPlanFall {
  readonly floor: string
  readonly at: Vec2
  readonly down: Vec2
  readonly pitch: number
  readonly level: number
}

/** One floor's roof as the roof plan draws it. */
export interface RoofPlanRoof {
  readonly floor: string
  readonly name: string
  /** The shape the floor states; null for the flat roof Grid lays on its walls. */
  readonly shape: RoofShape | null
  /** Its pitch in degrees; 0 when flat. */
  readonly pitch: number
  /** The level of its underside on the walls, its eaves. */
  readonly eaves: number
  /** The level of its underside at its highest. */
  readonly top: number
  /** On plan, in square metres, its overhang and its parts included. */
  readonly area: number
  /** What it covers on plan: each piece's outer ring and its holes. */
  readonly pieces: readonly { readonly outline: readonly Vec2[]; readonly holes: readonly (readonly Vec2[])[] }[]
  /** The outside walls standing past its edge, on plan; none when the floor states no parapet. */
  readonly parapets: readonly { readonly outline: readonly Vec2[]; readonly holes: readonly (readonly Vec2[])[] }[]
  readonly rooflights: readonly { readonly id: string; readonly outline: readonly Vec2[] }[]
  /** Its canopies and brise-soleil, each by id with what it covers. */
  readonly parts: readonly { readonly id: string; readonly kind: string; readonly outline: readonly Vec2[] }[]
  /** Dormers the floor states on it: counted only, not drawn. */
  readonly dormers: number
}

export interface RoofPlan {
  /** Every roof, lowest first, so a roof drawn later stands over one drawn before it. */
  readonly roofs: readonly RoofPlanRoof[]
  readonly lines: readonly RoofPlanLine[]
  readonly falls: readonly RoofPlanFall[]
  /** Floors whose roof is not known, with why. */
  readonly unknown: readonly { readonly floor: string; readonly why: string }[]
  /** Round every roof; null when there is none. */
  readonly bounds: Bounds | null
}

type Pair = [number, number]

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

const signedArea = (ring: readonly Vec2[]): number => {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

/** A ring's points without the closing one the clipping library repeats. */
function openRing(ring: readonly Pair[]): Vec2[] {
  const open = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1] ? ring.slice(0, -1) : ring
  return open.map(([x, y]) => ({ x, y }))
}

/** An edge of a facet, with the unit normal pointing into the facet. */
interface Edge {
  readonly facet: number
  readonly a: Vec2
  readonly b: Vec2
  readonly inward: Vec2
}

function facetEdges(facets: readonly RoofFacetPieces[]): Edge[] {
  const edges: Edge[] = []
  facets.forEach((facet, index) => {
    for (const polygon of facet.pieces) {
      polygon.forEach((pairs, k) => {
        const ring = openRing(pairs as Pair[])
        if (ring.length < 3) return
        // The inside lies to the left of an outer ring turning counter-clockwise, and of a hole turning clockwise.
        const left = (k === 0) === signedArea(ring) > 0
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]!
          const b = ring[(i + 1) % ring.length]!
          const length = Math.hypot(b.x - a.x, b.y - a.y)
          if (!(length > tolerance('roofPlanSameLine'))) continue
          const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
          edges.push({ facet: index, a, b, inward: left ? normal : { x: -normal.x, y: -normal.y } })
        }
      })
    }
  })
  return edges
}

/** The stretch of `e`, as shares of its length from `a`, that `f` runs along, or null. */
function overlapOn(e: Edge, f: Edge): readonly [number, number] | null {
  const near = tolerance('roofPlanSameLine')
  const d = sub(e.b, e.a)
  const length = Math.hypot(d.x, d.y)
  const dir = { x: d.x / length, y: d.y / length }
  const off = (p: Vec2): number => Math.abs((p.x - e.a.x) * dir.y - (p.y - e.a.y) * dir.x)
  if (off(f.a) > near || off(f.b) > near) return null
  const along = (p: Vec2): number => dot(sub(p, e.a), dir) / length
  const from = Math.max(0, Math.min(along(f.a), along(f.b)))
  const to = Math.min(1, Math.max(along(f.a), along(f.b)))
  return (to - from) * length > near ? [from, to] : null
}

/** How far a point lies from the nearest edge of some rings. */
function distanceToRings(p: Vec2, rings: readonly (readonly Vec2[])[]): number {
  let best = Infinity
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      const d = sub(b, a)
      const span = dot(d, d)
      const t = span > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), d) / span)) : 0
      best = Math.min(best, Math.hypot(p.x - (a.x + d.x * t), p.y - (a.y + d.y * t)))
    }
  }
  return best
}

const level = (plane: RoofPlane): boolean => Math.hypot(plane.gx, plane.gy) <= tolerance('noSlope')

/** The kind of line two planes make where they meet along an edge of the first, seen from inside it. */
function meeting(a: RoofPlane, b: RoofPlane, inward: Vec2, from: Vec2, to: Vec2): RoofLineKind | null {
  if (level(a) && level(b)) return Math.abs(a.z0 - b.z0) <= tolerance('joint') ? null : 'step'
  // How the second plane stands over the first, going into the first: higher, so the roof (the lower of them) falls away on both sides.
  const rise = (b.gx - a.gx) * inward.x + (b.gy - a.gy) * inward.y
  if (Math.abs(rise) <= tolerance('noSlope')) return null
  if (rise < 0) return 'valley'
  return Math.abs(planeAt(a, from) - planeAt(a, to)) <= tolerance('joint') ? 'ridge' : 'hip'
}

/** What an edge of the roof is judged against: its parapets, the floors standing higher, and the planes it slopes in. */
interface Near {
  readonly parapets: MultiPolygon
  readonly higher: readonly MultiPolygon[]
  readonly sloped: readonly RoofPlane[]
}

/**
 * The kind of the roof's own edge along an edge of a facet. A cap (the level top a sloped roof
 * reaches past its walls' lines, as a mono-pitch does over its high wall) takes its kind from the
 * plane it caps: level along the edge, the high edge; else a verge.
 */
function edgeKind(facet: RoofFacetPieces, cap: boolean, edge: Edge, from: Vec2, to: Vec2, near: Near): RoofLineKind {
  if (facet.part !== undefined) return 'edge'
  const middle = lerp(from, to, 0.5)
  const step = tolerance('roofPlanSameLine')
  const inside = { x: middle.x + edge.inward.x * step, y: middle.y + edge.inward.y * step }
  const outside = { x: middle.x - edge.inward.x * step, y: middle.y - edge.inward.y * step }
  if (near.parapets.length > 0 && inPieces(near.parapets, inside)) return 'parapet'
  if (near.higher.some((pieces) => inPieces(pieces, outside))) return 'abutment'
  const plane = cap ? near.sloped.reduce((low, p) => (planeAt(p, middle) < planeAt(low, middle) ? p : low)) : facet.plane
  if (Math.abs(planeAt(plane, from) - planeAt(plane, to)) > tolerance('joint')) return 'verge'
  if (level(plane) || cap) return cap ? 'ridge' : 'eaves'
  // The plane rises going in from the edge: its low side, the eaves; else its high side.
  return plane.gx * edge.inward.x + plane.gy * edge.inward.y > 0 ? 'eaves' : 'ridge'
}

/** Lines of one kind that run on from each other in a straight line, joined into one. */
function joined(lines: readonly RoofPlanLine[]): RoofPlanLine[] {
  const out = [...lines]
  const near = tolerance('roofPlanSameLine')
  const same = (p: Vec2, q: Vec2): boolean => Math.hypot(p.x - q.x, p.y - q.y) <= near
  const straight = (a: Vec2, m: Vec2, b: Vec2): boolean => {
    const d = sub(b, a)
    const length = Math.hypot(d.x, d.y)
    return length > 0 && Math.abs((m.x - a.x) * d.y - (m.y - a.y) * d.x) / length <= near
  }
  let merged = true
  while (merged) {
    merged = false
    outer: for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const p = out[i]!
        const q = out[j]!
        if (p.kind !== q.kind || p.floor !== q.floor) continue
        const ends: [Vec2, number, Vec2, number][] = []
        if (same(p.to, q.from)) ends.push([p.from, p.levels[0], q.to, q.levels[1]])
        else if (same(p.from, q.to)) ends.push([q.from, q.levels[0], p.to, p.levels[1]])
        else if (same(p.to, q.to)) ends.push([p.from, p.levels[0], q.from, q.levels[0]])
        else if (same(p.from, q.from)) ends.push([p.to, p.levels[1], q.to, q.levels[1]])
        const end = ends[0]
        if (end === undefined) continue
        const joint = same(p.to, q.from) || same(p.to, q.to) ? p.to : p.from
        if (!straight(end[0], joint, end[2])) continue
        out[i] = { kind: p.kind, floor: p.floor, from: end[0], to: end[2], levels: [end[1], end[3]] }
        out.splice(j, 1)
        merged = true
        break outer
      }
    }
  }
  return out
}

/** One floor's roof lines and falls. */
function roofLines(floor: string, roof: FloorRoof, floorLevel: number, higher: readonly MultiPolygon[]): { lines: RoofPlanLine[]; falls: RoofPlanFall[] } {
  const facets = roof.facets
  const edges = facetEdges(facets)
  const rooflights = roof.rooflights.map((r) => r.outline)
  const sloped = facets.filter((f) => f.part === undefined && !level(f.plane))
  // The level top a sloped roof reaches past its walls' lines: a cap of the planes, no roof of its own.
  const highest = Math.max(...sloped.flatMap((f) => f.pieces.flatMap((polygon) => polygon.flatMap((ring) => (ring as Pair[]).map(([x, y]) => planeAt(f.plane, { x, y }))))))
  const caps = new Set(facets.flatMap((f, i) => (sloped.length > 0 && f.part === undefined && level(f.plane) && Math.abs(f.plane.z0 - highest) <= tolerance('joint') ? [i] : [])))
  const near: Near = { parapets: roof.parapet?.pieces ?? [], higher, sloped: sloped.map((f) => f.plane) }
  const lines: RoofPlanLine[] = []
  const at = (plane: RoofPlane, p: Vec2): number => floorLevel + planeAt(plane, p)
  for (const edge of edges) {
    const length = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y)
    const covers: { from: number; to: number; facet: number }[] = []
    // An edge of its own facet running back along it is a sliver with no width the clipping left: no line.
    for (const other of edges) {
      if (other === edge) continue
      const o = overlapOn(edge, other)
      if (o !== null) covers.push({ from: o[0], to: o[1], facet: other.facet })
    }
    const cuts = [...new Set([0, 1, ...covers.flatMap((c) => [c.from, c.to])])].sort((x, y) => x - y)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const t0 = cuts[i]!
      const t1 = cuts[i + 1]!
      if (!((t1 - t0) * length > tolerance('roofPlanSameLine'))) continue
      const tm = (t0 + t1) / 2
      const from = lerp(edge.a, edge.b, t0)
      const to = lerp(edge.a, edge.b, t1)
      const plane = facets[edge.facet]!.plane
      const cover = covers.find((c) => c.from <= tm && tm <= c.to)
      if (cover !== undefined) {
        // Each meeting once, from the facet that comes first; none where a cap meets the plane it caps.
        if (cover.facet <= edge.facet || caps.has(edge.facet) || caps.has(cover.facet)) continue
        // A canopy or a brise-soleil against the roof: its edge, not a meeting of the roof's planes.
        const part = facets[edge.facet]!.part !== undefined || facets[cover.facet]!.part !== undefined
        const kind = part ? 'edge' : meeting(plane, facets[cover.facet]!.plane, edge.inward, from, to)
        if (kind !== null) lines.push({ kind, floor, from, to, levels: [at(plane, from), at(plane, to)] })
        continue
      }
      if (rooflights.length > 0 && distanceToRings(lerp(from, to, 0.5), rooflights) <= tolerance('roofPlanSameLine')) continue
      const kind = edgeKind(facets[edge.facet]!, caps.has(edge.facet), edge, from, to, near)
      lines.push({ kind, floor, from, to, levels: [at(plane, from), at(plane, to)] })
    }
  }
  const falls = facets.flatMap((facet): RoofPlanFall[] => {
    const rise = Math.hypot(facet.plane.gx, facet.plane.gy)
    if (facet.part !== undefined || !(rise > tolerance('noSlope')) || facet.pieces.length === 0) return []
    const largest = facet.pieces.reduce((best, polygon) => (Math.abs(signedArea(openRing(polygon[0] as Pair[]))) > Math.abs(signedArea(openRing(best[0] as Pair[]))) ? polygon : best))
    const inside = pointInside(largest, boxOfRings(largest))
    return [{ floor, at: inside, down: { x: -facet.plane.gx / rise, y: -facet.plane.gy / rise }, pitch: (Math.atan(rise) * 180) / Math.PI, level: at(facet.plane, inside) }]
  })
  return { lines: joined(lines), falls }
}

/** The roof plan of a plan: every roof from above, its lines, its falls and what could not be read. */
export function roofPlan(plan: FloorPlan): RoofPlan {
  let envelope
  let floors
  let levels
  try {
    envelope = planEnvelope(plan)
    floors = planFloors(plan)
    levels = floorElevations(plan).floors
  } catch {
    return { roofs: [], lines: [], falls: [], unknown: [], bounds: null }
  }
  const levelOf = (id: string): number => levels.get(id)?.floorLevel ?? 0
  const roofs: RoofPlanRoof[] = []
  const lines: RoofPlanLine[] = []
  const falls: RoofPlanFall[] = []
  const unknown: { floor: string; why: string }[] = []
  const ordered = [...envelope.floors].sort((a, b) => levelOf(a.floor) - levelOf(b.floor))
  for (const env of ordered) {
    if (!env.roofKnown) {
      unknown.push({ floor: env.floor, why: env.why ?? '' })
      continue
    }
    const roof = env.roof
    if (roof === null || roof.pieces.length === 0) continue
    const floorLevel = levelOf(env.floor)
    const higher = envelope.floors.filter((other) => other.floor !== env.floor && other.outline !== null && levelOf(other.floor) > floorLevel + tolerance('sameFloorLevel')).map((other) => other.outline!)
    const drawn = roofLines(env.floor, roof, floorLevel, higher)
    lines.push(...drawn.lines)
    falls.push(...drawn.falls)
    const own = roof.facets.filter((facet) => facet.part === undefined)
    const heights = own.flatMap((facet) => facet.pieces.flatMap((polygon) => polygon.flatMap((ring) => (ring as Pair[]).map(([x, y]) => floorLevel + planeAt(facet.plane, { x, y })))))
    const stated = floors.find((f) => f.id === env.floor)
    roofs.push({
      floor: env.floor,
      name: stated?.name ?? env.floor,
      shape: roof.shape,
      pitch: roof.pitch,
      eaves: roof.bottom,
      top: heights.length === 0 ? roof.bottom : Math.max(...heights),
      area: roof.area,
      pieces: piecesAsRings(roof.pieces),
      parapets: roof.parapet === null ? [] : piecesAsRings(roof.parapet.pieces),
      rooflights: roof.rooflights.map((r) => ({ id: r.rooflight.id, outline: r.outline })),
      parts: roof.facets.flatMap((facet) => (facet.part === undefined ? [] : facet.pieces.map((polygon) => ({ id: facet.part!.id, kind: facet.part!.kind, outline: openRing(polygon[0] as Pair[]) })))),
      dormers: stated?.roof?.dormers?.length ?? 0,
    })
  }
  const points = roofs.flatMap((r) => r.pieces.flatMap((piece) => piece.outline))
  return { roofs, lines, falls, unknown, bounds: points.length === 0 ? null : computeBounds(points) }
}
