/**
 * ARE-130: where the building and the site's things stand against the site's water. The building's
 * footprint (`siteMeasures`) and each ground thing that may stand on piles (`PILE_KINDS`) are
 * laid over each water body's shoreline at its normal level, and the area they share is given.
 * A thing that says it stands on `piles` is listed with that, never as a fault.
 *
 * Grid's own drawing check: no figure of a code. The least area noted is `siteThingUnder`.
 * Pure: a plan and its footprint in, plain data out.
 */
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import { PILE_KINDS, type SiteThingKind } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { siteThing } from './plot'
import { coverOf } from './siteThings'
import { cutOutline, multiArea } from './polygons'
import { tolerance } from './tolerances'
import { shoreline } from './water'

/** One overlap of the building or a site thing with a water body. */
export interface WaterPlacing {
  /** `building`: the footprint stands in the water; `thing`: a thing of the site reaches over it. */
  readonly what: 'building' | 'thing'
  /** The water body, by id and its own word for it. */
  readonly water: string
  readonly waterLabel: string
  /** The site thing for `thing`; empty for the building. */
  readonly id: string
  readonly kind: SiteThingKind | null
  readonly label: string
  /** The area shared with the water's shoreline at its normal level, m². */
  readonly area: number
  /** The thing says it stands on piles. */
  readonly piles: boolean
}

const shared = (a: MultiPolygon, b: MultiPolygon): number => (a.length === 0 || b.length === 0 ? 0 : multiArea(cutOutline('intersection', a, [b]) ?? []))

/** Every overlap of the building, and of the things that may stand on piles, with the site's water. */
export function waterPlacing(plan: Pick<FloorPlan, 'site'>, footprint: MultiPolygon | null): WaterPlacing[] {
  const bodies = plan.site?.water ?? []
  if (bodies.length === 0) return []
  const least = tolerance('siteThingUnder')
  const things = (plan.site?.things ?? []).filter((t) => PILE_KINDS.includes(t.kind)).flatMap((thing) => {
    const drawn = siteThing(thing)
    return drawn === null ? [] : [{ thing, drawn, cover: coverOf(drawn, thing) }]
  })
  const found: WaterPlacing[] = []
  for (const body of bodies) {
    const ring = shoreline(body).map(([x, y]): [number, number] => [x, y])
    const lake: MultiPolygon = [[[...ring, ring[0]!]] as Polygon]
    const waterLabel = body.label ?? body.id
    const inWater = footprint === null ? 0 : shared(footprint, lake)
    if (inWater > least) found.push({ what: 'building', water: body.id, waterLabel, id: '', kind: null, label: '', area: inWater, piles: false })
    for (const { thing, drawn, cover } of things) {
      const over = cover.reduce((sum, piece) => sum + shared([piece], lake), 0)
      if (over > least) found.push({ what: 'thing', water: body.id, waterLabel, id: thing.id, kind: thing.kind, label: drawn.label, area: over, piles: thing.piles === true })
    }
  }
  return found
}
