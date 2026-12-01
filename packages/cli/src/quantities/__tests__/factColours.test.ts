/**
 * CMD-94: ISO dates read as dates, and a field of numbers coloured on the ramp, in bands past its steps.
 */
import { describe, expect, it } from 'vitest'
import { isoMoment } from '../dates'
import { paintByField, RAMP_COLOURS } from '../colourBy'
import { GRID_FIELDS, type Asked, type Field, type Part } from '../query'

describe('isoMoment', () => {
  it('reads a day, with or without a time, in order', () => {
    expect(isoMoment('2026-05-01')).toBe(Date.UTC(2026, 4, 1) / 60_000)
    expect(isoMoment('2026-05-01T09:30')! - isoMoment('2026-05-01')!).toBe(570)
    expect(isoMoment(' 2026-05-01 09:30:15 ')).not.toBeNull()
    expect(isoMoment('2025-12-31')! < isoMoment('2026-01-01')!).toBe(true)
  })

  it('reads no day that is not on the calendar, and no other form', () => {
    for (const text of ['2026-02-30', '2026-13-01', '2026-00-10', '01/05/2026', '2026-5-1', 'soon', '2026-05-01T25:00']) expect(isoMoment(text)).toBeNull()
  })
})

const field: Field = { from: 'yours', name: 'head count' }
function asked(values: Record<string, number | string>): Asked {
  const parts: Part[] = Object.keys(values).map((id) => ({ kind: 'room', id, floor: 'g', facts: {} }))
  return { survey: undefined as never, parts, value: (part, f) => (f === field ? values[part.id] ?? null : null), counting: () => null }
}

describe('paintByField', () => {
  it('puts up to seven values each on its own step, lowest lightest, keyed in value order', () => {
    const painted = paintByField(asked({ a: 30, b: 10, c: 20 }), 'g', field)
    expect(painted.ramp).toBe(true)
    expect(painted.key).toEqual([
      { colour: RAMP_COLOURS[0], words: 'head count: 10' },
      { colour: RAMP_COLOURS[3], words: 'head count: 20' },
      { colour: RAMP_COLOURS[6], words: 'head count: 30' },
    ])
    expect(painted.paint.get('b')).toBe(RAMP_COLOURS[0])
  })

  it('puts more values than steps in bands of equal width', () => {
    const values = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`r${i}`, i * 10]))
    const painted = paintByField(asked(values), 'g', field)
    expect(painted.key.map((k) => k.words)).toEqual(['head count: 0 to 20', 'head count: 20 to 40', 'head count: 40 to 60', 'head count: 60 to 80', 'head count: 80 to 100', 'head count: 100 to 120', 'head count: 120 to 140'])
    expect(painted.paint.get('r14')).toBe(RAMP_COLOURS[6])
    expect(painted.paint.get('r0')).toBe(RAMP_COLOURS[0])
  })

  it('keeps the palette for text, the most carried first', () => {
    const painted = paintByField(asked({ a: 'Sales', b: 'Sales', c: 'Finance' }), 'g', field)
    expect(painted.ramp).toBe(false)
    expect(painted.key.map((k) => k.words)).toEqual(['head count: Sales', 'head count: Finance'])
  })

  it('reads a grid field of numbers the same way', () => {
    expect(GRID_FIELDS.find((f) => f.name === 'occupants')?.type).toBe('number')
  })
})
