/**
 * ARE-127: grid_measure's what=loop, what=deadends and what=carry, worded. The figures are the
 * quantities' (`loops.ts`, `deadEnds.ts`, `carry.ts`); here they are said in Grid's own words and
 * given as data, lengths in metres in the data and in the person's units in the text.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { carryBody, type CarryStep, type CarryWay } from '../quantities/carry'
import { deadEndsOf } from '../quantities/deadEnds'
import { lapsOf } from '../quantities/loops'
import { roomCalledById, type Survey } from '../quantities/survey'
import { areaText, lengthText } from '../quantities/units'

export const LOOP_RULE = (display: Display): string => english(said('loop.rule', { least: lengthText(tolerance('loopRoundLeast'), display) }))
export const DEADENDS_RULE = english(said('deadends.rule'))
export const CARRY_RULE = english(said('carry.rule'))

const round = (v: number): number => Math.round(v * 1000) / 1000
const roundOrNull = (v: number | null): number | null => (v === null ? null : round(v))

export interface Answer {
  readonly lines: string[]
  readonly data: Record<string, unknown>
}

/** what=loop: the shortest lap through `room`, or every ring of `floor` or of every floor. */
export function loopAnswer(survey: Survey, display: Display, ask: { readonly room?: string; readonly floor?: string }): Answer {
  const L = (v: number): string => lengthText(v, display)
  const called = (id: string) => name(roomCalledById(survey, id))
  const found = lapsOf(survey, ask)
  const lines: Said[] = []
  if (found.laps.length === 0) lines.push(ask.room !== undefined ? said('loop.none.room', { room: called(ask.room) }) : said('loop.none'))
  else {
    lines.push(said('loop.heading'))
    for (const lap of found.laps) {
      lines.push(
        lap.kind === 'band'
          ? said('loop.band', { room: called(lap.rooms[0]!), length: L(lap.length), round: areaText(lap.round, display) })
          : said('loop.ring', { rooms: joined(lap.rooms.map(called), 'join.comma'), length: L(lap.length), vias: joined(lap.vias.map((v) => name(v)), 'join.comma'), round: areaText(lap.round, display) }),
      )
    }
  }
  if (found.manyHoles.length > 0) lines.push(said('loop.manyHoles', { rooms: joined(found.manyHoles.map(called), 'join.comma') }))
  return {
    lines: lines.map((l) => english(l)),
    data: {
      laps: found.laps.map((lap) => ({
        kind: lap.kind,
        floor: lap.floor,
        rooms: lap.rooms,
        vias: lap.vias,
        length: round(lap.length),
        round: round(lap.round),
        points: lap.points.map((p) => [round(p.x), round(p.y)]),
      })),
      manyHoles: found.manyHoles,
    },
  }
}

/** what=deadends: each room's two nearest ways out and its dead end, longest first. */
export function deadEndsAnswer(survey: Survey, display: Display, ask: { readonly room?: string; readonly floor?: string }): Answer {
  const L = (v: number): string => lengthText(v, display)
  const called = (id: string) => name(roomCalledById(survey, id))
  const found = deadEndsOf(survey, ask)
  const lines: Said[] = []
  if (found.rooms.length === 0) lines.push(said('deadends.none'))
  else {
    lines.push(said('deadends.heading'))
    for (const r of found.rooms) {
      const nearest = { room: called(r.room), exit: name(r.nearest.exit), length: L(r.nearest.length) }
      const second = r.second === null ? null : { second: L(r.second.length), secondExit: name(r.second.exit) }
      if (r.partIn === r.room) lines.push(second === null ? said('deadends.apart.one', nearest) : said('deadends.apart', { ...nearest, ...second }))
      else if (r.partIn === null || r.partAt === null) lines.push(second === null ? said('deadends.one', nearest) : said('deadends.oneDoor', { ...nearest, ...second }))
      else lines.push(said('deadends.two', { ...nearest, deadEnd: L(r.deadEnd), partAt: name(r.partAt), partIn: called(r.partIn) }))
    }
    const longest = found.rooms[0]!
    lines.push(said('deadends.longest', { length: L(longest.deadEnd), room: called(longest.room) }))
  }
  if (found.unreached.length > 0) lines.push(said('deadends.unreached', { rooms: joined(found.unreached.map(called), 'join.comma') }))
  const way = (w: { exit: string; length: number; rooms: readonly string[] } | null) => (w === null ? null : { exit: w.exit, length: round(w.length), rooms: w.rooms })
  return {
    lines: lines.map((l) => english(l)),
    data: {
      rooms: found.rooms.map((r) => ({
        room: r.room,
        floor: r.floor,
        point: [round(r.point.x), round(r.point.y)],
        nearest: way(r.nearest),
        second: way(r.second),
        deadEnd: round(r.deadEnd),
        partIn: r.partIn,
        partAt: r.partAt,
      })),
      longest: found.rooms.length === 0 ? null : { room: found.rooms[0]!.room, deadEnd: round(found.rooms[0]!.deadEnd) },
      unreached: found.unreached,
    },
  }
}

function stepLine(step: CarryStep, L: (v: number) => string): Said {
  const via = name(step.via)
  if (!step.measured || step.clear === null) return said('carry.notMeasured', { via, type: step.type })
  if (step.depthFrom === null) return said('carry.notMeasured', { via, type: step.type })
  const values = { via, clear: L(step.clear), depthFrom: L(step.depthFrom), depthInto: step.depthInto === null ? said('carry.open') : L(step.depthInto), longest: L(step.longest ?? 0) }
  if (step.how === 'sideways') return said('carry.sideways', values)
  if (step.how === 'turned') return said('carry.turned', values)
  if (step.longest === 0) return said('carry.wide', { via, clear: L(step.clear) })
  return said('carry.no', values)
}

function wayData(way: CarryWay): Record<string, unknown> {
  return {
    rooms: way.route.rooms,
    length: roundOrNull(way.route.length),
    passes: way.passes,
    steps: way.steps.map((s) => ({
      via: s.via,
      type: s.type,
      from: s.from,
      into: s.into,
      measured: s.measured,
      clear: roundOrNull(s.clear),
      depthFrom: roundOrNull(s.depthFrom),
      depthInto: roundOrNull(s.depthInto),
      longest: s.longest === null ? null : round(s.longest),
      passes: s.passes,
      how: s.how,
    })),
  }
}

/** what=carry: a body `length` by `width` carried from `room` to `to` (a room or `outside`). */
export function carryAnswer(survey: Survey, display: Display, ask: { readonly room: string; readonly to: string; readonly length: number; readonly width: number }): Answer {
  const L = (v: number): string => lengthText(v, display)
  const called = (id: string) => name(roomCalledById(survey, id))
  const to = ask.to === 'outside' ? name('outside') : called(ask.to)
  const carried = carryBody(survey, ask.room, ask.to, { length: ask.length, width: ask.width })
  if (carried === null) return { lines: [english(said('carry.none', { from: called(ask.room), to }))], data: { body: { length: ask.length, width: ask.width }, way: null } }
  const { way } = carried
  const vias = (w: CarryWay) => joined(w.route.steps.map((s) => name(s.via)), 'join.comma')
  const lines: Said[] = [said('carry.heading', { length: L(carried.body.length), width: L(carried.body.width), from: called(ask.room), to, vias: vias(way) })]
  for (const step of way.steps) lines.push(stepLine(step, L))
  if (way.passes) lines.push(said('carry.passes'))
  else {
    lines.push(said('carry.fails', { vias: joined(way.steps.filter((s) => !s.passes).map((s) => name(s.via)), 'join.comma') }))
    if (carried.other !== null) lines.push(said('carry.other', { exit: name(carried.other.route.steps.at(-1)!.via), vias: vias(carried.other), length: carried.other.route.length === null ? '-' : L(carried.other.route.length) }))
    else if (carried.tried > 0) lines.push(said('carry.noOther', { count: carried.tried }))
  }
  return {
    lines: lines.map((l) => english(l)),
    data: {
      body: { length: carried.body.length, width: carried.body.width },
      way: wayData(way),
      other: carried.other === null ? null : wayData(carried.other),
      otherWaysTried: carried.tried,
    },
  }
}
