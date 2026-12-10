/**
 * A read set recipe worked out for one placing (SHP-7a): the facts the host gives, the plan's
 * exact size, the values the sliders set, the design seed and the placing's id go in; plain
 * steps come out, every number worked out and every name a pattern stands for listed. Solving
 * anchors and making shapes is the shape kit's work, which takes these steps.
 *
 * A value outside its range is refused with the range; the plan's size outside the recipe's is
 * refused the same way. A design value not set is drawn from the design seed (0 when left out); a
 * variation is drawn from the placing's own seed, and is the middle of its range when no placing
 * is named.
 */
import { closestId, likelyId } from '../types/nearest'
import { drawKey, drawOne, drawRange, isInstanceId, isSeed } from './draws'
import { run } from './run'
import { startValues } from './read'
import type { ReadRecipe, RecipeProblem } from './compiled'
import type { PlainStep, Value } from './types'

export interface Situation {
  /** The facts the host gives: `host.width`, `sun.altitude` … */
  readonly facts?: Readonly<Record<string, number>>
  /** The plan's exact size, in metres. */
  readonly size?: { readonly width: number; readonly depth: number; readonly height: number }
  /** What the sliders set: inputs, and design values in place of their draws. */
  readonly values?: Readonly<Record<string, Value>>
  /** The design seed: a whole number from 0 to 2^53 − 1. 0 when left out. */
  readonly design?: number
  /** The placing's id, an id path such as `ground/item/chair-1`, that its variation is drawn for. */
  readonly instance?: string
}

export type WorkedOut =
  | {
      readonly ok: true
      readonly steps: readonly PlainStep[]
      readonly made: readonly string[]
      readonly values: Readonly<Record<string, Value>>
      readonly anchors: Readonly<Record<string, readonly string[]>>
    }
  | { readonly ok: false; readonly problems: readonly RecipeProblem[] }

/** Works a read recipe out for one placing. */
export function workOut(read: ReadRecipe, situation: Situation): WorkedOut {
  const recipe = read.recipe
  const problems: RecipeProblem[] = []
  const refuse = (problem: Omit<RecipeProblem, 'code' | 'recipe' | 'step'>): void => {
    problems.push({ code: 'recipe/refused', recipe: recipe.recipe, step: null, ...problem })
  }
  const seed = situation.design ?? 0
  if (!isSeed(seed)) refuse({ field: 'design', why: 'bad-seed', value: seed })
  if (situation.instance !== undefined && !isInstanceId(situation.instance)) refuse({ field: 'instance', why: 'bad-seed', value: situation.instance })

  const settable = read.dials.filter((d) => d.from === 'input' || d.from === 'design').map((d) => d.name)
  for (const name of Object.keys(situation.values ?? {})) {
    if (!settable.includes(name)) refuse({ field: `values.${name}`, why: 'unknown-name', word: name, nearest: likelyId(name, settable) ?? closestId(name, settable), known: settable })
  }

  const given = new Map<string, Value>()
  for (const dial of read.dials) {
    const field = `values.${dial.name}`
    if (dial.from === 'fact') {
      const side = dial.name.startsWith('size.') ? (dial.name.slice(5) as 'width' | 'depth' | 'height') : null
      const v = side && situation.size ? situation.size[side] : situation.facts && Object.hasOwn(situation.facts, dial.name) ? situation.facts[dial.name] : undefined
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        refuse({ field: dial.name, why: 'missing-fact', word: dial.name })
        continue
      }
      if (side && recipe.size && (v < recipe.size[side][0] || v > recipe.size[side][1])) {
        refuse({ field: dial.name, why: 'out-of-range', word: dial.name, value: v, range: recipe.size[side] })
        continue
      }
      given.set(dial.name, v)
      continue
    }
    if (dial.from === 'vary') {
      if (situation.instance !== undefined && problems.length === 0) {
        given.set(dial.name, drawOne({ uniform: [dial.least!, dial.most!] }, drawKey(recipe.recipe, recipe.version, seed, situation.instance, dial.name)))
      } else given.set(dial.name, dial.start as number)
      continue
    }
    const v = situation.values && Object.hasOwn(situation.values, dial.name) ? situation.values[dial.name] : undefined
    if (v === undefined) {
      if (dial.from === 'design' && problems.length === 0) given.set(dial.name, drawOne(recipe.design![dial.name]!, drawKey(recipe.recipe, recipe.version, seed, '', dial.name)))
      continue
    }
    if (dial.options) {
      if (!dial.options.includes(v)) refuse({ field, why: 'not-an-option', word: dial.name, value: v, known: dial.options.map(String) })
      else given.set(dial.name, v)
      continue
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      refuse({ field, why: 'wrong-type', word: dial.name, expected: 'number' })
      continue
    }
    const range = dial.from === 'design' ? drawRange(recipe.design![dial.name]!) : ([dial.least ?? -Infinity, dial.most ?? Infinity] as const)
    if (range && (v < range[0] || v > range[1])) refuse({ field, why: 'out-of-range', word: dial.name, value: v, range })
    else if (dial.whole && !Number.isInteger(v)) refuse({ field, why: 'not-whole', word: dial.name, value: v })
    else given.set(dial.name, v)
  }
  if (problems.length > 0) return { ok: false, problems }

  const resolved = startValues(read, given)
  if (resolved.problem) return { ok: false, problems: [resolved.problem] }
  const result = run(read, resolved.values)
  if (!result.ok) return { ok: false, problems: [{ code: 'recipe/refused', recipe: recipe.recipe, ...result.problem }] }
  return result
}
