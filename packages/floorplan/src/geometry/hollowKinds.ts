/**
 * CNT-69: the hollows of the kinds registry (`itemKinds.ts`): a `pool` and a `pit`, each set into
 * its room's floor and described by the item's `hollow` (`hollows.ts`). Both are fixtures. An item
 * that states a hollow, of these kinds or any other (a tank in the floor), is drawn by its outline
 * (`itemSymbol` and `itemSolid` in `items.ts`); the symbol and solid here are for a pool or pit
 * that states none (`item/hollow-missing`): its footprint, flat on the floor, as nothing is known
 * of how deep it is.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemKindDefinition, SymbolPen } from './itemKinds'
import type { ItemKind } from '../types/floorplan'
import { said } from '../messages/say'
import type { Vec2 } from './vec2'

const outline = (p: SymbolPen): Vec2[] => p.box(-0.5, -0.5, 0.5, 0.5)
const about = (kind: ItemKind): ReturnType<typeof said> => said(`kind.about.${kind}`)

/** A pool or a pit: with no hollow, its outline, raised in 3D a fortieth of its height, as a shower's tray is. */
function hollowKind(kind: 'pool' | 'pit'): ItemKindDefinition {
  return {
    kind,
    group: 'fixture',
    sides: false,
    word: kind,
    about: about(kind),
    symbol: (p) => ({ rings: [outline(p)], lines: [] }),
    solid: (p, h) => [{ outline: outline(p), bottom: 0, top: h / 40 }],
  }
}

/** The hollow kinds, in `HOLLOW_KINDS` order. */
export const HOLLOW_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [hollowKind('pool'), hollowKind('pit')]
