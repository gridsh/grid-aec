/**
 * VEW-89: a section's dimension chains, drawn as the plan's dimensions are.
 *
 * The core works the chains out (`sectionChains`), each standing on the building's left edge or
 * under its lowest part; this sets them out in pixels and draws each figure with the plan's own
 * `dimensionMark`: the vertical chains past the floor level marks on the left, nearest first, the
 * horizontal ones under the drawing, nearest first, each tied back by a short extension line.
 *
 * Pure: no DOM.
 */
import type { Dimension, SectionChain, Vec2 } from '@ongrid/floorplan/geometry'
import type { Figured } from './chainFigures'
import type { Display } from '@ongrid/floorplan/types/units'
import { drawingLengthDisplay, estimateTextWidth, placeDimensionLabel, withDisplay, type Box } from '../canvas2d/labelPlacement'
import { withSpanFigures } from './chainFigures'
import { TEXT_PX } from './look'
import type { Look } from './look'
import { dimensionClutter } from './markLayout'
import { boxRound, dimensionMark, figureLeading, paints } from './scene'
import { figureBox } from './wallTagMarks'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** How far the first chain stands past the level marks or the drawing, and the next chains past it, in pixels. */
const CHAIN_GAP_PX = 18
const CHAIN_STEP_PX = 30
/** How long the extension line that ties each figure back is, in pixels. */
const STUB_PX = 8
/** The room a chain's figures take past its outermost line, in pixels. */
const FIGURE_PX = estimateTextWidth('00.00', TEXT_PX.dimension) / 2 + 4

/** VEW-113: what is drawn of a chain, so an interior elevation's chains are drawn the same way. */
export type DrawnChain = Pick<SectionChain, 'axis'> & { readonly kind: string; readonly dimensions: readonly Dimension[] }

/** The room the chains take, in pixels: past the left level marks, and under the drawing. */
export function chainBands(chains: readonly DrawnChain[]): { readonly left: number; readonly bottom: number } {
  const band = (count: number): number => (count === 0 ? 0 : CHAIN_GAP_PX + (count - 1) * CHAIN_STEP_PX + FIGURE_PX)
  return { left: band(chains.filter((c) => c.axis === 'vertical').length), bottom: band(chains.filter((c) => c.axis === 'horizontal').length) }
}

/**
 * The chains as SVG, at `mpp` metres a pixel: the vertical ones `marksPx` past the building's left
 * edge (the room its level marks take), in the look's dimension paint and the units given. SHT-33:
 * an elevation's are drawn here too, each group named by `part`.
 */
export function sectionChainNodes(chains: readonly DrawnChain[], marksPx: number, mpp: number, look: Look, paperScale: number | undefined, units: Display, part = 'section-chain'): SvgNode[] {
  const paint = paints(look, mpp, paperScale)
  const count = { vertical: 0, horizontal: 0 }
  const stub = STUB_PX * mpp
  return withDisplay(units, () => chainNodes(chains, marksPx, mpp, look, paint, part, count, stub))
}

/** The chains as SVG, in the drawing's display, which `withDisplay` has set. */
function chainNodes(chains: readonly DrawnChain[], marksPx: number, mpp: number, look: Look, paint: ReturnType<typeof paints>, part: string, count: { vertical: number; horizontal: number }, stub: number): SvgNode[] {
  // FIX-3: the chains of one stretch printed so that their parts add up to the same overall.
  const figured = withSpanFigures(chains, drawingLengthDisplay())
  const setOut = figured.map((chain) => {
    const out = ((chain.axis === 'vertical' ? marksPx : 0) + CHAIN_GAP_PX + count[chain.axis]++ * CHAIN_STEP_PX) * mpp
    return chain.dimensions.map((d): Figured => {
      // From the stub's inner end, pushed out to the chain's line.
      const shift = (p: Vec2): Vec2 => ({ x: p.x + d.normal.x * (out - stub), y: p.y + d.normal.y * (out - stub) })
      const from = shift(d.from)
      const to = shift(d.to)
      return { ...d, from, to, offset: stub, labelAt: { x: (from.x + to.x) / 2 + d.normal.x * stub, y: (from.y + to.y) / 2 + d.normal.y * stub } }
    })
  })
  // As on the plan, a figure keeps off the ticks, the extension lines and the figures placed before it.
  // FIX-3: one with no room between its ticks is led out beside its chain, clear of the building.
  const clutter = dimensionClutter(setOut.flat(), mpp, look.draftedDimensions)
  const placed: Box[] = []
  const building = boxRound(chains.flatMap((chain) => chain.dimensions.flatMap((d) => [d.from, d.to])))
  const leading = figureLeading(setOut.flat(), building, mpp, look.draftedDimensions)
  // Each number placed as it is drawn, turned along its line where the look turns it.
  const drawnBox = (dim: Dimension) => (at: Vec2): Box => figureBox(at, dim, mpp, look.draftedDimensions)
  return chains.map((chain, i) =>
    el(
      'g',
      { 'data-part': part, 'data-chain': chain.kind, 'data-axis': chain.axis },
      setOut[i]!.map((dim) => {
        leading.drawn(dim)
        const labelAt = placeDimensionLabel(dim, [...placed, ...clutter], mpp, drawnBox(dim))
        const led = labelAt === null ? leading.lead(dim, [...placed, ...clutter]) : undefined
        const at = led?.at ?? labelAt
        if (at !== null) placed.push(drawnBox(dim)(at))
        return dimensionMark(dim, mpp, labelAt, undefined, paint, look.draftedDimensions, led)
      })
    )
  )
}
