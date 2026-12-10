/**
 * A room renamed, or given another use (WRT-3, lab AB-8): "the front room is a let now", "the
 * rooms in Spanish for the guests". No check goes by a room's use or by its name (COD-9), so the
 * answer's lists of checks that now look at the room, and no longer do, stay empty. ARE-60: it also says whether the room is heated or cooled, so in the living
 * area under air. CNT-63: a new use names the items standing in the room, and `items` keeps them
 * or takes them out (`standing.ts`).
 *
 * Pure: a survey in, a patch out.
 */
import { FINISH_SURFACES, floorOf, isConditioned, isOutdoor, roomFinishes, type FinishSurface } from '@ongrid/floorplan/geometry'
import { english, name as sayName, said as said_ } from '@ongrid/floorplan/messages'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch, type RoomChange } from './edits'
import { EditRefused } from './refused'
import { withStanding, type StandingRequest } from './standing'

/** A use, or `none` to leave the room's use unstated. */
export type UseOrNone = RoomUse | 'none'

/** CNT-15: a finish's name, or `none` to take it out. */
export type FinishOrNone = string

export function renameRoom(survey: Survey, roomId: string, request: { readonly name?: string; readonly use?: UseOrNone; readonly finishes?: Partial<Record<FinishSurface, FinishOrNone>>; readonly conditioned?: boolean } & StandingRequest): Patch {
  const room = survey.plan.rooms.find((r) => r.id === roomId)!
  const name = quoted(room.name)
  const finishing = request.finishes !== undefined && Object.keys(request.finishes).length > 0
  if (request.name === undefined && request.use === undefined && !finishing && request.conditioned === undefined) throw new EditRefused('Pass name, use, a finish, conditioned, or more than one.')
  const change: RoomChange = {}
  const said: string[] = []
  // ARE-60: heated or cooled, or not. Outdoor space and a void never are, and a zone is as its room.
  if (request.conditioned !== undefined) {
    const called = sayName(room.name)
    if (isOutdoor(room)) throw new EditRefused(english(said_('edit.conditioned.outdoor', { room: called })))
    if (room.void === true) throw new EditRefused(english(said_('edit.conditioned.void', { room: called })))
    if (room.partOf !== undefined) {
      const of = survey.plan.rooms.find((r) => r.id === room.partOf && floorOf(r) === floorOf(room))
      throw new EditRefused(english(said_('edit.conditioned.zone', { room: called, of: sayName(of?.name ?? room.partOf) })))
    }
  }
  // CNT-15 (C24): the room's or zone's finishes, by the person's own names; none takes one out.
  if (finishing) {
    const was = roomFinishes(room)
    // CNT-51: the faces, bands and a stated no skirting are kept as they are.
    const next: Record<string, unknown> = { ...(room.finishes ?? {}) }
    for (const surface of FINISH_SURFACES) {
      const asked = request.finishes![surface]
      if (asked === undefined) continue
      const now = asked.trim().toLowerCase() === 'none' ? null : asked
      if (now === was[surface]) continue
      if (now === null) delete next[surface]
      else next[surface] = now
      said.push(`${quoted(request.name ?? room.name)}: ${surface} finish ${was[surface] === null ? 'not stated' : quoted(was[surface]!)} → ${now === null ? 'not stated' : quoted(now)}.`)
    }
    if (said.length > 0) change.finishes = Object.keys(next).length === 0 ? null : next
  }
  if (request.name !== undefined && request.name !== room.name) {
    change.name = request.name
    said.push(`Renamed ${name} to ${quoted(request.name)}.`)
  }
  const was = room.use
  const is = request.use === undefined ? was : request.use === 'none' ? undefined : request.use
  if (is !== was) {
    change.use = is ?? null
    said.push(`${quoted(request.name ?? room.name)} is ${is === undefined ? 'of no stated use' : `used as ${is}`} now, not ${was === undefined ? 'of no stated use' : was}.`)
  }
  // ARE-60: heated or cooled as asked, stated only where its new use would not give it, and said
  // whenever the room comes into the living area under air or leaves it. A zone is as its room.
  if (room.partOf === undefined) {
    const airBefore = isConditioned(room)
    const byUse = isConditioned({ ...room, use: is, conditioned: undefined })
    const airAfter = request.conditioned ?? isConditioned({ ...room, use: is })
    if (request.conditioned !== undefined) {
      const stated = airAfter === byUse ? undefined : airAfter
      if (stated !== room.conditioned) change.conditioned = stated ?? null
    }
    if (airAfter !== airBefore) said.push(english(said_(airAfter ? 'edit.conditioned.on' : 'edit.conditioned.off', { room: sayName(request.name ?? room.name) })))
  }
  if (said.length === 0) throw new EditRefused(`That is how ${name} is already: nothing to change.`)
  // CNT-63: what stands in the room is the use's business, never a name's.
  if (is === was && (request.items !== undefined || request.itemKinds !== undefined)) throw new EditRefused(english(said_('edit.standing.useOnly')))
  if (request.name === undefined && request.use === undefined) {
    const patch = emptyPatch(said)
    ;(patch.rooms as Map<string, RoomChange>).set(roomId, change)
    return { ...patch, extra: { checks: { now: [], noLonger: [] } } }
  }

  // COD-9: no check goes by a room's use any more, so none starts or stops looking at it: the
  // answer keeps its two lists, empty.
  const lines: string[] = []
  if (is === undefined && was !== undefined) lines.push('With no use stated, the room is read as any other room: no check goes by use.')
  if (is !== was && lines.length === 0) lines.push('The same checks look at it as before.')
  const patch = emptyPatch([...said, ...lines])
  ;(patch.rooms as Map<string, RoomChange>).set(roomId, change)
  const answered = { ...patch, extra: { checks: { now: [], noLonger: [] } } }
  // CNT-63: a room given another use names what stands in it, kept or taken out as asked.
  return is === was ? answered : withStanding(survey, answered, [roomId], request)
}
