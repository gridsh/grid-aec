/**
 * The site's changes (CNT-41): the plot, its streets and set-backs, north and where the building
 * is on the earth (`setSite`, `grid_set_site`), and the site's things added, moved, resized and
 * removed (`changeSiteThing`, `grid_change_site`). Each is a patch of the plan's own fields, as
 * every change is, refused with nothing written when the site it would leave could not be read
 * (`SiteSchema`), naming the field. A thing moved or resized is changed in the file's own record
 * (`parts`), so it keeps every field as written.
 *
 * Sides are the drawing's, as in rooms text and every edit (C4: north is up the drawing); the
 * reading of them is rooms text's own (`rooms/site.ts`), so the two read a side the same way.
 */
import { areaText, groundSurface, levelText, metresText, pointInPolygon, SITE_THING_WORDS, tolerance, waterFigures } from '@ongrid/floorplan/geometry'
import { METRES } from '@ongrid/floorplan/types/units'
import { levelsAnswer } from '../quantities/site'
import { northWordsOf, plotCorners, siteEdges, type SetbackWords } from '@ongrid/floorplan/rooms'
import { SiteSchema, SiteThingSchema, WaterBodySchema, boundaryEdgeCount, type FallToward, type FloorPlan, type LaneDirection, type Site, type SiteThing, type SiteThingKind, type WaterBody } from '@ongrid/floorplan/types/floorplan'
import { english, name, said as sentence } from '@ongrid/floorplan/messages'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'
import { textProblem } from '../command/planText'

type Pair = [number, number]

/** The fields `grid_set_site` can take out. */
export const SITE_FIELDS = ['boundary', 'streets', 'setbacks', 'north', 'origin', 'location', 'elevation', 'ground', 'groundSides', 'fall', 'groundEdges', 'spotLevels', 'breaklines', 'pads', 'country', 'address', 'name', 'things', 'water'] as const
export type SiteField = (typeof SITE_FIELDS)[number]

export interface SiteRequest {
  readonly boundary?: readonly Pair[]
  readonly plot?: { readonly width: number; readonly depth: number; readonly at?: Pair }
  readonly streets?: readonly (number | { readonly side: string })[]
  /** VEW-88: the streets' names, each on an edge or the edges facing a side; replaces the names. */
  readonly streetNames?: readonly { readonly where: number | { readonly side: string }; readonly name: string }[]
  readonly setbacks?: readonly SetbackWords[]
  readonly north?: number
  readonly origin?: Pair
  readonly latitude?: number
  readonly longitude?: number
  readonly elevation?: number
  readonly ground?: number
  /** CNT-49: the ground at the building's sides, a fall, and the ground along edges of the plot. */
  readonly groundSides?: Partial<Record<'north' | 'east' | 'south' | 'west', number>>
  readonly fall?: { readonly slope: number; readonly toward: FallToward }
  readonly groundEdges?: readonly { readonly edge: number; readonly start: number; readonly end?: number }[]
  /** VEW-86: the ground's level at points of the plan; a level at a point already stated replaces it. */
  readonly spotLevels?: readonly { readonly at: Pair; readonly level: number }[]
  /** LVL-30: the breaklines, each its points with a level at each; replaces the breaklines, [] for none. */
  readonly breaklines?: readonly { readonly points: readonly (readonly [number, number, number])[] }[]
  /** LVL-30: the level pads, each its corners and its level; replaces the pads, [] for none. */
  readonly pads?: readonly { readonly points: readonly Pair[]; readonly level: number }[]
  readonly country?: string
  /** CNT-50: the site's address and its own name, kept as written and never looked up. */
  readonly address?: string
  readonly name?: string
  readonly remove?: readonly SiteField[]
}

const M = (v: number): string => `${metresText(v)} m`
/** A point as rooms text writes one: to the millimetre, no trailing zeros. */
const short = (v: number): string => String(Math.round(v * 1000) / 1000 + 0)
const P = (p: readonly number[]): string => `${short(p[0]!)},${short(p[1]!)}`

/** The building's walls' outside faces, as a box; null when it has no walls. */
function wallExtent(plan: FloorPlan): readonly [number, number, number, number] | null {
  if (plan.walls.length === 0) return null
  const ends = plan.walls.flatMap((w) => [w.start, w.end].map((p) => [p[0], p[1], w.thickness / 2] as const))
  return [Math.min(...ends.map((e) => e[0] - e[2])), Math.min(...ends.map((e) => e[1] - e[2])), Math.max(...ends.map((e) => e[0] + e[2])), Math.max(...ends.map((e) => e[1] + e[2]))]
}

/** The first thing the schema finds wrong with a site, as `site.<field> <what>`; null when none. */
function siteProblem(site: Record<string, unknown>): string | null {
  const checked = SiteSchema.safeParse(site)
  if (checked.success) return null
  const issue = checked.error.issues[0]!
  const where = ['site', ...issue.path].map((p) => (typeof p === 'number' ? `[${p}]` : p)).join('.').replace(/\.\[/g, '[')
  return `${where} ${issue.message}`
}

const setbackText = (s: NonNullable<Site['setbacks']>[number]): string =>
  `${M(s.distance)} from ${s.from === 'all' ? 'every edge' : s.from === 'street' ? 'the street edges' : `edge ${s.from}`}${s.source === 'assumed' ? ', assumed for the person to confirm' : ''}`

/** VEW-88: the street names whose edges are no longer on a street taken out, each said in `notKept`. */
function keepStreetNames(site: Record<string, unknown>, notKept: string[]): void {
  const names = site['streetNames'] as NonNullable<Site['streetNames']> | undefined
  if (names === undefined) return
  const streets = new Set((site['streets'] as number[] | undefined) ?? [])
  const kept = names.filter((n) => streets.has(n.edge))
  for (const n of names.filter((n) => !streets.has(n.edge))) notKept.push(`the street name ${JSON.stringify(n.name)} on edge ${n.edge}, which is no longer on a street`)
  if (kept.length === 0) delete site['streetNames']
  else site['streetNames'] = kept
}

/** VEW-88: the streets' names set in place of the site's, each edge named put on a street. */
function setStreetNames(site: Record<string, unknown>, asked: NonNullable<SiteRequest['streetNames']>, said: string[]): void {
  const points = site['boundary'] as Pair[] | undefined
  if (asked.length > 0 && points === undefined) throw new EditRefused("A street's name is on an edge of the plot's boundary, which the site does not state: give boundary, or plot_width and plot_depth, with it.")
  const named = new Map<number, string>()
  for (const { where, name } of asked) {
    const which = typeof where === 'number' ? `edge ${where}` : `the ${where.side} side`
    if (name.trim() === '') throw new EditRefused(`The street name for ${which} is empty: give the street's name after the edge, as "2 Harbour Road".`)
    const problem = textProblem(name, 'name')
    if (problem !== null) throw new EditRefused(`The street name for ${which} ${problem}.`)
    let edges: number[]
    try {
      edges = siteEdges(points!, [where], []).streets
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new EditRefused(error.message.replace(/^./, (c) => c.toUpperCase()))
      throw error
    }
    for (const edge of edges) {
      const before = named.get(edge)
      if (before !== undefined && before !== name) throw new EditRefused(`Edge ${edge} is given two street names, ${JSON.stringify(before)} and ${JSON.stringify(name)}: give it one.`)
      named.set(edge, name)
    }
  }
  const streets = new Set((site['streets'] as number[] | undefined) ?? [])
  const added = [...named.keys()].filter((edge) => !streets.has(edge)).sort((a, b) => a - b)
  if (added.length > 0) {
    site['streets'] = [...streets, ...added].sort((a, b) => a - b)
    said.push(`Put edge ${added.join(' and ')} on the street, to carry ${added.length === 1 ? 'its name' : 'their names'}.`)
  }
  const names = [...named].sort((a, b) => a[0] - b[0]).map(([edge, name]) => ({ edge, name }))
  if (names.length === 0) delete site['streetNames']
  else site['streetNames'] = names
  said.push(names.length === 0 ? 'No street has a name now.' : `The streets' names: ${names.map((n) => `edge ${n.edge} on ${JSON.stringify(n.name)}`).join(', ')}.`)
}

/** The plot, its streets and set-backs, north and where the building is, set or taken out. */
export function setSite(survey: Survey, request: SiteRequest): Patch {
  const plan = survey.plan
  const site: Record<string, unknown> = { ...(plan.site ?? {}) }
  let north: number | null | undefined
  const said: string[] = []
  const notKept: string[] = []
  const guessed: string[] = []
  const gives = Object.entries(request).filter(([k, v]) => v !== undefined && k !== 'remove').length
  if (gives === 0 && (request.remove ?? []).length === 0) {
    throw new EditRefused('Give the plot (boundary, or plot_width and plot_depth), streets, setbacks, north, origin, latitude and longitude, elevation, ground, country, address or site_name to set, or remove to take one out.')
  }
  for (const field of request.remove ?? []) {
    if (field === 'north') {
      north = null
      said.push('Took north out: the ways are read with north up the drawing again, said as not known.')
      continue
    }
    const keys = field === 'location' ? ['latitude', 'longitude'] : field === 'boundary' ? ['boundary', 'streets', 'streetNames', 'setbacks', 'groundEdges'] : field === 'streets' ? ['streets', 'streetNames'] : [field]
    for (const key of keys) delete site[key]
    said.push(field === 'boundary' ? "Took the plot's boundary out, with its streets and set-backs, which are measured from it." : `Took the site's ${field} out.`)
  }
  if (request.boundary !== undefined && request.plot !== undefined) throw new EditRefused('Give the plot as boundary or as plot_width and plot_depth, not both.')
  let boundary: Pair[] | null = null
  if (request.plot !== undefined) {
    let at = request.plot.at
    if (at === undefined) {
      const extent = wallExtent(plan)
      if (extent === null) throw new EditRefused('The plan has no walls to centre the plot on: give plot_x and plot_y, its south-west corner.')
      at = [(extent[0] + extent[2] - request.plot.width) / 2, (extent[1] + extent[3] - request.plot.depth) / 2]
      guessed.push(`the plot's place: centred on the building, its south-west corner at ${P(plotCorners(request.plot.width, request.plot.depth, at)[0]!)}. Give plot_x and plot_y to place it where it is.`)
    }
    boundary = plotCorners(request.plot.width, request.plot.depth, at)
  } else if (request.boundary !== undefined) boundary = request.boundary.map((p) => [p[0], p[1]])
  if (boundary !== null) {
    site['boundary'] = boundary
    const edges = boundaryEdgeCount(boundary)
    // The streets and set-backs that still name one of its edges stay, unless the call gives its own.
    if (request.streets === undefined && Array.isArray(site['streets'])) {
      const streets = site['streets'] as number[]
      const kept = streets.filter((e) => e <= edges)
      if (kept.length < streets.length) notKept.push(`the street on edge ${streets.filter((e) => e > edges).join(' and ')}, which the new boundary does not have`)
      if (kept.length === 0) delete site['streets']
      else site['streets'] = kept
    }
    if (request.setbacks === undefined && Array.isArray(site['setbacks'])) {
      const setbacks = site['setbacks'] as NonNullable<Site['setbacks']>
      const kept = setbacks.filter((s) => typeof s.from !== 'number' || s.from <= edges)
      if (kept.length < setbacks.length) notKept.push(`the set-back from edge ${setbacks.filter((s) => typeof s.from === 'number' && s.from > edges).map((s) => s.from).join(' and ')}, which the new boundary does not have`)
      if (kept.length === 0) delete site['setbacks']
      else site['setbacks'] = kept
    }
    said.push(`Set the plot's boundary: ${edges} corners, ${boundary.map(P).join(' ')}, edge 1 from the first to the second.`)
  }
  if (request.streets !== undefined || request.setbacks !== undefined) {
    const points = site['boundary'] as Pair[] | undefined
    if (points === undefined) throw new EditRefused('Streets and set-backs are measured from the plot\'s boundary, which the site does not state: give boundary, or plot_width and plot_depth, with them.')
    let edged: ReturnType<typeof siteEdges>
    try {
      edged = siteEdges(points, request.streets ?? [], request.setbacks ?? [])
    } catch (error) {
      // Rooms text's reading of a side, refused in its words.
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new EditRefused(error.message.replace(/^./, (c) => c.toUpperCase()))
      throw error
    }
    if (request.streets !== undefined) {
      if (edged.streets.length === 0) delete site['streets']
      else site['streets'] = edged.streets
      said.push(edged.streets.length === 0 ? 'No edge is on a street now.' : `On the street: edge ${edged.streets.join(' and ')}.`)
    }
    if (request.setbacks !== undefined) {
      if (edged.setbacks.length === 0) delete site['setbacks']
      else site['setbacks'] = edged.setbacks
      said.push(edged.setbacks.length === 0 ? 'No set-back is asked now.' : `Set-backs asked, the person's own figures: ${edged.setbacks.map(setbackText).join('; ')}.`)
    }
  }
  // VEW-88: a street's name stays while its edge is on a street, then the names asked are set.
  keepStreetNames(site, notKept)
  if (request.streetNames !== undefined) setStreetNames(site, request.streetNames, said)
  if (request.north !== undefined) {
    north = request.north
    said.push(`North: ${northWordsOf(request.north)}.`)
  }
  if (request.origin !== undefined) {
    site['origin'] = [request.origin[0], request.origin[1]]
    said.push(`The plan's point ${P(request.origin)} is the one placed on the earth.`)
  }
  if (request.latitude !== undefined || request.longitude !== undefined) {
    if (request.latitude === undefined || request.longitude === undefined) throw new EditRefused('Give latitude and longitude together: one alone places nothing.')
    site['latitude'] = request.latitude
    site['longitude'] = request.longitude
    said.push(`Where it is: latitude ${request.latitude}, longitude ${request.longitude}${site['origin'] === undefined ? ', placed nowhere on the drawing until origin names the point it is' : ''}.`)
  }
  if (request.elevation !== undefined) {
    site['elevation'] = request.elevation
    said.push(`Its height above sea level: ${M(request.elevation)}.`)
  }
  if (request.ground !== undefined) {
    site['ground'] = request.ground
    said.push(`The ground outside: ${M(request.ground)} from the ground floor's floor level.`)
  }
  // CNT-49: the ground on a slope.
  if (request.groundSides !== undefined) {
    site['groundSides'] = { ...((site['groundSides'] as object | undefined) ?? {}), ...request.groundSides }
    said.push(`The ground at the building's sides: ${Object.entries(site['groundSides'] as Record<string, number>).map(([side, level]) => `${side} ${M(level)}`).join(', ')}.`)
  }
  if (request.fall !== undefined) {
    site['fall'] = { slope: request.fall.slope, toward: request.fall.toward }
    said.push(`The ground falls ${short(request.fall.slope)}% toward the ${request.fall.toward}.`)
  }
  if (request.groundEdges !== undefined) {
    if (site['boundary'] === undefined) throw new EditRefused("The ground along an edge is read from the plot's boundary, which the site does not state: give boundary, or plot_width and plot_depth, with it.")
    const others = ((site['groundEdges'] as NonNullable<Site['groundEdges']> | undefined) ?? []).filter((g) => !request.groundEdges!.some((r) => r.edge === g.edge))
    const edges = [...others, ...request.groundEdges.map((g) => ({ edge: g.edge, start: g.start, ...(g.end === undefined ? {} : { end: g.end }) }))].sort((a, b) => a.edge - b.edge)
    if (edges.length === 0) delete site['groundEdges']
    else site['groundEdges'] = edges
    for (const g of request.groundEdges) said.push(`The ground along edge ${g.edge}: ${M(g.start)}${g.end === undefined ? '' : ` at its first corner, ${M(g.end)} at its second`}.`)
  }
  // VEW-86: the ground's level at points of the plan.
  if (request.spotLevels !== undefined) {
    const same = (a: readonly number[], b: readonly number[]): boolean => a[0] === b[0] && a[1] === b[1]
    const others = ((site['spotLevels'] as NonNullable<Site['spotLevels']> | undefined) ?? []).filter((s) => !request.spotLevels!.some((r) => same(r.at, s.at)))
    const given = request.spotLevels.filter((r, i) => !request.spotLevels!.slice(i + 1).some((later) => same(later.at, r.at)))
    site['spotLevels'] = [...others, ...given.map((r) => ({ at: [r.at[0], r.at[1]], level: r.level }))]
    said.push(`The ground's level at ${given.length === 1 ? 'one point' : `${given.length} points`}: ${given.map((r) => `${P(r.at)} ${M(r.level)}`).join(', ')}.`)
  }
  // LVL-30: the breaklines and the level pads, each list replaced.
  if (request.breaklines !== undefined) {
    if (request.breaklines.length === 0) delete site['breaklines']
    else site['breaklines'] = request.breaklines.map((line) => ({ points: line.points.map((p) => [p[0], p[1], p[2]]) }))
    said.push(
      request.breaklines.length === 0
        ? 'No breakline now.'
        : `The ground bends along ${request.breaklines.length === 1 ? 'one breakline' : `${request.breaklines.length} breaklines`}: ${request.breaklines.map((line) => line.points.map((p) => `${P(p)} ${M(p[2])}`).join(' to ')).join('; ')}.`
    )
  }
  if (request.pads !== undefined) {
    if (request.pads.length === 0) delete site['pads']
    else site['pads'] = request.pads.map((pad) => ({ points: pad.points.map((p) => [p[0], p[1]]), level: pad.level }))
    said.push(request.pads.length === 0 ? 'No level pad now.' : `The ground is flat on ${request.pads.length === 1 ? 'one pad' : `${request.pads.length} pads`}: ${request.pads.map((pad) => `${M(pad.level)} over ${pad.points.map(P).join(' ')}`).join('; ')}.`)
  }
  if (request.groundSides !== undefined || request.fall !== undefined || request.groundEdges !== undefined || request.spotLevels !== undefined || request.breaklines !== undefined || request.pads !== undefined) {
    const surface = SiteSchema.safeParse(site).success ? groundSurface({ ...plan, site: site as Site }) : null
    if (surface?.along !== undefined) {
      said.push(`So the ground under the building runs from ${M(surface.low)} to ${M(surface.high)}, through every level stated: every check reads it at each wall, and the sections and elevations draw its profile.`)
      // LVL-30: a level stated inside a pad is not met: the pad is flat at its own level.
      if (surface.offBy > 0 && (site['pads'] as unknown[] | undefined) !== undefined) said.push(`A level stated inside a pad is not met: the pad is flat at its own level, ${M(surface.offBy)} off the furthest.`)
    } else if (surface !== null) {
      said.push(`So the ground under the building runs from ${M(surface.low)} to ${M(surface.high)}${surface.toward === null ? ', level' : `, falling ${Math.round(surface.slope * 10) / 10 + 0}%`}: every check and picture reads it at each wall.`)
      if (surface.offBy > 0) said.push(`The levels given lie on no one even slope: Grid takes the even slope nearest them, ${M(surface.offBy)} off the furthest.`)
    }
  }
  if (request.country !== undefined) {
    site['country'] = request.country
    said.push('Set where it will be built; grid_check applies the figures that hold there.')
  }
  // CNT-50: the site's address and its own name, in the person's words.
  if (request.name !== undefined) {
    site['name'] = request.name
    said.push(english(sentence('edit.site.name', { name: name(request.name) })))
  }
  if (request.address !== undefined) {
    site['address'] = request.address
    said.push(english(sentence('edit.site.address', { address: name(request.address) })))
  }
  const problem = siteProblem(site)
  if (problem !== null) throw new EditRefused(`The site would not be read: ${problem}.`)
  const top: Record<string, unknown> = { site: Object.keys(site).length === 0 ? null : site }
  if (north !== undefined) top['north'] = north
  return { ...emptyPatch(said), plan: top, ...(guessed.length === 0 ? {} : { guessed }), ...(notKept.length === 0 ? {} : { notKept }) }
}

/** What `grid_change_site` does to one of the site's things. */
export const SITE_ACTIONS = ['add', 'move', 'resize', 'remove'] as const
export type SiteAction = (typeof SITE_ACTIONS)[number]

/** VEW-91: what `grid_change_site` adds besides the things: a pond or lake. */
export const WATER_KIND = 'water'

export interface ThingRequest {
  readonly action: SiteAction
  readonly id?: string
  readonly kind?: SiteThingKind | typeof WATER_KIND
  /** VEW-91: a pond's or lake's normal water level, the top of its bank, its bottom, its sides' slope and its shelf. */
  readonly level?: number
  readonly bank?: number
  readonly bottom?: number
  readonly slope?: number
  readonly shelfWidth?: number
  readonly shelfDepth?: number
  readonly points?: readonly Pair[]
  readonly at?: Pair
  readonly by?: Pair
  readonly to?: Pair
  readonly width?: number
  readonly canopy?: number
  readonly height?: number
  /** WRT-90: a car park's bays. */
  readonly bays?: number
  /** ARE-89: a lane's direction and the length of the vehicle it queues. */
  readonly direction?: LaneDirection
  readonly vehicle?: number
  readonly label?: string
  /** ARE-90: the garden's levels: steps' and a path's two, steps' risers, a retaining wall's sides and a pool's depth. */
  readonly levels?: readonly [number, number]
  readonly risers?: number
  readonly sides?: { readonly left: number; readonly right: number }
  readonly depth?: number
  /** ARE-130: stands on piles over water. */
  readonly piles?: boolean
}

/** ARE-90: a thing's levels as the request gives them, for the file. */
function levelFields(request: ThingRequest): Record<string, unknown> {
  return {
    ...(request.level === undefined ? {} : { level: request.level }),
    ...(request.levels === undefined ? {} : { levels: [request.levels[0], request.levels[1]] }),
    ...(request.risers === undefined ? {} : { risers: request.risers }),
    ...(request.sides === undefined ? {} : { sides: { left: request.sides.left, right: request.sides.right } }),
    ...(request.depth === undefined ? {} : { depth: request.depth }),
  }
}

/** ARE-90: a thing's levels in the receipt, the steps or ramp worked out and the wall's held height after it. */
function levelWords(plan: FloorPlan, thing: SiteThing): string[] {
  const told = [
    ...(thing.level === undefined ? [] : [`level ${levelText(thing.level)}`]),
    ...(thing.levels === undefined ? [] : [`levels ${levelText(thing.levels[0])} to ${levelText(thing.levels[1])}`]),
    ...(thing.sides === undefined ? [] : [`ground ${levelText(thing.sides.left)} left and ${levelText(thing.sides.right)} right`]),
    ...(thing.depth === undefined ? [] : [`${M(thing.depth)} deep`]),
  ]
  if (told.length === 0) return []
  const site = { ...(plan.site ?? {}), things: [...(plan.site?.things ?? []).filter((t) => t.id !== thing.id), thing] }
  const worked = levelsAnswer({ ...plan, site } as FloorPlan, METRES, thing.id).lines.map((line) => line.trim())
  return [`Its levels: ${told.join(', ')}.`, ...worked]
}

const word = (kind: SiteThingKind): string => SITE_THING_WORDS[kind][0]

/** Where a thing is, for an answer: its trunk, or its points. */
const placeText = (thing: Pick<SiteThing, 'at' | 'points'>): string => (thing.at !== undefined ? `at ${P(thing.at)}` : `through ${(thing.points ?? []).map(P).join(' ')}`)

/** The middle of a thing: its trunk, or the middle of the box round its points. */
function middleOf(thing: SiteThing): Pair {
  if (thing.at !== undefined) return [thing.at[0], thing.at[1]]
  const xs = (thing.points ?? []).map((p) => p[0])
  const ys = (thing.points ?? []).map((p) => p[1])
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

/** A line when the thing stands outside the plot's boundary, in part or whole; null when it is inside or there is none. */
function outsideLine(plan: FloorPlan, thing: SiteThing): string | null {
  const boundary = plan.site?.boundary
  if (boundary === undefined) return null
  const ring = boundary.map(([x, y]) => ({ x, y }))
  const points = thing.at !== undefined ? [thing.at] : (thing.points ?? [])
  // A point on the boundary is inside it: a fence along it, a gate in it.
  const out = points.filter(([x, y]) => !pointInPolygon({ x, y }, ring) && !onRing(ring, x, y))
  if (out.length === 0) return null
  return `The ${word(thing.kind)} ${thing.id} stands ${out.length === points.length ? 'outside' : 'partly outside'} the plot's boundary.`
}

/** Whether a point is on the boundary: no further from one of its edges than a building may reach past it unseen. */
function onRing(ring: readonly { x: number; y: number }[], x: number, y: number): boolean {
  const near = tolerance('pastBoundary')
  return ring.some((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    const length2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / length2))
    return Math.hypot(x - (a.x + t * (b.x - a.x)), y - (a.y + t * (b.y - a.y))) <= near
  })
}

function checkedThing(thing: Record<string, unknown>): SiteThing {
  const checked = SiteThingSchema.safeParse(thing)
  if (checked.success) return checked.data
  const issue = checked.error.issues[0]!
  throw new EditRefused(`The ${String(thing['kind'])} would not be read: ${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}.`)
}

/** One of the site's things added, moved, resized or removed. */
export function changeSiteThing(survey: Survey, request: ThingRequest): Patch {
  const plan = survey.plan
  // VEW-91: a pond or lake is the site's water, beside its things.
  // ARE-90: a level is any thing's; the rest are a pond's or lake's alone.
  const waterFields = [request.bank, request.bottom, request.slope, request.shelfWidth, request.shelfDepth].some((v) => v !== undefined)
  if (request.kind === WATER_KIND || (request.action !== 'add' && (plan.site?.water ?? []).some((w) => w.id === request.id))) return changeWater(plan, request)
  if (waterFields) throw new EditRefused('bank, bottom, slope, shelf_width and shelf_depth are a pond\'s or lake\'s: give kind water, or the id of one.')
  if (request.kind === undefined && request.action === 'add') throw new EditRefused(`To add a thing, give its kind: ${[...Object.keys(SITE_THING_WORDS), WATER_KIND].join(', ')}.`)
  const kind = request.kind as SiteThingKind | undefined
  const things = plan.site?.things ?? []
  const named = (): SiteThing => {
    if (request.id === undefined) throw new EditRefused(`To ${request.action} a thing, name it by id. ${things.length === 0 ? 'The site has none.' : `The site's things: ${things.slice(0, 20).map((t) => `${t.id} (${word(t.kind)})`).join(', ')}${things.length > 20 ? ` and ${things.length - 20} more` : ''}.`}`)
    const found = things.find((t) => t.id === request.id)
    if (found === undefined) throw new EditRefused(`The site has no thing with the id ${request.id}. ${things.length === 0 ? 'It has none.' : `Its things: ${things.slice(0, 20).map((t) => t.id).join(', ')}${things.length > 20 ? ` and ${things.length - 20} more` : ''}.`}`)
    return found
  }
  const withThings = (list: readonly unknown[]): Patch['plan'] => {
    const site: Record<string, unknown> = { ...(plan.site ?? {}) }
    if (list.length === 0) delete site['things']
    else site['things'] = list
    return { site: Object.keys(site).length === 0 ? null : site }
  }
  const after = (thing: SiteThing, line: string): string[] => [line, ...[outsideLine(plan, thing)].filter((l): l is string => l !== null)]

  if (request.action === 'add') {
    if (kind === undefined) throw new EditRefused(`To add a thing, give its kind: ${Object.keys(SITE_THING_WORDS).join(', ')}.`)
    if (request.by !== undefined || request.to !== undefined) throw new EditRefused('by and to move a thing already on the site; a new one is placed by points or at.')
    let id = request.id
    if (id === undefined) {
      let n = things.filter((t) => t.kind === kind).length + 1
      while (things.some((t) => t.id === `${kind}-${n}`)) n++
      id = `${kind}-${n}`
    } else if (things.some((t) => t.id === id)) throw new EditRefused(`The site has a thing with the id ${id} already: give the new one its own, or move or resize that one.`)
    const thing = checkedThing({
      id,
      kind: kind,
      ...(request.points === undefined ? {} : { points: request.points }),
      ...(request.at === undefined ? {} : { at: request.at }),
      ...(request.width === undefined ? {} : { width: request.width }),
      ...(request.canopy === undefined ? {} : { canopy: request.canopy }),
      ...(request.height === undefined ? {} : { height: request.height }),
      ...(request.bays === undefined ? {} : { bays: request.bays }),
      ...(request.direction === undefined ? {} : { direction: request.direction }),
      ...(request.vehicle === undefined ? {} : { vehicle: request.vehicle }),
      ...(request.label === undefined ? {} : { label: request.label }),
      ...(request.piles === undefined ? {} : { piles: request.piles }),
      ...levelFields(request),
    })
    const size = (thing.width !== undefined ? `, ${M(thing.width)} wide` : thing.canopy !== undefined ? `, its canopy ${M(thing.canopy)} across (its diameter)` : '') + (thing.direction === undefined ? '' : `, ${thing.direction}`) + (thing.piles === true ? ', on piles' : '')
    return { ...emptyPatch([...after(thing, `Added the ${word(thing.kind)} ${thing.id} ${placeText(thing)}${size}.`), ...levelWords(plan, thing)]), plan: withThings([...things, thing]), extra: { thing: id } }
  }

  const thing = named()
  if (request.action === 'remove') {
    return { ...emptyPatch([`Took the ${word(thing.kind)} ${thing.id} off the site.`]), plan: withThings(things.filter((t) => t !== thing)), extra: { thing: thing.id } }
  }
  if (kind !== undefined && kind !== thing.kind) throw new EditRefused(`${thing.id} is a ${word(thing.kind)}; a thing keeps its kind. Remove it and add a ${word(kind)} in its place.`)
  let change: Record<string, unknown>
  let line: string
  if (request.action === 'move') {
    if ((request.by === undefined) === (request.to === undefined)) throw new EditRefused('To move a thing, give by (how far, x,y) or to (where its middle goes, x,y), one of them.')
    const middle = middleOf(thing)
    const [dx, dy] = request.by ?? [request.to![0] - middle[0], request.to![1] - middle[1]]
    const shift = (p: readonly number[]): Pair => [Math.round((p[0]! + dx) * 1e6) / 1e6 + 0, Math.round((p[1]! + dy) * 1e6) / 1e6 + 0]
    change = { ...(thing.at === undefined ? {} : { at: shift(thing.at) }), ...(thing.points === undefined ? {} : { points: thing.points.map(shift) }) }
    const ways = [dx === 0 ? '' : `${M(Math.abs(dx))} ${dx > 0 ? 'east' : 'west'}`, dy === 0 ? '' : `${M(Math.abs(dy))} ${dy > 0 ? 'north' : 'south'}`].filter((w) => w !== '')
    line = `Moved the ${word(thing.kind)} ${thing.id} ${ways.length === 0 ? 'nowhere: it is there already' : ways.join(' and ')} on the drawing, ${placeText({ ...thing, ...change })} now.`
  } else {
    change = {
      ...(request.points === undefined ? {} : { points: request.points }),
      ...(request.at === undefined ? {} : { at: request.at }),
      ...(request.width === undefined ? {} : { width: request.width }),
      ...(request.canopy === undefined ? {} : { canopy: request.canopy }),
      ...(request.height === undefined ? {} : { height: request.height }),
      ...(request.bays === undefined ? {} : { bays: request.bays }),
      ...(request.direction === undefined ? {} : { direction: request.direction }),
      ...(request.vehicle === undefined ? {} : { vehicle: request.vehicle }),
      ...(request.label === undefined ? {} : { label: request.label }),
      ...(request.piles === undefined ? {} : { piles: request.piles }),
      ...levelFields(request),
    }
    if (Object.keys(change).length === 0) throw new EditRefused('To resize a thing, give its width, canopy, height, bays, direction, vehicle, points, at, label, levels or piles: what changes.')
    const was = (key: 'width' | 'canopy' | 'height' | 'vehicle'): string => (thing[key] === undefined ? 'none' : M(thing[key]!))
    const parts = [
      ...(request.width === undefined ? [] : [`width ${was('width')} to ${M(request.width)}`]),
      ...(request.canopy === undefined ? [] : [`canopy ${was('canopy')} to ${M(request.canopy)}`]),
      ...(request.height === undefined ? [] : [`height ${was('height')} to ${M(request.height)}`]),
      ...(request.direction === undefined ? [] : [request.direction]),
      ...(request.vehicle === undefined ? [] : [`vehicle ${was('vehicle')} to ${M(request.vehicle)}`]),
      ...(request.points === undefined && request.at === undefined ? [] : [placeText({ ...thing, ...change } as SiteThing)]),
      ...(request.label === undefined ? [] : ['its label']),
      ...(request.piles === undefined ? [] : [request.piles ? 'on piles' : 'not on piles']),
      ...(Object.keys(levelFields(request)).length === 0 ? [] : ['its levels']),
    ]
    line = `Changed the ${word(thing.kind)} ${thing.id}: ${parts.join('; ')}.`
  }
  const next = checkedThing({ ...thing, ...change })
  const levelled = Object.keys(levelFields(request)).length > 0 ? levelWords(plan, next) : []
  return { ...emptyPatch([...after(next, line), ...levelled]), parts: new Map([['site.things', new Map([[thing.id, change]])]]), extra: { thing: thing.id } }
}

/** VEW-91: a water body as a line: its id, its level and its figures. */
function waterLine(water: WaterBody): string {
  const f = waterFigures(water)
  return `${water.id}, water level ${M(water.level)}: ${areaText(f.area)} m² of water, its shoreline ${M(f.shoreline)}${f.bankArea === null ? '' : `, ${areaText(f.bankArea)} m² inside the top of its bank`}`
}

/** VEW-91: a pond or lake added, moved, resized or removed: the site's water, never a room. */
function changeWater(plan: FloorPlan, request: ThingRequest): Patch {
  const bodies = plan.site?.water ?? []
  const things = plan.site?.things ?? []
  const withWater = (list: readonly WaterBody[]): Patch['plan'] => {
    const site: Record<string, unknown> = { ...(plan.site ?? {}) }
    if (list.length === 0) delete site['water']
    else site['water'] = list
    return { site: Object.keys(site).length === 0 ? null : site }
  }
  const checked = (body: Record<string, unknown>): WaterBody => {
    const read = WaterBodySchema.safeParse(body)
    if (read.success) return read.data
    const issue = read.error.issues[0]!
    throw new EditRefused(`The water would not be read: ${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}.`)
  }
  const shelfOf = (was?: WaterBody['shelf']): Record<string, unknown> => {
    if (request.shelfWidth === undefined && request.shelfDepth === undefined) return {}
    const width = request.shelfWidth ?? was?.width
    const depth = request.shelfDepth ?? was?.depth
    if (width === undefined || depth === undefined) throw new EditRefused('A shelf needs shelf_width and shelf_depth: how wide it runs and how far under the water it lies.')
    return { shelf: { width, depth } }
  }
  const fields = (): Record<string, unknown> => ({
    ...(request.points === undefined ? {} : { points: request.points.map((p) => [p[0], p[1]]) }),
    ...(request.level === undefined ? {} : { level: request.level }),
    ...(request.bank === undefined ? {} : { bank: request.bank }),
    ...(request.bottom === undefined ? {} : { bottom: request.bottom }),
    ...(request.slope === undefined ? {} : { slope: request.slope }),
    ...(request.label === undefined ? {} : { label: request.label }),
  })
  if (request.width !== undefined || request.canopy !== undefined || request.height !== undefined || request.at !== undefined) throw new EditRefused('A pond or lake takes points (its shoreline), level, bank, bottom, slope, shelf_width, shelf_depth and label, not width, canopy, height or at.')

  if (request.action === 'add') {
    if (request.by !== undefined || request.to !== undefined) throw new EditRefused('by and to move a pond or lake already on the site; a new one is placed by its points.')
    if (request.points === undefined || request.points.length < 3) throw new EditRefused('To add a pond or lake, give points, three or more round its shoreline at its normal water level, and level, that water level.')
    if (request.level === undefined) throw new EditRefused("To add a pond or lake, give level: its normal water level, in metres from the ground floor's floor level.")
    let id = request.id
    const taken = (candidate: string): boolean => bodies.some((w) => w.id === candidate) || things.some((t) => t.id === candidate)
    if (id === undefined) {
      let n = bodies.length + 1
      while (taken(`water-${n}`)) n++
      id = `water-${n}`
    } else if (taken(id)) throw new EditRefused(`The site has a thing or water with the id ${id} already: give the new one its own, or resize that one.`)
    const body = checked({ id, ...fields(), ...shelfOf() })
    return { ...emptyPatch([`Added the water ${waterLine(body)}. grid_measure what=site gives its shelf band and volumes.`]), plan: withWater([...bodies, body]), extra: { thing: id } }
  }
  const found = bodies.find((w) => w.id === request.id)
  if (found === undefined) throw new EditRefused(`The site has no pond or lake with the id ${request.id ?? '(none given)'}. ${bodies.length === 0 ? 'It has none.' : `Its water: ${bodies.slice(0, 20).map((w) => w.id).join(', ')}.`}`)
  if (request.action === 'remove') return { ...emptyPatch([`Took the water ${found.id} off the site.`]), plan: withWater(bodies.filter((w) => w !== found)), extra: { thing: found.id } }
  let next: WaterBody
  if (request.action === 'move') {
    if ((request.by === undefined) === (request.to === undefined)) throw new EditRefused('To move a pond or lake, give by (how far, x,y) or to (where its middle goes, x,y), one of them.')
    const xs = found.points.map((p) => p[0])
    const ys = found.points.map((p) => p[1])
    const [dx, dy] = request.by ?? [request.to![0] - (Math.min(...xs) + Math.max(...xs)) / 2, request.to![1] - (Math.min(...ys) + Math.max(...ys)) / 2]
    next = checked({ ...found, points: found.points.map((p) => [Math.round((p[0] + dx) * 1e6) / 1e6 + 0, Math.round((p[1] + dy) * 1e6) / 1e6 + 0]) })
  } else {
    const change = { ...fields(), ...shelfOf(found.shelf) }
    if (Object.keys(change).length === 0) throw new EditRefused('To resize a pond or lake, give its points, level, bank, bottom, slope, shelf_width, shelf_depth or label: what changes.')
    next = checked({ ...found, ...change })
  }
  return { ...emptyPatch([`${request.action === 'move' ? 'Moved' : 'Changed'} the water ${waterLine(next)}.`]), plan: withWater(bodies.map((w) => (w === found ? next : w))), extra: { thing: found.id } }
}
