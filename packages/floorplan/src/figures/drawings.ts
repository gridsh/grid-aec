/**
 * Figures by drawing (LIN-3): where each kind of drawing puts its figures.
 *
 * - A section: inside the rooms it cuts, doing the room's use, at most one figure or group a
 *   room unless a wish asks for more, its feet on the room's floor, clear of the walls the section
 *   cuts and under its ceiling; on a tread where it climbs a stair.
 * - An elevation: on the ground in front of the facade, one arriving at its entrance (never over
 *   the door's leaf) and one leaning on a balcony, two to four a facade at full density.
 * - An interior elevation: one at the fitting.
 * - A plan, a presentation plan only: seen from above, at the furniture and on the routes.
 * - A paraline or perspective view: a vertical card at each figure's place, facing the camera,
 *   as flat faces (one a separate piece), so walls and parapets hide it and a filled figure hides
 *   what is behind. The card shows the figure as the camera sees it, turned the way it faces, so
 *   its outline reads as a body turned in space, as F. D. K. Ching advises for figures in
 *   paraline views ("Architectural Graphics").
 *
 * Every drawing kind says the same note when it draws any figure, and counts what it left out.
 * A drawing at 1:500 or smaller draws none.
 */
import type { Value } from '../recipes'
import type { FloorPlan, Item } from '../types/floorplan'
import { DEFAULT_FLOOR_ID } from '../types/floorplan'
import type { PlanSection } from '../geometry/section'
import type { Facade, FacadeOpening } from '../geometry/facade'
import { facadeGroundAt } from '../geometry/facade'
import type { InteriorElevation } from '../geometry/interiorElevation'
import { itemFootprint } from '../geometry/items'
import { indexPlan, roomWallIds } from '../geometry/plan'
import { openingMiddle } from '../geometry/floorFall'
import type { Vec2 } from '../geometry/vec2'
import { cosDeg, sinDeg } from '../recipes/maths'
import { buildFigure, across } from './build'
import { floorLevels, guardAnchors, groundFloor, isTower, placeAnchors, planPlaces, seatHeight, stairAnchors, SIT_AT, WORK, type Anchor, type Place } from './anchors'
import { FIGURE_LIMITS } from './limits'
import { FIGURE_SIZES } from './sizes'
import { Placing, chance, choose, type FigureDrawingAsk, type Want } from './place'
import { readWishes, wishedRecipe, type ReadWish, type Wishes } from './wishes'
import type { Box, DrawingFigures, DrawnFigure, FigurePose, FigureSaid, FigureSettings, LeftOutWhy } from './types'
import type { LineFace, Vec3 } from '../picture/contracts/scene'
import type { MultiPolygon, Pair } from 'polygon-clipping'
import { join, ringGroups } from './outline'

const NONE: DrawingFigures = { figures: [], said: [] }

/** Whether the drawing draws figures at all, and its settings when it does. */
function settingsOf(ask: FigureDrawingAsk): FigureSettings | null {
  if (ask.figures === 'off') return null
  const s = ask.figures
  if (!Number.isSafeInteger(s.seed) || s.seed < 0) throw new RangeError('figures/bad-seed')
  return { ...s, density: Math.max(0, Math.min(1, Number.isFinite(s.density) ? s.density : 0)) }
}

/** At 1:500 and smaller a 1.70 m figure stands no taller than 3.4 mm on paper: none is drawn. */
function tooSmall(scale: number): boolean {
  return (FIGURE_SIZES.adult.mean * 1000) / scale <= FIGURE_LIMITS.smallest + 1e-9
}

/** What a drawing too small for figures says: how many it would have tried, left out. */
function small(count: number): DrawingFigures {
  return count > 0 ? { figures: [], said: [{ code: 'lines/figure-left-out', count, why: 'too-small' }] } : NONE
}

/** A figure Grid chooses for an anchor: what the place is for, and who might be there. */
function ownFigure(seed: number, anchor: Anchor, place: Place | undefined): { recipe: string; values: Record<string, Value> } {
  const children = !(place?.adultsOnly ?? false)
  const pick = (options: (readonly [string, number])[]): string => choose(seed, anchor.slot, 'who', options.filter(([o]) => children || !o.includes('child')))
  switch (anchor.kind) {
    case 'seat':
      return { recipe: 'figure/seated', values: { seat: clamp(anchor.seat ?? 0.44, FIGURE_LIMITS.seatLow, FIGURE_LIMITS.seatHigh) } }
    case 'work':
      return { recipe: 'figure/standing', values: { act: choose(seed, anchor.slot, 'act', [['stand', 2], ['reach', 1]]), carry: 'none' } }
    case 'stair':
      return { recipe: 'figure/walking', values: climbValues(anchor) }
    case 'guard':
      return { recipe: 'figure/leaning', values: {} }
    case 'route':
      return place?.public || place?.outdoor
        ? { recipe: pick([['figure/walking', 5], ['figure/wheelchair-user', 1], ['figure/older-with-stick', 1], ['figure/adult-with-child', 1], ['figure/with-pram', 1]]), values: {} }
        : { recipe: 'figure/walking', values: {} }
    default:
      if (place?.outdoor) return { recipe: pick([['figure/walking', 3], ['figure/standing', 2], ['figure/with-pram', 1], ['figure/adult-with-child', 1], ['figure/cyclist', 1]]), values: {} }
      if (place?.public) return { recipe: pick([['figure/standing', 3], ['figure/talking-pair', 2], ['figure/walking', 2], ['figure/adult-with-child', 1], ['figure/older-with-stick', 1], ['figure/wheelchair-user', 1]]), values: {} }
      return { recipe: pick([['figure/standing', 3], ['figure/walking', 1]]), values: {} }
  }
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
/** A stair too steep to draw a figure climbing it. */
const tooSteep = (a: Anchor): boolean => a.kind === 'stair' && (a.pitch ?? 0) > FIGURE_LIMITS.climbSteepest
const climbValues = (a: Anchor): Record<string, Value> => ({ rise: clamp(a.rise ?? 0.17, 0.01, 0.22), going: clamp(a.going ?? 0.28, 0.2, 0.4) })

/** How much a room's use favours each kind of anchor: the room's main use first. */
function rank(anchor: Anchor, place: Place | undefined): number {
  const use = place?.use ?? 'other'
  const first: Record<string, Anchor['kind']> = {
    living: 'seat', dining: 'seat', office: 'seat', study: 'seat', meeting: 'seat', focus: 'seat', classroom: 'seat', training: 'seat', library: 'seat',
    cafe: 'seat', bar: 'seat', auditorium: 'seat', assembly: 'seat', worship: 'seat', waiting: 'seat', breakout: 'seat', ward: 'seat',
    kitchen: 'work', lab: 'work', cleanroom: 'work', prep: 'work', utility: 'work', treatment: 'work', operating: 'work', retail: 'work', reception: 'work',
    corridor: 'route', foyer: 'free', concourse: 'route', platform: 'route', gallery: 'free', gate: 'route', security: 'route', ticketing: 'route', checkin: 'route',
    stair: 'stair',
  }
  const order: Anchor['kind'][] = ['seat', 'work', 'stair', 'route', 'guard', 'free']
  const own = first[use] ?? 'free'
  return anchor.kind === own ? -1 : order.indexOf(anchor.kind)
}

/** Anchors in the order a room would fill them: its main use first, then by a draw. */
function ranked(seed: number, anchors: readonly Anchor[], place: Place | undefined): Anchor[] {
  return [...anchors]
    .map((a) => ({ a, r: rank(a, place), c: chance(seed, a.slot, 'order') }))
    .sort((x, y) => x.r - y.r || x.c - y.c || (x.a.slot < y.a.slot ? -1 : 1))
    .map((x) => x.a)
}

/** Which of the anchors a wished activity can use; for a seated wish, only seats. */
function suits(activity: string, a: Anchor): boolean {
  switch (activity) {
    case 'sit':
      return a.kind === 'seat'
    case 'climb':
      return a.kind === 'stair'
    case 'lean':
      return a.kind === 'guard'
    case 'walk':
    case 'push':
    case 'wheelchair':
      return a.kind === 'route' || a.kind === 'free'
    default:
      return a.kind === 'work' || a.kind === 'free' || a.kind === 'route'
  }
}

/** The turn, to the nearest eighth, of a figure facing `f` on the plan, seen across with `right` to the right and `toward` toward the viewer. */
export function turnFrom(f: Vec2, right: Vec2, toward: Vec2): number {
  const r = f.x * right.x + f.y * right.y
  const v = f.x * toward.x + f.y * toward.y
  let best = 0
  let most = -Infinity
  for (const t of [0, 45, -45, 90, -90, 135, -135, 180]) {
    const d = sinDeg(t) * r + cosDeg(t) * v
    if (d > most + 1e-12) {
      most = d
      best = t
    }
  }
  return best
}

/** Every anchor of the plan, by room. */
function anchorsByRoom(plan: FloorPlan, places: readonly Place[]): Map<string, Anchor[]> {
  const by = new Map<string, Anchor[]>()
  const add = (a: Anchor): void => {
    if (a.room === null) return
    const list = by.get(a.room) ?? []
    list.push(a)
    by.set(a.room, list)
  }
  for (const p of places) for (const a of placeAnchors(plan, p)) add(a)
  for (const a of stairAnchors(plan, places)) add(a)
  for (const a of guardAnchors(plan, places)) add(a)
  return by
}

/** A wish's share of figures in one room of a drawing. */
interface Share {
  readonly w: ReadWish
  readonly share: number
}

/**
 * How a drawing shares out its wishes: each wish's count among the rooms it names that the
 * drawing shows, evenly and in the drawing's order. A wish that names a floor, the stairs or the
 * outside leaves out the rooms Grid draws no one in; one that names a room by itself is answered
 * there whatever the room. A wish that names no room the drawing shows is said, not drawn.
 */
function wishShares(wishes: Wishes, places: readonly Place[], shown: readonly string[]): { byRoom: Map<string, Share[]>; unshown: ReadWish[] } {
  const byId = new Map(places.map((p) => [p.room.id, p]))
  const open = shown.filter((r, i) => shown.indexOf(r) === i && !wishes.emptyRooms.has(r) && !wishes.emptyFloors.has(byId.get(r)?.floor ?? ''))
  const byRoom = new Map<string, Share[]>()
  const unshown: ReadWish[] = []
  for (const w of wishes.wanted) {
    const named = w.floors.size === 0 && w.special === null
    const rooms = open.filter((r) => w.rooms.has(r) && (named || !(byId.get(r)?.empty ?? true)))
    if (rooms.length === 0) {
      unshown.push(w)
      continue
    }
    rooms.forEach((r, i) => {
      const share = Math.floor((w.wish.count * (i + 1)) / rooms.length) - Math.floor((w.wish.count * i) / rooms.length)
      if (share > 0) byRoom.set(r, [...(byRoom.get(r) ?? []), { w, share }])
    })
  }
  return { byRoom, unshown }
}

/** Counts what wishes ask of places the drawing does not show. */
function sayUnshown(placing: Placing, unshown: readonly ReadWish[]): void {
  for (const w of unshown) placing.drop('not-shown', w.wish.count, w.place)
}

/** One figure a wish asks for: its recipe and values, how many people it is, and whether it is the odd one of a talking wish. */
interface WishedFigure {
  readonly recipe: string
  readonly values: Record<string, Value>
  readonly people: number
  readonly beside: boolean
}

/**
 * The figures a wish's share asks for: its activity's, as many as make up the share. A talking
 * wish of an odd count draws its last person standing, talking, beside the last pair.
 */
function wishedFigures(activity: FigurePose, share: number): WishedFigure[] {
  const w = wishedRecipe(activity)
  const whole = Math.floor(share / w.people)
  const out: WishedFigure[] = Array.from({ length: whole }, () => ({ recipe: w.recipe, values: w.values, people: w.people, beside: false }))
  for (let k = whole * w.people; k < share; k++) out.push({ recipe: 'figure/standing', values: { act: 'talk' }, people: 1, beside: true })
  return out
}

/** Where one wished figure is asked to stand, for the drawing to make its want. */
interface WishedAt {
  readonly w: ReadWish
  /** Its wish's place among the room's wishes, and its own among the wish's figures, from 0: its slot. */
  readonly j: number
  readonly k: number
  /** Its place among every figure the room's wishes ask for, and how many those are: where a free one stands. */
  readonly i: number
  readonly n: number
  readonly anchor: Anchor | null
  readonly recipe: string
  readonly values: Record<string, Value>
  /** For the odd one of a talking wish, the last pair's want, which it stands beside. */
  readonly beside: Want | null
}

/**
 * The steps a room's wishes ask for, in order. Each wished figure takes the next anchor that
 * suits it and that no earlier figure of the room took, so two wishes in one room stand apart;
 * where none is left it stands at a free place when the drawing has them (`free`), never on a
 * stair's floor, else it is dropped and counted. A seated wish with no seat stands instead, said;
 * a climb up a stair too steep is dropped, said.
 */
function roomWishSteps(seed: number, shares: readonly Share[], anchors: readonly Anchor[], place: Place, free: boolean, at: (s: WishedAt) => Want): PlanStep[] {
  const steps: PlanStep[] = []
  const used = new Set<string>()
  const n = shares.reduce((sum, s) => sum + wishedFigures(s.w.wish.activity, s.share).length, 0)
  const fitting = (activity: FigurePose): Anchor[] => ranked(seed, anchors.filter((a) => suits(activity, a) && !tooSteep(a)), place)
  let i = 0
  for (const [j, { w, share }] of shares.entries()) {
    let activity = w.wish.activity
    let open = fitting(activity)
    if (activity === 'climb' && open.length === 0 && anchors.some(tooSteep)) {
      steps.push({ drop: 'stair-too-steep', count: share, place: w.place, recipe: '' })
      i += wishedFigures(activity, share).length
      continue
    }
    if (activity === 'sit' && open.length === 0) {
      // No seat at a sitting height: standing instead, and said.
      steps.push({ instead: w.place, count: share, recipe: '' })
      activity = 'stand'
      open = fitting(activity)
    }
    // A stair carries a figure on its treads only: no free place is found for one on its floor.
    const freeHere = free && place.use !== 'stair' && activity !== 'climb'
    let last: Want | null = null
    for (const [k, f] of wishedFigures(activity, share).entries()) {
      const beside = f.beside ? last : null
      const anchor = beside === null ? (open.find((a) => !used.has(a.slot)) ?? null) : null
      if (anchor === null && beside === null && !freeHere) {
        steps.push({ drop: 'no-room', count: f.people, place: w.place, recipe: f.recipe })
        i++
        continue
      }
      if (anchor) used.add(anchor.slot)
      const values = anchor?.kind === 'seat' ? { ...f.values, seat: clamp(anchor.seat ?? 0.44, FIGURE_LIMITS.seatLow, FIGURE_LIMITS.seatHigh) } : anchor?.kind === 'stair' ? { ...f.values, ...climbValues(anchor) } : f.values
      const want: Want = { ...at({ w, j, k, i, n, anchor, recipe: f.recipe, values, beside }), wish: w.place }
      i++
      steps.push(want)
      if (!f.beside) last = want
    }
  }
  return steps
}

/** What a wish's figures face: the viewer, or a point of the plan, an item of its room or a door it names. Null: Grid chooses. */
function facedBy(plan: FloorPlan, place: Place, facing: string | null): Vec2 | 'viewer' | null {
  if (facing === null) return null
  const f = facing.trim().toLowerCase()
  if (f === 'viewer' || f === 'camera') return 'viewer'
  const item = place.items.find((it) => it.id.toLowerCase() === f || it.kind === f || (it.label ?? '').toLowerCase() === f)
  if (item) return { x: item.at[0], y: item.at[1] }
  const opening = (plan.openings ?? []).find((o) => o.id.toLowerCase() === f)
  return opening ? openingMiddle(indexPlan(plan), opening) : null
}

const toward2 = (from: Vec2, to: Vec2): Vec2 | null => {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const l = Math.sqrt(dx * dx + dy * dy)
  return l > 1e-9 ? { x: dx / l, y: dy / l } : null
}

/** The room shape as a join takes it. */
function shapeOf(place: Place): MultiPolygon {
  const ring = (pts: readonly Vec2[]): Pair[] => {
    const r = pts.map((p) => [p.x, p.y] as Pair)
    return [...r, r[0]!]
  }
  return join([[ring(place.shape.polygon), ...place.shape.holes.map(ring)]])
}

// ---------------------------------------------------------------------------------------------
// Sections

/** The figures of a section: one in each room it cuts that the density gives one, doing the room's use. */
export function sectionFigures(plan: FloorPlan, section: PlanSection, ask: FigureDrawingAsk): DrawingFigures {
  const settings = settingsOf(ask)
  if (settings === null) return NONE
  const places = planPlaces(plan)
  const byId = new Map(places.map((p) => [p.room.id, p]))
  const wishes = readWishes(plan, places, settings.wish)
  const byRoom = anchorsByRoom(plan, places)
  const placing = new Placing({ ...ask, figures: settings }, 'across')
  const { start, right, look } = section
  const toward = { x: -look.x, y: -look.y }
  const xOf = (p: Vec2): number => (p.x - start.x) * right.x + (p.y - start.y) * right.y
  const depthOf = (p: Vec2): number => (p.x - start.x) * look.x + (p.y - start.y) * look.y
  const clear = FIGURE_LIMITS.cutWallClear
  const steps: PlanStep[] = []
  const seen = new Set<string>()
  const rooms = [...section.rooms].sort((a, b) => a.floorLevel - b.floorLevel || a.from - b.from || (a.room < b.room ? -1 : 1))
  const shares = wishShares(wishes, places, rooms.filter((r) => r.to - r.from > 2 * clear).map((r) => r.room))
  for (const sr of rooms) {
    const span: [number, number] = [sr.from + clear, sr.to - clear]
    if (seen.has(sr.room) || !(span[1] > span[0])) continue
    seen.add(sr.room)
    const place = byId.get(sr.room)
    if (!place || wishes.emptyRooms.has(sr.room) || wishes.emptyFloors.has(place.floor)) continue
    const ceiling = Number.isFinite(sr.height) && sr.height > 0 ? sr.floorLevel + sr.height : undefined
    const mid = (span[0] + span[1]) / 2
    const inRoom = byRoom.get(sr.room) ?? []
    const steep = inRoom.filter(tooSteep)
    const seenFrom = (p: Vec2): boolean => {
      const x = xOf(p)
      const d = depthOf(p)
      return x >= span[0] && x <= span[1] && d >= 0 && d <= FIGURE_LIMITS.sectionDepth
    }
    // A stair's figure stands on the nearest tread beyond the cut; any other at its own place.
    const usable = inRoom
      .filter((a) => !steep.includes(a))
      .map((a) => {
        if (a.kind !== 'stair') return a
        const tread = (a.treads ?? []).filter((t) => seenFrom(t.at)).sort((p, q) => depthOf(p.at) - depthOf(q.at))[0]
        return tread ? { ...a, at: tread.at, level: tread.level } : null
      })
      .filter((a): a is Anchor => a !== null && seenFrom(a.at))
    const make = (anchor: Anchor | null, k: number, recipe: string, values: Record<string, Value>, n = 1, slot = `room/${sr.room}#cut-${k + 1}`): Want => {
      const x = anchor ? xOf(anchor.at) : span[0] + ((k + 0.5) / n) * (span[1] - span[0])
      const turn = anchor && anchor.kind !== 'free' ? turnFrom(anchor.facing, right, toward) : x < mid ? choose(placing.seed, slot, 'turn', [[90, 2], [45, 1]]) : choose(placing.seed, slot, 'turn', [[-90, 2], [-45, 1]])
      const fixed = anchor !== null && (anchor.kind === 'seat' || anchor.kind === 'stair' || anchor.kind === 'work')
      const onStair = anchor?.kind === 'stair'
      return {
        slot: anchor?.slot ?? slot,
        recipe,
        values,
        room: sr.room,
        floor: place.floor,
        level: onStair ? anchor.level : sr.floorLevel,
        feet: [x, onStair ? anchor.level : sr.floorLevel],
        turn,
        span,
        // Over a stair the floors above are open: its figure keeps under no one storey's ceiling.
        ...(ceiling === undefined || onStair ? {} : { ceiling }),
        slide: fixed ? 0 : FIGURE_LIMITS.slideCut,
        indoors: !place.outdoor,
      }
    }
    const mine = shares.byRoom.get(sr.room) ?? []
    if (mine.length > 0) {
      const atWish = (s: WishedAt): Want => {
        if (s.beside) {
          // Beside the pair, toward the room's middle, turned to it.
          const x = s.beside.feet[0]
          const side = x < mid ? 1 : -1
          return { ...s.beside, slot: `${s.beside.slot}-beside`, recipe: s.recipe, values: s.values, feet: [x + side * FIGURE_LIMITS.beside, s.beside.feet[1]], turn: side > 0 ? -90 : 90, slide: FIGURE_LIMITS.beside }
        }
        const want = make(s.anchor, s.i, s.recipe, s.values, s.n, `room/${sr.room}#wish-${s.j + 1}-${s.k + 1}`)
        const faced = facedBy(plan, place, s.w.wish.facing)
        if (faced === null) return want
        if (faced === 'viewer') return { ...want, turn: 0 }
        const from = s.anchor?.at ?? { x: start.x + right.x * want.feet[0], y: start.y + right.y * want.feet[0] }
        const dir = toward2(from, faced)
        return dir ? { ...want, turn: turnFrom(dir, right, toward) } : want
      }
      steps.push(...roomWishSteps(placing.seed, mine, [...usable, ...steep], place, true, atWish))
      continue
    }
    if (place.empty) continue
    if (chance(placing.seed, `room/${sr.room}#section`, 'here') >= settings.density) continue
    // Its anchors in the order the room's use favours, then a free place across the room; a
    // stair's room carries a figure on its treads only.
    const choices: (Anchor | null)[] = ranked(placing.seed, usable, place)
    if (place.use !== 'stair') choices.push(null)
    if (choices.length === 0) {
      if (steep.length > 0) steps.push({ drop: 'stair-too-steep', count: 1, recipe: '' })
      continue
    }
    const tries = choices.map((anchor) => {
      const own = anchor ? ownFigure(placing.seed, anchor, place) : ownFigure(placing.seed, { slot: `room/${sr.room}#cut-1`, kind: 'free', room: sr.room, floor: place.floor, at: { x: 0, y: 0 }, facing: { x: 0, y: 1 }, level: sr.floorLevel }, place)
      return make(anchor, 0, own.recipe, own.values)
    })
    steps.push({ choices: tries, recipe: tries[0]!.recipe })
  }
  if (tooSmall(ask.scale)) return small(steps.filter(draws).reduce((n, w) => n + people(w.recipe), 0))
  sayUnknown(placing, wishes)
  sayUnshown(placing, shares.unshown)
  for (const w of steps) take(placing, w)
  return placing.result()
}

function sayUnknown(placing: Placing, wishes: Wishes): void {
  for (const w of wishes.unknown) placing.drop('unknown-place', w.count, w.place)
}

// ---------------------------------------------------------------------------------------------
// Elevations

/** The facade's main entrance: the front door the plan names, else its widest door at the ground. */
function entranceOf(plan: FloorPlan, facade: Facade): FacadeOpening | null {
  const doors = facade.faces.flatMap((f) => f.openings).filter((o) => o.type === 'door')
  const named = plan.front?.opening
  if (named !== undefined) {
    const d = doors.find((o) => o.id === named)
    if (d) return d
  }
  const atGround = doors.filter((o) => o.bottom <= facadeGroundAt(facade, (o.u0 + o.u1) / 2) + FIGURE_LIMITS.entranceStep)
  atGround.sort((a, b) => b.u1 - b.u0 - (a.u1 - a.u0) || (a.id < b.id ? -1 : 1))
  return atGround[0] ?? null
}

/** The figures of an elevation: on the ground in front of the facade, at its entrance and on a balcony. */
export function facadeFigures(plan: FloorPlan, facade: Facade, ask: FigureDrawingAsk): DrawingFigures {
  const settings = settingsOf(ask)
  if (settings === null) return NONE
  const places = planPlaces(plan)
  const wishes = readWishes(plan, places, settings.wish)
  const openings = facade.faces.flatMap((f) => f.openings)
  const entrance = entranceOf(plan, facade)
  const leaf: Box | null = entrance ? [entrance.u0, entrance.bottom, entrance.u1, entrance.top] : null
  const placing = new Placing({ ...ask, figures: settings }, 'across', {
    rects: openings.filter((o) => o !== entrance).map((o): Box => [o.u0, o.bottom, o.u1, o.top]),
    leaf,
  })
  const seed = placing.seed
  const ground = (u: number): number => facadeGroundAt(facade, u)
  const extent = facade.extent
  const entranceWish = wishes.wanted.filter((w) => w.special === 'entrance')
  const total = Math.round(FIGURE_LIMITS.facadeMost * settings.density)
  const wants: Want[] = []
  const dropped: { why: LeftOutWhy; count: number; place?: string }[] = []
  const instead: { place: string; count: number }[] = []
  // The balconies it shows, and what the wishes ask of them; what they ask of other rooms is said.
  const shown = extent === null ? [] : facadeBalconies(plan, facade, places).filter((b) => !wishes.emptyFloors.has(b.place.floor) && !wishes.emptyRooms.has(b.place.room.id))
  const shares = wishShares(wishes, places, shown.map((b) => b.place.room.id))
  for (const w of shares.unshown) if (w.special !== 'entrance') dropped.push({ why: 'not-shown', count: w.wish.count, place: w.place })
  if (extent === null) {
    if (total > 0) dropped.push({ why: 'no-room', count: total })
  } else {
    const span: [number, number] = [extent.u0 - FIGURE_LIMITS.facadeMargin, extent.u1 + FIGURE_LIMITS.facadeMargin]
    const mid = (extent.u0 + extent.u1) / 2
    // Arriving at the entrance, beside the door and turned toward it.
    const arriving = entranceWish.length > 0 ? entranceWish.reduce((s, w) => s + w.wish.count, 0) : entrance && !wishes.entranceEmpty && total > 0 ? 1 : 0
    if (arriving > 0 && entrance === null) dropped.push({ why: 'no-room', count: arriving, place: entranceWish[0]?.place ?? 'entrance' })
    if (entrance) {
      for (let k = 0; k < arriving; k++) {
        const slot = `door/${entrance.id}#arriving${k === 0 ? '' : `-${k + 1}`}`
        const side = choose(seed, slot, 'side', [[1, 1], [-1, 1]])
        const off = FIGURE_LIMITS.arrivingOff + k * FIGURE_LIMITS.arrivingNext
        const u = side > 0 ? entrance.u1 + off : entrance.u0 - off
        const activity = entranceWish[0]?.wish.activity
        const who = activity !== undefined ? wishedRecipe(activity) : { recipe: choose(seed, slot, 'who', [['figure/walking', 4], ['figure/wheelchair-user', 1], ['figure/with-pram', 1], ['figure/adult-with-child', 1]]), values: {} }
        wants.push({ slot, recipe: who.recipe, values: who.values, room: null, floor: groundFloor(plan), level: ground(u), feet: [u, ground(u)], turn: side > 0 ? -135 : 135, span, slide: FIGURE_LIMITS.slideGround, ground, ...(entranceWish[0] ? { wish: entranceWish[0].place } : {}) })
      }
    }
    // Leaning on a balcony: an outdoor room on a floor above the ground whose edge this facade
    // shows, a railing or a glass guard showing all of the figure, a solid parapet its upper part.
    const tower = isTower(plan)
    const balconies = total >= 2 ? (total >= 4 ? 2 : 1) : 0
    let onBalcony = 0
    // The figures the wishes ask for on balconies: they are drawn, and Grid's own on the ground make room for them.
    let wishedOnBalconies = 0
    for (const b of shown) {
      const room = b.place.room.id
      const hidden = tower && b.place.floor !== groundFloor(plan)
      const mine = shares.byRoom.get(room) ?? []
      if (mine.length > 0) {
        // What the wishes ask for, spread along the balcony; no one sits there, having no seat.
        if (hidden) {
          for (const { w, share } of mine) dropped.push({ why: 'tower-floor', count: share, place: w.place })
          continue
        }
        const asked = mine.flatMap(({ w, share }, j) => {
          const sit = w.wish.activity === 'sit'
          if (sit) instead.push({ place: w.place, count: share })
          return wishedFigures(sit ? 'stand' : w.wish.activity, share).map((f, k) => ({ f, w, j, k }))
        })
        wishedOnBalconies += asked.length
        asked.forEach(({ f, w, j, k }, i) => {
          const slot = `room/${room}#wish-${j + 1}-${k + 1}`
          const u = b.u0 + ((b.u1 - b.u0) * (i + 0.5)) / asked.length
          const turn = w.wish.facing !== null && ['viewer', 'camera'].includes(w.wish.facing.trim().toLowerCase()) ? 0 : f.beside ? -90 : choose(seed, slot, 'turn', [[0, 2], [45, 1], [-45, 1]])
          wants.push({
            slot,
            recipe: f.recipe,
            values: f.values,
            room,
            floor: b.place.floor,
            level: b.place.level,
            feet: [u, b.place.level],
            turn,
            span: [b.u0, b.u1],
            slide: Math.max(0, (b.u1 - b.u0) / (2 * asked.length)),
            ...(b.solid === null ? {} : { above: b.solid }),
            wish: w.place,
          })
        })
        continue
      }
      if (onBalcony >= balconies) continue
      onBalcony++
      if (hidden) {
        dropped.push({ why: 'tower-floor', count: 1 })
        continue
      }
      const slot = `room/${b.place.room.id}#balcony`
      const u = b.u0 + (b.u1 - b.u0) * (0.25 + 0.5 * chance(seed, slot, 'along'))
      wants.push({
        slot,
        recipe: 'figure/leaning',
        values: {},
        room: b.place.room.id,
        floor: b.place.floor,
        level: b.place.level,
        feet: [u, b.place.level],
        turn: choose(seed, slot, 'turn', [[0, 2], [45, 1], [-45, 1]]),
        span: [b.u0, b.u1],
        slide: Math.max(0, (b.u1 - b.u0) / 2 - FIGURE_LIMITS.balconyEnd),
        ...(b.solid === null ? {} : { above: b.solid }),
      })
    }
    // On the ground in front, spread along the facade: what is left of the facade's figures after
    // the one arriving and those on its balconies, wished or not.
    const rest = Math.max(0, total - (entrance && !wishes.entranceEmpty && total > 0 && entranceWish.length === 0 ? 1 : 0) - onBalcony - wishedOnBalconies)
    for (let k = 0; k < rest; k++) {
      const slot = `facade/${facade.side}#ground-${k + 1}`
      const along = extent.u0 + ((extent.u1 - extent.u0) * (k + 0.5 + (chance(seed, slot, 'along') - 0.5) * 0.5)) / rest
      // Clear of the entrance, where one figure arrives: moved toward the facade's middle.
      const door = entrance ? (entrance.u0 + entrance.u1) / 2 : null
      const u = door !== null && Math.abs(along - door) < FIGURE_LIMITS.entranceClear ? door + (door < mid ? 1 : -1) * FIGURE_LIMITS.entranceClear : along
      const recipe = choose(seed, slot, 'who', [
        ['figure/walking', 4], ['figure/standing', 3], ['figure/talking-pair', 1], ['figure/adult-with-child', 1], ['figure/older-with-stick', 1], ['figure/wheelchair-user', 1], ['figure/with-pram', 1], ['figure/cyclist', 1],
      ])
      const moving = recipe !== 'figure/standing' && recipe !== 'figure/talking-pair'
      const into = u < mid ? 1 : -1
      const turn = moving ? 90 * into : choose(seed, slot, 'turn', [[0, 2], [45 * into, 2]])
      wants.push({ slot, recipe, values: {}, room: null, floor: groundFloor(plan), level: ground(u), feet: [u, ground(u)], turn, span, slide: FIGURE_LIMITS.slideGround, ground })
    }
  }
  for (const w of wishes.unknown) dropped.push({ why: 'unknown-place', count: w.count, place: w.place })
  if (tooSmall(ask.scale)) return small(wants.reduce((s, w) => s + people(w.recipe), 0))
  for (const d of dropped) placing.drop(d.why, d.count, d.place)
  for (const d of instead) placing.standingInstead(d.place, d.count)
  for (const w of wants) placing.place(w)
  return placing.result()
}

/** The balconies a facade shows: their stretch across it, and the top of a solid parapet in front, else null. */
function facadeBalconies(plan: FloorPlan, facade: Facade, places: readonly Place[]): { place: Place; u0: number; u1: number; solid: number | null }[] {
  const ground = floorLevels(plan).get(groundFloor(plan)) ?? 0
  const out: { place: Place; u0: number; u1: number; solid: number | null }[] = []
  for (const place of places) {
    if (!place.outdoor || place.level < ground + 1) continue
    const walls = new Set(roomWallIds(place.room))
    const guard = facade.guards.find((g) => walls.has(g.id) && g.u1 - g.u0 >= FIGURE_LIMITS.leastGuard)
    if (guard) {
      out.push({ place, u0: guard.u0, u1: guard.u1, solid: guard.kind === 'solid' ? guard.top : null })
      continue
    }
    const parapet = facade.faces.find((f) => f.wall !== null && walls.has(f.wall) && f.u1 - f.u0 >= FIGURE_LIMITS.leastGuard && f.top > place.level + FIGURE_LIMITS.parapetLow && f.top < place.level + FIGURE_LIMITS.parapetHigh)
    if (parapet) out.push({ place, u0: parapet.u0, u1: parapet.u1, solid: parapet.top })
  }
  return out.sort((a, b) => a.place.level - b.place.level || a.u0 - b.u0 || (a.place.room.id < b.place.room.id ? -1 : 1))
}

const people = (recipe: string): number => (recipe === 'figure/talking-pair' || recipe === 'figure/adult-with-child' ? 2 : 1)

// ---------------------------------------------------------------------------------------------
// Interior elevations

/** The figure of an interior elevation: one at the fitting, else one standing in the room. */
export function interiorFigures(plan: FloorPlan, elevation: InteriorElevation, ask: FigureDrawingAsk): DrawingFigures {
  const settings = settingsOf(ask)
  if (settings === null) return NONE
  const places = planPlaces(plan)
  const place = places.find((p) => p.room.id === elevation.room)
  const wishes = readWishes(plan, places, settings.wish)
  const placing = new Placing({ ...ask, figures: settings }, 'across', {
    rects: elevation.openings.filter((o) => o.id !== plan.front?.opening).map((o): Box => [o.u0, o.bottom, o.u1, o.top]),
    leaf: ((o) => (o ? ([o.u0, o.bottom, o.u1, o.top] as Box) : null))(elevation.openings.find((o) => o.id === plan.front?.opening)),
  })
  const seed = placing.seed
  const shares = wishShares(wishes, places, place ? [place.room.id] : [])
  sayUnshown(placing, shares.unshown)
  if (!place || wishes.emptyRooms.has(place.room.id) || wishes.emptyFloors.has(place.floor)) return sayOnly(placing, wishes)
  const asked = (shares.byRoom.get(place.room.id) ?? []).flatMap(({ w, share }) => wishedFigures(w.wish.activity, share).map((f) => ({ f, w })))
  const count = asked.length > 0 ? asked.length : settings.density > 0 && !place.empty ? 1 : 0
  if (count === 0) return sayOnly(placing, wishes)
  const span: [number, number] = [FIGURE_LIMITS.cutWallClear, elevation.width - FIGURE_LIMITS.cutWallClear]
  const ceiling = elevation.height
  const items = new Map((plan.items ?? []).map((it) => [it.id, it]))
  const fittings = [...elevation.items]
    .filter((it) => WORK.includes(it.kind) || SIT_AT.includes(it.kind) || seatOf(items.get(it.id)) !== null)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
  const fitting = fittings.length > 0 ? fittings[Math.floor(chance(seed, `room/${place.room.id}#interior`, 'fitting') * fittings.length)]! : null
  const wants: Want[] = []
  for (let k = 0; k < count; k++) {
    const slot = fitting && k === 0 ? `item/${fitting.id}#user` : `room/${place.room.id}#interior-${elevation.asked}-${k + 1}`
    const u = fitting && k === 0 ? (fitting.u0 + fitting.u1) / 2 : span[0] + ((span[1] - span[0]) * (k + 0.5)) / count
    const seat = fitting && k === 0 ? seatOf(items.get(fitting.id)) : null
    const base = { slot, room: place.room.id, floor: place.floor, level: place.level, feet: [u, 0] as const, span, ceiling, indoors: !place.outdoor }
    const wished = asked[k]
    if (wished !== undefined) {
      const sit = wished.w.wish.activity === 'sit'
      if (sit && seat === null) placing.standingInstead(wished.w.place, 1)
      const recipe = !sit ? wished.f.recipe : seat !== null ? 'figure/seated' : 'figure/standing'
      const values = !sit ? wished.f.values : seat !== null ? { seat } : { act: 'stand' }
      wants.push({ ...base, recipe, values, turn: wished.f.beside ? -90 : 90, slide: FIGURE_LIMITS.slideGround, wish: wished.w.place })
    } else if (seat !== null) {
      wants.push({ ...base, recipe: 'figure/seated', values: { seat }, turn: choose(seed, slot, 'turn', [[0, 2], [45, 1], [-45, 1]]), slide: 0 })
    } else if (fitting && k === 0) {
      wants.push({ ...base, recipe: 'figure/standing', values: { act: choose(seed, slot, 'act', [['stand', 1], ['reach', 2]]) }, turn: choose(seed, slot, 'turn', [[135, 1], [-135, 1], [180, 1]]), slide: FIGURE_LIMITS.slideFitting })
    } else {
      wants.push({ ...base, recipe: 'figure/standing', values: {}, turn: choose(seed, slot, 'turn', [[90, 1], [-90, 1], [45, 1], [-45, 1]]), slide: FIGURE_LIMITS.slideGround })
    }
  }
  sayUnknown(placing, wishes)
  if (tooSmall(ask.scale)) return small(wants.reduce((s, w) => s + people(w.recipe), 0))
  for (const w of wants) placing.place(w)
  return placing.result()
}

const seatOf = (item: Item | undefined): number | null => {
  if (!item) return null
  const s = seatHeight(item)
  return s === null ? null : s + (item.elevation ?? 0)
}

function sayOnly(placing: Placing, wishes: Wishes): DrawingFigures {
  sayUnknown(placing, wishes)
  return placing.result()
}

// ---------------------------------------------------------------------------------------------
// Plans

/** A plan's ask: the floor it draws, and whether it is a presentation plan, the only kind with figures. */
export interface PlanFigureAsk extends FigureDrawingAsk {
  readonly floor: string
  readonly presentation: boolean
}

/** The figures of a presentation plan, seen from above at the furniture and on the routes. */
export function planFigures(plan: FloorPlan, ask: PlanFigureAsk): DrawingFigures {
  if (!ask.presentation) return NONE
  const settings = settingsOf(ask)
  if (settings === null) return NONE
  const placing = new Placing({ ...ask, figures: settings }, 'above')
  const places = planPlaces(plan)
  const wishes = readWishes(plan, places, settings.wish)
  const shares = wishShares(wishes, places, places.filter((p) => p.floor === ask.floor).map((p) => p.room.id))
  const wants = planWants(plan, ask.floor, settings, places, shares.byRoom)
  if (tooSmall(ask.scale)) return small(wants.filter(draws).reduce((s, w) => s + people(w.recipe), 0))
  sayUnknown(placing, wishes)
  sayUnshown(placing, shares.unshown)
  for (const w of wants) take(placing, w)
  return placing.result()
}

type PlanStep =
  | Want
  | { readonly choices: readonly Want[]; readonly recipe: string }
  | { readonly drop: LeftOutWhy; readonly count: number; readonly place?: string; readonly recipe: string }
  | { readonly instead: string; readonly count: number; readonly recipe: string }

/** Takes one step of a plan's placing. */
function take(placing: Placing, w: PlanStep): void {
  if ('drop' in w) placing.drop(w.drop, w.count, w.place)
  else if ('instead' in w) placing.standingInstead(w.instead, w.count)
  else if ('choices' in w) placing.placeFirst(w.choices)
  else placing.place(w)
}

/** Whether a plan's step draws a figure. */
const draws = (w: PlanStep): boolean => 'slot' in w || 'choices' in w

/** What a plan's floor would draw, in order: wishes first, then the rooms by their density. */
function planWants(plan: FloorPlan, floor: string, settings: FigureSettings, places: readonly Place[], shares: ReadonlyMap<string, readonly Share[]>): PlanStep[] {
  const seed = settings.seed
  const wishes = readWishes(plan, places, settings.wish)
  const byRoom = anchorsByRoom(plan, places)
  const items = (plan.items ?? []).filter((it) => (it.floor ?? DEFAULT_FLOOR_ID) === floor)
  const out: PlanStep[] = []
  for (const place of places) {
    if (place.floor !== floor || wishes.emptyRooms.has(place.room.id) || wishes.emptyFloors.has(place.floor)) continue
    const anchors = (byRoom.get(place.room.id) ?? []).filter((a) => a.floor === floor)
    const inside = shapeOf(place)
    const blockedFor = (anchor: Anchor | null): MultiPolygon => {
      const own = new Set<string>()
      if (anchor?.at_) own.add(anchor.at_)
      const sitting = anchor?.kind === 'seat'
      const ring = (it: Item): Pair[] => {
        const r = itemFootprint(it).map((p) => [p.x, p.y] as Pair)
        return [...r, r[0]!]
      }
      const others = items.filter((it) => !own.has(it.id) && !(sitting && SIT_AT.includes(it.kind)) && !['rug', 'ceiling-light', 'pendant-light', 'wall-light', 'switch', 'socket', 'data-point'].includes(it.kind) && (it.elevation ?? 0) < 1.2)
      return others.length === 0 ? [] : join(others.map((it) => [ring(it)]))
    }
    const make = (anchor: Anchor, recipe: string, values: Record<string, Value>): Want => ({
      slot: anchor.slot,
      recipe,
      values,
      room: place.room.id,
      floor,
      level: anchor.level,
      feet: [anchor.at.x, anchor.at.y],
      turn: 0,
      facing: [anchor.facing.x, anchor.facing.y],
      inside,
      blocked: blockedFor(anchor),
      indoors: !place.outdoor,
    })
    const mine = shares.get(place.room.id) ?? []
    if (mine.length > 0) {
      const atWish = (s: WishedAt): Want => {
        if (s.beside) {
          // In front of the pair, turned to it, closing the circle.
          const f = s.beside.facing ?? [0, 1]
          const d = FIGURE_LIMITS.beside
          return { ...s.beside, slot: `${s.beside.slot}-beside`, recipe: s.recipe, values: s.values, feet: [s.beside.feet[0] + f[0] * d, s.beside.feet[1] + f[1] * d], facing: [-f[0], -f[1]], blocked: blockedFor(null) }
        }
        // A plan has no free place: every wished figure here has its anchor.
        const anchor = s.anchor!
        const faced = facedBy(plan, place, s.w.wish.facing)
        const dir = faced !== null && faced !== 'viewer' ? toward2(anchor.at, faced) : null
        return { ...make(anchor, s.recipe, s.values), ...(dir ? { facing: [dir.x, dir.y] as const } : {}) }
      }
      out.push(...roomWishSteps(seed, mine, anchors, place, false, atWish))
      continue
    }
    if (place.empty) continue
    const area = Math.abs(polygonArea(place.shape.polygon))
    const count = place.public || place.outdoor
      ? Math.round(Math.min(FIGURE_LIMITS.planMost, Math.max(1, area / FIGURE_LIMITS.planAreaEach)) * settings.density)
      : chance(seed, `room/${place.room.id}#plan`, 'here') < settings.density ? 1 : 0
    const chosen: Anchor[] = []
    for (const a of ranked(seed, anchors.filter((x) => !tooSteep(x)), place)) {
      if (chosen.length >= count) break
      if (chosen.some((c) => (c.at.x - a.at.x) ** 2 + (c.at.y - a.at.y) ** 2 < FIGURE_LIMITS.planSpacing ** 2)) continue
      chosen.push(a)
    }
    // Each figure at its own anchor, else at one left over.
    const spare = ranked(seed, anchors, place).filter((a) => !chosen.includes(a) && !tooSteep(a))
    const want = (a: Anchor): Want => {
      const own = ownFigure(seed, a, place)
      // Groups only in public rooms.
      return make(a, !place.public && people(own.recipe) > 1 ? 'figure/standing' : own.recipe, !place.public && people(own.recipe) > 1 ? {} : own.values)
    }
    for (const a of chosen) {
      const choices = [a, ...spare].map(want)
      out.push({ choices, recipe: choices[0]!.recipe })
    }
  }
  return out
}

function polygonArea(points: readonly Vec2[]): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

// ---------------------------------------------------------------------------------------------
// Paraline and perspective views

/** A paraline or perspective view's ask: the way the camera looks, the floor it cuts when it cuts one, and the scene's origin in whole micrometres. */
export interface CardAsk extends FigureDrawingAsk {
  readonly look: readonly [number, number, number]
  readonly cut?: string
  readonly origin?: Vec3
}

/**
 * The cards of a paraline or perspective view: each figure a presentation plan would place on
 * its floor, stood upright where it stands and turned to face the camera; in a tower, on the
 * ground floor and the floor the view cuts only.
 */
export function figureCards(plan: FloorPlan, ask: CardAsk): { readonly faces: readonly LineFace[]; readonly figures: readonly DrawnFigure[]; readonly said: readonly FigureSaid[] } {
  const settings = settingsOf(ask)
  if (settings === null) return { faces: [], figures: [], said: [] }
  const h = Math.sqrt(ask.look[0] * ask.look[0] + ask.look[1] * ask.look[1])
  const look = h > 0 ? { x: ask.look[0] / h, y: ask.look[1] / h } : { x: 0, y: 1 }
  const right = { x: look.y, y: -look.x }
  const toward = { x: -look.x, y: -look.y }
  const placing = new Placing({ ...ask, figures: settings }, 'above')
  const places = planPlaces(plan)
  const wishes = readWishes(plan, places, settings.wish)
  const shares = wishShares(wishes, places, places.map((p) => p.room.id))
  sayUnknown(placing, wishes)
  sayUnshown(placing, shares.unshown)
  const tower = isTower(plan)
  const floors = [...new Set(places.map((p) => p.floor))]
  const ground = groundFloor(plan)
  const steps: PlanStep[] = []
  for (const floor of floors) {
    const s = planWants(plan, floor, settings, places, shares.byRoom)
    if (tower && floor !== ground && floor !== ask.cut) {
      const n = s.filter((w) => draws(w)).reduce((sum, w) => sum + people(w.recipe), 0)
      if (n > 0) placing.drop('tower-floor', n)
      continue
    }
    steps.push(...s)
  }
  if (tooSmall(ask.scale)) {
    const n = steps.filter((w) => draws(w)).reduce((s, w) => s + people(w.recipe), 0)
    return { faces: [], figures: [], said: small(n).said }
  }
  for (const w of steps) take(placing, w)
  const { figures, said } = placing.result()
  const [ox, oy, oz] = ask.origin ?? [0, 0, 0]
  const um = (v: number, o: number): number => Math.round(v * 1e6) - o + 0
  const faces: LineFace[] = figures.flatMap((f) => {
    const from = placing.drawnFrom.get(f.part)!
    const facing = from.want.facing ?? [0, 1]
    const turn = turnFrom({ x: facing[0], y: facing[1] }, right, toward)
    const shape = buildFigure({ recipe: f.recipe, seed: settings.seed, slot: from.slot, values: from.want.values, projection: across(turn), scale: ask.scale, indoors: from.want.indoors ?? false })
    const lift = -shape.box[1]
    const [ax, ay] = from.want.feet
    // The scene's face is one outer ring and its holes: a figure in pieces, a pram and its
    // wheels, is one face a piece, all of one part.
    return ringGroups(shape.rings).map(
      (group): LineFace => ({
        part: f.part,
        kind: 'figure',
        material: null,
        phase: 'new',
        rings: group.map((ring) => ring.map(([x, y]) => [um(ax + x * right.x, ox), um(ay + x * right.y, oy), um(f.level + y + lift, oz)] as const)),
      })
    )
  })
  return { faces, figures, said }
}
