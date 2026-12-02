/**
 * CMD-129: every home of the plan counted once, by kind, layout, type and building, with its net
 * and living area.
 *
 * A home is:
 * - each flat the plan lists (`planFlats`), with the rooms in no flat that stand over or under
 *   that one flat on floors it does not reach (a townhouse whose upper floors the list left out),
 *   said as counted with it by where they stand;
 * - on a plan of homes (`buildingKind`), each other group of rooms in no flat that holds a bedroom
 *   or a living room, and a kitchen or a living room: a villa, a house. Rooms in no flat are joined
 *   on a floor by the ways between them (`wayGraph`) and across floors of one building by standing
 *   one over the other (`homeOverShare`).
 * Any other group holding a room used as a home's is named as rooms in no home, never counted.
 *
 * Its kind comes from the drawing, never from a name: a flat when another home stands over or
 * under it, or its only way in is through rooms of no home (the common parts); else a townhouse
 * when it shares a wall with another home; else a house. Its layout is its bedrooms, as the flat
 * schedule counts them (a staff room is none). Its net area is a flat's as `grid_areas` measures
 * it, plus the rooms counted with it, and a house's its rooms' net; its living area the net of its
 * rooms used to live in. Floors that state `homes` and hold no room are added apart, as stated.
 *
 * Pure: a survey in, records out. Nothing here reads a file.
 */
import { buildingKind, buildingOfFloor, planBuildings, planFlats, planFloors, tolerance } from '@ongrid/floorplan/geometry'
import { boxOfRings, intersectionArea, overlaps, ringOf, type Box } from '@ongrid/floorplan/geometry/polygons'
import type { Polygon } from 'polygon-clipping'
import { planAreas, notCounted, type RoomArea } from './areas'
import { guestBedroom } from './keys'
import { OUTSIDE, wayGraph } from './measure'
import type { Survey } from './survey'

export const HOME_KINDS = ['flat', 'townhouse', 'house'] as const
export type HomeKind = (typeof HOME_KINDS)[number]

/** The uses of the rooms people live in, whose net is a home's living area. */
export const LIVED_USES: readonly string[] = ['bedroom', 'living', 'dining', 'kitchen', 'study']
/** The uses that make a room a home's: a group in no flat holding one is a home, or is named. */
const HOME_ROOM_USES: readonly string[] = [...LIVED_USES, 'bathroom', 'toilet', 'utility']

/** One home as counted. */
export interface CountedHome {
  /** The flat's id; null for a home the flats list does not hold. */
  readonly flat: string | null
  /** The flat's name, else the building's when the home is its only one; null otherwise. */
  readonly name: string | null
  /** Its first room, by id: what a home with no name is called by. */
  readonly firstRoom: string
  readonly kind: HomeKind
  /** Its bedrooms: 0 is a studio. */
  readonly bedrooms: number
  /** The flat's type, by id, and its name (the id when the plan does not state it); null with none. */
  readonly type: string | null
  readonly typeName: string | null
  /** Its building, by id, and its name; null when the plan names no building for its floors. */
  readonly building: string | null
  readonly buildingName: string | null
  /** The floors it is on, by id, in floor order. */
  readonly floors: readonly string[]
  /** Its rooms, by id: the flat's, then the ones counted with it. */
  readonly rooms: readonly string[]
  /** The rooms in no flat counted with the flat by where they stand. Empty for the others. */
  readonly added: readonly string[]
  /** Net, m². */
  readonly net: number
  /** The net of its rooms used to live in, m². */
  readonly living: number
}

/** The homes of one kind, layout, type and building. */
export interface HomeGroup {
  readonly kind: HomeKind
  readonly bedrooms: number
  readonly type: string | null
  readonly typeName: string | null
  readonly building: string | null
  readonly buildingName: string | null
  readonly homes: number
  readonly net: number
  readonly living: number
  /** Net per home, on average. */
  readonly netEach: number
  readonly livingEach: number
}

export interface HomeCount {
  /** In building order, then flats by the list's order, then the others by their first room. */
  readonly homes: readonly CountedHome[]
  readonly groups: readonly HomeGroup[]
  /** How many of each kind, in `HOME_KINDS` order; kinds with none left out. */
  readonly byKind: readonly { readonly kind: HomeKind; readonly homes: number; readonly share: number }[]
  /** How many of each layout, fewest bedrooms first. */
  readonly byLayout: readonly { readonly bedrooms: number; readonly homes: number; readonly share: number }[]
  /** Homes the floors state with no rooms drawn on them (massing): in no other figure. */
  readonly stated: number
  /** Rooms used as a home's that are in no home counted, by id. */
  readonly loose: readonly string[]
  readonly total: { readonly homes: number; readonly net: number; readonly living: number }
}

type Ring = ReturnType<typeof ringOf>

interface Shape {
  readonly id: string
  readonly floor: string
  readonly building: string | null
  readonly polygon: Polygon
  readonly box: Box
  readonly area: number
}

/** Whether two rooms on different floors of one building stand one over the other. */
function over(a: Shape, b: Shape): boolean {
  if (a.floor === b.floor || a.building !== b.building || !overlaps(a.box, b.box)) return false
  const smaller = Math.min(a.area, b.area)
  return smaller > tolerance('areaEqual') && intersectionArea(a.polygon, b.polygon) >= tolerance('homeOverShare') * smaller
}

/** Union-find over ids. */
class Groups {
  private readonly parent = new Map<string, string>()
  find(id: string): string {
    let root = id
    while (this.parent.has(root) && this.parent.get(root) !== root) root = this.parent.get(root)!
    this.parent.set(id, root)
    return root
  }
  join(a: string, b: string): void {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(rb, ra)
  }
}

export function countHomes(survey: Survey): HomeCount {
  const plan = survey.plan
  const floorOrder = new Map(planFloors(plan).map((f, i) => [f.id, i] as const))
  const buildingOf = buildingOfFloor(plan)
  const buildings = new Map(planBuildings(plan).map((b) => [b.id, b] as const))
  const buildingOrder = new Map([...buildings.keys()].map((id, i) => [id, i] as const))
  const planRooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const areas = planAreas(survey)
  const counted = new Map<string, RoomArea>()
  for (const floor of areas.floors) for (const room of floor.rooms) if (!counted.has(room.id)) counted.set(room.id, room)
  const netOf = (id: string): number => {
    const room = counted.get(id)
    return room === undefined || room.net === null || notCounted(room) !== null ? 0 : room.net
  }
  const useOf = (id: string): string | null => planRooms.get(id)?.use ?? null

  // The indoor rooms with an outline, each once.
  const shapes = new Map<string, Shape>()
  for (const room of survey.rooms) {
    const f = room.facts
    if (shapes.has(f.id) || f.outdoor !== undefined || f.void === true || f.zoneOf !== undefined || room.polygon.length < 3) continue
    const rings: Ring[] = [ringOf(room.polygon), ...room.holes.map(ringOf)]
    const area = counted.get(f.id)?.net ?? 0
    shapes.set(f.id, { id: f.id, floor: f.floor, building: buildingOf.get(f.floor) ?? null, polygon: rings, box: boxOfRings(rings), area })
  }
  const outdoorIds = new Set(survey.rooms.filter((r) => r.facts.outdoor !== undefined).map((r) => r.facts.id))
  const floorsWithRooms = new Set(survey.rooms.map((r) => r.facts.floor))
  const ways = new Map<string, ReadonlyMap<string, ReadonlyArray<{ readonly room: string }>>>()
  const waysOf = (floor: string) => {
    let found = ways.get(floor)
    if (found === undefined) ways.set(floor, (found = wayGraph(survey, floor).next))
    return found
  }

  // The flats as homes.
  const flats = planFlats(plan)
  const inFlat = new Map<string, string>()
  for (const flat of flats) for (const room of flat.rooms) if (shapes.has(room.id)) inFlat.set(room.id, flat.id)
  const flatNet = new Map(areas.flats.map((f) => [f.id, f.net] as const))

  // Rooms in no flat, joined by the ways between them and by standing one over the other.
  const free = [...shapes.values()].filter((s) => !inFlat.has(s.id))
  const freeIds = new Set(free.map((s) => s.id))
  const groups = new Groups()
  for (const s of free) {
    groups.find(s.id)
    for (const step of waysOf(s.floor).get(s.id) ?? []) if (freeIds.has(step.room)) groups.join(s.id, step.room)
  }
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) if (over(free[i]!, free[j]!)) groups.join(free[i]!.id, free[j]!.id)
  const byRoot = new Map<string, Shape[]>()
  for (const s of free) {
    const root = groups.find(s.id)
    byRoot.set(root, [...(byRoot.get(root) ?? []), s])
  }

  const flatShapes = new Map<string, Shape[]>()
  for (const [id, flat] of inFlat) flatShapes.set(flat, [...(flatShapes.get(flat) ?? []), shapes.get(id)!])
  const added = new Map<string, string[]>()
  const ownHomes: Shape[][] = []
  const loose: string[] = []
  const isHome = buildingKind(plan) === 'home'
  for (const members of byRoot.values()) {
    const uses = new Set(members.map((s) => useOf(s.id)))
    const homeLike = members.some((s) => HOME_ROOM_USES.includes(useOf(s.id) ?? ''))
    if (!homeLike) continue
    const floors = new Set(members.map((s) => s.floor))
    // A group over one flat, on floors that flat does not reach, is part of it.
    const under = flats.filter((flat) => (flatShapes.get(flat.id) ?? []).some((f) => !floors.has(f.floor) && members.some((m) => over(m, f))))
    if (under.length === 1 && !(flatShapes.get(under[0]!.id) ?? []).some((f) => floors.has(f.floor))) {
      added.set(under[0]!.id, [...(added.get(under[0]!.id) ?? []), ...members.map((s) => s.id)])
      continue
    }
    if (isHome && (uses.has('bedroom') || uses.has('living')) && (uses.has('kitchen') || uses.has('living'))) ownHomes.push(members)
    else loose.push(...members.filter((s) => HOME_ROOM_USES.includes(useOf(s.id) ?? '')).map((s) => s.id))
  }

  interface Draft {
    flat: string | null
    name: string | null
    type: string | null
    typeName: string | null
    rooms: string[]
    added: string[]
    net: number
  }
  const drafts: Draft[] = []
  for (const flat of flats) {
    const own = (flatShapes.get(flat.id) ?? []).map((s) => s.id)
    if (own.length === 0) continue
    const more = added.get(flat.id) ?? []
    drafts.push({
      flat: flat.id,
      name: flat.name,
      type: flat.type,
      typeName: flat.type === null ? null : flat.typeName ?? flat.type,
      rooms: [...own, ...more],
      added: more,
      net: (flatNet.get(flat.id) ?? own.reduce((sum, id) => sum + netOf(id), 0)) + more.reduce((sum, id) => sum + netOf(id), 0),
    })
  }
  const byFirst = (a: Shape, b: Shape): number => (floorOrder.get(a.floor) ?? 0) - (floorOrder.get(b.floor) ?? 0) || plan.rooms.findIndex((r) => r.id === a.id) - plan.rooms.findIndex((r) => r.id === b.id)
  for (const members of ownHomes) {
    const sorted = [...members].sort(byFirst)
    drafts.push({ flat: null, name: null, type: null, typeName: null, rooms: sorted.map((s) => s.id), added: [], net: sorted.reduce((sum, s) => sum + netOf(s.id), 0) })
  }

  // Each home's floors, building, ways in and walls, for its kind.
  const homeOf = new Map<string, number>()
  drafts.forEach((d, i) => d.rooms.forEach((id) => homeOf.set(id, i)))
  const majority = (rooms: readonly string[]): string | null => {
    const counts = new Map<string | null, number>()
    for (const id of rooms) {
      const b = shapes.get(id)?.building ?? null
      counts.set(b, (counts.get(b) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }
  const wallsOf = drafts.map((d) => {
    const walls = new Map<string, Set<string>>()
    for (const id of d.rooms) {
      const room = survey.byId.get(id)
      if (room === undefined) continue
      for (const edge of room.edges) if (edge.wall !== null) walls.set(edge.wall.id, (walls.get(edge.wall.id) ?? new Set()).add(room.facts.floor))
    }
    return walls
  })
  const stacked = drafts.map((d, i) =>
    d.rooms.some((id) => {
      const a = shapes.get(id)!
      return [...shapes.values()].some((b) => homeOf.has(b.id) && homeOf.get(b.id) !== i && over(a, b))
    })
  )
  const throughCommon = drafts.map((d) => {
    let outside = false
    let common = false
    for (const id of d.rooms) {
      const floor = shapes.get(id)!.floor
      for (const step of waysOf(floor).get(id) ?? []) {
        if (step.room === OUTSIDE || outdoorIds.has(step.room)) outside = true
        else if (!homeOf.has(step.room)) common = true
      }
    }
    return common && !outside
  })
  const adjoins = drafts.map((_, i) =>
    drafts.some((__, j) => j !== i && [...wallsOf[i]!].some(([wall, floors]) => [...(wallsOf[j]!.get(wall) ?? [])].some((f) => floors.has(f))))
  )
  const perBuilding = new Map<string | null, number>()
  const homes: CountedHome[] = drafts.map((d, i) => {
    const building = majority(d.rooms)
    perBuilding.set(building, (perBuilding.get(building) ?? 0) + 1)
    const kind: HomeKind = stacked[i] || throughCommon[i] ? 'flat' : adjoins[i] ? 'townhouse' : 'house'
    const floors = [...new Set(d.rooms.map((id) => shapes.get(id)!.floor))].sort((a, b) => (floorOrder.get(a) ?? 0) - (floorOrder.get(b) ?? 0))
    return {
      flat: d.flat,
      name: d.name,
      firstRoom: d.rooms[0]!,
      kind,
      bedrooms: d.rooms.filter((id) => planRooms.has(id) && guestBedroom(planRooms.get(id)!)).length,
      type: d.type,
      typeName: d.typeName,
      building,
      buildingName: building === null ? null : buildings.get(building)?.name ?? building,
      floors,
      rooms: d.rooms,
      added: d.added,
      net: d.net,
      living: d.rooms.filter((id) => LIVED_USES.includes(useOf(id) ?? '')).reduce((sum, id) => sum + netOf(id), 0),
    }
  })
  // A home the flats list does not name is called by its building when it is the building's only one.
  const named = homes.map((h) => (h.name === null && h.building !== null && perBuilding.get(h.building) === 1 ? { ...h, name: h.buildingName } : h))
  const order = (h: CountedHome): number => (h.building === null ? buildingOrder.size : buildingOrder.get(h.building) ?? buildingOrder.size)
  const sorted = named.map((h, i) => ({ h, i })).sort((a, b) => order(a.h) - order(b.h) || a.i - b.i).map(({ h }) => h)

  const groupKey = (h: CountedHome): string => JSON.stringify([h.building, h.kind, h.bedrooms, h.typeName])
  const grouped = new Map<string, CountedHome[]>()
  for (const h of sorted) grouped.set(groupKey(h), [...(grouped.get(groupKey(h)) ?? []), h])
  const homeGroups: HomeGroup[] = [...grouped.values()]
    .map((of): HomeGroup => {
      const first = of[0]!
      const net = of.reduce((sum, h) => sum + h.net, 0)
      const living = of.reduce((sum, h) => sum + h.living, 0)
      return { kind: first.kind, bedrooms: first.bedrooms, type: first.type, typeName: first.typeName, building: first.building, buildingName: first.buildingName, homes: of.length, net, living, netEach: net / of.length, livingEach: living / of.length }
    })
    .sort((a, b) => (a.building === null ? buildingOrder.size : buildingOrder.get(a.building) ?? 0) - (b.building === null ? buildingOrder.size : buildingOrder.get(b.building) ?? 0) || HOME_KINDS.indexOf(a.kind) - HOME_KINDS.indexOf(b.kind) || a.bedrooms - b.bedrooms || (a.typeName ?? '').localeCompare(b.typeName ?? ''))
  const total = sorted.length
  const share = (n: number): number => (total === 0 ? 0 : n / total)
  const byKind = HOME_KINDS.map((kind) => ({ kind, homes: sorted.filter((h) => h.kind === kind).length })).filter((k) => k.homes > 0).map((k) => ({ ...k, share: share(k.homes) }))
  const layouts = [...new Set(sorted.map((h) => h.bedrooms))].sort((a, b) => a - b)
  const byLayout = layouts.map((bedrooms) => {
    const homes = sorted.filter((h) => h.bedrooms === bedrooms).length
    return { bedrooms, homes, share: share(homes) }
  })
  const stated = (plan.floors ?? []).filter((f) => !floorsWithRooms.has(f.id)).reduce((sum, f) => sum + (f.homes ?? 0), 0)
  return {
    homes: sorted,
    groups: homeGroups,
    byKind,
    byLayout,
    stated,
    loose,
    total: { homes: total, net: sorted.reduce((sum, h) => sum + h.net, 0), living: sorted.reduce((sum, h) => sum + h.living, 0) },
  }
}
