/**
 * The set recipe's form as a JSON Schema (SHP-7a), draft-07, worked out from the reader's own word
 * lists (`vocabulary.ts`, `limits.ts`), so the two never drift apart. The grammar is flat: a step
 * never holds other steps, so the whole of it fits one strict schema that can be handed to an
 * agent to write recipes against.
 *
 * It says what JSON Schema can: every field, its kind, the words a field takes, at most one
 * counter for a repeat and one placing for a part. What it cannot, the reader checks: names used
 * before they are made, the nearest valid word, and every expression worked out at each input's
 * least, start and most. A recipe the schema accepts may still be refused; one it refuses, the
 * reader refuses too. Pure data.
 */
import { RECIPE_LIMITS } from './limits'
import { ALONG, BESIDE_SIDES, IN_SIDES, OPS, PLACINGS, PROFILES, UNITS, type FieldSpec } from './vocabulary'

export type JsonSchema = { readonly [key: string]: unknown }

const ref = (name: string): JsonSchema => ({ $ref: `#/definitions/${name}` })
const object = (properties: Record<string, JsonSchema>, required: readonly string[] = []): JsonSchema => ({
  type: 'object',
  properties,
  ...(required.length > 0 ? { required } : {}),
  additionalProperties: false,
})
const list = (items: JsonSchema, least = 0, most?: number): JsonSchema => ({ type: 'array', items, ...(least > 0 ? { minItems: least } : {}), ...(most !== undefined ? { maxItems: most } : {}) })
const tuple = (items: readonly JsonSchema[]): JsonSchema => ({ type: 'array', items, minItems: items.length, maxItems: items.length, additionalItems: false })

/** An input, draw or `let` name: no dots, no leading `__`. */
const IDENTIFIER = '^(?!__)[A-Za-z_][A-Za-z0-9_]*$'
/** A shape's name, with `${…}` parts. */
const NAME = '^(?:[A-Za-z0-9_-]|\\$\\{[^}]*\\})+$'
/** A shape's name, or a pattern with `*`. */
const PATTERN = '^(?:[A-Za-z0-9_*-]|\\$\\{[^}]*\\})+$'

const FIELD: Readonly<Record<Exclude<FieldSpec, readonly string[]>, JsonSchema>> = {
  name: ref('name'),
  of: ref('name'),
  with: list(ref('pattern'), 1),
  num: ref('num'),
  positive: ref('num'),
  nonNegative: ref('num'),
  count: ref('num'),
  levels: ref('num'),
  vec3: ref('vec3'),
  size3: ref('vec3'),
  scale3: ref('vec3'),
  profile: ref('profile'),
  profiles: list(ref('profile'), 2),
  path: ref('path'),
  plane: tuple([ref('vec3'), ref('vec3')]),
  heights: list(ref('num')),
  text: { type: 'string' },
}

const REPEAT_WHEN = { repeat: ref('repeat'), when: ref('condition') }

function opStep(op: string, fields: Readonly<Record<string, FieldSpec>>): JsonSchema {
  const properties: Record<string, JsonSchema> = { op: { const: op } }
  for (const [key, spec] of Object.entries(fields)) properties[key] = Array.isArray(spec) ? { enum: spec } : FIELD[spec as Exclude<FieldSpec, readonly string[]>]
  return object({ ...properties, ...REPEAT_WHEN }, ['op', ...Object.keys(fields)])
}

/** Exactly one placing word, with the fields that go with it. */
const ATTACH: JsonSchema = {
  ...object({
    on: ref('anchor'),
    under: ref('anchor'),
    in: ref('anchor'),
    against: ref('anchor'),
    beside: ref('anchor'),
    from: ref('anchor'),
    to: ref('anchor'),
    corners: ref('anchor'),
    side: { enum: [...new Set([...IN_SIDES, ...BESIDE_SIDES])] },
    inset: ref('num'),
    gap: ref('vec3'),
  }),
  oneOf: PLACINGS.map((word) => ({ required: [word] })),
  dependencies: { from: ['to'], to: ['from'], beside: ['side'], corners: ['inset'], inset: ['corners'] },
}

const DRAW: JsonSchema = {
  anyOf: [
    object({ uniform: ref('pair'), unit: { enum: UNITS } }, ['uniform']),
    object({ logUniform: ref('pair'), unit: { enum: UNITS } }, ['logUniform']),
    object({ normal: ref('pair'), low: { type: 'number' }, high: { type: 'number' }, unit: { enum: UNITS } }, ['normal', 'low', 'high']),
    object({ pick: list(tuple([{ type: ['string', 'number'] }, { type: 'number', exclusiveMinimum: 0 }]), 1) }, ['pick']),
  ],
}

const INPUT: JsonSchema = {
  ...object({ start: ref('num'), least: { type: 'number' }, most: { type: 'number' }, unit: { enum: UNITS } }, ['start', 'unit']),
  // Every input has a range, but a share's is 0 to 1 when it states none.
  if: { properties: { unit: { const: 'share' } } },
  else: { required: ['least', 'most'] },
}

/** The JSON Schema of a set recipe. */
export const RECIPE_SCHEMA: JsonSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'Set recipe',
  ...object(
    {
      recipe: { type: 'string', pattern: '^[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*$' },
      version: { type: 'integer', minimum: 1 },
      name: { type: 'string', minLength: 1 },
      family: { type: 'string' },
      size: object({ width: ref('pair'), depth: ref('pair'), height: ref('pair') }, ['width', 'depth', 'height']),
      inputs: { type: 'object', propertyNames: { pattern: IDENTIFIER }, additionalProperties: INPUT },
      design: { type: 'object', propertyNames: { pattern: IDENTIFIER }, additionalProperties: DRAW },
      vary: { type: 'object', propertyNames: { pattern: IDENTIFIER }, additionalProperties: ref('pair') },
      slots: { type: 'object', additionalProperties: { type: 'string' } },
      steps: list(ref('step'), 0, RECIPE_LIMITS.steps),
      anchors: { type: 'object', propertyNames: { pattern: IDENTIFIER }, additionalProperties: { type: 'string' } },
      checks: list(tuple([{ type: 'string' }, { type: 'number' }, { type: 'number' }])),
      out: ref('name'),
    },
    ['recipe', 'version', 'name', 'steps', 'out']
  ),
  definitions: {
    num: { anyOf: [{ type: 'number' }, { type: 'string', minLength: 1, maxLength: RECIPE_LIMITS.expressionLength }] },
    condition: { type: 'string', minLength: 1, maxLength: RECIPE_LIMITS.expressionLength },
    pair: tuple([{ type: 'number' }, { type: 'number' }]),
    vec3: tuple([ref('num'), ref('num'), ref('num')]),
    name: { type: 'string', maxLength: RECIPE_LIMITS.nameLength, pattern: NAME },
    pattern: { type: 'string', maxLength: RECIPE_LIMITS.nameLength, pattern: PATTERN },
    anchor: { type: 'string' },
    repeat: { type: 'object', minProperties: 1, maxProperties: 1, propertyNames: { pattern: IDENTIFIER }, additionalProperties: tuple([ref('num'), ref('num')]) },
    values: { type: 'object', additionalProperties: { anyOf: [{ type: 'number' }, { type: 'string' }, { type: 'boolean' }] } },
    profile: {
      anyOf: [
        object({ ring: list(tuple([ref('num'), ref('num')]), 3) }, ['ring']),
        object({ named: { enum: PROFILES }, size: tuple([ref('num'), ref('num')]) }, ['named', 'size']),
      ],
    },
    path: {
      anyOf: [object({ points: list(ref('vec3'), 2), closed: { type: 'boolean' } }, ['points', 'closed']), object({ along: { enum: ALONG }, of: { type: 'string' } }, ['along', 'of'])],
    },
    attach: ATTACH,
    step: {
      anyOf: [
        object({ let: { type: 'string', pattern: IDENTIFIER }, be: ref('num'), when: ref('condition') }, ['let', 'be']),
        object({ part: { type: 'string' }, name: ref('name'), size: ref('vec3'), values: ref('values'), place: ref('attach'), slot: { type: 'string' }, ...REPEAT_WHEN }, ['part', 'name']),
        object({ use: { type: 'string' }, name: ref('name'), values: ref('values'), place: ref('attach'), ...REPEAT_WHEN }, ['use', 'name']),
        ...Object.entries(OPS).map(([op, fields]) => opStep(op, fields)),
      ],
    },
  },
}
