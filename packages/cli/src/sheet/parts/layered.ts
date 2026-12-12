/**
 * SHT-80: what every part but a plan's is made of, once its drawing is laid out: each element of
 * the picture put in its layer by what it is, what no layer asked for left out, the frame worked
 * out, and the part's SVG written round it on the contract (`contract.ts`).
 *
 * A part's frame is its drawing's own box (the facade, the cut, the face, the roofs, the site),
 * grown to hold what its layers draw outside it: levels, chains, grid bubbles, tags, notes and
 * words. The drawing's own pens are not counted: its outline is drawn on the box, half its pen
 * outside, as a sheet draws it. Pure: elements in, a part out.
 */
import { computeBounds, type Bounds } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { el, toSvg, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { monochrome } from '../set/look'
import { LAYER_CLASS, PART_LEVEL_SIDES, PART_SCALE_LEAST, PART_SCALE_MOST, type LayerName, type PartAnchors, type PartBox, type PartLevelSides, type PartPoint, type SideChainAsked } from './contract'
import { inkBox, type Box } from './ink'
import { PartRefused, readable } from './planPart'
import { andThen, apply, fine, IDENTITY, matrixText, PART_TURNS, partSize, planToPart, screenToPart, transformOf, type Matrix, type PartTurn } from './transform'

/** The scale asked, checked: a whole N from 1 to 1000; throws `PartRefused` with one line. */
export function checkedScale(scale: number): number {
  if (!Number.isInteger(scale) || scale < PART_SCALE_LEAST || scale > PART_SCALE_MOST) throw new PartRefused(say('en', 'part.scale', { least: PART_SCALE_LEAST, most: PART_SCALE_MOST, given: String(scale) }))
  return scale
}

/** The turn asked of a part that may turn: 0, 90, 180 or 270. */
export function checkedTurn(turn: number | undefined): PartTurn {
  const given = turn ?? 0
  if (!(PART_TURNS as readonly number[]).includes(given)) throw new PartRefused(say('en', 'part.turn', { given: String(given) }))
  return given as PartTurn
}

/** The turn of a part that stands upright on its paper (an elevation, a section, a room's wall): 0 only. */
export function uprightTurn(kind: string, turn: number | undefined): 0 {
  if (turn !== undefined && turn !== 0) throw new PartRefused(say('en', 'part.turn.upright', { kind, given: String(turn) }))
  return 0
}

/** The levels layer of an elevation or a section, checked. */
export function checkedLevelSides(levels: string | undefined): PartLevelSides {
  const given = levels ?? 'none'
  if (!(PART_LEVEL_SIDES as readonly string[]).includes(given)) throw new PartRefused(say('en', 'part.levels.side', { given: String(given) }))
  return given as PartLevelSides
}

/** The chains asked, each once, in the order asked. */
export function onceEach(chains: readonly SideChainAsked[] | undefined): SideChainAsked[] {
  return (chains ?? []).filter((chain, i, all) => all.findIndex((other) => other.kind === chain.kind && other.side === chain.side) === i)
}

/**
 * Words drawn at `translate(x y) scale(s)` moved down, if they must be, to stand clear of what is
 * under the drawing: past `foot` (the foot of its ink, in the picture's frame) by 18 pixels.
 */
export function standUnder(node: SvgNode, foot: number, mpp: number): SvgNode {
  const match = /^translate\(([^ ]+) ([^)]+)\)(.*)$/.exec(String(node.attrs['transform'] ?? ''))
  if (match === null) return node
  const y = Math.max(Number(match[2]), foot + mpp * 18)
  return { ...node, attrs: { ...node.attrs, transform: `translate(${match[1]} ${fine(y)})${match[3]}` } }
}

/** The layer an element of a picture is in, by what it is: `drop` for what no part draws, null for what is in the layer of what holds it. */
export type LayerOf = (node: SvgNode) => LayerName | 'drop' | null

/**
 * One element and what is under it, each put in its layer by the class it carries; what names no
 * layer of its own is in `within`'s, the drawing's at the top. A layer not asked for is left out.
 */
export function classedBy(node: SvgChild, layerOf: LayerOf, on: ReadonlySet<LayerName>, within: LayerName = 'drawing'): { node: SvgChild | null; layers: Set<LayerName> } {
  if (typeof node === 'string') return { node, layers: new Set() }
  const own = layerOf(node)
  if (own === 'drop' || (own !== null && !on.has(own))) return { node: null, layers: new Set() }
  if (own !== null) return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[own] } }, layers: new Set([own]) }
  const shapes = node.children.filter((child) => typeof child !== 'string')
  if (shapes.length === 0) return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[within] } }, layers: new Set([within]) }
  const kids = node.children.map((child) => classedBy(child, layerOf, on, within))
  const layers = new Set<LayerName>()
  for (const kid of kids) for (const layer of kid.layers) layers.add(layer)
  const children = kids.flatMap((kid) => (kid.node === null ? [] : [kid.node]))
  if (children.filter((child) => typeof child !== 'string').length === 0) return { node: null, layers }
  if (layers.size === 1) {
    // One layer under it: the class goes on this element, once.
    const [only] = [...layers]
    const plain = children.map((child) => (typeof child === 'string' ? child : withoutClass(child)))
    return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[only!] }, children: plain }, layers }
  }
  return { node: { ...node, children }, layers }
}

function withoutClass(node: SvgNode): SvgNode {
  if (node.attrs['class'] === undefined) return node
  const attrs = { ...node.attrs }
  delete (attrs as Record<string, unknown>)['class']
  return { ...node, attrs }
}

/** The box round the ink of every element whose class is one of `layers`, with the maps of what holds it. */
export function inkOfLayers(nodes: readonly SvgChild[], layers: ReadonlySet<string>, m: Matrix = IDENTITY): Box | null {
  let box: Box | null = null
  const grow = (more: Box | null): void => {
    if (more === null) return
    box = box === null ? more : { minX: Math.min(box.minX, more.minX), minY: Math.min(box.minY, more.minY), maxX: Math.max(box.maxX, more.maxX), maxY: Math.max(box.maxY, more.maxY) }
  }
  for (const node of nodes) {
    if (typeof node === 'string') continue
    if (layers.has(String(node.attrs['class'] ?? ''))) grow(inkBox([node], m))
    else grow(inkOfLayers(node.children, layers, andThen(transformOf(node.attrs['transform'] === undefined ? undefined : String(node.attrs['transform'])), m)))
  }
  return box
}

/** The frame a box of the picture's own frame (y down) is, in the drawing's metres (y up). */
const upright = (box: Box): Bounds => computeBounds([{ x: box.minX, y: -box.maxY }, { x: box.maxX, y: -box.minY }])

/** What a part is laid out from: its picture's elements, its drawing's box and how it is drawn. */
export interface Laid {
  /** What the part is: `elevation:south`, `section:A`. */
  readonly part: string
  readonly revision: string
  readonly scale: number
  readonly turn: PartTurn
  /** The picture's elements, in its own frame: metres, y down. */
  readonly nodes: readonly SvgNode[]
  /** The drawing's own box, in the picture's frame. */
  readonly box: Box
  readonly layerOf: LayerOf
  /** The layers drawn. */
  readonly on: ReadonlySet<LayerName>
  /** The layers whose ink grows the frame past the box. */
  readonly outside: ReadonlySet<LayerName>
}

/** A part laid out: its elements in their layers, its frame and the maps to the part. */
export interface Framed {
  readonly nodes: SvgNode[]
  readonly frame: Bounds
  readonly size: { readonly width: number; readonly height: number }
  /** Drawing metres (y up) to part millimetres. */
  readonly toPart: Matrix
  /** The picture's own frame (y down) to part millimetres. */
  readonly fromPicture: Matrix
  readonly root: SvgNode
}

/** The elements put in their layers, the frame worked out round the box, and the part's SVG round them. */
export function framed(laid: Laid): Framed {
  const nodes = monochrome(laid.nodes.flatMap((node) => {
    const kept = classedBy(node, laid.layerOf, laid.on).node
    return kept === null || typeof kept === 'string' ? [] : [readable(kept, laid.turn) as SvgNode]
  }))
  const outside = new Set([...laid.outside].filter((layer) => laid.on.has(layer)).map((layer) => LAYER_CLASS[layer]))
  const ink = inkOfLayers(nodes, outside)
  const box = ink === null ? laid.box : { minX: Math.min(laid.box.minX, ink.minX), minY: Math.min(laid.box.minY, ink.minY), maxX: Math.max(laid.box.maxX, ink.maxX), maxY: Math.max(laid.box.maxY, ink.maxY) }
  const frame = upright(box)
  const size = partSize(frame, laid.scale, laid.turn)
  const toPart = planToPart(frame, laid.scale, laid.turn)
  const fromPicture = screenToPart(toPart)
  const group = el('g', { 'data-grid-part': laid.part, 'data-grid-plan': laid.revision, 'data-grid-scale': laid.scale, transform: matrixText(fromPicture) }, nodes)
  const root = el('svg', { xmlns: 'http://www.w3.org/2000/svg', width: `${size.width}mm`, height: `${size.height}mm`, viewBox: `0 0 ${size.width} ${size.height}` }, [group])
  return { nodes, frame, size, toPart, fromPicture, root }
}

/** A point in part millimetres, as the anchors write it. */
export const partPoint = (m: Matrix, p: { readonly x: number; readonly y: number }): PartPoint => {
  const at = apply(m, p)
  return { x: fine(at.x), y: fine(at.y) }
}

/** A box in part millimetres round points of the drawing, as the anchors write it. */
export function partBox(m: Matrix, points: readonly { readonly x: number; readonly y: number }[]): PartBox {
  const at = points.map((p) => apply(m, p))
  const xs = at.map((p) => p.x)
  const ys = at.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x: fine(x), y: fine(y), width: fine(Math.max(...xs) - x), height: fine(Math.max(...ys) - y) }
}

/** The part's file text and its anchors, from what was framed. */
export function partFiles(laid: Laid, done: Framed, layers: Record<string, unknown>, anchors: PartAnchors['anchors'], north: number | null = null): { svg: string; anchors: PartAnchors } {
  return {
    svg: `${toSvg(done.root)}\n`,
    anchors: {
      part: laid.part,
      plan: laid.revision,
      scale: laid.scale,
      turn: laid.turn,
      size: done.size,
      frame: { minX: fine(done.frame.min.x), minY: fine(done.frame.min.y), maxX: fine(done.frame.max.x), maxY: fine(done.frame.max.y) },
      transform: done.toPart,
      north,
      layers,
      anchors,
    },
  }
}
