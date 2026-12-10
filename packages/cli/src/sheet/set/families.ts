/**
 * SHT-66: the sheet families of the construction set, in the set's order, each in a slot of its
 * own. A slot whose family is null is held for the work that draws it, which fills it with one
 * line: `family: () => import('./<family>').then((m) => m.<family>Family)`.
 *
 * `prefix` and `series` number the family's sheets: the ISO template counts every sheet of a
 * prefix in turn (`A-00`, `A-01`), the US one counts within each series (`A-101`, `A-201`), from
 * `first` (the cover's 0) else 1 (`numbering.ts`). `index` marks the family that lists the set,
 * made after the others.
 *
 * The modules load only when a set is made, so this list costs nothing to read.
 */
import type { SetFamily } from './context'
import type { SetFamilyName } from './names'

export interface SetSlot {
  readonly name: SetFamilyName
  readonly prefix: 'A' | 'S'
  readonly series: number
  readonly first?: number
  readonly index?: boolean
  readonly family: (() => Promise<SetFamily>) | null
}

export const SET_FAMILIES: readonly SetSlot[] = [
  { name: 'cover', prefix: 'A', series: 0, first: 0, index: true, family: () => import('./cover').then((m) => m.coverFamily) },
  { name: 'site', prefix: 'A', series: 0, family: () => import('./site').then((m) => m.siteFamily) },
  { name: 'setting-out', prefix: 'A', series: 1, family: () => import('./settingOut').then((m) => m.settingOutFamily) },
  { name: 'plans', prefix: 'A', series: 1, family: () => import('./plans').then((m) => m.plansFamily) },
  { name: 'roof', prefix: 'A', series: 1, family: () => import('./roof').then((m) => m.roofFamily) },
  { name: 'services', prefix: 'A', series: 1, family: () => import('./services').then((m) => m.servicesFamily) },
  { name: 'elevations', prefix: 'A', series: 2, family: () => import('./elevations').then((m) => m.elevationsFamily) },
  { name: 'sections', prefix: 'A', series: 3, family: () => import('./sections').then((m) => m.sectionsFamily) },
  { name: 'interior-elevations', prefix: 'A', series: 4, family: () => import('./interiors').then((m) => m.interiorsFamily) },
  { name: 'wall-types', prefix: 'A', series: 5, family: () => import('./types').then((m) => m.typesFamily) },
  { name: 'details', prefix: 'A', series: 5, family: () => import('./details').then((m) => m.detailsFamily) },
  { name: 'structure', prefix: 'S', series: 1, family: () => import('./structure').then((m) => m.structureFamily) },
  { name: 'schedules', prefix: 'A', series: 6, family: () => import('./schedules').then((m) => m.schedulesFamily) },
  { name: 'take-off', prefix: 'A', series: 6, family: () => import('./takeoff').then((m) => m.takeoffFamily) },
]

export { SET_FAMILY_NAMES } from './names'
