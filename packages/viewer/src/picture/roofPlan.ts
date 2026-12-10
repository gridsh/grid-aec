/**
 * VEW-118: the roof plan as a picture: every roof of the plan seen from above, drawn from what the
 * core works out (`roofPlan`), and nothing worked out here.
 *
 * Drawn as the site plan is (VEW-85), lowest roof first, each on paper over the ones below it: its
 * parapets in the outside walls' colour, its lines by kind (the ridge heaviest, the hips and
 * valleys lighter, a valley dashed), its rooflights as a box with a cross, and on each sloped plane
 * an arrow down the fall with its pitch. A scale bar sits in the bottom-left corner, the north arrow
 * in the top-right when the plan states its north, and the key under the drawing names each kind
 * of line drawn.
 *
 * Pure: no DOM, no React.
 */
import { computeBounds, roofDimensions, roofPlan, type RoofLineKind, type RoofPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import type { Language, MessageKey } from '@ongrid/floorplan/messages'
import { METRES, type Display } from '@ongrid/floorplan/types/units'
import { siteDimensionNodes } from './siteFitMarks'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { fitTo } from '../canvas2d/viewport'
import type { LinePart, Look } from './look'
import { TEXT_PX, lengthText, lineMetres } from './look'
import type { Picture, PictureOptions } from './planSvg'
import { DEFAULT_WIDTH, displayOfPicture, lookOf } from './planSvg'
import { scaleBar } from './sitePlan'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'
import { drawingText, wordsOf, type DrawingWords } from './words'
import { northArrowNode, writingBand, type KeyEntry } from './writing'

export interface RoofPlanPictureOptions {
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** Height in pixels. By default it follows the roofs' shape, between 0.4 and 2.5 times the width. */
  readonly height?: number
  /** A named look, as for a plan: `working` by default. */
  readonly look?: PictureOptions['look']
  /** N in 1:N, for a look whose lines are in millimetres on paper. The picture's own when left out. */
  readonly paperScale?: number
  /** MSG-11: the language of its words; the plan's own display language when left out. */
  readonly language?: Language
  /** The units its scale bar is written in; the plan's own display when left out. */
  readonly display?: Display
}

/** A roof plan laid out as a picture, with what it draws and its scale bar. */
export interface RoofPlanPicture extends Picture {
  readonly roofPlan: RoofPlan
  readonly scaleBar: { readonly metres: number; readonly words: string }
}

const n = (value: number): string => lengthText(value)
const ring = (points: readonly Vec2[]): string => `M${points.map((p) => `${n(p.x)},${n(-p.y)}`).join('L')}Z`
const segment = (a: Vec2, b: Vec2): string => `M${n(a.x)},${n(-a.y)}L${n(b.x)},${n(-b.y)}`

/** Each kind of line: the pen it is drawn with and whether it is dashed, heaviest first in the key. */
const LINE_STYLE: Readonly<Record<RoofLineKind, { readonly pen: LinePart; readonly dashed: boolean }>> = {
  ridge: { pen: 'elevationOutline', dashed: false },
  hip: { pen: 'elevationBack', dashed: false },
  valley: { pen: 'elevationBack', dashed: true },
  eaves: { pen: 'elevationNear', dashed: false },
  verge: { pen: 'elevationNear', dashed: false },
  parapet: { pen: 'elevationNear', dashed: false },
  abutment: { pen: 'elevationNear', dashed: false },
  step: { pen: 'elevationBack', dashed: false },
  edge: { pen: 'elevationBack', dashed: false },
}

const KEY_WORDS: Readonly<Record<RoofLineKind, MessageKey>> = {
  ridge: 'drawing.roof.key.ridge',
  hip: 'drawing.roof.key.hip',
  valley: 'drawing.roof.key.valley',
  eaves: 'drawing.roof.key.eaves',
  verge: 'drawing.roof.key.verge',
  parapet: 'drawing.roof.key.parapet',
  abutment: 'drawing.roof.key.abutment',
  step: 'drawing.roof.key.step',
  edge: 'drawing.roof.key.edge',
}

/** A fall arrow's length and its head, and the gap from the arrow to its pitch, in pixels. */
const FALL_PX = 36
const HEAD_PX = 7
const PITCH_GAP_PX = 10
/** The paper round the roofs, for the scale bar and the north arrow, as a share of their larger size. */
const MARGIN_SHARE = 0.12
/** A fall arrow's head: its width as a share of its length. */
const HEAD_WIDTH = 0.5

/** The roof plan's nodes, in plan screen terms: everything but the scale bar and the north arrow. */
export function roofPlanNodes(drawn: RoofPlan, look: Look, mpp: number, words: DrawingWords, paperScale?: number): SvgNode[] {
  const line = lineMetres(look, mpp, paperScale)
  const nodes: SvgNode[] = []
  for (const roof of drawn.roofs) {
    const own: SvgNode[] = []
    // On paper, so a roof drawn later stands over the one below it.
    const d = roof.pieces.map((piece) => ring(piece.outline) + piece.holes.map(ring).join('')).join('')
    own.push(el('path', { 'data-part': 'roof-cover', d, fill: look.colors.paper, 'fill-rule': 'evenodd', stroke: 'none' }, [], 'cover'))
    if (roof.parapets.length > 0) {
      const band = roof.parapets.map((piece) => ring(piece.outline) + piece.holes.map(ring).join('')).join('')
      own.push(el('path', { 'data-part': 'roof-parapet', d: band, fill: look.colors.wallExterior, 'fill-rule': 'evenodd', stroke: look.ink, 'stroke-width': n(line.width('elevationBack')) }, [], 'parapet'))
    }
    drawn.lines.forEach((roofLine, index) => {
      if (roofLine.floor !== roof.floor) return
      const style = LINE_STYLE[roofLine.kind]
      own.push(el('path', { 'data-part': 'roof-line', 'data-kind': roofLine.kind, d: segment(roofLine.from, roofLine.to), fill: 'none', stroke: look.ink, 'stroke-width': n(line.width(style.pen)), 'stroke-linecap': 'round', ...(style.dashed ? { 'stroke-dasharray': line.dash('chain').map(n).join(' ') } : {}) }, [], `line:${index}`))
    })
    for (const rooflight of roof.rooflights) {
      const [a, b, c, e] = rooflight.outline
      const cross = a !== undefined && b !== undefined && c !== undefined && e !== undefined ? segment(a, c) + segment(b, e) : ''
      own.push(el('path', { 'data-part': 'rooflight', 'data-id': rooflight.id, d: ring(rooflight.outline) + cross, fill: look.colors.paper, stroke: look.ink, 'stroke-width': n(line.width('elevationOpening')) }, [], `rooflight:${rooflight.id}`))
    }
    drawn.falls.forEach((fall, index) => {
      if (fall.floor !== roof.floor) return
      const half = (FALL_PX * mpp) / 2
      const tail = { x: fall.at.x - fall.down.x * half, y: fall.at.y - fall.down.y * half }
      const tip = { x: fall.at.x + fall.down.x * half, y: fall.at.y + fall.down.y * half }
      const head = HEAD_PX * mpp
      const side = { x: -fall.down.y, y: fall.down.x }
      const back = { x: tip.x - fall.down.x * head, y: tip.y - fall.down.y * head }
      const left = { x: back.x + side.x * head * HEAD_WIDTH, y: back.y + side.y * head * HEAD_WIDTH }
      const right = { x: back.x - side.x * head * HEAD_WIDTH, y: back.y - side.y * head * HEAD_WIDTH }
      const pitch = drawingText(words, 'drawing.roof.pitch', { pitch: String(Math.round(fall.pitch)) })
      const label = { x: fall.at.x + side.x * PITCH_GAP_PX * mpp, y: fall.at.y + side.y * PITCH_GAP_PX * mpp }
      own.push(el('g', { 'data-part': 'roof-fall', 'data-pitch': n(fall.pitch) }, [
        el('path', { d: segment(tail, tip), fill: 'none', stroke: look.colors.dimension, 'stroke-width': n(line.width('dimension')) }, [], 'shaft'),
        el('path', { d: ring([tip, left, right]), fill: look.colors.dimension, stroke: 'none' }, [], 'head'),
        el('g', { transform: `translate(${n(label.x)} ${n(-label.y)}) scale(${n(mpp)})` }, [
          el('text', { fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.siteLabel, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, [pitch]),
        ], 'pitch'),
      ], `fall:${index}`))
    })
    nodes.push(el('g', { 'data-part': 'roof', 'data-floor': roof.floor }, own, `roof:${roof.floor}`))
  }
  return nodes
}

/** SHT-69: a gutter's width past its eaves, a downpipe's radius, and the step between rows of dimensions, in pixels. */
const GUTTER_PX = 4
const DOWNPIPE_PX = 3.5
const DIMENSION_ROW_PX = 22

/**
 * SHT-69: what the roof plan sheet draws over the roof plan, in plan screen terms: the outline of
 * the walls below dashed, each gutter as a band along its eaves, each downpipe as a circle, and the
 * eaves dimensions set out from the roof's south and west edges, the chain nearer and the overall
 * length beyond it.
 */
export function roofPlanSheetNodes(drawn: RoofPlan, look: Look, mpp: number, units: Display, paperScale?: number): SvgNode[] {
  const line = lineMetres(look, mpp, paperScale)
  const nodes: SvgNode[] = []
  for (const roof of drawn.roofs) {
    if (roof.walls.length === 0) continue
    const d = roof.walls.map((piece) => ring(piece.outline) + piece.holes.map(ring).join('')).join('')
    nodes.push(el('path', { 'data-part': 'roof-walls-below', 'data-floor': roof.floor, d, fill: 'none', stroke: look.ink, 'stroke-width': n(line.width('elevationBack')), 'stroke-dasharray': line.dash('above').map(n).join(' ') }, [], `walls:${roof.floor}`))
  }
  drawn.gutters.forEach((gutter, i) => {
    const out = { x: gutter.outward.x * GUTTER_PX * mpp, y: gutter.outward.y * GUTTER_PX * mpp }
    const band = [gutter.from, gutter.to, { x: gutter.to.x + out.x, y: gutter.to.y + out.y }, { x: gutter.from.x + out.x, y: gutter.from.y + out.y }]
    nodes.push(el('path', { 'data-part': 'roof-gutter', 'data-side': gutter.side, d: ring(band), fill: look.colors.paper, stroke: look.ink, 'stroke-width': n(line.width('elevationBack')) }, [], `gutter:${i}`))
  })
  drawn.downpipes.forEach((pipe, i) => {
    nodes.push(el('circle', { 'data-part': 'roof-downpipe', cx: n(pipe.at.x), cy: n(-pipe.at.y), r: n(DOWNPIPE_PX * mpp), fill: look.colors.paper, stroke: look.ink, 'stroke-width': n(line.width('elevationNear')) }, [], `downpipe:${i}`))
  })
  const rows = new Map(drawn.roofs.map((roof, i) => [roof.floor, i]))
  roofDimensions(drawn).forEach((dimension, i) => {
    const row = 2 * (rows.get(dimension.floor) ?? 0) + (dimension.row === 'chain' ? 1 : 2)
    const away = row * DIMENSION_ROW_PX * mpp
    const shift = dimension.side === 'south' ? { x: 0, y: -away } : { x: -away, y: 0 }
    const moved = { from: { x: dimension.from.x + shift.x, y: dimension.from.y + shift.y }, to: { x: dimension.to.x + shift.x, y: dimension.to.y + shift.y } }
    nodes.push(el('g', { 'data-part': 'roof-dimension', 'data-row': dimension.row, 'data-side': dimension.side, 'data-metres': n(dimension.length) }, siteDimensionNodes([moved], look, mpp, units, line.width('dimension')), `dimension:${i}`))
  })
  return nodes
}

/** SHT-69: how far the roof plan sheet's dimensions stand out from the roofs, in pixels: the rows of every roof. */
export const roofDimensionsReach = (drawn: RoofPlan): number => (2 * drawn.roofs.length + 1) * DIMENSION_ROW_PX

/** The key under a roof plan: each kind of line it draws, its rooflights and its falls. */
function roofKey(drawn: RoofPlan, look: Look, words: DrawingWords): KeyEntry[] {
  const kinds = new Set(drawn.lines.map((l) => l.kind))
  const entries: KeyEntry[] = (Object.keys(LINE_STYLE) as RoofLineKind[])
    .filter((kind) => kinds.has(kind))
    .map((kind) => ({ swatch: LINE_STYLE[kind].dashed ? 'dash' : 'line', color: look.ink, words: drawingText(words, KEY_WORDS[kind]) }))
  if (drawn.roofs.some((r) => r.parapets.length > 0)) entries.push({ swatch: 'fill', color: look.colors.wallExterior, words: drawingText(words, 'drawing.roof.key.parapet') })
  if (drawn.roofs.some((r) => r.rooflights.length > 0)) entries.push({ swatch: 'line', color: look.ink, words: drawingText(words, 'drawing.roof.key.rooflight') })
  if (drawn.falls.length > 0) entries.push({ swatch: 'line', color: look.colors.dimension, words: drawingText(words, 'drawing.roof.key.fall') })
  // One entry per wording: a parapet's line and its fill say the same.
  return entries.filter((entry, i) => entries.findIndex((other) => other.words === entry.words) === i)
}

/** Lays out the roof plan of a plan as a picture. A plan with no roof is an empty frame round its origin: the caller refuses it first. */
export function roofPlanPicture(plan: FloorPlan, options: RoofPlanPictureOptions = {}): RoofPlanPicture {
  const drawn = roofPlan(plan)
  const look = lookOf(options.look)
  const width = Math.max(1, Math.round(options.width ?? DEFAULT_WIDTH))
  const roofs = drawn.bounds ?? computeBounds([{ x: 0, y: 0 }, { x: 10, y: 10 }])
  // Room round the roofs for the scale bar and the north arrow.
  const margin = Math.max(roofs.width, roofs.height) * MARGIN_SHARE
  const framed = computeBounds([{ x: roofs.min.x - margin, y: roofs.min.y - margin }, { x: roofs.max.x + margin, y: roofs.max.y + margin }])
  const shape = Math.min(Math.max(framed.height / Math.max(framed.width, 0.001), 0.4), 2.5)
  const height = Math.max(1, Math.round(options.height ?? width * shape))
  const view = fitTo(framed, width / height)
  const mpp = view.width / width
  const shown = displayOfPicture(plan, { ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { labels: { display: options.display } }) })
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  const nodes = roofPlanNodes(drawn, look, mpp, words, options.paperScale)
  const bar = scaleBar(look, view, mpp, units)
  nodes.push(bar.node)
  const north = typeof plan.north === 'number' && Number.isFinite(plan.north) ? { turn: (plan.north * Math.PI) / 180 } : null
  if (north !== null) nodes.push(northArrowNode(north, view, mpp, look.colors))
  const titled = [plan.title ?? plan.site?.name ?? plan.name, plan.site?.address].filter((part): part is string => part !== undefined)
  const caption = drawingText(words, 'drawing.roof.title')
  const title = titled.length === 0 ? caption : `${caption}${drawingText(words, 'join.comma')}${titled.join(drawingText(words, 'join.comma'))}`
  const key = writingBand(title, roofKey(drawn, look, words), width, look.colors, words)
  const count = drawn.roofs.length
  const picture: RoofPlanPicture = {
    width,
    height,
    view,
    look,
    rooms: 0,
    undecidedDoors: [],
    nodes,
    key,
    title: drawingText(words, count === 1 ? 'drawing.roof.picture.one' : 'drawing.roof.picture.many', { count }),
    roofPlan: drawn,
    scaleBar: { metres: bar.metres, words: bar.words },
  }
  return words.language === 'en' ? picture : { ...picture, language: words.language }
}
