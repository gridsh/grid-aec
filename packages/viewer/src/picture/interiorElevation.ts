/**
 * VEW-113: an interior elevation as a picture: one wall of one room seen square on from inside,
 * drawn from what the core works out (`roomElevation`), and nothing worked out here.
 *
 * In the plan's looks and line weights (SHT-1), lightest first: the room's own finish on the face
 * in the room's tone; each finish band over it in a light tint, named; each door, window and
 * opening (glass in the window tone); each item against the face, farthest first, in paper with
 * its outline and its word; then the face's outline heavy, as cut (the floor, the ceiling and the
 * corners); then VEW-89's dimension chains up its left side and under it; and its title under it.
 *
 * SHT-93: the face is its outline (`interior-outline`), as it stands under the room's real
 * ceiling, and its finish, bands, openings and items are cut to it (`underFace`); a glazed wall's
 * stretch is glass in the window tone, its mullions and transoms over it (`interior-glass`). The
 * height chains stand at the face's low end, on whichever side that is, and the one to the
 * outline's highest point beside that point. Under a flat ceiling everything is drawn as before.
 *
 * Coordinates are the face's: `x` is `u` along it from its left end, `y` minus the height, as SVG
 * runs down the page. Pure: no DOM, no React.
 */
import type { Bounds, FloorPlan, Vec2 } from '@ongrid/floorplan/geometry'
import { limit } from '@ongrid/floorplan/geometry'
import { faceLowest, faceTopAt, roomElevation, isInteriorRefusal, underFace, type InteriorChain, type InteriorElevation } from '@ongrid/floorplan/geometry/interiorElevation'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import { fitTo } from '../canvas2d/viewport'
import { TEXT_PX, lengthText, lineMetres } from './look'
import type { Look } from './look'
import type { Picture, PictureOptions } from './planSvg'
import { DEFAULT_WIDTH, displayOfPicture, lookOf } from './planSvg'
import { chainBands, sectionChainNodes } from './sectionDimensions'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'
import { DEFAULT_LANGUAGE, languageDecimal, said, type Language } from '@ongrid/floorplan/messages'
import { drawingText, type DrawingWords } from './words'
import { METRES, type Display } from '@ongrid/floorplan/types/units'

export interface InteriorPictureOptions {
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** Height in pixels. By default it follows the face's shape. */
  readonly height?: number
  /** A named look, as for a plan: `technical` is a drawing's, `working` the screen's. */
  readonly look?: PictureOptions['look']
  readonly language?: Language
  readonly display?: Display
  /** The dimension chains. On by default. */
  readonly dimensions?: boolean
}

export interface InteriorPicture extends Picture {
  readonly elevation: InteriorElevation
}

const MIN_SHAPE = 0.4
const MAX_SHAPE = 2.5
/** How opaque a finish band's tint is: light enough to leave what stands over it readable. */
const BAND_TINT = 0.18
/** The room round the face, in pixels: above it and right of it, for the words. */
const ROOM_PX = TEXT_PX.dimension * 2

const n = (value: number): string => lengthText(value)
const rect = (u0: number, u1: number, bottom: number, top: number): Record<string, string> => ({ x: n(u0), y: n(-top), width: n(u1 - u0), height: n(top - bottom) })
/** SHT-93: polygons in the face's terms as one path. */
const pathOf = (rings: readonly (readonly Vec2[])[]): string => rings.map((ring) => `M ${ring.map((p) => `${n(p.x)} ${n(-p.y)}`).join(' L ')} Z`).join(' ')

/**
 * SHT-93: a rectangle of the face, cut to its outline: the rectangle as before where it lies wholly
 * under the face's top, else a path of what of it does, or nothing when none of it does.
 */
function cutRect(e: InteriorElevation, u0: number, u1: number, bottom: number, top: number, attrs: (shape: Record<string, string>) => Record<string, string | number>): SvgNode | null {
  const pieces = underFace(e.topLine, u0, u1, bottom, top)
  if (pieces === null) return el('rect', attrs(rect(u0, u1, bottom, top)))
  return pieces.length === 0 ? null : el('path', attrs({ d: pathOf(pieces) }))
}

/** Whether the face is the rectangle `width` by `height`: under a flat ceiling. */
const isRectangle = (e: InteriorElevation): boolean => e.outline.length === 4 && e.topLine.every((p) => p.y === e.height)

/** Words at a point of the face, in pixels, so they read the same at any size. */
function words(at: Vec2, text: string, mpp: number, look: Look, part: string, anchor: 'start' | 'middle' = 'middle', halo = false): SvgNode {
  const attrs = { x: 0, y: 0, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension, 'text-anchor': anchor, 'dominant-baseline': 'middle' }
  return el('g', { 'data-part': part, transform: `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})` }, [
    ...(halo ? [el('text', { ...attrs, fill: 'none', stroke: look.colors.paper, 'stroke-width': 4, 'stroke-linejoin': 'round' }, [text])] : []),
    el('text', { ...attrs, fill: look.colors.labelSoft }, [text])
  ])
}

/** The face with room for its chains on the left, under it and (SHT-93) on the right, and a margin round it, at `mpp` metres a pixel. */
function around(e: InteriorElevation, bands: { left: number; bottom: number; right: number }, mpp: number): Bounds {
  const min = { x: -(bands.left + ROOM_PX) * mpp, y: -(bands.bottom + ROOM_PX) * mpp }
  const max = { x: e.width + (bands.right + ROOM_PX) * mpp, y: e.height + ROOM_PX * mpp }
  return { min, max, width: max.x - min.x, height: max.y - min.y }
}

function wordsOf(plan: FloorPlan, asked: Language | undefined): DrawingWords {
  const language = asked ?? plan.display?.language ?? DEFAULT_LANGUAGE
  return { language, decimal: language === DEFAULT_LANGUAGE ? 'point' : (plan.display?.decimal ?? languageDecimal(language)) }
}

/** The elevation's title: the room, and the way its wall looks out of it. */
export function interiorTitle(e: Pick<InteriorElevation, 'name' | 'room' | 'faces'>, tongue: DrawingWords): string {
  return drawingText(tongue, 'drawing.interior.title', { room: e.name || e.room, way: said(`describe.way.${e.faces}`) })
}

/** Lays out one wall of a room as a picture. Throws a `RangeError` when the core refuses it: the caller asks first. */
export function interiorElevationPicture(plan: FloorPlan, room: string, wall: string, options: InteriorPictureOptions = {}): InteriorPicture {
  const found = roomElevation(plan, room, wall)
  if (isInteriorRefusal(found)) throw new RangeError(found.refused)
  const e = found
  const look = lookOf(options.look)
  const tongue = wordsOf(plan, options.language)
  const units: Display = { ...(displayOfPicture(plan, { ...(options.display === undefined ? {} : { labels: { display: options.display } }) }) ?? METRES), decimal: tongue.decimal }
  const chains = options.dimensions === false ? [] : e.chains
  // SHT-93: the vertical chains by where they stand: up the left side, up the right, or inside by the face's highest point.
  const standsAt = (c: InteriorChain): 'left' | 'right' | 'inside' => {
    if (c.axis === 'horizontal') return 'left'
    const x = c.dimensions[0]?.from.x ?? 0
    return x <= 0 ? 'left' : x >= e.width && (c.dimensions[0]?.normal.x ?? -1) > 0 ? 'right' : 'inside'
  }
  const leftChains = chains.filter((c) => standsAt(c) === 'left')
  const rightChains = chains.filter((c) => standsAt(c) === 'right')
  const insideChains = chains.filter((c) => standsAt(c) === 'inside')
  const bands = { ...chainBands(leftChains), right: chainBands(rightChains).left }
  const width = Math.max(1, Math.round(options.width ?? DEFAULT_WIDTH))
  let framed = around(e, bands, Math.max(e.width, 1) / width)
  const shape = Math.min(Math.max(framed.height / framed.width, MIN_SHAPE), MAX_SHAPE)
  const height = options.height ?? Math.max(1, Math.min(Math.round(width * shape), options.width === undefined ? limit('drawingReadableSide') : Infinity))
  // The chains are in pixels and the frame in metres: a few rounds settle how many metres they take.
  for (let round = 0; round < 4; round++) framed = around(e, bands, fitTo(framed, width / height, 0).width / width)
  const view = fitTo(framed, width / height, 0)
  const mpp = view.width / width
  const lines = lineMetres(look, mpp)
  const stroke = (part: Parameters<typeof lines.width>[0]): string => n(lines.width(part))
  const nodes: SvgNode[] = []

  // The face, in the room's tone, the room's own finish named in its top left corner, under its top there.
  const flat = isRectangle(e)
  const faceShape = flat ? rect(0, e.width, 0, e.height) : { d: pathOf([e.outline]) }
  nodes.push(el(flat ? 'rect' : 'path', { 'data-part': 'interior-face', 'data-room': e.room, ...faceShape, fill: look.colors.room, stroke: 'none' }))
  const glass = look.colors.window === look.colors.paper ? '#e4e4e4' : look.colors.window
  // SHT-93: a glazed wall's stretch in the window tone, its mullions and transoms over it.
  if (e.glass.length > 0) {
    nodes.push(el('g', { 'data-part': 'interior-glass' }, e.glass.map((g, i) =>
      el('g', { 'data-part': 'interior-glazing', 'data-wall': g.wall }, [
        el('path', { d: pathOf([g.outline]), fill: glass, stroke: look.ink, 'stroke-width': stroke('elevationOpening') }),
        ...g.mullions.map((m) => el('line', { 'data-part': 'interior-mullion', x1: n(m.at), y1: n(-m.from), x2: n(m.at), y2: n(-m.to), stroke: look.ink, 'stroke-width': stroke('elevationOpening') })),
        ...g.transoms.map((t) => el('line', { 'data-part': 'interior-transom', x1: n(t.from), y1: n(-t.at), x2: n(t.to), y2: n(-t.at), stroke: look.ink, 'stroke-width': stroke('elevationOpening') }))
      ], `glass:${i}`)
    )))
  }
  const own = e.finishes.filter((f) => !f.band)
  if (own.length > 0) {
    const names = [...new Set(own.map((f) => f.finish))].join(', ')
    const under = faceLowest(e.topLine, 6 * mpp, (12 + estimateTextWidth(names, TEXT_PX.dimension)) * mpp)
    if (flat || under - TEXT_PX.dimension * 1.5 * mpp > 0) nodes.push(words({ x: 6 * mpp, y: under - TEXT_PX.dimension * mpp }, names, mpp, look, 'interior-finish-name', 'start'))
  }
  const banded = e.finishes.filter((f) => f.band)
  nodes.push(el('g', { 'data-part': 'interior-finishes' }, banded.map((f, i) =>
    el('g', { 'data-part': 'interior-band', 'data-finish': f.finish, 'data-wall': f.wall }, [
      cutRect(e, f.u0, f.u1, f.bottom, f.top, (shape) => ({ ...shape, fill: look.colors.dimension, 'fill-opacity': BAND_TINT, stroke: look.colors.labelSoft, 'stroke-width': stroke('elevationOpening'), 'stroke-dasharray': `${n(4 * mpp)} ${n(3 * mpp)}` }))
    ].filter((node): node is SvgNode => node !== null), `band:${i}`)
  )))

  // The openings: a window's glass in the window tone, a door in paper, a doorless opening open.
  nodes.push(el('g', { 'data-part': 'interior-openings' }, e.openings.flatMap((o) => {
    const drawn = cutRect(e, o.u0, o.u1, o.bottom, o.top, (shape) => ({
      'data-part': 'interior-opening',
      'data-id': o.id,
      'data-type': o.type,
      ...shape,
      fill: o.type === 'window' ? glass : look.colors.paper,
      stroke: look.ink,
      'stroke-width': stroke('elevationOpening'),
      ...(o.type === 'opening' ? { 'stroke-dasharray': `${n(6 * mpp)} ${n(3 * mpp)}` } : {})
    }))
    return drawn === null ? [] : [drawn]
  })))

  // The items, farthest first, each block in paper with its outline, and its word where it fits under the face's top.
  nodes.push(el('g', { 'data-part': 'interior-items' }, e.items.map((item) => {
    const middle = { x: (item.u0 + item.u1) / 2, y: (item.bottom + item.top) / 2 }
    const label = estimateTextWidth(item.words, TEXT_PX.dimension) + 6 <= (item.u1 - item.u0) / mpp && (item.top - item.bottom) / mpp >= TEXT_PX.dimension + 2 && (flat || middle.y + TEXT_PX.dimension * mpp <= faceTopAt(e.topLine, middle.x))
    return el('g', { 'data-part': 'interior-item', 'data-id': item.id, 'data-kind': item.kind }, [
      ...item.blocks.flatMap((b) => {
        const drawn = cutRect(e, b.u0, b.u1, b.bottom, b.top, (shape) => ({ ...shape, fill: look.colors.paper, stroke: look.ink, 'stroke-width': stroke('elevationBack') }))
        return drawn === null ? [] : [drawn]
      }),
      ...(label ? [words(middle, item.words, mpp, look, 'interior-item-name')] : [])
    ])
  })))

  // Each band's name over everything in front of it, on paper, at its right end, where it fits under the face's top.
  nodes.push(el('g', { 'data-part': 'interior-band-names' }, banded.flatMap((f) => {
    const wide = estimateTextWidth(f.finish, TEXT_PX.dimension)
    const at = { x: f.u1 - (wide + 6) * mpp, y: (f.bottom + f.top) / 2 }
    return (f.top - f.bottom) / mpp >= TEXT_PX.dimension + 2 && wide + 8 <= (f.u1 - f.u0) / mpp && (flat || at.y + TEXT_PX.dimension * mpp <= faceLowest(e.topLine, at.x, f.u1))
      ? [words(at, f.finish, mpp, look, 'interior-band-name', 'start', true)]
      : []
  })))

  // The face's outline, as cut: the floor, the ceiling (SHT-93: as it stands) and the corners.
  nodes.push(el(flat ? 'rect' : 'path', { 'data-part': 'interior-outline', ...faceShape, fill: 'none', stroke: look.wallOutline ?? look.ink, 'stroke-width': stroke('elevationOutline'), 'stroke-linejoin': 'miter' }))

  if (chains.length > 0) {
    nodes.push(el('g', { 'data-part': 'interior-dimensions' }, [
      ...sectionChainNodes(leftChains, 0, mpp, look, undefined, units),
      ...(rightChains.length === 0 ? [] : sectionChainNodes(rightChains, 0, mpp, look, undefined, units)),
      ...(insideChains.length === 0 ? [] : sectionChainNodes(insideChains, 0, mpp, look, undefined, units))
    ]))
  }

  const title = interiorTitle(e, tongue)
  nodes.push(words({ x: 0, y: -(bands.bottom + TEXT_PX.dimension * 1.2) * mpp }, title, mpp, look, 'interior-title', 'start'))
  const picture: InteriorPicture = { width, height, view, look, rooms: 1, undecidedDoors: [], nodes, key: null, title, elevation: e }
  return tongue.language === DEFAULT_LANGUAGE ? picture : { ...picture, language: tongue.language }
}
