/**
 * The set recipe language (SHP-7a): a recipe's reader and checker, its expressions and its seeded
 * draws, needing no engine. Scale figures in drawings and the set's objects are read by it; making
 * a shape from the plain steps is the shape kit's.
 *
 * - `readRecipe`: reads a recipe and accepts it only once every name is known and every
 *   expression works out at each input's least, start and most.
 * - `workOut`: a read recipe for one placing, as plain steps.
 * - `sliders`: what a page shows a slider for.
 * - `RECIPE_SCHEMA`: the recipe's form as a JSON Schema, for an agent to write recipes against.
 */
import type { Dial, ReadRecipe } from './compiled'

export { readRecipe, type ReadOptions, type RecipeReading } from './read'
export { workOut, type Situation, type WorkedOut } from './workOut'
export { drawDesign, drawVary, drawKey, drawSeed, drawOne } from './draws'
export { compileExpression, evaluate, FUNCTION_NAMES, RESERVED_WORDS, type Kind, type Scope, type ExpressionProblem } from './expression'
export { Pcg32, unitFloat } from './pcg32'
export { blake3, blake3Hex } from './blake3'
export { sinDeg, cosDeg, ln, exp, roundHalfAway } from './maths'
export { RECIPE_LIMITS, FACTS, type FactRange } from './limits'
export { OPS, PART_WORDS, SHAPE_ANCHORS, type PartWord } from './vocabulary'
export { RECIPE_EXAMPLES } from './examples'
export { RECIPE_SCHEMA, type JsonSchema } from './schema'
export { globMatches, starGlob, templateGlob } from './glob'
export type { Dial, ReadRecipe, RecipeProblem, RecipeWhy } from './compiled'
export type * from './types'

/** A slider: an input, or a design draw a person may set in place of its draw. */
export type Slider = Pick<Dial, 'name' | 'from' | 'least' | 'most' | 'options' | 'unit' | 'whole'>

/** The sliders of a read recipe: its inputs, then its design draws, in the order written. */
export function sliders(read: ReadRecipe): Slider[] {
  return read.dials
    .filter((d) => d.from === 'input' || d.from === 'design')
    .map(({ name, from, least, most, options, unit, whole }) => ({
      name,
      from,
      whole,
      ...(least !== undefined ? { least } : {}),
      ...(most !== undefined ? { most } : {}),
      ...(options ? { options } : {}),
      ...(unit ? { unit } : {}),
    }))
}
