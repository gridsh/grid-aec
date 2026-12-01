/**
 * ARE-121: `grid_measure what=sight`, what a room, zone, item or point sees of many rooms, zones
 * and items on its floor, worded: each target's share seen from somewhere in the place, the most
 * seen from one point and where, the share of the place it is seen whole from, and the walls,
 * doors, windows and columns that hide the rest; the counts seen whole, in part and not at all.
 *
 * Nothing is worked out here: the figures are the core's `sightAcross` and, for the picture,
 * `seenFloor` (`geometry/visibility.ts`). The source and the targets come in as ids the plan holds.
 */
import type { MultiPolygon } from 'polygon-clipping'
import { floorOf, itemFootprint, planFloors, type Item } from '@ongrid/floorplan/geometry'
import { itemKindWord } from '@ongrid/floorplan/geometry/itemKinds'
import { polygonOf, seenFloor, sightAcross, type SightBlockerKind, type SightSource, type SightTargetFound } from '@ongrid/floorplan/geometry/visibility'
import { english, joined, name, said, type Said, type Value } from '@ongrid/floorplan/messages'
import { multiArea } from '@ongrid/floorplan/geometry/polygons'
import { tolerance } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Vec2 } from '@ongrid/floorplan/geometry/vec2'
import { roomCalled, type Survey, type SurveyRoom } from './survey'
import { lengthText } from './units'

export const SIGHT_RULE = english(said('sight.rule'))

/** What `what=sight` is asked, as ids the plan holds. */
export interface SightAsk {
  /** A room's, zone's or item's id; or `point`. */
  readonly from?: { readonly kind: 'room' | 'item'; readonly id: string }
  readonly point?: Vec2
  /** The floor of the point, as an id. */
  readonly floor?: string
  /** Room, zone and item ids, and item kinds standing for every item of that kind on the floor. None: every other room and zone of the floor. */
  readonly targets?: readonly ({ readonly kind: 'room' | 'item'; readonly id: string } | { readonly kind: 'kind'; readonly word: string })[]
}

/** A call `sightAnswer` cannot answer, in Grid's words. */
export class SightRefused extends Error {}

export type SightStatus = 'full' | 'part' | 'none'

/** The answer: its lines and data, and what the picture shows. */
export interface SightAnswer {
  readonly lines: string[]
  readonly data: Record<string, unknown>
  readonly floor: string
  readonly source: Said
  /** The floor seen from the place, for the picture. */
  readonly seen: MultiPolygon
  /** Each target room's or zone's id with how it is seen, and the walls, doors and windows that hide a target. */
  readonly rooms: ReadonlyMap<string, SightStatus>
  readonly blockers: readonly string[]
  /** Whether any target is a room or zone, which the picture colours. */
  readonly roomTargets: boolean
  /** How many of the place's points the picture's floor is worked out from. */
  readonly picturePoints: number
}

interface Place {
  readonly kind: 'room' | 'zone' | 'item'
  readonly id: string
  readonly label: Said
  readonly floor: string
  readonly outline: ReturnType<typeof polygonOf>
}

const round = (v: number): number => Math.round(v * 1000) / 1000
const at = (p: Vec2): [number, number] => [round(p.x), round(p.y)]

function roomPlace(room: SurveyRoom): Place {
  if (room.polygon.length < 3) throw new SightRefused(english(said('sight.refused.outline', { place: name(room.facts.id) })))
  const zone = room.facts.zoneOf !== undefined
  return { kind: zone ? 'zone' : 'room', id: room.facts.id, label: said(zone ? 'sight.place.zone' : 'sight.place.room', { name: name(roomCalled(room.facts)) }), floor: room.facts.floor, outline: polygonOf(room.polygon, room.holes) }
}

function itemPlace(item: Item): Place {
  return { kind: 'item', id: item.id, label: said('sight.place.item', { kind: itemKindWord(item.kind), name: name(item.id) }), floor: floorOf(item), outline: polygonOf(itemFootprint(item)) }
}

/** A share as a whole percentage, never 100 when not whole nor 0 when some is seen. */
function percent(share: number, whole: boolean): number {
  const p = Math.round(share * 100)
  if (whole) return 100
  return share <= 0 ? 0 : Math.min(99, Math.max(1, p))
}

/** The answer to `what=sight`. Throws `SightRefused` for what it cannot answer. */
export function sightAnswer(survey: Survey, ask: SightAsk, display: Display): SightAnswer {
  const { plan } = survey
  const L = (v: number): string => lengthText(v, display)
  const items = plan.items ?? []
  // The place looked from.
  let place: Place | null = null
  let source: SightSource
  let floor: string
  if (ask.from !== undefined) {
    if (ask.from.kind === 'room') place = roomPlace(survey.byId.get(ask.from.id)!)
    else place = itemPlace(items.find((i) => i.id === ask.from!.id)!)
    source = { kind: 'area', outline: place.outline }
    floor = place.floor
  } else {
    const point = ask.point!
    source = { kind: 'point', at: point }
    floor = ask.floor ?? planFloors(plan)[0]!.id
  }
  const sourceLabel = place?.label ?? said('sight.place.point', { x: L(ask.point!.x), y: L(ask.point!.y) })
  const floorName = planFloors(plan).find((f) => f.id === floor)?.name || floor

  // The places looked at, each once, in the order asked.
  const wanted: Place[] = []
  const key = (p: Place): string => `${p.kind === 'item' ? 'item' : 'room'}:${p.id}`
  const add = (p: Place): void => {
    if (place !== null && key(p) === key(place)) return
    if (!wanted.some((w) => key(w) === key(p))) wanted.push(p)
  }
  if (ask.targets === undefined || ask.targets.length === 0) {
    for (const room of survey.rooms) if (room.facts.floor === floor && room.polygon.length >= 3) add(roomPlace(room))
  } else {
    for (const t of ask.targets) {
      if (t.kind !== 'kind') {
        if (t.kind === 'room') add(roomPlace(survey.byId.get(t.id)!))
        else add(itemPlace(items.find((i) => i.id === t.id)!))
      } else {
        const ofKind = items.filter((i) => i.kind === t.word && floorOf(i) === floor)
        if (ofKind.length === 0) throw new SightRefused(english(said('sight.refused.kind', { kind: name(t.word), floor: name(floorName) })))
        for (const item of ofKind) add(itemPlace(item))
      }
    }
  }
  const onFloor = wanted.filter((w) => w.floor === floor)
  const elsewhere = wanted.filter((w) => w.floor !== floor)
  if (onFloor.length === 0) throw new SightRefused(english(said('sight.refused.none', { floor: name(floorName) })))

  const found = sightAcross(plan, floor, source, onFloor.map((w) => ({ id: w.id, outline: w.outline })))
  const fully = 1 - tolerance('sightUnseen')
  const statusOf = (t: SightTargetFound): SightStatus => (t.best.share >= fully ? 'full' : t.share > 0 ? 'part' : 'none')
  const isPoint = source.kind === 'point'
  const blockerWords = (t: SightTargetFound): Value =>
    t.blockedBy.length === 0 ? said('sight.blockers.unnamed') : joined(t.blockedBy.map((b) => said('sight.blocker', { kind: said(`sight.kind.${b.kind}` as `sight.kind.${SightBlockerKind}`), id: name(b.id) })), 'join.comma', 'join.and')
  const lines: Said[] = []
  const rows = found.targets.map((t, i) => {
    const w = onFloor[i]!
    const status = statusOf(t)
    if (status === 'full') {
      lines.push(isPoint ? said('sight.target.full.point', { target: w.label }) : said('sight.target.full', { target: w.label, share: percent(t.full.share, t.full.share >= fully), x: L(t.full.at!.x), y: L(t.full.at!.y) }))
    } else if (status === 'part') {
      const whole = t.share >= fully
      lines.push(isPoint
        ? said('sight.target.part.point', { target: w.label, share: percent(t.share, false), blockers: blockerWords(t) })
        : said('sight.target.part', { target: w.label, share: percent(t.share, whole), best: percent(t.best.share, false), x: L(t.best.at.x), y: L(t.best.at.y), blockers: blockerWords(t) }))
    } else {
      lines.push(said('sight.target.none', { target: w.label, blockers: blockerWords(t) }))
    }
    return {
      id: w.id,
      kind: w.kind,
      status,
      area: round(t.area),
      share: round(t.share),
      best: { share: round(t.best.share), at: at(t.best.at) },
      full: { share: round(t.full.share), at: t.full.at === null ? null : at(t.full.at) },
      blockedBy: t.blockedBy.map((b) => ({ id: b.id, kind: b.kind, hides: round(b.hides) })),
    }
  })
  const count = (s: SightStatus): number => rows.filter((r) => r.status === s).length
  const points = isPoint ? said('sight.points.one') : said('sight.points.many', { count: found.points.length, step: L(found.step) })
  const heading = said('sight.heading', { source: sourceLabel, floor: name(floorName), points, full: count('full'), count: rows.length, part: count('part'), none: count('none') })
  const tail: Said[] = elsewhere.length === 0 ? [] : [said('sight.otherFloor', { floor: name(floorName), targets: joined(elsewhere.map((w) => w.label), 'join.comma', 'join.and') })]

  // The picture's floor: the rooms of the floor joined, zones being parts of their rooms.
  const floorArea: MultiPolygon = survey.rooms.filter((r) => r.facts.floor === floor && r.facts.zoneOf === undefined && r.polygon.length >= 3).map((r) => polygonOf(r.polygon, r.holes))
  const seen = seenFloor(plan, floor, found.points, floorArea)
  const rooms = new Map<string, SightStatus>()
  rows.forEach((r) => { if (r.kind !== 'item') rooms.set(r.id, r.status) })
  const blockers = [...new Set(found.targets.flatMap((t) => t.blockedBy.filter((b) => b.kind !== 'column').map((b) => b.id)))]
  const picturePoints = Math.min(found.points.length, Math.round(tolerance('sightPicturePoints')))

  return {
    lines: [heading, ...lines, ...tail].map(english),
    data: {
      from: { kind: place?.kind ?? 'point', id: place?.id ?? null, floor, ...(isPoint ? { point: at(ask.point!) } : {}), points: found.points.length, step: round(found.step) },
      counts: { targets: rows.length, full: count('full'), part: count('part'), none: count('none') },
      targets: rows,
      otherFloor: elsewhere.map((w) => ({ id: w.id, kind: w.kind, floor: w.floor })),
      seenArea: round(multiArea(seen)),
    },
    floor,
    source: sourceLabel,
    seen,
    rooms,
    blockers,
    roomTargets: rooms.size > 0,
    picturePoints,
  }
}
