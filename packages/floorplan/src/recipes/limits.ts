/**
 * The limits the set recipe reader works to (SHP-7a), and the ranges it tries the host's facts
 * at. Each is Grid's own, chosen so a recipe from a stranger cannot make the reader work without
 * end, and none says anything about a building.
 *
 * They belong in the one table, `geometry/tolerances.ts`, read through `limit()`. They wait here,
 * named as the entries they will become, until they are moved there.
 */

export const RECIPE_LIMITS = {
  /** Steps a recipe may write, before repeats. */
  steps: 500,
  /** Repeats a recipe may make in one working out, all its steps together. */
  repeats: 10_000,
  /** Characters in one expression. */
  expressionLength: 1_000,
  /** Brackets and operators inside one another in one expression. */
  expressionDepth: 50,
  /** Characters in a name: a shape, an input, a draw, a slot or an anchor. */
  nameLength: 64,
  /** Pairs a clipped normal draw tries before it takes the nearest end of its range. */
  normalTries: 32,
  /**
   * What matching names against patterns with `*` may cost in one working out: 1 for a name a
   * pattern's fixed start or end rules out, else the pattern's length times the name's.
   */
  matching: 20_000_000,
  /** Names that patterns with `*` stand for, in `with` and the anchors, in one working out. */
  names: 20_000,
  /**
   * Shapes made, names listed and a hundredth of the matching done while a recipe is read, every
   * case together. Once it is spent, the corner cases not yet tried are left; the start and each
   * dial at its ends are always tried.
   */
  readWork: 1_000_000,
  /** Inputs, draws and facts a recipe may be worked out at, all together. */
  dials: 32,
  /** Cases of every dial at one of its ends together, tried when there are no more than this many. */
  corners: 256,
  /** Recipes inside one another through `use`, followed to find one that uses itself. */
  useDepth: 16,
} as const

/** A fact a recipe may read, with the range the reader tries it at and its start. */
export interface FactRange {
  readonly least: number
  readonly start: number
  readonly most: number
  readonly unit: 'm' | 'deg'
}

/**
 * The facts every recipe may read in an expression, and the range each is tried at when a recipe is
 * read. A host is what the object is made for: a window, a wall or a room. A recipe's own `size`
 * range replaces the size facts' when it states one.
 */
export const FACTS: Readonly<Record<string, FactRange>> = {
  'size.width': { least: 0.05, start: 1, most: 12, unit: 'm' },
  'size.depth': { least: 0.05, start: 0.6, most: 12, unit: 'm' },
  'size.height': { least: 0.05, start: 1, most: 6, unit: 'm' },
  'host.width': { least: 0.3, start: 1.2, most: 12, unit: 'm' },
  'host.height': { least: 0.3, start: 1.5, most: 6, unit: 'm' },
  'host.length': { least: 0.3, start: 4, most: 30, unit: 'm' },
  'sun.altitude': { least: 0, start: 45, most: 90, unit: 'deg' },
}
