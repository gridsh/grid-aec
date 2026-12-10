/**
 * A set recipe as the reader leaves it (SHP-7a): every expression read, every name checked, ready
 * to be worked out at any values. And the refusals the reader and the working out give.
 */
import type { Expression, Kind } from './expression'
import type { Recipe, Unit, Value } from './types'

/** Why a recipe was refused. The words for each are the message files' (`recipe/refused`). */
export type RecipeWhy =
  | 'not-json'
  | 'wrong-type'
  | 'missing-field'
  | 'unknown-field'
  | 'unknown-word'
  | 'unknown-part'
  | 'unknown-name'
  | 'unknown-function'
  | 'unknown-shape'
  | 'unknown-anchor'
  | 'unknown-slot'
  | 'unknown-recipe'
  | 'not-made-yet'
  | 'not-made'
  | 'made-twice'
  | 'name-taken'
  | 'name-form'
  | 'bad-expression'
  | 'wrong-argument-count'
  | 'wrong-kind'
  | 'too-long'
  | 'too-deep'
  | 'too-many-steps'
  | 'too-many-repeats'
  | 'too-many-dials'
  | 'too-many-names'
  | 'too-much-matching'
  | 'makes-nothing'
  | 'one-counter'
  | 'one-placing'
  | 'one-shape'
  | 'part-placed-freely'
  | 'raw-step'
  | 'uses-itself'
  | 'when-on-new-let'
  | 'bad-range'
  | 'bad-draw'
  | 'out-of-range'
  | 'not-an-option'
  | 'not-finite'
  | 'not-positive'
  | 'is-zero'
  | 'negative'
  | 'not-whole'
  | 'missing-fact'
  | 'bad-seed'
  | 'check-failed'

/**
 * One refusal: `recipe/refused`, or `recipe/check-failed` for a check that does not hold. It
 * names the recipe, the step (its name, a `let`'s name, or `steps[n]`) and the field, as a path
 * in the recipe (`steps[4].size[0]`); and, as they apply, the word refused with the nearest valid
 * one and the words allowed, the number with its range, and the case it was worked out at.
 */
export interface RecipeProblem {
  readonly code: 'recipe/refused' | 'recipe/check-failed'
  readonly recipe: string | null
  readonly step: string | null
  readonly field: string
  readonly why: RecipeWhy
  readonly word?: string
  readonly nearest?: string | null
  readonly known?: readonly string[]
  /** What the field needs, for `wrong-type` and `wrong-kind`: `object`, `number`, `three numbers` … */
  readonly expected?: string
  readonly found?: string
  /** Where in an expression, counting from 1. */
  readonly column?: number
  readonly value?: Value
  readonly range?: readonly [number, number]
  /** The values of the inputs, draws and facts the recipe was being worked out at. */
  readonly case?: Readonly<Record<string, Value>>
}

/** What a number must be once worked out. */
export type NumRule = 'num' | 'positive' | 'nonNegative' | 'nonZero' | 'count' | 'levels' | 'whole'

/** A name with `${…}` parts: literal text and expressions, in order. */
export interface NameTemplate {
  readonly text: string
  readonly parts: readonly (string | Expression)[]
}

/** A field's form once read: how to work it out at given values. */
export type Tree =
  | { readonly k: 'num'; readonly field: string; readonly e: Expression | number; readonly rule: NumRule }
  | { readonly k: 'fixed'; readonly v: unknown }
  | { readonly k: 'value'; readonly field: string; readonly e: Expression | Value }
  /** One shape made above, by its exact name. */
  | { readonly k: 'ref'; readonly field: string; readonly name: NameTemplate }
  /** Shapes made above; a name with `*` stands for every shape it matches. */
  | { readonly k: 'refs'; readonly field: string; readonly names: readonly NameTemplate[] }
  /** `floor`, a shape, or a shape's anchor. */
  | { readonly k: 'anchor'; readonly field: string; readonly name: NameTemplate | null; readonly anchor: string | null }
  | { readonly k: 'list'; readonly items: readonly Tree[] }
  | { readonly k: 'object'; readonly entries: readonly (readonly [string, Tree])[] }

export interface CompiledStep {
  readonly index: number
  /** The step's name as written, a `let`'s name, or `steps[n]`. */
  readonly label: string
  readonly kind: 'let' | 'op' | 'part' | 'use'
  readonly when: Expression | null
  readonly repeat: { readonly counter: string; readonly from: Tree; readonly below: Tree; readonly field: string } | null
  /** A `let`: its name and what it is set to. */
  readonly let?: { readonly name: string; readonly be: Expression | Value }
  /** A shape step: its kind's field and word (`op` and `box`, `part` and `rail`, `use` and a recipe's id). */
  readonly head?: readonly [string, string]
  /** A shape step: its name, made when the step runs. */
  readonly name?: NameTemplate
  /** A shape step's other fields, in order. */
  readonly body?: readonly (readonly [string, Tree])[]
  /** For a `use`: the recipe used, when the caller could give it, to hold its values to its ranges. */
  readonly used?: Recipe
}

/** An input, a draw or a fact the recipe is worked out at: what it is tried at when read. */
export interface Dial {
  readonly name: string
  readonly from: 'input' | 'design' | 'vary' | 'fact'
  readonly kind: Kind
  readonly least?: number
  readonly most?: number
  /** A pick's options, in the order written. */
  readonly options?: readonly Value[]
  /** Its start: a value, or for an input an expression of the facts and design draws. */
  readonly start: Value | Expression
  readonly whole: boolean
  /** An input's unit, or a draw's when it states one; a fact's. */
  readonly unit?: Unit
}

/** A read recipe: accepted, with every case it was tried at. */
export interface ReadRecipe {
  readonly recipe: Recipe
  readonly dials: readonly Dial[]
  readonly steps: readonly CompiledStep[]
  readonly out: NameTemplate
  readonly anchors: readonly (readonly [string, NameTemplate, string | null])[]
  readonly checks: readonly (readonly [Expression, number, number])[]
  /** The values every dial had in each case tried, the start first. */
  readonly cases: readonly Readonly<Record<string, Value>>[]
  /** Whether every corner case was tried, or the reader's budget left some. */
  readonly everyCorner: boolean
}
