/**
 * CMD-130: the figures quoted for a flat in China, made from `planAreas`' own flat figures and
 * nothing measured again, named by the names the place's document gives them
 * (`HOME_AREA_DOCUMENTS` in `packages/rules`, named only, its text not read, `ai-found`).
 *
 * For each flat the plan lists:
 * - inner: its net area, the floor inside its rooms;
 * - walls: its area to the party walls, outside-face kind (ARE-14), less its net, so its walls to
 *   the outside face of its outer walls and the middle of each wall it shares;
 * - balcony: the floor of its outdoor spaces the person's `outdoor_rules` count (none without one);
 * - unit floor area: the three together;
 * - shared: its share of the common parts, by the person's coefficient (its unit floor area times
 *   it), else the rooms in no flat, measured as a flat's walls are, shared out by the flats' unit
 *   floor areas, with the coefficient that comes to said as worked out from this drawing;
 * - building area: the unit floor area with the share.
 *
 * A plan that lists no flats gets its gross external area as its building area, and nothing else.
 */
import { HOME_AREA_DOCUMENTS, type HomeAreaDocument } from '@ongrid/rules'
import { name, num, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { PlanAreas } from './areas'
import { areaText } from './units'

/** Where the person's coefficient was stated: in the call or in the brief. */
export type CoefficientFrom = 'call' | 'brief'

/** The person's shared-area coefficient, with where it was stated. */
export interface StatedCoefficient {
  readonly value: number
  readonly from: CoefficientFrom
}

export interface ChinaFlat {
  readonly id: string
  readonly name: string
  readonly inner: number
  /** Null when its area to the party walls is not known; so then are the figures after it. */
  readonly walls: number | null
  readonly balcony: number
  readonly unit: number | null
  readonly shared: number | null
  readonly building: number | null
}

export interface ChinaAreas {
  readonly country: 'CN'
  readonly document: HomeAreaDocument
  readonly flats: readonly ChinaFlat[]
  /** The rooms in no flat to the outside face of their outer walls; null with no flats. */
  readonly common: number | null
  /** The outdoor floor the flats hold, and of it the floor the person's outdoor_rules count. */
  readonly outdoor: { readonly area: number; readonly counted: number | null }
  readonly unit: number | null
  /** The coefficient used: the person's, or worked out from the drawing (`drawn`); null when not known. */
  readonly coefficient: number | null
  readonly coefficientFrom: CoefficientFrom | 'drawn' | null
  /** The common parts drawn over the flats' unit floor areas; null when not known. */
  readonly drawnCoefficient: number | null
  readonly shared: number | null
  readonly building: number | null
}

const total = (values: readonly (number | null)[]): number | null => (values.some((v) => v === null) ? null : (values as number[]).reduce((a, b) => a + b, 0))

/** The figures quoted for a flat where the plan will be built in China; null elsewhere. */
export function chinaAreas(areas: PlanAreas, stated: StatedCoefficient | null): ChinaAreas | null {
  if (areas.reader.country !== 'CN') return null
  const document = HOME_AREA_DOCUMENTS.CN
  const common = areas.notInFlatsToPartyWalls?.grossExternal ?? null
  const own = areas.flats.map((flat) => {
    const balcony = flat.outdoor?.weighted ?? 0
    const outer = flat.toPartyWalls?.grossExternal ?? null
    return { flat, balcony, walls: outer === null ? null : outer - flat.net, unit: outer === null ? null : outer + balcony }
  })
  const unit = own.length === 0 ? null : total(own.map((f) => f.unit))
  const drawnCoefficient = unit === null || unit <= 0 || common === null ? null : common / unit
  const coefficient = stated?.value ?? drawnCoefficient
  const coefficientFrom = stated !== null ? stated.from : drawnCoefficient === null ? null : 'drawn'
  const flats = own.map(({ flat, balcony, walls, unit: u }): ChinaFlat => {
    const shared = u === null || coefficient === null ? null : u * coefficient
    return { id: flat.id, name: flat.name, inner: flat.net, walls, balcony, unit: u, shared, building: u === null || shared === null ? null : u + shared }
  })
  const outdoor = areas.flats.reduce((sum, f) => sum + (f.outdoor?.area ?? 0), 0)
  const counted = areas.flats.some((f) => f.outdoor?.weighted !== undefined && f.outdoor.weighted !== null) ? own.reduce((sum, f) => sum + f.balcony, 0) : null
  return {
    country: 'CN',
    document,
    flats,
    common: flats.length === 0 ? null : common,
    outdoor: { area: outdoor, counted },
    unit,
    coefficient: flats.length === 0 ? null : coefficient,
    coefficientFrom: flats.length === 0 ? null : coefficientFrom,
    drawnCoefficient,
    shared: flats.length === 0 ? null : total(flats.map((f) => f.shared)),
    building: flats.length === 0 ? areas.grossExternal : total(flats.map((f) => f.building)),
  }
}

/** A coefficient as Grid gives it, to three places. */
const coefficientText = (value: number): string => value.toFixed(3)

/** The figures' lines for grid_areas, in the speaker's language. */
export function chinaAreaLines(cn: ChinaAreas, units: Display, s: Speaker): string[] {
  const A = (v: number | null): string => (v === null ? s.say('areas.local.notKnown') : areaText(v, units))
  const n = cn.document.names
  const lines = [s.say('areas.local.heading.CN', { document: cn.document.document, edition: cn.document.edition })]
  if (cn.flats.length === 0) {
    lines.push(`  ${s.say('areas.local.cn.building.noFlats', { name: n.building, area: A(cn.building) })}`, s.say('areas.local.cn.rule', { status: cn.document.status }))
    return lines
  }
  const inner = cn.flats.reduce((sum, f) => sum + f.inner, 0)
  const balcony = cn.flats.reduce((sum, f) => sum + f.balcony, 0)
  const walls = total(cn.flats.map((f) => f.walls))
  lines.push(`  ${s.say('areas.local.cn.unit', { name: n.unit, area: A(cn.unit), inner: `${n.inner} ${A(inner)}`, walls: `${n.walls} ${A(walls)}`, balcony: `${n.balcony} ${A(balcony)}` })}`)
  if (cn.outdoor.area > 0) {
    lines.push(`  ${cn.outdoor.counted === null ? s.say('areas.local.cn.balconyNone', { area: A(cn.outdoor.area) }) : s.say('areas.local.cn.balconyYours', { area: A(cn.outdoor.area), counted: A(cn.outdoor.counted) })}`)
  }
  lines.push(`  ${s.say('areas.local.cn.common', { area: A(cn.common) })}`)
  const shared = `${n.shared} ${A(cn.shared)}`
  if (cn.coefficient === null) lines.push(`  ${s.say('areas.local.cn.coefficientNone', { name: n.coefficient })}`)
  else if (cn.coefficientFrom === 'drawn') lines.push(`  ${s.say('areas.local.cn.coefficientDrawn', { name: n.coefficient, coefficient: num(coefficientText(cn.coefficient)), shared })}`)
  else {
    lines.push(`  ${s.say('areas.local.cn.coefficientYours', {
      name: n.coefficient,
      coefficient: num(String(cn.coefficient)),
      from: s.say(cn.coefficientFrom === 'brief' ? 'areas.local.cn.from.brief' : 'areas.local.cn.from.call'),
      shared,
      drawn: cn.drawnCoefficient === null ? s.say('areas.local.notKnown') : num(coefficientText(cn.drawnCoefficient)),
    })}`)
  }
  lines.push(`  ${s.say('areas.local.cn.building', { name: n.building, area: A(cn.building) })}`)
  for (const f of cn.flats) {
    lines.push(`    ${s.say('areas.local.cn.flat', { flat: name(f.name), inner: A(f.inner), walls: A(f.walls), balcony: A(f.balcony), unit: A(f.unit), shared: A(f.shared), building: A(f.building) })}`)
  }
  lines.push(s.say('areas.local.cn.rule', { status: cn.document.status }))
  return lines
}

/** The figures as data, rounded to the millimetre's square, with the record they are named from. */
export function chinaAreaData(cn: ChinaAreas): Record<string, unknown> {
  const r = (v: number | null): number | null => (v === null ? null : Math.round(Number((v * 1e6).toPrecision(12))) / 1e6 + 0)
  const { document, edition, publisher, jurisdiction, names, read, namedOn, foundBy, verifiedBy, status, reviewBy } = cn.document
  return {
    country: 'CN',
    record: { document, edition, publisher, jurisdiction, names, read, namedOn, foundBy, verifiedBy, status, reviewBy },
    unit: r(cn.unit),
    common: r(cn.common),
    outdoor: { area: r(cn.outdoor.area), counted: r(cn.outdoor.counted) },
    coefficient: cn.coefficient === null ? null : { value: cn.coefficient, from: cn.coefficientFrom, drawn: cn.drawnCoefficient },
    shared: r(cn.shared),
    building: r(cn.building),
    flats: cn.flats.map((f) => ({ id: f.id, name: f.name, inner: r(f.inner), walls: r(f.walls), balcony: r(f.balcony), unit: r(f.unit), shared: r(f.shared), building: r(f.building) })),
  }
}

/** CMD-130: each flat's gross area as it is quoted where the plan will be built, or the whole plan's with no flats. */
export type QuotedGross =
  | { readonly flats: readonly { readonly name: string; readonly area: number | null }[] }
  | { readonly whole: number | null }

/**
 * The gross area a brief's `gross_area` is set against: in China each flat's building area, by the
 * person's coefficient when the brief states one; elsewhere each flat's area to the middle of its
 * party walls, to the outside face of its outer walls; with no flats listed, the gross external area.
 */
export function quotedGross(areas: PlanAreas, coefficient: number | null): QuotedGross {
  if (areas.flats.length === 0) return { whole: areas.grossExternal }
  const cn = chinaAreas(areas, coefficient === null ? null : { value: coefficient, from: 'brief' })
  if (cn !== null) return { flats: cn.flats.map((f) => ({ name: f.name, area: f.building })) }
  return { flats: areas.flats.map((f) => ({ name: f.name, area: f.toPartyWalls?.grossExternal ?? null })) }
}

/** CMD-130: the person's coefficient for grid_areas: the call's, else the brief's gross_area's, else none. */
export function statedCoefficient(call: unknown, briefValue: number | null | undefined): StatedCoefficient | null {
  if (typeof call === 'number') return { value: call, from: 'call' }
  return typeof briefValue === 'number' ? { value: briefValue, from: 'brief' } : null
}
