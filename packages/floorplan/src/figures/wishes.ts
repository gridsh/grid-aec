/**
 * What an agent or a person wishes of a drawing's figures (LIN-3): "two people talking in the
 * foyer, nobody upstairs". A wish names a place (a room by id or name, a floor by id or name,
 * `entrance`, `stair` or `garden`), what the figures do, how many, and what they face. A count of
 * 0 keeps the place empty. Wishes are placed before the figures Grid chooses, and what does not
 * fit is counted.
 */
import type { Value } from '../recipes'
import type { FloorPlan } from '../types/floorplan'
import { planFloors } from '../geometry/floors'
import type { Place } from './anchors'
import type { FigurePose, FigureWish } from './types'

/** A wish read against the plan: the rooms it names, or the special place. */
export interface ReadWish {
  readonly wish: FigureWish
  /** The wish as said back: its place as written. */
  readonly place: string
  readonly rooms: ReadonlySet<string>
  readonly floors: ReadonlySet<string>
  readonly special: 'entrance' | 'stair' | 'garden' | null
}

export interface Wishes {
  readonly wanted: readonly ReadWish[]
  /** Rooms and floors a wish keeps empty. */
  readonly emptyRooms: ReadonlySet<string>
  readonly emptyFloors: ReadonlySet<string>
  readonly entranceEmpty: boolean
  /** Wishes naming no place the plan has. */
  readonly unknown: readonly FigureWish[]
}

const fold = (s: string): string => s.trim().toLowerCase()

/** The wishes read against the plan's rooms and floors. */
export function readWishes(plan: FloorPlan, places: readonly Place[], wishes: readonly FigureWish[] = []): Wishes {
  const wanted: ReadWish[] = []
  const unknown: FigureWish[] = []
  const emptyRooms = new Set<string>()
  const emptyFloors = new Set<string>()
  let entranceEmpty = false
  const floors = planFloors(plan)
  for (const wish of wishes) {
    const name = fold(wish.place)
    const rooms = new Set<string>()
    const onFloors = new Set<string>()
    let special: ReadWish['special'] = null
    if (name === 'entrance' || name === 'front door') special = 'entrance'
    else if (name === 'stair' || name === 'stairs') special = 'stair'
    else if (name === 'garden' || name === 'outside') special = 'garden'
    for (const p of places) {
      if (fold(p.room.id) === name || fold(p.room.name) === name) rooms.add(p.room.id)
      else if (special === 'stair' && p.use === 'stair') rooms.add(p.room.id)
      else if (special === 'garden' && p.outdoor) rooms.add(p.room.id)
    }
    if (rooms.size === 0 && special === null) {
      for (const f of floors) {
        if (fold(f.id) !== name && fold(f.name) !== name) continue
        onFloors.add(f.id)
        for (const p of places) if (p.floor === f.id) rooms.add(p.room.id)
      }
    }
    if (rooms.size === 0 && onFloors.size === 0 && special === null) {
      unknown.push(wish)
      continue
    }
    if (wish.count <= 0) {
      for (const r of rooms) emptyRooms.add(r)
      for (const f of onFloors) emptyFloors.add(f)
      if (special === 'entrance') entranceEmpty = true
      continue
    }
    wanted.push({ wish, place: wish.place, rooms, floors: onFloors, special })
  }
  return { wanted, emptyRooms, emptyFloors, entranceEmpty, unknown }
}

/** The recipe a wished activity is drawn with, its values, and how many people one figure of it is. */
export function wishedRecipe(activity: FigurePose): { recipe: string; values: Record<string, Value>; people: number } {
  switch (activity) {
    case 'walk':
      return { recipe: 'figure/walking', values: {}, people: 1 }
    case 'sit':
      return { recipe: 'figure/seated', values: {}, people: 1 }
    case 'lean':
      return { recipe: 'figure/leaning', values: {}, people: 1 }
    case 'reach':
      return { recipe: 'figure/standing', values: { act: 'reach' }, people: 1 }
    case 'talk':
      return { recipe: 'figure/talking-pair', values: {}, people: 2 }
    case 'climb':
      return { recipe: 'figure/walking', values: {}, people: 1 }
    case 'push':
      return { recipe: 'figure/with-pram', values: {}, people: 1 }
    case 'wheelchair':
      return { recipe: 'figure/wheelchair-user', values: {}, people: 1 }
    default:
      return { recipe: 'figure/standing', values: { act: 'stand' }, people: 1 }
  }
}
