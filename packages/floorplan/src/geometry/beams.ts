/**
 * SHT-42: downstand beams on a structural grid's lines, services zones, and the lowest soffit a
 * room's clear height is measured to.
 *
 * A set of a grid's lines may carry beams (`beam` on the set, C25): one along each line it names,
 * from the first line across it to the last (`gridLineSpans`), `depth` deep and `width` wide
 * (unstated, `beamWidth`), under the ceiling of each floor it names (unstated, the grid's floors).
 * A beam hangs from the underside of the slab or flat roof over its floor at its middle
 * (`undersideOver`, as a column stands up to it, VEW-90), else from its storey's top.
 *
 * A floor or a room may keep a services zone (`servicesZone`), metres under that underside: its
 * lower edge is a soffit too. A room's lowered ceiling zones (LVL-4) are soffits at their own
 * heights. A room's lowest soffit is the lowest of its ceiling, every beam over it (one that takes
 * more than `areaReported` of its floor), its services zone and its lowered zones; the height from
 * its own floor to it is its clear height under the lowest soffit.
 *
 * The hook for a clear height a plan states on a floor or a room (another change's `clearHeight`):
 * `soffitUnder` gives the level, over the floor's level, of the lowest soffit there, or null when
 * nothing hangs below the underside; a stated clear height is set under the lower of that and the
 * eaves or underside it already reads.
 *
 * Pure: derived, nothing stored. Never throws: a beam that cannot be laid out is left out.
 */
import type { Floor, FloorPlan, Room } from './plan'
import { indexPlan } from './plan'
import { floorOf, planFloors, planForFloor } from './floors'
import { floorElevations, undersideOver } from './elevations'
import { planEnvelope } from './envelope'
import { gridLineSpans } from './structuralGrid'
import { tryRoomShape } from './room'
import { roomFloorOffset } from './steps'
import { intersectionArea, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import { length, sub, type Vec2 } from './vec2'

/** A downstand beam laid out: where it runs on the plan and the levels of its top and underside. */
export interface PlanBeam {
  /** `<grid>:<line>@<floor>`: the grid's id, the line's name and the floor it hangs over. */
  readonly id: string
  readonly grid: string
  readonly line: string
  readonly set: 'x' | 'y'
  readonly floor: string
  /** The line it runs along, from the first line across it to the last. */
  readonly path: readonly Vec2[]
  /** Its footprint: one rectangle along each straight piece of its path, counter-clockwise. */
  readonly pieces: readonly (readonly Vec2[])[]
  readonly width: number
  readonly depth: number
  /** Its top, the underside it hangs from, and its own underside, in metres from the datum. */
  readonly top: number
  readonly bottom: number
}

/** What a soffit is: a beam's underside, a services zone's lower edge, a lowered ceiling zone or the ceiling. */
export type SoffitKind = 'beam' | 'services' | 'lowered' | 'ceiling'

export interface Soffit {
  readonly kind: SoffitKind
  /** The beam's id, the room's or floor's whose services zone it is, the lowered zone's name (else its place in the list) or the room's. */
  readonly id: string
  /** Its height over the room's own floor, in metres. */
  readonly height: number
}

/** A room's ceiling and what hangs under it, each as a height over the room's own floor. */
export interface RoomSoffit {
  readonly room: string
  readonly floor: string
  /** Its ceiling: its stated height, else its storey's top less its floor's offset. */
  readonly ceiling: number
  /** The beams over it, each with its underside over the room's floor, lowest first. */
  readonly beams: readonly Soffit[]
  /** Its services zone's lower edge (its own, else its floor's), or null. */
  readonly services: Soffit | null
  /** The lowest of all of them: the soffit its clear height is measured to. */
  readonly lowest: Soffit
}

const positive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0

/** Whether the plan states anything this module reads: a beam on a grid's lines, or a services zone. */
export function hasSoffits(plan: FloorPlan): boolean {
  return (
    (plan.grids ?? []).some((grid) => grid.x.beam !== undefined || grid.y.beam !== undefined) ||
    (plan.floors ?? []).some((floor) => positive(floor.servicesZone)) ||
    plan.rooms.some((room) => positive(room.servicesZone))
  )
}

/** The rectangle `half` either side of the piece from a to b, counter-clockwise; null when it has no length. */
function pieceOf(a: Vec2, b: Vec2, half: number): Vec2[] | null {
  const along = length(sub(b, a))
  if (!(along > tolerance('noLength'))) return null
  const nx = (-(b.y - a.y) / along) * half
  const ny = ((b.x - a.x) / along) * half
  return [
    { x: a.x + nx, y: a.y + ny },
    { x: a.x - nx, y: a.y - ny },
    { x: b.x - nx, y: b.y - ny },
    { x: b.x + nx, y: b.y + ny }
  ]
}

/** Every beam the grids' lines carry, grid by grid, x lines then y lines, floor by floor in the plan's order. */
export function planBeams(plan: FloorPlan): PlanBeam[] {
  const grids = (plan.grids ?? []).filter((grid) => grid.x.beam !== undefined || grid.y.beam !== undefined)
  if (grids.length === 0) return []
  let floors: Floor[]
  try {
    floors = planFloors(plan)
  } catch {
    return []
  }
  const elevations = floorElevations(plan)
  const over = undersideOver(planEnvelope(plan, { elevations }), elevations)
  const floorIds = floors.map((floor) => floor.id)
  const out: PlanBeam[] = []
  for (const grid of grids) {
    let spans: ReturnType<typeof gridLineSpans>
    try {
      spans = gridLineSpans(grid)
    } catch {
      continue
    }
    for (const span of spans) {
      const beam = grid[span.set].beam
      if (beam === undefined || (beam.lines !== undefined && !beam.lines.some((line) => line.trim() === span.name))) continue
      const width = beam.width ?? limit('beamWidth')
      const pieces = span.path.slice(1).flatMap((b, i) => {
        const piece = pieceOf(span.path[i]!, b, width / 2)
        return piece === null ? [] : [piece]
      })
      if (pieces.length === 0) continue
      const middle = span.path.length === 2 ? { x: (span.path[0]!.x + span.path[1]!.x) / 2, y: (span.path[0]!.y + span.path[1]!.y) / 2 } : span.path[Math.floor(span.path.length / 2)]!
      for (const floor of beam.floors ?? grid.floors ?? floorIds) {
        const storey = elevations.floors.get(floor)
        if (storey === undefined) continue
        const top = over(floor, middle) ?? storey.floorLevel + storey.clearHeight
        out.push({ id: `${grid.id}:${span.name}@${floor}`, grid: grid.id, line: span.name, set: span.set, floor, path: span.path, pieces, width, depth: beam.depth, top, bottom: top - beam.depth })
      }
    }
  }
  return out
}

/** The beams of `beams` over a room's floor (rings: its outline and holes), each taking more than `areaReported` of it. */
function beamsOver(beams: readonly PlanBeam[], floor: string, rings: readonly (readonly Vec2[])[]): PlanBeam[] {
  if (rings.length === 0 || rings[0]!.length < 3) return []
  const room = [rings.map((ring) => ringOf(ring))]
  return beams.filter((beam) => beam.floor === floor && beam.pieces.reduce((sum, piece) => sum + intersectionArea(room, [ringOf(piece)]), 0) > tolerance('areaReported'))
}

/**
 * A room's ceiling and what hangs under it (`beams`, from `planBeams`; worked out when not given).
 * Null for a room whose outline does not close or whose floor has no level.
 */
export function roomSoffit(plan: FloorPlan, room: Room, beams: readonly PlanBeam[] = planBeams(plan)): RoomSoffit | null {
  const floorId = floorOf(room)
  let floor: Floor | undefined
  try {
    floor = planFloors(plan).find((f) => f.id === floorId)
  } catch {
    return null
  }
  const storey = floorElevations(plan).floors.get(floorId)
  if (floor === undefined || storey === undefined) return null
  const offset = roomFloorOffset(room)
  const base = storey.floorLevel + offset
  const ceiling = positive(room.height) ? room.height : storey.clearHeight - offset
  let over: PlanBeam[] = []
  if (beams.some((beam) => beam.floor === floorId)) {
    const shape = tryRoomShape(room, indexPlan(planForFloor(plan, floorId)))
    over = shape === null ? [] : beamsOver(beams, floorId, [shape.polygon, ...shape.holes])
  }
  const beamSoffits: Soffit[] = over.map((beam): Soffit => ({ kind: 'beam', id: beam.id, height: beam.bottom - base })).sort((a, b) => a.height - b.height)
  const zone = positive(room.servicesZone) ? { id: room.id, depth: room.servicesZone } : positive(floor.servicesZone) ? { id: floor.id, depth: floor.servicesZone } : null
  const services: Soffit | null = zone === null ? null : { kind: 'services', id: zone.id, height: storey.clearHeight - zone.depth - offset }
  const lowered: Soffit[] = (room.ceiling?.lowered ?? []).map((z, i): Soffit => ({ kind: 'lowered', id: z.name ?? String(i + 1), height: z.height }))
  let lowest: Soffit = { kind: 'ceiling', id: room.id, height: ceiling }
  for (const soffit of [...beamSoffits, ...(services === null ? [] : [services]), ...lowered]) {
    if (soffit.height < lowest.height - tolerance('lengthEqual')) lowest = soffit
  }
  return { room: room.id, floor: floorId, ceiling, beams: beamSoffits, services, lowest }
}

/**
 * The hook for a stated clear height: the level, in metres over `floor`'s level, of the lowest
 * soffit over the room named (its floor's offset taken in), or over the whole floor when none is
 * named, with what it is; null when nothing hangs below the underside there.
 */
export function soffitUnder(plan: FloorPlan, floor: string, room?: string): { readonly kind: Exclude<SoffitKind, 'ceiling'>; readonly id: string; readonly level: number } | null {
  if (!hasSoffits(plan)) return null
  const beams = planBeams(plan)
  const rooms = plan.rooms.filter((r) => floorOf(r) === floor && (room === undefined || r.id === room))
  let best: { kind: Exclude<SoffitKind, 'ceiling'>; id: string; level: number } | null = null
  for (const r of rooms) {
    const soffit = roomSoffit(plan, r, beams)
    if (soffit === null || soffit.lowest.kind === 'ceiling') continue
    const level = soffit.lowest.height + roomFloorOffset(r)
    if (best === null || level < best.level) best = { kind: soffit.lowest.kind, id: soffit.lowest.id, level }
  }
  return best
}
