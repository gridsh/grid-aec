/**
 * Working a read recipe out at one set of values (SHP-7a): the `let`s in order, each step kept or
 * left by its `when`, each repeat counted out, every expression made a number, every name a
 * pattern stands for listed, and the checks tried. The reader runs this at every case it tries; a
 * placing runs it once. It stops at the first mistake and says where.
 */
import { evaluate, type Expression } from './expression'
import { RECIPE_LIMITS } from './limits'
import { drawRange } from './draws'
import { matchCost, patternOf, starGlob, type Pattern } from './glob'
import type { CompiledStep, NameTemplate, NumRule, ReadRecipe, RecipeProblem, Tree } from './compiled'
import type { PlainStep, Recipe, Value } from './types'

/** A mistake found while working out: everything of a problem but the recipe and the case. */
export type RunProblem = Omit<RecipeProblem, 'recipe' | 'case' | 'code'> & { readonly code?: RecipeProblem['code'] }

export type RunResult =
  | {
      readonly ok: true
      readonly steps: readonly PlainStep[]
      /** Every shape made, in the order made. */
      readonly made: readonly string[]
      /** The value of every input, draw, fact and `let` at the end. */
      readonly values: Readonly<Record<string, Value>>
      /** Each named anchor, as the anchors of the shapes made that it stands for. */
      readonly anchors: Readonly<Record<string, readonly string[]>>
      /** Shapes made, names listed and matching done: what the reader counts against its budget. */
      readonly work: number
    }
  | { readonly ok: false; readonly problem: RunProblem; readonly work: number }

class Stop {
  constructor(readonly problem: RunProblem) {}
}


class Runner {
  readonly env: Map<string, Value>
  readonly made: string[] = []
  readonly madeSet = new Set<string>()
  repeats = 0
  /** Names listed by patterns, in `with` and the anchors. */
  listed = 0
  step: CompiledStep | null = null
  /** Each pattern's matches so far, and how far down the shapes made it has looked. */
  private readonly matches = new Map<string, { readonly pattern: Pattern; checked: number; readonly hits: string[] }>()
  /** What matching names against patterns has cost, whatever the patterns: counted against a limit. */
  matchingWork = 0

  constructor(dials: ReadonlyMap<string, Value>) {
    this.env = new Map(dials)
  }

  stop(problem: Omit<RunProblem, 'step'>): never {
    throw new Stop({ step: this.step?.label ?? null, ...problem })
  }

  value(e: Expression | Value, field: string): Value {
    const v = typeof e === 'object' ? evaluate(e, this.env) : e
    if (typeof v === 'number' && !Number.isFinite(v)) this.stop({ field, why: 'not-finite' })
    return v
  }

  number(e: Expression | number, field: string, rule: NumRule): number {
    const v = this.value(e, field) as number
    const whole = rule === 'count' || rule === 'levels' || rule === 'whole'
    if (whole && !Number.isInteger(v)) this.stop({ field, why: 'not-whole', value: v })
    if ((rule === 'positive' || rule === 'count') && !(v > 0)) this.stop({ field, why: 'not-positive', value: v })
    if ((rule === 'nonNegative' || rule === 'levels') && v < 0) this.stop({ field, why: 'negative', value: v })
    if (rule === 'nonZero' && v === 0) this.stop({ field, why: 'is-zero', value: v })
    return v + 0
  }

  name(template: NameTemplate, field: string): string {
    return template.parts
      .map((part) => {
        if (typeof part === 'string') return part
        const v = this.value(part, field)
        if (typeof v === 'number' && !Number.isInteger(v)) this.stop({ field, why: 'not-whole', value: v })
        return String(v)
      })
      .join('')
  }

  shape(template: NameTemplate, field: string): string {
    const name = this.name(template, field)
    if (!this.madeSet.has(name)) this.stop({ field, why: 'not-made', word: name })
    return name
  }

  /** Work done: each shape made and each name listed counts 1, matching a hundredth of its cost. */
  work(): number {
    return this.made.length + this.listed + Math.ceil(this.matchingWork / 100)
  }

  /** Every shape made so far that a pattern with `*` stands for, in the order made. */
  matching(pattern: string, field: string): readonly string[] {
    let entry = this.matches.get(pattern)
    if (!entry) {
      entry = { pattern: patternOf(starGlob(pattern)), checked: 0, hits: [] }
      this.matches.set(pattern, entry)
    }
    for (; entry.checked < this.made.length; entry.checked++) {
      const name = this.made[entry.checked]!
      const [hit, cost] = matchCost(entry.pattern, name)
      if (hit) entry.hits.push(name)
      this.matchingWork += cost
      if (this.matchingWork > RECIPE_LIMITS.matching) this.stop({ field, why: 'too-much-matching', value: this.matchingWork, range: [0, RECIPE_LIMITS.matching] })
    }
    this.listed += entry.hits.length
    if (this.listed > RECIPE_LIMITS.names) this.stop({ field, why: 'too-many-names', value: this.listed, range: [0, RECIPE_LIMITS.names] })
    return entry.hits
  }

  tree(t: Tree): unknown {
    switch (t.k) {
      case 'num':
        return this.number(t.e, t.field, t.rule)
      case 'fixed':
        return t.v
      case 'value':
        return this.value(t.e, t.field)
      case 'ref':
        return this.shape(t.name, t.field)
      case 'refs': {
        const names = t.names.flatMap((template) => (template.text.includes('*') ? this.matching(this.name(template, t.field), t.field) : [this.shape(template, t.field)]))
        // A join, cut or overlap with nothing to work with makes nothing.
        if (names.length === 0) this.stop({ field: t.field, why: 'makes-nothing' })
        return names
      }
      case 'anchor': {
        if (t.name === null) return 'floor'
        const shape = this.shape(t.name, t.field)
        return t.anchor === null ? shape : `${shape}.${t.anchor}`
      }
      case 'list':
        return t.items.map((item) => this.tree(item))
      case 'object':
        return Object.fromEntries(t.entries.map(([key, value]) => [key, this.tree(value)]))
    }
  }

  one(step: CompiledStep, out: PlainStep[]): void {
    if (step.when && !evaluate(step.when, this.env)) return
    const field = `steps[${step.index}]`
    const name = this.name(step.name!, `${field}.name`)
    const plain: Record<string, unknown> = { [step.head![0]]: step.head![1], name }
    for (const [key, tree] of step.body!) plain[key] = this.tree(tree)
    if (step.used) this.holdToRanges(step.used, plain['values'] as Record<string, Value>, field)
    if (this.madeSet.has(name)) this.stop({ field: `${field}.name`, why: 'made-twice', word: name })
    this.madeSet.add(name)
    this.made.push(name)
    out.push(plain as unknown as PlainStep)
  }

  /** Values given to another recipe, held to its inputs' and draws' ranges. */
  holdToRanges(used: Recipe, values: Readonly<Record<string, Value>>, field: string): void {
    for (const [key, v] of Object.entries(values)) {
      const at = `${field}.values.${key}`
      const input = used.inputs?.[key]
      const draw = used.design?.[key]
      if (input && typeof v === 'number') {
        const range = [input.least ?? -Infinity, input.most ?? Infinity] as const
        if (v < range[0] || v > range[1]) this.stop({ field: at, why: 'out-of-range', word: key, value: v, range })
        if (input.unit === 'count' && !Number.isInteger(v)) this.stop({ field: at, why: 'not-whole', word: key, value: v })
      } else if (draw) {
        const range = drawRange(draw)
        if (range && typeof v === 'number' && (v < range[0] || v > range[1])) this.stop({ field: at, why: 'out-of-range', word: key, value: v, range })
        if ('pick' in draw && !draw.pick.some(([option]) => option === v)) {
          this.stop({ field: at, why: 'not-an-option', word: key, value: v, known: draw.pick.map(([option]) => String(option)) })
        }
      }
    }
  }

  steps(steps: readonly CompiledStep[]): PlainStep[] {
    const out: PlainStep[] = []
    for (const step of steps) {
      this.step = step
      const field = `steps[${step.index}]`
      if (step.let) {
        if (step.when && !evaluate(step.when, this.env)) continue
        this.env.set(step.let.name, this.value(step.let.be, `${field}.be`))
        continue
      }
      if (!step.repeat) {
        this.one(step, out)
        continue
      }
      const { counter, from, below } = step.repeat
      const first = this.tree(from) as number
      const end = this.tree(below) as number
      const count = Math.max(0, end - first)
      this.repeats += count
      if (this.repeats > RECIPE_LIMITS.repeats) this.stop({ field: step.repeat.field, why: 'too-many-repeats', value: this.repeats, range: [0, RECIPE_LIMITS.repeats] })
      for (let i = first; i < end; i++) {
        this.env.set(counter, i)
        this.one(step, out)
      }
      this.env.delete(counter)
    }
    this.step = null
    return out
  }
}

/** Works a read recipe out at the values of all its dials. */
export function run(read: Pick<ReadRecipe, 'steps' | 'out' | 'anchors' | 'checks'>, dials: ReadonlyMap<string, Value>): RunResult {
  const runner = new Runner(dials)
  try {
    const steps = runner.steps(read.steps)
    runner.shape(read.out, 'out')
    const anchors: Record<string, string[]> = {}
    for (const [name, template, anchor] of read.anchors) {
      anchors[name] = runner.matching(runner.name(template, `anchors.${name}`), `anchors.${name}`).map((m) => (anchor === null ? m : `${m}.${anchor}`))
    }
    read.checks.forEach(([e, least, most], i) => {
      const v = runner.value(e, `checks[${i}]`) as number
      if (v < least || v > most) runner.stop({ code: 'recipe/check-failed', field: `checks[${i}]`, why: 'check-failed', value: v, range: [least, most] })
    })
    return { ok: true, steps, made: runner.made, values: Object.fromEntries(runner.env), anchors, work: runner.work() }
  } catch (error) {
    if (error instanceof Stop) return { ok: false, problem: error.problem, work: runner.work() }
    throw error
  }
}
