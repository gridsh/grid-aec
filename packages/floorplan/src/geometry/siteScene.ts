/**
 * CNT-60: the site in 3D, for the 3D views and the GLB.
 *
 * The site's things (BRF-3, C13) and the shapes drawn round the plan for context (CNT-6, C23) as
 * plain upright blocks: an outline on plan, counter-clockwise, solid from its `bottom` to its
 * `top`, in the floors' own datum (metres from the ground floor's floor level, as
 * `floorElevations` places the storeys). Each block keeps the id of the thing it draws and its
 * kind, which the viewer colours and the GLB names and gives a material.
 *
 * Everything stands on the ground at its middle: the site's level (`site.ground`, else 0), or on a
 * slope the ground there (`groundSurface`, CNT-49). MOD-2: on a slope a line drawn with a height (a
 * hedge, a kerb, a road) and a surface laid on the ground (a lawn, planting, paving, a courtyard, a car
 * park) are cut into pieces `siteDrawnStep` long, each standing on the ground at its own middle; a
 * deck, a pergola, a bike store and steps with no levels, which stand up from the ground, stay level.
 *
 * - A neighbour (a context shape) rises its `height` from the ground, or from the floor it names
 *   when that floor is above the ground floor, so a platform up a floor is drawn up there. One with
 *   no height is drawn as its footprint, `siteLift` thick.
 * - A fence and a gate are thin plates along their line (`fenceDrawnThickness`), their height, else
 *   `fenceDrawnHeight`.
 * - A path is a strip its width wide along its middle line, and paving its shape, each `siteLift`
 *   thick on the ground. VEW-93: paving is open over a pool, a pond or a lake inside it, so the
 *   water shows (a block's `holes`).
 * - A pool is its water, sunk into the ground: from `poolDrawnDepth` below the ground to
 *   `poolWaterBelowEdge` below it. The ground is cut away over it (`sceneGround`).
 * - VEW-91: a pond or lake (`site.water`) is its water, its shoreline from its bottom (else
 *   `waterDrawnDepth` below its level) up to its normal water level, in the site's datum; the
 *   ground is cut away over its shoreline too.
 * - A tree is a trunk (`treeDrawnTrunk` across) up to its crown, and a crown its canopy across
 *   (else `treeDrawnCanopy`) from `treeCrownBase` of its height (else `treeDrawnHeight`) to its top,
 *   traced with `canopySides` sides, as its shadow is (CNT-58).
 * - MOD-2: every other kind is drawn as what it is, by the row of `SITE_THING_PARTS` it has: a
 *   hedge a box with its top rounded in tiers (`hedgeDrawnHeight`, `hedgeDrawnWidth`); a lawn a surface cut
 *   round every path, paving, planting and water it meets, never overlapped; planting a bed of soil
 *   (`plantingDrawnHeight`) and the area plants are scattered over (`SiteScene.scatter`); a deck
 *   its boards on an underside; steps a block for each riser; a pergola posts, beams and slats; a
 *   road, a street and a lane their surface, a kerb down each side and a dashed centre line; a
 *   marking its paint; a parking area its surface and the lines between its bays; a bike store its
 *   hoops under a roof; a retaining wall a wall between the two ground levels it holds; a kerb and
 *   edging their own sections; a light a post and a lamp; an assembly point a post and a sign. A
 *   kind of `other` is drawn by its shape: an area as paving, nothing else.
 *
 * Drawn only: no block is a wall, a room or a part of a building, and none is in a measure. Pure,
 * and never throws: a thing that cannot be drawn is left out.
 */

import type { Geom } from 'polygon-clipping'
import type { ContextShape, SiteThing, SiteThingKind } from '../types/floorplan'
import type { BuildingElevations } from './elevations'
import { floorElevations } from './elevations'
import type { FloorPlan } from './plan'
import { groundLevel } from './ground'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { cutOutline, inRing, piecesAsRings, ringOf } from './polygons'

/** The kinds of block the site is drawn with. */
export const SITE_BLOCK_KINDS = [
  'neighbour', 'fence', 'gate', 'path', 'paving', 'water', 'trunk', 'crown', 'pond',
  // MOD-2: the kinds that were drawn as another's.
  'hedge', 'lawn', 'planting', 'courtyard', 'deck', 'steps', 'pergola', 'road', 'street', 'lane', 'marking', 'parking', 'bay',
  'bike-store', 'retaining-wall', 'kerb', 'edging', 'light', 'lamp', 'assembly-point'
] as const
export type SiteBlockKind = (typeof SITE_BLOCK_KINDS)[number]

/**
 * MOD-2: the row of every kind of site thing: the kinds of block it is drawn with, the first its
 * own. A road is its surface, the kerb down each side of it and its centre line; a pool is
 * `water` and a pond `pond`; a thing of `other` is drawn by its shape, as paving.
 */
export const SITE_THING_PARTS: Readonly<Record<SiteThingKind, readonly SiteBlockKind[]>> = {
  fence: ['fence'],
  gate: ['gate'],
  path: ['path'],
  paving: ['paving'],
  tree: ['trunk', 'crown'],
  pool: ['water'],
  parking: ['parking', 'bay'],
  'bike-store': ['bike-store'],
  lawn: ['lawn'],
  courtyard: ['courtyard'],
  planting: ['planting'],
  deck: ['deck'],
  steps: ['steps'],
  pergola: ['pergola'],
  pond: ['pond'],
  road: ['road', 'kerb', 'marking'],
  street: ['street', 'kerb', 'marking'],
  lane: ['lane', 'kerb', 'marking'],
  hedge: ['hedge'],
  kerb: ['kerb'],
  edging: ['edging'],
  'retaining-wall': ['retaining-wall'],
  light: ['light', 'lamp'],
  'assembly-point': ['assembly-point'],
  other: ['paving'],
  marking: ['marking']
}

/** One upright block of the site: its outline counter-clockwise, solid from `bottom` to `top`. */
export interface SiteBlock {
  /** The id of the thing or context shape it draws. */
  readonly id: string
  readonly kind: SiteBlockKind
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
  /** VEW-93: where a paved area is open over a pool or a pond inside it, clockwise. Absent when none. */
  readonly holes?: readonly (readonly Vec2[])[]
}

/** MOD-2: the ground a planting bed's plants are scattered over: its outline, open where it is cut away, at the top of its soil. */
export interface SiteScatter {
  /** The id of the planting. */
  readonly id: string
  readonly kind: 'planting'
  readonly outline: readonly Vec2[]
  readonly holes?: readonly (readonly Vec2[])[]
  /** Where the plants stand: the top of the bed, in the floors' own datum. */
  readonly level: number
}

export interface SiteScene {
  /** The site's blocks: the neighbours first, in the plan's order, then the site's things in theirs. */
  readonly blocks: readonly SiteBlock[]
  /** MOD-2: the areas plants are scattered over, one for each piece of planting, in the plan's order. */
  readonly scatter: readonly SiteScatter[]
}

type Pair = readonly [number, number]

/** A hedge's tiers, from its foot up: how far up each reaches as a share of its height, and how wide it is as a share of its width. A rounded top, in upright steps. */
const HEDGE_TIERS: readonly (readonly [number, number])[] = [[0.7, 1], [0.88, 0.88], [1, 0.65]]

/** The kinds a lawn and planting are cut round: laid on the ground as a strip along their line, or as an area. */
const LAID_STRIPS: ReadonlySet<SiteThingKind> = new Set(['path', 'road', 'street', 'lane'])
const LAID_AREAS: ReadonlySet<SiteThingKind> = new Set(['paving', 'courtyard', 'deck', 'parking', 'steps', 'bike-store', 'other'])

/** A ring as points, counter-clockwise, its closing point (the first again) left out. */
function ccw(points: readonly Pair[]): Vec2[] {
  const first = points[0]
  const last = points.at(-1)
  const open = points.length > 1 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points
  const ring = open.map(([x, y]) => ({ x, y }))
  return signedArea(ring) < 0 ? ring.reverse() : ring
}

/** The middle of the box round some points. */
function middle(points: readonly Pair[]): Vec2 {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

/** A line as one counter-clockwise rectangle per piece, `half` each side of it. */
function strips(points: readonly Pair[], half: number): Vec2[][] {
  const out: Vec2[][] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i]!
    const [bx, by] = points[i + 1]!
    const length = Math.hypot(bx - ax, by - ay)
    if (!(length > 0)) continue
    const n = { x: (-(by - ay) / length) * half, y: ((bx - ax) / length) * half }
    out.push(ccw([
      [ax - n.x, ay - n.y],
      [bx - n.x, by - n.y],
      [bx + n.x, by + n.y],
      [ax + n.x, ay + n.y]
    ]))
  }
  return out
}

/** A disc, counter-clockwise, traced with `canopySides` sides. */
function disc(at: Pair, radius: number): Vec2[] {
  const sides = Math.max(3, Math.round(limit('canopySides')))
  return Array.from({ length: sides }, (_, i) => {
    const a = (2 * Math.PI * i) / sides
    return { x: at[0] + radius * Math.cos(a), y: at[1] + radius * Math.sin(a) }
  })
}

/** A rectangle round a point, `across` wide along x and `deep` along y, counter-clockwise. */
function box(at: Pair, across: number, deep: number): Vec2[] {
  const [hx, hy] = [across / 2, deep / 2]
  return [{ x: at[0] - hx, y: at[1] - hy }, { x: at[0] + hx, y: at[1] - hy }, { x: at[0] + hx, y: at[1] + hy }, { x: at[0] - hx, y: at[1] + hy }]
}

/** A rectangle round a point, `across` along a direction and `deep` across it, counter-clockwise. */
function turned(at: Pair, across: number, deep: number, along: Vec2): Vec2[] {
  const out = (u: number, v: number): Vec2 => ({ x: at[0] + u * along.x - v * along.y, y: at[1] + u * along.y + v * along.x })
  const [hu, hv] = [across / 2, deep / 2]
  return [out(-hu, -hv), out(hu, -hv), out(hu, hv), out(-hu, hv)]
}

/** The length of a line. */
const lengthOf = (points: readonly Pair[]): number => points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1])), 0)

/** The part of a line from one distance along it to another. */
function slice(points: readonly Pair[], from: number, to: number): Pair[] {
  const out: Pair[] = []
  let at = 0
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i]!
    const [bx, by] = points[i + 1]!
    const length = Math.hypot(bx - ax, by - ay)
    if (!(length > 0)) continue
    const [lo, hi] = [Math.max(from, at), Math.min(to, at + length)]
    if (hi > lo) {
      const point = (d: number): Pair => [ax + ((bx - ax) * (d - at)) / length, ay + ((by - ay) * (d - at)) / length]
      if (out.length === 0) out.push(point(lo))
      out.push(point(hi))
    }
    at += length
  }
  return out
}

/** A line's pieces, each no longer than `step` when there is one: each stands on the ground at its own middle. */
function pieces(points: readonly Pair[], step: number | null): (readonly [Pair, Pair])[] {
  const out: (readonly [Pair, Pair])[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (!(length > 0)) continue
    const count = step === null || !(step > 0) ? 1 : Math.max(1, Math.ceil(length / step))
    const at = (k: number): Pair => [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]
    for (let k = 0; k < count; k++) out.push([at(k), at(k + 1)])
  }
  return out
}

/** A line as dashes `dash` long with a gap of as much, each a strip `half` each side of it. */
function dashed(points: readonly Pair[], dash: number, half: number): Vec2[][] {
  const out: Vec2[][] = []
  const length = lengthOf(points)
  if (!(dash > 0)) return out
  for (let start = 0; start < length; start += 2 * dash) out.push(...strips(slice(points, start, Math.min(start + dash, length)), half))
  return out
}

/** The direction of a ring's longest edge, a unit vector. */
function longAxis(ring: readonly Vec2[]): Vec2 {
  let axis: Vec2 = { x: 1, y: 0 }
  let longest = 0
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    const length = Math.hypot(q.x - p.x, q.y - p.y)
    if (length > longest) {
      longest = length
      axis = { x: (q.x - p.x) / length, y: (q.y - p.y) / length }
    }
  })
  return axis
}

/** How far a ring reaches along a direction, from its nearest point to its farthest. */
function reach(ring: readonly Vec2[], along: Vec2): number {
  const at = ring.map((p) => p.x * along.x + p.y * along.y)
  return Math.max(...at) - Math.min(...at)
}

/**
 * Where things `size` wide fit across `span`, `pitch` apart, the first at 0: their offsets. Past
 * `most` they are spread over the span, so a very large thing is not drawn with thousands of them.
 */
function spaced(span: number, size: number, pitch: number, most: number): number[] {
  const fit = Math.floor((span - size) / pitch) + 1
  if (!(fit > 0)) return []
  const count = Math.min(fit, Math.max(1, Math.round(most)))
  const apart = count < fit && count > 1 ? (span - size) / (count - 1) : pitch
  return Array.from({ length: count }, (_, k) => k * apart)
}

/**
 * Bands across a ring: each `width` wide along `across`, its first offset measured from the ring's
 * nearest point in that direction, running the ring's whole length the other way, cut to the ring.
 */
function bands(ring: readonly Vec2[], across: Vec2, offsets: readonly number[], width: number): Vec2[][] {
  const along = { x: -across.y, y: across.x }
  const s = ring.map((p) => p.x * across.x + p.y * across.y)
  const t = ring.map((p) => p.x * along.x + p.y * along.y)
  const [s0, t0, t1] = [Math.min(...s), Math.min(...t) - 1, Math.max(...t) + 1]
  const at = (u: number, v: number): [number, number] => [u * across.x + v * along.x, u * across.y + v * along.y]
  const out: Vec2[][] = []
  for (const offset of offsets) {
    const band: [number, number][] = [at(s0 + offset, t0), at(s0 + offset + width, t0), at(s0 + offset + width, t1), at(s0 + offset, t1)]
    const cut = cutOutline('intersection', [band], [[ringOf(ring)]])
    if (cut === null) continue
    for (const piece of piecesAsRings(cut)) out.push(ccw(piece.outline.map((p): Pair => [p.x, p.y])))
  }
  return out
}

/** A piece of ground cut into square tiles of about `step` across, each cut to the piece, holes kept. At most `siteSlatsMost` of them. */
function tilesOf(piece: { outline: Vec2[]; holes: Vec2[][] }, step: number): { outline: Vec2[]; holes: Vec2[][] }[] {
  const xs = piece.outline.map((p) => p.x)
  const ys = piece.outline.map((p) => p.y)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const cap = Math.max(1, Math.ceil(Math.sqrt(limit('siteSlatsMost'))))
  const nx = Math.min(cap, Math.max(1, Math.ceil((Math.max(...xs) - x0) / step)))
  const ny = Math.min(cap, Math.max(1, Math.ceil((Math.max(...ys) - y0) / step)))
  if (nx * ny === 1) return [piece]
  const [wx, wy] = [(Math.max(...xs) - x0) / nx, (Math.max(...ys) - y0) / ny]
  const shape: Geom = [ringOf(piece.outline), ...piece.holes.map((h) => ringOf(h))]
  const out: { outline: Vec2[]; holes: Vec2[][] }[] = []
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const cell: [number, number][] = [[x0 + i * wx, y0 + j * wy], [x0 + (i + 1) * wx, y0 + j * wy], [x0 + (i + 1) * wx, y0 + (j + 1) * wy], [x0 + i * wx, y0 + (j + 1) * wy]]
      const cut = cutOutline('intersection', [cell], [shape])
      if (cut === null) continue
      for (const part of piecesAsRings(cut)) out.push({ outline: ccw(part.outline.map((p): Pair => [p.x, p.y])), holes: part.holes })
    }
  }
  return out
}

const usable = (ring: readonly Vec2[]): boolean => ring.length >= 3 && ring.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) && Math.abs(signedArea(ring)) > 0

/** The site's blocks for the 3D views and the GLB. */
export function siteScene(plan: FloorPlan, elevations: BuildingElevations = floorElevations(plan)): SiteScene {
  let groundAt: (p: Vec2) => number = () => 0
  let groundFloors: ReadonlySet<string> = new Set()
  let sloped = false
  try {
    const ground = groundLevel(plan, elevations)
    const surface = ground.surface
    groundAt = surface === null ? () => ground.level : (p) => surface.at(p)
    groundFloors = new Set(ground.groundFloors.map((f) => f.id))
    sloped = surface !== null
  } catch {
    // The ground at 0, as with none stated.
  }
  // MOD-2: on a slope a line is drawn in pieces, each on the ground at its own middle.
  const step = sloped ? limit('siteDrawnStep') : null
  const groundOf = (a: Pair, b: Pair): number => groundAt({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 })

  const blocks: SiteBlock[] = []
  const scatter: SiteScatter[] = []
  const push = (id: string, kind: SiteBlockKind, outline: readonly Vec2[], bottom: number, top: number, holes: readonly (readonly Vec2[])[] = []): void => {
    if (usable(outline) && Number.isFinite(bottom) && Number.isFinite(top) && top > bottom) blocks.push({ id, kind, outline, bottom, top, ...(holes.length === 0 ? {} : { holes }) })
  }

  // What lies on the ground, which a lawn and planting are cut round: VEW-93's water, and MOD-2's
  // paths, paving and the rest, and for a lawn the planting beds in it.
  const things = plan.site?.things ?? []
  const waters: Geom[] = poolOutlines(plan).map((ring) => [ringOf(ring)])
  const area = (thing: SiteThing): Geom[] => ((thing.points?.length ?? 0) >= 3 ? [[ringOf(ccw(thing.points!))]] : [])
  const laid: Geom[] = things.flatMap((thing): Geom[] => {
    const walked = thing.kind === 'steps' && thing.width !== undefined
    if (LAID_STRIPS.has(thing.kind) || walked) return thing.width === undefined ? [] : strips(thing.points ?? [], thing.width / 2).map((ring): Geom => [ringOf(ring)])
    return LAID_AREAS.has(thing.kind) ? area(thing) : []
  })
  const beds: Geom[] = things.filter((thing) => thing.kind === 'planting').flatMap(area)

  /**
   * A surface laid on the ground, `rise` thick, cut round `cutters`: its pieces, each its outline and
   * the holes in it. Where nothing cuts it, as stated, point for point. On a slope it is cut into tiles
   * `siteDrawnStep` across, each on the ground at its own middle.
   */
  const cover = (id: string, kind: SiteBlockKind, outline: Vec2[], cutters: readonly Geom[], rise: number): { outline: Vec2[]; holes: Vec2[][]; ground: number }[] => {
    const cut = cutters.length === 0 ? null : cutOutline('difference', [ringOf(outline)], cutters)
    const cutPieces = cut === null ? [] : piecesAsRings(cut)
    const whole = cut === null || (cutPieces.length === 1 && cutPieces[0]!.holes.length === 0 && Math.abs(Math.abs(signedArea(cutPieces[0]!.outline)) - Math.abs(signedArea(outline))) < tolerance('areaReported'))
    const own = whole ? [{ outline, holes: [] as Vec2[][] }] : cutPieces.map((piece) => ({ outline: ccw(piece.outline.map((p): Pair => [p.x, p.y])), holes: piece.holes }))
    const out: { outline: Vec2[]; holes: Vec2[][]; ground: number }[] = []
    for (const piece of own) {
      const tiles = step === null ? [piece] : tilesOf(piece, step)
      for (const tile of tiles) {
        const ground = groundAt(middle(tile.outline.map((p): Pair => [p.x, p.y])))
        push(id, kind, tile.outline, ground, ground + rise, tile.holes)
        out.push({ ...tile, ground })
      }
    }
    return out
  }

  function neighbour(shape: ContextShape): void {
    const outline = ccw(shape.points)
    const floor = shape.floor
    const up = floor !== undefined && !groundFloors.has(floor) ? elevations.floors.get(floor) : undefined
    // A floor below the ground floor stands it on the ground too: a neighbour is never buried.
    const ground = groundAt(middle(shape.points))
    const bottom = up !== undefined && up.floorLevel > ground ? up.floorLevel : ground
    push(shape.id, 'neighbour', outline, bottom, bottom + (shape.height ?? tolerance('siteLift')))
  }

  /** A line stood up as plates at its middle's ground: a fence, a gate. */
  const plated = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind): void => {
    if (points.length < 2) return
    const ground = groundAt(middle(points))
    const height = thing.height ?? limit('fenceDrawnHeight')
    for (const strip of strips(points, (thing.width ?? limit('fenceDrawnThickness')) / 2)) push(thing.id, kind, strip, ground, ground + height)
  }

  /** A strip its `width` wide along its line, `siteLift` thick on the ground at its middle: a path. */
  const laidStrip = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind): void => {
    if (points.length < 2 || thing.width === undefined) return
    const ground = groundAt(middle(points))
    for (const strip of strips(points, thing.width / 2)) push(thing.id, kind, strip, ground, ground + tolerance('siteLift'))
  }

  /** A line stood up as bars `width` across and `height` high, each piece on the ground at its own middle. */
  const barred = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind, width: number, height: number): void => {
    for (const [a, b] of pieces(points, step)) {
      const ground = groundOf(a, b)
      for (const strip of strips([a, b], width / 2)) push(thing.id, kind, strip, ground, ground + height)
    }
  }

  /** A road, a street or a lane: its surface, a kerb down each side and a dashed centre line. */
  const roadway = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind): void => {
    const width = thing.width
    if (points.length < 2 || width === undefined) return
    const kerb = limit('kerbDrawnWidth')
    for (const [a, b] of pieces(points, step)) {
      const ground = groundOf(a, b)
      for (const strip of strips([a, b], width / 2)) push(thing.id, kind, strip, ground, ground + tolerance('siteLift'))
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (const side of [-1, 1]) {
        const out = (side * (width + kerb)) / 2
        const [nx, ny] = [(-(b[1] - a[1]) / length) * out, ((b[0] - a[0]) / length) * out]
        for (const strip of strips([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]], kerb / 2)) push(thing.id, 'kerb', strip, ground, ground + limit('kerbDrawnHeight'))
      }
    }
    // A lane driven one way has no centre line.
    if (thing.kind === 'lane' && thing.direction === 'one-way') return
    for (const dash of dashed(points, limit('markingDashLength'), limit('markingDrawnWidth') / 2)) {
      const ground = groundAt(middle(dash.map((p): Pair => [p.x, p.y])))
      push(thing.id, 'marking', dash, ground, ground + 2 * tolerance('siteLift'))
    }
  }

  /** Where a canopy's posts stand: at each corner of its outline and between them, no span longer than `pergolaSpan`. */
  const postsOf = (ring: readonly Vec2[]): Pair[] =>
    ring.flatMap((p, i): Pair[] => {
      const q = ring[(i + 1) % ring.length]!
      const spans = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / limit('pergolaSpan')))
      return Array.from({ length: spans }, (_, k): Pair => [p.x + ((q.x - p.x) * k) / spans, p.y + ((q.y - p.y) * k) / spans])
    })

  /** A canopy's posts, `pergolaPost` square and turned with its outline, up to `high` from the ground. */
  const posted = (thing: SiteThing, ring: readonly Vec2[], kind: SiteBlockKind, ground: number, high: number): void => {
    const along = longAxis(ring)
    for (const at of postsOf(ring)) push(thing.id, kind, turned(at, limit('pergolaPost'), limit('pergolaPost'), along), ground, ground + high)
  }

  /** A surface `siteLift` thick on the ground, cut round `cutters`: paving, a lawn, a courtyard. */
  const laidArea = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind, cutters: readonly Geom[]): void => {
    if (points.length >= 3) cover(thing.id, kind, ccw(points), cutters, tolerance('siteLift'))
  }

  /** A thing's ring and the ground at its middle, when it has three points or more. */
  const outlined = (points: readonly Pair[]): { ring: Vec2[]; ground: number } | null => (points.length < 3 ? null : { ring: ccw(points), ground: groundAt(middle(points)) })

  /** A pool or a pond: its water, sunk into the ground. */
  const water = (thing: SiteThing, points: readonly Pair[], kind: SiteBlockKind): void => {
    if (points.length < 2) return
    const ground = groundAt(middle(points))
    push(thing.id, kind, ccw(points), ground - limit('poolDrawnDepth'), ground - limit('poolWaterBelowEdge'))
  }

  const rows: Readonly<Record<SiteThingKind, (thing: SiteThing, points: readonly Pair[]) => void>> = {
    fence: (thing, points) => plated(thing, points, 'fence'),
    gate: (thing, points) => plated(thing, points, 'gate'),
    path: (thing, points) => laidStrip(thing, points, 'path'),
    paving: (thing, points) => laidArea(thing, points, 'paving', waters),
    tree: (thing) => {
      if (thing.at === undefined) return
      const ground = groundAt({ x: thing.at[0], y: thing.at[1] })
      const height = thing.height ?? limit('treeDrawnHeight')
      const crown = ground + height * tolerance('treeCrownBase')
      push(thing.id, 'trunk', disc(thing.at, limit('treeDrawnTrunk') / 2), ground, crown)
      push(thing.id, 'crown', disc(thing.at, (thing.canopy ?? limit('treeDrawnCanopy')) / 2), crown, ground + height)
    },
    pool: (thing, points) => water(thing, points, 'water'),
    pond: (thing, points) => water(thing, points, 'pond'),
    parking: (thing, points) => {
      const own = outlined(points)
      if (own === null) return
      cover(thing.id, 'parking', own.ring, [], tolerance('siteLift'))
      // The lines between its bays: one more than there are bays, across its long way.
      const long = longAxis(own.ring)
      const span = reach(own.ring, long)
      const bays = Math.min(thing.bays ?? Math.max(1, Math.floor(span / limit('parkingBayWidth'))), Math.round(limit('siteSlatsMost')))
      if (!(bays >= 1)) return
      const line = limit('bayLineDrawn')
      const offsets = Array.from({ length: bays + 1 }, (_, k) => Math.min(Math.max((k * span) / bays - line / 2, 0), span - line))
      for (const band of bands(own.ring, long, offsets, line)) {
        const ground = groundAt(middle(band.map((p): Pair => [p.x, p.y])))
        push(thing.id, 'bay', band, ground, ground + 2 * tolerance('siteLift'))
      }
    },
    'bike-store': (thing, points) => {
      const own = outlined(points)
      if (own === null) return
      const member = limit('pergolaPost')
      const roof = thing.height ?? limit('bikeRoofHeight')
      push(thing.id, 'bike-store', own.ring, own.ground + roof - member, own.ground + roof)
      posted(thing, own.ring, 'bike-store', own.ground, roof - member)
      // Hoops along the middle of its long way, each two posts and a bar over them.
      const long = longAxis(own.ring)
      const across = { x: -long.y, y: long.x }
      const us = own.ring.map((p) => p.x * long.x + p.y * long.y)
      const vs = own.ring.map((p) => p.x * across.x + p.y * across.y)
      const middleV = (Math.min(...vs) + Math.max(...vs)) / 2
      const pitch = limit('bikeHoopPitch')
      const half = limit('bikeHoopSpan') / 2
      const hoop = Math.min(limit('bikeHoopHeight'), roof - member)
      const count = Math.min(Math.floor((Math.max(...us) - Math.min(...us)) / pitch), Math.round(limit('siteSlatsMost')))
      const ringPairs = ringOf(own.ring)
      for (let k = 0; k < count; k++) {
        const u = Math.min(...us) + (k + 0.5) * pitch
        const at = (v: number): Pair => [u * long.x + v * across.x, u * long.y + v * across.y]
        const [a, b] = [at(middleV - half), at(middleV + half)]
        if (!inRing({ x: a[0], y: a[1] }, ringPairs) || !inRing({ x: b[0], y: b[1] }, ringPairs)) continue
        for (const post of [a, b]) push(thing.id, 'bike-store', turned(post, member, member, long), own.ground, own.ground + hoop - member)
        for (const bar of strips([a, b], member / 2)) push(thing.id, 'bike-store', bar, own.ground + hoop - member, own.ground + hoop)
      }
    },
    lawn: (thing, points) => laidArea(thing, points, 'lawn', [...waters, ...laid, ...beds]),
    courtyard: (thing, points) => laidArea(thing, points, 'courtyard', waters),
    planting: (thing, points) => {
      if (points.length < 3) return
      for (const piece of cover(thing.id, 'planting', ccw(points), [...waters, ...laid], limit('plantingDrawnHeight'))) {
        scatter.push({ id: thing.id, kind: 'planting', outline: piece.outline, ...(piece.holes.length === 0 ? {} : { holes: piece.holes }), level: piece.ground + limit('plantingDrawnHeight') })
      }
    },
    deck: (thing, points) => {
      const own = outlined(points)
      if (own === null) return
      const [raised, thick, board] = [thing.height ?? limit('deckDrawnHeight'), limit('deckBoardThickness'), limit('deckBoard')]
      // Boards run the deck's long way, a gap between each, on an underside.
      const long = longAxis(own.ring)
      const across = { x: -long.y, y: long.x }
      push(thing.id, 'deck', own.ring, own.ground, own.ground + raised - thick)
      for (const plank of bands(own.ring, across, spaced(reach(own.ring, across), board, board + limit('deckBoardGap'), limit('siteSlatsMost')), board)) push(thing.id, 'deck', plank, own.ground + raised - thick, own.ground + raised)
    },
    steps: (thing, points) => {
      const walked = thing.width !== undefined && points.length >= 2
      if (!walked && points.length < 3) return
      // The levels the steps join: those stated, else a riser each from the ground at the middle.
      const joined = thing.levels === undefined ? 0 : thing.levels[1] - thing.levels[0]
      const stated = thing.levels !== undefined && Math.abs(joined) > 0
      const count = Math.max(1, Math.round(thing.risers ?? (stated ? Math.ceil(Math.abs(joined) / limit('deckRiser')) : limit('stepRisersDrawn'))))
      const from = stated ? thing.levels![0] : groundAt(middle(points))
      const rise = stated ? joined : count * limit('deckRiser')
      // Each block stands from a riser under the lowest tread, so none is buried to nothing.
      const foot = Math.min(from, from + rise) - Math.abs(rise) / count
      const ring = walked ? [] : ccw(points)
      const long = longAxis(ring)
      const tread = walked ? 0 : reach(ring, long) / count
      const run = lengthOf(points)
      for (let i = 0; i < count; i++) {
        const top = from + ((i + 1) * rise) / count
        const parts = walked ? strips(slice(points, (i * run) / count, ((i + 1) * run) / count), thing.width! / 2) : bands(ring, long, [i * tread], tread)
        for (const part of parts) push(thing.id, 'steps', part, foot, top)
      }
    },
    pergola: (thing, points) => {
      const own = outlined(points)
      if (own === null) return
      // Posts under beams along its edges and slats over them, the beams and slats each as deep as a post is wide, as an item pergola is.
      const post = limit('pergolaPost')
      const high = thing.height ?? limit('pergolaDrawnHeight')
      const deep = Math.min(post, high / 4)
      posted(thing, own.ring, 'pergola', own.ground, high - 2 * deep)
      own.ring.forEach((p, i) => {
        const q = own.ring[(i + 1) % own.ring.length]!
        for (const strip of strips([[p.x, p.y], [q.x, q.y]], post / 2)) push(thing.id, 'pergola', strip, own.ground + high - 2 * deep, own.ground + high - deep)
      })
      const long = longAxis(own.ring)
      const slat = post / 3
      for (const band of bands(own.ring, long, spaced(reach(own.ring, long), slat, limit('pergolaSlats'), limit('siteSlatsMost')), slat)) push(thing.id, 'pergola', band, own.ground + high - deep, own.ground + high)
    },
    road: (thing, points) => roadway(thing, points, 'road'),
    street: (thing, points) => roadway(thing, points, 'street'),
    lane: (thing, points) => roadway(thing, points, 'lane'),
    hedge: (thing, points) => {
      // A box of its own height, its top rounded in tiers each narrower than the one under it.
      const height = thing.height ?? limit('hedgeDrawnHeight')
      const width = thing.width ?? limit('hedgeDrawnWidth')
      for (const [a, b] of pieces(points, step)) {
        const ground = groundOf(a, b)
        let from = 0
        for (const [reachUp, across] of HEDGE_TIERS) {
          for (const strip of strips([a, b], (width * across) / 2)) push(thing.id, 'hedge', strip, ground + height * from, ground + height * reachUp)
          from = reachUp
        }
      }
    },
    kerb: (thing, points) => barred(thing, points, 'kerb', thing.width ?? limit('kerbDrawnWidth'), thing.height ?? limit('kerbDrawnHeight')),
    edging: (thing, points) => barred(thing, points, 'edging', thing.width ?? limit('edgingDrawnWidth'), thing.height ?? limit('edgingDrawnHeight')),
    marking: (thing, points) => barred(thing, points, 'marking', thing.width ?? limit('markingDrawnWidth'), 2 * tolerance('siteLift')),
    'retaining-wall': (thing, points) => {
      const width = thing.width ?? limit('retainingWallDrawn')
      const sides = thing.sides
      if (sides === undefined || !(Math.abs(sides.left - sides.right) > 0)) return barred(thing, points, 'retaining-wall', width, thing.height ?? limit('fenceDrawnHeight'))
      // It holds the higher ground up over the lower: from one level to the other.
      for (const strip of strips(points, width / 2)) push(thing.id, 'retaining-wall', strip, Math.min(sides.left, sides.right), Math.max(sides.left, sides.right))
    },
    light: (thing) => {
      if (thing.at === undefined) return
      const ground = groundAt({ x: thing.at[0], y: thing.at[1] })
      const [high, lamp, member] = [thing.height ?? limit('lightDrawnHeight'), limit('lightLampSize'), limit('pergolaPost')]
      push(thing.id, 'light', box(thing.at, member, member), ground, ground + high - lamp / 2)
      push(thing.id, 'lamp', box(thing.at, lamp, lamp), ground + high - lamp / 2, ground + high)
    },
    'assembly-point': (thing) => {
      if (thing.at === undefined) return
      const ground = groundAt({ x: thing.at[0], y: thing.at[1] })
      const [top, wide, member] = [ground + (thing.height ?? limit('signDrawnHeight')), limit('signDrawnWidth'), limit('pergolaPost')]
      push(thing.id, 'assembly-point', box(thing.at, member, member), ground, top - wide)
      push(thing.id, 'assembly-point', box(thing.at, wide, limit('fenceDrawnThickness')), top - wide, top)
    },
    // WRT-90: a thing of a kind Grid does not know is drawn by its shape: an area as paving, and one at a point on the plan only.
    other: (thing, points) => laidArea(thing, points, 'paving', waters)
  }

  // The neighbours first, then the site's things, each in the plan's order.
  for (const shape of plan.context ?? []) {
    try {
      neighbour(shape)
    } catch {
      // Left out: an outline that cannot be drawn.
    }
  }
  for (const thing of things) {
    try {
      rows[thing.kind](thing, thing.points ?? [])
    } catch {
      // Left out: a thing that cannot be drawn.
    }
  }
  // VEW-91: the ponds and lakes, their water at its level.
  for (const body of plan.site?.water ?? []) push(body.id, 'water', ccw(body.points), body.bottom ?? body.level - limit('waterDrawnDepth'), body.level)
  return { blocks, scatter }
}

/** CNT-60: the pools' edges on plan, and VEW-91's ponds' and lakes' shorelines, counter-clockwise, which the ground is cut away over. */
export function poolOutlines(plan: FloorPlan): Vec2[][] {
  const out: Vec2[][] = []
  for (const water of plan.site?.water ?? []) {
    const ring = ccw(water.points)
    if (usable(ring)) out.push(ring)
  }
  for (const thing of plan.site?.things ?? []) {
    if ((thing.kind !== 'pool' && thing.kind !== 'pond') || (thing.points?.length ?? 0) < 3) continue
    const ring = ccw(thing.points!)
    if (usable(ring)) out.push(ring)
  }
  return out
}
