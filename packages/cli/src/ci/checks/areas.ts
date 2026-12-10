/**
 * QAR-22: the areas add up. Three things fail:
 *
 * - `set/area-mismatch`: a room states its area, as its fact `area stated` (the name
 *   grid_set_facts gives for it, `area` being Grid's own measure) or an `area` written in the
 *   file, and its walls enclose another. The stated figure is read in the plan's area unit, or in the unit written after it
 *   (`12 m²`, `129 sq ft`); two areas within `setArea` agree.
 * - `room/space-mismatch`: a room's outline takes in more floor than its walls enclose, so its
 *   area in the schedule is not the floor a person can stand on.
 * - `set/total-mismatch`: a floor's net area is not the sum of the rooms it counts, or the plan's
 *   net or gross area not the sum of its floors'. The totals are Grid's own sums: one that does
 *   not add up is Grid's fault, and the line says to report it.
 */
import { floorOf, planSpaces, spacesKnown, tolerance, type RoomMismatch } from '@ongrid/floorplan/geometry'
import { factOf } from '@ongrid/floorplan/types/floorplan'
import { areaIn, showArea, type Display } from '@ongrid/floorplan/types/units'
import { notCounted, type PlanAreas } from '../../quantities/areas'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

/** The facts a room states its area by, the first given read: `area stated`, else `area`. */
export const AREA_FACTS = ['area stated', 'area'] as const

/** The units a stated area may be written in, as words after its figure, each in square metres. */
const STATED_UNITS: ReadonlyArray<readonly [RegExp, number]> = [
  [/^(?:m²|m2|sq\.? ?m|sqm|square metres?|square meters?)$/i, 1],
  [/^(?:ft²|ft2|sq\.? ?ft|sf|square feet|square foot)$/i, 1 / areaIn(1, { area: 'ft2' })],
]

/**
 * A stated area in square metres, or null when the fact is no area: a number in the plan's area
 * unit, or text of a number and, after it, the unit it is in.
 */
export function statedArea(value: unknown, display: Pick<Display, 'area' | 'mat'>): number | null {
  const inPlanUnit = (figure: number): number => figure / areaIn(1, display)
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? inPlanUnit(value) : null
  if (typeof value !== 'string') return null
  const match = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(.*?)\s*$/.exec(value)
  if (match === null) return null
  const figure = Number(match[1]!.replace(',', '.'))
  if (!(figure > 0)) return null
  if (match[2] === '') return inPlanUnit(figure)
  const unit = STATED_UNITS.find(([pattern]) => pattern.test(match[2]!))
  return unit === undefined ? null : figure * unit[1]
}

function statedAreas(context: CiContext): CiFinding[] {
  const out: CiFinding[] = []
  const within = tolerance('setArea')
  const show = (area: number): string => showArea(area, context.display)
  for (const floor of context.areas.floors) {
    for (const room of floor.rooms) {
      if (room.net === null) continue
      const own = context.plan.rooms.find((r) => r.id === room.id && floorOf(r) === floor.floor)
      if (own === undefined) continue
      const fact = AREA_FACTS.map((fact) => factOf(own, fact)).find((value) => value !== undefined)
      if (fact === undefined) continue
      const stated = statedArea(fact, context.display)
      if (stated === null || Math.abs(stated - room.net) <= within) continue
      const values = { measured: show(room.net), stated: show(stated) }
      out.push(
        finding({
          code: 'set/area-mismatch',
          severity: 'fail',
          where: [room.id],
          about: context.room(room.id),
          found: words('line.set/area-mismatch.found', values),
          fits: words('ci.fits.figure', { figure: values.measured }),
          fix: fixOf('set/area-mismatch', values),
        })
      )
    }
  }
  return out
}

function spaceMismatches(context: CiContext): CiFinding[] {
  if (!context.issues.some((issue) => issue.code === 'room/space-mismatch')) return []
  const out: CiFinding[] = []
  const show = (area: number): string => showArea(area, context.display)
  const mismatches: RoomMismatch[] = planSpaces(context.plan).flatMap((floor) => (spacesKnown(floor) ? [...floor.mismatches] : []))
  for (const m of mismatches) {
    if (m.enclosed < tolerance('areaReported') || m.area - m.enclosed < tolerance('areaReported')) continue
    out.push(
      finding({
        code: 'room/space-mismatch',
        severity: 'fail',
        where: [m.room],
        about: context.room(m.room),
        found: words('ci.found.spaceMismatch', { area: show(m.area), enclosed: show(m.enclosed) }),
        fits: words('ci.fits.figure', { figure: show(m.enclosed) }),
        fix: fixOf('room/space-mismatch'),
      })
    )
  }
  return out
}

/** One total and the parts it is the sum of. */
export interface TotalSum {
  /** The floor's id, or null for the plan. */
  readonly floor: string | null
  readonly measure: 'net' | 'grossInternal' | 'grossExternal'
  readonly total: number
  readonly sum: number
}

/**
 * The totals of the areas that are sums: each floor's net area of the rooms it counts, and the
 * plan's net and gross areas of its floors'. A gross area not known on every floor is no sum.
 */
export function totalSums(areas: Pick<PlanAreas, 'floors' | 'net' | 'grossInternal' | 'grossExternal'>): TotalSum[] {
  const add = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0)
  const sums: TotalSum[] = areas.floors.map((floor) => ({
    floor: floor.floor,
    measure: 'net' as const,
    total: floor.net,
    sum: add(floor.rooms.filter((room) => notCounted(room) === null).map((room) => room.net ?? 0)),
  }))
  sums.push({ floor: null, measure: 'net', total: areas.net, sum: add(areas.floors.map((floor) => floor.net)) })
  for (const measure of ['grossInternal', 'grossExternal'] as const) {
    const total = areas[measure]
    const floors = areas.floors.map((floor) => floor[measure])
    if (total === null || floors.some((figure) => figure === null)) continue
    sums.push({ floor: null, measure, total, sum: add(floors as number[]) })
  }
  return sums
}

/** The totals that are not the sum of their parts, within `setArea`, as findings. */
export function totalFindings(context: Pick<CiContext, 'display' | 'floor'>, sums: readonly TotalSum[]): CiFinding[] {
  const within = tolerance('setArea')
  const show = (area: number): string => showArea(area, context.display)
  return sums
    .filter((s) => Math.abs(s.total - s.sum) > within)
    .map((s) => {
      const values = { total: show(s.total), sum: show(s.sum), measure: words(`ci.measure.${s.measure}`) }
      return finding({
        code: 'set/total-mismatch',
        severity: 'fail',
        where: s.floor === null ? [] : [s.floor],
        about: s.floor === null ? words('thing.plan') : context.floor(s.floor),
        found: words('line.set/total-mismatch.found', values),
        fits: words('ci.fits.figure', { figure: values.sum }),
        fix: fixOf('set/total-mismatch', values),
      })
    })
}

export const areasCheck: CiCheck = {
  name: words('ci.check.areas'),
  run(context) {
    return [...statedAreas(context), ...spaceMismatches(context), ...totalFindings(context, totalSums(context.areas))]
  },
}
