/**
 * CMD-88 (C16): a wall taken down and rebuilt in its place, as building work, in one change.
 *
 * The wall with its id is new, at the thickness asked (its own when none is); its old self is kept
 * beside it as `<id>-before`, to be demolished, as its file states it, and the new wall names it in
 * `replaces` (C40, WRT-122). The two stand in one place
 * (`rebuildsInPlace` in the core), so the rooms on the wall stay existing, with their ids and the
 * walls they name, before and after the work, and the doors and windows in it that state no phase
 * are marked existing: they stay, in the wall as it is rebuilt. Its centre line stays, or the face
 * toward a room named in `keep`, the change of thickness going to its other side.
 *
 * The patch states the work itself (`work`), so `phasedPatch` leaves it as it is. A base's wall is
 * refused by the change's writer, as every change to a fit-out's base is. Pure: a plan in, a patch
 * out.
 */
import { indexPlan, phaseReading, PHASE_WORDS, tolerance, wallAxis, wallSides, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { statedWall } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { changeWallThickness, emptyPatch, type OpeningChange, type Patch } from './edits'
import { EditRefused } from './refused'

type Pair = [number, number]
type WallChange = Patch['walls'] extends ReadonlyMap<string, infer C> ? C : never

const say = (key: MessageKey, values?: Record<string, Value>): string => english(said(key, values))
const metres = (value: number): Value => num(value.toFixed(2))
const exact = (value: number): number => Math.round(value * 1e6) / 1e6

/** What `rebuildWall` is asked. */
export interface RebuildRequest {
  readonly wall: string
  /** The thickness it is rebuilt at, in metres; its own when left out. */
  readonly thickness?: number
  /** A room on one of its faces, whose face stays where it is. */
  readonly keep?: string
}

/** An id the plan does not use: `<id>-before`, then `-before-2` and on. */
function freeId(plan: FloorPlan, id: string): string {
  const taken = new Set([...plan.walls, ...plan.openings, ...plan.rooms, ...(plan.items ?? [])].map((part) => part.id))
  let next = `${id}-before`
  for (let n = 2; taken.has(next); n++) next = `${id}-before-${n}`
  return next
}

/**
 * The wall taken down and rebuilt (see the header). `survey` is the building after the work, as
 * every change reads it; `stated` the plan as read, every phase in it.
 */
export function rebuildWall(survey: Survey, stated: FloorPlan, request: RebuildRequest): Patch {
  const wall = stated.walls.find((w) => w.id === request.wall)
  if (wall === undefined) throw new EditRefused(say('edit.rebuild.noWall', { wall: name(request.wall) }))
  if (wall.virtual === true) throw new EditRefused(say('edit.rebuild.virtual', { wall: name(wall.id) }))
  if (wall.arc !== undefined) throw new EditRefused(say('edit.rebuild.curved', { wall: name(wall.id) }))
  const read = phaseReading(stated)
  const phase = read.wall(wall)
  if (phase !== 'existing') throw new EditRefused(say('edit.rebuild.notStanding', { wall: name(wall.id), phase: said(PHASE_WORDS[phase]) }))
  const thickness = request.thickness ?? wall.thickness
  const old = freeId(stated, wall.id)

  // Its new centre line: the same, or moved so the face toward `keep` stays.
  let ends: { start: Pair; end: Pair } | undefined
  let walls = new Map<string, WallChange>()
  const carried: string[] = []
  if (request.keep !== undefined) {
    const sides = wallSides(indexPlan(survey.plan), wall.id)
    const onLeft = sides?.stretches.some((s) => s.left.includes(request.keep!)) === true
    const onRight = sides?.stretches.some((s) => s.right.includes(request.keep!)) === true
    if (!onLeft && !onRight) throw new EditRefused(say('edit.rebuild.keepNotOn', { room: name(request.keep), wall: name(wall.id) }))
    // Away from the room's face by half the change: its left face is the one its normal points at.
    const { normal } = wallAxis(wall)
    const by = ((thickness - wall.thickness) / 2) * (onLeft ? -1 : 1)
    const move = (p: readonly number[]): Pair => [exact(p[0]! + normal.x * by), exact(p[1]! + normal.y * by)]
    if (Math.abs(by) > tolerance('noLength')) ends = { start: move(wall.start), end: move(wall.end) }
  } else if (Math.abs(thickness - wall.thickness) > tolerance('noLength')) {
    // The centre line stays (a wall placed by a face keeps that face): a wall that ended in it and
    // would end short of it is carried to it, as a change of its thickness does.
    const change = changeWallThickness(survey, wall.id, thickness)
    walls = new Map(change.walls)
    for (const id of walls.keys()) if (id !== wall.id) carried.push(id)
  }
  // WRT-122: the new wall names its old self (C40), which rooms text now carries.
  walls.set(wall.id, { ...(walls.get(wall.id) ?? {}), thickness, phase: 'new', replaces: old, ...(ends ?? {}) })

  // Its old self, as its file states it, under its own id, to be demolished.
  const record: Record<string, unknown> = { ...statedWall(wall) }
  delete record['id']
  delete record['phase']
  const oldWall = { id: old, ...record, phase: 'demolished' }

  // The doors and windows in it stay, and the rooms on it.
  const openings = stated.openings.filter((o) => o.wall === wall.id && read.opening(o) === 'existing')
  const marked = openings.filter((o) => o.phase === undefined)
  const rooms = stated.rooms.filter((r) => [...r.boundary, ...(r.holes ?? []).flat()].includes(wall.id) && read.room(r) === 'existing')
  const ids = (list: readonly string[]): Value => joined(list.map((id) => name(id)), 'join.comma', 'join.and')
  const lines = [
    say('edit.rebuild.done', { wall: name(wall.id), thickness: metres(thickness), was: metres(wall.thickness), old: name(old) }),
    request.keep !== undefined ? say('edit.rebuild.face', { room: name(request.keep) }) : say('edit.rebuild.centre'),
    ...(rooms.length === 0 ? [] : [say('edit.rebuild.rooms', { rooms: ids(rooms.map((r) => r.id)) })]),
    ...(openings.length === 0 ? [] : [say('edit.rebuild.openings', { openings: ids(openings.map((o) => o.id)) })]),
    ...(carried.length === 0 ? [] : [say('edit.rebuild.carried', { walls: ids(carried) })]),
  ]
  return {
    ...emptyPatch(lines),
    walls,
    openings: new Map(marked.map((o) => [o.id, { phase: 'existing' } as OpeningChange])),
    addWalls: [oldWall],
    work: true,
    extra: { rebuilt: { wall: wall.id, old, thickness, was: wall.thickness, rooms: rooms.map((r) => r.id), openings: openings.map((o) => o.id), carried } },
  }
}
