/**
 * ARE-131: `grid_fit_on_site`'s answer: a pool or an outbuilding test-fitted on the plot, in words
 * and as data. The geometry is `siteFit` in the core; this only words it. Every figure is the
 * person's own, said as theirs, and no line says a thing is allowed.
 */
import { signedArea, type FloorPlan, type SiteFit, type SiteFitBuilding, type SiteFitEdge, type SiteFitLayer, type Vec2 } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText, lengthText } from './units'

/** Where the set-backs it was measured against came from. */
export type SetbacksFrom = 'own' | 'plot' | 'none'

export interface SiteFitWords {
  /** The person's word for it: pool, shed, annex. */
  readonly what: string
  /** The site thing's kind it is kept as. */
  readonly kind: string
  /** The id of the site thing measured where it stands, when it is one. */
  readonly drawn?: string
  readonly setbacks: SetbacksFrom
}

const settle = (value: number): number => Math.round(Number(value.toPrecision(12)) * 1000) / 1000 + 0
const pair = (p: Vec2): [number, number] => [settle(p.x), settle(p.y)]
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** A building as a line names it. */
function buildingWord(b: SiteFitBuilding): Said | ReturnType<typeof name> {
  if (b.name !== null) return name(b.name)
  return said(b.id === '' ? 'siteFit.building.house' : 'siteFit.building.rest')
}

function edgeLine(e: SiteFitEdge, L: (v: number) => string): string {
  const against = e.setback === null ? said('siteFit.against.none') : e.short === null ? said('siteFit.against.met', { figure: L(e.setback) }) : said('siteFit.against.short', { figure: L(e.setback), short: L(e.short) })
  const edge = upper(e.edge.name)
  return english(e.past > 0 ? said('siteFit.edge.past', { edge, past: L(e.past), against }) : said('siteFit.edge.line', { edge, distance: L(e.distance), against }))
}

function buildingLine(b: SiteFitBuilding, L: (v: number) => string): string {
  if (b.over) return english(said('siteFit.building.over', { building: buildingWord(b) }))
  const against = b.asked === null ? '' : b.short === null ? said('siteFit.building.met', { figure: L(b.asked) }) : said('siteFit.building.short', { figure: L(b.asked), short: L(b.short) })
  return english(said('siteFit.building.line', { building: buildingWord(b), distance: L(b.distance), against }))
}

function sizeLine(layers: readonly SiteFitLayer[], words: SiteFitWords, L: (v: number) => string, display: Display): string {
  const what = upper(words.what)
  const edge = layers[0]!
  if (words.drawn !== undefined || edge.width === null || edge.length === null) return english(said('siteFit.size.drawn', { what, id: name(words.drawn ?? ''), area: areaText(Math.abs(signedArea(edge.ring)), display) }))
  const more: string[] = []
  let inside = edge
  for (const layer of layers.slice(1)) {
    const by = ((layer.width ?? 0) - (inside.width ?? 0)) / 2
    more.push(english(said(layer.name === 'deck' ? 'siteFit.size.deck' : 'siteFit.size.cage', { deck: L(by), cage: L(by), width: L(layer.width ?? 0), length: L(layer.length ?? 0) })))
    inside = layer
  }
  return english(said('siteFit.size', { what, width: L(edge.width), length: L(edge.length), layers: more.join('') }))
}

/** The answer's lines and data. */
export function siteFitAnswer(fit: SiteFit, words: SiteFitWords, display: Display): { lines: string[]; data: Record<string, unknown> } {
  const L = (v: number): string => lengthText(v, display)
  const lines: string[] = []
  const place = fit.place
  if (place === null) {
    lines.push(english(said('siteFit.tooLarge')))
    return { lines, data: { fits: false, how: fit.how, tried: fit.tried, place: null } }
  }
  const at = `${L(place.centre.x)}, ${L(place.centre.y)}`
  const turn = place.turn === null ? '' : `${settle(place.turn)}°`
  const spare = L(Math.max(0, place.spare))
  lines.push(sizeLine(place.layers, words, L, display))
  if (fit.how === 'drawn') lines.push(english(said(fit.fits ? 'siteFit.fits.drawn' : 'siteFit.misses.drawn', { spare })))
  else if (fit.how === 'given') lines.push(english(said(fit.fits ? 'siteFit.fits.given' : 'siteFit.misses.given', { at, turn, spare })))
  else lines.push(english(said(fit.fits ? 'siteFit.fits.searched' : 'siteFit.misses.searched', { tried: fit.tried, where: said(fit.streets ? 'siteFit.where.back' : 'siteFit.where.room'), at, turn, spare })))
  lines.push(english(said(`siteFit.measured.${place.measured}`)))
  lines.push(english(said('siteFit.edges.heading')))
  for (const e of place.edges) lines.push(`  ${edgeLine(e, L)}`)
  if (place.buildings.length === 0) lines.push(english(said('siteFit.buildings.none')))
  else {
    lines.push(english(said('siteFit.buildings.heading')))
    for (const b of place.buildings) lines.push(`  ${buildingLine(b, L)}`)
  }
  if (place.over.length > 0) lines.push(english(said('siteFit.over', { things: joined(place.over.map((id) => name(id)), 'join.and') })))
  lines.push(english(said(`siteFit.setbacks.${words.setbacks}`)))
  lines.push(english(said('siteFit.rule')))
  if (words.drawn === undefined) lines.push(english(said('siteFit.keep', { kind: words.kind })))
  const outer = place.layers.at(-1)!
  const data = {
    fits: fit.fits,
    how: fit.how,
    tried: fit.tried,
    what: words.what,
    kind: words.kind,
    ...(words.drawn === undefined ? {} : { thing: words.drawn }),
    centre: pair(place.centre),
    turn: place.turn === null ? null : settle(place.turn),
    measuredFrom: place.measured,
    spare: settle(place.spare),
    layers: place.layers.map((l) => ({ name: l.name, width: l.width === null ? null : settle(l.width), length: l.length === null ? null : settle(l.length), points: l.ring.map(pair) })),
    points: outer.ring.map(pair),
    setbacksFrom: words.setbacks,
    edges: place.edges.map((e) => ({ edge: e.edge.edge, name: e.edge.name, faces: e.edge.faces, street: e.edge.street, distance: settle(e.distance), setback: e.setback, short: e.short === null ? null : settle(e.short), past: settle(e.past), from: pair(e.from), to: pair(e.to) })),
    buildings: place.buildings.map((b) => ({ id: b.id, name: b.name, distance: settle(b.distance), asked: b.asked, short: b.short === null ? null : settle(b.short), over: b.over, from: pair(b.from), to: pair(b.to) })),
    over: place.over,
  }
  return { lines, data }
}

/**
 * The plan the site plan is drawn from: a copy with the thing's layers as site things, the
 * innermost on top, and the set-backs it was measured against. The plan given is never changed.
 */
export function planWithFit(plan: FloorPlan, fit: SiteFit, words: SiteFitWords, display: Display): FloorPlan {
  const place = fit.place
  if (place === null || words.drawn !== undefined) return plan
  const taken = new Set([...(plan.site?.things ?? []).map((t) => t.id), ...(plan.site?.water ?? []).map((w) => w.id)])
  const idOf = (base: string): string => {
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    return id
  }
  const KINDS = { edge: words.kind, deck: 'deck', cage: 'other' } as const
  const things = [...place.layers].reverse().map((layer) => ({
    id: idOf(`fit-${layer.name}`),
    kind: KINDS[layer.name],
    points: layer.ring.map((p) => [p.x, p.y] as [number, number]),
    label: layer.name === 'edge' ? `${words.what} ${sizeLabel(layer, display)}` : layer.name === 'deck' ? 'deck' : 'screen cage',
  }))
  return { ...plan, site: { ...plan.site, things: [...(plan.site?.things ?? []), ...things] } } as FloorPlan
}

/** A layer's size for its label on the drawing. */
function sizeLabel(layer: SiteFitLayer, display: Display): string {
  return layer.width === null || layer.length === null ? '' : `${lengthText(layer.width, display)} × ${lengthText(layer.length, display)}`
}

/** The dimensions the site plan draws: from the measured layer to each edge and each building, but a tape through a building. */
export function fitDimensions(fit: SiteFit): { from: Vec2; to: Vec2 }[] {
  const place = fit.place
  if (place === null) return []
  return [...place.edges.filter((e) => e.past === 0 && !e.through), ...place.buildings.filter((b) => !b.over)]
    .filter((d) => d.distance > 0)
    .map((d) => ({ from: d.from, to: d.to }))
}
