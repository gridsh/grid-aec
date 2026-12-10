/**
 * The figure recipes Grid ships (LIN-3): twelve base recipes as JSON in the set recipe language,
 * one file a recipe in `library/`, each read and checked by the recipe reader before it is used.
 *
 * Every one is Grid's own, written from the proportions in `sizes.ts`: none is traced from a
 * figure library, a book or a scan, and none holds a list of points.
 */
import { readRecipe, type ReadRecipe, type Recipe, type RecipeProblem } from '../recipes'
import { FIGURE_PARTS } from './parts'
import adultWithChild from './library/adult-with-child.json'
import audience from './library/audience.json'
import child from './library/child.json'
import cyclist from './library/cyclist.json'
import leaning from './library/leaning.json'
import olderWithStick from './library/older-with-stick.json'
import seated from './library/seated.json'
import standing from './library/standing.json'
import talkingPair from './library/talking-pair.json'
import walking from './library/walking.json'
import wheelchairUser from './library/wheelchair-user.json'
import withPram from './library/with-pram.json'

/** The base recipes, by id, as written. */
export const FIGURE_RECIPES: Readonly<Record<string, Recipe>> = Object.fromEntries(
  [standing, walking, seated, leaning, talkingPair, adultWithChild, child, olderWithStick, wheelchairUser, withPram, cyclist, audience].map((r) => [r.recipe, r as unknown as Recipe])
)

/** The ids of the base recipes, in the order written. */
export const FIGURE_RECIPE_IDS: readonly string[] = Object.keys(FIGURE_RECIPES)

/** How a figure recipe is read: with the figure's parts only, and no step that makes a shape from nothing. */
export function figureReadOptions(recipes: Readonly<Record<string, Recipe>> = FIGURE_RECIPES) {
  return {
    parts: FIGURE_PARTS,
    recipes: (id: string) => recipes[id],
    recipeIds: Object.keys(recipes),
    rawSteps: false,
  } as const
}

const read = new Map<string, ReadRecipe>()

/** A base recipe, read and checked once; throws `figures/bad-recipe` when it does not read, which a test keeps from happening. */
export function figureRecipe(id: string): ReadRecipe {
  const kept = read.get(id)
  if (kept) return kept
  const recipe = FIGURE_RECIPES[id]
  if (!recipe) throw new RangeError('figures/unknown-recipe')
  const reading = readRecipe(recipe, figureReadOptions())
  if (!reading.ok) throw new RangeError('figures/bad-recipe')
  read.set(id, reading.recipe)
  return reading.recipe
}

/** Reads any figure recipe, one an agent or a person wrote among them, with the base recipes to use. */
export function readFigureRecipe(input: unknown): { readonly ok: true; readonly recipe: ReadRecipe } | { readonly ok: false; readonly problems: readonly RecipeProblem[] } {
  return readRecipe(input, figureReadOptions())
}
