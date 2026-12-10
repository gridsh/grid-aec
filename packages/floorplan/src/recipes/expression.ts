/**
 * The set recipes' tiny expression language (SHP-7a).
 *
 * A value is a number, a word or yes-or-no. The language has:
 *
 * - numbers (`0.15`, `1.5e2`), words in single or double quotes (`'cane'`), `true` and `false`;
 * - names: the recipe's inputs, draws and `let`s, a repeat's counter, and facts with dots
 *   (`host.height`); every name is checked against the names in scope when the recipe is read;
 * - `+ - * /` and brackets on numbers, in the usual order, and a leading minus;
 * - `floor`, `ceil`, `round` (a half away from zero), `clamp(x, least, most)`, `min` and `max` of
 *   two or more, and `sin` and `cos` of an angle in degrees;
 * - `< <= > >=` on numbers, `== !=` on two values of one kind, and `and`, `or`, `not` (or
 *   `&&`, `||`, `!`) on yes-or-no. A comparison is not chained: `1 < x < 3` is refused.
 *
 * Nothing else: no assignment, no loop, no call of anything outside this list. It is read into a
 * small tree, its kinds are checked, and it is worked out by walking the tree. Pure.
 */
import { closestId, likelyId } from '../types/nearest'
import { RECIPE_LIMITS } from './limits'
import { cosDeg, roundHalfAway, sinDeg } from './maths'
import type { Value } from './types'

export type Kind = 'number' | 'text' | 'yes-no'
/** The names an expression may read, with the kind of each. */
export type Scope = ReadonlyMap<string, Kind>

export type Expression =
  | { readonly t: 'value'; readonly v: Value }
  | { readonly t: 'name'; readonly n: string }
  | { readonly t: 'negate' | 'not'; readonly a: Expression }
  | { readonly t: 'binary'; readonly op: string; readonly a: Expression; readonly b: Expression }
  | { readonly t: 'call'; readonly f: string; readonly args: readonly Expression[] }

export type ExpressionWhy = 'bad-expression' | 'unknown-name' | 'unknown-function' | 'wrong-argument-count' | 'wrong-kind' | 'too-long' | 'too-deep'

/** Why an expression was refused, and where: `column` counts from 1; past the end is the end. */
export interface ExpressionProblem {
  readonly why: ExpressionWhy
  readonly column: number
  /** The word or sign refused, when there is one. */
  readonly word?: string
  readonly nearest?: string | null
  readonly expected?: Kind
  readonly found?: Kind
}

export type Compiled =
  | { readonly ok: true; readonly expression: Expression; readonly kind: Kind; readonly names: ReadonlySet<string> }
  | { readonly ok: false; readonly problem: ExpressionProblem }

/** The functions, with how many values each takes: [least, most]. */
const FUNCTIONS: Readonly<Record<string, readonly [number, number]>> = {
  floor: [1, 1],
  ceil: [1, 1],
  round: [1, 1],
  clamp: [3, 3],
  min: [2, Infinity],
  max: [2, Infinity],
  sin: [1, 1],
  cos: [1, 1],
}
export const FUNCTION_NAMES: readonly string[] = Object.keys(FUNCTIONS)
/** Words the language keeps for itself: no input, draw or `let` may take one. */
export const RESERVED_WORDS: readonly string[] = ['and', 'or', 'not', 'true', 'false', ...FUNCTION_NAMES]

interface Token {
  readonly type: 'number' | 'text' | 'name' | 'sign' | 'end'
  readonly text: string
  readonly column: number
  readonly value?: Value
}

class Refusal {
  constructor(readonly problem: ExpressionProblem) {}
}

const refuse = (problem: ExpressionProblem): never => {
  throw new Refusal(problem)
}

const NAME = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/y
const NUMBER = /\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y
const SIGNS = ['<=', '>=', '==', '!=', '&&', '||', '<', '>', '+', '-', '*', '/', '(', ')', ',', '!']

function tokens(text: string): Token[] {
  const out: Token[] = []
  let at = 0
  while (at < text.length) {
    const c = text[at]!
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      at++
      continue
    }
    const column = at + 1
    if (c === "'" || c === '"') {
      const close = text.indexOf(c, at + 1)
      if (close < 0) refuse({ why: 'bad-expression', column, word: text.slice(at) })
      out.push({ type: 'text', text: text.slice(at, close + 1), column, value: text.slice(at + 1, close) })
      at = close + 1
      continue
    }
    NUMBER.lastIndex = at
    const number = NUMBER.exec(text)
    if (number) {
      out.push({ type: 'number', text: number[0], column, value: Number(number[0]) })
      at += number[0].length
      continue
    }
    NAME.lastIndex = at
    const name = NAME.exec(text)
    if (name) {
      out.push({ type: 'name', text: name[0], column })
      at += name[0].length
      continue
    }
    const sign = SIGNS.find((s) => text.startsWith(s, at))
    if (!sign) refuse({ why: 'bad-expression', column, word: c })
    out.push({ type: 'sign', text: sign!, column })
    at += sign!.length
  }
  out.push({ type: 'end', text: '', column: text.length + 1 })
  return out
}

interface Typed {
  readonly e: Expression
  readonly kind: Kind
  readonly column: number
}

class Parser {
  private at = 0
  private depth = 0
  readonly names = new Set<string>()

  constructor(
    private readonly list: readonly Token[],
    private readonly scope: Scope
  ) {}

  private peek(): Token {
    return this.list[this.at]!
  }

  private take(): Token {
    return this.list[this.at++]!
  }

  private isSign(...signs: string[]): boolean {
    const t = this.peek()
    return (t.type === 'sign' && signs.includes(t.text)) || (t.type === 'name' && signs.includes(t.text))
  }

  private expect(sign: string): void {
    const t = this.peek()
    if (t.type !== 'sign' || t.text !== sign) refuse({ why: 'bad-expression', column: t.column, word: t.text })
    this.at++
  }

  private need(typed: Typed, kind: Kind, column: number): void {
    if (typed.kind !== kind) refuse({ why: 'wrong-kind', column, expected: kind, found: typed.kind })
  }

  whole(): Typed {
    const typed = this.or()
    const t = this.peek()
    if (t.type !== 'end') refuse({ why: 'bad-expression', column: t.column, word: t.text })
    return typed
  }

  private or(): Typed {
    let left = this.and()
    while (this.isSign('or', '||')) {
      const sign = this.take()
      const right = this.and()
      this.need(left, 'yes-no', sign.column)
      this.need(right, 'yes-no', sign.column)
      left = { e: { t: 'binary', op: 'or', a: left.e, b: right.e }, kind: 'yes-no', column: left.column }
    }
    return left
  }

  private and(): Typed {
    let left = this.not()
    while (this.isSign('and', '&&')) {
      const sign = this.take()
      const right = this.not()
      this.need(left, 'yes-no', sign.column)
      this.need(right, 'yes-no', sign.column)
      left = { e: { t: 'binary', op: 'and', a: left.e, b: right.e }, kind: 'yes-no', column: left.column }
    }
    return left
  }

  private not(): Typed {
    if (this.isSign('not', '!')) {
      const sign = this.take()
      const inner = this.nested(() => this.not(), sign.column)
      this.need(inner, 'yes-no', sign.column)
      return { e: { t: 'not', a: inner.e }, kind: 'yes-no', column: sign.column }
    }
    return this.compare()
  }

  private compare(): Typed {
    const left = this.add()
    if (!this.isSign('<', '<=', '>', '>=', '==', '!=')) return left
    const sign = this.take()
    const right = this.add()
    if (sign.text === '==' || sign.text === '!=') {
      if (left.kind !== right.kind) refuse({ why: 'wrong-kind', column: sign.column, expected: left.kind, found: right.kind })
    } else {
      this.need(left, 'number', sign.column)
      this.need(right, 'number', sign.column)
    }
    if (this.isSign('<', '<=', '>', '>=', '==', '!=')) refuse({ why: 'bad-expression', column: this.peek().column, word: this.peek().text })
    return { e: { t: 'binary', op: sign.text, a: left.e, b: right.e }, kind: 'yes-no', column: left.column }
  }

  private add(): Typed {
    let left = this.multiply()
    while (this.isSign('+', '-')) {
      const sign = this.take()
      const right = this.multiply()
      this.need(left, 'number', sign.column)
      this.need(right, 'number', sign.column)
      left = { e: { t: 'binary', op: sign.text, a: left.e, b: right.e }, kind: 'number', column: left.column }
    }
    return left
  }

  private multiply(): Typed {
    let left = this.unary()
    while (this.isSign('*', '/')) {
      const sign = this.take()
      const right = this.unary()
      this.need(left, 'number', sign.column)
      this.need(right, 'number', sign.column)
      left = { e: { t: 'binary', op: sign.text, a: left.e, b: right.e }, kind: 'number', column: left.column }
    }
    return left
  }

  private unary(): Typed {
    if (this.isSign('-')) {
      const sign = this.take()
      const inner = this.nested(() => this.unary(), sign.column)
      this.need(inner, 'number', sign.column)
      return { e: { t: 'negate', a: inner.e }, kind: 'number', column: sign.column }
    }
    return this.primary()
  }

  /** Something inside something else, counted so that a hostile expression cannot go deep. */
  private nested(read: () => Typed, column: number): Typed {
    if (++this.depth > RECIPE_LIMITS.expressionDepth) refuse({ why: 'too-deep', column })
    const typed = read()
    this.depth--
    return typed
  }

  private primary(): Typed {
    const t = this.take()
    if (t.type === 'number' || t.type === 'text') return { e: { t: 'value', v: t.value! }, kind: t.type === 'number' ? 'number' : 'text', column: t.column }
    if (t.type === 'sign' && t.text === '(') {
      const inner = this.nested(() => this.or(), t.column)
      this.expect(')')
      return inner
    }
    if (t.type === 'name') {
      if (t.text === 'true' || t.text === 'false') return { e: { t: 'value', v: t.text === 'true' }, kind: 'yes-no', column: t.column }
      if (this.peek().type === 'sign' && this.peek().text === '(') return this.call(t)
      if (['and', 'or', 'not'].includes(t.text)) refuse({ why: 'bad-expression', column: t.column, word: t.text })
      const kind = this.scope.get(t.text)
      if (kind === undefined) {
        const known = [...this.scope.keys()]
        refuse({ why: 'unknown-name', column: t.column, word: t.text, nearest: likelyId(t.text, known) ?? closestId(t.text, known) })
      }
      this.names.add(t.text)
      return { e: { t: 'name', n: t.text }, kind: kind!, column: t.column }
    }
    return refuse({ why: 'bad-expression', column: t.column, word: t.text })
  }

  private call(name: Token): Typed {
    const arity = FUNCTIONS[name.text]
    if (!arity) refuse({ why: 'unknown-function', column: name.column, word: name.text, nearest: likelyId(name.text, FUNCTION_NAMES) ?? closestId(name.text, FUNCTION_NAMES) })
    this.expect('(')
    const args: Expression[] = []
    if (!this.isSign(')')) {
      for (;;) {
        const arg = this.nested(() => this.or(), this.peek().column)
        this.need(arg, 'number', arg.column)
        args.push(arg.e)
        if (!this.isSign(',')) break
        this.take()
      }
    }
    this.expect(')')
    if (args.length < arity![0] || args.length > arity![1]) refuse({ why: 'wrong-argument-count', column: name.column, word: name.text })
    return { e: { t: 'call', f: name.text, args }, kind: 'number', column: name.column }
  }
}

/** Reads an expression and checks its names and kinds; `wanted` is the kind its place needs. */
export function compileExpression(text: string, scope: Scope, wanted?: Kind): Compiled {
  try {
    if (text.length > RECIPE_LIMITS.expressionLength) refuse({ why: 'too-long', column: 1 })
    const parser = new Parser(tokens(text), scope)
    const typed = parser.whole()
    if (wanted && typed.kind !== wanted) refuse({ why: 'wrong-kind', column: 1, expected: wanted, found: typed.kind })
    return { ok: true, expression: typed.e, kind: typed.kind, names: parser.names }
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, problem: error.problem }
    throw error
  }
}

/** Works an expression out. Its names were checked when it was read; a division by zero gives infinity, for the caller to refuse. */
export function evaluate(e: Expression, values: ReadonlyMap<string, Value>): Value {
  switch (e.t) {
    case 'value':
      return e.v
    case 'name': {
      const v = values.get(e.n)
      if (v === undefined) throw new RangeError(`recipe/unset:${e.n}`)
      return v
    }
    case 'negate':
      return -(evaluate(e.a, values) as number) + 0
    case 'not':
      return !evaluate(e.a, values)
    case 'binary': {
      if (e.op === 'and') return (evaluate(e.a, values) as boolean) && (evaluate(e.b, values) as boolean)
      if (e.op === 'or') return (evaluate(e.a, values) as boolean) || (evaluate(e.b, values) as boolean)
      const a = evaluate(e.a, values)
      const b = evaluate(e.b, values)
      switch (e.op) {
        case '+':
          return (a as number) + (b as number)
        case '-':
          return (a as number) - (b as number)
        case '*':
          return (a as number) * (b as number)
        case '/':
          return (a as number) / (b as number)
        case '<':
          return a < b
        case '<=':
          return a <= b
        case '>':
          return a > b
        case '>=':
          return a >= b
        case '==':
          return a === b
        default:
          return a !== b
      }
    }
    case 'call': {
      const args = e.args.map((a) => evaluate(a, values) as number)
      switch (e.f) {
        case 'floor':
          return Math.floor(args[0]!)
        case 'ceil':
          return Math.ceil(args[0]!)
        case 'round':
          return roundHalfAway(args[0]!)
        case 'clamp':
          return Math.min(Math.max(args[0]!, args[1]!), args[2]!)
        case 'min':
          return Math.min(...args)
        case 'max':
          return Math.max(...args)
        case 'sin':
          return sinDeg(args[0]!)
        default:
          return cosDeg(args[0]!)
      }
    }
  }
}
