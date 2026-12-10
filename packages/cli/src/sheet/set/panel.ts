/**
 * SHT-73: a panel of words beside the set's title block, at the foot of a floor's page: the
 * structure sheet's note, the lighting and sockets sheet's legend. The panel and the block are
 * laid out as one block (`drawingSheet.ts`'s `block` hook), so the floor's drawing keeps clear
 * of both. On a paper too narrow to set the panel beside the block, it stands over it.
 *
 * Pure: no file, no canvas.
 */
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { GAP, type TitleBlock } from '../drawingSheet'
import { SET_BLOCK_WIDTH } from './titleBlock'

/** The panel's width beside the block, in millimetres. */
export const PANEL_WIDTH = 70

/** What a panel draws: its height at a width, and its elements with its top left at (x, y). */
export interface SetPanel {
  readonly height: (width: number) => number
  readonly nodes: (x: number, y: number, width: number) => SvgNode[]
}

/** The width a block with a panel beside it asks for. */
export const PANELLED_WIDTH = PANEL_WIDTH + GAP + SET_BLOCK_WIDTH

/**
 * The set's block of `width` with the panel beside it on its left, both standing on the foot;
 * when `width` holds no panel beside a whole block, the block takes the width and the panel stands
 * over it.
 */
export function withPanel(width: number, block: (width: number) => TitleBlock, panel: SetPanel): TitleBlock {
  if (width >= PANELLED_WIDTH) {
    const own = block(width - PANEL_WIDTH - GAP)
    const panelWidth = width - own.width - GAP
    const panelHeight = panel.height(panelWidth)
    const height = Math.max(own.height, panelHeight)
    return {
      width,
      height,
      nodes: (x, y) => [...panel.nodes(x, y + height - panelHeight, panelWidth), ...own.nodes(x + panelWidth + GAP, y + height - own.height)],
    }
  }
  const own = block(width)
  const panelHeight = panel.height(width)
  return {
    width,
    height: panelHeight + GAP + own.height,
    nodes: (x, y) => [...panel.nodes(x, y, width), ...own.nodes(x, y + panelHeight + GAP)],
  }
}
