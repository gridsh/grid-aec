/**
 * Party walls in elevation (SHT-59): what tells the houses of a terrace apart on a facade.
 *
 * A row of houses drawn on shared floors, each house's rooms between separating walls (C23),
 * would otherwise read on a facade as one block under one roof. Where a separating wall meets
 * the side's face, a party wall line is drawn up the facade and through the roof:
 *
 * - **which walls**: a separating wall, not virtual and not curved, that runs toward the side
 *   more than across it, and whose end on that side lies on an edge of its floor's outline that
 *   faces the side, no further inside it than the floor's thickest wall (as a wall's face is
 *   found on the outline, `facade.ts`);
 * - **carried up the facade**: the walls are grouped by where they stand across the facade
 *   (within the wall's thickness), and a group is drawn only when every floor with a wall face
 *   across that point has one of them, so a house's party wall from the ground to the roof is
 *   drawn and a flat's separating wall under a floor without one is not;
 * - **its foot and its top** are read from the faces the facade already holds at that point:
 *   from the lowest of those floors' faces to the highest point of them there, the roof's ridge
 *   over the line on a pitched roof, its top or its parapet on a flat one. So a roof per house
 *   is the floor's roof drawn divided at each party wall, never a roof shape of its own;
 * - **an upstand** where the top floor of the group states a `parapet` (LVL-4, the field a
 *   sloped roof otherwise leaves unused): the party wall rises past the roof by that much, a face
 *   of kind `parapet` as wide as the wall, from the roof's lowest point over the line to its
 *   highest plus the parapet, drawn just after that floor's roof faces, so the silhouette and
 *   the parapet's level mark take it.
 *
 * Pure, and never throws: a plan with no such wall gets nothing.
 */

import type { FacadeFace } from './facade'
import type { FloorPlan, Wall } from './plan'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** SHT-59: a party wall as a facade shows it: a line up the facade and through the roof. */
export interface FacadePartyWall {
  /** The separating walls it stands for, one a floor, lowest floor first. */
  readonly walls: readonly string[]
  /** Its middle across the facade, and its width across it (the wall's thickness), in metres. */
  readonly u: number
  readonly u0: number
  readonly u1: number
  /** Its foot and its top, the roof's top over it, from the ground floor's floor level. */
  readonly bottom: number
  readonly top: number
  /** The top of its upstand past the roof, where the top floor states a parapet; else null. */
  readonly upstand: number | null
}

/** An edge of a floor's outline that faces the side: from `a`, along `e`, `length` long. */
export interface FacingEdge {
  readonly a: Vec2
  readonly e: Vec2
  readonly length: number
}

/** What the facade read on each floor: its outline's edges facing the side, its solid walls, its thickest. */
export interface FloorFront {
  readonly floor: string
  readonly edges: readonly FacingEdge[]
  readonly walls: readonly Wall[]
  readonly thickest: number
}

const dot = (p: Vec2, d: Vec2): number => p.x * d.x + p.y * d.y
const fine = (metres: number): number => Number(metres.toFixed(6)) + 0

/** Where a separating wall meets the side, across the facade. */
interface Meeting {
  readonly floor: string
  readonly wall: string
  readonly u: number
  readonly half: number
}

/** The separating walls of a floor meeting the side's face. */
function meetingsOn(front: FloorFront, direction: Vec2, across: Vec2): Meeting[] {
  const out: Meeting[] = []
  const reach = front.thickest + tolerance('facadeOnFace')
  for (const wall of front.walls) {
    if (wall.kind !== 'separating' || wall.arc !== undefined) continue
    const run = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
    const length = Math.hypot(run.x, run.y)
    if (!(length > tolerance('noLength'))) continue
    const toward = Math.abs(dot(run, direction)) / length
    const sideways = Math.abs(dot(run, across)) / length
    if (toward <= sideways) continue
    const ends = [wall.start, wall.end].map(([x, y]) => ({ x, y }))
    const end = dot(ends[0]!, direction) >= dot(ends[1]!, direction) ? ends[0]! : ends[1]!
    const onEdge = front.edges.some((edge) => {
      const t = (end.x - edge.a.x) * edge.e.x + (end.y - edge.a.y) * edge.e.y
      const inside = -((end.x - edge.a.x) * edge.e.y - (end.y - edge.a.y) * edge.e.x)
      return t >= -reach && t <= edge.length + reach && inside >= -tolerance('facadeOnFace') && inside <= reach
    })
    if (!onEdge) continue
    // Its width across the view: the wall's thickness seen at its slant.
    out.push({ floor: front.floor, wall: wall.id, u: dot(end, across), half: wall.thickness / 2 / toward })
  }
  return out
}

/** The lowest and highest point of a face's outline over `u`, or null when it does not reach it. */
function spanAt(face: FacadeFace, u: number, near: number): { low: number; high: number } | null {
  if (u < face.u0 - near || u > face.u1 + near) return null
  const at = Math.min(Math.max(u, face.u0), face.u1)
  const zs: number[] = []
  const ring = face.outline
  for (let i = 0; i < ring.length; i++) {
    const [ua, za] = ring[i]!
    const [ub, zb] = ring[(i + 1) % ring.length]!
    if (Math.abs(ub - ua) <= tolerance('noLength')) {
      if (Math.abs(ua - at) <= near) zs.push(za, zb)
      continue
    }
    if (at < Math.min(ua, ub) || at > Math.max(ua, ub)) continue
    zs.push(za + ((zb - za) * (at - ua)) / (ub - ua))
  }
  return zs.length === 0 ? null : { low: Math.min(...zs), high: Math.max(...zs) }
}

const ROOF_KINDS: ReadonlySet<FacadeFace['kind']> = new Set(['roof', 'roof-plane'])

/**
 * SHT-59: the party walls of a facade and the faces of their upstands, each with the index of the
 * face it is drawn after. See the module's header.
 */
export function facadePartyWalls(
  plan: FloorPlan,
  fronts: readonly FloorFront[],
  faces: readonly FacadeFace[],
  direction: Vec2,
  across: Vec2
): { lines: FacadePartyWall[]; upstands: { after: number; face: FacadeFace }[] } {
  const none = { lines: [], upstands: [] }
  try {
    const meetings = fronts.flatMap((front) => meetingsOn(front, direction, across)).sort((a, b) => a.u - b.u)
    if (meetings.length === 0) return none
    // Grouped by where they stand across the facade: within the wall's thickness of each other.
    const groups: Meeting[][] = []
    for (const meeting of meetings) {
      const last = groups[groups.length - 1]
      if (last !== undefined && meeting.u - last[0]!.u <= Math.max(meeting.half, last[0]!.half)) last.push(meeting)
      else groups.push([meeting])
    }
    const near = tolerance('facadeOnFace')
    const order = new Map(fronts.map((f, i) => [f.floor, i]))
    const lines: FacadePartyWall[] = []
    const upstands: { after: number; face: FacadeFace }[] = []
    for (const group of groups) {
      const u = group.reduce((sum, m) => sum + m.u, 0) / group.length
      const half = Math.max(...group.map((m) => m.half))
      const floorsHere = new Set(group.map((m) => m.floor))
      // Carried up the facade: every floor with a wall face across it has one of the walls.
      const walled = new Set(faces.filter((f) => f.kind === 'wall' && f.u0 <= u + near && f.u1 >= u - near).map((f) => f.floor))
      if (walled.size === 0 || [...walled].some((floor) => !floorsHere.has(floor))) continue
      const own = faces.filter((f) => floorsHere.has(f.floor) && f.kind !== 'item' && f.kind !== 'column')
      const spans = own.map((f) => spanAt(f, u, near))
      const reached = spans.filter((s): s is { low: number; high: number } => s !== null)
      if (reached.length === 0) continue
      const bottom = Math.min(...reached.map((s) => s.low))
      const top = Math.max(...reached.map((s) => s.high))
      const ordered = [...floorsHere].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
      const walls = ordered.flatMap((floor) => group.filter((m) => m.floor === floor).map((m) => m.wall)).filter((id, i, all) => all.indexOf(id) === i)
      // An upstand where the top floor of the group states its parapet, over that floor's roof.
      const topFloor = ordered[ordered.length - 1]!
      const parapet = (plan.floors ?? []).find((f) => f.id === topFloor)?.parapet
      let upstand: number | null = null
      if (parapet !== undefined && Number.isFinite(parapet) && parapet > 0) {
        const roofs = own.map((f, i) => ({ f, i: faces.indexOf(f), s: spans[i] })).filter(({ f, s }) => f.floor === topFloor && ROOF_KINDS.has(f.kind) && s !== null && s !== undefined)
        if (roofs.length > 0) {
          const low = Math.min(...roofs.map(({ s }) => s!.low))
          const high = Math.max(...roofs.map(({ s }) => s!.high))
          upstand = fine(high + parapet)
          const front = roofs.reduce((best, r) => (r.f.depth < best.f.depth ? r : best))
          const [u0, u1] = [fine(u - half), fine(u + half)]
          const wall = group.find((m) => m.floor === topFloor)!.wall
          const outline: [number, number][] = [
            [u0, fine(low)],
            [u1, fine(low)],
            [u1, upstand],
            [u0, upstand]
          ]
          upstands.push({
            after: Math.max(...roofs.map(({ i }) => i)),
            face: { kind: 'parapet', floor: topFloor, wall, u0, u1, bottom: fine(low), top: upstand, outline, depth: front.f.depth, tier: front.f.tier, openings: [], edge: null, roofLines: [] }
          })
        }
      }
      lines.push({ walls, u: fine(u), u0: fine(u - half), u1: fine(u + half), bottom: fine(bottom), top: fine(top), upstand })
    }
    return { lines, upstands }
  } catch {
    return none
  }
}

/** SHT-59: the faces with each upstand put in just after the face it is drawn after. */
export function withUpstands(faces: readonly FacadeFace[], upstands: readonly { after: number; face: FacadeFace }[]): FacadeFace[] {
  if (upstands.length === 0) return [...faces]
  const out: FacadeFace[] = []
  faces.forEach((face, i) => {
    out.push(face)
    for (const u of upstands) if (u.after === i) out.push(u.face)
  })
  return out
}
