/**
 * CMD-124: a sweep's template, its placeholders and its rows, and each refusal before anything
 * is written.
 */
import { describe, expect, it } from 'vitest'
import { fillTemplate, placeholdersOf, readSweepRows, SWEEP_ROWS_MOST, SweepRefused } from '../template'

const TEMPLATE = 'room living "Living" living {{width}} x {{ depth }}\nroom bed "Bed" bedroom 3 x {{depth}} east of living\nraw wall {"id":"w9","from":[0,0],"to":[1,0]}'

describe('a sweep template (CMD-124)', () => {
  it('finds each placeholder once, in order, and leaves raw JSON alone', () => {
    expect(placeholdersOf(TEMPLATE)).toEqual(['width', 'depth'])
    expect(fillTemplate(TEMPLATE, { width: '4.4', depth: '3' })).toBe('room living "Living" living 4.4 x 3\nroom bed "Bed" bedroom 3 x 3 east of living\nraw wall {"id":"w9","from":[0,0],"to":[1,0]}')
  })

  it('reads rows: numbers as written, variants named or numbered', () => {
    expect(readSweepRows(TEMPLATE, [{ width: 4, depth: 3.25 }, { variant: 'wide', width: '480cm', depth: 3 }])).toEqual([
      { variant: 'v1', values: { width: '4', depth: '3.25' } },
      { variant: 'wide', values: { width: '480cm', depth: '3' } },
    ])
  })

  it.each([
    ['no placeholder', 'room a "A" living 4 x 4', [{ width: 4 }], /has no placeholder/],
    ['a placeholder called variant', 'room a "A" living {{variant}} x 4', [{ variant: 'a' }], /is no placeholder/],
    ['no rows', TEMPLATE, [], /1 to 50 rows/],
    ['too many rows', TEMPLATE, Array.from({ length: SWEEP_ROWS_MOST + 1 }, () => ({ width: 4, depth: 3 })), /1 to 50 rows/],
    ['a row that is no object', TEMPLATE, [[4, 3]], /Row 1 of params is not an object/],
    ['a value no placeholder takes', TEMPLATE, [{ width: 4, depth: 3, hieght: 2 }], /Row 1 gives "hieght", which the rooms text has no placeholder for/],
    ['a placeholder left unfilled', TEMPLATE, [{ width: 4, depth: 3 }, { width: 4 }], /Row 2 gives no value for "depth"/],
    ['a value of two lines', TEMPLATE, [{ width: '4\nroom x', depth: 3 }], /more than one line/],
    ['a value with braces', TEMPLATE, [{ width: '{{depth}}', depth: 3 }], /double braces/],
    ['a value that is neither', TEMPLATE, [{ width: true, depth: 3 }], /neither a number nor text/],
    ['a variant that is no plain name', TEMPLATE, [{ variant: '../up', width: 4, depth: 3 }], /names its variant with other than/],
    ['a variant named twice', TEMPLATE, [{ variant: 'A', width: 4, depth: 3 }, { variant: 'a', width: 5, depth: 3 }], /Two rows are the variant "a"/],
  ])('refuses %s', (_why, template, rows, message) => {
    expect(() => readSweepRows(template, rows as unknown[])).toThrow(SweepRefused)
    expect(() => readSweepRows(template, rows as unknown[])).toThrow(message)
  })
})
