/**
 * CNT-78: a named wall type (C24) on one stretch of a wall, or on one room's side, so a long
 * partition can be glass beside one meeting room and plasterboard beside the next.
 *
 * A stretch is the part of a straight wall between two of the walls that meet or cross it, at
 * their centre lines. Named by a room's side, it runs from the junction at one end of the side to
 * the junction at the other; named by `wall` and `stretch`, it is the n-th from the wall's start.
 * The wall is cut there and the piece along the stretch takes the type; the other pieces keep
 * what the wall states. A stretch with a type of its own is a wall of its own, so every reader of
 * a wall (the drawing, the quantities by type, the IFC, rooms text) reads it with no new field.
 *
 * The cutting is the merge's (`edit/merge.ts`): each piece is written as its wall's file states it,
 * the longest keeps the wall's id and identity (CNT-59), every room that named the wall names the
 * pieces beside it, and each door and window moves to the piece it stands in, its place kept.
 *
 * Pure: a survey and the type change's patch in, the patch with the stretch out.
 */
import { cross, dot, sub, tolerance, wallAxis, type Wall } from '@ongrid/floorplan/geometry'
import type { WallType } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import { roomCalled, type Survey } from '../quantities/survey'
import { listed, type OpeningChange, type Patch, type RoomChange } from './edits'
import { cutAt, cutWall, piecesBeside, pieceIds, spanOn, usedIds } from './merge'
import { EditRefused } from './refused'
import { r3 } from './seat'
import { roomSide } from './sideNames'

/** Which stretch: a room's side, or a wall's n-th stretch between the walls that meet it. */
export interface StretchRequest {
  readonly room?: string
  readonly side?: string
  readonly wall?: string
  /** 1 for the first stretch from the wall's start. */
  readonly stretch?: number
}

/** One stretch of a wall: from `lo` to `hi` metres along it from its start. */
export interface Stretch {
  readonly lo: number
  readonly hi: number
  /** The rooms whose outline runs along it, by name. */
  readonly beside: readonly string[]
}

const shortest = (): number => tolerance('stretchShortest')
const floorOf = (wall: Wall): string => wall.floor ?? 'ground'

/**
 * Where along a straight wall the other walls of its floor meet or cross it, at their centre lines,
 * in metres from its start and in order. A wall whose end stops at this wall's face meets it too.
 * Junctions nearer an end, or one another, than the shortest stretch are left out or made one.
 */
export function wallJunctions(plan: Survey['plan'], wall: Wall): number[] {
  const axis = wallAxis(wall)
  const slack = tolerance('wallContact')
  const reach = wall.thickness / 2 + slack
  const found: number[] = []
  for (const other of plan.walls) {
    if (other.id === wall.id || floorOf(other) !== floorOf(wall)) continue
    if (other.arc !== undefined) {
      // A curved wall meets this one at an end of its curve, or not at all.
      for (const end of [other.start, other.end]) {
        const p = { x: end[0], y: end[1] }
        if (Math.abs(cross(axis.dir, sub(p, axis.start))) <= reach) found.push(dot(sub(p, axis.start), axis.dir))
      }
      continue
    }
    const x = wallAxis(other)
    const denom = cross(axis.dir, x.dir)
    if (Math.abs(denom) < tolerance('parallel')) continue
    const t = cross(sub(x.start, axis.start), x.dir) / denom
    const u = cross(sub(x.start, axis.start), axis.dir) / denom
    // Along the other wall, its crossing must lie on it, give or take this wall's half thickness.
    const past = reach / Math.abs(denom)
    if (u >= -past && u <= x.length + past) found.push(t)
  }
  const inside = found.filter((t) => t > shortest() && t < axis.length - shortest()).sort((a, b) => a - b)
  const out: number[] = []
  for (const t of inside) if (out.length === 0 || t - out[out.length - 1]! > shortest()) out.push(t)
  return out
}

/** The rooms whose outline runs along a stretch of the wall, by name. */
function roomsBeside(survey: Survey, wall: Wall, lo: number, hi: number): string[] {
  return survey.rooms.flatMap((room) => {
    const span = spanOn(room, wall)
    return span !== null && Math.min(span.hi, hi) - Math.max(span.lo, lo) > shortest() ? [roomCalled(room.facts)] : []
  })
}

/** A straight wall's stretches between the walls that meet it, from its start. */
export function wallStretches(survey: Survey, wall: Wall): Stretch[] {
  const length = wallAxis(wall).length
  const ends = [0, ...wallJunctions(survey.plan, wall), length]
  return ends.slice(1).map((hi, i) => ({ lo: ends[i]!, hi, beside: roomsBeside(survey, wall, ends[i]!, hi) }))
}

/** A stretch in an answer: "2 (4.00 to 8.10 m, 4.10 m long, beside "Meeting 1")". */
function stretchSaid(stretch: Stretch, n: number): string {
  const beside = stretch.beside.length === 0 ? '' : `, beside ${listed(stretch.beside.map(quoted), 3)}`
  return `${n} (${stretch.lo.toFixed(2)} to ${stretch.hi.toFixed(2)} m, ${(stretch.hi - stretch.lo).toFixed(2)} m long${beside})`
}

/** A wall a stretch can be cut from: straight, solid and laid out by no opening pattern. */
function cuttable(plan: Survey['plan'], wall: Wall): void {
  if (wall.virtual === true) throw new EditRefused(`Wall ${quoted(wall.id)} is a dividing line, which takes no type.`)
  if (wall.arc !== undefined) throw new EditRefused(`Wall ${quoted(wall.id)} is curved, and a stretch of a curved wall takes no type of its own: give the whole wall the type with parts.`)
  const pattern = (plan.patterns ?? []).find((p) => p.wall === wall.id)
  if (pattern !== undefined) throw new EditRefused(`Wall ${quoted(wall.id)} carries the opening pattern ${quoted(pattern.id)}, whose places run along the whole wall, so Grid does not cut it: give the whole wall the type with parts.`)
}

interface Target {
  readonly wall: Wall
  readonly lo: number
  readonly hi: number
}

/** The stretches the request names, one per wall. */
function targets(survey: Survey, request: StretchRequest): Target[] {
  const plan = survey.plan
  if (request.wall !== undefined) {
    const wall = plan.walls.find((w) => w.id === request.wall)
    if (wall === undefined) throw new EditRefused(`The plan has no wall ${quoted(request.wall)}.`)
    cuttable(plan, wall)
    const stretches = wallStretches(survey, wall)
    const n = request.stretch
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > stretches.length) {
      const asked = n === undefined ? 'Give stretch, its number from the wall\'s start.' : `Wall ${quoted(wall.id)} has no stretch ${n}.`
      throw new EditRefused(`${asked} Wall ${quoted(wall.id)} has ${stretches.length} stretch${stretches.length === 1 ? '' : 'es'} between the walls that meet it: ${stretches.map((s, i) => stretchSaid(s, i + 1)).join('; ')}.`)
    }
    const stretch = stretches[n - 1]!
    return [{ wall, lo: stretch.lo, hi: stretch.hi }]
  }
  const roomId = request.room!
  const room = survey.byId.get(roomId)
  if (room === undefined) throw new EditRefused(`The plan has no room ${quoted(roomId)}.`)
  const side = roomSide(survey, roomId, request.side!)
  const byWall = new Map<string, { wall: Wall; lo: number; hi: number }>()
  for (const edge of side.edges) {
    const wall = edge.wall
    if (wall === null) continue
    cuttable(plan, wall)
    const axis = wallAxis(wall)
    const a = dot(sub(edge.from, axis.start), axis.dir)
    const b = dot(sub(edge.to, axis.start), axis.dir)
    const was = byWall.get(wall.id)
    byWall.set(wall.id, { wall, lo: Math.min(a, b, was?.lo ?? Infinity), hi: Math.max(a, b, was?.hi ?? -Infinity) })
  }
  return [...byWall.values()].map(({ wall, lo, hi }) => {
    const length = wallAxis(wall).length
    // From the junction at one end of the side to the junction at the other.
    const from = cutAt(plan, wall, lo)
    const to = cutAt(plan, wall, hi)
    return { wall, lo: from <= shortest() ? 0 : from, hi: length - to <= shortest() ? length : to }
  })
}

/** What the type states of a wall's own values, which the piece given it takes out. */
function statedByType(type: Readonly<Record<string, unknown>>): ('thickness' | 'height' | 'kind')[] {
  return (['thickness', 'height', 'kind'] as const).filter((field) => type[field] !== undefined && !(field === 'height' && type[field] === 'floor'))
}

/** The wall's own values (stated in its file, not filled by its type or the reading) that the type states. */
function ownValues(wall: Wall, fields: readonly ('thickness' | 'height' | 'kind')[]): ('thickness' | 'height' | 'kind')[] {
  return fields.filter((field) => !(wall.typed ?? []).includes(field) && !(wall.unstated ?? []).includes(field))
}

interface Piece {
  readonly lo: number
  readonly hi: number
  readonly id: string
  readonly typed: boolean
}

/**
 * The type change's patch with the stretch the request names given the type: the wall cut at the
 * stretch's ends where it does not run the whole wall.
 */
export function typeStretch(survey: Survey, patch: Patch, typeId: string, request: StretchRequest): Patch {
  const plan = survey.plan
  const types = (patch.plan?.['types'] ?? {}) as { walls?: readonly Record<string, unknown>[] }
  const type = (types.walls ?? []).find((t) => t['id'] === typeId) as (Partial<WallType> & Record<string, unknown>) | undefined
  if (type === undefined) throw new EditRefused(`The plan has no wall type ${quoted(typeId)}.`)
  const states = statedByType(type)
  const typeName = `${quoted(typeId)} (${quoted(String(type['name']))})`

  const walls = new Map(patch.walls)
  const openings = new Map<string, OpeningChange>(patch.openings)
  const addWalls: Record<string, unknown>[] = [...(patch.addWalls ?? [])]
  const said: string[] = patch.said.filter((line) => !/ is unchanged\.$/.test(line))
  const notKept: string[] = [...(patch.notKept ?? [])]
  const used = usedIds(survey)
  const cuts = new Map<string, { wall: Wall; pieces: Piece[] }>()

  for (const { wall, lo, hi } of targets(survey, request)) {
    if (walls.has(wall.id)) throw new EditRefused(`Wall ${quoted(wall.id)} is given the type both by parts and by its stretch: give one.`)
    const length = wallAxis(wall).length
    const own = ownValues(wall, states)
    const cleared = Object.fromEntries(own.map((field) => [field, null]))
    if (lo <= 0 && hi >= length) {
      walls.set(wall.id, { wallType: typeId, ...cleared })
      said.push(`Gave wall ${quoted(wall.id)} type ${typeName}: the stretch is the whole wall (${length.toFixed(2)} m).`)
      continue
    }
    const kept = [
      ...(lo > 0 ? [{ lo: 0, hi: lo, typed: false }] : []),
      { lo, hi, typed: true },
      ...(hi < length ? [{ lo: hi, hi: length, typed: false }] : []),
    ]
    const pieces: Piece[] = pieceIds(wall, kept, used, (i) => `${wall.id}-${'abc'[i]}`)
    // An opening stands in one piece, or the stretch would cut through it.
    for (const o of plan.openings) {
      if (o.wall !== wall.id) continue
      const home = pieces.find((p) => p.lo - tolerance('joint') <= o.offset && o.offset + o.width <= p.hi + tolerance('joint'))
      if (home === undefined) {
        const at = [lo, hi].filter((t) => t > 0 && t < length && o.offset < t && t < o.offset + o.width)
        throw new EditRefused(`The stretch ends ${at.map((t) => `${t.toFixed(2)} m`).join(' and ')} along wall ${quoted(wall.id)}, inside ${o.type} ${quoted(o.id)} (${o.offset.toFixed(2)} to ${(o.offset + o.width).toFixed(2)} m), and a wall is not cut through a ${o.type}. Move the ${o.type} first (grid_change_opening), or give the whole wall the type with parts.`)
      }
      if (home.id !== wall.id || home.lo > 0) openings.set(o.id, { ...(openings.get(o.id) ?? {}), wall: home.id, offset: r3(o.offset - home.lo) })
    }
    const cut = cutWall(wall, pieces)
    const typedPiece = pieces.find((p) => p.typed)!
    if (cut.change !== undefined) walls.set(wall.id, { ...cut.change, ...(typedPiece.id === wall.id ? { wallType: typeId, ...cleared } : {}) })
    for (const record of cut.add) {
      if (record['id'] !== typedPiece.id) {
        addWalls.push(record)
        continue
      }
      const next: Record<string, unknown> = { ...record, wallType: typeId }
      for (const field of own) delete next[field]
      addWalls.push(next)
    }
    cuts.set(wall.id, { wall, pieces })
    const others = pieces.filter((p) => !p.typed)
    const keep = others.length === 1 ? 'keeps' : 'keep'
    const before = wall.wallType === undefined ? `${keep} what the wall states` : `${keep} its type ${quoted(wall.wallType)}`
    said.push(
      `Cut wall ${quoted(wall.id)} (${length.toFixed(2)} m) at ${[lo, hi].filter((t) => t > 0 && t < length).map((t) => `${t.toFixed(2)} m`).join(' and ')} from its start: ${quoted(typedPiece.id)} (${(typedPiece.hi - typedPiece.lo).toFixed(2)} m${besideSaid(survey, wall, typedPiece)}) takes type ${typeName}; ${listed(others.map((p) => `${quoted(p.id)} (${(p.hi - p.lo).toFixed(2)} m)`), 2)} ${before}.`
    )
    // Taped lengths and the front name the wall, which is the longest piece now.
    const taped = (plan.taped ?? []).filter((t) => t.wall === wall.id).length
    if (taped > 0) notKept.push(`${taped} taped length${taped === 1 ? '' : 's'} of wall ${quoted(wall.id)} now name${taped === 1 ? 's' : ''} its ${(pieces.find((p) => p.id === wall.id)!.hi - pieces.find((p) => p.id === wall.id)!.lo).toFixed(2)} m piece; tape the pieces again (grid_record_taped).`)
  }

  // Every room that named a cut wall names the pieces beside it, its feature faces and bands too.
  const rooms = new Map<string, RoomChange>(patch.rooms)
  for (const room of survey.rooms) {
    const id = room.facts.id
    const listedRoom = plan.rooms.find((r) => r.id === id)
    if (listedRoom === undefined || !listedRoom.boundary.some((w) => cuts.has(w))) continue
    const beside = (w: string): string[] => {
      const cut = cuts.get(w)
      if (cut === undefined) return [w]
      const ids = piecesBeside(room, cut.wall, cut.pieces)
      return ids.length > 0 ? ids : [w]
    }
    const change: RoomChange = { ...(rooms.get(id) ?? {}), boundary: listedRoom.boundary.flatMap(beside) }
    const finishes = listedRoom.finishes
    const faces = finishes?.faces ?? []
    const bands = finishes?.bands ?? []
    if ([...faces, ...bands].some((f) => f.wall !== undefined && cuts.has(f.wall))) {
      change.finishes = {
        ...finishes,
        ...(faces.length === 0 ? {} : { faces: faces.flatMap((f) => beside(f.wall).map((w) => ({ ...f, wall: w }))) }),
        ...(bands.length === 0 ? {} : { bands: bands.flatMap((b) => (b.wall === undefined ? [b] : beside(b.wall).map((w) => ({ ...b, wall: w })))) }),
      }
    }
    rooms.set(id, change)
  }

  return { ...patch, walls, openings, rooms, addWalls, said, ...(notKept.length === 0 ? {} : { notKept }) }
}

/** ", beside "Meeting 1"" for a piece with rooms along it. */
function besideSaid(survey: Survey, wall: Wall, piece: Piece): string {
  const names = roomsBeside(survey, wall, piece.lo, piece.hi)
  return names.length === 0 ? '' : `, beside ${listed(names.map(quoted), 3)}`
}
