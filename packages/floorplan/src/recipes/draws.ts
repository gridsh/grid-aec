/**
 * The seeded draws of the set recipes (SHP-7a, S3 rule 11).
 *
 * Each draw has its own key: the recipe, its version, the design seed, the placing's id (empty for
 * a `design` draw) and the draw's name, joined by `|`. The first 16 bytes of BLAKE3 of the key, as
 * UTF-8, seed a PCG32 (the state, then the stream: `rand_pcg::Pcg32::from_seed` in Rust). So a
 * draw never depends on another, and adding one shifts none of the rest; copies with one design
 * seed match, as a real set of chairs does; and the same plan and seed give the same object on
 * every system.
 *
 * - `uniform [a, b]`: a + u (b − a), u the generator's first number in [0, 1).
 * - `logUniform [a, b]`: e to the power ln a + u (ln b − ln a), with Grid's own `ln` and `exp`.
 * - `normal [middle, spread]` clipped to `low` and `high`: pairs of numbers are turned into a normal
 *   one by Box and Muller's method (G. E. P. Box and M. E. Muller, "A Note on the Generation of
 *   Random Normal Deviates", 1958) until one falls inside; after `normalTries` pairs, the nearer
 *   end of the range is taken. A drawn value never piles up at an end.
 * - `pick`: u × the sum of the weights, walked through the weights in the order written.
 */
import { blake3 } from './blake3'
import { RECIPE_LIMITS } from './limits'
import { cosDeg, exp, ln } from './maths'
import { Pcg32 } from './pcg32'
import type { Draw, Recipe, Value } from './types'

/** The largest design seed: the scene contract's seed numbers are whole numbers below 2^53. */
export const LARGEST_SEED = Number.MAX_SAFE_INTEGER

/** Whether a design seed is one a draw can be keyed by. */
export function isSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= LARGEST_SEED
}

/** Whether a placing's id can be part of a key: text without the bar that joins the parts. */
export function isInstanceId(id: string): boolean {
  return !id.includes('|')
}

/** The key of one draw. Throws on a seed or a part a key cannot hold: the callers check first. */
export function drawKey(recipe: string, version: number, designSeed: number, instance: string, name: string): string {
  if (!isSeed(designSeed) || !Number.isInteger(version)) throw new RangeError('recipe/bad-seed')
  for (const part of [recipe, instance, name]) if (!isInstanceId(part)) throw new RangeError('recipe/bad-seed')
  return [recipe, String(version), String(designSeed), instance, name].join('|')
}

/** The 16 bytes a draw's generator starts from. */
export function drawSeed(key: string): Uint8Array {
  return blake3(new TextEncoder().encode(key)).slice(0, 16)
}

/** One draw, from its own generator. */
export function drawOne(draw: Draw, key: string): Value {
  const rng = Pcg32.fromSeedBytes(drawSeed(key))
  if ('uniform' in draw) {
    const [a, b] = draw.uniform
    return a + rng.nextUnit() * (b - a)
  }
  if ('logUniform' in draw) {
    const [a, b] = draw.logUniform
    const la = ln(a)
    return Math.min(b, Math.max(a, exp(la + rng.nextUnit() * (ln(b) - la))))
  }
  if ('normal' in draw) {
    const [middle, spread] = draw.normal
    let last = middle
    for (let i = 0; i < RECIPE_LIMITS.normalTries; i++) {
      const u = 1 - rng.nextUnit()
      const v = rng.nextUnit()
      last = middle + spread * Math.sqrt(-2 * ln(u)) * cosDeg(360 * v)
      if (last >= draw.low && last <= draw.high) return last
    }
    return Math.min(draw.high, Math.max(draw.low, last))
  }
  const total = draw.pick.reduce((sum, [, weight]) => sum + weight, 0)
  const target = rng.nextUnit() * total
  let reached = 0
  for (const [value, weight] of draw.pick) {
    reached += weight
    if (target < reached) return value
  }
  return draw.pick[draw.pick.length - 1]![0]
}

/** Every `design` draw of a recipe, from one design seed. */
export function drawDesign(recipe: Recipe, designSeed: number): Record<string, Value> {
  const out: Record<string, Value> = {}
  for (const [name, draw] of Object.entries(recipe.design ?? {})) out[name] = drawOne(draw, drawKey(recipe.recipe, recipe.version, designSeed, '', name))
  return out
}

/** Every `vary` draw of a recipe, for one placing. */
export function drawVary(recipe: Recipe, designSeed: number, instance: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [name, [least, most]] of Object.entries(recipe.vary ?? {})) {
    out[name] = drawOne({ uniform: [least, most] }, drawKey(recipe.recipe, recipe.version, designSeed, instance, name)) as number
  }
  return out
}

/** The range a draw keeps to, or null for a pick. */
export function drawRange(draw: Draw): readonly [number, number] | null {
  if ('uniform' in draw) return draw.uniform
  if ('logUniform' in draw) return draw.logUniform
  if ('normal' in draw) return [draw.low, draw.high]
  return null
}

/**
 * The value a draw is tried at as its start when a recipe is read: the middle of a uniform draw,
 * the geometric middle of a log-uniform one, a normal's middle (inside its range), and the
 * heaviest pick, the first of them on a tie.
 */
export function drawStart(draw: Draw): Value {
  if ('uniform' in draw) return (draw.uniform[0] + draw.uniform[1]) / 2
  if ('logUniform' in draw) return Math.sqrt(draw.logUniform[0] * draw.logUniform[1])
  if ('normal' in draw) return Math.min(draw.high, Math.max(draw.low, draw.normal[0]))
  let best = draw.pick[0]!
  for (const option of draw.pick) if (option[1] > best[1]) best = option
  return best[0]
}
