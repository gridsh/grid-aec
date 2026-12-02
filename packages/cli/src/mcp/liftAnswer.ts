/**
 * LVL-55: `grid_schedule of=lifts`'s answer, the lifts' zoning table: each car with its stops, the
 * floors it passes, its travel and whether it is a passenger lift; each bank with its stops and
 * landings; floor by floor, the cars that stop and pass; and the floors no passenger lift stops at.
 * The figures are the core's `planLifts`. As CSV, one row per floor and one column per car.
 */
import { planFloors, planLifts, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { csv, lengthText } from '../quantities/units'
import type { Answer } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The rule every lift figure follows, in Grid's words. */
export const LIFT_RULE = english(said('tool.schedule.lifts.rule'))

export function liftScheduleAnswer(plan: FloorPlan, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker): Answer {
  const lifts = planLifts(plan)
  const floorNames = new Map(planFloors(plan).map((f) => [f.id, f.name || f.id]))
  const floorName = (id: string): string => floorNames.get(id) ?? id
  const on = (floors: readonly string[]): boolean => floor === undefined || floors.includes(floor)
  const cars = lifts.cars
    .filter((car) => on(car.rooms.map((r) => r.floor)))
    .map((car, i) => ({
      number: i + 1,
      id: car.id,
      name: car.name,
      bank: car.bank,
      passenger: car.passenger,
      passengerFrom: car.passengerFrom,
      stops: car.stops.map((stop) => ({ ...stop, floorName: floorName(stop.floor) })),
      passes: car.passes.map((pass) => ({ ...pass, floorName: floorName(pass.floor) })),
      lowest: car.lowest,
      highest: car.highest,
      travel: car.travel,
    }))
  const kept = new Set(cars.map((car) => car.bank))
  const banks = lifts.banks.filter((bank) => kept.has(bank.number))
  const floors = lifts.floors.filter((f) => floor === undefined || f.floor === floor).map((f) => ({ ...f, floorName: floorName(f.floor) }))
  const notReached = lifts.notReached.filter((f) => floor === undefined || f === floor)
  const data = { cars, banks, floors, notReached, rule: LIFT_RULE }

  if (asCsv) {
    const header = ['floor', ...cars.map((car) => car.id), 'passenger lift stops']
    const cells = floors.map((f) => [
      f.floorName,
      ...cars.map((car) => (f.stops.includes(car.id) ? 'stop' : f.passes.includes(car.id) ? 'passes' : '')),
      f.reached ? 'yes' : 'no',
    ])
    return { text: csv(header, cells), data }
  }

  const names = (ids: readonly string[]): string => (ids.length === 0 ? s.say('tool.schedule.lifts.noCar') : ids.map(q).join(', '))
  const floorList = (ids: readonly string[]): string => ids.map((id) => q(floorName(id))).join(', ')
  const lines: string[] = []
  if (cars.length === 0) {
    lines.push(s.say(floor === undefined ? 'tool.schedule.lifts.none' : 'tool.schedule.lifts.none.floor'))
  } else {
    lines.push(s.say('tool.schedule.lifts', { cars: cars.length, banks: banks.length }))
    for (const car of cars) {
      const kind = s.say(car.passenger ? 'tool.schedule.lifts.passenger' : 'tool.schedule.lifts.notPassenger')
      if (car.stops.length === 0 || car.lowest === null || car.highest === null) {
        lines.push(s.say('tool.schedule.lifts.car.noStop', { number: car.number, name: q(car.name), id: q(car.id), kind }))
        continue
      }
      lines.push(
        s.say('tool.schedule.lifts.car', {
          number: car.number,
          name: q(car.name),
          id: q(car.id),
          bank: car.bank,
          kind,
          stops: floorList(car.stops.map((stop) => stop.floor)),
          travel: car.travel === null ? '?' : lengthText(car.travel, units),
          lowest: q(floorName(car.lowest)),
          highest: q(floorName(car.highest)),
        })
      )
      if (car.passes.length > 0) lines.push(s.say('tool.schedule.lifts.passes', { floors: floorList(car.passes.map((pass) => pass.floor)) }))
    }
    for (const bank of banks) {
      if (bank.stops.length === 0) continue
      lines.push(
        s.say('tool.schedule.lifts.bank', {
          number: bank.number,
          cars: bank.cars.map(q).join(', '),
          stops: floorList(bank.stops),
          landings: bank.landings.map((l) => `${q(l.room)} (${floorName(l.floor)})`).join(', '),
        })
      )
    }
    lines.push(s.say('tool.schedule.lifts.byFloor'))
    for (const f of floors) lines.push(s.say('tool.schedule.lifts.floor', { floor: q(f.floorName), stops: names(f.stops), passes: names(f.passes) }))
    lines.push(notReached.length > 0 ? s.say('tool.schedule.lifts.notReached', { floors: floorList(notReached) }) : s.say('tool.schedule.lifts.allReached'))
  }
  lines.push(s.text(LIFT_RULE))
  return { text: lines.join('\n'), data }
}
