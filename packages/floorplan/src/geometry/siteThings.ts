/**
 * WRT-90: the site's things measured and placed on the plot. Each thing's length and area by its
 * shape (`SITE_THING_SHAPES`), the totals an estimate of the external works takes (fences and
 * hedges in metres, paving and paths in square metres, the parking bays counted), the soft
 * remainder of the plot (the plot less the building and every hard surface on it), and where a
 * thing stands against the building and the plot: under the building, past the boundary, or a
 * tree's canopy over the building.
 *
 * The building is the enclosed footprint `siteMeasures` works out (ARE-9's outside faces of every
 * floor at or above the ground floor). Grid's own drawing checks: no figure of a code.
 *
 * Pure: a plan and its site measures in, plain data out.
 */
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { SiteThing, SiteThingKind } from '../types/floorplan'
import { SITE_THING_SHAPES } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { siteThing, type PlanSiteThing } from './plot'
import { cutOutline, inPieces, multiArea, ringOf, strip } from './polygons'
import type { SiteMeasures } from './site'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'

/** The groups an estimate of the external works takes the things in. */
export const SITE_ESTIMATE_GROUPS = ['fences', 'hedges', 'kerbs', 'retaining', 'paving', 'roads', 'soft', 'water', 'structures'] as const
export type SiteEstimateGroup = (typeof SITE_ESTIMATE_GROUPS)[number]

/** Which group each kind is estimated in, and whether by its length or its area; null for a point. */
export const SITE_ESTIMATE_OF: Readonly<Record<SiteThingKind, { readonly group: SiteEstimateGroup; readonly by: 'length' | 'area' } | null>> = {
  fence: { group: 'fences', by: 'length' },
  gate: { group: 'fences', by: 'length' },
  hedge: { group: 'hedges', by: 'length' },
  kerb: { group: 'kerbs', by: 'length' },
  edging: { group: 'kerbs', by: 'length' },
  'retaining-wall': { group: 'retaining', by: 'length' },
  paving: { group: 'paving', by: 'area' },
  path: { group: 'paving', by: 'area' },
  courtyard: { group: 'paving', by: 'area' },
  deck: { group: 'paving', by: 'area' },
  steps: { group: 'paving', by: 'area' },
  road: { group: 'roads', by: 'area' },
  street: { group: 'roads', by: 'area' },
  parking: { group: 'roads', by: 'area' },
  lawn: { group: 'soft', by: 'area' },
  planting: { group: 'soft', by: 'area' },
  pool: { group: 'water', by: 'area' },
  pond: { group: 'water', by: 'area' },
  'bike-store': { group: 'structures', by: 'area' },
  pergola: { group: 'structures', by: 'area' },
  tree: null,
  light: null,
  'assembly-point': null,
  other: null,
  // ARE-89: a lane is paved as a road is; a marking is measured by its length, as a kerb is.
  lane: { group: 'roads', by: 'area' },
  marking: { group: 'kerbs', by: 'length' },
}

/** The groups whose ground is hard: taken off the plot with the building to leave its soft remainder. */
const HARD: ReadonlySet<SiteEstimateGroup> = new Set(['paving', 'roads', 'water', 'structures'])

/** One thing measured. */
export interface SiteThingFigure {
  readonly id: string
  readonly kind: SiteThingKind
  readonly label: string
  /** A line's length, a strip's along its middle, an area's round its edge; null for a point. */
  readonly length: number | null
  /** An area's or a strip's, in m²; null for a line or a point. */
  readonly area: number | null
  /** A car park's bays, as the plan states them; null when it states none. */
  readonly bays: number | null
}

/** One group's total. */
export interface SiteEstimateLine {
  readonly group: SiteEstimateGroup
  readonly by: 'length' | 'area'
  /** Metres or square metres. */
  readonly total: number
  readonly things: readonly string[]
}

/** A thing placed wrong against the building or the plot. */
export interface SiteThingPlacing {
  readonly id: string
  readonly kind: SiteThingKind
  readonly label: string
  /** `under`: it stands under the building; `past`: it reaches past the boundary; `canopy`: a tree's crown over the building. */
  readonly what: 'under' | 'past' | 'canopy'
  /** The area shared with the footprint (m²), or how far it reaches past the boundary (m). */
  readonly amount: number
}

export interface SiteThingMeasures {
  readonly things: readonly SiteThingFigure[]
  readonly estimate: readonly SiteEstimateLine[]
  /** The bays the car parks state, in all; null when none states any. */
  readonly bays: number | null
  /** The plot less the building and the hard surfaces, inside the boundary, m²; null with no sound boundary. */
  readonly softRemainder: number | null
  readonly placing: readonly SiteThingPlacing[]
}

const lineLength = (points: readonly Vec2[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)
const ringPolygon = (ring: readonly Vec2[]): Polygon => [ringOf(ring)]

/**
 * The ground a drawn thing covers, as pieces: its rings, and a line as wide as a fence is drawn,
 * stretch by stretch, so a fence round a closed loop covers its line and not the ground inside.
 */
export function coverOf(drawn: PlanSiteThing, thing: SiteThing): MultiPolygon {
  const half = (thing.width ?? limit('fenceDrawnThickness')) / 2
  const stretches = drawn.lines.flatMap((line) =>
    line.slice(1).flatMap((b, i): Polygon[] => {
      const a = line[i]!
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      return length <= tolerance('noLength') ? [] : [strip(a, { x: (b.x - a.x) / length, y: (b.y - a.y) / length }, length, half, 0, (v) => v)]
    }),
  )
  return [...drawn.rings.filter((ring) => ring.length >= 3).map(ringPolygon), ...stretches]
}

/** The area a thing's pieces share with the footprint, each piece on its own. */
const sharedEach = (pieces: MultiPolygon, footprint: MultiPolygon): number => pieces.reduce((sum, piece) => sum + shared([piece], footprint), 0)

/** One thing's length and area, by its shape. */
function figureOf(drawn: PlanSiteThing, thing: SiteThing): SiteThingFigure {
  const shape = SITE_THING_SHAPES[thing.kind]
  const points = drawn.lines[0] ?? []
  const middle = (thing.points ?? []).map(([x, y]) => ({ x, y }))
  const area = drawn.rings.length === 0 ? null : multiArea(drawn.rings.map(ringPolygon))
  const length =
    drawn.lines.length > 0
      ? lineLength(points)
      : shape === 'strip' || (shape === 'line' && drawn.rings.length > 0)
        ? lineLength(middle)
        : drawn.rings.length > 0
          ? drawn.rings.reduce((sum, ring) => sum + lineLength([...ring, ring[0]!]), 0)
          : null
  return { id: thing.id, kind: thing.kind, label: drawn.label, length, area: shape === 'line' && drawn.lines.length > 0 ? null : area, bays: thing.bays ?? null }
}

/** The least distance from a point to a segment. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** How far a point lies outside a ring: 0 inside it. */
function outsideBy(p: Vec2, ring: readonly Vec2[], pieces: MultiPolygon): number {
  if (inPieces(pieces, p)) return 0
  return ring.reduce((best, a, i) => Math.min(best, toSegment(p, a, ring[(i + 1) % ring.length]!)), Infinity)
}

/** The points a thing reaches: its rings' and lines' corners, a point thing's place, a tree's trunk. */
function reach(drawn: PlanSiteThing): Vec2[] {
  return [...drawn.rings.flat(), ...drawn.lines.flat(), ...(drawn.mark === undefined ? [] : [drawn.mark]), ...(drawn.tree === null ? [] : [drawn.tree.at])]
}

/** A tree's crown as a ring of `canopySides` sides. */
function crown(at: Vec2, radius: number): Vec2[] {
  const sides = Math.max(3, Math.round(limit('canopySides')))
  return Array.from({ length: sides }, (_, i) => ({ x: at.x + radius * Math.cos((2 * Math.PI * i) / sides), y: at.y + radius * Math.sin((2 * Math.PI * i) / sides) }))
}

const shared = (a: MultiPolygon, b: MultiPolygon): number => (a.length === 0 || b.length === 0 ? 0 : multiArea(cutOutline('intersection', a, [b]) ?? []))

/**
 * The site's things measured, totalled for an estimate, the plot's soft remainder and the things
 * placed wrong. `site` is the plan's `siteMeasures`, for the footprint and the boundary.
 */
export function siteThingMeasures(plan: Pick<FloorPlan, 'site'>, site: Pick<SiteMeasures, 'boundary' | 'footprint'>): SiteThingMeasures {
  const drawn = (plan.site?.things ?? []).flatMap((thing) => {
    const d = siteThing(thing)
    return d === null ? [] : [{ thing, drawn: d }]
  })
  const things = drawn.map(({ thing, drawn: d }) => figureOf(d, thing))
  const estimate = SITE_ESTIMATE_GROUPS.flatMap((group): SiteEstimateLine[] => {
    const of = things.filter((t) => SITE_ESTIMATE_OF[t.kind]?.group === group)
    if (of.length === 0) return []
    const by = SITE_ESTIMATE_OF[of[0]!.kind]!.by
    return [{ group, by, total: of.reduce((sum, t) => sum + ((by === 'length' ? t.length : t.area) ?? 0), 0), things: of.map((t) => t.id) }]
  })
  const stated = things.filter((t) => t.bays !== null)
  const bays = stated.length === 0 ? null : stated.reduce((sum, t) => sum + t.bays!, 0)

  const boundary = site.boundary !== null && site.boundary.problem === null ? site.boundary : null
  const plot: MultiPolygon = boundary === null ? [] : [ringPolygon(signedArea(boundary.points) >= 0 ? boundary.points : [...boundary.points].reverse())]
  const footprint = site.footprint?.pieces ?? []

  let softRemainder: number | null = null
  if (boundary !== null) {
    const hard = drawn.filter(({ thing }) => {
      const group = SITE_ESTIMATE_OF[thing.kind]?.group
      return group !== undefined && HARD.has(group)
    }).flatMap(({ thing, drawn: d }) => coverOf(d, thing))
    const left = cutOutline('difference', plot, [...(footprint.length === 0 ? [] : [footprint]), ...hard.map((p) => [p] as MultiPolygon)])
    softRemainder = left === null ? null : Math.max(0, multiArea(left))
  }

  const placing: SiteThingPlacing[] = []
  for (const { thing, drawn: d } of drawn) {
    const base = { id: thing.id, kind: thing.kind, label: d.label }
    if (footprint.length > 0) {
      const at = d.mark ?? d.tree?.at
      if (at !== undefined) {
        if (inPieces(footprint, at)) placing.push({ ...base, what: 'under', amount: 0 })
      } else {
        const under = sharedEach(coverOf(d, thing), footprint)
        if (under > tolerance('siteThingUnder')) placing.push({ ...base, what: 'under', amount: under })
      }
      if (d.tree !== null && d.tree.radius !== null && !inPieces(footprint, d.tree.at)) {
        const over = shared([ringPolygon(crown(d.tree.at, d.tree.radius))], footprint)
        if (over > tolerance('siteThingUnder')) placing.push({ ...base, what: 'canopy', amount: over })
      }
    }
    // A road or a street runs outside the plot as a rule: neither is said to reach past it.
    if (boundary !== null && thing.kind !== 'road' && thing.kind !== 'street') {
      const past = Math.max(0, ...reach(d).map((p) => outsideBy(p, boundary.points, plot)))
      if (past > tolerance('siteThingPast')) placing.push({ ...base, what: 'past', amount: past })
    }
  }
  return { things, estimate, bays, softRemainder, placing }
}
