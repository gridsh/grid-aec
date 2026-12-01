/**
 * Domes, barrel vaults and towers on a floor's roof (LVL-47).
 *
 * A roof (LVL-6) lists `vaults`, each over one room of its floor, and `towers` rising past it
 * (`VaultSchema`, `TowerSchema` in `types/floorplan.ts`). Heights are metres above the floor's
 * level, as the roof's are. Each is worked out here once per plan and floor (`floorVaults`):
 *
 * - **a dome** stands on a circle inside its room: round its `centre` (unstated, the middle of the
 *   room's corners) with its `radius` (unstated, the largest circle round that centre inside the
 *   room). Its underside springs at `springing` and rises `rise` to the crown on a quarter ellipse,
 *   so a half circle when the rise is the radius, a saucer when it is less; its top is the same
 *   curve as thick as Grid takes a roof (`SLAB_THICKNESS`) further out and up. A `drum` is an
 *   upright round wall of that thickness under the springing, from `springing - drum` up; unstated
 *   `springing` is the roof's eaves plus the drum. Between the circle and the room's walls the roof
 *   stays (the pendentives are not drawn).
 * - **a barrel vault** spans the rectangle that holds its room, turned to the room's longest side:
 *   across it, half an ellipse from `springing` (unstated, the roof's eaves) on its two sides up to
 *   `crown` over the middle, as thick as a roof; along it, from end to end, each end closed by a
 *   wall as thick under its curve. It runs along `axis` (east-west or north-south, as the frame
 *   turns them), unstated along the rectangle's longer sides.
 * - **a tower**: its outline, or a round one as `vaultPiecesRound` straight sides round `at`,
 *   walls `towerWallThickness` thick from `base` (unstated, the roof's eaves where its middle stands
 *   on the floor's outline, else the floor's level) to `top`, closed at the top by a slab as thick
 *   as a roof, and a pointed `spire` from its corners to a point over its middle.
 *
 * The roof is open under each dome and vault (`openings`, `roofLessVaults`): the room rises into
 * it. Each is a closed solid of triangles facing out (`VaultSolid.mesh`), which the 3D view and the
 * GLB and OBJ files draw with the roof, and a cut at each point of the plan (`span`), which a
 * section samples along its line (`vaultSection.ts`). A vault or tower that cannot be placed is left
 * out and named (`problems`), for the check.
 *
 * Pure, and never throws.
 */

import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan, Room } from './plan'
import { indexPlan } from './plan'
import type { Tower, Vault } from '../types/floorplan'
import { roofFrame } from '../types/roofFrame'
import type { FloorRoof, RoofFacetPieces } from './envelope'
import { SLAB_THICKNESS } from './elevations'
import { floorOf, planForFloor } from './floors'
import { floorRoofShape, roofUnderside } from './roofs'
import { tryRoomShape } from './room'
import { floorOutline } from './spaces'
import { triangulate } from './triangulate'
import { cutOutline, inRing, ringOf } from './polygons'
import { metresText } from './rounding'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { centroid, cross, dot, intersectLines, length, normalize, signedArea, sub } from './vec2'
import { name, num, said, type Said } from '../messages/say'

/** A point of a solid: metres, x and y on the plan, z above the floor's level. */
export interface VaultPoint {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** A closed solid of triangles, each counter-clockwise seen from outside. */
export interface VaultMesh {
  readonly points: readonly VaultPoint[]
  readonly faces: readonly (readonly [number, number, number])[]
}

export type VaultKind = 'dome' | 'barrel' | 'tower'

/** A dome, a barrel vault or a tower with its place on the plan. */
export interface VaultSolid {
  readonly id: string
  readonly kind: VaultKind
  /** The room it covers; none for a tower. */
  readonly room?: string
  readonly mesh: VaultMesh
  /** Where the roof is open under it, counter-clockwise; empty for a tower. */
  readonly opening: readonly Vec2[]
  /** Its lowest point and its highest, above the floor's level. */
  readonly foot: number
  readonly peak: number
  /** A circle on the plan that holds it. */
  readonly reach: { readonly centre: Vec2; readonly radius: number }
  /** Its cut at a point of the plan, from its underside to its top; null where it does not stand. */
  readonly span: (p: Vec2) => readonly [number, number] | null
  /**
   * Where along the line `from + t·dir` (`dir` a unit vector) its cut jumps: the places its walls'
   * faces and the edges of its parts are crossed, so a section breaks its samples there.
   */
  readonly breaks: (from: Vec2, dir: Vec2) => readonly number[]
}

/** A vault or a tower that is left out, and why. */
export interface VaultProblem {
  readonly kind: 'vault' | 'tower'
  readonly id: string
  readonly shape?: Vault['shape']
  readonly problem: Said
}

export interface FloorVaults {
  readonly solids: readonly VaultSolid[]
  /** The roof's openings under the domes and vaults, joined; empty when there are none. */
  readonly openings: MultiPolygon
  readonly problems: readonly VaultProblem[]
}

const NONE: FloorVaults = { solids: [], openings: [], problems: [] }

const kept = new WeakMap<FloorPlan, Map<string, FloorVaults>>()

/** The domes, vaults and towers on a floor's roof, kept with the plan. */
export function floorVaults(plan: FloorPlan, floor: string): FloorVaults {
  let byFloor = kept.get(plan)
  if (byFloor === undefined) {
    byFloor = new Map()
    kept.set(plan, byFloor)
  }
  const found = byFloor.get(floor)
  if (found !== undefined) return found
  const worked = workOut(plan, floor)
  byFloor.set(floor, worked)
  return worked
}

function workOut(plan: FloorPlan, floorId: string): FloorVaults {
  const roof = (plan.floors ?? []).find((f) => f.id === floorId)?.roof
  if (roof === undefined || ((roof.vaults ?? []).length === 0 && (roof.towers ?? []).length === 0)) return NONE
  const slice = planForFloor(plan, floorId)
  const index = indexPlan(slice)
  const solids: VaultSolid[] = []
  const problems: VaultProblem[] = []
  const rooms = new Map<string, Room>()
  for (const room of slice.rooms) if (floorOf(room) === floorId && !rooms.has(room.id)) rooms.set(room.id, room)
  for (const vault of roof.vaults ?? []) {
    const room = rooms.get(vault.room)
    const shape = room === undefined ? null : tryRoomShape(room, index)
    const placed = shape === null ? { problem: said('issue.floor/vault-misplaced.room', { room: name(vault.room) }) } : vault.shape === 'dome' ? domeOf(vault, shape.polygon, roof.eaves) : barrelOf(vault, shape.polygon, roof.eaves)
    if ('problem' in placed) problems.push({ kind: 'vault', id: vault.id, shape: vault.shape, problem: placed.problem })
    else solids.push(placed)
  }
  if ((roof.towers ?? []).length > 0) {
    const outline = (floorOutline(plan, floorId) ?? []).filter((ring) => ring.length >= 3)
    const shape = floorRoofShape(plan, floorId)
    for (const tower of roof.towers ?? []) {
      const placed = towerOf(tower, outline, (p) => (shape === null ? roof.eaves : roofUnderside(shape, p)), roof.eaves)
      if ('problem' in placed) problems.push({ kind: 'tower', id: tower.id, problem: placed.problem })
      else solids.push(placed)
    }
  }
  const feet = solids.filter((s) => s.opening.length >= 3).map((s): MultiPolygon => [[ringOf(s.opening)]])
  const openings = feet.length === 0 ? [] : (cutOutline('union', feet[0]!, feet.slice(1)) ?? feet.flat())
  return { solids, openings, problems }
}

/**
 * The roof as drawn with its domes and vaults: its pieces and each plane's pieces less the openings
 * under them. The canopies and brise-soleil (LVL-29) stay whole. The roof as given when there are none.
 */
export function roofLessVaults(roof: FloorRoof, openings: MultiPolygon): FloorRoof {
  if (openings.length === 0) return roof
  const less = (pieces: MultiPolygon): MultiPolygon => cutOutline('difference', pieces, [openings]) ?? pieces
  const facets = roof.facets.flatMap((facet): RoofFacetPieces[] => {
    if (facet.part !== undefined) return [facet]
    const pieces = less(facet.pieces)
    return pieces.length === 0 ? [] : [{ ...facet, pieces }]
  })
  return { ...roof, pieces: less(roof.pieces), facets }
}

// ── A dome ────────────────────────────────────────────────────────────────────────────────────

/** The height of a quarter ellipse of half-width `a` and height `h` at `r` from its middle, or null past it. */
function ellipseAt(a: number, h: number, r: number): number | null {
  if (r > a) return null
  return h * Math.sqrt(Math.max(0, 1 - (r / a) * (r / a)))
}

function domeOf(vault: Vault, room: readonly Vec2[], eaves: number): VaultSolid | { readonly problem: Said } {
  const centre = vault.centre === undefined ? centroid(room) : { x: vault.centre[0], y: vault.centre[1] }
  const inside = inRing(centre, ringOf(room))
  const room_ = name(vault.room)
  const clearance = inside ? Math.min(...room.map((p, i) => segmentDistance(centre, p, room[(i + 1) % room.length]!))) : 0
  const a = vault.radius ?? clearance
  if (!inside || !(a > 0) || a > clearance + tolerance('gap')) return { problem: said('issue.floor/vault-misplaced.outside', { room: room_ }) }
  const drum = vault.drum ?? 0
  const springing = vault.springing ?? eaves + drum
  const rise = vault.rise ?? 0
  if (!(rise > 0)) return { problem: said('issue.floor/vault-misplaced.low', { springing: num(metresText(springing)), crown: num(metresText(springing + rise)) }) }
  const t = SLAB_THICKNESS
  const foot = springing - drum
  const up = limit('vaultPiecesUp')
  // The section through the axis, from the underside's crown down, out across the foot and up the top.
  const profile: [number, number][] = []
  for (let i = 0; i <= up; i++) {
    const angle = (i / up) * (Math.PI / 2)
    profile.push([a * Math.sin(angle), springing + rise * Math.cos(angle)])
  }
  if (drum > 0) profile.push([a, foot], [a + t, foot])
  for (let i = up; i >= 0; i--) {
    const angle = (i / up) * (Math.PI / 2)
    profile.push([(a + t) * Math.sin(angle), springing + (rise + t) * Math.cos(angle)])
  }
  const mesh = turned(profile, centre)
  const span = (p: Vec2): readonly [number, number] | null => {
    const r = length(sub(p, centre))
    const top = ellipseAt(a + t, rise + t, r)
    if (top === null) return null
    const under = ellipseAt(a, rise, r)
    return [under === null ? foot : springing + under, springing + top]
  }
  return {
    id: vault.id,
    kind: 'dome',
    room: vault.room,
    mesh,
    opening: circle(centre, a),
    foot,
    peak: springing + rise + t,
    reach: { centre, radius: a + t },
    span,
    breaks: (from, dir) => [...circleCrossings(from, dir, centre, a), ...circleCrossings(from, dir, centre, a + t)]
  }
}

/** The distance from `p` to the segment from `a` to `b`. */
function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const d = sub(b, a)
  const len2 = dot(d, d)
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / len2))
  return length(sub(p, { x: a.x + d.x * t, y: a.y + d.y * t }))
}

/** A circle as `vaultPiecesRound` straight sides, counter-clockwise, its corners on it. */
function circle(centre: Vec2, radius: number): Vec2[] {
  const n = limit('vaultPiecesRound')
  return Array.from({ length: n }, (_, i) => {
    const angle = (i / n) * Math.PI * 2
    return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) }
  })
}

/** Where the line `from + t·dir` crosses a circle, as values of t. */
function circleCrossings(from: Vec2, dir: Vec2, centre: Vec2, radius: number): number[] {
  const f = sub(from, centre)
  const b = dot(f, dir)
  const c = dot(f, f) - radius * radius
  const disc = b * b - c
  if (disc <= 0) return []
  const root = Math.sqrt(disc)
  return [-b - root, -b + root]
}

/** A closed profile `[r, z]` turned round the upright line through `centre`: a point with r = 0 is one point. */
function turned(profile: readonly (readonly [number, number])[], centre: Vec2): VaultMesh {
  const n = limit('vaultPiecesRound')
  const points: VaultPoint[] = []
  const rings: number[][] = profile.map(([r, z]) => {
    if (r <= tolerance('noLength')) {
      points.push({ x: centre.x, y: centre.y, z })
      return Array.from({ length: n }, () => points.length - 1)
    }
    return Array.from({ length: n }, (_, k) => {
      const angle = (k / n) * Math.PI * 2
      points.push({ x: centre.x + r * Math.cos(angle), y: centre.y + r * Math.sin(angle), z })
      return points.length - 1
    })
  })
  const faces: [number, number, number][] = []
  for (let j = 0; j < rings.length; j++) {
    const ring = rings[j]!
    const next = rings[(j + 1) % rings.length]!
    for (let k = 0; k < n; k++) {
      const a = ring[k]!
      const b = next[k]!
      const c = next[(k + 1) % n]!
      const d = ring[(k + 1) % n]!
      if (a !== b && b !== c && a !== c) faces.push([a, b, c])
      if (a !== c && c !== d && a !== d) faces.push([a, c, d])
    }
  }
  return outward({ points, faces })
}

// ── A barrel vault ────────────────────────────────────────────────────────────────────────────

function barrelOf(vault: Vault, room: readonly Vec2[], eaves: number): VaultSolid | { readonly problem: Said } {
  const lines = room.map((p, i) => {
    const q = room[(i + 1) % room.length]!
    return { start: [p.x, p.y] as const, end: [q.x, q.y] as const }
  })
  const frame = roofFrame(lines)
  if (frame === null) return { problem: said('issue.floor/vault-misplaced.room', { room: name(vault.room) }) }
  const springing = vault.springing ?? eaves
  const crown = vault.crown ?? springing
  if (!(crown > springing)) return { problem: said('issue.floor/vault-misplaced.low', { springing: num(metresText(springing)), crown: num(metresText(crown)) }) }
  const eastWest = (vault.axis ?? (frame.eastEdge - frame.west >= frame.northEdge - frame.south ? 'east-west' : 'north-south')) === 'east-west'
  // `along` runs with the vault, `across` over it; u along, v across, in metres from the plan's origin.
  const along = eastWest ? frame.east : frame.north
  const acrossDir = eastWest ? frame.north : frame.east
  const [u0, u1] = eastWest ? [frame.west, frame.eastEdge] : [frame.south, frame.northEdge]
  const [v0, v1] = eastWest ? [frame.south, frame.northEdge] : [frame.west, frame.eastEdge]
  const half = (v1 - v0) / 2
  const middle = (v0 + v1) / 2
  const rise = crown - springing
  const t = SLAB_THICKNESS
  const up = limit('vaultPiecesUp')
  const at = (u: number, v: number, z: number): VaultPoint => ({ x: u * along.x + v * acrossDir.x, y: u * along.y + v * acrossDir.y, z })
  // Across the vault, `[v, z]`: the underside from one side over to the other, then the top back.
  const arch: [number, number][] = []
  for (let i = 0; i <= 2 * up; i++) {
    const angle = (i / (2 * up)) * Math.PI
    arch.push([middle - half * Math.cos(angle), springing + rise * Math.sin(angle)])
  }
  for (let i = 2 * up; i >= 0; i--) {
    const angle = (i / (2 * up)) * Math.PI
    arch.push([middle - (half + t) * Math.cos(angle), springing + (rise + t) * Math.sin(angle)])
  }
  // Each end's wall: under the underside, down to the springing.
  const end = arch.slice(0, 2 * up + 1)
  const body = drawnAlong(arch, u0 - t, u1 + t, at)
  const ends = [drawnAlong(end, u0 - t, u0, at), drawnAlong(end, u1, u1 + t, at)]
  const mesh = joinMeshes([body, ...ends])
  const uOf = (p: Vec2): number => dot(p, along)
  const vOf = (p: Vec2): number => dot(p, acrossDir)
  const span = (p: Vec2): readonly [number, number] | null => {
    const u = uOf(p)
    const r = Math.abs(vOf(p) - middle)
    if (u < u0 - t || u > u1 + t) return null
    const top = ellipseAt(half + t, rise + t, r)
    if (top === null) return null
    const under = u > u0 && u < u1 ? ellipseAt(half, rise, r) : null
    return [springing + (under ?? 0), springing + top]
  }
  const corners: Vec2[] = [at(u0 - t, v0 - t, 0), at(u1 + t, v0 - t, 0), at(u1 + t, v1 + t, 0), at(u0 - t, v1 + t, 0)].map(({ x, y }) => ({ x, y }))
  const centre = centroid(corners)
  return {
    id: vault.id,
    kind: 'barrel',
    room: vault.room,
    mesh,
    opening: signedArea(room) > 0 ? [...room] : [...room].reverse(),
    foot: springing,
    peak: crown + t,
    reach: { centre, radius: Math.max(...corners.map((c) => length(sub(c, centre)))) },
    span,
    breaks: (from, dir) => {
      const cross = (axis: Vec2, values: readonly number[]): number[] => {
        const speed = dot(dir, axis)
        if (Math.abs(speed) <= tolerance('parallel')) return []
        return values.map((value) => (value - dot(from, axis)) / speed)
      }
      return [...cross(along, [u0 - t, u0, u1, u1 + t]), ...cross(acrossDir, [v0 - t, v0, v1, v1 + t])]
    }
  }
}

/** A closed profile `[v, z]` drawn along from `u0` to `u1`, its ends closed. */
function drawnAlong(profile: readonly (readonly [number, number])[], u0: number, u1: number, at: (u: number, v: number, z: number) => VaultPoint): VaultMesh {
  const flat = profile.map(([v, z]) => ({ x: v, y: z }))
  const ring = signedArea(flat) > 0 ? flat : [...flat].reverse()
  return prism(ring, (p, w) => at(w, p.x, p.y), u0, u1)
}

/**
 * A ring counter-clockwise in its own plane (`flat`), drawn from `lo` to `hi` square to it, its two
 * ends closed: `place` puts a point of the ring at a depth into the plan.
 */
function prism(ring: readonly Vec2[], place: (p: Vec2, depth: number) => VaultPoint, lo: number, hi: number, holes: readonly (readonly Vec2[])[] = []): VaultMesh {
  const cap = triangulate(ring, holes)
  const points: VaultPoint[] = []
  const faces: [number, number, number][] = []
  const base = cap.vertices.map((p) => {
    points.push(place(p, lo))
    return points.length - 1
  })
  const top = cap.vertices.map((p) => {
    points.push(place(p, hi))
    return points.length - 1
  })
  for (const [a, b, c] of cap.triangles) {
    faces.push([top[a]!, top[b]!, top[c]!])
    faces.push([base[a]!, base[c]!, base[b]!])
  }
  for (const loop of cap.rings) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!
      const b = loop[(i + 1) % loop.length]!
      faces.push([base[a]!, base[b]!, top[b]!], [base[a]!, top[b]!, top[a]!])
    }
  }
  return outward({ points, faces })
}

// ── A tower ───────────────────────────────────────────────────────────────────────────────────

function towerOf(tower: Tower, outline: readonly (readonly Vec2[])[], roofAt: (p: Vec2) => number, eaves: number): VaultSolid | { readonly problem: Said } {
  const raw = tower.outline !== undefined ? tower.outline.map(([x, y]) => ({ x, y })) : circle({ x: tower.at![0], y: tower.at![1] }, tower.radius ?? 0)
  const open = raw.length > 3 && length(sub(raw[0]!, raw[raw.length - 1]!)) <= tolerance('noLength') ? raw.slice(0, -1) : raw
  const ring = signedArea(open) > 0 ? open : [...open].reverse()
  const middle = tower.at !== undefined ? { x: tower.at[0], y: tower.at[1] } : centroid(ring)
  const onBuilding = outline.some((r) => inRing(middle, ringOf(r)))
  const base = tower.base ?? (onBuilding ? eaves : 0)
  const roof = onBuilding ? roofAt(middle) + SLAB_THICKNESS : -Infinity
  if (!(tower.top > roof + tolerance('sameFloorLevel'))) {
    return { problem: said('issue.floor/tower-misplaced.low', { top: num(metresText(tower.top)), roof: num(metresText(roof)) }) }
  }
  const wall = limit('towerWallThickness')
  const inner = insetRing(ring, wall)
  const top = tower.top
  const flat = (p: Vec2, z: number): VaultPoint => ({ x: p.x, y: p.y, z })
  const parts: VaultMesh[] = []
  if (inner === null) parts.push(prism(ring, flat, base, top))
  else {
    parts.push(prism(ring, flat, base, top, [[...inner].reverse()]))
    parts.push(prism(inner, flat, top - SLAB_THICKNESS, top))
  }
  const spire = tower.spire ?? 0
  if (spire > 0) parts.push(pyramid(ring, middle, top, top + spire))
  const mesh = joinMeshes(parts)
  const rings = inner === null ? [ring] : [ring, inner]
  const pointed = (p: Vec2): number => (spire > 0 ? top + spire * Math.max(0, 1 - gauge(ring, middle, p)) : top)
  const span = (p: Vec2): readonly [number, number] | null => {
    if (!inRing(p, ringOf(ring))) return null
    const within = inner !== null && inRing(p, ringOf(inner))
    return [within ? top - SLAB_THICKNESS : base, pointed(p)]
  }
  return {
    id: tower.id,
    kind: 'tower',
    mesh,
    opening: [],
    foot: base,
    peak: top + spire,
    reach: { centre: middle, radius: Math.max(...ring.map((p) => length(sub(p, middle)))) },
    span,
    breaks: (from, dir) => rings.flatMap((r) => ringCrossings(from, dir, r))
  }
}

/** The ring moved in by `by` on every side, its corners mitred; null when it closes up. */
function insetRing(ring: readonly Vec2[], by: number): Vec2[] | null {
  const n = ring.length
  const lines = ring.map((p, i) => {
    const q = ring[(i + 1) % n]!
    const d = normalize(sub(q, p))
    // Counter-clockwise: the inside is on the left.
    return { point: { x: p.x - d.y * by, y: p.y + d.x * by }, dir: d }
  })
  const inner: Vec2[] = []
  for (let i = 0; i < n; i++) {
    const corner = intersectLines(lines[(i + n - 1) % n]!, lines[i]!)
    if (corner === null) return null
    inner.push(corner)
  }
  const area = signedArea(inner)
  if (!(area > tolerance('noArea')) || inner.some((p) => !inRing(p, ringOf(ring)))) return null
  return inner
}

/** Where `p` stands from `middle` (0) out to the ring (1), along the ray from `middle` through it. */
function gauge(ring: readonly Vec2[], middle: Vec2, p: Vec2): number {
  const d = sub(p, middle)
  if (length(d) <= tolerance('noLength')) return 0
  let best = Infinity
  for (let i = 0; i < ring.length; i++) {
    const a = sub(ring[i]!, middle)
    const b = sub(ring[(i + 1) % ring.length]!, middle)
    const e = sub(b, a)
    const denom = cross(d, e)
    if (Math.abs(denom) <= tolerance('parallel')) continue
    const s = cross(a, e) / denom
    const w = cross(a, d) / denom
    if (s > 0 && w >= -tolerance('noLength') && w <= 1 + tolerance('noLength')) best = Math.min(best, 1 / s)
  }
  return Number.isFinite(best) ? best : 1
}

/** A point over `middle` at `apex`, joined to each corner of the ring at `base`, closed underneath. */
function pyramid(ring: readonly Vec2[], middle: Vec2, base: number, apex: number): VaultMesh {
  const points: VaultPoint[] = ring.map((p) => ({ x: p.x, y: p.y, z: base }))
  points.push({ x: middle.x, y: middle.y, z: apex })
  const tip = points.length - 1
  const faces: [number, number, number][] = ring.map((_, i) => [i, (i + 1) % ring.length, tip])
  const cap = triangulate(ring)
  const index = cap.vertices.map((v) => ring.findIndex((p) => p.x === v.x && p.y === v.y))
  for (const [a, b, c] of cap.triangles) if (index[a]! >= 0 && index[b]! >= 0 && index[c]! >= 0) faces.push([index[a]!, index[c]!, index[b]!])
  return outward({ points, faces })
}

/** Where the line `from + t·dir` crosses a ring's sides, as values of t. */
function ringCrossings(from: Vec2, dir: Vec2, ring: readonly Vec2[]): number[] {
  const out: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const e = sub(ring[(i + 1) % ring.length]!, a)
    const denom = cross(dir, e)
    if (Math.abs(denom) <= tolerance('parallel')) continue
    const w = sub(a, from)
    const t = cross(w, e) / denom
    const s = cross(w, dir) / denom
    if (s >= 0 && s <= 1) out.push(t)
  }
  return out
}

// ── Meshes ────────────────────────────────────────────────────────────────────────────────────

/** Six times the volume a mesh closes: positive when its faces wind counter-clockwise from outside. */
export function meshVolume(mesh: VaultMesh): number {
  let sum = 0
  for (const [a, b, c] of mesh.faces) {
    const p = mesh.points[a]!
    const q = mesh.points[b]!
    const r = mesh.points[c]!
    sum += p.x * (q.y * r.z - q.z * r.y) - p.y * (q.x * r.z - q.z * r.x) + p.z * (q.x * r.y - q.y * r.x)
  }
  return sum / 6
}

/** The mesh with its faces turned to face out, should they all face in. */
function outward(mesh: VaultMesh): VaultMesh {
  return meshVolume(mesh) >= 0 ? mesh : { points: mesh.points, faces: mesh.faces.map(([a, b, c]) => [a, c, b] as const) }
}

function joinMeshes(meshes: readonly VaultMesh[]): VaultMesh {
  const points: VaultPoint[] = []
  const faces: (readonly [number, number, number])[] = []
  for (const mesh of meshes) {
    const offset = points.length
    points.push(...mesh.points)
    for (const [a, b, c] of mesh.faces) faces.push([a + offset, b + offset, c + offset])
  }
  return { points, faces }
}
