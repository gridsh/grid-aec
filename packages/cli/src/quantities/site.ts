/**
 * The plot (BRF-3, lab EL-16), in words and as data: the boundary and its street edges, how far
 * the building stands from each edge against the set-back the person asked for, how far each face
 * of the building is from the edge in front of it, the plot coverage, and the site's things. The
 * geometry is `siteMeasures` in the core; this only words it.
 *
 * The set-backs are the person's own figures, never a code's, and the answer says so under their
 * heading. A distance is said with the figure beside it, and how far short it falls; no line says
 * a distance is enough. The ways are read by the plan's north, and a plan that states none is
 * answered with north as the top of the drawing, said first (`northLine`).
 */
import { areaText as areaFigure, frontageNearest, frontageOfEdge, isOutdoor, levelText, limit, metresText, outdoorRoofed, outdoorSteps, planFacing, retainingWalls, siteMeasures, siteThingMeasures, siteThingsText, streetFrontages, thingsOfGround, waterFigures, waterPlacing, waterVolumeBetween, type BoundaryEdge, type BuildingSite, type BuildingsApart, type EdgeDistance, type Frontage, type SiteThingMeasures, type FloorPlan, type FootprintFace } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { FIGURES_HEADING } from '../brief/brief'
import { northData, northLine } from './facing'
import { areaText, FT_PER_M, lengthText } from './units'
import { siteFigureData, siteFigureLine, siteFigures } from './siteFigures'
import { datumAnswer } from './datums'

export const SITE_RULE =
  'The building is measured from its outside face, the walls\' outer faces of every floor at or above the ground floor, joined into one shape seen from above; a floor below the ground floor is left out, and nothing outside the walls (eaves, steps) is drawn to measure. '
  + 'An edge\'s distance is the least distance from that shape to the edge, as a tape between the two nearest points measures it. A face\'s distance is to the edge of the boundary in front of it, square to the face. '
  + 'Open outdoor space (a terrace, a pool deck, a garden, a balcony) is left out of that shape, as it is of every area; a roofed one (a porch, a carport) is part of it. '
  + 'The plot coverage is the part of that shape inside the boundary against the boundary\'s area. '
  + 'The set-backs are the person\'s own figures: Grid sets each distance against them and applies no figure of its own, and checks no rule. The site\'s things are measured as drawn and never taken as building.'

const settle = (value: number): number => Math.round(Number(value.toPrecision(12)))
const round = (value: number): number => settle(value * 1000) / 1000 + 0
/** A share as a percentage: a whole number as one, else to one decimal. */
export function percentText(ratio: number): string {
  const tenths = settle(ratio * 1000) / 10 + 0
  return `${Number.isInteger(tenths) ? tenths : tenths.toFixed(1)}%`
}

/** CNT-41: square metres in an acre, by the international foot. */
const M2_PER_ACRE = 4046.8564224

/** CNT-41: a plot's area in acres, beside its area, on a plan shown in feet and inches. */
function acresText(m2: number, display: Display): string {
  if (display.length !== 'ft-in' && display.area !== 'ft2') return ''
  const acres = m2 / M2_PER_ACRE
  return ` (${acres < 10 ? acres.toFixed(acres < 1 ? 3 : 2) : acres.toFixed(1)} acres)`
}

/**
 * CNT-41: what the coverage counts, and the plan's own outdoor space on either side of it: roofed
 * outdoor space (a porch, a carport) is building, open (a deck, a terrace) is not.
 */
function coverageCountsLine(plan: FloorPlan): string {
  const outdoor = plan.rooms.filter(isOutdoor)
  const named = (rooms: typeof outdoor): string => `${rooms.slice(0, 5).map((r) => `"${r.name}"`).join(', ')}${rooms.length > 5 ? ` and ${rooms.length - 5} more` : ''}`
  const roofed = outdoor.filter((r) => outdoorRoofed(r) === true)
  const open = outdoor.filter((r) => outdoorRoofed(r) !== true)
  if (outdoor.length === 0) return 'The coverage counts the enclosed building; a roofed porch or carport would count with it, and a deck or terrace open to the sky would not. The plan has neither.'
  return `The coverage counts the enclosed building and roofed outdoor space (a porch, a carport); open outdoor space (a deck, a terrace, a balcony, a garden) is left out.${roofed.length === 0 ? '' : ` Counted here: ${named(roofed)}.`}${open.length === 0 ? '' : ` Left out here: ${named(open)}.`}`
}

/** VEW-91: a volume in cubic metres, or on a plan shown in feet in cubic feet with its acre-feet. */
export function waterVolumeText(m3: number, display: Display): string {
  if (display.length !== 'ft-in' && display.area !== 'ft2') return `${(settle(m3 * 10) / 10 + 0).toFixed(1)} m³`
  const feet = m3 * FT_PER_M ** 3
  const acreFeet = m3 / (M2_PER_ACRE * 0.3048)
  return `${Math.round(feet)} ft³ (${acreFeet < 10 ? acreFeet.toFixed(acreFeet < 1 ? 3 : 2) : acreFeet.toFixed(1)} acre-ft)`
}

/** VEW-91: the site's ponds and lakes, a line each, and their figures as data; `levels` adds the volume between two levels. */
function waterAnswer(plan: FloorPlan, display: Display, levels?: readonly [number, number]): { lines: string[]; data: Record<string, unknown>[] } {
  const bodies = plan.site?.water ?? []
  if (bodies.length === 0) return { lines: [], data: [] }
  const L = (v: number): string => lengthText(v, display)
  const A = (v: number): string => areaText(v, display)
  const V = (v: number): string => waterVolumeText(v, display)
  const lines = [english(said('site.water.heading'))]
  const data = bodies.map((body) => {
    const f = waterFigures(body)
    const between = levels === undefined ? null : waterVolumeBetween(body, levels[0], levels[1])
    const parts: Said[] = [said('site.water.line', { water: name(body.label ?? body.id), level: L(f.level), area: A(f.area), acres: acresText(f.area, display), shoreline: L(f.shoreline) })]
    if (f.shelfBand !== null && body.shelf !== undefined) parts.push(said('site.water.shelf', { area: A(f.shelfBand), width: L(body.shelf.width), depth: L(body.shelf.depth) }))
    if (f.bankArea !== null && f.bank !== null) parts.push(said('site.water.bank', { level: L(f.bank), area: A(f.bankArea), acres: acresText(f.bankArea, display) }))
    if (f.volumeBelow !== null && f.bottom !== null) parts.push(said('site.water.below', { volume: V(f.volumeBelow), bottom: L(f.bottom) }))
    else parts.push(said('site.water.noBottom'))
    if (f.volumeAbove !== null) parts.push(said('site.water.above', { volume: V(f.volumeAbove) }))
    if (between !== null && levels !== undefined) parts.push(said('site.water.between', { volume: V(between), low: L(Math.min(...levels)), high: L(Math.max(...levels)) }))
    lines.push(`  ${parts.map((part) => english(part)).join('; ')}.`)
    const r = (v: number | null): number | null => (v === null ? null : round(v))
    return {
      id: f.id,
      ...(f.label === null ? {} : { label: f.label }),
      level: f.level,
      bank: f.bank,
      bottom: f.bottom,
      slope: f.slope,
      area: r(f.area),
      acres: round(f.area / M2_PER_ACRE),
      shoreline: r(f.shoreline),
      shelfBand: r(f.shelfBand),
      bankArea: r(f.bankArea),
      bankAcres: f.bankArea === null ? null : round(f.bankArea / M2_PER_ACRE),
      volumeBelow: r(f.volumeBelow),
      volumeAbove: r(f.volumeAbove),
      ...(between === null || levels === undefined ? {} : { between: { low: Math.min(...levels), high: Math.max(...levels), volume: round(between) } }),
    }
  })
  return { lines, data }
}

/** ARE-90: the garden's levels: each outdoor flight of steps and ramp worked out, each retaining wall, and the things left out of the ground; `only` one thing's. */
export function levelsAnswer(plan: FloorPlan, display: Display, only?: string): { lines: string[]; data: Record<string, unknown> | null } {
  const steps = outdoorSteps(plan.site).filter((s) => only === undefined || s.id === only)
  const walls = retainingWalls(plan.site).filter((w) => only === undefined || w.id === only)
  const setAside = thingsOfGround(plan).setAside.filter((id) => only === undefined || id === only)
  if (steps.length === 0 && walls.length === 0 && setAside.length === 0) return { lines: [], data: null }
  const L = (v: number): string => lengthText(v, display)
  const H = (v: number): string => levelText(v, display)
  const lines: string[] = []
  if ((steps.length > 0 || walls.length > 0) && only === undefined) lines.push(english(said('site.levels.heading')))
  for (const step of steps) {
    const thing = name(step.label ?? step.id)
    const ends = { thing, low: H(step.low), high: H(step.high), rise: L(step.rise), run: L(step.run) }
    if (step.kind === 'ramp') {
      lines.push(`  ${english(step.slope === null || step.rise === 0 ? said('site.levels.level', ends) : said('site.levels.ramp', { ...ends, slope: percentText(step.slope / 100) }))}.`)
      continue
    }
    if (step.risers === null || step.riser === null) {
      lines.push(`  ${english(said('site.levels.level', ends))}.`)
      continue
    }
    const parts: Said[] = [said('site.levels.steps', { ...ends, risers: step.risers, riser: L(step.riser) })]
    if (step.going !== null) parts.push(said('site.levels.going', { going: L(step.going), run: L(step.run) }))
    parts.push(said(step.risersStated ? 'site.levels.risersStated' : 'site.levels.risersWorked'))
    lines.push(`  ${parts.map((part) => english(part)).join(', ')}.`)
  }
  for (const wall of walls) lines.push(`  ${english(said('site.levels.wall', { thing: name(wall.label ?? wall.id), length: L(wall.length), left: H(wall.left), right: H(wall.right), held: L(wall.held) }))}.`)
  if (setAside.length > 0) lines.push(english(said('site.levels.setAside', { things: joined(setAside.map((id) => name(id)), 'join.comma') })))
  const r = (v: number | null): number | null => (v === null ? null : round(v))
  return {
    lines,
    data: {
      steps: steps.map((step) => ({ id: step.id, kind: step.kind, low: round(step.low), high: round(step.high), rise: round(step.rise), run: round(step.run), risers: step.risers, risersStated: step.risersStated, riser: r(step.riser), going: r(step.going), slope: r(step.slope) })),
      retainingWalls: walls.map((wall) => ({ id: wall.id, left: round(wall.left), right: round(wall.right), held: round(wall.held), high: wall.high, length: round(wall.length) })),
      setAside,
    },
  }
}

export interface SiteAnswer {
  readonly lines: readonly string[]
  readonly data: Record<string, unknown>
}

/** The whole answer about the plot. */
export function siteAnswer(plan: FloorPlan, display: Display, options: { readonly levels?: readonly [number, number] } = {}): SiteAnswer {
  const site = siteMeasures(plan)
  const facing = planFacing(plan)
  const L = (v: number): string => lengthText(v, display)
  const A = (v: number): string => areaText(v, display)
  const lines = [northLine(facing)]
  const boundary = site.boundary
  const things = plan.site?.things ?? []
  // CNT-56: a building by its name, from its id (CMD-100: through a map, on a site of hundreds).
  const names = new Map((site.buildings ?? []).map((b) => [b.id, b.name] as const))
  const called = (id: string): string => names.get(id) ?? id
  // CMD-100: past the limit, each building is one line and every face is in the data only.
  const summarised = (site.buildings?.length ?? 0) > limit('siteBuildingsListed')
  const nearest = summarised ? nearestApart(site.apart ?? []) : null
  const figures = siteFigures(plan, site)
  // ARE-129: consecutive street edges that run on as one frontage, named once.
  const frontages = boundary === null || boundary.problem !== null ? [] : streetFrontages(boundary.edges)
  const frontageOf = frontageOfEdge(frontages)

  if (boundary === null) {
    lines.push('The site states no boundary, so no distance to it and no plot coverage are measured: set it with grid_set_site (boundary, or plot_width and plot_depth), or write \'plot <width> x <depth>\' or \'site boundary x,y ...\' in rooms text.')
  } else if (boundary.problem !== null) {
    lines.push(`The site's boundary is not one closed shape (${boundary.problem}), so no distance to it and no plot coverage are measured.`)
  } else {
    const streets = boundary.edges.filter((e) => e.street)
    const streetName = (e: (typeof streets)[number]): string => (e.streetName === null ? '' : `, ${JSON.stringify(e.streetName)}`)
    const onStreet = streets.flatMap((e) => {
      const f = frontageOf.get(e.edge)
      if (f === undefined) return [`edge ${e.edge} (${e.name}${streetName(e)})`]
      return f.edges[0] === e.edge ? [english(said('site.frontage.street', { first: f.edges[0]!, last: f.edges.at(-1)!, length: L(f.length), street: streetName(e) }))] : []
    })
    lines.push(`The plot: ${A(boundary.area)}${acresText(boundary.area, display)} inside a boundary of ${boundary.edges.length} edges; ${streets.length === 0 ? 'no edge is said to be on a street' : `on the street: ${onStreet.join(', ')}`}.`)
    if (site.footprint === null) lines.push(`Plot coverage and the distances to the boundary were not measured: ${site.why ?? 'the building has no outline'}`)
    else {
      if (site.coverage !== null && site.covered !== null) lines.push(`Plot coverage: ${percentText(site.coverage)}, the building's ${A(site.covered)} on the ${A(boundary.area)} plot.`)
      const open = site.withOpen
      if (open !== null && open.coverage !== null && open.covered !== null) lines.push(`With the open outdoor space counted as building: ${percentText(open.coverage)}, ${A(open.covered)} on the ${A(boundary.area)} plot.`)
      lines.push(coverageCountsLine(plan))
      if (boundary.edges.some((e) => e.setback !== null)) lines.push(FIGURES_HEADING)
      lines.push('From each edge of the boundary, the least distance to the building:')
      // CNT-56: on a plan that names buildings, each edge names the building nearest it.
      for (const at of site.edges) {
        // ARE-129: a frontage once, at its nearest edge.
        const f = frontageOf.get(at.edge.edge)
        if (f !== undefined && frontageNearest(f, site.edges) !== at) continue
        const where = f === undefined ? undefined : english(said('site.frontage.where', { first: f.edges[0]!, last: f.edges.at(-1)!, length: L(f.length), edge: at.edge.edge }))
        lines.push(`  ${edgeLine(at, L, site.withOpen?.edges.find((o) => o.edge.edge === at.edge.edge), where)}${at.building === undefined ? '' : ` ${english(said('site.edge.nearest', { building: name(called(at.building)) }))}`}`)
      }
      if (summarised && site.buildings !== undefined) {
        lines.push(english(said('site.summary.heading', { count: site.buildings.length })))
        for (const b of site.buildings) lines.push(`  ${summaryLine(b, boundary.edges, nearest!.get(b.id), L, A, called)}`)
      }
      if (!summarised) lines.push(english(said('site.faces.heading')))
      if (!summarised) for (const face of site.faces) lines.push(`  ${english(faceLine(face, boundary.edges[face.edge - 1]!.name, L, called))}`)
      // LVL-23: each building the plan names, on its own.
      if (site.buildings !== undefined && !summarised) {
        lines.push(english(said('site.buildings.heading')))
        for (const b of site.buildings) lines.push(`  ${english(buildingSiteLine(b, L, A))}`)
      }
      // CNT-56: how far the buildings stand apart.
      if (site.apart !== undefined && site.apart.length > 0 && !summarised) {
        lines.push(english(said('site.apart.heading')))
        for (const p of site.apart) {
          const pair = { a: name(called(p.a)), b: name(called(p.b)) }
          lines.push(`  ${english(p.distance <= 0 ? said('site.apart.touch', pair) : said('site.apart.line', { ...pair, distance: L(p.distance) }))}`)
        }
      }
    }
  }
  // CNT-56: the site's figures, always: the whole site, then each building on its own.
  lines.push(english(said('site.figures.heading')))
  for (const f of [figures.site, ...figures.buildings]) lines.push(`  ${english(siteFigureLine(f, display, percentText))}`)
  lines.push(english(said('site.figures.rule')))
  // WRT-90: the site's things measured, for an estimate of the external works, and where they stand.
  const measured = siteThingMeasures(plan, site)
  if (things.length > 0) lines.push(english(said('site.things.line', { things: siteThingsText(things) })))
  lines.push(...worksLines(measured, things, L, A))
  // VEW-91: the ponds and lakes, measured.
  const water = waterAnswer(plan, display, options.levels)
  lines.push(...water.lines)
  // ARE-130: the building and the things that stand in or over the water.
  const placed = waterPlacing(plan, site.footprint?.pieces ?? null)
  if (placed.length > 0) {
    lines.push(english(said('site.waterPlacing.heading')))
    for (const p of placed) {
      const area = A(p.area)
      const water = name(p.waterLabel)
      if (p.what === 'building') {
        lines.push(`  ${english(said('line.plan/building-in-water.says', { said: said('line.part.waterPlacing.footprint', { area, water }) }))}.`)
        continue
      }
      const label = said('line.part.siteThing.named', { kind: said(`diff.massing.kind.${p.kind!}`), id: name(p.id) })
      const how = said('line.part.waterPlacing.over', { area, water })
      lines.push(`  ${english(p.piles ? said('site.waterPlacing.piles', { label, said: how }) : said('line.plan/site-thing-over-water.says', { label, said: how }))}.`)
    }
  }
  // ARE-90: the garden's levels.
  const levels = levelsAnswer(plan, display)
  lines.push(...levels.lines)
  // ARE-91: the site's named datums, and every floor's finished floor against them.
  const datums = datumAnswer(plan, display)
  lines.push(...datums.lines)

  const data = {
    measures: 'geometry, set against the person\'s own set-backs',
    ...northData(facing),
    boundary:
      boundary === null
        ? null
        : {
            area: round(boundary.area),
            acres: round(boundary.area / M2_PER_ACRE),
            problem: boundary.problem,
            edges: boundary.edges.map((e) => {
              const at = site.edges.find((d) => d.edge.edge === e.edge)
              const withOpenAt = site.withOpen?.edges.find((d) => d.edge.edge === e.edge)
              return {
                edge: e.edge,
                from: [round(e.from.x), round(e.from.y)],
                to: [round(e.to.x), round(e.to.y)],
                length: round(e.length),
                faces: e.faces,
                bearing: round(e.bearing),
                street: e.street,
                name: e.name,
                setback: e.setback,
                distance: at === undefined ? null : round(at.distance),
                distanceWithOpenOutdoor: withOpenAt === undefined ? null : round(withOpenAt.distance),
                past: at === undefined ? null : round(at.past),
                short: at?.short == null ? null : round(at.short),
                face: at?.face ?? null,
                floor: at?.floor ?? null,
                ...(at?.building === undefined ? {} : { building: at.building }),
              }
            }),
          },
    setbacksAre: FIGURES_HEADING,
    // ARE-129: the street frontages of two edges or more, each with its nearest edge.
    ...(frontages.length === 0 ? {} : { frontages: frontages.map((f) => frontageData(f, site.edges)) }),
    footprint: site.footprint === null ? null : { area: round(site.footprint.area), floors: site.footprint.floors },
    why: site.why,
    coverage: site.coverage === null || site.covered === null || boundary === null ? null : { ratio: round(site.coverage), percent: percentText(site.coverage), covered: round(site.covered), plot: round(boundary.area), ...(site.withOpen === null ? {} : { openOutdoorLeftOut: true }) },
    coverageWithOpenOutdoor: site.withOpen === null || site.withOpen.coverage === null || site.withOpen.covered === null || boundary === null ? null : { ratio: round(site.withOpen.coverage), percent: percentText(site.withOpen.coverage), covered: round(site.withOpen.covered), plot: round(boundary.area) },
    faces: site.faces.map(faceData),
    // CNT-56: always, for the whole site and each building.
    figures: { plot: figures.plot === null ? null : round(figures.plot), site: siteFigureData(figures.site), buildings: figures.buildings.map(siteFigureData) },
    things: things.map((t) => {
      const f = measured.things.find((m) => m.id === t.id)
      const r = (v: number | null | undefined): number | null => (v === null || v === undefined ? null : round(v))
      return { id: t.id, kind: t.kind, ...(t.label === undefined ? {} : { label: t.label }), length: r(f?.length), area: r(f?.area), ...(t.bays === undefined ? {} : { bays: t.bays }) }
    }),
    ...(things.length === 0
      ? {}
      : {
          estimate: measured.estimate.map((e) => ({ group: e.group, by: e.by, unit: e.by === 'length' ? 'm' : 'm²', total: round(e.total), things: e.things })),
          bays: measured.bays,
          softRemainder: measured.softRemainder === null ? null : round(measured.softRemainder),
          placing: measured.placing.map((p) => ({ id: p.id, kind: p.kind, what: p.what, amount: round(p.amount) })),
        }),
    ...(water.data.length === 0 ? {} : { water: water.data }),
    ...(placed.length === 0 ? {} : { waterPlacing: placed.map((p) => ({ what: p.what, water: p.water, ...(p.what === 'thing' ? { id: p.id, kind: p.kind, piles: p.piles } : {}), area: round(p.area) })) }),
    ...(levels.data === null ? {} : { levels: levels.data }),
    ...(datums.data === null ? {} : { datums: datums.data }),
    // LVL-23: only on a plan that names buildings.
    ...(site.buildings === undefined
      ? {}
      : {
          buildings: site.buildings.map((b) => ({
            id: b.id,
            name: b.name,
            footprint: b.footprint === null ? null : { area: round(b.footprint.area), floors: b.footprint.floors },
            why: b.why,
            ...(b.rest === true ? { rest: true } : {}),
            edges: b.edges.map((at) => ({ edge: at.edge.edge, distance: round(at.distance), past: round(at.past), short: at.short === null ? null : round(at.short), face: at.face, floor: at.floor })),
            faces: b.faces.map(faceData),
            coverage: b.coverage === null ? null : round(b.coverage),
          })),
          // CMD-100: on a site of many buildings, each building's nearest, the pair once.
          apart: (nearest === null ? site.apart ?? [] : [...new Set(nearest.values())]).map((p) => ({ a: p.a, b: p.b, distance: round(p.distance) })),
          ...(nearest === null ? {} : { apartListed: 'nearest' }),
        }),
  }
  return { lines, data }
}

/** WRT-90: the external works as drawn, a line per group, the bays, the soft remainder and where things stand. */
function worksLines(measured: SiteThingMeasures, things: readonly { readonly kind: string }[], L: (v: number) => string, A: (v: number) => string): string[] {
  if (things.length === 0) return []
  const lines: string[] = []
  if (measured.estimate.length > 0 || measured.bays !== null) {
    lines.push(english(said('site.estimate.heading')))
    for (const e of measured.estimate) lines.push(`  ${english(said(`site.estimate.${e.group}`, { total: e.by === 'length' ? L(e.total) : A(e.total), count: e.things.length }))}`)
    if (measured.bays !== null) lines.push(`  ${english(said('site.estimate.bays', { count: measured.bays }))}`)
    else if (things.some((t) => t.kind === 'parking')) lines.push(`  ${english(said('site.estimate.noBays'))}`)
  }
  if (measured.softRemainder !== null) lines.push(english(said('site.soft.line', { area: A(measured.softRemainder) })))
  if (measured.placing.length > 0) {
    lines.push(english(said('site.placing.heading')))
    for (const p of measured.placing) {
      const thing = said('line.part.siteThing.named', { kind: said(`diff.massing.kind.${p.kind}`), id: name(p.id) })
      const key = p.what === 'under' ? 'line.plan/site-thing-under-building.says' : p.what === 'past' ? 'line.plan/site-thing-past-boundary.says' : 'line.plan/site-canopy-over-building.says'
      const why = p.what === 'past' ? L(p.amount) : p.what === 'canopy' ? english(said('line.part.siteThing.canopy', { area: areaFigure(p.amount) })) : p.amount === 0 ? english(said('line.part.siteThing.underPoint')) : english(said('line.part.siteThing.underArea', { area: areaFigure(p.amount) }))
      lines.push(`  ${english(said(key, { label: thing, said: why }))}.`)
    }
  }
  return lines
}

/** CNT-56: a face as data: where it stops, the edge beyond, its building and its curve. */
function faceData(f: FootprintFace): Record<string, unknown> {
  return {
    face: f.face,
    ...(f.building === undefined ? {} : { building: f.building }),
    from: [round(f.from.x), round(f.from.y)],
    to: [round(f.to.x), round(f.to.y)],
    length: round(f.length),
    faces: f.faces,
    edge: f.edge,
    distance: round(f.distance),
    stops: f.stops,
    at: f.at,
    toEdge: f.toEdge === null ? null : round(f.toEdge),
    curve: f.curve === null ? null : { ...f.curve, radius: round(f.curve.radius) },
  }
}

/** CNT-56: one face: how far square to it, to the edge in front or the first building on the way, named by its building on a plan that names them. */
function faceLine(f: FootprintFace, edge: string, L: (v: number) => string, called: (id: string) => string): Said {
  const which = f.curve === null
    ? said('site.face.straight', { faces: f.faces })
    : f.curve.closed
      ? said('site.face.round', { radius: L(f.curve.radius) })
      : said('site.face.curved', { radius: L(f.curve.radius), from: f.curve.from, to: f.curve.to })
  const face = f.building === undefined ? which : said('site.face.of', { building: name(called(f.building)), face: which })
  const values = { face, length: L(f.length), distance: L(f.distance), edge }
  if (f.at === null) return said('site.face.edge', values)
  const other = name(called(f.at))
  return f.toEdge === null ? said('site.face.stopsNoEdge', { ...values, other }) : said('site.face.stops', { ...values, other, beyond: L(f.toEdge) })
}

/** CMD-100: each building's nearest other building, by id; a pair is the same record for both. */
function nearestApart(apart: readonly BuildingsApart[]): Map<string, BuildingsApart> {
  const out = new Map<string, BuildingsApart>()
  for (const p of apart) {
    for (const id of [p.a, p.b]) {
      const known = out.get(id)
      if (known === undefined || p.distance < known.distance) out.set(id, p)
    }
  }
  return out
}

/** CMD-100: one building of a large site in one line: its footprint and nearest edge, its nearest face, its nearest building. */
function summaryLine(b: BuildingSite, edges: readonly BoundaryEdge[], near: BuildingsApart | undefined, L: (v: number) => string, A: (v: number) => string, called: (id: string) => string): string {
  const parts: Said[] = [buildingSiteLine(b, L, A)]
  if (b.footprint !== null) {
    const face = b.faces.reduce<FootprintFace | null>((best, f) => (best === null || f.distance < best.distance ? f : best), null)
    if (face === null) parts.push(said('site.summary.noFaces'))
    else parts.push(said('site.summary.faces', { count: b.faces.length, faces: face.faces, distance: L(face.distance), front: face.at === null ? edges[face.edge - 1]?.name ?? '' : name(called(face.at)) }))
  }
  if (near !== undefined) {
    const other = name(called(near.a === b.id ? near.b : near.a))
    parts.push(near.distance <= 0 ? said('site.summary.touches', { other }) : said('site.summary.nearest', { other, distance: L(near.distance) }))
  }
  return parts.map((part) => english(part)).join(' ')
}

/** LVL-23: one building on its own: its footprint and the edge it comes nearest, or why it was not measured. */
function buildingSiteLine(b: BuildingSite, L: (v: number) => string, A: (v: number) => string): Said {
  const building = name(b.name)
  if (b.footprint === null) return said('site.building.none', { building, why: b.why ?? '' })
  const near = [...b.edges].sort((x, y) => (y.past - x.past) || (x.distance - y.distance))[0]
  if (near === undefined) return said('site.building.area', { building, area: A(b.footprint.area) })
  if (near.past > 0) return said('site.building.past', { building, area: A(b.footprint.area), past: L(near.past), edge: near.edge.name })
  return said('site.building.near', { building, area: A(b.footprint.area), distance: L(near.distance), edge: near.edge.name })
}

/** ARE-129: a street frontage as data: its edges, its length and the building against its nearest edge. */
function frontageData(f: Frontage, edges: readonly EdgeDistance[]): Record<string, unknown> {
  const near = frontageNearest(f, edges)
  return {
    edges: f.edges,
    length: round(f.length),
    nearest: near?.edge.edge ?? null,
    distance: near === undefined ? null : round(near.distance),
    past: near === undefined ? null : round(near.past),
    short: near?.short == null ? null : round(near.short),
  }
}

/** One edge: its distance, the set-back asked for beside it, and how far short it falls. ARE-129: `named`, a frontage's words in place of the edge's. */
function edgeLine(at: EdgeDistance, L: (v: number) => string, open?: EdgeDistance, named?: string): string {
  const { edge } = at
  const where = named ?? `Edge ${edge.edge}${edge.street ? ', on the street' : ''}`
  const asked = edge.setback
  const figure = asked === null ? 'no set-back asked' : asked.source === 'assumed' ? `${L(asked.distance)} is assumed for you, to confirm` : `you asked for ${L(asked.distance)}`
  if (at.past > 0) return `${where}: the building reaches ${L(at.past)} over ${edge.name}, out of the plot; ${figure}.`
  const short = at.short === null ? '' : `: ${L(at.short)} short`
  const beside = open === undefined || Math.abs(open.distance - at.distance) < 0.0005 ? '' : `; ${open.past > 0 ? `the open outdoor space reaches ${L(open.past)} over it` : `${L(open.distance)} to the open outdoor space`}`
  return `${where}: ${L(at.distance)} from ${edge.name}${open === undefined ? '' : ' (the enclosed building)'}${beside}; ${figure}${short}.`
}

/**
 * The plot in a line or two for `grid describe`, on a plan whose site states a boundary or things:
 * its area and coverage, and the edge the building comes nearest, with the set-back asked for it.
 * A person's form names no id; an agent's names the edge by number and points to the full answer.
 */
export function siteDescription(plan: FloorPlan, audience: 'person' | 'agent'): string[] {
  const things = plan.site?.things ?? []
  if (plan.site?.boundary === undefined && things.length === 0) return []
  const site = siteMeasures(plan)
  const M = (v: number): string => `${metresText(v)} m`
  const lines: string[] = []
  const boundary = site.boundary
  if (boundary !== null && boundary.problem === null) {
    const near = [...site.edges].sort((a, b) => a.distance - b.distance)[0]
    const area = `${areaFigure(boundary.area)} m²`
    const coverage = site.coverage === null ? null : percentText(site.coverage)
    if (audience === 'person') {
      const nearText = near === undefined ? '' : near.past > 0 ? `; the building reaches ${M(near.past)} over ${near.edge.name}` : `; its nearest edge is ${near.edge.name}, ${M(near.distance)} away${near.edge.setback === null ? '' : `, where ${M(near.edge.setback.distance)} was asked`}`
      lines.push(`The plot: ${area}${coverage === null ? '' : `, ${coverage} of it covered by the building`}${nearText}.`)
    } else {
      const nearText = near === undefined ? '' : `; nearest edge ${near.edge.edge} (${near.edge.faces}) at ${M(near.past > 0 ? 0 : near.distance)}${near.past > 0 ? `, ${M(near.past)} over it` : ''}${near.edge.setback === null ? '' : `, set-back asked ${M(near.edge.setback.distance)}`}`
      lines.push(`Site: plot ${area}${coverage === null ? '' : `, coverage ${coverage}`}${nearText}. grid_measure what=site gives every edge and face.`)
    }
  } else if (boundary !== null) lines.push(`The site's boundary is not one closed shape, so nothing is measured from it.`)
  if (things.length > 0) lines.push(`${audience === 'person' ? 'On the site' : 'Site things'}: ${siteThingsText(things)}.`)
  return lines
}
