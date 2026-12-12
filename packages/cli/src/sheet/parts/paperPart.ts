/**
 * SHT-81: a part drawn straight on paper, as a sheet of the set draws it: a type's strip, a
 * junction's detail, the setting-out drawing, a door or window type. Its elements are in paper
 * millimetres at its scale; each is put in its layer by what it is, what no layer asked for is
 * left out, and the part is the box round its drawing grown by what its layers draw outside it,
 * moved to 0,0. Its transform is from the drawing's own metres (y up) to part millimetres. Pure:
 * elements in, a part out.
 */
import { el, toSvg, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { monochrome } from '../set/look'
import { LAYER_CLASS, type LayerName, type PartAnchors, type PartBox, type PartPoint } from './contract'
import type { Box } from './ink'
import { classedBy, inkOfLayers, type LayerOf } from './layered'
import { andThen, apply, fine, matrixText, type Matrix } from './transform'

/** What a paper part is laid out from: its drawing's elements on paper, its own box and its layers. */
export interface PaperLaid {
  /** What the part is: `type:ext`, `detail:wall-base`. */
  readonly part: string
  readonly revision: string
  readonly scale: number
  /** The drawing's elements, in paper millimetres, y down. */
  readonly nodes: readonly SvgNode[]
  /** The drawing's own box on that paper, without what its layers draw beside it. */
  readonly box: Box
  readonly layerOf: LayerOf
  /** The layers drawn. */
  readonly on: ReadonlySet<LayerName>
  /** The layers whose ink grows the part past the box. */
  readonly outside: ReadonlySet<LayerName>
  /** The drawing's own metres (y up) to that paper. */
  readonly toPaper: Matrix
}

/** A paper part laid out: its elements in their layers, its size and the maps to it. */
export interface PaperFramed {
  readonly nodes: SvgNode[]
  readonly size: { readonly width: number; readonly height: number }
  /** That paper to part millimetres. */
  readonly fromPaper: Matrix
  /** The drawing's own metres to part millimetres. */
  readonly toPart: Matrix
  readonly root: SvgNode
}

/** The elements put in their layers, the part's box worked out round the drawing's, and its SVG round them. */
export function paperFramed(laid: PaperLaid): PaperFramed {
  const nodes = monochrome(laid.nodes.flatMap((node) => {
    const kept = classedBy(node, laid.layerOf, laid.on).node
    return kept === null || typeof kept === 'string' ? [] : [kept]
  }))
  const outside = new Set([...laid.outside].filter((layer) => laid.on.has(layer)).map((layer) => LAYER_CLASS[layer]))
  const ink = inkOfLayers(nodes, outside)
  const box = ink === null ? laid.box : { minX: Math.min(laid.box.minX, ink.minX), minY: Math.min(laid.box.minY, ink.minY), maxX: Math.max(laid.box.maxX, ink.maxX), maxY: Math.max(laid.box.maxY, ink.maxY) }
  const size = { width: fine(box.maxX - box.minX), height: fine(box.maxY - box.minY) }
  const fromPaper: Matrix = [1, 0, 0, 1, fine(-box.minX), fine(-box.minY)]
  const toPart = andThen(laid.toPaper, fromPaper)
  const group = el('g', { 'data-grid-part': laid.part, 'data-grid-plan': laid.revision, 'data-grid-scale': laid.scale, transform: matrixText(fromPaper) }, nodes)
  const root = el('svg', { xmlns: 'http://www.w3.org/2000/svg', width: `${size.width}mm`, height: `${size.height}mm`, viewBox: `0 0 ${size.width} ${size.height}` }, [group])
  return { nodes, size, fromPaper, toPart, root }
}

/** A point on the paper the part was drawn on, in part millimetres. */
export const onPart = (done: Pick<PaperFramed, 'fromPaper'>, p: { readonly x: number; readonly y: number }): PartPoint => {
  const at = apply(done.fromPaper, p)
  return { x: fine(at.x), y: fine(at.y) }
}

/** The box round points on that paper, in part millimetres. */
export function boxOnPart(done: Pick<PaperFramed, 'fromPaper'>, points: readonly { readonly x: number; readonly y: number }[]): PartBox {
  const at = points.map((p) => apply(done.fromPaper, p))
  const x = Math.min(...at.map((p) => p.x))
  const y = Math.min(...at.map((p) => p.y))
  return { x: fine(x), y: fine(y), width: fine(Math.max(...at.map((p) => p.x)) - x), height: fine(Math.max(...at.map((p) => p.y)) - y) }
}

/** The frame, in the drawing's own metres: the part's box taken back through its transform. */
function frameOf(toPart: Matrix, size: PaperFramed['size']): PartAnchors['frame'] {
  const [a, b, c, d, e, f] = toPart
  const det = a * d - b * c
  const back = (x: number, y: number): { x: number; y: number } => ({ x: (d * (x - e) - c * (y - f)) / det, y: (a * (y - f) - b * (x - e)) / det })
  const corners = [back(0, 0), back(size.width, 0), back(0, size.height), back(size.width, size.height)]
  return {
    minX: fine(Math.min(...corners.map((p) => p.x))),
    minY: fine(Math.min(...corners.map((p) => p.y))),
    maxX: fine(Math.max(...corners.map((p) => p.x))),
    maxY: fine(Math.max(...corners.map((p) => p.y))),
  }
}

/** The part's file text and its anchors, from what was framed. */
export function paperFiles(laid: PaperLaid, done: PaperFramed, layers: Record<string, unknown>, anchors: PartAnchors['anchors'], north: number | null = null): { svg: string; anchors: PartAnchors } {
  return {
    svg: `${toSvg(done.root)}\n`,
    anchors: {
      part: laid.part,
      plan: laid.revision,
      scale: laid.scale,
      turn: 0,
      size: done.size,
      frame: frameOf(done.toPart, done.size),
      transform: done.toPart.map((value) => fine(value)) as unknown as Matrix,
      north,
      layers,
      anchors,
    },
  }
}
