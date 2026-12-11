/**
 * SHT-97: rooms that can be used, past their fixtures and with them. Three findings, each a
 * warning that reads the plan's own use measures (`geometry/use.ts`, as `grid_measure what=use`
 * gives them) against Grid's own indicators (`tolerances.ts`) or the firm's own figures in its
 * `firm-standards.json`, and says which:
 *
 * - `use/passage-narrow`: in a room that holds fixtures, the widest body that gets from a doorway
 *   to another, or from the doorway the room is entered by to its widest point
 *   (`use/passage-width`), is narrower than `usePassageWidth`, or than the firm's `corridor_width`
 *   for that room, with a fixture or a column at the narrowest point. A way narrowed by the walls
 *   alone, or by a doorway itself, is the room's or the door's, not this.
 * - `use/fixture-boxed`: a face a fixture is used from, as its kind says (`usedFrom` in
 *   `itemKinds.ts`: a bed's foot and sides, a wardrobe's front, a table's and a WC's front and
 *   sides), keeps less clear floor (`use/space-by-fixture`) than `useClearSpace`, or than the
 *   firm's `fixture_clearance` for that kind in front of it. Two faces across one gap are one
 *   finding, said of the fixture used from fewer faces.
 * - `room/fixtures-missing`: on a plan that holds fixtures in any room, a kitchen with no sink or
 *   no hob (a kitchen run's units count), a bathroom with no WC, no basin, or no shower or bath (a
 *   shower room no shower), a bedroom with no bed. A design finding: a plan keeps it on purpose by
 *   listing the room in `accepted` (C48).
 *
 * Pure: the set in, the findings out.
 */
import {
  fixtureSpace,
  itemFootprint,
  itemKindDefinition,
  itemNameSaid,
  itemNounSaid,
  liesUnderfoot,
  passageWidth,
  pointInPolygon,
  pointMouth,
  tolerance,
  turningSpace,
  limit,
  type FixtureSpace,
  type Item,
  type Obstacle,
  type Passage,
  type Segment,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { joined, name, num, said, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { showLength } from '@ongrid/floorplan/types/units'
import type { FirmStandard } from '@ongrid/rules'
import { routeBetween } from '../../quantities/measure'
import type { SurveyRoom } from '../../quantities/survey'
import { fixturesOf, mouthOf, waysOf } from '../../quantities/use'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

/** The figure a measure is set against: Grid's own indicator, or the firm's standard. */
export interface UseFigure {
  readonly value: number
  /** The firm's standard it is, or null for Grid's own indicator. */
  readonly firm: FirmStandard | null
}

/** A way through a room narrower than its figure, or closed by its fixtures. */
export interface NarrowWay {
  readonly room: string
  readonly floor: string
  /** The doorway it starts from, by id. */
  readonly from: string
  /** The doorway it ends at, by id, or null for the room's widest point. */
  readonly to: string | null
  /** The widest body that gets through, in metres; null when none does. */
  readonly width: number | null
  /** Where it is narrowest. */
  readonly at: Vec2 | null
  /** The fixtures and columns at the narrowest point, by id. */
  readonly beside: readonly string[]
  readonly figure: UseFigure
}

export type UsedFace = 'front' | 'left' | 'right'

/** A face of a fixture with too little clear floor. */
export interface BoxedFace {
  readonly room: string
  readonly item: string
  readonly face: UsedFace
  /** The clear floor at it, in metres. */
  readonly clear: number
  /** What stands there: a fixture or a column by id, or a doorway by its opening's id, or null for a wall. */
  readonly by: { readonly kind: 'fixture' | 'doorway'; readonly id: string; readonly face?: UsedFace } | null
  readonly figure: UseFigure
}

export type MissingFixture = 'sink' | 'hob' | 'toilet' | 'basin' | 'shower' | 'showerOrBath' | 'bed'
export type FixturesFor = 'kitchen' | 'bathroom' | 'showerRoom' | 'bedroom'

/** A room whose use wants fixtures it does not hold. */
export interface MissingFixtures {
  readonly room: string
  readonly use: FixturesFor
  readonly missing: readonly MissingFixture[]
}

export interface RoomsInUse {
  readonly narrow: readonly NarrowWay[]
  readonly boxed: readonly BoxedFace[]
  readonly missing: readonly MissingFixtures[]
}

/** A table's chairs and stools are what is pulled out at its sides: they stand in no one's way there. */
const PULLED_OUT: ReadonlySet<string> = new Set(['chair', 'stool'])
const SINKS: ReadonlySet<string> = new Set(['sink'])
const HOBS: ReadonlySet<string> = new Set(['hob', 'range'])
const WCS: ReadonlySet<string> = new Set(['toilet'])
const BASINS: ReadonlySet<string> = new Set(['basin', 'vanity', 'double-basin'])
const SHOWERS: ReadonlySet<string> = new Set(['shower'])
const BATHS: ReadonlySet<string> = new Set(['bath'])
const BEDS: ReadonlySet<string> = new Set(['bed'])

/** A room used as bathroom is a shower room when its own name says shower and not bath. */
const isShowerRoom = (roomName: string): boolean => /shower/i.test(roomName) && !/bath/i.test(roomName)

/** The largest of the firm's figures for a measure that apply, or null. */
function firmFigure(standards: readonly FirmStandard[], applies: (s: FirmStandard) => boolean): UseFigure | null {
  const found = standards.filter(applies).sort((a, b) => b.value - a.value)[0]
  return found === undefined ? null : { value: found.value, firm: found }
}

/** The way through a room is set against the firm's corridor width for its use (unstated uses: the rooms used as corridor), else Grid's own. */
function passageFigure(room: SurveyRoom, standards: readonly FirmStandard[]): UseFigure {
  const use = room.facts.use
  return (
    firmFigure(standards, (s) => s.measure === 'corridor_width' && (s.uses.length > 0 ? use !== undefined && s.uses.includes(use) : use === 'corridor')) ?? {
      value: limit('usePassageWidth'),
      firm: null,
    }
  )
}

/** A fixture's front is set against the firm's clearance in front of its kind, else Grid's own; its sides against Grid's own. */
function faceFigure(kind: string, face: UsedFace, standards: readonly FirmStandard[]): UseFigure {
  const own = { value: limit('useClearSpace'), firm: null }
  if (face !== 'front') return own
  return firmFigure(standards, (s) => s.measure === 'fixture_clearance' && (s.kinds.length === 0 || s.kinds.includes(kind))) ?? own
}

const short = (measured: number, figure: UseFigure): boolean => measured + tolerance('joint') < figure.value

function distanceToSegment(p: Vec2, [a, b]: Segment): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const span = abx * abx + aby * aby
  const t = span === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / span))
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t))
}

/** The least distance between two segments that do not cross. */
const segmentsApart = (s: Segment, t: Segment): number => Math.min(distanceToSegment(s[0], t), distanceToSegment(s[1], t), distanceToSegment(t[0], s), distanceToSegment(t[1], s))

const edgesOf = (ring: readonly Vec2[]): Segment[] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const)

/** The segment of a face of a fixture: its front, or its left or right side as seen from its front. */
function faceSegment(outline: readonly Vec2[], face: UsedFace): Segment {
  const [backLeft, backRight, frontRight, frontLeft] = outline
  if (face === 'front') return [frontLeft!, frontRight!]
  return face === 'left' ? [backLeft!, frontLeft!] : [backRight!, frontRight!]
}

/** The clear floor at a face, as `fixtureSpace` measured it. */
const clearAt = (space: FixtureSpace, face: UsedFace): number | null => (face === 'front' ? space.front : face === 'left' ? space.left : space.right)

/**
 * What stands at a face across its clear floor: the fixture or column whose taking away widens it,
 * of those as near as the clear floor; else a doorway of the room as near; else a wall (null).
 */
function standsAt(item: Item, face: UsedFace, clear: number, space: FixtureSpace, room: SurveyRoom, others: readonly Obstacle[], doorways: readonly { via: string; mouth: Segment }[]): BoxedFace['by'] {
  if (face === 'front' && space.frontBy !== null) return { kind: 'fixture', id: space.frontBy }
  const segment = faceSegment(itemFootprint(item), face)
  const near = clear + tolerance('wallContact')
  if (face !== 'front') {
    for (const other of others) {
      if (other.id === item.id || !edgesOf(other.outline).some((edge) => segmentsApart(segment, edge) <= near)) continue
      const without = clearAt(fixtureSpace(item, room.polygon, room.holes, others.filter((o) => o.id !== other.id)), face)
      if (without === null || without > clear + tolerance('wallContact')) return { kind: 'fixture', id: other.id }
    }
  }
  const doorway = doorways.find((d) => segmentsApart(segment, d.mouth) <= near)
  return doorway === undefined ? null : { kind: 'doorway', id: doorway.via }
}

/** The rooms a check of use reads: rooms with an outline, not zones, outdoor spaces or voids. */
const usable = (room: SurveyRoom): boolean => room.polygon.length >= 3 && room.facts.zoneOf === undefined && room.facts.outdoor === undefined && room.facts.void === undefined

/** Every way through a room and every face of its fixtures, measured, and the fixtures its use wants. */
export function roomsInUse(context: CiContext): RoomsInUse {
  const survey = context.survey
  const standards = context.set.standards ?? []
  const { rows, itemById, obstacles: onFloor } = fixturesOf(survey)
  // Fixtures and furniture that stand on the floor; a point, a light or a rug is in no one's way.
  const standing = rows.filter((row) => row.group !== 'point' && !liesUnderfoot(row.kind))
  const narrow: NarrowWay[] = []
  const boxed: BoxedFace[] = []
  const missing: MissingFixtures[] = []
  for (const room of survey.rooms) {
    if (!usable(room)) continue
    const own = standing.filter((row) => row.room === room.facts.id)
    if (own.length === 0) continue
    const obstacles = onFloor(room.facts.floor)
    const doorways = waysOf(survey, room).flatMap((way) => {
      const mouth = mouthOf(survey, room, way.via)
      return mouth === null ? [] : [{ via: way.via, mouth }]
    })
    narrow.push(...narrowWays(context, room, obstacles, doorways, standards))
    boxed.push(...boxedFaces(room, own.map((row) => itemById.get(row.id)!), obstacles, doorways, standards, (id) => itemById.get(id)?.kind))
  }
  // A plan is furnished when it holds a fixture or furniture in any room.
  if (standing.some((row) => row.room !== null)) {
    for (const room of survey.rooms) {
      const wants = room.polygon.length >= 3 && room.facts.outdoor === undefined && room.facts.void === undefined ? fixturesFor(room) : null
      if (wants === null) continue
      const held = heldKinds(room, standing.filter((row) => row.floor === room.facts.floor).map((row) => itemById.get(row.id)!))
      const lacks = lacking(wants, held)
      if (lacks.length > 0) missing.push({ room: room.facts.id, use: wants, missing: lacks })
    }
  }
  return { narrow, boxed, missing }
}

function narrowWays(context: CiContext, room: SurveyRoom, obstacles: readonly Obstacle[], doorways: readonly { via: string; mouth: Segment }[], standards: readonly FirmStandard[]): NarrowWay[] {
  if (doorways.length === 0) return []
  const figure = passageFigure(room, standards)
  const pairs: { from: string; to: string | null; a: Segment; b: Segment }[] = []
  for (let i = 0; i < doorways.length; i++) for (let j = i + 1; j < doorways.length; j++) pairs.push({ from: doorways[i]!.via, to: doorways[j]!.via, a: doorways[i]!.mouth, b: doorways[j]!.mouth })
  // The doorway the room is entered by: the first step of its way out, else its first doorway.
  const out = routeBetween(context.survey, room.facts.id, 'outside', false)?.steps[0]?.via
  const entered = doorways.find((d) => d.via === out) ?? doorways[0]!
  const widest = turningSpace(room.polygon, room.holes, obstacles).at
  pairs.push({ from: entered.via, to: null, a: entered.mouth, b: pointMouth(widest) })
  const found: { way: NarrowWay; passage: Passage | null }[] = []
  for (const pair of pairs) {
    const passage = passageWidth(room.polygon, room.holes, obstacles, pair.a, pair.b)
    const base = { room: room.facts.id, floor: room.facts.floor, from: pair.from, to: pair.to, figure }
    if (passage === null) {
      if (!found.some((f) => f.passage === null && f.way.from === pair.from)) found.push({ way: { ...base, width: null, at: null, beside: [] }, passage })
      continue
    }
    if (passage.atDoorway || !short(passage.width, figure)) continue
    // What stands at the narrowest point: as the measure names it, else what comes within a step
    // or two of the body there, where the measure's point stands just past a fixture's corner.
    const reach = passage.width / 2 + 2 * passage.step
    const beside = passage.beside.fixtures.length > 0 ? passage.beside.fixtures : obstacles.filter((o) => edgesOf(o.outline).some((edge) => distanceToSegment(passage.at, edge) <= reach)).map((o) => o.id)
    // A way narrowed by the walls alone, or by a doorway, is the room's or the door's.
    if (beside.length === 0) continue
    // One pinch is one finding, for the first pair of doorways it narrows.
    const same = found.some((f) => f.passage !== null && Math.hypot(f.passage.at.x - passage.at.x, f.passage.at.y - passage.at.y) <= 2 * passage.step && Math.abs(f.passage.width - passage.width) <= passage.step)
    if (!same) found.push({ way: { ...base, width: passage.width, at: passage.at, beside }, passage })
  }
  return found.map((f) => f.way)
}

function boxedFaces(
  room: SurveyRoom,
  items: readonly Item[],
  obstacles: readonly Obstacle[],
  doorways: readonly { via: string; mouth: Segment }[],
  standards: readonly FirmStandard[],
  kindOf: (id: string) => string | undefined
): BoxedFace[] {
  const faces: BoxedFace[] = []
  const usedFromOf = (kind: string) => itemKindDefinition(kind)?.usedFrom
  for (const item of items) {
    const used = usedFromOf(item.kind)
    if (used === undefined) continue
    const others = item.kind === 'table' ? obstacles.filter((o) => !PULLED_OUT.has(kindOf(o.id) ?? '')) : obstacles
    const space = fixtureSpace(item, room.polygon, room.holes, others)
    const measured: { face: UsedFace; clear: number }[] = []
    if (used.front === true && space.front !== null) measured.push({ face: 'front', clear: space.front })
    if (used.sides !== undefined && space.sides) {
      const sides = (['left', 'right'] as const).flatMap((face) => {
        const clear = clearAt(space, face)
        return clear === null ? [] : [{ face, clear }]
      })
      // A bed may stand against a wall at one side, so long as the other is open to be got in from.
      const againstWall = (s: { face: UsedFace; clear: number }): boolean => s.clear <= tolerance('wallContact') && standsAt(item, s.face, s.clear, space, room, others, doorways) === null
      const kept = used.sides === 'one' && sides.length === 2 && sides.filter(againstWall).length === 1 ? sides.filter((s) => !againstWall(s)) : used.sides === 'one' && sides.length === 1 && againstWall(sides[0]!) ? [] : sides
      measured.push(...kept)
    }
    for (const { face, clear } of measured) {
      const figure = faceFigure(item.kind, face, standards)
      if (!short(clear, figure)) continue
      faces.push({ room: room.facts.id, item: item.id, face, clear, by: standsAt(item, face, clear, space, room, others, doorways), figure })
    }
  }
  // Two faces across one gap are one finding, of the fixture used from fewer faces (the first in the plan when even).
  const faceCount = (id: string): number => {
    const used = usedFromOf(items.find((i) => i.id === id)?.kind ?? '')
    return (used?.front === true ? 1 : 0) + (used?.sides === undefined ? 0 : 2)
  }
  const kept: BoxedFace[] = []
  const dropped = new Set<BoxedFace>()
  for (const face of faces) {
    if (dropped.has(face)) continue
    const across = face.by?.kind === 'fixture' ? faces.find((o) => o !== face && !dropped.has(o) && o.item === face.by!.id && o.by?.kind === 'fixture' && o.by.id === face.item && Math.abs(o.clear - face.clear) <= tolerance('joint')) : undefined
    if (across === undefined) {
      kept.push(face)
      continue
    }
    const [said, other] = faceCount(across.item) < faceCount(face.item) ? [across, face] : [face, across]
    dropped.add(across)
    kept.push({ ...said, by: { kind: 'fixture', id: other.item, face: other.face } })
  }
  return kept
}

/** What a room's use wants of its fixtures, or null for a use that wants none here. */
function fixturesFor(room: SurveyRoom): FixturesFor | null {
  switch (room.facts.use) {
    case 'kitchen':
      return 'kitchen'
    case 'bathroom':
      return isShowerRoom(room.facts.name) ? 'showerRoom' : 'bathroom'
    case 'bedroom':
      return 'bedroom'
    default:
      return null
  }
}

/** The kinds of the items on a room's floor that stand in it (a zone's too, by its outline), and a kitchen run's units as kinds. */
function heldKinds(room: SurveyRoom, items: readonly Item[]): ReadonlySet<string> {
  const held = new Set<string>()
  for (const item of items) {
    if (!pointInPolygon({ x: item.at[0], y: item.at[1] }, room.polygon, room.holes)) continue
    held.add(item.kind)
    for (const unit of item.run?.units ?? []) if (unit.kind !== undefined) held.add(unit.kind)
  }
  return held
}

function lacking(wants: FixturesFor, held: ReadonlySet<string>): MissingFixture[] {
  const has = (kinds: ReadonlySet<string>): boolean => [...kinds].some((k) => held.has(k))
  const out: MissingFixture[] = []
  if (wants === 'kitchen') {
    if (!has(SINKS)) out.push('sink')
    if (!has(HOBS)) out.push('hob')
    return out
  }
  if (wants === 'bedroom') return has(BEDS) ? [] : ['bed']
  if (!has(WCS)) out.push('toilet')
  if (!has(BASINS)) out.push('basin')
  if (wants === 'showerRoom' ? !has(SHOWERS) : !has(SHOWERS) && !has(BATHS)) out.push(wants === 'showerRoom' ? 'shower' : 'showerOrBath')
  return out
}

// ── The findings, in words ───────────────────────────────────────────────────────────────────

/** A doorway a way starts or ends at, or the room's widest point. */
function wayEnd(context: CiContext, id: string | null): Value {
  if (id === null) return said('ci.way.widest')
  const opening = context.plan.openings.find((o) => o.id === id)
  if (opening === undefined) return said('ci.way.line', { id: name(id) })
  return said(opening.type === 'door' ? 'ci.way.door' : 'ci.way.opening', { id: name(id) })
}

/** A fixture or a column, as a line names it in a sentence. */
function standingThing(context: CiContext, id: string): Value {
  const item = (context.plan.items ?? []).find((i) => i.id === id)
  if (item !== undefined) return itemNameSaid(item)
  const column = (context.plan.columns ?? []).find((c) => c.id === id)
  return column === undefined ? name(id) : said('ci.part.column', { id: name(id) })
}

/** Whose figure it is: Grid's own indicator, which, or the firm's, which and in which file. */
function whose(context: CiContext, figure: UseFigure, what: 'passage' | 'space'): Value {
  const firm = figure.firm
  if (firm === null) return said(`ci.figure.grid.${what}` as MessageKey)
  const file = name(context.set.sheets.file)
  return firm.name === null ? said('ci.figure.firm', { measure: firm.measure, file }) : said('ci.figure.firm.named', { measure: firm.measure, name: name(firm.name), file })
}

const faceSaid = (face: UsedFace): Value => said(`ci.face.${face}` as MessageKey)

export const roomsInUseCheck: CiCheck = {
  name: words('ci.check.roomsInUse'),
  warnsOnly: true,
  run(context) {
    const found = roomsInUse(context)
    const metres = (value: number): string => showLength(value, context.display)
    const out: CiFinding[] = []
    for (const way of found.narrow) {
      const figure = metres(way.figure.value)
      const ends = { from: spoken(wayEnd(context, way.from)), to: spoken(wayEnd(context, way.to)), floor: spoken(context.floor(way.floor)) }
      const by = whose(context, way.figure, 'passage')
      out.push(
        finding({
          code: 'use/passage-narrow',
          severity: 'warn',
          where: [way.room, way.from, ...(way.to === null ? [] : [way.to]), ...way.beside],
          about: context.room(way.room),
          found:
            way.width === null || way.at === null
              ? words('ci.found.passageClosed', ends)
              : words('ci.found.passageNarrow', {
                  ...ends,
                  width: metres(way.width),
                  x: num(way.at.x.toFixed(2)),
                  y: num(way.at.y.toFixed(2)),
                  beside: joined(way.beside.map((id) => standingThing(context, id)), 'join.comma', 'join.and'),
                }),
          fits:
            way.width === null
              ? words('ci.fits.passageClosed', { figure, whose: by })
              : words('ci.fits.passageNarrow', { figure, whose: by, more: metres(way.figure.value - way.width) }),
          fix: fixOf('use/passage-narrow'),
        }),
      )
    }
    for (const face of found.boxed) {
      const item = (context.plan.items ?? []).find((i) => i.id === face.item)!
      const by =
        face.by === null
          ? said('ci.by.wall')
          : face.by.kind === 'doorway'
            ? wayEnd(context, face.by.id)
            : face.by.face === undefined
              ? standingThing(context, face.by.id)
              : said('ci.by.face', { face: faceSaid(face.by.face), item: standingThing(context, face.by.id) })
      out.push(
        finding({
          code: 'use/fixture-boxed',
          severity: 'warn',
          where: [face.item, ...(face.by === null ? [] : [face.by.id]), face.room],
          about: itemNounSaid(item),
          found: words('ci.found.fixtureBoxed', { clear: metres(face.clear), face: faceSaid(face.face), by, room: spoken(context.room(face.room)) }),
          fits: words('ci.fits.fixtureBoxed', { figure: metres(face.figure.value), whose: whose(context, face.figure, 'space'), more: metres(face.figure.value - face.clear) }),
          fix: fixOf('use/fixture-boxed'),
        }),
      )
    }
    for (const room of found.missing) {
      out.push(
        finding({
          code: 'room/fixtures-missing',
          severity: 'warn',
          where: [room.room],
          about: context.room(room.room),
          found: words('ci.found.fixturesMissing', {
            use: said(`ci.fixturesFor.${room.use}` as MessageKey),
            missing: joined(room.missing.map((m) => said(`ci.lacks.${m}` as MessageKey)), 'join.comma', 'join.and'),
          }),
          fits: words('ci.fits.fixturesMissing', { adds: joined(room.missing.map((m) => said(`ci.adds.${m}` as MessageKey)), 'join.comma', 'join.and') }),
          fix: fixOf('room/fixtures-missing'),
        }),
      )
    }
    return out
  },
}
