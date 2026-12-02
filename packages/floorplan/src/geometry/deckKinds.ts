/**
 * CNT-77: the deck in the kinds registry (`itemKinds.ts`): a raised platform of boards on joists
 * and posts, laid out by `deckLayout` (`deck.ts`). It is furniture that may stand in the open
 * (`outdoor`) and that things stand on (`underfoot`, as a rug): drawn in plan, raised in 3D and,
 * standing in the open, seen in the elevations as every outdoor item is (CNT-72).
 *
 * In plan: its outline, a line between each row of boards, and its steps' treads past the side
 * they go down from. In 3D: its posts up to its frame, its frame (boards and joists together) to
 * its top, and each tread of its steps from the ground up to the tread's top. Its steps reach past
 * its footprint; the checks read the footprint, the deck itself.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemBlock, ItemKindDefinition, ItemSymbol, SymbolPen } from './itemKinds'
import type { Item } from '../types/floorplan'
import { said } from '../messages/say'
import { deckLayout, deckTreads, type DeckBox, type DeckLayout } from './deck'
import type { Vec2 } from './vec2'

/** The deck's layout from the pen, and the item's own figures when it is given. */
function layoutOf(p: SymbolPen, height: number, item?: Item): DeckLayout {
  return deckLayout({ size: [p.width, p.depth], height, deck: item?.deck })
}

/** A box in the deck's own metres, drawn with the pen in shares. */
const boxIn = (p: SymbolPen, b: DeckBox): Vec2[] => p.box(b.u0 / p.width, b.v0 / p.depth, b.u1 / p.width, b.v1 / p.depth)

function deckSymbol(p: SymbolPen, item?: Item): ItemSymbol {
  const layout = layoutOf(p, item?.height ?? 1, item)
  const lines: Vec2[][] = []
  for (let row = 1; row < layout.boards.rows; row++) {
    const v = -0.5 + (row * layout.boards.width) / p.depth
    lines.push([p.point(-0.5, v), p.point(0.5, v)])
  }
  const treads = deckTreads(layout).map((t) => boxIn(p, t.box))
  return { rings: [p.box(-0.5, -0.5, 0.5, 0.5), ...treads], lines }
}

function deckSolid(p: SymbolPen, height: number, item?: Item): ItemBlock[] {
  const layout = layoutOf(p, height, item)
  const under = height - layout.frame
  const half = layout.posts.size / 2
  const posts = layout.posts.rows.flatMap((v) =>
    layout.posts.along.map((u): ItemBlock => ({ outline: boxIn(p, { u0: u - half, v0: v - half, u1: u + half, v1: v + half }), bottom: 0, top: under }))
  )
  const treads = deckTreads(layout).map((t): ItemBlock => ({ outline: boxIn(p, t.box), bottom: 0, top: t.top }))
  return [...posts, { outline: p.box(-0.5, -0.5, 0.5, 0.5), bottom: under, top: height }, ...treads]
}

export const DECK_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  {
    kind: 'deck',
    group: 'furniture',
    outdoor: true,
    underfoot: true,
    sides: false,
    word: 'deck',
    about: said('kind.about.deck'),
    symbol: deckSymbol,
    solid: deckSolid,
  },
]
