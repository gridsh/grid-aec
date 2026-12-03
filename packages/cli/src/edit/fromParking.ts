/**
 * WRT-99: what a change of use from parking leaves behind. A garage given a use people live or
 * work in keeps its walls, its doors and its floor: the answer names the vehicle doors (a garage
 * or roller door) still in its walls, the step from the garage slab and the wall to any garage
 * that remains beside it. That the room now counts in the living area under air is said by the
 * rename (`edit.conditioned.on`). Nothing is taken out: a person decides what to do with a door.
 *
 * Pure: a survey in, sentences and their data out.
 */
import { english, joined, name as idName, num, said as sentence, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import { roomCalledById, type Survey } from '../quantities/survey'

export interface LeftBehind {
  readonly said: string[]
  readonly data: {
    readonly vehicleDoors: readonly string[]
    readonly garages: readonly { readonly room: string; readonly walls: readonly string[]; readonly step: number }[]
  }
}

const say = (key: MessageKey, values?: Values): string => english(sentence(key, values))
const metres = (value: number) => num(value.toFixed(2))

/**
 * What the room's walls and floor keep of its use as parking, or null when it was not parking or
 * is not a room people use now. `knockedIn` are the rooms merged into it, never named as garages.
 */
export function leftBehindByParking(survey: Survey, roomId: string, newUse: string | undefined, becomes: string, knockedIn: readonly string[]): LeftBehind | null {
  const plan = survey.plan
  const room = plan.rooms.find((r) => r.id === roomId)
  if (room === undefined || room.use !== 'parking' || newUse === 'parking') return null
  const called = idName(becomes)
  const said: string[] = []

  // The vehicle doors: doors of a kind that lifts or rolls up, on the room's walls.
  const kindOf = new Map((plan.openings ?? []).map((opening) => [opening.id, opening.kind]))
  const doors = (survey.byId.get(roomId)?.openings ?? []).filter((opening) => opening.type === 'door' && (kindOf.get(opening.id) === 'garage' || kindOf.get(opening.id) === 'roller'))
  const vehicleDoors = doors.map((door) => door.id)
  if (doors.length > 0) {
    const listed = joined(doors.map((door) => sentence('edit.fromParking.door', { door: idName(door.id), width: metres(door.width) })), 'join.comma', 'join.and')
    said.push(say('edit.fromParking.doors', { room: called, doors: listed }))
  }

  // The garages that remain beside it: another parking room of the floor sharing a wall.
  const mine = new Set(room.boundary)
  const garages = plan.rooms
    .filter((other) => other.id !== roomId && !knockedIn.includes(other.id) && other.use === 'parking' && other.partOf === undefined && survey.byId.get(other.id)?.facts.floor === survey.byId.get(roomId)?.facts.floor)
    .map((other) => ({ room: other.id, walls: other.boundary.filter((wall) => mine.has(wall)), step: Math.round(((room.floorOffset ?? 0) - (other.floorOffset ?? 0)) * 1000) / 1000 }))
    .filter((garage) => garage.walls.length > 0)
  for (const garage of garages) {
    const wall = joined(garage.walls.map((id) => idName(id)), 'join.comma', 'join.and')
    const other = idName(roomCalledById(survey, garage.room))
    const key: MessageKey = garage.step === 0 ? 'edit.fromParking.level' : garage.step > 0 ? 'edit.fromParking.above' : 'edit.fromParking.below'
    said.push(say(key, { room: called, other, walls: wall, step: metres(Math.abs(garage.step)) }))
  }
  if (said.length === 0) return null
  return { said, data: { vehicleDoors, garages } }
}
