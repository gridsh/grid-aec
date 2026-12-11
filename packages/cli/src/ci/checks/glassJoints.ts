/**
 * QAR-26: where glass meets a solid wall. A glazed wall (its type `glazed`: a curtain wall, a
 * glass partition) that meets a solid wall on a mitre, or that runs into a solid wall's thickness
 * or past it (or a solid wall into the glass's), warns: neither is a joint that can be built as
 * drawn. A glazed wall that stops square against a solid wall's face, or at its end in line, and
 * glass meeting glass, give nothing.
 *
 * The walls are read as the plan draws them: each with its corners joined as the drawing, the
 * sections and the 3D model join them (`wallJoints`). So a mitre is a corner where the glass's end
 * and the solid wall's end are both cut on the angle, along one line; and an overlap is a piece of
 * floor both walls' drawn shapes take, more than `glassJoint` deep. A wall that ends on another's
 * centre line is drawn stopped at its face, and is no overlap.
 *
 * One finding per joint, naming the glass and the solid wall by their tags (SHT-67) and ids, the
 * floor and the point, and where the glass, or the solid wall, would end to meet the other's face.
 */
import {
  curveFault,
  floorOf,
  isGuardWall,
  planInState,
  pointSaid,
  tolerance,
  wallFrameAt,
  wallCurve,
  wallGlazed,
  wallJoints,
  wallLength,
  wallPolygon,
  wallPointAt,
  SQUARE_ENDS,
  type Vec2,
  type WallEnds,
} from '@ongrid/floorplan/geometry'
import { inRing, ringOf } from '@ongrid/floorplan/geometry/polygons'
import { wallTagsOn } from '@ongrid/floorplan/geometry/wallTags'
import { name, said, type Value } from '@ongrid/floorplan/messages'
import type { Wall } from '@ongrid/floorplan/types/floorplan'
import { showLength } from '@ongrid/floorplan/types/units'
import type { Pair } from 'polygon-clipping'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

const CODE = 'wall/glass-joint'

type End = 'start' | 'end'
const ENDS: readonly End[] = ['start', 'end']

/** A wall as this check reads it: its shape as drawn, its box, and its ends. */
interface Drawn {
  readonly wall: Wall
  readonly ring: Pair[]
  readonly box: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
  readonly ends: WallEnds | undefined
  readonly length: number
}

function drawn(wall: Wall, ends: WallEnds | undefined): Drawn {
  const ring = ringOf(wallPolygon(wall, ends ?? SQUARE_ENDS))
  const xs = ring.map((p) => p[0])
  const ys = ring.map((p) => p[1])
  return { wall, ring, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, ends, length: wallLength(wall) }
}

const near = (a: Drawn['box'], b: Drawn['box'], by: number): boolean => a.x0 <= b.x1 + by && b.x0 <= a.x1 + by && a.y0 <= b.y1 + by && b.y0 <= a.y1 + by

/** Where an end of a wall's axis is, and the way into the wall from it. */
function endOf(part: Drawn, end: End): { readonly at: Vec2; readonly into: Vec2 } {
  const s = end === 'start' ? 0 : part.length
  const frame = wallFrameAt(part.wall, s)
  return { at: wallPointAt(part.wall, s), into: end === 'start' ? frame.dir : { x: -frame.dir.x, y: -frame.dir.y } }
}

/** Whether a wall's end is cut on the angle as drawn: its two faces reach past the axis's end by different lengths. */
function angled(part: Drawn, end: End): boolean {
  const reach = part.ends?.[end]
  return reach !== undefined && Math.abs(reach.left - reach.right) > tolerance('glassJoint')
}

/** The point of a ring nearest `p`, by how far: zero inside it. */
function outside(p: Vec2, ring: readonly Pair[]): number {
  if (inRing(p, ring)) return 0
  let least = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]!
    const [bx, by] = ring[i]!
    const dx = bx - ax
    const dy = by - ay
    const l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / l2))
    least = Math.min(least, Math.hypot(p.x - (ax + t * dx), p.y - (ay + t * dy)))
  }
  return least
}

/**
 * How far from a wall's end, back along its axis, the face of `target` on its side lies: where the
 * wall would end to stop square against that face. A straight target's face is its line; on a
 * curved one, the last crossing of its drawn shape along the axis. Null where the axis runs along
 * the face.
 */
function toFace(at: Vec2, into: Vec2, target: Drawn, most: number): number | null {
  if (wallCurve(target.wall) === null) {
    const frame = wallFrameAt(target.wall, 0)
    const across = into.x * frame.normal.x + into.y * frame.normal.y
    if (Math.abs(across) < tolerance('parallel')) return null
    const side = Math.sign(across) * (target.wall.thickness / 2)
    const off = (at.x - frame.point.x) * frame.normal.x + (at.y - frame.point.y) * frame.normal.y
    return (side - off) / across
  }
  let far = 0
  const ring = target.ring
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = { x: ring[j]![0], y: ring[j]![1] }
    const edge = { x: ring[i]![0] - a.x, y: ring[i]![1] - a.y }
    const turn = into.x * edge.y - into.y * edge.x
    if (Math.abs(turn) < tolerance('parallel')) continue
    const off = { x: a.x - at.x, y: a.y - at.y }
    const t = (off.x * edge.y - off.y * edge.x) / turn
    const u = (off.x * into.y - off.y * into.x) / turn
    if (u < 0 || u > 1 || t > most) continue
    if (t > far) far = t
  }
  return far
}

const along = (at: Vec2, into: Vec2, by: number): Vec2 => ({ x: at.x + into.x * by, y: at.y + into.y * by })

/** A glass and a solid wall that meet badly: on a mitre, or one running into the other. */
type Meeting =
  | { readonly kind: 'mitre'; readonly at: Vec2; readonly glassEnd: End }
  | { readonly kind: 'overlap'; readonly runner: 'glass' | 'solid'; readonly end: End | null; readonly at: Vec2; readonly by: number; readonly stop: Vec2 | null }

function mitres(glass: Drawn, solid: Drawn): Meeting[] {
  const found: Meeting[] = []
  for (const end of ENDS) {
    if (!angled(glass, end)) continue
    const g = endOf(glass, end)
    for (const other of ENDS) {
      const s = endOf(solid, other)
      if (Math.hypot(g.at.x - s.at.x, g.at.y - s.at.y) > tolerance('joint') || !angled(solid, other)) continue
      found.push({ kind: 'mitre', at: g.at, glassEnd: end })
      break
    }
  }
  return found
}

/**
 * The overlaps of a glass and a solid wall as drawn: an end of one (the middle of its end as the
 * corner cuts it) inside the other's shape, by how far it runs past the other's face; else, where
 * the glass crosses the solid wall, the length of glass inside it.
 */
function overlaps(glass: Drawn, solid: Drawn): Meeting[] {
  const most = tolerance('glassJoint')
  const found: Meeting[] = []
  for (const [runner, part, other] of [['glass', glass, solid], ['solid', solid, glass]] as const) {
    for (const end of ENDS) {
      const { at, into } = endOf(part, end)
      const reach = part.ends?.[end]
      const tip = along(at, into, reach === undefined ? 0 : -(reach.left + reach.right) / 2)
      if (outside(tip, other.ring) > most) continue
      const by = toFace(tip, into, other, part.length)
      if (by === null || by <= most) continue
      found.push({ kind: 'overlap', runner, end, at: tip, by, stop: along(tip, into, by) })
    }
  }
  if (found.length > 0) return found
  // Neither ends in the other: a straight glass that crosses a straight solid wall runs through
  // its whole thickness, measured along the glass.
  if (wallCurve(glass.wall) !== null || wallCurve(solid.wall) !== null) return []
  const g = wallFrameAt(glass.wall, 0)
  const w = wallFrameAt(solid.wall, 0)
  const turn = g.dir.x * w.dir.y - g.dir.y * w.dir.x
  if (Math.abs(turn) < tolerance('parallel')) return []
  const off = { x: w.point.x - g.point.x, y: w.point.y - g.point.y }
  const onGlass = (off.x * w.dir.y - off.y * w.dir.x) / turn
  const onSolid = (off.x * g.dir.y - off.y * g.dir.x) / turn
  if (onGlass <= most || onGlass >= glass.length - most || onSolid <= most || onSolid >= solid.length - most) return []
  return [{ kind: 'overlap', runner: 'glass', end: null, at: along(g.point, g.dir, onGlass), by: solid.wall.thickness / Math.abs(turn), stop: null }]
}

/** A wall as a finding names it: its tag where it is, then its id. */
function tagged(context: CiContext, wall: Wall, station: number, key: 'ci.thing.glassWall' | 'ci.thing.wallTagged'): Value {
  const tags = wallTagsOn(context.plan, floorOf(wall)).filter((t) => t.wall === wall.id)
  const slack = tolerance('glassJoint')
  const tag = tags.find((t) => station >= t.from - slack && station <= t.to + slack) ?? tags[0]
  if (tag === undefined) return key === 'ci.thing.glassWall' ? said('thing.wall', { id: name(wall.id) }) : name(wall.id)
  return said(key, { tag: tag.tag, id: name(wall.id) })
}

/** Where along a wall's axis a point lies, for the tag of the segment it is on. */
function stationOf(part: Drawn, end: End | null, p: Vec2): number {
  if (end !== null) return end === 'start' ? 0 : part.length
  const frame = wallFrameAt(part.wall, 0)
  return Math.max(0, Math.min(part.length, (p.x - frame.point.x) * frame.dir.x + (p.y - frame.point.y) * frame.dir.y))
}

function meetingFinding(context: CiContext, glass: Drawn, solid: Drawn, meeting: Meeting): CiFinding {
  const show = (metres: number): string => showLength(metres, context.display)
  const point = (p: Vec2): string => spoken(pointSaid(showLength(p.x, context.display, { unit: false }), showLength(p.y, context.display, { unit: false })))
  const floor = spoken(context.floor(floorOf(glass.wall)))
  const glassEnd = meeting.kind === 'mitre' ? meeting.glassEnd : meeting.runner === 'glass' ? meeting.end : null
  const solidEnd = meeting.kind === 'overlap' && meeting.runner === 'solid' ? meeting.end : null
  const about = tagged(context, glass.wall, stationOf(glass, glassEnd, meeting.at), 'ci.thing.glassWall')
  const other = spoken(tagged(context, solid.wall, stationOf(solid, solidEnd, meeting.at), 'ci.thing.wallTagged'))
  let found: string
  let fits: string
  if (meeting.kind === 'mitre') {
    found = words('ci.found.glassMitre', { other, point: point(meeting.at), floor })
    const { at, into } = endOf(glass, meeting.glassEnd)
    const by = toFace(at, into, solid, glass.length)
    fits = by !== null && by > tolerance('glassJoint') ? words('ci.fits.glassStop', { point: point(along(at, into, by)), other }) : words('ci.fits.glassJoint')
  } else if (meeting.runner === 'glass') {
    found = words('ci.found.glassOverlap', { by: show(meeting.by), other, point: point(meeting.at), floor })
    fits = meeting.stop === null ? words('ci.fits.glassJoint') : words('ci.fits.glassStop', { point: point(meeting.stop), other })
  } else {
    found = words('ci.found.solidOverlap', { by: show(meeting.by), other, point: point(meeting.at), floor })
    fits = meeting.stop === null ? words('ci.fits.glassJoint') : words('ci.fits.solidStop', { point: point(meeting.stop), other })
  }
  return finding({ code: CODE, severity: 'warn', where: [glass.wall.id, solid.wall.id], about, found, fits, fix: fixOf(CODE) })
}

export const glassJointsCheck: CiCheck = {
  name: words('ci.check.glassJoints'),
  run(context) {
    const plan = context.plan
    if (!plan.walls.some((wall) => wall.virtual !== true && wallGlazed(plan, wall))) return []
    // The parts the plan's check could not draw are left out, as `grid check` leaves them; the
    // walls are the building after the work.
    const broken = new Set(context.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.id))
    const walls = planInState(plan, 'after').walls.filter(
      (wall) => !broken.has(wall.id) && wall.virtual !== true && !isGuardWall(wall) && wall.thickness > 0 && curveFault(wall) === null,
    )
    const joints = wallJoints(walls, plan)
    const glass: Drawn[] = []
    const solid: Drawn[] = []
    for (const wall of walls) (wallGlazed(plan, wall) ? glass : solid).push(drawn(wall, joints.get(wall.id)))
    const slack = tolerance('glassJoint')
    const findings: CiFinding[] = []
    for (const g of glass) {
      for (const s of solid) {
        if (floorOf(g.wall) !== floorOf(s.wall) || !near(g.box, s.box, slack)) continue
        const mitred = mitres(g, s)
        const meetings = mitred.length > 0 ? mitred : overlaps(g, s)
        for (const meeting of meetings) findings.push(meetingFinding(context, g, s, meeting))
      }
    }
    return findings
  },
}
