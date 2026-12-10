/**
 * The plain geometry the proxies are made of: a ring with the points that do not matter left out,
 * the footprint of several blocks as one, and an upright block as the faces of the line scene.
 *
 * Every function is exact in the sense the line scene needs: points leave here as whole
 * micrometres, a ring never repeats a point or runs straight through one, and a face has area.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { Vec3 } from '../../picture/contracts/scene'

/** A point in the plan, in metres. */
export type Pt = readonly [number, number]

/** A footprint: its outer ring counter-clockwise, then any holes clockwise; no ring repeats its first point. */
export type Footprint = readonly (readonly Pt[])[]

const MICROMETRES_PER_METRE = 1e6

/** Twice the signed area of a ring: positive when it runs counter-clockwise. */
export function twiceArea(ring: readonly Pt[]): number {
  let sum = 0
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    sum += a[0] * b[1] - b[0] * a[1]
  })
  return sum
}

/** How far a point lies from the segment `a` to `b`. */
function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const along = dx * dx + dy * dy
  const t = along === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / along))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/**
 * The points of an open chain that keep its shape within `eps`: the first and the last, and,
 * recursively, the point farthest from the line between two kept ones while it lies farther than
 * `eps`. Ramer 1972, "An iterative procedure for the polygonal approximation of plane curves"
 * (Computer Graphics and Image Processing 1); Douglas and Peucker 1973, "Algorithms for the
 * reduction of the number of points required to represent a digitized line or its caricature"
 * (The Canadian Cartographer 10). Every kept point is one of the chain's own, so the simplified
 * line never lies farther than `eps` from the chain.
 */
function chainWithin(chain: readonly Pt[], eps: number): Pt[] {
  const keep = new Array<boolean>(chain.length).fill(false)
  keep[0] = true
  keep[chain.length - 1] = true
  const stack: [number, number][] = [[0, chain.length - 1]]
  while (stack.length > 0) {
    const [from, to] = stack.pop()!
    let far = -1
    let most = eps
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(chain[i]!, chain[from]!, chain[to]!)
      if (d > most) {
        most = d
        far = i
      }
    }
    if (far < 0) continue
    keep[far] = true
    stack.push([from, far], [far, to])
  }
  return chain.filter((_, i) => keep[i])
}

/**
 * A closed ring with the points that move its outline by no more than `eps` left out. The ring
 * is cut in two at its first point and the point farthest from it, and each half is simplified.
 * A ring that would be left with fewer than three points, or that would turn the other way, is
 * given back unchanged.
 */
export function simplifyRing(ring: readonly Pt[], eps: number, keepSmooth = false): Pt[] {
  if (ring.length <= 3 || !(eps > 0)) return [...ring]
  let far = 0
  let most = -1
  ring.forEach((p, i) => {
    const d = (p[0] - ring[0]![0]) ** 2 + (p[1] - ring[0]![1]) ** 2
    if (d > most) {
      most = d
      far = i
    }
  })
  const first = chainWithin(ring.slice(0, far + 1), eps)
  const second = chainWithin([...ring.slice(far), ring[0]!], eps)
  const kept = [...first.slice(0, -1), ...second.slice(0, -1)]
  if (kept.length < 3) return [...ring]
  if (Math.sign(twiceArea(kept)) !== Math.sign(twiceArea(ring))) return [...ring]
  return keepSmooth && makesCreases(ring, kept) ? [...ring] : kept
}

/** How sharply two edges meeting at `b` turn, in radians: 0 for a straight run. */
function turnAt(a: Pt, b: Pt, c: Pt): number {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]]
  return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy))
}

/** Whether a simplified ring turns sharply (more than the crease) at a point where the ring it came from turned gently: a curve made into corners. */
function makesCreases(ring: readonly Pt[], kept: readonly Pt[]): boolean {
  const at = new Map<Pt, number>(ring.map((p, i) => [p, i]))
  return kept.some((p, j) => {
    const i = at.get(p)!
    const before = turnAt(ring[(i + ring.length - 1) % ring.length]!, p, ring[(i + 1) % ring.length]!)
    const after = turnAt(kept[(j + kept.length - 1) % kept.length]!, p, kept[(j + 1) % kept.length]!)
    return after > CREASE && before <= CREASE
  })
}

/** The turn, in radians, above which two faces meeting make a line in a drawing: the line crate's crease angle, 15 degrees. */
const CREASE = (15 * Math.PI) / 180 + 1e-6

/** A ring given outer-counter-clockwise or hole-clockwise: reversed when it runs the other way. */
function turned(ring: readonly Pt[], counterClockwise: boolean): Pt[] {
  return (twiceArea(ring) > 0) === counterClockwise ? [...ring] : [...ring].reverse()
}

/** A ring turned to run counter-clockwise. */
export const counterClockwise = (ring: readonly Pt[]): Pt[] => turned(ring, true)

/** The footprints of several outlines joined (`polygon-clipping`, MIT): one footprint for each piece that results, holes kept. */
export function footprintsOf(outlines: readonly (readonly Pt[])[]): Footprint[] {
  const polygons: Polygon[] = outlines.filter((ring) => ring.length >= 3 && twiceArea(ring) !== 0).map((ring) => [closed(turned(ring, true))])
  if (polygons.length === 0) return []
  let joined: MultiPolygon
  try {
    joined = polygonClipping.union(polygons[0]!, ...polygons.slice(1))
  } catch {
    // The joining failed on numbers too near to tell apart: each outline stands as it is.
    joined = polygons
  }
  return joined.map((polygon) =>
    polygon.map((ring, i) => turned(ring.slice(0, -1).map((p): Pt => [p[0]!, p[1]!]), i === 0))
  )
}

/** A ring closed on its first point, as `polygon-clipping` reads it. */
function closed(ring: readonly (readonly number[])[]): [number, number][] {
  const points = ring.map((p): [number, number] => [p[0]!, p[1]!])
  const first = points[0]!
  const last = points[points.length - 1]!
  return first[0] === last[0] && first[1] === last[1] ? points : [...points, first]
}

/** A footprint with every ring simplified within `eps`; a hole left with no area is dropped, and a footprint whose outer ring has none is `null`. */
export function simplifyFootprint(footprint: Footprint, eps: number, keepSmooth = false): Footprint | null {
  const rings = footprint.map((ring) => simplifyRing(ring, eps, keepSmooth))
  const outer = rings[0]!
  if (outer.length < 3 || twiceArea(outer) === 0) return null
  return [outer, ...rings.slice(1).filter((hole) => hole.length >= 3 && Math.abs(twiceArea(hole)) > 0)]
}

const whole = (metres: number): number => Math.round(metres * MICROMETRES_PER_METRE) + 0

/** Whether three whole-micrometre points lie on one line, worked out exactly. */
function straight(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): boolean {
  return BigInt(b[0] - a[0]) * BigInt(c[1] - b[1]) === BigInt(b[1] - a[1]) * BigInt(c[0] - b[0])
}

/** A ring in whole micrometres without repeated points or points on the line between their neighbours. */
const tidyRing = (ring: readonly Pt[]): [number, number][] => tidyWhole(ring.map((p): [number, number] => [whole(p[0]), whole(p[1])]))

const area = (ring: readonly (readonly [number, number])[]): number => twiceArea(ring)

/** The footprint's rings in whole micrometres, tidied; null when its outer ring has no area. Holes with none are dropped. */
function wholeRings(footprint: Footprint): [number, number][][] | null {
  const rings = footprint.map((ring) => tidyRing(ring))
  const outer = rings[0]
  if (outer === undefined || outer.length < 3 || area(outer) === 0) return null
  return [outer, ...rings.slice(1).filter((hole) => hole.length >= 3 && area(hole) !== 0)]
}

/**
 * An upright block, a footprint solid from `bottom` to `top` metres, as the faces of the line
 * scene: its top, its bottom and a side on each edge of each ring, every outer ring seen from the
 * front counter-clockwise and every hole clockwise. A block with no height or no area gives none.
 *
 * `lid` and `floor` are the parts of the top and of the bottom that show, where another block
 * covers the rest (the footprints of a stack, each over the next): left out, the whole footprint.
 */
export function prismFaces(footprint: Footprint, bottom: number, top: number, shows: { readonly lid?: readonly Footprint[]; readonly floor?: readonly Footprint[] } = {}): Vec3[][][] {
  const [low, high] = [whole(bottom), whole(top)]
  if (high <= low) return []
  const all = wholeRings(footprint)
  if (all === null) return []
  const at = (ring: readonly (readonly [number, number])[], z: number): Vec3[] => ring.map(([x, y]): Vec3 => [x, y, z])
  const faces: Vec3[][][] = []
  for (const region of shows.lid ?? [footprint]) {
    const rings = wholeRings(region)
    if (rings !== null) faces.push(rings.map((ring) => at(ring, high)))
  }
  for (const region of shows.floor ?? [footprint]) {
    const rings = wholeRings(region)
    if (rings !== null) faces.push(rings.map((ring) => at([...ring].reverse(), low)))
  }
  // The outer ring runs counter-clockwise and a hole clockwise, so the outside of the solid lies to the right of each edge of both.
  for (const ring of all) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      faces.push([[[a[0], a[1], low], [b[0], b[1], low], [b[0], b[1], high], [a[0], a[1], high]]])
    })
  }
  return faces
}

const polygonOf = (footprint: Footprint): Polygon => footprint.map((ring) => closed(ring))

/** What of the footprints `from` lies outside the footprints `taken`: the part of a block's top or bottom another block does not cover. */
export function uncovered(from: readonly Footprint[], taken: readonly Footprint[]): Footprint[] {
  if (taken.length === 0 || from.length === 0) return [...from]
  const mine = from.map(polygonOf)
  let left: MultiPolygon
  try {
    left = polygonClipping.difference(polygonClipping.union(mine[0]!, ...mine.slice(1)), ...taken.map(polygonOf))
  } catch {
    // Numbers too near to tell apart: the whole of it is drawn, and the crate drops what lies against what.
    return [...from]
  }
  return left.map((polygon) => polygon.map((ring, i) => turned(ring.slice(0, -1).map((p): Pt => [p[0]!, p[1]!]), i === 0)))
}

/** Where an axis-aligned face lies and which way it looks; null for a face in any other plane, or one that is not flat. */
function flatKey(face: readonly (readonly Vec3[])[]): { axis: 0 | 1 | 2; sign: 1 | -1; at: number } | null {
  const ring = face[0]!
  let [nx, ny, nz] = [0n, 0n, 0n]
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length]!
    const [ax, ay, az] = [BigInt(a[0]), BigInt(a[1]), BigInt(a[2])]
    const [bx, by, bz] = [BigInt(b[0]), BigInt(b[1]), BigInt(b[2])]
    nx += (ay - by) * (az + bz)
    ny += (az - bz) * (ax + bx)
    nz += (ax - bx) * (ay + by)
  })
  const n = [nx, ny, nz]
  if (n.filter((v) => v !== 0n).length !== 1) return null
  const axis = n.findIndex((v) => v !== 0n) as 0 | 1 | 2
  const at = ring[0]![axis]
  if (!face.every((r) => r.every((p) => p[axis] === at))) return null
  return { axis, sign: n[axis]! > 0n ? 1 : -1, at }
}

interface Group {
  readonly axis: 0 | 1 | 2
  readonly sign: 1 | -1
  readonly at: number
  readonly members: (readonly Vec3[])[][]
}

/**
 * The faces with those that lie in one axis-aligned plane, looking the same way, joined into one
 * face with its holes where they touch or overlap (`polygon-clipping`, MIT), so a seam between
 * two blocks' sides is no line: the line crate lets what lies behind a seam show through. A face
 * in any other plane stays as it is. A joined face stands where its first member stood.
 */
export function joinFlat(faces: readonly (readonly (readonly Vec3[])[])[]): Vec3[][][] {
  const entries: ({ single: Vec3[][] } | { key: string })[] = []
  const groups = new Map<string, Group>()
  for (const face of faces) {
    const flat = flatKey(face)
    if (flat === null) {
      entries.push({ single: face as Vec3[][] })
      continue
    }
    const key = `${flat.axis}${flat.sign}:${flat.at}`
    const group = groups.get(key)
    if (group !== undefined) group.members.push(face as (readonly Vec3[])[])
    else {
      groups.set(key, { ...flat, members: [face as (readonly Vec3[])[]] })
      entries.push({ key })
    }
  }
  const out: Vec3[][][] = []
  for (const entry of entries) {
    if ('single' in entry) out.push(entry.single)
    else {
      const group = groups.get(entry.key)!
      if (group.members.length === 1) out.push(group.members[0] as Vec3[][])
      else out.push(...unionFlat(group))
    }
  }
  return out
}

function unionFlat(group: Group): Vec3[][][] {
  const [u, v] = group.axis === 0 ? [1, 2] : group.axis === 1 ? [2, 0] : [0, 1]
  // Seen along the axis from its positive side every ring of a face that looks that way runs counter-clockwise; the other way round, clockwise.
  const flat = (ring: readonly Vec3[]): [number, number][] => {
    const points = ring.map((p): [number, number] => [p[u!]!, p[v!]!])
    return group.sign > 0 ? points : points.reverse()
  }
  const polygons: Polygon[] = group.members.map((face) => face.map((ring) => closed(flat(ring))))
  let joined: MultiPolygon
  try {
    joined = polygonClipping.union(polygons[0]!, ...polygons.slice(1))
  } catch {
    return group.members as Vec3[][][]
  }
  const lift = (p: readonly [number, number]): Vec3 => {
    const point = [0, 0, 0]
    point[group.axis] = group.at
    point[u!] = p[0]
    point[v!] = p[1]
    return point as unknown as Vec3
  }
  const faces: Vec3[][][] = []
  for (const polygon of joined) {
    const rings = polygon.map((ring, i) => {
      const open = ring.slice(0, -1).map((p): [number, number] => [Math.round(p[0]!) + 0, Math.round(p[1]!) + 0])
      const oriented = turned(open, i === 0)
      return tidyWhole(group.sign > 0 ? oriented : [...oriented].reverse()).map(lift)
    })
    const [outer, ...holes] = rings
    if (outer === undefined || outer.length < 3) continue
    faces.push([outer, ...holes.filter((hole) => hole.length >= 3)])
  }
  return faces
}

/** A ring of whole numbers without repeated points or points on the line between their neighbours. */
function tidyWhole(ring: readonly (readonly [number, number])[]): [number, number][] {
  let points = ring.map((p): [number, number] => [p[0], p[1]])
  for (let changed = true; changed && points.length >= 3; ) {
    changed = false
    const kept = points.filter((p, i) => {
      const before = points[(i + points.length - 1) % points.length]!
      const after = points[(i + 1) % points.length]!
      const repeats = (p[0] === before[0] && p[1] === before[1]) || (p[0] === after[0] && p[1] === after[1])
      return !repeats && !straight(before, p, after)
    })
    if (kept.length !== points.length) {
      points = kept
      changed = true
    }
  }
  return points
}
