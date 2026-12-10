import { describe, expect, it } from 'vitest'
import { EVERY_PAPER, paperSize, PAPER_NAMES, scaleText, SCALES_TRIED, COMMON_SCALES } from '../drawingPapers'
import { paperOption, scaleOption } from '../sheetFile'
import { drawingChoices, IMPERIAL_SCALES, readImperialScale, ScaleRefused, scaleBarLength, US_PAPER_NAMES } from '../usPapers'

/** SHT-38: US papers and imperial scales, beside the ISO papers and the metric scales. */

const ISO = { papers: PAPER_NAMES, tried: SCALES_TRIED, common: COMMON_SCALES }

describe('the US papers (SHT-38)', () => {
  it.each([
    ['Letter', 215.9, 279.4], ['Legal', 215.9, 355.6], ['Tabloid', 279.4, 431.8],
    ['ARCH A', 228.6, 304.8], ['ARCH B', 304.8, 457.2], ['ARCH C', 457.2, 609.6], ['ARCH D', 609.6, 914.4], ['ARCH E', 914.4, 1219.2],
  ] as const)('%s is %f by %f mm', (name, width, height) => {
    expect(paperSize(name).width).toBeCloseTo(width, 6)
    expect(paperSize(name).height).toBeCloseTo(height, 6)
  })

  it('lists every paper once, the ISO ones first, and keeps A4 to A0 as they were', () => {
    expect(EVERY_PAPER).toEqual([...PAPER_NAMES, ...US_PAPER_NAMES])
    expect(new Set(EVERY_PAPER).size).toBe(EVERY_PAPER.length)
    expect(paperSize('A3')).toEqual({ width: 297, height: 420 })
  })

  it('reads a paper typed in any case, with or without its space', () => {
    expect(paperOption('letter')).toBe('Letter')
    expect(paperOption('TABLOID')).toBe('Tabloid')
    expect(paperOption('arch-d')).toBe('ARCH D')
    expect(paperOption('ARCHD')).toBe('ARCH D')
    expect(paperOption('Arch E')).toBe('ARCH E')
    expect(paperOption('a3')).toBe('A3')
    expect(() => paperOption('B4')).toThrow(/^--paper takes A4, A3, A2, A1, A0, Letter, Legal, Tabloid, ARCH A, ARCH B, ARCH C, ARCH D, ARCH E, ANSI A, ANSI B, ANSI C, ANSI D or ANSI E\.$/)
  })
})

describe('the imperial scales (SHT-38)', () => {
  it('gives each its whole 1:N', () => {
    const n = Object.fromEntries(IMPERIAL_SCALES.map((one) => [one.text, one.scale]))
    expect(n).toMatchObject({ [`1/8" = 1'-0"`]: 96, [`3/16" = 1'-0"`]: 64, [`1/4" = 1'-0"`]: 48, [`1/2" = 1'-0"`]: 24, [`1" = 20'`]: 240 })
    // Each N is the real length over the drawn one, read as any length is.
    for (const one of IMPERIAL_SCALES) expect(readImperialScale(one.text)).toBe(one.scale)
  })

  it('reads a scale as people type it', () => {
    expect(readImperialScale(`1/4"=1'-0"`)).toBe(48)
    expect(readImperialScale(`1/4" = 1'`)).toBe(48)
    expect(readImperialScale('1/8 in = 1 ft')).toBe(96)
    expect(readImperialScale('3/16in=1ft')).toBe(64)
    expect(readImperialScale(`1"=20'`)).toBe(240)
    expect(readImperialScale('1 inch = 20 feet')).toBe(240)
    expect(readImperialScale(`1/2” = 1’-0”`)).toBe(24)
  })

  it('leaves text that is no imperial scale to the 1:N reading, and refuses one that is no whole 1:N', () => {
    expect(readImperialScale('1:48')).toBeNull()
    expect(readImperialScale('48')).toBeNull()
    expect(readImperialScale('quarter = foot')).toBeNull()
    expect(() => readImperialScale(`5/16" = 1'-0"`)).toThrow(ScaleRefused)
    expect(() => readImperialScale(`5/16" = 1'-0"`)).toThrow('it is 1:38.40, not a whole 1:N')
    expect(() => readImperialScale(`2' = 1"`)).toThrow('the length on paper must be shorter than the length it stands for')
  })

  it('takes an imperial --scale beside 1:N, and refuses with both forms named', () => {
    expect(scaleOption(`1/4"=1'-0"`)).toBe(48)
    expect(scaleOption(`1" = 20'`)).toBe(240)
    expect(scaleOption('1:100')).toBe(100)
    expect(() => scaleOption('quarter inch')).toThrow(`--scale takes 1:N, N a whole number from 1 to 1000, such as 1:50, 1:100 or 1:200, or an imperial scale such as 1/4"=1'-0" or 1"=20'.`)
    expect(() => scaleOption(`5/16"=1'-0"`)).toThrow(/is not taken: it is 1:38\.40, not a whole 1:N\.$/)
  })

  it('writes an imperial N as the person reads it, and any other as 1:N', () => {
    expect(scaleText(48)).toBe(`1/4" = 1'-0"`)
    expect(scaleText(240)).toBe(`1" = 20'`)
    expect(scaleText(100)).toBe('1:100')
    expect(scaleText(50)).toBe('1:50')
  })
})

describe('what a drawing chooses among (SHT-38)', () => {
  it('gives a metric plan the ISO papers and metric scales, as before', () => {
    expect(drawingChoices({}, false, ISO)).toEqual({ papers: PAPER_NAMES, family: PAPER_NAMES, tried: SCALES_TRIED, common: COMMON_SCALES })
  })

  it('gives a plan in feet US papers and imperial scales', () => {
    const choices = drawingChoices({}, true, ISO)
    expect(choices.papers).toEqual(['Letter', 'Tabloid', 'ARCH C', 'ARCH D', 'ARCH E'])
    expect(choices.tried.map(scaleText)).toEqual([`1/4" = 1'-0"`, `1/8" = 1'-0"`, `1/16" = 1'-0"`, `1" = 40'`])
  })

  it('takes the paper asked for, and US papers for an imperial scale asked of a metric plan', () => {
    expect(drawingChoices({ paper: 'Letter' }, false, ISO)).toMatchObject({ papers: ['Letter'], tried: SCALES_TRIED })
    expect(drawingChoices({ scale: 48 }, false, ISO)).toMatchObject({ papers: ['Letter', 'Tabloid', 'ARCH C', 'ARCH D', 'ARCH E'], tried: [48] })
    expect(drawingChoices({ paper: 'A3' }, true, ISO).family).toEqual(PAPER_NAMES)
  })

  it('measures the scale bar in feet for a plan in feet: 5 ft at 1/4" to the foot', () => {
    expect(scaleBarLength(48, true, 50)).toMatchObject({ figure: 5, unit: 'ft' })
    expect(scaleBarLength(48, true, 50).metres).toBeCloseTo(1.524, 9)
    expect(scaleBarLength(96, true, 50)).toMatchObject({ figure: 10, unit: 'ft' })
    expect(scaleBarLength(100, false, 50)).toEqual({ figure: 5, metres: 5, unit: 'm' })
  })
})
