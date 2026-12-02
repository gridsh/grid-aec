/**
 * The parking changes (CNT-46): rows of bays placed in a room (`placeBays`, `grid_place_bays`) and
 * a ramp added between two floors (`addRamp`, `grid_add_ramp`). Each is a patch of the plan's own
 * `bays` or `ramps`, as every change is, and lays them out by rooms text's own reading of their
 * words (`layBays` and `layRamp` in `rooms/parking.ts`), so a tool and a `bays` or `ramp` line give
 * the same bays and ramps.
 *
 * A group placed again replaces its own bays (`<group>-<k>`), so a fill can be tried again with
 * another module. With no `numbered`, the bays are numbered on from the highest number the floor's
 * other bays carry, or from 1.
 */
import { baysSummary, layBays, layRamp, numberAfter, ParkingRefused, rampSummary, type BayKind, type BayRows, type BaysMade, type ParkingWay, type RampMade, type RampWords } from '@ongrid/floorplan/rooms'
import { floorOf } from '@ongrid/floorplan/geometry/floors'
import { parkingIssues, planRamps, type RampLayout } from '@ongrid/floorplan/geometry/parking'
import { RampSchema, type Bay, type FloorPlan, type Ramp, type RampSegment, type RampUse } from '@ongrid/floorplan/types/floorplan'
import { metresText } from '@ongrid/floorplan/geometry/rounding'
import { english, num, said } from '@ongrid/floorplan/messages'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

/** What a `grid_place_bays` call says: a row along a side of a room, or the room filled. */
export interface BaysRequest {
  readonly group: string
  readonly room: string
  /** A row against this side; the room filled with rows and aisles when left out. */
  readonly along?: ParkingWay
  readonly width?: number
  readonly length?: number
  readonly kind?: BayKind
  readonly aisle?: number
  readonly rows?: BayRows
  readonly from?: ParkingWay
  readonly count?: number
  readonly offset?: number
  readonly inset?: number
  readonly numbered?: string
  readonly floor?: string
}

/** What a `grid_add_ramp` call says: every field but the floors and the width is left out when not given. */
export interface RampRequest extends Omit<RampWords, 'id'> {
  readonly id?: string
  /** LVL-39: an end's own level (metres), the ground there (`'ground'`) or a named spot level, instead of its floor's. */
  readonly fromLevel?: number
  readonly toLevel?: number
  readonly fromPoint?: string
  readonly toPoint?: string
  /** LVL-45: how it climbs, stretch by stretch from its `from` end; one stretch may leave its length to Grid. */
  readonly profile?: readonly RampSegment[]
  /** CMD-107: who it is for; a ramp for vehicles when left out. */
  readonly use?: RampUse
}

const M = (v: number): string => `${Math.round(v * 1000) / 1000 + 0} m`
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:]$/.test(text) ? '' : '.'}`

/** The ids of the plan's other parts, which a bay's or a ramp's may not take. */
const otherIds = (plan: FloorPlan): Set<string> =>
  new Set([...plan.walls.map((w) => w.id), ...plan.rooms.map((r) => r.id), ...plan.openings.map((o) => o.id), ...(plan.stairs ?? []).map((s) => s.id), ...(plan.items ?? []).map((i) => i.id), ...(plan.columns ?? []).map((c) => c.id)])

/** Whether a bay is one of a group's: `<group>-<k>`. */
const ofGroup = (bay: Bay, group: string): boolean => bay.id.startsWith(`${group}-`) && /^\d+$/.test(bay.id.slice(group.length + 1))

const byNumber = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** The number after the highest the floor's bays carry, or 1. */
function nextNumber(bays: readonly Bay[], floor: string): string {
  const numbers = bays.filter((b) => floorOf(b) === floor && b.number !== undefined && /\d$/.test(b.number)).map((b) => b.number!)
  if (numbers.length === 0) return '1'
  return numberAfter(numbers.sort(byNumber.compare)[numbers.length - 1]!, 1)
}

function refusedAs<T>(make: () => T): T {
  try {
    return make()
  } catch (error) {
    if (error instanceof ParkingRefused) throw new EditRefused(sentence(error.message))
    throw error
  }
}

/** A row of bays along a side of a room, or the room filled with rows and aisles; a group placed again is replaced. */
export function placeBays(survey: Survey, request: BaysRequest): Patch {
  const plan = survey.plan
  const all = plan.bays ?? []
  const replaced = all.filter((b) => ofGroup(b, request.group))
  const kept = all.filter((b) => !ofGroup(b, request.group))
  const sized = request.width !== undefined || request.length !== undefined
  if (sized && request.kind !== undefined) throw new EditRefused('Give the bay\'s size (width and length) or its kind, not both.')
  if (request.along === undefined && (request.offset !== undefined || request.inset !== undefined)) throw new EditRefused('offset and inset are for a row along a side: give along, or leave them out to fill the room.')
  if (request.along !== undefined && (request.aisle !== undefined || request.rows !== undefined)) throw new EditRefused('aisle and rows are for a room filled with rows: leave out along to fill the room, or them for one row.')
  const words = (numbered: string | undefined) => ({
    group: request.group,
    how: request.along === undefined ? ('fill' as const) : ('along' as const),
    room: request.room,
    ...(request.along === undefined ? {} : { side: request.along }),
    ...(request.width === undefined ? {} : { width: request.width }),
    ...(request.length === undefined ? {} : { length: request.length }),
    ...(request.kind === undefined ? {} : { kind: request.kind }),
    ...(request.aisle === undefined ? {} : { aisle: request.aisle }),
    ...(request.rows === undefined ? {} : { rows: request.rows }),
    ...(request.from === undefined ? {} : { from: request.from }),
    ...(request.count === undefined ? {} : { count: request.count }),
    ...(request.offset === undefined ? {} : { offset: request.offset }),
    ...(request.inset === undefined ? {} : { inset: request.inset }),
    ...(numbered === undefined ? {} : { numbered }),
    ...(request.floor === undefined ? {} : { floor: request.floor }),
  })
  const rest: FloorPlan = { ...plan, bays: kept }
  // Laid once to find the room's floor, then numbered on from that floor's bays when not told.
  let made: BaysMade = refusedAs(() => layBays(rest, words(request.numbered ?? '1'), null, kept))
  const numbered = request.numbered ?? nextNumber(kept, made.floor)
  if (numbered !== '1' && request.numbered === undefined) made = refusedAs(() => layBays(rest, words(numbered), null, kept))
  const taken = otherIds(plan)
  const keptIds = new Set(kept.map((b) => b.id))
  const clash = made.bays.find((b) => taken.has(b.id) || keptIds.has(b.id))
  if (clash !== undefined) throw new EditRefused(`The id ${clash.id} is another part's already: give the bays a group of their own.`)
  const said = [
    `${replaced.length === 0 ? 'Placed' : `Placed again (replacing ${replaced.length})`} ${baysSummary(made)}.`,
    ...made.guesses.map(sentence),
    ...(request.numbered === undefined ? [`The numbers count on from ${numbered === '1' ? '1, the floor having no numbered bay' : `the floor's highest, to ${numbered}`}; give numbered for your own.`] : []),
  ]
  return {
    ...emptyPatch(said),
    plan: { bays: [...kept, ...made.bays] },
    extra: { bays: made.bays.length, group: request.group, first: made.bays[0]!.id, last: made.bays[made.bays.length - 1]!.id },
  }
}

const twice = (level: number | undefined, point: string | undefined): boolean => level !== undefined && point !== undefined

/** LVL-39: the ramp laid out with the levels of its own ends, or refused with the check's sentence. */
function ownEnds(plan: FloorPlan, ramp: Ramp): RampLayout {
  const checked = RampSchema.safeParse(ramp)
  if (!checked.success) throw new ParkingRefused(`the ramp would not be read: ${checked.error.issues[0]!.message}.`)
  const withRamp: FloorPlan = { ...plan, ramps: [...(plan.ramps ?? []).filter((r) => r.id !== ramp.id), ramp] }
  const error = parkingIssues(withRamp).find((issue) => issue.id === ramp.id && issue.severity === 'error')
  const layout = planRamps(withRamp).ramps.find((r) => r.id === ramp.id)
  if (error !== undefined || layout === undefined) throw new ParkingRefused(error === undefined ? `ramp ${ramp.id} could not be laid out.` : `${error.message.charAt(0).toLowerCase()}${error.message.slice(1)}`)
  return layout
}

/** A ramp added between two floors: straight in its room, along its middle line, or a helix. */
export function addRamp(survey: Survey, request: RampRequest): Patch {
  const plan = survey.plan
  const ramps = plan.ramps ?? []
  let id = request.id
  if (id === undefined) {
    let n = ramps.length + 1
    while (ramps.some((r) => r.id === `ramp-${n}`)) n++
    id = `ramp-${n}`
  } else if (ramps.some((r) => r.id === id)) throw new EditRefused(`The plan has a ramp with the id ${id} already: give the new one its own.`)
  else if (otherIds(plan).has(id) || (plan.bays ?? []).some((b) => b.id === id)) throw new EditRefused(`The id ${id} is another part's already: give the ramp its own.`)
  const { fromLevel, toLevel, fromPoint, toPoint, profile, use, ...laid } = request
  const states = (level: number | undefined, point: string | undefined): boolean => level !== undefined || point !== undefined
  if (twice(fromLevel, fromPoint) || twice(toLevel, toPoint)) throw new EditRefused('Give an end its level or its point (a spot level\'s label, or ground), not both.')
  const words: RampWords = { ...laid, id }
  const made: RampMade = refusedAs(() => layRamp(plan, words))
  // The ends' own levels are put on the ramp as it is laid out, and the whole is checked again.
  const ends = {
    ...(fromLevel === undefined ? {} : { fromLevel }),
    ...(toLevel === undefined ? {} : { toLevel }),
    ...(fromPoint === 'ground' ? { fromGround: true as const } : fromPoint === undefined ? {} : { fromPoint }),
    ...(toPoint === 'ground' ? { toGround: true as const } : toPoint === undefined ? {} : { toPoint }),
  }
  const stated = states(fromLevel, fromPoint) || states(toLevel, toPoint)
  const marked: Ramp = use === undefined || use === 'vehicle' ? made.ramp : { ...made.ramp, use }
  const ended: Ramp = stated ? { ...marked, ...ends } : marked
  const layout = stated ? refusedAs(() => ownEnds(plan, ended)) : made.layout
  // LVL-45: how it climbs, stretch by stretch, as the request states it, and the length that needs.
  const ramp: Ramp = profile === undefined ? ended : { ...ended, profile: profile.map((s) => ({ ...s })) }
  const profiled = profile === undefined ? undefined : planRamps({ ...plan, ramps: [...ramps, ramp] }).ramps.find((r) => r.id === id)?.profile ?? undefined
  const where = made.room === null ? 'along its middle line' : request.shape === 'helix' ? `a helix in ${made.room}` : `in ${made.room}`
  const helixAt = request.shape === 'helix' && made.room === null ? 'a helix' : where
  return {
    ...emptyPatch([
      `Added ramp ${id} from floor ${ramp.from} to floor ${ramp.to}, ${helixAt}, ${M(ramp.width)} wide.`,
      ...made.guesses.map(sentence),
      sentence(rampSummary(layout)),
      ...(profiled === undefined ? [] : [english(said('edit.ramp.profile', { count: profiled.stretches.length, needed: num(metresText(profiled.length)), length: num(metresText(layout.length)) }))]),
    ]),
    plan: { ramps: [...ramps, ramp] },
    extra: { ramp: id, rise: layout.rise, length: layout.length, slope: layout.slope, points: ramp.run.length, ...(profiled === undefined ? {} : { profileLength: profiled.length }) },
  }
}
