/**
 * CNT-70: the light kinds of the kinds registry (`itemKinds.ts`): a fitting on the ceiling
 * (`ceiling-light`), a shade hung from the ceiling on a cord (`pendant-light`) and a fitting on a wall
 * (`wall-light`). Each is of the group `point`, as an extinguisher is: it takes no floor and the
 * checks on where an item stands do not apply to it, so a wall light on its wall is said nothing
 * of. Its mounting height is the item's `elevation`, metres from its room's floor to its
 * underside; a ceiling light and a pendant are hung from the ceiling when they are placed (the
 * CLI's `edit/lights.ts`), their underside the room's height less their own.
 *
 * Each is drawn with its own symbol, inside its footprint in shares of it, raised in 3D as its
 * own solid, written to IFC as a flow terminal typed by an `IfcLightFixtureType`, and to a GLB as
 * a punctual light (`itemLight`). A light's output is Grid's own plain figure for its kind, for a
 * model to be lit when it is opened, never a product's or a requirement.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemBlock, ItemKindDefinition, ItemSymbol, SymbolPen } from './itemKinds'
import { LIGHT_KINDS, type Item, type ItemKind } from '../types/floorplan'
import { said } from '../messages/say'
import type { Vec2 } from './vec2'

type LightKind = (typeof LIGHT_KINDS)[number]

const disc = (p: SymbolPen): Vec2[] => p.ellipse(0, 0, 0.5, 0.5)
const short = (p: SymbolPen): number => Math.min(p.width, p.depth)
const about = (kind: ItemKind): ReturnType<typeof said> => said(`kind.about.${kind}`)
const line = (p: SymbolPen, ...uv: readonly (readonly [number, number])[]): Vec2[] => uv.map(([u, v]) => p.point(u, v))
const block = (outline: readonly Vec2[], bottom: number, top: number): ItemBlock => ({ outline, bottom, top })

/** The cross a light is drawn with, from corner to corner of a square of `r` shares round its middle. */
const cross = (p: SymbolPen, r: number, v = 0): Vec2[][] => [line(p, [-r, v - r], [r, v + r]), line(p, [r, v - r], [-r, v + r])]

/** A half disc with its flat along the item's back, the face it is fixed to. */
function halfDisc(p: SymbolPen, steps = 12): Vec2[] {
  const out: Vec2[] = []
  for (let i = 0; i <= steps; i++) {
    const t = (Math.PI * i) / steps
    out.push(p.point(0.5 * Math.cos(t), -0.5 + Math.sin(t)))
  }
  return out
}

/** A pendant's shade, the share of its footprint's shorter side it is deep, and its cord, a disc of a twentieth of it. */
function pendantSolid(p: SymbolPen, h: number): ItemBlock[] {
  const shade = Math.min(h, short(p) * 0.6)
  const cord = short(p) / 20
  return [block(disc(p), 0, shade), ...(h > shade ? [block(p.circle(0, 0, cord), shade, h)] : [])]
}

/** A light kind: every light's group, its IFC type and its words. */
const light = (kind: LightKind, word: string, symbol: (p: SymbolPen) => ItemSymbol, solid?: (p: SymbolPen, h: number) => readonly ItemBlock[]): ItemKindDefinition => ({
  kind,
  group: 'point',
  sides: false,
  ifc: { type: 'IFCLIGHTFIXTURETYPE', predefined: 'POINTSOURCE' },
  word,
  about: about(kind),
  symbol,
  ...(solid === undefined ? {} : { solid }),
})

/**
 * The light kinds, in `LIGHT_KINDS` order:
 *
 * - ceiling light: a disc with a cross through it, raised as a disc as deep as its height;
 * - pendant: a disc, a smaller disc in it and a cross through both, raised as its shade with its
 *   cord above it to the ceiling;
 * - wall light: a half disc against its back with a cross in it, raised as its footprint.
 */
export const LIGHT_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  light('ceiling-light', 'ceiling light', (p) => ({ rings: [disc(p)], lines: cross(p, 0.35) }), (p, h) => [block(disc(p), 0, h)]),
  light('pendant-light', 'pendant light', (p) => ({ rings: [disc(p), p.ellipse(0, 0, 0.2, 0.2)], lines: cross(p, 0.35) }), pendantSolid),
  light('wall-light', 'wall light', (p) => ({ rings: [halfDisc(p)], lines: cross(p, 0.25, -0.15) })),
]

/** Whether the kind is one of Grid's lights. */
export function isLightKind(kind: string): kind is LightKind {
  return (LIGHT_KINDS as readonly string[]).includes(kind)
}

/** Whether a light of this kind is hung from its room's ceiling when it is placed: a ceiling light and a pendant. */
export function hangsFromCeiling(kind: string): boolean {
  return kind === 'ceiling-light' || kind === 'pendant-light'
}

/**
 * Each light kind's output in lumens: Grid's own plain figure, about a household lamp's, so a model
 * is lit when it is opened. Not a product's figure and not a requirement.
 */
export const LIGHT_LUMENS: Readonly<Record<LightKind, number>> = {
  'ceiling-light': 800,
  'pendant-light': 800,
  'wall-light': 400,
}

/** The light an item gives: where it shines from, on the plan and metres above its room's floor, and its output. */
export interface ItemLight {
  readonly at: { readonly x: number; readonly y: number; readonly z: number }
  readonly lumens: number
}

/**
 * The light an item of a light kind gives, or null for any other kind: from the middle of its
 * footprint, at its underside (a ceiling light, a pendant's shade) or halfway up it (a wall light),
 * above its room's floor.
 */
export function itemLight(item: Pick<Item, 'kind' | 'at' | 'height' | 'elevation'>): ItemLight | null {
  if (!isLightKind(item.kind)) return null
  const elevation = item.elevation !== undefined && item.elevation > 0 ? item.elevation : 0
  const z = elevation + (item.kind === 'wall-light' ? item.height / 2 : 0)
  return { at: { x: item.at[0], y: item.at[1], z }, lumens: LIGHT_LUMENS[item.kind] }
}
