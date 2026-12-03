/**
 * WRT-110: a typical home started from its kind and its size, as rooms text to change.
 *
 * A townhouse 20 ft wide on two storeys with two bedrooms, two and a half bathrooms and a garage
 * for one car at the front is one call, not forty minutes of rooms placed by coordinate: Grid lays
 * the home out the one way it knows and writes it as rooms text, each room by its size and the
 * room it stands beside, every door and window by its room, so a person or an agent changes a
 * line and writes it again.
 *
 * The layout, every floor alike, the front to the south (the bottom of the drawing):
 *
 * - three columns west to east: rooms (A), the hall or landing the whole depth, and the stair
 *   column (B), the stair first, at the front, in the same place on every floor. A home narrow
 *   enough (column A no wider than `WIDE_FROM`) has a narrow B of the stair, a straight flight,
 *   and the bathrooms, WC and store; a wider home shares its rooms between A and B, the stair a U
 *   in a short room;
 * - every room opens off the hall (a door each), an en-suite off its bedroom, the kitchen open to
 *   the living room beside it in a narrow home; the stair room is open to the hall;
 * - a home joined to others at its sides (a townhouse, a flat) has its windows at the front and
 *   the back only, so a room lived in (a bedroom, the living room) stands at an end of a column; a
 *   detached house or a bungalow has windows on its sides too;
 * - the columns are equally deep: the room in each that may grow (the living room, a bedroom)
 *   grows, at most `GROWS_MOST`, and a store takes the rest.
 *
 * Lengths are whole centimetres, or whole inches when the home is in feet, so the rooms tile the
 * outline exactly; the sizes are Grid's own typical ones, not a code figure, in `SIZES`. What is
 * not asked is assumed and said (the storeys, the frontage), and a frontage too narrow for what
 * is asked is refused with the least it needs.
 *
 * Pure: a home's words in, rooms text out, or a refusal (`StarterRefused`).
 */
import { english, said, type Said } from '../messages/say'
import { numberOf } from './words'

/** The kinds of home a starter lays out. */
export const HOME_KINDS = ['townhouse', 'detached', 'bungalow', 'flat'] as const
export type HomeKind = (typeof HOME_KINDS)[number]

/** Where a garage stands: at the front of the home, or at its back. */
export const GARAGE_PLACES = ['front', 'rear'] as const
export type GaragePlace = (typeof GARAGE_PLACES)[number]

/** The most of each a starter takes. */
export const STARTER_MOST = { storeys: 3, beds: 6, baths: 4, cars: 2, homes: 12 } as const

/** What a person asks for: a kind and its size. Left out, each is assumed and said. */
export interface HomeStarter {
  readonly kind: HomeKind
  readonly storeys?: number
  /** The frontage, outside to outside, as rooms text writes a length (`20ft`, `6.1`, `6100mm`). */
  readonly width?: string
  readonly beds?: number
  /** Whole bathrooms, and .5 for a WC of its own (2.5 is two bathrooms and a WC). */
  readonly baths?: number
  /** Cars the garage holds: 0 for none. */
  readonly garage?: number
  readonly garageAt?: GaragePlace
  /** Feet and inches, else metres; left out, as the width is written. */
  readonly feet?: boolean
  readonly name?: string
}

/** A home started: its rooms text, what was assumed, and its size. */
export interface StarterMade {
  readonly text: string
  readonly assumed: readonly string[]
  readonly storeys: number
  readonly rooms: number
  /** Outside to outside, in metres. */
  readonly width: number
  readonly depth: number
}

/** A home that cannot be started as asked: why, in Grid's words. */
export class StarterRefused extends Error {
  override readonly name = 'StarterRefused'
}

/**
 * Grid's own typical sizes, not a code figure, in whole centimetres and whole inches: the walls,
 * the hall, the stair, each room's least depth, the doors and windows. A room's width is its
 * column's.
 */
const SIZES = {
  metric: { outside: 30, inside: 10, height: 270, hall: 100, narrowB: 110, stairWidth: 90, stairStraight: 500, stairU: 360, uWidth: 220, wideFrom: 500, grows: 150, minRoom: 240, garageDepth: 600, garage1: 300, garage2: 560, living: 420, kitchen: 330, mainBed: 400, bed: 330, ensuite: 200, bath: 240, wc: 150, store: 90, door: 80, smallDoor: 70, frontDoor: 90, garageDoor1: 240, garageDoor2: 480, window: 150, livingWindow: 180, windowMargin: 30, frontage: { townhouse: 610, detached: 1000, bungalow: 1200, flat: 800 } },
  imperial: { outside: 6, inside: 4, height: 108, hall: 40, narrowB: 44, stairWidth: 36, stairStraight: 198, stairU: 144, uWidth: 88, wideFrom: 200, grows: 60, minRoom: 96, garageDepth: 240, garage1: 120, garage2: 228, living: 168, kitchen: 132, mainBed: 156, bed: 132, ensuite: 84, bath: 96, wc: 60, store: 36, door: 32, smallDoor: 28, frontDoor: 36, garageDoor1: 96, garageDoor2: 192, window: 60, livingWindow: 72, windowMargin: 12, frontage: { townhouse: 240, detached: 400, bungalow: 480, flat: 320 } },
} as const
type Sizes = (typeof SIZES)['metric'] | (typeof SIZES)['imperial']

/** How many units a metre is: centimetres, or inches. */
const PER_METRE = { metric: 100, imperial: 10_000 / 254 } as const

const FLOOR_IDS = ['ground', 'first', 'second'] as const
const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor'] as const

/** A room the layout places: its least depth, whether it may grow, whether it needs a window. */
interface Spec {
  readonly id: string
  readonly name: string
  readonly use: string
  depth: number
  readonly grows: boolean
  readonly light: boolean
  readonly kind: 'garage' | 'living' | 'kitchen' | 'bed' | 'ensuite' | 'bath' | 'wc' | 'store' | 'stair'
  /** The room it opens off when not the hall (an en-suite off its bedroom). */
  readonly off?: string
}

/** One floor's rooms, before they are put in columns. */
interface FloorRooms {
  readonly index: number
  readonly rooms: Spec[]
}

const refuse = (sentence: Said): never => {
  throw new StarterRefused(english(sentence))
}

/** A whole number asked for, refused when out of its range. */
function whole(value: number | undefined, fallback: number, low: number, high: number, what: string): number {
  const n = value ?? fallback
  if (!Number.isInteger(n) || n < low || n > high) refuse(said('rooms.starter.range', { what, low, high, value: String(value) }))
  return n
}

/** The home's rooms text, laid out from its kind and size. */
export function starterRoomsText(asked: HomeStarter): StarterMade {
  if (!(HOME_KINDS as readonly string[]).includes(asked.kind)) refuse(said('rooms.starter.kind', { kind: String(asked.kind), kinds: HOME_KINDS.join(', ') }))
  const assumed: Said[] = []
  const kind = asked.kind
  const attached = kind === 'townhouse' || kind === 'flat'
  const oneStorey = kind === 'bungalow' || kind === 'flat'
  const beds = whole(asked.beds, kind === 'flat' ? 2 : 3, 1, STARTER_MOST.beds, 'beds')
  if (asked.beds === undefined) assumed.push(said('rooms.starter.assumedBeds', { beds }))
  const bathsAsked = asked.baths ?? (beds >= 3 ? 2 : 1)
  if (asked.baths === undefined) assumed.push(said('rooms.starter.assumedBaths', { baths: bathsAsked }))
  if (!(bathsAsked >= 1 && bathsAsked <= STARTER_MOST.baths && Number.isInteger(bathsAsked * 2))) refuse(said('rooms.starter.baths', { baths: String(bathsAsked), most: STARTER_MOST.baths }))
  const fullBaths = Math.floor(bathsAsked)
  const wc = bathsAsked > fullBaths
  const cars = whole(asked.garage, 0, 0, STARTER_MOST.cars, 'garage')
  if (cars > 0 && kind === 'flat') refuse(said('rooms.starter.flatGarage', {}))
  const storeys = whole(asked.storeys, oneStorey ? 1 : kind === 'townhouse' && beds > 2 + (cars > 0 ? 0 : 1) ? 3 : 2, 1, STARTER_MOST.storeys, 'storeys')
  if (oneStorey && storeys > 1) refuse(said('rooms.starter.oneStorey', { kind }))
  if (asked.storeys === undefined && !oneStorey) assumed.push(said('rooms.starter.assumedStoreys', { storeys }))
  const garageAt = asked.garageAt ?? 'front'

  // Feet when asked, else when the width is written in them.
  const feet = asked.feet ?? (asked.width !== undefined && /(ft|in|'|")/i.test(asked.width))
  const system = feet ? 'imperial' : 'metric'
  const S: Sizes = SIZES[system]
  const u = (m: number): number => Math.round(m * PER_METRE[system])
  let width: number = S.frontage[kind]
  if (asked.width !== undefined) {
    let metres: number
    try {
      metres = numberOf(asked.width, 0)
    } catch {
      return refuse(said('rooms.starter.width', { width: asked.width }))
    }
    if (!(metres > 0)) refuse(said('rooms.starter.width', { width: asked.width }))
    width = u(metres)
  } else {
    assumed.push(said('rooms.starter.assumedWidth', { width: shownLength(width, system) }))
  }
  const inner = width - 2 * S.outside

  // The rooms of each floor: the living floor, the bedrooms above it, the garage on the ground.
  const living = storeys === 3 ? 1 : 0
  const floors: FloorRooms[] = Array.from({ length: storeys }, (_, index) => ({ index, rooms: [] }))
  const at = (index: number): Spec[] => floors[index]!.rooms
  if (cars > 0) at(0).push({ id: 'garage', name: 'Garage', use: 'garage', depth: S.garageDepth, grows: false, light: false, kind: 'garage' })
  at(living).push({ id: 'living', name: 'Living room', use: 'living', depth: S.living, grows: true, light: true, kind: 'living' })
  at(living).push({ id: 'kitchen', name: 'Kitchen', use: 'kitchen', depth: S.kitchen, grows: true, light: false, kind: 'kitchen' })
  if (wc) at(living).push({ id: 'wc', name: 'WC', use: 'toilet', depth: S.wc, grows: false, light: false, kind: 'wc' })

  // The narrow or wide layout, from how wide column A would be beside a narrow stair column.
  // A garage wider than half the home keeps the narrow layout, its column A wide enough.
  const least = Math.max(S.minRoom, cars === 2 ? S.garage2 : cars === 1 ? S.garage1 : 0)
  const narrowA = inner - S.hall - S.narrowB - 2 * S.inside
  const halfA = Math.floor((inner - S.hall - 2 * S.inside) / 2)
  const wide = narrowA > S.wideFrom && halfA >= least
  const widths = wide ? { A: halfA, B: inner - S.hall - 2 * S.inside - halfA } : { A: narrowA, B: S.narrowB }
  if (widths.A < least) {
    const need = least + S.hall + S.narrowB + 2 * S.inside + 2 * S.outside
    refuse(said('rooms.starter.narrow', { kind, width: shownLength(width, system), need: shownLength(need, system) }))
  }

  // How many rooms with a window a floor of an attached home holds: the ends of its columns.
  const ends = (index: number): number => {
    if (!attached) return beds + 2
    const garage = at(index).some((r) => r.kind === 'garage') ? 1 : 0
    return 2 - garage + (wide ? (storeys > 1 ? 1 : 2) : 0)
  }
  const lit = (index: number): number => at(index).filter((r) => r.light).length
  const bedFloors = storeys === 1 ? [0] : [...Array.from({ length: storeys - 1 - living }, (_, k) => storeys - 1 - k), ...(living === 1 ? [0] : []), living]
  for (let k = 1; k <= beds; k++) {
    const index = bedFloors.find((f) => lit(f) < Math.min(ends(f), 4 + (f === living ? 1 : 0)))
    if (index === undefined) return refuse(said(attached ? 'rooms.starter.tooManyAttached' : 'rooms.starter.tooMany', { kind, beds, storeys }))
    at(index).push({ id: `bed${k}`, name: k === 1 ? 'Main bedroom' : `Bedroom ${k}`, use: 'bedroom', depth: k === 1 ? S.mainBed : S.bed, grows: true, light: true, kind: 'bed' })
  }
  // The baths: an en-suite to the main bedroom with two or more, then one on each floor of bedrooms.
  const mainFloor = floors.find((f) => f.rooms.some((r) => r.id === 'bed1'))!.index
  let left = fullBaths
  if (fullBaths >= 2) {
    at(mainFloor).push({ id: 'ensuite', name: 'En-suite', use: 'bathroom', depth: S.ensuite, grows: false, light: false, kind: 'ensuite', off: 'bed1' })
    left--
  }
  const withBeds = bedFloors.filter((f, i, all) => all.indexOf(f) === i && at(f).some((r) => r.kind === 'bed'))
  for (let k = 0; left > 0; k++) {
    const index = withBeds[k % withBeds.length]!
    const n = fullBaths - left + (fullBaths >= 2 ? 0 : 1)
    at(index).push({ id: n === 1 ? 'bath' : `bath${n}`, name: n === 1 ? 'Bathroom' : `Bathroom ${n}`, use: 'bathroom', depth: S.bath, grows: false, light: false, kind: 'bath' })
    left--
  }

  // Each floor's columns, south to north.
  const stairDepth = wide ? S.stairU : S.stairStraight
  const columns = floors.map((f) => columnsOf(f, { wide, attached, storeys, garageAt, stair: storeys > 1 ? { depth: stairDepth } : null, S }))
  // Stores are numbered over the whole home, so each id is the plan's once.
  const stores = { n: 0 }
  const depthOf = (col: readonly Spec[]): number => col.reduce((sum, r) => sum + r.depth, 0) + Math.max(0, col.length - 1) * S.inside
  const depth = Math.max(...columns.flatMap((c) => [depthOf(c.A), depthOf(c.B)]), S.minRoom)
  for (const c of columns) for (const col of [c.A, c.B]) fill(col, depth, S, stores)

  // The text.
  const len = (n: number): string => lengthText(n, system)
  const lines: string[] = []
  const name = asked.name ?? english(said('rooms.starter.name', { kind, beds, baths: bathsAsked }))
  lines.push(`plan ${JSON.stringify(name)}`, 'building home')
  if (feet) lines.push('display ft-in area ft2')
  lines.push(`walls outside ${len(S.outside)} inside ${len(S.inside)} height ${len(S.height)}`)
  for (const c of columns) {
    const i = c.index
    const hall = i === 0 ? 'hall' : `landing${storeys > 2 ? i : ''}`
    const id = (spec: Spec): string => (spec.kind === 'stair' ? `stair${i === 0 ? '' : i}` : spec.id)
    lines.push('', `floor ${FLOOR_IDS[i]} ${JSON.stringify(FLOOR_NAMES[i])} level ${i}`)
    // A room open to the one before it stands on the wall's line, so it is that much deeper.
    const roomLine = (spec: Spec, w: number, where: string, open = false): string => `room ${id(spec)} ${JSON.stringify(spec.name)} ${spec.use} ${len(w)} x ${len(spec.depth + (open ? S.inside : 0))} ${where}${open ? ' open' : ''}`
    const firstA = c.A[0]!
    lines.push(roomLine(firstA, widths.A, 'at 0,0'))
    c.A.slice(1).forEach((spec, k) => {
      const before = c.A[k]!
      const open = !wide && ((spec.kind === 'living' && before.kind === 'kitchen') || (spec.kind === 'kitchen' && before.kind === 'living'))
      lines.push(roomLine(spec, widths.A, `north of ${id(before)}`, open))
    })
    lines.push(`room ${hall} ${JSON.stringify(i === 0 ? 'Hall' : 'Landing')} corridor ${len(S.hall)} x ${len(depth)} east of ${id(firstA)}`)
    if (c.B.length > 0) {
      lines.push(roomLine(c.B[0]!, widths.B, `east of ${hall}`))
      c.B.slice(1).forEach((spec, k) => lines.push(roomLine(spec, widths.B, `north of ${id(c.B[k]!)}`)))
    }
    // The stair room open to the hall along its side, but for a jamb at each end.
    const stair = c.B.find((r) => r.kind === 'stair')
    if (stair !== undefined) lines.push(`opening o-${id(stair)} between ${hall} and ${id(stair)}, centred, ${len(stair.depth - 2 * S.windowMargin)} wide`)
    // Doors: off the hall, an en-suite off its bedroom; the garage's and the front door.
    for (const spec of [...c.A, ...c.B]) {
      if (spec.kind === 'stair') continue
      const small = spec.kind === 'wc' || spec.kind === 'ensuite' || spec.kind === 'store' || spec.kind === 'bath'
      const w = len(small ? S.smallDoor : S.door)
      lines.push(`door d-${spec.id} between ${spec.off ?? hall} and ${spec.id}, centred, ${w} wide, opens into ${spec.id}`)
    }
    if (i === 0) {
      lines.push(`door front in ${hall} south, centred, ${len(S.frontDoor)} wide, opens in`)
      lines.push(`door back in ${hall} north, centred, ${len(S.frontDoor)} wide, opens in`)
      const garage = c.A.find((r) => r.kind === 'garage')
      if (garage !== undefined) lines.push(`door garage-door in garage ${garageAt === 'front' ? 'south' : 'north'}, centred, ${len(cars === 2 ? S.garageDoor2 : S.garageDoor1)} wide, garage`)
    }
    // Windows: a room at an end of its column looks out that way; on a detached home, a room
    // lived in between looks out to its side.
    for (const [col, side] of [[c.A, 'west'], [c.B, 'east']] as const) {
      col.forEach((spec, k) => {
        if (spec.kind === 'garage' || spec.kind === 'stair' || spec.kind === 'store') return
        const end = k === 0 ? 'south' : k === col.length - 1 ? 'north' : null
        const out = end ?? (!attached && (spec.light || spec.kind === 'kitchen') ? side : null)
        if (out === null) return
        const along = out === 'west' || out === 'east' ? spec.depth : side === 'west' ? widths.A : widths.B
        const want = spec.kind === 'living' ? S.livingWindow : S.window
        const w = Math.min(want, along - 2 * S.windowMargin)
        if (w < S.store) return
        lines.push(`window w-${spec.id} in ${id(spec)} ${out}, centred, ${len(w)} wide`)
      })
    }
  }
  // The stairs, one flight between each two floors, each over the one below and running the same
  // way: a straight flight turned back over the one below in the same stair room leaves no headroom
  // on it (LVL-49's stair/headroom-short).
  for (let i = 0; i + 1 < storeys; i++) {
    lines.push(`stair st${i === 0 ? '' : i} from ${FLOOR_IDS[i]} to ${FLOOR_IDS[i + 1]} in stair${i === 0 ? '' : i}, ${len(S.stairWidth)} wide, ${wide ? 'U' : 'straight'}, runs north`)
  }
  const rooms = columns.reduce((sum, c) => sum + c.A.length + c.B.length + 1, 0)
  return {
    text: `${lines.join('\n')}\n`,
    assumed: assumed.map((s) => english(s)),
    storeys,
    rooms,
    width: width / PER_METRE[system],
    depth: (depth + 2 * S.outside) / PER_METRE[system],
  }
}

/** A length in whole units, as rooms text writes it: metres, or feet and inches. */
function lengthText(n: number, system: 'metric' | 'imperial'): string {
  if (system === 'metric') return String(n / 100)
  const ft = Math.floor(n / 12)
  const inches = n - ft * 12
  return ft === 0 ? `${inches}in` : inches === 0 ? `${ft}ft` : `${ft}ft${inches}in`
}

/** A length for a sentence: metres with their unit, or feet and inches. */
function shownLength(n: number, system: 'metric' | 'imperial'): string {
  return system === 'metric' ? `${n / 100} m` : lengthText(n, system)
}

/** One floor's rooms in columns A and B, south to north. */
function columnsOf(floor: FloorRooms, o: { wide: boolean; attached: boolean; storeys: number; garageAt: GaragePlace; stair: { depth: number } | null; S: Sizes }): { index: number; A: Spec[]; B: Spec[] } {
  const A: Spec[] = []
  const B: Spec[] = []
  const depth = (col: readonly Spec[]): number => col.reduce((sum, r) => sum + r.depth, 0)
  if (o.stair !== null) B.push({ id: 'stair', name: 'Stair', use: 'stair', depth: o.stair.depth, grows: false, light: false, kind: 'stair' })
  for (const spec of floor.rooms) {
    const service = spec.kind === 'wc' || spec.kind === 'bath'
    if (spec.kind === 'ensuite') (B.some((r) => r.id === spec.off) ? B : A).push(spec)
    else if (spec.kind === 'garage' || spec.kind === 'living') A.push(spec)
    else if (!o.wide) (service ? B : A).push(spec)
    else if (spec.kind === 'kitchen' || service) B.push(spec)
    else {
      // A room lived in goes where an end is still free on an attached home, else the shallower column.
      const freeEnds = (col: readonly Spec[], stairFirst: boolean): number => 2 - (stairFirst ? 1 : 0) - col.filter((r) => r.light || r.kind === 'garage').length
      const toA = o.attached ? freeEnds(A, false) >= freeEnds(B, o.stair !== null) : depth(A) <= depth(B)
      ;(toA ? A : B).push(spec)
    }
  }
  return { index: floor.index, A: ordered(A, o.garageAt), B: ordered(B, o.garageAt) }
}

/**
 * A column's rooms south to north: the stair or the garage at its end, the rooms lived in at the
 * ends still free, an en-suite beside its bedroom, a kitchen beside the living room, the rest
 * between.
 */
function ordered(col: readonly Spec[], garageAt: GaragePlace): Spec[] {
  let front: Spec | null = null
  let rear: Spec | null = null
  const middle: Spec[] = []
  for (const spec of col) {
    if (spec.kind === 'stair') front = spec
    else if (spec.kind === 'garage') {
      if (garageAt === 'front') front = spec
      else rear = spec
    }
  }
  for (const spec of col) {
    if (spec === front || spec === rear || !spec.light) continue
    if (front === null) front = spec
    else if (rear === null) rear = spec
    else middle.push(spec)
  }
  for (const spec of col) if (spec !== front && spec !== rear && !spec.light) middle.push(spec)
  // An en-suite next to its bedroom, a kitchen next to the living room.
  const next = (spec: Spec, to: Spec | undefined): void => {
    if (to === undefined || !middle.includes(spec)) return
    middle.splice(middle.indexOf(spec), 1)
    if (to === front) middle.unshift(spec)
    else if (to === rear) middle.push(spec)
    else middle.splice(middle.indexOf(to) + 1, 0, spec)
  }
  for (const spec of [...middle]) {
    if (spec.kind === 'ensuite') next(spec, col.find((r) => r.id === spec.off))
    if (spec.kind === 'kitchen') next(spec, col.find((r) => r.kind === 'living'))
  }
  return [...(front === null ? [] : [front]), ...middle, ...(rear === null ? [] : [rear])]
}

/** The column made as deep as the deepest: its room that may grow grows, a store takes the rest. */
function fill(col: Spec[], depth: number, S: Sizes, stores: { n: number }): void {
  const storeId = (): string => `store${++stores.n === 1 ? '' : stores.n}`
  const now = (): number => col.reduce((sum, r) => sum + r.depth, 0) + Math.max(0, col.length - 1) * S.inside
  if (col.length === 0) {
    col.push({ id: storeId(), name: 'Store', use: 'storage', depth, grows: true, light: false, kind: 'store' })
    return
  }
  let extra = depth - now()
  if (extra <= 0) return
  const grows = col.find((r) => r.kind === 'living') ?? col.find((r) => r.kind === 'kitchen') ?? col.filter((r) => r.grows).sort((a, b) => b.depth - a.depth)[0]
  const store = extra - S.grows - S.inside
  if (grows !== undefined && store < S.store) {
    grows.depth += extra
    return
  }
  if (grows !== undefined) {
    grows.depth += S.grows
    extra -= S.grows
  }
  if (extra - S.inside < S.store) {
    // Too little for a store: the last room that is no stair takes it.
    const last = [...col].reverse().find((r) => r.kind !== 'stair' && r.kind !== 'garage') ?? col[col.length - 1]!
    last.depth += extra
    return
  }
  // The store goes before the last room, so a room at the back keeps its window.
  const store_: Spec = { id: storeId(), name: 'Store', use: 'storage', depth: extra - S.inside, grows: false, light: false, kind: 'store' }
  const lastLit = col.length > 1 && (col[col.length - 1]!.light || col[col.length - 1]!.kind === 'garage')
  col.splice(lastLit ? col.length - 1 : col.length, 0, store_)
}
