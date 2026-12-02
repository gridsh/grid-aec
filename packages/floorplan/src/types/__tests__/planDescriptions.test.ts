/**
 * MSG-46: every property of the plan's JSON Schema says what it means, from the one table
 * (`planDescriptions.ts`), so an agent reading the schema does not guess what `at`, `length`,
 * `turn` or `run` measure.
 */
import { describe, expect, it } from 'vitest'
import { PROPERTY_DESCRIPTIONS } from '../planDescriptions'
import { planJsonSchema } from '../planSchema'

type Node = Record<string, unknown>
const schema = planJsonSchema() as Node

/** Every property of the schema by its path, with its node. A reference is listed under its definition. */
function properties(): Map<string, Node> {
  const found = new Map<string, Node>()
  const walk = (path: string, node: unknown): void => {
    if (typeof node !== 'object' || node === null) return
    const at = node as Node
    for (const [name, property] of Object.entries((at['properties'] ?? {}) as Record<string, Node>)) {
      found.set(`${path}.${name}`, property)
      walk(`${path}.${name}`, property)
    }
    for (const key of ['items', 'additionalProperties']) if (!Array.isArray(at[key])) walk(path, at[key])
    for (const key of ['items', 'anyOf', 'allOf']) if (Array.isArray(at[key])) for (const part of at[key] as unknown[]) walk(path, part)
  }
  walk('(root)', schema)
  for (const [name, part] of Object.entries(schema['definitions'] as Record<string, Node>)) walk(name, part)
  return found
}

const all = properties()
const words = (path: string): string => String(all.get(path)?.['description'] ?? '')

describe("the plan's JSON Schema describes every property", () => {
  it('gives each property a description of its own', () => {
    expect(all.size).toBeGreaterThan(500)
    const bare = [...all].filter(([, property]) => typeof property['description'] !== 'string' || property['description'].trim() === '').map(([path]) => path)
    expect(bare).toEqual([])
  })

  it('has no description for a property the schema does not have', () => {
    expect(Object.keys(PROPERTY_DESCRIPTIONS).filter((path) => !all.has(path))).toEqual([])
  })

  it('says what at, length and turn mean for a parking bay', () => {
    expect(words('Bay.at')).toMatch(/middle/)
    expect(words('Bay.length')).toMatch(/along the plan's y/)
    expect(words('Bay.turn')).toMatch(/counter-clockwise/)
  })

  it('says which way a ramp runs, and what its ends are', () => {
    expect(words('Ramp.run')).toMatch(/from its edge on from to its edge on to/)
    expect(words('Ramp.slope')).toMatch(/percent/)
    expect(words('Ramp.width')).toMatch(/middle line/)
  })

  it('is the same every time', () => {
    expect(JSON.stringify(planJsonSchema())).toBe(JSON.stringify(schema))
  })
})
