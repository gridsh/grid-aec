/**
 * SHP-7a: the tiny expression language. Numbers, words and yes-or-no; + − * / and brackets;
 * floor, ceil, round, clamp, min, max, sin and cos (in degrees); comparisons, and, or, not.
 * Its own sine, cosine, logarithm and exponential use only + − × ÷, so every system gets the same
 * number.
 */
import { describe, expect, it } from 'vitest'
import { compileExpression, evaluate, type Scope } from '../expression'
import { cosDeg, sinDeg, ln, exp, roundHalfAway } from '../maths'

const scope: Scope = new Map([
  ['gap', 'number'],
  ['host.height', 'number'],
  ['host.width', 'number'],
  ['back', 'text'],
  ['wide', 'yes-no'],
])
const values = new Map<string, number | string | boolean>([
  ['gap', 0.15],
  ['host.height', 1.5],
  ['host.width', 3],
  ['back', 'cane'],
  ['wide', true],
])

function run(text: string): number | string | boolean {
  const compiled = compileExpression(text, scope)
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.problem))
  return evaluate(compiled.expression, values)
}

function refusal(text: string, wanted?: 'number' | 'text' | 'yes-no') {
  const compiled = compileExpression(text, scope, wanted)
  if (compiled.ok) throw new Error(`accepted ${text}`)
  return compiled.problem
}

describe('the expression language', () => {
  it('works out arithmetic in the usual order', () => {
    expect(run('1 + 2 * 3')).toBe(7)
    expect(run('(1 + 2) * 3')).toBe(9)
    expect(run('10 - 4 - 3')).toBe(3)
    expect(run('12 / 3 / 2')).toBe(2)
    expect(run('-2 * 3')).toBe(-6)
    expect(run('0 - -2')).toBe(2)
    expect(run('1.5e2')).toBe(150)
  })

  it('reads the names it is given, facts with their dots', () => {
    expect(run('floor(host.height / gap)')).toBe(10)
    expect(run('host.width / 2 - 0.025')).toBe(1.475)
  })

  it('has floor, ceil, round half away from zero, clamp, min, max, sin and cos in degrees', () => {
    expect(run('floor(-1.5)')).toBe(-2)
    expect(run('ceil(1.2)')).toBe(2)
    expect(run('round(2.5)')).toBe(3)
    expect(run('round(-2.5)')).toBe(-3)
    expect(run('clamp(5, 0, 3)')).toBe(3)
    expect(run('min(3, 1, 2)')).toBe(1)
    expect(run('max(3, 1, 2)')).toBe(3)
    expect(run('sin(90)')).toBe(1)
    expect(run('cos(180)')).toBe(-1)
    expect(run('sin(180)')).toBe(0)
    expect(run('cos(60)')).toBeCloseTo(0.5, 15)
  })

  it('compares, and joins conditions with and, or and not, in words or signs', () => {
    expect(run('host.width > 2.4')).toBe(true)
    expect(run('host.width > 2.4 and gap < 0.1')).toBe(false)
    expect(run('host.width > 2.4 && gap < 0.1 || wide')).toBe(true)
    expect(run('not wide')).toBe(false)
    expect(run('!(gap >= 0.15)')).toBe(false)
    expect(run("back == 'cane'")).toBe(true)
    expect(run('back != "slats"')).toBe(true)
    expect(run('1 <= 1 and 2 != 3')).toBe(true)
  })

  it('refuses a name it does not know, offering the nearest', () => {
    expect(refusal('host.heigth / gap')).toMatchObject({ why: 'unknown-name', word: 'host.heigth', nearest: 'host.height', column: 1 })
    expect(refusal('floor(n / gpa)')).toMatchObject({ why: 'unknown-name', word: 'n' })
  })

  it('refuses a function it does not know, or the wrong number of values to one', () => {
    expect(refusal('flor(gap)')).toMatchObject({ why: 'unknown-function', word: 'flor', nearest: 'floor' })
    expect(refusal('sqrt(gap)')).toMatchObject({ why: 'unknown-function', word: 'sqrt' })
    expect(refusal('clamp(gap, 1)')).toMatchObject({ why: 'wrong-argument-count', word: 'clamp' })
    expect(refusal('min(gap)')).toMatchObject({ why: 'wrong-argument-count', word: 'min' })
  })

  it('refuses arithmetic on a word, a word compared with a number, and a condition where a number is wanted', () => {
    expect(refusal("back + 1")).toMatchObject({ why: 'wrong-kind' })
    expect(refusal("back == 1")).toMatchObject({ why: 'wrong-kind' })
    expect(refusal('wide and gap')).toMatchObject({ why: 'wrong-kind' })
    expect(refusal('gap > 1', 'number')).toMatchObject({ why: 'wrong-kind', expected: 'number', found: 'yes-no' })
    expect(refusal('gap', 'yes-no')).toMatchObject({ why: 'wrong-kind', expected: 'yes-no', found: 'number' })
  })

  it('refuses writing it cannot read, saying where', () => {
    expect(refusal('1 +')).toMatchObject({ why: 'bad-expression', column: 4 })
    expect(refusal('(1 + 2')).toMatchObject({ why: 'bad-expression' })
    expect(refusal('1 2')).toMatchObject({ why: 'bad-expression', column: 3 })
    expect(refusal('gap % 2')).toMatchObject({ why: 'bad-expression', column: 5 })
    expect(refusal('1 < 2 < 3')).toMatchObject({ why: 'bad-expression' })
    expect(refusal("'open")).toMatchObject({ why: 'bad-expression' })
    expect(refusal('')).toMatchObject({ why: 'bad-expression' })
  })

  it('refuses an expression too long or too deep to read safely', () => {
    expect(refusal('1' + ' + 1'.repeat(400))).toMatchObject({ why: 'too-long' })
    expect(refusal('('.repeat(60) + '1' + ')'.repeat(60))).toMatchObject({ why: 'too-deep' })
  })

  it('gives infinity for a division by zero, for the checker to refuse with the case', () => {
    const compiled = compileExpression('1 / (gap - 0.15)', scope)
    expect(compiled.ok && evaluate(compiled.expression, values)).toBe(Infinity)
  })
})

describe('the maths every system works out alike', () => {
  it('gives sine and cosine in degrees, exact at the quarter turns and close elsewhere', () => {
    for (const d of [0, 90, 180, 270, 360, -90, 450, 720]) {
      expect(sinDeg(d), String(d)).toBe(Math.round(Math.sin((d * Math.PI) / 180)) + 0)
      expect(cosDeg(d), String(d)).toBe(Math.round(Math.cos((d * Math.PI) / 180)) + 0)
    }
    for (let d = -725; d <= 725; d += 0.37) {
      expect(Math.abs(sinDeg(d) - Math.sin((d * Math.PI) / 180)), String(d)).toBeLessThan(1e-14)
      expect(Math.abs(cosDeg(d) - Math.cos((d * Math.PI) / 180)), String(d)).toBeLessThan(1e-14)
    }
    expect(sinDeg(30)).toBeCloseTo(0.5, 15)
  })

  it('gives the natural logarithm and the exponential', () => {
    for (const x of [1e-6, 0.01, 0.3, 0.5, 1, 1.5, 2, Math.E, 10, 12345.678, 1e9]) {
      expect(Math.abs(ln(x) - Math.log(x)), String(x)).toBeLessThan(1e-14 * Math.max(1, Math.abs(Math.log(x))))
    }
    expect(ln(1)).toBe(0)
    for (const x of [-20, -3.3, -1, -0.1, 0, 0.1, 1, 2.5, 10, 50]) {
      expect(Math.abs(exp(x) - Math.exp(x)) / Math.exp(x), String(x)).toBeLessThan(1e-14)
    }
    expect(exp(0)).toBe(1)
  })

  it('gives these exact numbers, for a Rust mirror to match bit for bit', () => {
    expect(sinDeg(37.3)).toBe(0.605988400265711)
    expect(cosDeg(-123.45)).toBe(-0.5512090725833702)
    expect(sinDeg(1000.1)).toBe(-0.9845031799744366)
    expect(ln(0.37)).toBe(-0.994252273343867)
    expect(ln(12345.678)).toBe(9.421061321291832)
    expect(exp(-2.71)).toBe(0.06653680671501686)
    expect(exp(7.3)).toBe(1480.299927584545)
  })

  it('rounds a half away from zero', () => {
    expect(roundHalfAway(0.5)).toBe(1)
    expect(roundHalfAway(-0.5)).toBe(-1)
    expect(roundHalfAway(1.4999999999999998)).toBe(1)
    expect(roundHalfAway(-7.2)).toBe(-7)
  })
})
