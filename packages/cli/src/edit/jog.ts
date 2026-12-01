/**
 * CMD-93: one side of a room moved for that room only (`grid_move_room_side` with `only`).
 *
 * A wall that runs on past the room, along other rooms on the same side (a kitchen and a hall
 * behind one wall), moves whole in a plain side move, and those rooms grow or shrink with it. Here
 * it is cut where the room's side ends, at the centre line of the wall that meets it there, as a
 * merge cuts a wall (`cutAt`, `pieceIds`, `cutWall`); only the room's piece moves
 * (`moveRoomSide`), and the wall at each cut closes the step between the moved piece and the piece
 * left standing: a jog. Moving out, that wall follows the side, as any wall ending on it does;
 * moving in, it keeps its place (`stay`), so the room beyond the cut still closes on it, and the
 * stretch of it between the two lines becomes the jog. Every room whose wall list then has two
 * walls in a row that no longer meet takes the wall at the cut between them.
 *
 * The three steps are worked out one after another on the plan each leaves, and made one patch
 * (`thenPatch`), so the change is written, checked and undone once.
 *
 * Pure: a survey in, a patch out.
 */
import { cross, dot, sub, tolerance, wallAxis, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { english, joined, name, said as sentence, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { surveyPlan, type Survey } from '../quantities/survey'
import { planAfter } from './after'
import { emptyPatch, moveRoomSide, refuseCurved, type OpeningChange, type Patch, type RoomChange } from './edits'
import { cutAt, cutWall, pieceIds, piecesBeside, usedIds } from './merge'
import { EditRefused } from './refused'
import { r3 } from './seat'
import { thenPatch } from './sequence'
import { roomSide } from './sideNames'

const say = (key: MessageKey, values?: Record<string, Value>): string => english(sentence(key, values))
const pt = (pair: readonly [number, number]): Vec2 => ({ x: pair[0], y: pair[1] })
const names = (ids: readonly string[]) => joined(ids.map((id) => name(id)), 'join.comma', 'join.and')

/** The distance from a point to a wall's centre line, between its ends. */
function toSegment(p: Vec2, wall: Wall): number {
  const a = pt(wall.start)
  const d = sub(pt(wall.end), a)
  const length = Math.hypot(d.x, d.y)
  if (length === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.min(Math.max(dot(sub(p, a), d) / (length * length), 0), 1)
  return Math.hypot(p.x - a.x - d.x * t, p.y - a.y - d.y * t)
}

/**
 * Whether two straight walls meet: an end of one lies on the other's body, as a corner or a tee
 * does. Two walls in one line meet only end to end. A curved wall is taken to meet: the jog never
 * cuts one.
 */
export function wallsMeet(p: Wall, q: Wall): boolean {
  if (p.arc !== undefined || q.arc !== undefined) return true
  const reach = Math.max(p.thickness, q.thickness) / 2 + tolerance('gap')
  const pa = wallAxis(p)
  const qa = wallAxis(q)
  if (Math.abs(cross(pa.dir, qa.dir)) < tolerance('squareCorner')) {
    const ends = [pt(p.start), pt(p.end)]
    return Math.abs(dot(sub(pt(q.start), pa.start), pa.normal)) <= tolerance('gap') && ends.some((e) => [pt(q.start), pt(q.end)].some((f) => Math.hypot(e.x - f.x, e.y - f.y) <= reach))
  }
  return [pt(p.start), pt(p.end)].some((e) => toSegment(e, q) <= reach) || [pt(q.start), pt(q.end)].some((e) => toSegment(e, p) <= reach)
}

interface Piece {
  readonly lo: number
  readonly hi: number
  readonly id: string
}

/** One wall of the side cut where the room's side ends: its pieces, and the moving one. */
interface Cut {
  readonly wall: Wall
  readonly pieces: Piece[]
  readonly moving: Piece
  /** The points along the wall where a piece left standing meets the moving one. */
  readonly at: number[]
}

/**
 * The move of one room's part of a side, as a function of the distance: the wall cut once, then
 * moved and jogged for each distance asked. A side the room has alone moves as `moveRoomSide`
 * moves it, said so.
 */
export function onlyThisRoom(survey: Survey, roomId: string, sideName: string): (by: number) => Patch {
  const plan = survey.plan
  const room = survey.byId.get(roomId)!
  const roomName = name(room.facts.name)
  const found = roomSide(survey, roomId, sideName)
  const sideWalls = [...new Map(found.edges.map((edge) => [edge.wall!.id, edge.wall!])).values()]
  refuseCurved(sideWalls, 'moveSide')
  const used = usedIds(survey)
  const shortest = tolerance('cutPieceShortest')
  const cuts: Cut[] = []
  for (const wall of sideWalls) {
    const axis = wallAxis(wall)
    const along = found.edges.filter((edge) => edge.wall!.id === wall.id).flatMap((edge) => [dot(sub(edge.from, axis.start), axis.dir), dot(sub(edge.to, axis.start), axis.dir)])
    const c0 = cutAt(plan, wall, Math.min(...along))
    const c1 = cutAt(plan, wall, Math.max(...along))
    const kept: Omit<Piece, 'id'>[] = []
    const at: number[] = []
    if (c0 > shortest) {
      kept.push({ lo: 0, hi: c0 })
      at.push(c0)
    }
    const moving = kept.length
    kept.push({ lo: kept.length === 0 ? 0 : c0, hi: axis.length - c1 > shortest ? c1 : axis.length })
    if (axis.length - c1 > shortest) {
      kept.push({ lo: c1, hi: axis.length })
      at.push(c1)
    }
    if (kept.length === 1) continue
    const pieces = pieceIds(wall, kept, used, (i) => `${wall.id}-${'abc'[i]}`)
    cuts.push({ wall, pieces, moving: pieces[moving]!, at })
  }
  const called = found.called
  if (cuts.length === 0) {
    return (by) => {
      const patch = moveRoomSide(survey, roomId, sideName, by)
      return { ...patch, said: [...patch.said, say('edit.jog.alone', { side: called, room: roomName })] }
    }
  }

  // 1. The cut: each wall in pieces, the rooms that named it naming the pieces beside them, and its
  // openings on the piece they stand in.
  const walls = new Map<string, { start: [number, number]; end: [number, number] }>()
  const addWalls: Record<string, unknown>[] = []
  const removeWalls = new Set<string>()
  const openings = new Map<string, OpeningChange>()
  for (const cut of cuts) {
    const made = cutWall(cut.wall, cut.pieces)
    if (made.change !== undefined) walls.set(cut.wall.id, made.change)
    addWalls.push(...made.add)
    if (made.remove) removeWalls.add(cut.wall.id)
    for (const o of plan.openings) {
      if (o.wall !== cut.wall.id) continue
      const home = cut.pieces.find((p) => p.lo - tolerance('joint') <= o.offset && o.offset + o.width <= p.hi + tolerance('joint'))
      if (home === undefined) throw new EditRefused(say('edit.jog.opening', { opening: name(o.id), room: roomName, wall: name(cut.wall.id) }))
      if (home.id !== cut.wall.id || home.lo > 0) openings.set(o.id, { wall: home.id, offset: r3(o.offset - home.lo) })
    }
  }
  const cutOf = new Map(cuts.map((cut) => [cut.wall.id, cut]))
  const rooms = new Map<string, RoomChange>()
  for (const other of survey.rooms) {
    const listed = plan.rooms.find((r) => r.id === other.facts.id)?.boundary ?? []
    if (!listed.some((id) => cutOf.has(id))) continue
    const now = listed.flatMap((id) => {
      const cut = cutOf.get(id)
      if (cut === undefined) return [id]
      const beside = piecesBeside(other, cut.wall, cut.pieces)
      return beside.length === 0 ? [id] : beside
    })
    rooms.set(other.facts.id, { boundary: now })
  }
  const cutPatch: Patch = { ...emptyPatch([]), walls, openings, rooms, addWalls, removeWalls }
  const cutPlan = planAfter(plan, cutPatch)
  const onCut = surveyPlan(cutPlan)
  const pieceIdsAll = new Set(cuts.flatMap((cut) => cut.pieces.map((p) => p.id)))

  // The walls that meet a piece left standing where it meets the moving one: they close the step.
  const corners = new Map<string, Wall>()
  for (const cut of cuts) {
    const axis = wallAxis(cut.wall)
    for (const s of cut.at) {
      const p = { x: axis.start.x + axis.dir.x * s, y: axis.start.y + axis.dir.y * s }
      let inside = false
      for (const w of cutPlan.walls) {
        if (pieceIdsAll.has(w.id) || (w.floor ?? 'ground') !== (cut.wall.floor ?? 'ground')) continue
        const ends = [pt(w.start), pt(w.end)]
        const near = ends.findIndex((e) => Math.abs(dot(sub(e, p), axis.normal)) < cut.wall.thickness / 2 + tolerance('gap') && Math.abs(dot(sub(e, p), axis.dir)) < w.thickness / 2 + tolerance('gap'))
        if (near < 0) continue
        if (w.arc !== undefined) refuseCurved([w], 'moveSide')
        const far = ends[1 - near]!
        // On the room's own side of the wall: the room's corner wall, the one the jog runs along.
        if (dot(sub(far, p), found.out) < 0) {
          if (Math.abs(dot(wallAxis(w).dir, axis.dir)) > tolerance('squareCorner')) throw new EditRefused(say('edit.jog.angled', { corner: name(w.id), wall: name(cut.wall.id), room: roomName }))
          inside = true
        }
        corners.set(w.id, w)
      }
      if (!inside) throw new EditRefused(say('edit.jog.noCorner', { wall: name(cut.wall.id), room: roomName }))
    }
  }
  // The side as the call named it, which reads the same on the cut plan, unless it named a wall that was cut: then the room's piece of it.
  const movingSide = cutOf.get(sideName.trim())?.moving.id ?? sideName

  return (by) => {
    // 2. The move of the room's piece: the walls at the cuts follow it out, and keep their place as it moves in.
    const moved = moveRoomSide(onCut, roomId, movingSide, by, by < 0 ? { stay: new Set(corners.keys()) } : {})
    const movedPlan = planAfter(cutPlan, moved)
    // 3. The jog: a room whose walls no longer meet in a row takes the wall at the cut between them.
    const byId = new Map(movedPlan.walls.map((w) => [w.id, w]))
    const joggedRooms = new Map<string, RoomChange>()
    const jogs = new Set<string>()
    for (const r of movedPlan.rooms) {
      const list = r.boundary
      if (!list.some((id) => pieceIdsAll.has(id) || corners.has(id))) continue
      const next: string[] = []
      for (let i = 0; i < list.length; i++) {
        const a = list[i]!
        const b = list[(i + 1) % list.length]!
        next.push(a)
        if (!pieceIdsAll.has(a) && !pieceIdsAll.has(b) && !corners.has(a) && !corners.has(b)) continue
        const wa = byId.get(a)
        const wb = byId.get(b)
        if (wa === undefined || wb === undefined || wallsMeet(wa, wb)) continue
        const jog = [...corners.keys()].find((id) => id !== a && id !== b && wallsMeet(byId.get(id)!, wa) && wallsMeet(byId.get(id)!, wb))
        if (jog === undefined) throw new EditRefused(say('edit.jog.open', { room: roomName, other: name(r.name), a: name(a), b: name(b) }))
        next.push(jog)
        jogs.add(jog)
      }
      if (next.length !== list.length) joggedRooms.set(r.id, { boundary: next })
    }
    const jogPatch: Patch = {
      ...emptyPatch([say('edit.jog.moved', { room: roomName, wall: names(cuts.map((cut) => cut.wall.id)), pieces: names(cuts.flatMap((cut) => cut.pieces.map((p) => p.id))), jogs: names(jogs.size > 0 ? [...jogs] : [...corners.keys()]) })]),
      rooms: joggedRooms,
    }
    return thenPatch(thenPatch(cutPatch, moved), jogPatch)
  }
}
