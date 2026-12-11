/**
 * SHT-80: the dimension chains an elevation, a section or a room's wall draws as a part, by kind
 * and side, taken from the chains each drawing already works out (`facadeChains`,
 * `sectionChains`, the interior elevation's own) and drawn with the section's chain drawing
 * (`sectionChainNodes`), never made anew. A grid's chain is its lines' spacing, from the grid
 * marks the drawing meets. A chain the core stands up the left end is moved to the right end for
 * `e`, and one under the drawing over it for `n`; the chains of one side are laid nearest the
 * drawing first, past the level marks on that side.
 */
import type { Dimension, GridMark } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Look } from '@ongrid/viewer/src/picture/look'
import { sectionChainNodes, type DrawnChain } from '@ongrid/viewer/src/picture/sectionDimensions'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { ChainSide, SideChainAsked, SideChainKind } from './contract'

/** The drawing's edges, in its own metres (x across, y up): where a chain moved to its right end or over it stands. */
export interface ChainEdges {
  readonly left: number
  readonly right: number
  readonly bottom: number
  readonly top: number
}

/** The order a side's chains are laid in, nearest the drawing first. */
const NEAREST: readonly SideChainKind[] = ['openings', 'heights', 'grids', 'overall']

const isVertical = (side: ChainSide): boolean => side === 'w' || side === 'e'

/** A chain moved to the side asked: up the right end for `e`, over the drawing for `n`. */
function onSide(chain: DrawnChain, side: ChainSide, edges: ChainEdges): DrawnChain {
  if (side === 'w' || side === 's') {
    // Up the left end, or under the drawing: where the core stands its chains, a chain standing inside moved out to the edge.
    const at = side === 'w' ? edges.left : null
    return at === null ? chain : { ...chain, dimensions: chain.dimensions.map((d) => moved(d, { x: at, y: null }, { x: -1, y: 0 })) }
  }
  const to = side === 'e' ? { x: edges.right, y: null } : { x: null, y: edges.top }
  return { ...chain, dimensions: chain.dimensions.map((d) => moved(d, to, side === 'e' ? { x: 1, y: 0 } : { x: 0, y: 1 })) }
}

function moved(d: Dimension, to: { readonly x: number | null; readonly y: number | null }, normal: { readonly x: number; readonly y: number }): Dimension {
  const from = { x: to.x ?? d.from.x, y: to.y ?? d.from.y }
  const end = { x: to.x ?? d.to.x, y: to.y ?? d.to.y }
  return { ...d, from, to: end, normal, offset: 0, labelAt: { x: (from.x + end.x) / 2, y: (from.y + end.y) / 2 } }
}

/** SHT-80: a grid's chain: the spacing of the grid lines the drawing meets, left to right, under it at `bottom`. */
export function gridChain(marks: readonly GridMark[] | undefined, bottom: number): DrawnChain | null {
  const at = [...new Set((marks ?? []).map((mark) => mark.at))].sort((a, b) => a - b)
  if (at.length < 2) return null
  const dimensions: Dimension[] = at.slice(1).map((x, i) => {
    const from = { x: at[i]!, y: bottom }
    const to = { x, y: bottom }
    return { id: `part-grids-${i}`, kind: 'grid', from, to, value: x - at[i]!, normal: { x: 0, y: -1 }, offset: 0, labelAt: { x: (from.x + to.x) / 2, y: bottom }, measuredTo: ['centre-line', 'centre-line'], side: 'bottom' }
  })
  return { kind: 'grids', axis: 'horizontal', dimensions }
}

/** The chains asked, by side, each the drawing's chain of that kind running that way, nearest first. */
export function chainsBySide(asked: readonly SideChainAsked[], pick: (kind: SideChainKind, vertical: boolean) => readonly DrawnChain[]): Map<ChainSide, { kind: SideChainKind; chains: DrawnChain[] }[]> {
  const out = new Map<ChainSide, { kind: SideChainKind; chains: DrawnChain[] }[]>()
  for (const side of ['s', 'w', 'e', 'n'] as const) {
    const kinds = NEAREST.filter((kind) => asked.some((chain) => chain.side === side && chain.kind === kind))
    if (kinds.length > 0) out.set(side, kinds.map((kind) => ({ kind, chains: [...pick(kind, isVertical(side))] })))
  }
  return out
}

/**
 * The chains as SVG, at `mpp` metres a pixel: each side's in its own group, `marks` the pixels
 * the level marks take past the drawing's left and right ends.
 */
export function sideChainNodes(bySide: ReadonlyMap<ChainSide, readonly { kind: SideChainKind; chains: readonly DrawnChain[] }[]>, edges: ChainEdges, marks: { readonly left: number; readonly right: number }, mpp: number, look: Look, scale: number, units: Display): SvgNode[] {
  const nodes: SvgNode[] = []
  for (const [side, strings] of bySide) {
    const chains = strings.flatMap((string) => string.chains.map((chain) => ({ kind: string.kind, chain: onSide(chain, side, edges) })))
    if (chains.length === 0) continue
    const drawn = sectionChainNodes(chains.map(({ kind, chain }) => ({ ...chain, kind })), side === 'e' ? marks.right : side === 'w' ? marks.left : 0, mpp, look, scale, units, 'part-chain')
    nodes.push(el('g', { 'data-part': 'part-chains', 'data-side': side }, drawn.map((node, i) => ({ ...node, attrs: { ...node.attrs, 'data-kind': chains[i]!.kind, 'data-side': side } }))))
  }
  return nodes
}
