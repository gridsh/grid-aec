/**
 * The parts a figure recipe is written with (LIN-3), as the recipe reader takes a kit's part
 * words: each with the options its `values` may set. A figure recipe takes proportions, words and
 * counts only, never points, and uses no step that makes a shape from nothing.
 *
 * - `skeleton`: the joints, sized as shares of `stature` (`eye`, `shoulder`, `hip`, `knee`,
 *   `breadth`, `head`) and widened by `build`.
 * - `pose`: what it does (`act`), where in a stride (`phase`), the leg it stands on (`weight`), a
 *   stoop in degrees, the seat it sits on, the stair it climbs (`rise`, `going`), which hand does
 *   something of its own, and its `turn`, degrees counter-clockwise from facing the group's front.
 * - `clothing`: one piece (`kind`), with its `length` 0 to 1.
 * - `carry`: a thing in one `hand`, on its back, or that it pushes or rides.
 */
import type { PartWord } from '../recipes'

export const FIGURE_PARTS: readonly PartWord[] = [
  { name: 'skeleton', options: ['stature', 'eye', 'shoulder', 'hip', 'knee', 'breadth', 'build', 'head'] },
  { name: 'pose', options: ['act', 'phase', 'weight', 'stoop', 'seat', 'rise', 'going', 'hand', 'turn'] },
  { name: 'clothing', options: ['kind', 'length'] },
  { name: 'carry', options: ['thing', 'hand'] },
]

/** What a figure's pose may be, in a recipe: the poses a wish names, and riding a bicycle. */
export const FIGURE_ACTS = ['stand', 'walk', 'sit', 'lean', 'reach', 'talk', 'climb', 'push', 'wheelchair', 'ride'] as const
