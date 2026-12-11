/**
 * QAR-25: the lock. A change meant to touch only some parts ("keep everything else as it is")
 * names them, and every other wall, opening, room, fixture, column and floor is held to its place
 * and size since an earlier version: each that moved (`lock/moved`), changed size
 * (`lock/resized`), went (`lock/removed`) or came (`lock/added`) fails, with how far and what would
 * put it back. The comparison is the core's (`changesOutsideLock`); this module words it.
 *
 * `grid diff --lock`, `grid ci --lock --since` and the library's `lockCheck` all give these
 * findings, so the three say the same.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { changesOutsideLock, type LockBreak } from '@ongrid/floorplan/geometry/diff/scope'
import { joined, name, said, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { showArea, showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import type { CiCheck } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

/** A lock that names a part neither version has. */
export class LockRefused extends Error {
  override readonly name = 'LockRefused'
}

const CODES: Readonly<Record<LockBreak['kind'], string>> = { moved: 'lock/moved', resized: 'lock/resized', removed: 'lock/removed', added: 'lock/added' }

/** A move as its parts, each way it went: `0.30 m east`, `0.10 m up`; `back` gives the ways back. */
function waysOf(move: { readonly east: number; readonly north: number; readonly up: number }, display: Display, back = false): Value[] {
  const least = tolerance('diffMovement')
  const sign = back ? -1 : 1
  const way = (value: number, plus: MessageKey, minus: MessageKey): Value[] =>
    Math.abs(value) < least ? [] : [said('ci.lock.way', { by: showLength(Math.abs(value), display), way: said(sign * value > 0 ? plus : minus) })]
  return [...way(move.east, 'describe.way.east', 'describe.way.west'), ...way(move.north, 'describe.way.north', 'describe.way.south'), ...way(move.up, 'ci.way.up', 'ci.way.down')]
}

/** What a part is called in a line, by either version: its name for a room or a floor, else its id. */
function aboutOf(one: LockBreak, before: FloorPlan, after: FloorPlan): Value {
  const id = one.entity.id
  const find = <T extends { readonly id: string }>(list: (plan: FloorPlan) => readonly T[]): T | undefined => list(after).find((p) => p.id === id) ?? list(before).find((p) => p.id === id)
  switch (one.entity.type) {
    case 'room': {
      const room = find((plan) => plan.rooms)
      return said('thing.room', { id: name(room === undefined || room.name.trim() === '' ? id : room.name) })
    }
    case 'floor': {
      const floor = find((plan) => plan.floors ?? [])
      return said('thing.floor', { id: name(floor?.name ?? id) })
    }
    case 'opening': {
      const opening = find((plan) => plan.openings)
      return said(opening === undefined || opening.type === 'opening' ? 'thing.opening' : `thing.${opening.type}`, { id: name(id) })
    }
    case 'wall':
      return said('thing.wall', { id: name(id) })
    case 'item':
      return said('thing.item', { id: name(id) })
    case 'column':
      return said('ci.thing.column', { id: name(id) })
  }
}

function lockFinding(one: LockBreak, before: FloorPlan, after: FloorPlan, display: Display): CiFinding {
  const code = CODES[one.kind]
  const figure = (kind: string, value: number): string => (kind === 'area' ? showArea(value, display) : showLength(value, display))
  const base = { code, severity: 'fail' as const, where: [one.entity.id], about: aboutOf(one, before, after), fix: fixOf(code) }
  if (one.kind === 'removed') return finding({ ...base, found: words('ci.found.lockRemoved'), fits: words('ci.fits.lockRemoved') })
  if (one.kind === 'added') return finding({ ...base, found: words('ci.found.lockAdded'), fits: words('ci.fits.lockAdded') })
  if (one.kind === 'resized') {
    const changes = joined(one.sizes.map((s) => said(`ci.lock.change.${s.figure}` as MessageKey, { before: figure(s.figure, s.before), after: figure(s.figure, s.after) })), 'join.comma', 'join.and')
    const was = joined(one.sizes.map((s) => said(`ci.lock.size.${s.figure}` as MessageKey, { value: figure(s.figure, s.before) })), 'join.comma', 'join.and')
    const found = one.by === null ? words('ci.found.lockReshaped', { sizes: changes }) : words('ci.found.lockResized', { by: showLength(one.by, display), sizes: changes })
    return finding({ ...base, found, fits: words('ci.fits.lockSize', { sizes: was }) })
  }
  const ways = one.move === null ? [] : waysOf(one.move, display)
  // A part turned in its place moved no way as a whole: how far its ends went is said.
  if (ways.length === 0) return finding({ ...base, found: words('ci.found.lockTurned', { by: showLength(one.by ?? 0, display) }), fits: words('ci.fits.lockTurned') })
  return finding({ ...base, found: words('ci.found.lockMoved', { ways: joined(ways, 'join.and') }), fits: words('ci.fits.move', { by: joined(waysOf(one.move!, display, true), 'join.and') }) })
}

/**
 * The lock's findings between `before` and `after`, the parts named in `ids` free to change, in
 * the later plan's display. A part named that neither version has is refused (`LockRefused`),
 * saying it as `option` names the list.
 */
export function lockFindings(before: FloorPlan, after: FloorPlan, ids: readonly string[], option = 'lock'): CiFinding[] {
  const found = changesOutsideLock(before, after, ids)
  if (found.unknown.length > 0) throw new LockRefused(words('ci.lock.unknown', { option, ids: joined(found.unknown.map((id) => name(id)), 'join.comma', 'join.and') }))
  const display = statedDisplay(after.display ?? {})
  const findings: CiFinding[] = []
  if (found.shift !== null) {
    const move = { east: found.shift[0], north: found.shift[1], up: 0 }
    findings.push(finding({
      code: CODES.moved,
      severity: 'fail',
      where: [],
      about: said('ci.thing.building'),
      found: words('ci.found.lockShift', { ways: joined(waysOf(move, display), 'join.and') }),
      fits: words('ci.fits.move', { by: joined(waysOf(move, display, true), 'join.and') }),
      fix: fixOf(CODES.moved),
    }))
  }
  for (const one of found.breaks) findings.push(lockFinding(one, before, after, display))
  return findings
}

export const lockCheck: CiCheck = {
  name: words('ci.check.lock'),
  lock: true,
  run(context) {
    const lock = context.set.lock
    return lock === undefined ? [] : lockFindings(lock.before, context.plan, lock.ids)
  },
}
