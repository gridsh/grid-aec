/**
 * LVL-41: a lift's car and doors on a way, and set against the person's own figure for a car.
 *
 * The car is what the plan states on the lift's rooms (`liftCar`, read for the shaft by the core's
 * `planLifts`). A way that rides a lift boards it through a landing door on one floor and leaves
 * it through one on another: those are the openings into the shaft room the way passes, measured
 * as every door is (`doorClearanceOf`); where the plan draws a doorless opening there and the lift
 * states its landing doors, the stated width is taken.
 *
 * The person's `lift_car` (BRF-1) sets the car's width, depth and car door; with no car door in
 * it, the car door is set against their `door_width` (a clear width) when they give one. Grid
 * holds no car size of its own. The words come from the message files.
 *
 * Pure: the way, the joins and the shafts in, the rides out.
 */
import { liftShaftOf, tolerance, type FloorJoin, type LiftRoom, type LiftShaft } from '@ongrid/floorplan/geometry'
import type { LiftCar } from '@ongrid/floorplan/types/floorplan'
import { joined, said, say, type Joined, type MessageKey } from '@ongrid/floorplan/messages'
import type { FigureWish } from '../brief/brief'

/** The person's figure for a lift car: the least width, depth and car door, in metres. */
export interface LiftCarFigure {
  readonly width: number
  readonly depth: number
  /** The least car door: the figure's own, else the person's clear door width; null with neither. */
  readonly door: number | null
  /** Where the car door's figure came from. */
  readonly doorFrom: 'lift_car' | 'door_width' | null
  readonly quote: string | null
}

/** The person's lift car figure, from their brief's figures; null when they give none. */
export function liftCarFigure(yours: readonly FigureWish[]): LiftCarFigure | null {
  const car = yours.find((w) => w.figure === 'lift_car' && w.lift !== undefined)
  if (car === undefined || car.lift === undefined) return null
  const doorWidth = yours.find((w) => w.figure === 'door_width' && (w.door === null || w.door === 'clear'))
  const door = car.lift.door ?? doorWidth?.value ?? null
  const doorFrom = car.lift.door !== null ? 'lift_car' : doorWidth !== undefined ? 'door_width' : null
  return { width: car.value, depth: car.lift.depth, door, doorFrom, quote: car.quote }
}

export type CarPart = 'width' | 'depth' | 'door'

/** A car set against the person's figure: the parts short of it, and the car door when the lift states none. */
export interface CarAgainst {
  readonly figure: LiftCarFigure
  readonly short: boolean
  readonly shortIn: readonly CarPart[]
  /** True when the figure asks a car door and the lift states none. */
  readonly doorUnknown: boolean
}

export function carAgainst(car: LiftCar, figure: LiftCarFigure): CarAgainst {
  const near = tolerance('joint')
  const shortIn: CarPart[] = []
  if (car.width + near < figure.width) shortIn.push('width')
  if (car.depth + near < figure.depth) shortIn.push('depth')
  const doorUnknown = figure.door !== null && car.door === undefined
  if (figure.door !== null && car.door !== undefined && car.door + near < figure.door) shortIn.push('door')
  return { figure, short: shortIn.length > 0, shortIn, doorUnknown }
}

/** A landing door a way passes: the opening into the shaft room where it boards, or out of it where it leaves. */
export interface LiftLanding {
  readonly floor: string
  readonly via: string
  /** Its clear width: Grid's, or the lift's stated landing door for a doorless opening; null when Grid cannot tell. */
  readonly clear: number | null
  /** True when `clear` is the lift's stated landing door. */
  readonly stated: boolean
}

/** One ride in a lift on a way. */
export interface AccessLift {
  /** The room it is boarded in and the room it is left from. */
  readonly board: LiftRoom
  readonly leave: LiftRoom
  readonly car: LiftCar | null
  /** True when the shaft's rooms state different cars: `car` is the least of each. */
  readonly differs: boolean
  readonly landings: readonly LiftLanding[]
  /** The car against the person's figure; null with no figure or no car. */
  readonly against: CarAgainst | null
}

/** A way's stretch on one floor, as the access measure keeps it. */
interface Leg {
  readonly floor: string
  readonly vias: readonly { readonly via: string; readonly into: string }[]
}

/** What a landing's opening is: its clear width, and whether it is doorless. */
export type LandingOf = (via: string) => { readonly clear: number | null; readonly doorless: boolean }

/**
 * The rides in a lift on a way: `legs` one more than `path`, each join between two legs. Rides on
 * one shaft over several floors in a row are one ride.
 */
export function liftRides(legs: readonly Leg[], path: readonly FloorJoin[], shafts: readonly LiftShaft[], landing: LandingOf, figure: LiftCarFigure | null): AccessLift[] {
  const rides: AccessLift[] = []
  for (let i = 0; i < path.length; i++) {
    const first = path[i]!
    if (first.kind !== 'lift') continue
    const shaft = liftShaftOf(shafts, first.lower)
    let k = i
    while (k + 1 < path.length && path[k + 1]!.kind === 'lift' && shaft !== undefined && liftShaftOf(shafts, path[k + 1]!.lower) === shaft) k++
    const before = legs[i]
    const after = legs[k + 1]
    const board = before !== undefined && before.floor === first.lower.floor ? first.lower : first.upper
    const last = path[k]!
    const leave = after !== undefined && after.floor === last.lower.floor ? last.lower : last.upper
    const car = shaft?.car ?? null
    const landingAt = (floor: string, via: string): LiftLanding => {
      const found = landing(via)
      if (found.doorless && car?.landingDoor !== undefined) return { floor, via, clear: car.landingDoor, stated: true }
      return { floor, via, clear: found.clear, stated: false }
    }
    const landings: LiftLanding[] = []
    const into = before?.vias[before.vias.length - 1]
    if (into !== undefined && into.into === board.room) landings.push(landingAt(board.floor, into.via))
    const out = after?.vias[0]
    if (out !== undefined) landings.push(landingAt(leave.floor, out.via))
    rides.push({ board, leave, car, differs: shaft?.differs ?? false, landings, against: car === null || figure === null ? null : carAgainst(car, figure) })
    i = k
  }
  return rides
}

// ---------------------------------------------------------------------------------------------
// The words

type Length = (metres: number, own?: boolean) => string

/** The person's figure as asked: "1.10 m by 1.40 m", with its car door when it has one. */
export function liftCarAsked(figure: LiftCarFigure, L: Length): string {
  const values = { width: L(figure.width, true), depth: L(figure.depth, true) }
  return figure.door === null ? say('en', 'access.lift.asked', values) : say('en', 'access.lift.askedDoor', { ...values, door: L(figure.door, true) })
}

/** The car as stated: "1.00 m by 1.25 m, car door 0.80 m". */
export function liftCarStated(car: LiftCar, L: Length): string {
  const values = { width: L(car.width), depth: L(car.depth) }
  return car.door === undefined ? say('en', 'access.lift.asked', values) : say('en', 'access.lift.askedDoor', { ...values, door: L(car.door) })
}

/** The parts of a car short of the person's figure, joined: "width and car door". */
const partsSaid = (parts: readonly CarPart[]): Joined => joined(parts.map((p) => said(`access.lift.part.${p}` as MessageKey)), 'join.comma', 'join.and')

/** A ride's words in the access answer, after the way's other parts. */
export function liftRideSaid(ride: AccessLift, L: Length, lift: string, floorName: (floor: string) => string, opening: (via: string) => string): string {
  const parts: string[] = []
  if (ride.car === null) {
    parts.push(say('en', 'access.lift.noCar', { lift }))
  } else {
    const values = { lift, width: L(ride.car.width), depth: L(ride.car.depth) }
    const door = ride.car.door === undefined ? '' : say('en', 'access.lift.carDoor', { door: L(ride.car.door) })
    parts.push(say('en', 'access.lift.car', { ...values, door }) + (ride.differs ? say('en', 'access.lift.differs') : ''))
  }
  for (const l of ride.landings) {
    const values = { via: opening(l.via), floor: floorName(l.floor) }
    if (l.clear === null) parts.push(say('en', 'access.lift.landingUnknown', values))
    else parts.push(say('en', l.stated ? 'access.lift.landingStated' : 'access.lift.landing', { ...values, clear: L(l.clear) }))
  }
  let text = parts.join('; ')
  if (ride.against !== null) {
    const asked = liftCarAsked(ride.against.figure, L)
    text += ride.against.short ? say('en', 'access.lift.short', { asked, parts: partsSaid(ride.against.shortIn) }) : say('en', 'access.lift.met', { asked })
    if (ride.against.doorUnknown) text += say('en', 'access.lift.doorUnknown')
  }
  return text
}
