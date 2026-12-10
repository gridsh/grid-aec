/**
 * SHP-7a: the set recipe's JSON Schema, worked out from the reader's own word lists. Every worked
 * example validates against it; a step that holds steps, an unknown field and a part placed by a
 * free x, y, z do not.
 */
import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'
import { RECIPE_SCHEMA } from '../schema'
import { RECIPE_EXAMPLES, LOUVRES } from '../examples'
import { OPS } from '../vocabulary'

const ajv = new Ajv({ allErrors: true })
const validate = ajv.compile(RECIPE_SCHEMA)
const changed = (change: (r: Record<string, unknown> & { steps: Record<string, unknown>[] }) => void): unknown => {
  const copy = JSON.parse(JSON.stringify(LOUVRES))
  change(copy)
  return copy
}

describe('the recipe schema', () => {
  it('is a schema a validator reads, with a step form for every shape step', () => {
    expect(ajv.validateSchema(RECIPE_SCHEMA)).toBe(true)
    const steps = (RECIPE_SCHEMA['definitions'] as { step: { anyOf: { properties: { op?: { const: string } } }[] } }).step.anyOf
    expect(steps.flatMap((s) => (s.properties.op ? [s.properties.op.const] : []))).toEqual(Object.keys(OPS))
  })

  it('accepts every worked example', () => {
    for (const recipe of RECIPE_EXAMPLES) expect(validate(recipe) ? [] : validate.errors, recipe.recipe).toEqual([])
  })

  it('refuses a step that holds other steps, an unknown field, two counters and two placings', () => {
    expect(validate(changed((r) => (r.steps[5]!['steps'] = [{ let: 'x', be: 1 }])))).toBe(false)
    expect(validate(changed((r) => (r.steps[1]!['sise'] = [1, 1, 1])))).toBe(false)
    expect(validate(changed((r) => (r['stpes'] = [])))).toBe(false)
    expect(validate(changed((r) => (r.steps[5]!['repeat'] = { i: [0, 'n'], j: [0, 2] })))).toBe(false)
    expect(validate(changed((r) => (r.steps[6]!['place'] = { on: 'post.top', under: 'post-far.top' })))).toBe(false)
    expect(validate(changed((r) => (r.steps[6]!['place'] = { from: 'post.top' })))).toBe(false)
  })

  it('refuses a part placed by a free x, y, z, a step kind it does not know, and an input with no range', () => {
    expect(validate(changed((r) => (r.steps[6] = { op: 'part', name: 'cap', part: 'rail', size: [1, 0.14, 0.04], values: {}, at: [0, 0, 1], turn: [0, 0, 0] })))).toBe(false)
    expect(validate(changed((r) => (r.steps[1]!['op'] = 'bxo')))).toBe(false)
    expect(validate(changed((r) => (r['inputs'] = { w: { start: 1, unit: 'm' } })))).toBe(false)
    expect(validate(changed((r) => (r['inputs'] = { w: { start: 0.5, unit: 'share' } })))).toBe(true)
  })
})
