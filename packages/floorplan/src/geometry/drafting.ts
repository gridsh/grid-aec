/**
 * SHT-68: Grid's drafting standard, in one table: the line weights a drawing to scale is drawn
 * with, what each weight draws, the hatch each wall type's material takes, the heights of its
 * text and its one typeface. Every drawing to build from reads it: the technical look of the
 * pictures (`packages/viewer/src/picture/look.ts`) and the sheets of the construction set. It is
 * pure data, so anything else that draws a plan can read the same table.
 *
 * - Four line weights, heaviest first: the walls the plan cuts; the openings and the edges seen
 *   below the cut; the fixtures; the furniture, the dimensions and the hatching, thinnest.
 * - Each weight is a pen in millimetres on the paper, one pen set for each of 1:50, 1:100 and
 *   1:200, a step finer for each halving of the scale. Any other scale takes the set of the one
 *   it is nearest to, by ratio (`draftingScaleFor`).
 * - A wall of a named type is hatched by its type's material, the n-th material of the plan in the
 *   n-th hatch (`WALL_HATCHES`, the same list the key under the drawing lists them by), from 1:50
 *   up, its lines `HATCH_SPACING` millimetres apart on the paper.
 * - Text is set at three heights on the paper, whatever the scale: notes, figures and marks at
 *   2.5 mm, room names at 3.5 mm, titles at 5 mm. One typeface for all of it.
 *
 * These are Grid's own choices from the usual pen sizes and text heights of drawings to build
 * from; no standard is copied here. Pure: numbers and names in, nothing drawn.
 */
import { MATERIAL_HATCHES, type MaterialHatch } from './materialHatch'

/** The scales the standard has a pen set for, as N in 1:N. */
export const DRAFTING_SCALES = [50, 100, 200] as const
export type DraftingScale = (typeof DRAFTING_SCALES)[number]

/** The four line weights, heaviest first. */
export const LINE_WEIGHTS = ['cut', 'medium', 'fine', 'finest'] as const
export type LineWeight = (typeof LINE_WEIGHTS)[number]

/** Each weight's pen, in millimetres on the paper, at each scale. */
export const PEN_WIDTHS: Readonly<Record<DraftingScale, Readonly<Record<LineWeight, number>>>> = {
  50: { cut: 0.7, medium: 0.35, fine: 0.25, finest: 0.18 },
  100: { cut: 0.5, medium: 0.25, fine: 0.18, finest: 0.13 },
  200: { cut: 0.35, medium: 0.18, fine: 0.13, finest: 0.1 }
}

/**
 * What a plan draws, by the weight it is drawn with: the walls and columns the plan cuts with the
 * heaviest; a door's leaf, a window's frame and its jambs, a step and an edge seen below the cut
 * (a floor's edge, a low wall, a railing) with the next; a fixture, a window's glass and a stair's
 * flights with the next; the furniture, every dimension and its extension lines, the hatching and
 * a door's swing with the thinnest.
 */
export const DRAFTED_WEIGHTS = {
  cutWall: 'cut',
  cutColumn: 'cut',
  doorLeaf: 'medium',
  windowFrame: 'medium',
  jamb: 'medium',
  step: 'medium',
  edgeInView: 'medium',
  fixture: 'fine',
  windowGlass: 'fine',
  stair: 'fine',
  furniture: 'finest',
  dimension: 'finest',
  hatch: 'finest',
  doorSwing: 'finest'
} as const satisfies Readonly<Record<string, LineWeight>>
export type DraftedElement = keyof typeof DRAFTED_WEIGHTS

/** The scale a wall's material hatch is drawn from, as N in 1:N: at this scale and larger. */
export const HATCH_FROM: DraftingScale = 50

/** How far apart a hatch's lines are, in millimetres on the paper, before its own share (`MaterialHatch.spacing`). */
export const HATCH_SPACING = 1.5

/** Each wall material's hatch, in turn by the plan's materials (`planWallMaterials`): the key under the drawing lists the same. */
export const WALL_HATCHES: readonly MaterialHatch[] = MATERIAL_HATCHES

/** The heights text is set at, in millimetres on the paper: notes, figures and marks; room names; titles. */
export const TEXT_HEIGHTS = { note: 2.5, roomName: 3.5, title: 5 } as const
export type TextKind = keyof typeof TEXT_HEIGHTS

/**
 * The one typeface every drawing to scale is set in: Source Sans 3 (SIL Open Font License 1.1),
 * which Grid ships with its sheets, then the usual sans-serif faces of a machine without it.
 */
export const DRAFTING_TYPEFACE = { name: 'Source Sans 3', family: "'Source Sans 3', Helvetica, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif" } as const

/**
 * The pen set for a scale: the one of 1:50, 1:100 and 1:200 it is nearest to, by ratio, so 1:70
 * draws with the 1:50 pens and 1:150 with the 1:200 pens.
 */
export function draftingScaleFor(scale: number): DraftingScale {
  if (scale <= Math.sqrt(50 * 100)) return 50
  if (scale <= Math.sqrt(100 * 200)) return 100
  return 200
}

/** The pen of a drawn element at a scale, in millimetres on the paper. */
export function penFor(element: DraftedElement, scale: number): number {
  return PEN_WIDTHS[draftingScaleFor(scale)][DRAFTED_WEIGHTS[element]]
}

/** How many times a kind of text's height is the notes', the figures a dimension is written in. */
export function textRatio(kind: TextKind): number {
  return TEXT_HEIGHTS[kind] / TEXT_HEIGHTS.note
}
