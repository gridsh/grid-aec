/**
 * Zone lines across the plan (CMD-79): fire zones on a ship's deck, compartments of a long wing.
 * The zones are bands between lines square to the drawing, each with an id and a name, its ends
 * `from` and `to` along x or y (an end left out runs to the plan's edge). One call then:
 *
 * - splits every room a line runs through on that line, as `splitRoom` splits a room (a door in
 *   the new wall unless the call says none), so a corridor running through four zones becomes
 *   four corridors;
 * - marks every wall that stands on a line a bulkhead, the fact `bulkhead` naming the two zones
 *   it divides ("fz1 / fz2"), and with `fireDoors` every door in a bulkhead a `fire door`, with
 *   `rating` their `fire rating`;
 * - gives every room the zone its middle lies in, as the facts `zone` and `zone name`, so the
 *   query tools count, sum and colour by zone with no door lookups.
 *
 * Everything written is a fact of the person's own (C9): no new field, and Grid checks nothing
 * against it. A zone inside one open room (`partOf`, CNT-8) is a part of its room and counted in no
 * total, so it takes no zone here: its room carries one.
 *
 * Pure: a survey in, a patch out.
 */
import { centroid, floorOf, tolerance, type Wall } from '@ongrid/floorplan/geometry'
import { placeOf } from '@ongrid/floorplan/messages'
import { factKey, type FactValue } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import { surveyPlan, type Survey, type SurveyRoom } from '../quantities/survey'
import { emptyPatch, listed, type OpeningChange, type Patch, type RoomChange } from './edits'
import { planAfter, roomNets } from './after'
import { freshId, usedIds } from './merge'
import { EditRefused } from './refused'
import { thenPatch } from './sequence'
import { rectangleSides, splitRoom } from './split'

export interface ZoneBand {
  readonly id: string
  readonly name?: string
  /** Where the band starts along the axis; to the plan's edge when left out. */
  readonly from?: number
  /** Where it ends; to the plan's edge when left out. */
  readonly to?: number
}

export interface ZoneLinesRequest {
  readonly zones: readonly ZoneBand[]
  /** The lines run across x (`x`: lines of constant x) or across y. */
  readonly axis: 'x' | 'y'
  /** Only this floor; every floor when left out. */
  readonly floor?: string
  /** The name of the room fact that holds the zone; `zone` when left out. */
  readonly fact?: string
  /** Mark the doors in the bulkheads fire doors. */
  readonly fireDoors?: boolean
  /** A fire rating for the bulkheads and their doors. */
  readonly rating?: string
  /** The new walls' thickness; the split's own when left out. */
  readonly thickness?: number
  /** The doors in the new walls; 0 for none, the split's own when left out. */
  readonly doorWidth?: number
}

const NO_ZONE = 'none'
const BULKHEAD = 'bulkhead'
const FIRE_DOOR = 'fire door'
const FIRE_RATING = 'fire rating'

type Facts = Record<string, FactValue>

/** The facts with `values` set, each under the spelling the part already uses for it. */
function withFacts(current: Readonly<Facts> | undefined, values: Readonly<Facts>): { facts: Facts; changed: boolean } {
  const facts: Facts = { ...(current ?? {}) }
  let changed = false
  for (const [name, value] of Object.entries(values)) {
    const own = Object.keys(facts).find((key) => factKey(key) === factKey(name)) ?? name
    if (facts[own] !== value) changed = true
    facts[own] = value
  }
  return { facts, changed }
}

/** The bands in order along the axis, checked: ids unique, each from before its to, none overlapping. */
function orderedBands(zones: readonly ZoneBand[]): ZoneBand[] {
  if (zones.length === 0) throw new EditRefused('Give at least one zone in zones.')
  const ids = new Set<string>()
  for (const zone of zones) {
    if (ids.has(zone.id)) throw new EditRefused(`Zone ${quoted(zone.id)} is given twice in zones.`)
    ids.add(zone.id)
    if (zone.from !== undefined && zone.to !== undefined && zone.to - zone.from <= tolerance('joint')) {
      throw new EditRefused(`Zone ${quoted(zone.id)} runs from ${zone.from} to ${zone.to}: its to must be past its from.`)
    }
  }
  const start = (z: ZoneBand): number => z.from ?? -Infinity
  const end = (z: ZoneBand): number => z.to ?? Infinity
  const bands = [...zones].sort((a, b) => start(a) - start(b))
  for (let i = 1; i < bands.length; i++) {
    const a = bands[i - 1]!
    const b = bands[i]!
    if (start(b) < end(a) - tolerance('joint')) throw new EditRefused(`Zones ${quoted(a.id)} and ${quoted(b.id)} overlap: a zone line divides two zones, so each band ends where the next may begin.`)
  }
  return bands
}

/** The zone a place along the axis lies in, or null. */
function zoneAt(bands: readonly ZoneBand[], at: number): ZoneBand | null {
  return bands.find((z) => (z.from ?? -Infinity) <= at && at < (z.to ?? Infinity)) ?? null
}

/** The zones on the two sides of a line: below it (or to its west) and above it (or to its east). */
function sidesOf(bands: readonly ZoneBand[], line: number): [ZoneBand | null, ZoneBand | null] {
  const below = bands.find((z) => (z.from ?? -Infinity) < line && line <= (z.to ?? Infinity) + tolerance('joint')) ?? null
  const above = bands.find((z) => (z.from ?? -Infinity) - tolerance('joint') <= line && line < (z.to ?? Infinity)) ?? null
  return [below, above]
}

const label = (zone: ZoneBand | null): string => zone?.id ?? NO_ZONE
const called = (zone: ZoneBand): string => zone.name ?? zone.id

/** A wall that stands on the line: straight, with both ends within half its thickness of it. */
function onLine(wall: Wall, axis: 'x' | 'y', line: number): boolean {
  if (wall.arc !== undefined || wall.virtual === true || wall.railing === true) return false
  const k = axis === 'x' ? 0 : 1
  const reach = wall.thickness / 2 + tolerance('joint')
  const along = Math.abs(wall.end[1 - k]! - wall.start[1 - k]!)
  return along > tolerance('joint') && Math.abs(wall.start[k]! - line) <= reach && Math.abs(wall.end[k]! - line) <= reach
}

export interface ZonesDone {
  readonly zones: readonly { id: string; name: string | null; rooms: string[]; area: number }[]
  readonly between: readonly { zones: string; walls: string[]; doors: string[] }[]
  readonly split: readonly { room: string; line: number; newRoom: string }[]
  readonly notSplit: readonly { room: string; line: number; why: string }[]
  readonly noZone: readonly string[]
}

export function zoneLines(survey: Survey, request: ZoneLinesRequest): Patch {
  const plan = survey.plan
  const bands = orderedBands(request.zones)
  const axis = request.axis
  const k = axis === 'x' ? 0 : 1
  const fact = request.fact ?? 'zone'
  if (factKey(fact) === factKey(BULKHEAD)) throw new EditRefused(`The zone's fact cannot be called ${quoted(fact)}: that is the fact a bulkhead wall carries.`)
  const onFloor = (floor: string): boolean => request.floor === undefined || floor === request.floor
  const lines = [...new Set(bands.flatMap((z) => [z.from, z.to]).filter((v): v is number => v !== undefined))].sort((a, b) => a - b)
  const reach = (room: SurveyRoom): [number, number] => {
    const values = room.polygon.map((p) => (k === 0 ? p.x : p.y))
    return [Math.min(...values), Math.max(...values)]
  }
  const zoneable = (room: SurveyRoom): boolean => room.facts.zoneOf === undefined && onFloor(room.facts.floor)

  // Each line splits the rooms it runs through, one after another, each on the plan as the last left it.
  let patch: Patch = emptyPatch([])
  let now = survey
  const baseName = new Map<string, string>()
  const baseId = new Map<string, string>()
  const split: { room: string; line: number; newRoom: string }[] = []
  const notSplit: { room: string; line: number; why: string }[] = []
  for (const line of lines) {
    const [, above] = sidesOf(bands, line)
    const through = now.rooms.filter((room) => {
      if (!zoneable(room) || room.polygon.length < 3) return false
      const [lo, hi] = reach(room)
      return lo < line - tolerance('joint') && hi > line + tolerance('joint')
    }).map((room) => room.facts.id)
    for (const roomId of through) {
      const room = now.byId.get(roomId)!
      const base = baseName.get(roomId) ?? room.facts.name
      try {
        const { box } = rectangleSides(now, roomId)
        // The split's own wall, which follows the plan's place (MSG-44): the line sits on its centre.
        const t = request.thickness ?? placeOf(plan).sizes.walls.inside
        const high = k === 0 ? box.x1 : box.y1
        const newId = freshId(usedIds(now), `${baseId.get(roomId) ?? roomId}-${above === null ? NO_ZONE : above.id}`)
        const step = splitRoom(now, roomId, {
          side: k === 0 ? 'east' : 'north',
          size: high - line - t / 2,
          newRoom: { id: newId, name: `${base} (${above === null ? NO_ZONE : called(above)})` },
          thickness: t,
          ...(request.doorWidth === undefined ? {} : { doorWidth: request.doorWidth }),
        })
        patch = thenPatch(patch, step)
        now = surveyPlan(planAfter(plan, patch))
        baseName.set(newId, base)
        baseId.set(newId, baseId.get(roomId) ?? roomId)
        split.push({ room: roomId, line, newRoom: newId })
      } catch (error) {
        if (!(error instanceof EditRefused)) throw error
        notSplit.push({ room: roomId, line, why: error.message })
      }
    }
  }

  // Then the facts, on the plan as the splits leave it.
  const rooms = new Map<string, RoomChange>()
  const walls = new Map<string, { properties: Facts }>()
  const openings = new Map<string, OpeningChange>()
  const zoneRooms = new Map<string, string[]>(bands.map((z) => [z.id, []]))
  const noZone: string[] = []
  const recordOf = new Map(now.plan.rooms.map((r) => [r.id, r]))
  for (const room of now.rooms) {
    if (!zoneable(room)) continue
    const zone = room.polygon.length < 3 ? null : zoneAt(bands, k === 0 ? centroid(room.polygon).x : centroid(room.polygon).y)
    if (zone === null) {
      noZone.push(room.facts.id)
      continue
    }
    zoneRooms.get(zone.id)!.push(room.facts.id)
    const values: Facts = { [fact]: zone.id, ...(zone.name === undefined ? {} : { [`${fact} name`]: zone.name }) }
    const { facts, changed } = withFacts(recordOf.get(room.facts.id)?.properties, values)
    if (changed) rooms.set(room.facts.id, { properties: facts })
  }
  const between = new Map<string, { walls: string[]; doors: string[] }>()
  const bulkheadOf = new Map<string, string>()
  for (const wall of now.plan.walls) {
    if (!onFloor(floorOf(wall))) continue
    const line = lines.find((l) => onLine(wall, axis, l))
    if (line === undefined) continue
    const [below, above] = sidesOf(bands, line)
    const pair = `${label(below)} / ${label(above)}`
    bulkheadOf.set(wall.id, pair)
    const entry = between.get(pair) ?? { walls: [], doors: [] }
    entry.walls.push(wall.id)
    between.set(pair, entry)
    const { facts, changed } = withFacts(wall.properties, { [BULKHEAD]: pair, ...(request.rating === undefined ? {} : { [FIRE_RATING]: request.rating }) })
    if (changed) walls.set(wall.id, { properties: facts })
  }
  for (const opening of now.plan.openings) {
    const pair = bulkheadOf.get(opening.wall)
    if (pair === undefined || opening.type !== 'door') continue
    between.get(pair)!.doors.push(opening.id)
    const values: Facts = { ...(request.fireDoors === true ? { [FIRE_DOOR]: true } : {}), ...(request.rating === undefined ? {} : { [FIRE_RATING]: request.rating }) }
    if (Object.keys(values).length === 0) continue
    const { facts, changed } = withFacts(opening.properties, values)
    if (changed) openings.set(opening.id, { properties: facts })
  }
  const factsStep: Patch = { ...emptyPatch([]), rooms, walls, openings }
  patch = thenPatch(patch, factsStep)

  // The answer: each zone's rooms and floor, the doors between zones, what was not split.
  const nets = roomNets(now)
  const zones = bands.map((z) => {
    const ids = zoneRooms.get(z.id)!
    const area = ids.reduce((sum, id) => sum + (nets.get(id) ?? 0), 0)
    return { id: z.id, name: z.name ?? null, rooms: ids, area: Number(area.toFixed(2)) }
  })
  const said: string[] = []
  if (split.length > 0) said.push(`Split ${split.length} room${split.length === 1 ? '' : 's'} on the zone lines: ${listed(split.map((s) => `${quoted(s.room)} at ${axis} ${s.line} (new ${quoted(s.newRoom)})`), 6)}.`)
  for (const z of zones) said.push(`Zone ${quoted(z.id)}${z.name === null ? '' : ` (${quoted(z.name)})`}: ${z.rooms.length} room${z.rooms.length === 1 ? '' : 's'}, ${z.area.toFixed(2)} m² net.`)
  const betweenList = [...between.entries()].map(([pair, entry]) => ({ zones: pair, ...entry }))
  for (const b of betweenList) {
    const doors = b.doors.length === 0 ? 'no door' : `door${b.doors.length === 1 ? '' : 's'} ${listed(b.doors.map(quoted), 6)}${request.fireDoors === true ? ' (fire doors)' : ''}`
    said.push(`Bulkhead ${quoted(b.zones)}: wall${b.walls.length === 1 ? '' : 's'} ${listed(b.walls.map(quoted), 6)}; ${doors}.`)
  }
  if (lines.length > 0 && betweenList.length === 0) said.push('No wall stands on a zone line.')
  const notKept = notSplit.map((n) => `${quoted(n.room)} runs across the zone line at ${axis} ${n.line} and was not split: ${n.why} It takes the zone of its middle.`)
  const guessed: string[] = []
  if (noZone.length > 0) guessed.push(`In no zone: ${listed(noZone.map(quoted), 6)}; give a band that holds them, or leave them so.`)
  guessed.push(`Each room carries its zone as the facts ${quoted(fact)}${bands.some((z) => z.name !== undefined) ? ` and ${quoted(`${fact} name`)}` : ''}: grid_count by=${fact} with sum=area counts and sums them.`)
  const done: ZonesDone = { zones, between: betweenList, split, notSplit, noZone }
  return {
    ...patch,
    said: [...patch.said, ...said],
    // A line each split says alike (the door centred) is said once.
    guessed: [...new Set([...(patch.guessed ?? []), ...guessed])],
    notKept: [...(patch.notKept ?? []), ...notKept],
    extra: { ...(patch.extra ?? {}), zoneLines: done },
  }
}
