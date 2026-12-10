/**
 * SHT-73: the electrical point kinds of the kinds registry (`itemKinds.ts`), for a lighting and
 * sockets layout: a light switch (`switch`), a socket (`socket`) and a data point (`data-point`).
 * Each is of the group `point`, as a light is: it takes no floor, and the checks on where an item
 * stands do not apply to it. Its back is against the wall it is fixed to, and its mounting height
 * is the item's `elevation`.
 *
 * Each is drawn with its own plain symbol inside its footprint, in shares of it. Placed and drawn
 * only: no circuit, rating or load is stated, worked out or checked.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemKindDefinition, ItemSymbol, SymbolPen } from './itemKinds'
import { SERVICE_KINDS, type ItemKind } from '../types/floorplan'
import { said } from '../messages/say'
import type { Vec2 } from './vec2'

type ServiceKind = (typeof SERVICE_KINDS)[number]

const about = (kind: ItemKind): ReturnType<typeof said> => said(`kind.about.${kind}`)
const line = (p: SymbolPen, ...uv: readonly (readonly [number, number])[]): Vec2[] => uv.map(([u, v]) => p.point(u, v))

/** A half ellipse with its flat along the item's back, `ru` and `rv` shares out from the back's middle. */
function halfRound(p: SymbolPen, ru: number, rv: number, steps = 12): Vec2[] {
  const out: Vec2[] = []
  for (let i = 0; i <= steps; i++) {
    const t = (Math.PI * i) / steps
    out.push(p.point(ru * Math.cos(t), -0.5 + rv * Math.sin(t)))
  }
  return out
}

/** A switch's circle: its middle's share back from the item's middle, and its radius in shares. */
const SWITCH_V = -0.2
const SWITCH_R = 0.25

/** A service kind: every one's group and its words. */
const service = (kind: ServiceKind, word: string, symbol: (p: SymbolPen) => ItemSymbol): ItemKindDefinition => ({
  kind,
  group: 'point',
  sides: false,
  word,
  about: about(kind),
  symbol,
})

/**
 * The service kinds, in `SERVICE_KINDS` order:
 *
 * - switch: a small circle off its back with a short stroke out from it to its front corner;
 * - socket: a half round against its back with two short strokes out from it;
 * - data point: a triangle, its base along its back and its tip at its front.
 */
export const SERVICE_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  service('switch', 'light switch', (p) => ({ rings: [p.ellipse(0, SWITCH_V, SWITCH_R, SWITCH_R)], lines: [line(p, [SWITCH_R * Math.SQRT1_2, SWITCH_V + SWITCH_R * Math.SQRT1_2], [0.45, 0.45])] })),
  service('socket', 'socket', (p) => ({ rings: [halfRound(p, 0.45, 0.6)], lines: [line(p, [-0.2, 0.1], [-0.2, 0.5]), line(p, [0.2, 0.1], [0.2, 0.5])] })),
  service('data-point', 'data point', (p) => ({ rings: [line(p, [-0.5, -0.5], [0.5, -0.5], [0, 0.5])], lines: [] })),
]

/** Whether the kind is one of Grid's electrical points. */
export function isServiceKind(kind: string): kind is ServiceKind {
  return (SERVICE_KINDS as readonly string[]).includes(kind)
}
