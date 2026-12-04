/**
 * SHT-33: an elevation's dimension chains, drawn as a section's are (VEW-89).
 *
 * The core works the chains out (`facadeChains`), each standing on the facade's left edge or on
 * the lowest ground under it; this gives the room they take and draws them through the section's
 * own chain drawing (`sectionChainNodes`): the vertical chains past the level marks on the left,
 * nearest first, the horizontal ones under the ground line, nearest first. The facade's caption
 * goes under them (`captionDrop`).
 *
 * Pure: no DOM.
 */
import type { Bounds, Facade, FacadeChain } from '@ongrid/floorplan/geometry'
import { facadeGroundLine } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Look } from './look'
import { TEXT_PX } from './look'
import { chainBands, sectionChainNodes } from './sectionDimensions'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** How far under the lowest chain the caption's line stands, in pixels: its own words' height and a gap. */
const CAPTION_PAST_PX = 6

/**
 * The frame `base` widened, at `mpp` metres a pixel, for the chains: on the left past the level
 * marks there (`marksPx` wide), and under the lowest ground for the chains and the caption under them.
 */
export function aroundChains(base: Bounds, facade: Facade, chains: readonly FacadeChain[], marksPx: number, mpp: number): Bounds {
  if (chains.length === 0 || facade.extent === null) return base
  const bands = chainBands(chains)
  const lowest = Math.min(...facadeGroundLine(facade, facade.extent.u0, facade.extent.u1).map(([, z]) => z))
  const left = bands.left === 0 ? base.min.x : Math.min(base.min.x, facade.extent.u0 - (marksPx + bands.left) * mpp)
  const bottom = bands.bottom === 0 ? base.min.y : Math.min(base.min.y, lowest - (bands.bottom + TEXT_PX.dimension * 2 + CAPTION_PAST_PX) * mpp)
  const min = { x: left, y: bottom }
  return { min, max: base.max, width: base.max.x - min.x, height: base.max.y - min.y }
}

/** How far the caption under the facade drops to stand under the chains, in pixels. */
export function captionDrop(chains: readonly FacadeChain[]): number {
  const bottom = chainBands(chains).bottom
  return bottom === 0 ? 0 : bottom + CAPTION_PAST_PX
}

/** The chains as one SVG group, the vertical ones `marksPx` past the building's left edge. */
export function facadeChainGroup(chains: readonly FacadeChain[], marksPx: number, mpp: number, look: Look, paperScale: number | undefined, units: Display): SvgNode {
  return el('g', { 'data-part': 'facade-dimensions' }, sectionChainNodes(chains, marksPx, mpp, look, paperScale, units, 'facade-chain'))
}
