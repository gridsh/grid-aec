/**
 * ARE-131: a pool or an outbuilding test-fitted on the plot: whether it fits and where, and how
 * far it stands from each edge of the boundary and from each building, against the person's own
 * figures.
 *
 * - The thing is a rectangle, `width` across and `length` along its turn, with a `deck` of an even
 *   width all round it and a screen `cage` standing out past the deck, each a layer of its own; or
 *   a site thing already drawn, by its own outline (`outline`), which is never in its own way.
 * - It is measured from its outermost layer, or from the layer `measureFrom` names (a pool from its
 *   water's edge). Each edge's distance is the least distance, as a tape measures it, from that
 *   layer to the edge, with the two nearest points kept for the dimension; the set-back the edge
 *   takes is the one `plotBoundary` reads, so a thing's set-back is read as the building's is.
 * - Each building is measured by its footprint (`siteMeasures`: each building the plan names on its
 *   own, else the one footprint). The outermost layer standing over a building, past the boundary
 *   or over one of the site's structures or water (a pool, a pond, a bike store, a pergola) is
 *   never a fit.
 * - With no place given, places are tried on an even grid over the plot (`siteFitStep`, at most
 *   `siteFitPlaces` a turn) at each turn that lines the thing up with an edge of the boundary,
 *   along it or square to it (`siteFitTurns`, the longest edges first). Of the places that fit,
 *   the one farthest from the street edges is kept (the back of the plot), then the one with the
 *   most room to spare; when none fits, the place that comes nearest.
 * - Every figure is the person's own: Grid applies none and never says a thing is allowed. Short
 *   is more than `setbackShort` under a figure.
 *
 * Pure: a plan and an ask in, plain data out.
 */
import type { FloorPlan } from './plan'
import { plotBoundary, siteThing, type BoundaryEdge, type PlotBoundary } from './plot'
import { piecesAsRings } from './polygons'
import { siteMeasures } from './site'
import { SITE_ESTIMATE_OF } from './siteThings'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'

/** A layer of the thing: its own edge (a pool's water, a shed's walls), its deck, its screen cage. */
export type SiteFitLayerName = 'edge' | 'deck' | 'cage'

export interface SiteFitLayer {
  readonly name: SiteFitLayerName
  /** Its corners, counter-clockwise. */
  readonly ring: readonly Vec2[]
  /** Across and along its turn, m; null for a thing drawn by its own outline. */
  readonly width: number | null
  readonly length: number | null
}

export interface SiteFitAsk {
  /** Across and along its turn, m. Not read with `outline`. */
  readonly width?: number
  readonly length?: number
  /** A deck of this width all round, m. */
  readonly deck?: number
  /** A screen cage standing this far out past the deck (past the edge with no deck), m; 0 stands it on the deck's edge. */
  readonly cage?: number
  /** Where its middle stands; searched for when left out. */
  readonly at?: Vec2
  /** Its length's way, degrees counter-clockwise from the drawing's east; tried along each edge when left out. */
  readonly turn?: number
  /** A site thing already drawn, by its outline: measured where it stands. */
  readonly outline?: readonly Vec2[]
  /** Its id, so it is not in its own way. */
  readonly own?: string
  /** The person's figure for how far it stands from each building, m. */
  readonly fromHouse?: number
  /** The layer it is measured from; its outermost when left out. */
  readonly measureFrom?: SiteFitLayerName
}

/** How far the thing stands from one edge of the boundary. */
export interface SiteFitEdge {
  readonly edge: BoundaryEdge
  readonly distance: number
  /** The nearest points: on the thing, and on the edge. */
  readonly from: Vec2
  readonly to: Vec2
  /** The person's set-back the edge takes, m; null when none. */
  readonly setback: number | null
  /** How far short of it, m; null when not short or none asked. */
  readonly short: number | null
  /** How far it reaches past the edge, out of the plot, m; 0 when it does not. */
  readonly past: number
  /** Whether the tape between the nearest points runs through a building: the dimension is not drawn. */
  readonly through: boolean
}

/** How far the thing stands from one building. */
export interface SiteFitBuilding {
  /** Its id; empty for a plan that names none, and for the floors in no building. */
  readonly id: string
  readonly name: string | null
  readonly distance: number
  readonly from: Vec2
  readonly to: Vec2
  readonly asked: number | null
  readonly short: number | null
  /** Whether the thing stands over it. */
  readonly over: boolean
}

export interface SiteFitPlace {
  readonly centre: Vec2
  /** Its length's way, degrees counter-clockwise from east, 0 to under 180; null for a thing drawn by its outline. */
  readonly turn: number | null
  /** Innermost first. */
  readonly layers: readonly SiteFitLayer[]
  readonly measured: SiteFitLayerName
  readonly edges: readonly SiteFitEdge[]
  readonly buildings: readonly SiteFitBuilding[]
  /** The site's structures and water it stands over, by id. */
  readonly over: readonly string[]
  /** The least room to spare against every figure, m: under 0 when short. */
  readonly spare: number
  readonly fits: boolean
}

export interface SiteFit {
  /** The plot, when its boundary is sound; null otherwise (`problem`). */
  readonly boundary: PlotBoundary | null
  readonly problem: 'no-boundary' | 'unsound' | null
  /** Where the place came from: the call's, searched for, or as drawn. */
  readonly how: 'given' | 'searched' | 'drawn'
  /** The place kept; null with no sound boundary, or when the thing is larger than the plot at every turn. */
  readonly place: SiteFitPlace | null
  readonly fits: boolean
  /** How many places were tried. */
  readonly tried: number
  /** Whether any edge is on a street, so the back of the plot was preferred. */
  readonly streets: boolean
}

interface Seg {
  readonly a: Vec2
  readonly b: Vec2
}

const ccw = (ring: readonly Vec2[]): Vec2[] => (signedArea(ring) >= 0 ? [...ring] : [...ring].reverse())
const segs = (ring: readonly Vec2[]): Seg[] => ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length]! }))
const orient = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)

/** Whether two segments cross, touching aside. */
function crosses(s: Seg, t: Seg): boolean {
  const d1 = orient(t.a, t.b, s.a)
  const d2 = orient(t.a, t.b, s.b)
  const d3 = orient(s.a, s.b, t.a)
  const d4 = orient(s.a, s.b, t.b)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

/** The point of a segment nearest a point. */
function nearestOn(p: Vec2, s: Seg): Vec2 {
  const dx = s.b.x - s.a.x
  const dy = s.b.y - s.a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2))
  return { x: s.a.x + t * dx, y: s.a.y + t * dy }
}

interface Nearest {
  readonly d: number
  readonly from: Vec2
  readonly to: Vec2
}

/** The nearest points of two segments, the first on `s`. */
function nearestOf(s: Seg, t: Seg): Nearest {
  if (crosses(s, t)) {
    const d1 = orient(t.a, t.b, s.a)
    const d2 = orient(t.a, t.b, s.b)
    const k = d1 / (d1 - d2)
    const at = { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k }
    return { d: 0, from: at, to: at }
  }
  let best: Nearest = { d: Infinity, from: s.a, to: t.a }
  const take = (from: Vec2, to: Vec2): void => {
    const d = Math.hypot(to.x - from.x, to.y - from.y)
    if (d < best.d) best = { d, from, to }
  }
  take(s.a, nearestOn(s.a, t))
  take(s.b, nearestOn(s.b, t))
  take(nearestOn(t.a, s), t.a)
  take(nearestOn(t.b, s), t.b)
  return best
}

/** The nearest points of a ring's sides and some segments, the first on the ring. */
function nearestTo(ring: readonly Vec2[], others: readonly Seg[]): Nearest {
  let best: Nearest = { d: Infinity, from: ring[0]!, to: ring[0]! }
  for (const s of segs(ring)) for (const t of others) {
    const n = nearestOf(s, t)
    if (n.d < best.d) best = n
  }
  return best
}

/** Whether a point is inside a ring, by the crossings of a ray. */
function inRing(p: Vec2, ring: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Whether two areas share ground: a corner of one inside the other, or their sides crossing. */
function overlaps(ring: readonly Vec2[], other: { readonly outline: readonly Vec2[]; readonly holes: readonly (readonly Vec2[])[] }): boolean {
  const inOther = (p: Vec2): boolean => inRing(p, other.outline) && !other.holes.some((hole) => inRing(p, hole))
  if (ring.some(inOther)) return true
  if (other.outline.some((p) => inRing(p, ring))) return true
  const sides = segs(ring)
  return [other.outline, ...other.holes].some((r) => segs(r).some((t) => sides.some((s) => crosses(s, t))))
}

/** A rectangle round `centre`, `length` along the unit `u` and `width` across it, counter-clockwise. */
function rectangle(centre: Vec2, u: Vec2, length: number, width: number): Vec2[] {
  const v = { x: -u.y, y: u.x }
  const corner = (i: number, j: number): Vec2 => ({ x: centre.x + (u.x * i * length) / 2 + (v.x * j * width) / 2, y: centre.y + (u.y * i * length) / 2 + (v.y * j * width) / 2 })
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
}

/** The layers' sizes, innermost first. */
function layerSizes(ask: SiteFitAsk): { name: SiteFitLayerName; width: number; length: number }[] {
  const width = ask.width ?? 0
  const length = ask.length ?? 0
  const deck = ask.deck ?? 0
  const layers: { name: SiteFitLayerName; width: number; length: number }[] = [{ name: 'edge', width, length }]
  if (ask.deck !== undefined) layers.push({ name: 'deck', width: width + 2 * deck, length: length + 2 * deck })
  if (ask.cage !== undefined) layers.push({ name: 'cage', width: width + 2 * deck + 2 * ask.cage, length: length + 2 * deck + 2 * ask.cage })
  return layers
}

interface Ground {
  readonly boundary: PlotBoundary
  readonly plot: readonly Vec2[]
  readonly edges: readonly Seg[]
  readonly buildings: readonly { readonly id: string; readonly name: string | null; readonly pieces: readonly { outline: Vec2[]; holes: Vec2[][] }[]; readonly sides: readonly Seg[] }[]
  readonly obstacles: readonly { readonly id: string; readonly area: { outline: Vec2[]; holes: Vec2[][] } }[]
}

/** The thing's layers at one place. */
function layersAt(ask: SiteFitAsk, centre: Vec2, turn: number): SiteFitLayer[] {
  const u = { x: Math.cos(turn), y: Math.sin(turn) }
  return layerSizes(ask).map((l) => ({ name: l.name, ring: rectangle(centre, u, l.length, l.width), width: l.width, length: l.length }))
}

/** The thing measured at one place, with its room to spare against each figure, least first. */
function measure(ground: Ground, layers: readonly SiteFitLayer[], ask: SiteFitAsk, centre: Vec2, turn: number | null): { place: SiteFitPlace; rooms: number[] } {
  const short = tolerance('setbackShort')
  const outer = layers[layers.length - 1]!
  const named = ask.measureFrom !== undefined && layers.some((l) => l.name === ask.measureFrom) ? ask.measureFrom : outer.name
  const measured = layers.find((l) => l.name === named)!
  // How far each corner of the outermost layer lies outside the plot, given to the edge nearest it.
  const pastBy = new Map<number, number>()
  for (const p of outer.ring) {
    if (inRing(p, ground.plot)) continue
    let nearest = { edge: 0, d: Infinity }
    ground.edges.forEach((s, i) => {
      const q = nearestOn(p, s)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < nearest.d) nearest = { edge: i, d }
    })
    pastBy.set(nearest.edge, Math.max(pastBy.get(nearest.edge) ?? 0, nearest.d))
  }
  const rooms: number[] = []
  const halfDiagonal = Math.hypot(outer.width ?? 0, outer.length ?? 0) / 2 || 1
  const edges = ground.boundary.edges.map((edge, i): SiteFitEdge => {
    const near = nearestTo(measured.ring, [ground.edges[i]!])
    const past = pastBy.get(i) ?? 0
    const setback = edge.setback?.distance ?? null
    const room = (past > 0 ? -past : near.d) - (setback ?? 0)
    rooms.push(room)
    const tape = { a: near.from, b: near.to }
    const through = ground.buildings.some((b) => b.sides.some((side) => crosses(tape, side)))
    return { edge, distance: past > 0 ? 0 : near.d, from: near.from, to: near.to, setback, short: setback !== null && room < -short ? -room : null, past, through }
  })
  const buildings = ground.buildings.map((b): SiteFitBuilding => {
    const over = b.pieces.some((piece) => overlaps(outer.ring, piece))
    const near = nearestTo(measured.ring, b.sides)
    const asked = ask.fromHouse ?? null
    const room = over ? -(asked ?? 0) - halfDiagonal : near.d - (asked ?? 0)
    rooms.push(room)
    return { id: b.id, name: b.name, distance: over ? 0 : near.d, from: near.from, to: near.to, asked, short: asked !== null && room < -short ? -room : null, over }
  })
  const over = ground.obstacles.filter((o) => o.id !== ask.own && overlaps(outer.ring, o.area)).map((o) => o.id)
  if (over.length > 0) rooms.push(-halfDiagonal)
  rooms.sort((a, b) => a - b)
  const spare = rooms[0] ?? Infinity
  return { place: { centre, turn: turn === null ? null : degreesOf(turn), layers, measured: named, edges, buildings, over, spare, fits: spare >= -short }, rooms }
}

/** A turn in degrees, 0 to under 180. */
function degreesOf(turn: number): number {
  const d = (((turn * 180) / Math.PI) % 180 + 180) % 180
  return 180 - d < tolerance('sameAngle') ? 0 : d
}

/** The turns tried: along and square to each edge, the longest edges first, each once. */
function turnsOf(boundary: PlotBoundary): number[] {
  const out: number[] = []
  const most = Math.max(1, Math.round(limit('siteFitTurns')))
  const same = (a: number, b: number): boolean => {
    const d = Math.abs(a - b) % Math.PI
    return Math.min(d, Math.PI - d) < tolerance('sameAngle')
  }
  for (const edge of [...boundary.edges].sort((a, b) => b.length - a.length)) {
    const along = Math.atan2(edge.to.y - edge.from.y, edge.to.x - edge.from.x)
    for (const turn of [along, along + Math.PI / 2]) {
      const t = ((turn % Math.PI) + Math.PI) % Math.PI
      if (out.length < most && !out.some((o) => same(o, t))) out.push(t)
    }
  }
  return out.length === 0 ? [0] : out
}

/** The least distance from the outermost layer to the street edges; Infinity with none. */
function backOf(ground: Ground, ring: readonly Vec2[]): number {
  const streets = ground.boundary.edges.flatMap((e, i) => (e.street ? [ground.edges[i]!] : []))
  return streets.length === 0 ? Infinity : nearestTo(ring, streets).d
}

/** The plot, the buildings and the obstacles a thing is fitted among. */
function groundOf(plan: FloorPlan, boundary: PlotBoundary): Ground {
  const plot = ccw(boundary.points)
  const site = siteMeasures(plan)
  const named = site.buildings
  const sides = (pieces: readonly { outline: Vec2[]; holes: Vec2[][] }[]): Seg[] => pieces.flatMap((p) => [p.outline, ...p.holes].flatMap(segs))
  const buildings = named === undefined
    ? site.footprint === null ? [] : [{ id: '', name: null, pieces: piecesAsRings(site.footprint.pieces) }]
    : named.flatMap((b) => (b.footprint === null ? [] : [{ id: b.id, name: b.rest === true ? null : b.name, pieces: piecesAsRings(b.footprint.pieces) }]))
  const obstacles = (plan.site?.things ?? []).flatMap((thing) => {
    const group = SITE_ESTIMATE_OF[thing.kind]?.group
    if (group !== 'water' && group !== 'structures') return []
    const drawn = siteThing(thing)
    return (drawn?.rings ?? []).map((ring) => ({ id: thing.id, area: { outline: [...ring], holes: [] } }))
  })
  const water = (plan.site?.water ?? []).flatMap((body) => (body.points.length >= 3 ? [{ id: body.id, area: { outline: body.points.map(([x, y]) => ({ x, y })), holes: [] } }] : []))
  return { boundary, plot, edges: segs(boundary.points), buildings: buildings.map((b) => ({ ...b, sides: sides(b.pieces) })), obstacles: [...obstacles, ...water] }
}

interface Scored {
  readonly fits: boolean
  readonly back: number
  readonly rooms: readonly number[]
}

/**
 * Whether `a` is the better place: a fit first, then the farther from the street, then the more
 * room to spare: the least room first, and on a tie the next least, so a place hard against the
 * rear set-back is kept with the most room to each side.
 */
function better(a: Scored, b: Scored | null): boolean {
  if (b === null) return true
  if (a.fits !== b.fits) return a.fits
  const near = tolerance('setbackShort')
  if (a.fits && Number.isFinite(a.back) && Math.abs(a.back - b.back) > near) return a.back > b.back
  for (let k = 0; k < Math.min(a.rooms.length, b.rooms.length); k++) {
    const [x, y] = [a.rooms[k]!, b.rooms[k]!]
    if (x === y || Math.abs(x - y) <= near) continue
    return x > y
  }
  return false
}

/** A pool or an outbuilding fitted on the plot, or measured where it is asked to stand or stands. */
export function siteFit(plan: FloorPlan, ask: SiteFitAsk): SiteFit {
  const boundary = plotBoundary(plan)
  const how = ask.outline !== undefined ? 'drawn' : ask.at !== undefined ? 'given' : 'searched'
  const empty = { how, place: null, fits: false, tried: 0, streets: false } as const
  if (boundary === null) return { boundary: null, problem: 'no-boundary', ...empty }
  if (boundary.problem !== null) return { boundary: null, problem: 'unsound', ...empty }
  const ground = groundOf(plan, boundary)
  const streets = boundary.edges.some((e) => e.street)
  if (ask.outline !== undefined) {
    const ring = ccw(ask.outline)
    const centre = ring.reduce((s, p) => ({ x: s.x + p.x / ring.length, y: s.y + p.y / ring.length }), { x: 0, y: 0 })
    const { place } = measure(ground, [{ name: 'edge', ring, width: null, length: null }], ask, centre, null)
    return { boundary, problem: null, how, place, fits: place.fits, tried: 1, streets }
  }
  const turns = ask.turn !== undefined ? [(ask.turn * Math.PI) / 180] : turnsOf(boundary)
  const outer = layerSizes(ask).at(-1)!
  let best: (Scored & { centre: Vec2; turn: number }) | null = null
  let tried = 0
  for (const turn of turns) {
    const u = { x: Math.cos(turn), y: Math.sin(turn) }
    const v = { x: -u.y, y: u.x }
    const centres: Vec2[] = []
    if (ask.at !== undefined) centres.push(ask.at)
    else {
      const along = ground.plot.map((p) => p.x * u.x + p.y * u.y)
      const across = ground.plot.map((p) => p.x * v.x + p.y * v.y)
      const [u0, u1] = [Math.min(...along) + outer.length / 2, Math.max(...along) - outer.length / 2]
      const [v0, v1] = [Math.min(...across) + outer.width / 2, Math.max(...across) - outer.width / 2]
      if (u1 < u0 || v1 < v0) {
        // Larger than the plot this way: tried once at its middle, so the nearest place is said.
        centres.push({ x: u.x * (u0 + u1) / 2 + v.x * (v0 + v1) / 2, y: u.y * (u0 + u1) / 2 + v.y * (v0 + v1) / 2 })
      } else {
        const step = Math.max(limit('siteFitStep'), Math.sqrt(((u1 - u0) * (v1 - v0)) / Math.max(1, limit('siteFitPlaces'))))
        const nu = Math.floor((u1 - u0) / step + tolerance('noLength'))
        const nv = Math.floor((v1 - v0) / step + tolerance('noLength'))
        // Centred in the plot's width each way, so the places run evenly between its sides.
        const su = u0 + ((u1 - u0) - nu * step) / 2
        const sv = v0 + ((v1 - v0) - nv * step) / 2
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
          const a = su + i * step
          const b = sv + j * step
          centres.push({ x: u.x * a + v.x * b, y: u.y * a + v.y * b })
        }
      }
    }
    for (const centre of centres) {
      tried++
      const layers = layersAt(ask, centre, turn)
      const { place, rooms } = measure(ground, layers, ask, centre, turn)
      const scored = { fits: place.fits, back: backOf(ground, layers.at(-1)!.ring), rooms, centre, turn }
      if (better(scored, best)) best = scored
    }
  }
  const place = best === null ? null : measure(ground, layersAt(ask, best.centre, best.turn), ask, best.centre, best.turn).place
  return { boundary, problem: null, how, place, fits: place?.fits ?? false, tried, streets }
}
