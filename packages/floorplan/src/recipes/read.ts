/**
 * The set recipe reader and checker (SHP-7a).
 *
 * A recipe is JSON: its inputs, draws and slots, then flat steps (shape steps such as `box` and `join`, `part`, `use`
 * and `let`), each with at most one `repeat` and one `when`, never holding other steps. Reading it:
 *
 * 1. Its form: every field known, of its kind, none missing. A word not known is refused with
 *    the nearest valid one: a field, a step kind, a part of the kit, a draw, a unit, an anchor, a
 *    slot, another recipe, a name in an expression.
 * 2. Its names: a step may use only shapes made above it and `let`s set above it. A name with a
 *    `*` stands for every shape it matches. One name made twice is allowed only to two steps
 *    each kept by a `when`, one at a time.
 * 3. Its numbers: every expression is worked out at each dial's least, start and most (inputs,
 *    draws, the placing's variation and the facts it reads), each in turn with the rest at their
 *    start, and, while there are few enough, at every corner of them all together. A number that
 *    is not finite, a size that is not positive, a count that is not whole, a shape named where
 *    it is not made, a repeat past the limit, a value another recipe does not take: each is
 *    refused with the case it showed at. A check that does not hold is `recipe/check-failed`.
 *
 * Only a recipe that passes all three is accepted. Nothing in a recipe runs as code. Pure: data
 * in, data out; the caller gives the kit's part names and any other recipe a step uses.
 */
import { closestId, likelyId } from '../types/nearest'
import { compileExpression, evaluate, RESERVED_WORDS, type Expression, type ExpressionProblem, type Kind, type Scope } from './expression'
import { drawRange, drawStart } from './draws'
import { FACTS, RECIPE_LIMITS, type FactRange } from './limits'
import { roundHalfAway } from './maths'
import { globMatches, starGlob, templateGlob, type Glob } from './glob'
import { run } from './run'
import type { CompiledStep, Dial, NameTemplate, NumRule, ReadRecipe, RecipeProblem, RecipeWhy, Tree } from './compiled'
import type { Recipe, Unit, Value } from './types'
import {
  ALONG,
  ATTACH_FIELDS,
  BESIDE_SIDES,
  DRAW_KINDS,
  FLOOR,
  IN_SIDES,
  INPUT_FIELDS,
  LET_FIELDS,
  OPS,
  PART_FIELDS,
  PART_WORDS,
  PLACINGS,
  PROFILES,
  RAW_OPS,
  RECIPE_FIELDS,
  SHAPE_ANCHORS,
  STEP_EXTRAS,
  UNITS,
  USE_FIELDS,
  type FieldSpec,
  type PartWord,
} from './vocabulary'

export type { ReadRecipe, RecipeProblem } from './compiled'

export interface ReadOptions {
  /** The kit's parts; the planned list when left out. */
  readonly parts?: readonly PartWord[]
  /** Another recipe a `use` step names, read already; undefined when there is none. */
  readonly recipes?: (id: string) => Recipe | undefined
  /** The ids of the recipes there are, to offer the nearest of an id not found. */
  readonly recipeIds?: readonly string[]
  /** Facts the caller gives besides the usual ones, with the range each is tried at. */
  readonly facts?: Readonly<Record<string, FactRange>>
  /** The profiles a step may name; `circle` and `rectangle` when left out. */
  readonly profiles?: readonly string[]
  /** Whether shape steps that make a shape from nothing (`box`, `push` …) are allowed. Yes when left out. */
  readonly rawSteps?: boolean
}

export type RecipeReading = { readonly ok: true; readonly recipe: ReadRecipe } | { readonly ok: false; readonly problems: readonly RecipeProblem[] }

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v)
/** A name an expression reads; never one of an object's own words such as `__proto__`. */
const IDENTIFIER = /^(?!__)[A-Za-z_][A-Za-z0-9_]*$/
const NAME_TEXT = /^[A-Za-z0-9_-]*$/
const NAME_TEXT_STAR = /^[A-Za-z0-9_*-]*$/
const RECIPE_ID = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/

/** The word in `known` nearest to `word`: a near spelling first, else the closest. */
function nearestOf(word: string, known: readonly string[]): string | null {
  return likelyId(word, known) ?? closestId(word, known)
}


/** A shape a step makes, as written, for finding the step a later name means. */
interface Made {
  readonly text: string
  readonly index: number
  /** Matches a name written with numbers where this one has `${…}`. */
  readonly glob: Glob
  /** The name with every `${…}` as 0, for matching a pattern with `*` against it. */
  readonly sample: string
  readonly anchors: readonly string[]
  readonly conditional: boolean
}

const sampleOf = (text: string): string => text.replace(/\$\{[^}]*\}/g, '0')

function madeOf(text: string, index: number, anchors: readonly string[], conditional: boolean): Made {
  return { text, index, glob: templateGlob(text), sample: sampleOf(text), anchors, conditional }
}

class Reader {
  readonly problems: RecipeProblem[] = []
  recipeId: string | null = null
  label: string | null = null
  readonly usedNames = new Set<string>()
  readonly facts: Readonly<Record<string, FactRange>>
  readonly parts: readonly PartWord[]
  readonly made: Made[] = []
  /** Every shape a step names, as written, for telling a name used too early from one never made. */
  named: Made[] = []
  slots: readonly string[] = []

  constructor(readonly options: ReadOptions) {
    this.facts = { ...FACTS, ...options.facts }
    this.parts = options.parts ?? PART_WORDS
  }

  add(problem: Omit<RecipeProblem, 'code' | 'recipe' | 'step'> & { readonly code?: RecipeProblem['code']; readonly step?: string | null }): null {
    this.problems.push({ code: 'recipe/refused', recipe: this.recipeId, step: this.label, ...problem })
    return null
  }

  unknown(field: string, why: RecipeWhy, word: string, known: readonly string[]): null {
    return this.add({ field, why, word, nearest: nearestOf(word, known), known })
  }

  wrongType(field: string, expected: string): null {
    return this.add({ field, why: 'wrong-type', expected })
  }

  /** Refuses the fields of `object` that `known` does not have. */
  fields(object: Json, known: readonly string[], field: string): void {
    for (const key of Object.keys(object)) if (!known.includes(key)) this.unknown(field === '' ? key : `${field}.${key}`, 'unknown-field', key, known)
  }

  required(object: Json, keys: readonly string[], field: string): boolean {
    let all = true
    for (const key of keys) {
      if (!(key in object)) {
        this.add({ field: field === '' ? key : `${field}.${key}`, why: 'missing-field', word: key })
        all = false
      }
    }
    return all
  }

  expressionProblem(field: string, problem: ExpressionProblem): null {
    const { why, ...rest } = problem
    return this.add({ field, why, ...rest })
  }

  compile(text: string, field: string, scope: Scope, wanted?: Kind): { e: Expression; kind: Kind } | null {
    const compiled = compileExpression(text, scope, wanted)
    if (!compiled.ok) return this.expressionProblem(field, compiled.problem)
    for (const name of compiled.names) this.usedNames.add(name)
    return { e: compiled.expression, kind: compiled.kind }
  }

  /** A number, or an expression that works one out. */
  num(v: unknown, field: string, scope: Scope, rule: NumRule): Tree | null {
    if (typeof v === 'number') return { k: 'num', field, e: v, rule }
    if (typeof v === 'string') {
      const c = this.compile(v, field, scope, 'number')
      return c && { k: 'num', field, e: c.e, rule }
    }
    return this.wrongType(field, 'number')
  }

  nums(v: unknown, field: string, scope: Scope, rule: NumRule, count: number, expected: string): Tree | null {
    if (!Array.isArray(v) || v.length !== count) return this.wrongType(field, expected)
    const items = v.map((item, i) => this.num(item, `${field}[${i}]`, scope, rule))
    return items.every((t) => t !== null) ? { k: 'list', items: items as Tree[] } : null
  }

  plainNumbers(v: unknown, count: number): v is number[] {
    return Array.isArray(v) && v.length === count && v.every((n) => typeof n === 'number')
  }

  /** A value of `values`: a number, yes or no, or an expression of any kind. */
  value(v: unknown, field: string, scope: Scope): { tree: Tree; kind: Kind } | null {
    if (typeof v === 'number') return { tree: { k: 'value', field, e: v }, kind: 'number' }
    if (typeof v === 'boolean') return { tree: { k: 'value', field, e: v }, kind: 'yes-no' }
    if (typeof v === 'string') {
      const c = this.compile(v, field, scope)
      return c && { tree: { k: 'value', field, e: c.e }, kind: c.kind }
    }
    return this.wrongType(field, 'number')
  }

  /** A name with `${…}` parts, each a whole number or a word worked out in `scope`. */
  nameTemplate(text: unknown, field: string, scope: Scope, star: boolean): NameTemplate | null {
    if (typeof text !== 'string') return this.wrongType(field, 'text')
    const pieces = text.split(/\$\{([^}]*)\}/)
    const parts: (string | Expression)[] = []
    let good = text.length > 0 && text.length <= RECIPE_LIMITS.nameLength
    pieces.forEach((piece, i) => {
      if (i % 2 === 0) {
        if (!(star ? NAME_TEXT_STAR : NAME_TEXT).test(piece)) good = false
        if (piece !== '') parts.push(piece)
        return
      }
      const c = this.compile(piece, field, scope)
      if (!c) good = false
      else if (c.kind === 'yes-no') good = !this.add({ field, why: 'wrong-kind', expected: 'number', found: 'yes-no' })
      else parts.push(c.e)
    })
    if (!good) {
      if (!this.problems.some((p) => p.field === field)) this.add({ field, why: 'name-form', word: text })
      return null
    }
    return { text, parts }
  }

  /** The shapes made above step `index` that a name means; refused when there are none. */
  shapesMeant(text: string, field: string, index: number): Made[] | null {
    const sample = sampleOf(text)
    const star = text.includes('*')
    const pattern = starGlob(sample)
    const means = (m: Made): boolean => (star ? globMatches(pattern, m.sample) : m.text === text || globMatches(m.glob, sample))
    const above = this.made.filter((m) => m.index < index && means(m))
    if (above.length > 0) return above
    if (this.named.some((m) => m.index >= index && means(m))) return this.add({ field, why: 'not-made-yet', word: text })
    return this.unknown(field, 'unknown-shape', text, [...new Set(this.made.map((m) => m.text))])
  }

  /** One shape made above, by name; `star` allows a pattern. */
  shape(text: unknown, field: string, index: number, scope: Scope, star: boolean): { template: NameTemplate; made: Made[] } | null {
    if (typeof text === 'string' && !star && text.includes('*')) return this.add({ field, why: 'one-shape', word: text })
    const template = this.nameTemplate(text, field, scope, star)
    if (!template) return null
    const made = this.shapesMeant(template.text, field, index)
    return made && { template, made }
  }

  /** `floor`, a shape, or `<shape>.<anchor>`. */
  anchor(text: unknown, field: string, index: number, scope: Scope, star: boolean): { template: NameTemplate | null; anchor: string | null } | null {
    if (text === FLOOR) return { template: null, anchor: null }
    if (typeof text !== 'string') return this.wrongType(field, 'text')
    const dot = text.indexOf('.')
    const shapeText = dot < 0 ? text : text.slice(0, dot)
    const anchor = dot < 0 ? null : text.slice(dot + 1)
    const meant = this.shape(shapeText, field, index, scope, star)
    if (!meant) return null
    if (anchor !== null) {
      const known = [...new Set(meant.made.flatMap((m) => m.anchors))]
      if (!known.includes(anchor)) return this.unknown(field, 'unknown-anchor', anchor, known)
    }
    return { template: meant.template, anchor }
  }

  profile(v: unknown, field: string, scope: Scope): Tree | null {
    if (!isObject(v)) return this.wrongType(field, 'object')
    if ('ring' in v) {
      this.fields(v, ['ring'], field)
      if (!Array.isArray(v['ring']) || v['ring'].length < 3) return this.wrongType(`${field}.ring`, 'three-or-more-points')
      const points = v['ring'].map((p, i) => this.nums(p, `${field}.ring[${i}]`, scope, 'num', 2, 'two-numbers'))
      return points.every((p) => p !== null) ? { k: 'object', entries: [['ring', { k: 'list', items: points as Tree[] }]] } : null
    }
    this.fields(v, ['named', 'size'], field)
    if (!this.required(v, ['named', 'size'], field)) return null
    const profiles = this.options.profiles ?? PROFILES
    if (typeof v['named'] !== 'string') return this.wrongType(`${field}.named`, 'text')
    if (!profiles.includes(v['named'])) return this.unknown(`${field}.named`, 'unknown-word', v['named'], profiles)
    const size = this.nums(v['size'], `${field}.size`, scope, 'positive', 2, 'two-numbers')
    return size && { k: 'object', entries: [['named', { k: 'fixed', v: v['named'] }], ['size', size]] }
  }

  path(v: unknown, field: string, scope: Scope): Tree | null {
    if (!isObject(v)) return this.wrongType(field, 'object')
    if ('along' in v) {
      this.fields(v, ['along', 'of'], field)
      if (!this.required(v, ['along', 'of'], field)) return null
      if (typeof v['along'] !== 'string' || !ALONG.includes(v['along'])) return this.unknown(`${field}.along`, 'unknown-word', String(v['along']), ALONG)
      if (typeof v['of'] !== 'string') return this.wrongType(`${field}.of`, 'text')
      return { k: 'object', entries: [['along', { k: 'fixed', v: v['along'] }], ['of', { k: 'fixed', v: v['of'] }]] }
    }
    this.fields(v, ['points', 'closed'], field)
    if (!this.required(v, ['points', 'closed'], field)) return null
    if (!Array.isArray(v['points']) || v['points'].length < 2) return this.wrongType(`${field}.points`, 'two-or-more-points')
    if (typeof v['closed'] !== 'boolean') return this.wrongType(`${field}.closed`, 'yes-no')
    const points = v['points'].map((p, i) => this.nums(p, `${field}.points[${i}]`, scope, 'num', 3, 'three-numbers'))
    return points.every((p) => p !== null) ? { k: 'object', entries: [['points', { k: 'list', items: points as Tree[] }], ['closed', { k: 'fixed', v: v['closed'] }]] } : null
  }

  /** One field of a shape step, by what the field holds. */
  opField(spec: FieldSpec, v: unknown, field: string, index: number, scope: Scope): Tree | null {
    if (Array.isArray(spec)) {
      if (typeof v !== 'string' || !spec.includes(v)) return this.unknown(field, 'unknown-word', String(v), spec)
      return { k: 'fixed', v }
    }
    switch (spec) {
      case 'of': {
        const meant = this.shape(v, field, index, scope, false)
        return meant && { k: 'ref', field, name: meant.template }
      }
      case 'with': {
        if (!Array.isArray(v) || v.length === 0) return this.wrongType(field, 'list-of-names')
        const names = v.map((name, i) => this.shape(name, `${field}[${i}]`, index, scope, true))
        return names.every((n) => n !== null) ? { k: 'refs', field, names: names.map((n) => n!.template) } : null
      }
      case 'num':
      case 'positive':
      case 'nonNegative':
      case 'count':
      case 'levels':
        return this.num(v, field, scope, spec)
      case 'vec3':
        return this.nums(v, field, scope, 'num', 3, 'three-numbers')
      case 'size3':
        return this.nums(v, field, scope, 'positive', 3, 'three-numbers')
      case 'scale3':
        return this.nums(v, field, scope, 'nonZero', 3, 'three-numbers')
      case 'profile':
        return this.profile(v, field, scope)
      case 'profiles': {
        if (!Array.isArray(v) || v.length < 2) return this.wrongType(field, 'two-or-more-profiles')
        const items = v.map((p, i) => this.profile(p, `${field}[${i}]`, scope))
        return items.every((t) => t !== null) ? { k: 'list', items: items as Tree[] } : null
      }
      case 'heights': {
        if (!Array.isArray(v)) return this.wrongType(field, 'list')
        const items = v.map((h, i) => this.num(h, `${field}[${i}]`, scope, 'num'))
        return items.every((t) => t !== null) ? { k: 'list', items: items as Tree[] } : null
      }
      case 'path':
        return this.path(v, field, scope)
      case 'plane': {
        if (!Array.isArray(v) || v.length !== 2) return this.wrongType(field, 'two-points')
        const items = v.map((p, i) => this.nums(p, `${field}[${i}]`, scope, 'num', 3, 'three-numbers'))
        return items.every((t) => t !== null) ? { k: 'list', items: items as Tree[] } : null
      }
      case 'text':
        return typeof v === 'string' ? { k: 'fixed', v } : this.wrongType(field, 'text')
      case 'name':
        return null
    }
    return null
  }

  /** Where a part or another recipe goes: by one anchor of a shape made above. */
  attach(v: unknown, field: string, index: number, scope: Scope): Tree | null {
    if (!isObject(v)) return this.wrongType(field, 'object')
    this.fields(v, ATTACH_FIELDS, field)
    const forms = PLACINGS.filter((p) => p in v)
    if (forms.length !== 1) return this.add({ field, why: 'one-placing', ...(forms.length > 0 ? { word: forms.join(' ') } : {}) })
    const form = forms[0]!
    const entries: (readonly [string, Tree])[] = []
    const place = (key: string): boolean => {
      const a = this.anchor(v[key], `${field}.${key}`, index, scope, false)
      if (a) entries.push([key, { k: 'anchor', field: `${field}.${key}`, name: a.template, anchor: a.anchor }])
      return a !== null
    }
    let good = place(form)
    if (form === 'from') good = this.required(v, ['to'], field) && place('to') && good
    else if ('to' in v) good = !!this.unknown(`${field}.to`, 'unknown-field', 'to', [form])
    if (form === 'in' || form === 'beside') {
      const sides = form === 'in' ? IN_SIDES : BESIDE_SIDES
      if (form === 'beside' && !this.required(v, ['side'], field)) good = false
      else if ('side' in v) {
        if (typeof v['side'] !== 'string' || !sides.includes(v['side'])) good = !!this.unknown(`${field}.side`, 'unknown-word', String(v['side']), sides)
        else entries.push(['side', { k: 'fixed', v: v['side'] }])
      }
    } else if ('side' in v) good = !!this.unknown(`${field}.side`, 'unknown-field', 'side', ['gap'])
    if (form === 'corners') {
      if (!this.required(v, ['inset'], field)) good = false
      else {
        const inset = this.num(v['inset'], `${field}.inset`, scope, 'nonNegative')
        if (inset) entries.push(['inset', inset])
        else good = false
      }
    } else if ('inset' in v) good = !!this.unknown(`${field}.inset`, 'unknown-field', 'inset', ['gap'])
    if ('gap' in v) {
      const gap = this.nums(v['gap'], `${field}.gap`, scope, 'num', 3, 'three-numbers')
      if (gap) entries.push(['gap', gap])
      else good = false
    }
    return good ? { k: 'object', entries } : null
  }

  /** A part's or another recipe's values; `takes` names what it takes, with each one's kind. */
  values(v: unknown, field: string, scope: Scope, takes: ReadonlyMap<string, Kind | null> | null): Tree | null {
    if (v === undefined) return { k: 'object', entries: [] }
    if (!isObject(v)) return this.wrongType(field, 'object')
    const entries: (readonly [string, Tree])[] = []
    let good = true
    for (const [key, raw] of Object.entries(v)) {
      const at = `${field}.${key}`
      if (takes && !takes.has(key)) {
        good = !!this.unknown(at, 'unknown-name', key, [...takes.keys()])
        continue
      }
      const value = this.value(raw, at, scope)
      if (!value) {
        good = false
        continue
      }
      const wanted = takes?.get(key)
      if (wanted && wanted !== value.kind) good = !!this.add({ field: at, why: 'wrong-kind', word: key, expected: wanted, found: value.kind })
      entries.push([key, value.tree])
    }
    return good ? { k: 'object', entries } : null
  }

  /** Whether recipe `id` comes back to `self` through the recipes it uses. */
  usesItself(id: string, self: string, depth: number, seen: Set<string>): boolean {
    if (id === self) return true
    if (depth > RECIPE_LIMITS.useDepth || seen.has(id)) return false
    seen.add(id)
    const recipe = this.options.recipes?.(id)
    if (!recipe || !Array.isArray(recipe.steps)) return false
    return recipe.steps.some((s) => isObject(s) && typeof s['use'] === 'string' && this.usesItself(s['use'], self, depth + 1, seen))
  }
}

/** The kind a pick's options are, or null when they mix numbers and words. */
function pickKind(options: readonly unknown[]): Kind | null {
  if (options.every((o) => typeof o === 'number')) return 'number'
  if (options.every((o) => typeof o === 'string')) return 'text'
  return null
}

/** Reads a recipe, given as JSON text or as parsed JSON, and checks it before accepting it. */
export function readRecipe(input: unknown, options: ReadOptions = {}): RecipeReading {
  const r = new Reader(options)
  let json = input
  if (typeof input === 'string') {
    try {
      json = JSON.parse(input)
    } catch {
      r.add({ field: '', why: 'not-json' })
      return { ok: false, problems: r.problems }
    }
  }
  if (!isObject(json)) {
    r.wrongType('', 'object')
    return { ok: false, problems: r.problems }
  }
  if (typeof json['recipe'] === 'string') r.recipeId = json['recipe']
  r.fields(json, RECIPE_FIELDS, '')
  r.required(json, ['recipe', 'version', 'name', 'steps', 'out'], '')
  if ('recipe' in json && (typeof json['recipe'] !== 'string' || !RECIPE_ID.test(json['recipe']))) r.add({ field: 'recipe', why: 'name-form', word: String(json['recipe']) })
  if ('version' in json && !(Number.isInteger(json['version']) && (json['version'] as number) >= 1)) r.wrongType('version', 'whole-number')
  if ('name' in json && (typeof json['name'] !== 'string' || json['name'] === '')) r.wrongType('name', 'text')
  if ('family' in json && typeof json['family'] !== 'string') r.wrongType('family', 'text')

  // The size the plan gives, and the facts.
  const factRanges: Record<string, FactRange> = { ...r.facts }
  if ('size' in json) {
    const size = json['size']
    if (!isObject(size)) r.wrongType('size', 'object')
    else {
      r.fields(size, ['width', 'depth', 'height'], 'size')
      if (r.required(size, ['width', 'depth', 'height'], 'size')) {
        for (const side of ['width', 'depth', 'height']) {
          const range = size[side]
          if (!r.plainNumbers(range, 2)) r.wrongType(`size.${side}`, 'two-numbers')
          else if (!(range[0] > 0 && range[0] <= range[1])) r.add({ field: `size.${side}`, why: 'bad-range', word: `size.${side}`, range: [range[0], range[1]] })
          else factRanges[`size.${side}`] = { least: range[0], start: (range[0] + range[1]) / 2, most: range[1], unit: 'm' }
        }
      }
    }
  }
  const taken = new Set<string>([...RESERVED_WORDS, ...Object.keys(factRanges)])
  const ownName = (name: string, field: string): boolean => {
    if (!IDENTIFIER.test(name) || name.length > RECIPE_LIMITS.nameLength) return !r.add({ field, why: 'name-form', word: name })
    if (taken.has(name)) return !r.add({ field, why: 'name-taken', word: name })
    taken.add(name)
    return true
  }
  const base = new Map<string, Kind>(Object.keys(factRanges).map((name) => [name, 'number' as Kind]))
  const designDials: Dial[] = []
  const inputDials: Dial[] = []
  const varyDials: Dial[] = []

  // Design draws: each a slider, drawn once from the design seed.
  const design = new Map<string, Kind>()
  if ('design' in json) {
    if (!isObject(json['design'])) r.wrongType('design', 'object')
    else {
      for (const [name, draw] of Object.entries(json['design'])) {
        const field = `design.${name}`
        if (!ownName(name, field)) continue
        if (!isObject(draw)) {
          r.wrongType(field, 'object')
          continue
        }
        const kinds = DRAW_KINDS.filter((k) => k in draw)
        if (kinds.length !== 1) {
          const other = Object.keys(draw).find((k) => !['unit', 'low', 'high'].includes(k))
          if (kinds.length === 0 && other) r.unknown(`${field}.${other}`, 'unknown-word', other, DRAW_KINDS)
          else r.add({ field, why: 'bad-draw', word: name })
          continue
        }
        const kind = kinds[0]!
        r.fields(draw, kind === 'normal' ? ['normal', 'low', 'high', 'unit'] : kind === 'pick' ? ['pick'] : [kind, 'unit'], field)
        if ('unit' in draw && (typeof draw['unit'] !== 'string' || !UNITS.includes(draw['unit']))) r.unknown(`${field}.unit`, 'unknown-word', String(draw['unit']), UNITS)
        const pair = draw[kind]
        let good = true
        let valueKind: Kind = 'number'
        if (kind === 'pick') {
          const options = Array.isArray(pair) ? pair : []
          good =
            options.length > 0 &&
            options.every((o) => Array.isArray(o) && o.length === 2 && (typeof o[0] === 'string' || typeof o[0] === 'number') && typeof o[1] === 'number' && o[1] > 0 && Number.isFinite(o[1])) &&
            new Set(options.map((o) => o[0])).size === options.length
          const k = good ? pickKind(options.map((o) => o[0])) : null
          if (!k) good = false
          else valueKind = k
        } else if (!r.plainNumbers(pair, 2)) good = false
        else if (kind === 'normal') {
          // The middle inside its range: else nearly every draw would be the nearer end.
          good = pair[1] > 0 && typeof draw['low'] === 'number' && typeof draw['high'] === 'number' && draw['low'] < draw['high'] && pair[0] >= draw['low'] && pair[0] <= draw['high']
        } else good = pair[0] < pair[1] && (kind !== 'logUniform' || pair[0] > 0)
        if (!good) {
          // Named all the same, so the steps that read it are not refused for it too.
          design.set(name, 'number')
          r.add({ field, why: 'bad-draw', word: name })
          continue
        }
        design.set(name, valueKind)
        const d = draw as unknown as Parameters<typeof drawRange>[0]
        const range = drawRange(d)
        designDials.push({
          name,
          from: 'design',
          kind: valueKind,
          ...(range ? { least: range[0], most: range[1] } : { options: (d as { pick: readonly (readonly [Value, number])[] }).pick.map(([o]) => o) }),
          start: drawStart(d),
          whole: false,
          ...('unit' in d && d.unit ? { unit: d.unit } : {}),
        })
      }
    }
  }

  // Inputs: each a slider with its unit and range.
  const inputs: { name: string; field: string; start: unknown; least?: number; most?: number; unit: string }[] = []
  if ('inputs' in json) {
    if (!isObject(json['inputs'])) r.wrongType('inputs', 'object')
    else {
      for (const [name, input] of Object.entries(json['inputs'])) {
        const field = `inputs.${name}`
        if (!ownName(name, field)) continue
        if (!isObject(input)) {
          r.wrongType(field, 'object')
          continue
        }
        r.fields(input, INPUT_FIELDS, field)
        if (!r.required(input, ['start', 'unit'], field)) continue
        const unit = input['unit']
        if (typeof unit !== 'string' || !UNITS.includes(unit)) {
          r.unknown(`${field}.unit`, 'unknown-word', String(unit), UNITS)
          continue
        }
        const ends: { least?: number; most?: number } = {}
        let good = true
        for (const end of ['least', 'most'] as const) {
          if (!(end in input)) continue
          const v = input[end]
          if (typeof v !== 'number') good = !!r.wrongType(`${field}.${end}`, 'number')
          else if (unit === 'count' && !Number.isInteger(v)) good = !!r.add({ field: `${field}.${end}`, why: 'not-whole', word: name, value: v })
          else ends[end] = v
        }
        if (unit === 'share') {
          ends.least ??= 0
          ends.most ??= 1
        }
        // Every input has a range, so it can be tried at both its ends; a share's is 0 to 1 unless stated.
        if (good && !r.required(input, ['least', 'most'].filter((end) => ends[end as 'least' | 'most'] === undefined && !(end in input)), field)) good = false
        if (!good) continue
        if (ends.least !== undefined && ends.most !== undefined && !(ends.least <= ends.most)) {
          r.add({ field, why: 'bad-range', word: name, range: [ends.least, ends.most] })
          continue
        }
        const start = input['start']
        if (typeof start === 'number') {
          if ((ends.least !== undefined && start < ends.least) || (ends.most !== undefined && start > ends.most)) {
            r.add({ field: `${field}.start`, why: 'out-of-range', word: name, value: start, range: [ends.least ?? -Infinity, ends.most ?? Infinity] })
            continue
          }
          if (unit === 'count' && !Number.isInteger(start)) {
            r.add({ field: `${field}.start`, why: 'not-whole', word: name, value: start })
            continue
          }
        } else if (typeof start !== 'string') {
          r.wrongType(`${field}.start`, 'number')
          continue
        }
        inputs.push({ name, field, start, ...ends, unit })
      }
    }
  }
  // An input's start may read the facts and the design draws.
  const startScope = new Map<string, Kind>([...base, ...design])
  for (const input of inputs) {
    let start: Value | Expression = input.start as number
    if (typeof input.start === 'string') {
      const c = r.compile(input.start, `${input.field}.start`, startScope, 'number')
      if (!c) continue
      start = c.e
    }
    inputDials.push({
      name: input.name,
      from: 'input',
      kind: 'number',
      ...(input.least !== undefined ? { least: input.least } : {}),
      ...(input.most !== undefined ? { most: input.most } : {}),
      start,
      whole: input.unit === 'count',
      unit: input.unit as Unit,
    })
  }

  // A placing's own small variation.
  const vary = new Map<string, Kind>()
  if ('vary' in json) {
    if (!isObject(json['vary'])) r.wrongType('vary', 'object')
    else {
      for (const [name, range] of Object.entries(json['vary'])) {
        const field = `vary.${name}`
        if (!ownName(name, field)) continue
        if (!r.plainNumbers(range, 2)) r.wrongType(field, 'two-numbers')
        else if (!(range[0] <= range[1])) r.add({ field, why: 'bad-range', word: name, range: [range[0], range[1]] })
        else {
          vary.set(name, 'number')
          varyDials.push({ name, from: 'vary', kind: 'number', least: range[0], most: range[1], start: (range[0] + range[1]) / 2, whole: false })
        }
      }
    }
  }

  if ('slots' in json) {
    const slots = json['slots']
    if (!isObject(slots)) r.wrongType('slots', 'object')
    else {
      for (const [name, material] of Object.entries(slots)) if (typeof material !== 'string') r.wrongType(`slots.${name}`, 'text')
      r.slots = Object.keys(slots)
    }
  }

  // The steps.
  const steps: CompiledStep[] = []
  const rawSteps = Array.isArray(json['steps']) ? json['steps'] : null
  if ('steps' in json && !rawSteps) r.wrongType('steps', 'list')
  if (rawSteps && rawSteps.length > RECIPE_LIMITS.steps) {
    r.add({ field: 'steps', why: 'too-many-steps', value: rawSteps.length, range: [0, RECIPE_LIMITS.steps] })
    return { ok: false, problems: r.problems }
  }
  // An input refused is still named, so the steps that read it are not refused for it too.
  for (const name of Object.keys(isObject(json['inputs']) ? json['inputs'] : {})) if (IDENTIFIER.test(name) && !RESERVED_WORDS.includes(name) && !design.has(name) && !vary.has(name)) base.set(name, 'number')
  for (const [name, kind] of design) base.set(name, kind)
  for (const [name, kind] of vary) base.set(name, kind)
  r.named = (rawSteps ?? []).flatMap((raw, index) =>
    isObject(raw) && typeof raw['name'] === 'string' && raw['name'].length <= RECIPE_LIMITS.nameLength && !('let' in raw) ? [madeOf(raw['name'], index, [], false)] : []
  )
  const lets = new Map<string, Kind>()
  const uses = new Map<number, Recipe>()
  ;(rawSteps ?? []).forEach((raw, index) => {
    const step = readStep(r, raw, index, base, lets, uses)
    if (step) steps.push(step)
  })
  r.label = null

  // What the recipe makes, the anchors it names and its checks.
  const finalScope = new Map<string, Kind>([...lets, ...base])
  const end = rawSteps ? rawSteps.length : 0
  const out = 'out' in json ? r.shape(json['out'], 'out', end, finalScope, false) : null
  const anchors: (readonly [string, NameTemplate, string | null])[] = []
  if ('anchors' in json) {
    if (!isObject(json['anchors'])) r.wrongType('anchors', 'object')
    else {
      for (const [name, text] of Object.entries(json['anchors'])) {
        if (!IDENTIFIER.test(name)) r.add({ field: `anchors.${name}`, why: 'name-form', word: name })
        if (typeof text !== 'string') {
          r.wrongType(`anchors.${name}`, 'text')
          continue
        }
        const dot = text.indexOf('.')
        const meant = r.shape(dot < 0 ? text : text.slice(0, dot), `anchors.${name}`, end, finalScope, true)
        if (!meant) continue
        const anchor = dot < 0 ? null : text.slice(dot + 1)
        const known = [...new Set(meant.made.flatMap((m) => m.anchors))]
        if (anchor !== null && !known.includes(anchor)) r.unknown(`anchors.${name}`, 'unknown-anchor', anchor, known)
        else anchors.push([name, meant.template, anchor])
      }
    }
  }
  const checks: (readonly [Expression, number, number])[] = []
  if ('checks' in json) {
    if (!Array.isArray(json['checks'])) r.wrongType('checks', 'list')
    else {
      json['checks'].forEach((check: unknown, i: number) => {
        const field = `checks[${i}]`
        if (!Array.isArray(check) || check.length !== 3 || typeof check[0] !== 'string' || typeof check[1] !== 'number' || typeof check[2] !== 'number') {
          r.wrongType(field, 'expression-least-most')
          return
        }
        if (!(check[1] <= check[2])) {
          r.add({ field, why: 'bad-range', range: [check[1], check[2]] })
          return
        }
        const c = r.compile(check[0], field, finalScope, 'number')
        if (c) checks.push([c.e, check[1], check[2]])
      })
    }
  }
  if (r.problems.length > 0 || !out) return { ok: false, problems: r.problems.length > 0 ? r.problems : [] }

  // The facts it reads become dials too.
  const dials: Dial[] = [...inputDials, ...designDials, ...varyDials]
  for (const [name, range] of Object.entries(factRanges)) {
    if (r.usedNames.has(name)) dials.push({ name, from: 'fact', kind: 'number', least: range.least, most: range.most, start: range.start, whole: false, unit: range.unit })
  }
  if (dials.length > RECIPE_LIMITS.dials) return { ok: false, problems: [{ code: 'recipe/refused', recipe: r.recipeId, step: null, field: '', why: 'too-many-dials', value: dials.length, range: [0, RECIPE_LIMITS.dials] }] }
  const read: Omit<ReadRecipe, 'cases' | 'everyCorner'> = { recipe: json as unknown as Recipe, dials, steps, out: out.template, anchors, checks }
  const tried = tryCases(read)
  if (tried.problems.length > 0) return { ok: false, problems: tried.problems }
  return { ok: true, recipe: { ...read, cases: tried.cases, everyCorner: tried.everyCorner } }
}

/** Reads one step. */
function readStep(r: Reader, raw: unknown, index: number, base: ReadonlyMap<string, Kind>, lets: Map<string, Kind>, uses: Map<number, Recipe>): CompiledStep | null {
  const field = `steps[${index}]`
  r.label = field
  if (!isObject(raw)) return r.wrongType(field, 'object')
  r.label = typeof raw['name'] === 'string' ? raw['name'] : typeof raw['let'] === 'string' ? raw['let'] : field
  const kind = 'op' in raw ? 'op' : 'let' in raw ? 'let' : 'use' in raw ? 'use' : 'part' in raw ? 'part' : null
  if (kind === null) return r.add({ field: `${field}.op`, why: 'missing-field', word: 'op' })
  let spec: Readonly<Record<string, FieldSpec>> = {}
  if (kind === 'op') {
    const op = raw['op']
    if (op === 'part') return r.add({ field: `${field}.op`, why: 'part-placed-freely', word: 'part' })
    if (typeof op !== 'string' || !(op in OPS)) return r.unknown(`${field}.op`, 'unknown-word', String(op), Object.keys(OPS))
    if (r.options.rawSteps === false && RAW_OPS.includes(op)) return r.add({ field: `${field}.op`, why: 'raw-step', word: op })
    spec = OPS[op]!
  }
  const known = kind === 'let' ? LET_FIELDS : kind === 'part' ? PART_FIELDS : kind === 'use' ? USE_FIELDS : ['op', ...Object.keys(spec), ...STEP_EXTRAS]
  const before = r.problems.length
  r.fields(raw, known, field)
  const required = kind === 'let' ? ['let', 'be'] : kind === 'op' ? Object.keys(spec) : [kind, 'name']
  if (!r.required(raw, required, field)) return null

  // A repeat's counter, in scope for this step only and named first, so it is the nearest offered.
  let repeat: CompiledStep['repeat'] = null
  let scope: Map<string, Kind> = new Map([...lets, ...base])
  if ('repeat' in raw) {
    const rep = raw['repeat']
    const keys = isObject(rep) ? Object.keys(rep) : []
    if (keys.length !== 1) return r.add({ field: `${field}.repeat`, why: 'one-counter' })
    const counter = keys[0]!
    const bounds = (rep as Json)[counter]
    const at = `${field}.repeat.${counter}`
    if (!IDENTIFIER.test(counter) || RESERVED_WORDS.includes(counter)) return r.add({ field: at, why: 'name-form', word: counter })
    if (scope.has(counter)) return r.add({ field: at, why: 'name-taken', word: counter })
    if (!Array.isArray(bounds) || bounds.length !== 2) return r.wrongType(at, 'two-numbers')
    const from = r.num(bounds[0], `${at}[0]`, scope, 'whole')
    const below = r.num(bounds[1], `${at}[1]`, scope, 'whole')
    if (!from || !below) return null
    repeat = { counter, from, below, field: at }
    scope = new Map([[counter, 'number'], ...scope])
  }
  let when: Expression | null = null
  if ('when' in raw) {
    if (typeof raw['when'] !== 'string') return r.wrongType(`${field}.when`, 'text')
    const c = r.compile(raw['when'], `${field}.when`, scope, 'yes-no')
    if (!c) return null
    when = c.e
  }

  if (kind === 'let') {
    const name = raw['let']
    if (typeof name !== 'string' || !IDENTIFIER.test(name) || RESERVED_WORDS.includes(name)) return r.add({ field: `${field}.let`, why: 'name-form', word: String(name) })
    if (base.has(name)) return r.add({ field: `${field}.let`, why: 'name-taken', word: name })
    const be = raw['be']
    let value: Expression | Value
    let valueKind: Kind
    if (typeof be === 'number') {
      value = be
      valueKind = 'number'
    } else if (typeof be === 'string') {
      const c = r.compile(be, `${field}.be`, scope)
      if (!c) {
        if (!lets.has(name)) lets.set(name, 'number')
        return null
      }
      value = c.e
      valueKind = c.kind
    } else return r.wrongType(`${field}.be`, 'number')
    const earlier = lets.get(name)
    if (earlier === undefined && when) return r.add({ field: `${field}.when`, why: 'when-on-new-let', word: name })
    if (earlier !== undefined && earlier !== valueKind) return r.add({ field: `${field}.be`, why: 'wrong-kind', word: name, expected: earlier, found: valueKind })
    lets.set(name, valueKind)
    return { index, label: name, kind: 'let', when, repeat: null, let: { name, be: value } }
  }

  const name = r.nameTemplate(raw['name'], `${field}.name`, scope, false)
  if (name && name.text === FLOOR) return r.add({ field: `${field}.name`, why: 'name-taken', word: FLOOR })
  const body: (readonly [string, Tree])[] = []
  let head: readonly [string, string]
  let anchors: readonly string[] = SHAPE_ANCHORS
  let used: Recipe | undefined
  let good = name !== null
  const push = (key: string, tree: Tree | null): void => {
    if (tree) body.push([key, tree])
    else good = false
  }
  if (kind === 'op') {
    head = ['op', raw['op'] as string]
    for (const [key, s] of Object.entries(spec)) if (s !== 'name') push(key, r.opField(s, raw[key], `${field}.${key}`, index, scope))
    if (raw['op'] === 'loft' && Array.isArray(raw['profiles']) && Array.isArray(raw['heights']) && raw['profiles'].length !== raw['heights'].length) {
      good = !!r.wrongType(`${field}.heights`, 'one-height-per-profile')
    }
  } else if (kind === 'part') {
    const word = raw['part']
    const part = typeof word === 'string' ? r.parts.find((p) => p.name === word) : undefined
    if (!part) return r.unknown(`${field}.part`, 'unknown-part', String(word), r.parts.map((p) => p.name))
    head = ['part', part.name]
    anchors = [...SHAPE_ANCHORS, ...(part.anchors ?? [])]
    if ('size' in raw) push('size', r.nums(raw['size'], `${field}.size`, scope, 'positive', 3, 'three-numbers'))
    push('values', r.values(raw['values'], `${field}.values`, scope, part.options ? new Map(part.options.map((o) => [o, null])) : null))
    if ('place' in raw) push('place', r.attach(raw['place'], `${field}.place`, index, scope))
    if ('slot' in raw) {
      const slot = raw['slot']
      if (typeof slot !== 'string' || !r.slots.includes(slot)) good = !!r.unknown(`${field}.slot`, 'unknown-slot', String(slot), r.slots)
      else body.push(['slot', { k: 'fixed', v: slot }])
    }
  } else {
    const id = raw['use']
    if (typeof id !== 'string') return r.wrongType(`${field}.use`, 'text')
    head = ['use', id]
    if (r.recipeId !== null && r.usesItself(id, r.recipeId, 0, new Set())) return r.add({ field: `${field}.use`, why: 'uses-itself', word: id })
    used = r.options.recipes?.(id)
    if (!used) return r.unknown(`${field}.use`, 'unknown-recipe', id, r.options.recipeIds ?? [])
    uses.set(index, used)
    anchors = [...SHAPE_ANCHORS, ...Object.keys(used.anchors ?? {})]
    const takes = new Map<string, Kind | null>()
    for (const input of Object.keys(used.inputs ?? {})) takes.set(input, 'number')
    for (const [drawName, draw] of Object.entries(used.design ?? {})) takes.set(drawName, 'pick' in draw ? pickKind(draw.pick.map(([o]) => o)) : 'number')
    push('values', r.values(raw['values'], `${field}.values`, scope, takes))
    if ('place' in raw) push('place', r.attach(raw['place'], `${field}.place`, index, scope))
  }
  if (!name) return null
  // A step refused still makes its shape, so the steps after it are not refused for naming it.
  const twin = r.made.find((m) => m.text === name.text)
  if (twin && !(twin.conditional && when)) return r.add({ field: `${field}.name`, why: 'name-taken', word: name.text })
  r.made.push(madeOf(name.text, index, anchors, when !== null))
  if (!good || r.problems.length > before) return null
  return { index, label: name.text, kind, when, repeat, head, name, body, ...(used ? { used } : {}) }
}

/** The values a dial is tried at besides its start: its least and most, or each option. */
function ends(dial: Dial): readonly Value[] {
  if (dial.options) return dial.options
  return [dial.least, dial.most].filter((v): v is number => v !== undefined)
}

const START = Symbol('start')
type Partial = Map<string, Value | typeof START>

/**
 * Tries a read recipe at every case: all at their start; each dial at each of its ends with the
 * rest at their start; and every corner of all the ends together, while there are no more than
 * `RECIPE_LIMITS.corners`. Says each mistake once, at the first case that shows it.
 */
function tryCases(read: Omit<ReadRecipe, 'cases' | 'everyCorner'>): { cases: Readonly<Record<string, Value>>[]; problems: RecipeProblem[]; everyCorner: boolean } {
  const startCase: Partial = new Map(read.dials.map((d) => [d.name, START]))
  const partials: Partial[] = [startCase]
  for (const dial of read.dials) for (const end of ends(dial)) partials.push(new Map([...startCase, [dial.name, end]]))
  const always = partials.length
  const corners = read.dials.reduce((n, d) => n * Math.max(1, ends(d).length), 1)
  let everyCorner = corners <= RECIPE_LIMITS.corners
  if (everyCorner) {
    let all: Partial[] = [new Map()]
    for (const dial of read.dials) {
      const values: readonly (Value | typeof START)[] = ends(dial).length > 0 ? ends(dial) : [START]
      all = all.flatMap((c) => values.map((v) => new Map([...c, [dial.name, v]])))
    }
    partials.push(...all)
  }

  const cases: Readonly<Record<string, Value>>[] = []
  const seen = new Set<string>()
  const problems: RecipeProblem[] = []
  const said = new Set<string>()
  const say = (problem: RecipeProblem): void => {
    const key = `${problem.field}|${problem.why}|${problem.word ?? ''}`
    if (said.has(key)) return
    said.add(key)
    problems.push(problem)
  }
  let work = 0
  for (const [i, partial] of partials.entries()) {
    // The corners are left once the budget is spent; the start and each end are always tried.
    if (i >= always && work >= RECIPE_LIMITS.readWork) {
      everyCorner = false
      break
    }
    const resolved = startValues(read, partial)
    const record = Object.fromEntries(resolved.values)
    const key = JSON.stringify(read.dials.map((d) => record[d.name] ?? null))
    if (seen.has(key)) continue
    seen.add(key)
    cases.push(record)
    if (resolved.problem) {
      say({ ...resolved.problem, case: record })
      continue
    }
    const result = run(read, resolved.values)
    work += result.work
    if (!result.ok) say({ code: 'recipe/refused', recipe: read.recipe.recipe, ...result.problem, case: record })
  }
  return { cases, problems, everyCorner }
}

/** A case's values, each dial at its start where the case leaves it there. */
export function startValues(read: Pick<ReadRecipe, 'dials' | 'recipe'>, partial: ReadonlyMap<string, Value | typeof START | undefined>): { values: Map<string, Value>; problem: RecipeProblem | null } {
  const values = new Map<string, Value>()
  // Facts and draws first: an input's start may read them.
  for (const dial of read.dials) {
    const v = partial.get(dial.name)
    if (dial.from !== 'input') values.set(dial.name, v === START || v === undefined ? (dial.start as Value) : v)
  }
  for (const dial of read.dials) {
    if (dial.from !== 'input') continue
    const v = partial.get(dial.name)
    if (v !== START && v !== undefined) {
      values.set(dial.name, v)
      continue
    }
    if (typeof dial.start !== 'object') {
      values.set(dial.name, dial.start)
      continue
    }
    const worked = evaluate(dial.start, values) as number
    if (!Number.isFinite(worked)) {
      return { values, problem: { code: 'recipe/refused', recipe: read.recipe.recipe, step: null, field: `inputs.${dial.name}.start`, why: 'not-finite', word: dial.name } }
    }
    // A start worked out from the facts is held inside its range, as a slider is.
    values.set(dial.name, Math.min(dial.most ?? Infinity, Math.max(dial.least ?? -Infinity, dial.whole ? roundHalfAway(worked) : worked)))
  }
  // In the dials' order, so every case lists them alike.
  return { values: new Map(read.dials.map((d) => [d.name, values.get(d.name)!])), problem: null }
}
