/**
 * SHT-55: the order of a client sheet's pages. Pure. A plan with a site, or with several
 * buildings, has a site page; the sheet shows it straight after the cover unless the sheet words' `pages` say another
 * order. A page the words do not name follows the named ones in Grid's own order, and the pages
 * `pages` has no name for (finishes, views) come last, as they came.
 */
import { planBuildings, planSite } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetPageName } from '@ongrid/floorplan/types/sheet'
import type { Body } from './pages'

/** When the plan has a plot or things on it, or more than one building: a site plan says something. */
export function hasSitePage(plan: FloorPlan): boolean {
  return planSite(plan) !== null || planBuildings(plan).length > 1
}

/** The name a body goes by in `pages`; null for a page `pages` does not name (finishes, views), which keeps its place at the end. */
export function pageNameOf(body: Pick<Body, 'kind'>): SheetPageName | null {
  switch (body.kind) {
    case 'site': return 'site'
    case 'cover': return 'cover'
    case 'floor': return 'floors'
    case 'elevations': return 'elevations'
    case 'sections': return 'sections'
    case 'summary': return 'areas'
    default: return null
  }
}

/** Grid's own order: the cover, then the site when there is one, floors, elevations, sections and areas. */
const DEFAULT_ORDER: readonly SheetPageName[] = ['cover', 'site', 'floors', 'elevations', 'sections', 'areas']

/** The bodies in the order asked, else Grid's; the pages of one name keep their own order. */
export function inOrder<T extends Pick<Body, 'kind'>>(bodies: readonly T[], asked: readonly SheetPageName[] | undefined): T[] {
  const order = [...(asked ?? []), ...DEFAULT_ORDER.filter((name) => !(asked ?? []).includes(name))]
  return [...order.flatMap((name) => bodies.filter((body) => pageNameOf(body) === name)), ...bodies.filter((body) => pageNameOf(body) === null)]
}
