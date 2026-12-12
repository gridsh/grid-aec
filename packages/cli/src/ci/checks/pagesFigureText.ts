/**
 * SHT-84: the figures a composed page writes, read from its text in one place, for the `pages/*`
 * checks that hold them to the plan. Each kind reads in the units a plan is shown in and in
 * metric, whatever the plan's display, with the precision it is written to:
 *
 * - **an area**: a number and its unit after it, `12.4 m²`, `12.4 m2`, `12,4 m²`, `12.4 sq m`,
 *   `133 sq ft`, `133 ft²`, `1,250 SF`. It is in square metres.
 * - **a level**: a number with its sign, `+2.700`, `-0.150` (or `−`), `±0.000`, or after a word
 *   that names a level, `FFL 2.70`, `SSL +0.300`, `EL. 2.85 m`; in feet and inches the same,
 *   `+9'-4 1/2"`, `EL. 9'-4"`. A number with neither a sign nor such a word is no level. It is
 *   in metres.
 * - **a count**: a cell that is a whole number, alone or with a word that counts it: `6`, `6 no.`,
 *   `6 nr`, `6 off`, `× 6`, `6 uds`.
 *
 * Each figure carries half the step of the last place written (`half`): a figure agrees with the
 * plan's when the two are no further apart than that, so `12.4 m²` is any area from 12.35 to
 * 12.45 m², `+2.70` any level from 2.695 to 2.705, and `133 sq ft` any area within half a square
 * foot. `rewritten` gives the text with another figure in its place, written the same way.
 *
 * SHT-90, the figures a line of words writes:
 *
 * - **a length**: a number and its unit after it, `7.39 m`, `7,39 m`, `7390 mm`, `739 cm`, or in feet
 *   and inches, `24'-3"`, `24'`, `97"`, `24 ft`. It is in metres. A level's sign is not read with it.
 * - **an angle**: a number and its degrees, `50°`, `50º`, `50 deg`, `50 degrees`, `50 grados`.
 * - **a size**: two lengths with a times sign between them (`×`, `x`, `X` or `*`), `7.2 × 3.0 m`,
 *   `7.20 m x 3.00 m`, `9'-8" × 10'-0"`, the unit after the second given to the first when it has
 *   none. Its first length is the figure, the second its `by`. Sizes are read before lengths, and a
 *   length a size holds is no length of its own.
 *
 * The kinds are a list (`FIGURE_KINDS`): a new kind is one more reader here.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { showLength } from '@ongrid/floorplan/types/units'

/** What a figure written on a page is. */
export const FIGURE_KINDS = ['area', 'level', 'count', 'length', 'angle', 'size'] as const
export type FigureKind = (typeof FIGURE_KINDS)[number]

/** The unit a figure is written in. */
export type FigureUnit = 'm2' | 'ft2' | 'm' | 'ft-in' | 'count' | 'cm' | 'mm' | 'deg'

export interface WrittenFigure {
  readonly kind: FigureKind
  /** The figure, in square metres for an area, metres for a level, or a count. */
  readonly value: number
  /** Half the step of its last place written, in the same units. */
  readonly half: number
  readonly unit: FigureUnit
  /** Where the figure stands in the text, its sign with it: from `start` up to `end`. */
  readonly start: number
  readonly end: number
  /** How it is written, so another figure can be written the same way. */
  readonly style: FigureStyle
  /** SHT-90: a size's second length, after the times sign. */
  readonly by?: WrittenFigure
}

export interface FigureStyle {
  /** Places after the decimal mark; for feet and inches, the parts an inch is split into (1 for whole inches, 0 for whole feet). */
  readonly places: number
  readonly comma: boolean
  /** A thousands comma in the figure (`1,250 sq ft`). */
  readonly thousands: boolean
  /** The sign written: `+`, `-`, `−`, `±`, or none. */
  readonly sign: '' | '+' | '-' | '−' | '±'
}

const INCH = 0.0254
const FOOT = 12 * INCH
const SQUARE_FOOT = FOOT * FOOT

/** A gap in the text that is not a letter or a figure: where a figure or a unit may start or end. */
const BEFORE = '(?<![\\p{L}\\p{N}.,])'
const AFTER = '(?![\\p{L}\\p{N}])'

const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?)'
const AREA = new RegExp(`${BEFORE}${NUMBER}\\s*(m²|m2|sq\\.?\\s?m(?:etres?|eters?)?|sqm|ft²|ft2|sq\\.?\\s?ft\\.?|sf|square\\s+(?:metres?|meters?|feet|foot))${AFTER}`, 'giu')

/** The words a level is written after: finished, structural and top levels, elevations, and their Spanish words. */
const LEVEL_WORDS = '(?:FFL|SSL|FL|TOS|TOW|TOC|EL\\.?|ELEV\\.?|elevation|level|lvl\\.?|NPT|N\\.P\\.T\\.|NPS|cota|nivel)'
const SIGN = '([+\\-−±])'
const METRIC_LEVEL = new RegExp(`(?:${BEFORE}${SIGN}\\s?|(?<![\\p{L}])${LEVEL_WORDS}\\s*[:=]?\\s*${SIGN}?\\s?)(\\d+[.,]\\d+)(\\s*m)?${AFTER}(?!\\s*(?:'|ft|"))`, 'giu')
const IMPERIAL_LEVEL = new RegExp(`(?:${BEFORE}${SIGN}\\s?|(?<![\\p{L}])${LEVEL_WORDS}\\s*[:=]?\\s*${SIGN}?\\s?)(\\d+)\\s*(?:'|ft)(?:\\s*-?\\s*(\\d+(?:\\.\\d+)?(?:\\s*-?\\s*\\d+/\\d+)?|\\d+/\\d+)\\s*(?:"|in\\b))?`, 'giu')

const COUNT_CELL = /^\s*(?:[x×]\s*)?(\d{1,4})\s*(no\.?|nr\.?|nos\.?|off|pcs\.?|uds?\.?|u\.?|[x×])?\s*$/iu

/** Straight quotes for the primes a page may print. */
const plain = (text: string): string => text.replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/''/g, '" ').replace(/(\d)\s*([½¼¾⅛⅜⅝⅞])/g, (_, d: string, part: string) => `${d} ${FRACTIONS[part]}`)
const FRACTIONS: Readonly<Record<string, string>> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' }

/** A number as written, with how it is written. */
function numberRead(written: string, decimalComma: boolean): { value: number; places: number; comma: boolean; thousands: boolean } {
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(written) && !(decimalComma && /^\d{1,3},\d{3}$/.test(written))) {
    const [, after = ''] = written.split('.')
    return { value: Number(written.replace(/,/g, '')), places: after.length, comma: false, thousands: true }
  }
  const comma = written.includes(',')
  const [, after = ''] = written.split(/[.,]/)
  return { value: Number(written.replace(',', '.')), places: after.length, comma, thousands: false }
}

const signOf = (written: string | undefined): FigureStyle['sign'] => (written === '+' || written === '-' || written === '−' || written === '±' ? written : '')

function areas(text: string, decimalComma: boolean): WrittenFigure[] {
  const out: WrittenFigure[] = []
  for (const found of text.matchAll(AREA)) {
    const read = numberRead(found[1]!, decimalComma)
    const feet = /ft|sf|feet|foot/i.test(found[2]!)
    const per = feet ? SQUARE_FOOT : 1
    out.push({
      kind: 'area',
      value: read.value * per,
      half: (0.5 * 10 ** -read.places) * per,
      unit: feet ? 'ft2' : 'm2',
      start: found.index,
      end: found.index + found[1]!.length,
      style: { places: read.places, comma: read.comma, thousands: read.thousands, sign: '' },
    })
  }
  return out
}

/** Inches as written after the feet: `4`, `4.5`, `4 1/2`, `4-1/2`, `1/2`; and the parts an inch is split into. */
function inchesRead(written: string): { inches: number; parts: number } {
  const t = written.trim()
  const frac = /^(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\/(\d+)$/.exec(t)
  if (frac !== null) {
    const below = Math.max(1, Number(frac[3]))
    return { inches: (frac[1] === undefined ? 0 : Number(frac[1])) + Number(frac[2]) / below, parts: below }
  }
  const [, after = ''] = t.split('.')
  return { inches: Number(t), parts: after === '' ? 1 : 10 ** after.length }
}

function levels(text: string, decimalComma: boolean): WrittenFigure[] {
  const out: WrittenFigure[] = []
  const taken: [number, number][] = []
  const free = (start: number, end: number): boolean => taken.every(([a, b]) => end <= a || start >= b)
  for (const found of text.matchAll(IMPERIAL_LEVEL)) {
    const sign = signOf(found[1] ?? found[2])
    const feet = Number(found[3])
    const inches = found[4] === undefined ? null : inchesRead(found[4])
    const size = feet * FOOT + (inches?.inches ?? 0) * INCH
    const start = found.index + found[0].search(/[+\-−±\d]/)
    const end = found.index + found[0].length
    // Feet alone are to the half foot; inches to half the part of an inch written.
    const half = inches === null ? FOOT / 2 : INCH / inches.parts / 2
    out.push({ kind: 'level', value: sign === '-' || sign === '−' ? -size : size, half, unit: 'ft-in', start, end, style: { places: inches === null ? 0 : inches.parts, comma: false, thousands: false, sign } })
    taken.push([start, end])
  }
  for (const found of text.matchAll(METRIC_LEVEL)) {
    const sign = signOf(found[1] ?? found[2])
    const read = numberRead(found[3]!, decimalComma || found[3]!.includes(','))
    const start = found.index + found[0].search(/[+\-−±\d]/)
    const end = found.index + found[0].length - (found[4]?.length ?? 0)
    if (!free(start, end)) continue
    out.push({ kind: 'level', value: sign === '-' || sign === '−' ? -read.value : read.value, half: 0.5 * 10 ** -read.places, unit: 'm', start, end, style: { places: read.places, comma: read.comma, thousands: false, sign } })
  }
  return out.sort((a, b) => a.start - b.start)
}

function count(text: string): WrittenFigure[] {
  const found = COUNT_CELL.exec(text)
  if (found === null) return []
  const at = text.indexOf(found[1]!)
  return [{ kind: 'count', value: Number(found[1]), half: 0, unit: 'count', start: at, end: at + found[1]!.length, style: { places: 0, comma: false, thousands: false, sign: '' } }]
}

/** SHT-90: a metric length's unit. */
const METRIC_UNIT = '(mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?)'
const METRIC_LENGTH = new RegExp(`${BEFORE}${NUMBER}\\s*${METRIC_UNIT}${AFTER}`, 'giu')
/** Inches as written after feet or alone: `3`, `3.5`, `3 1/2`, `3-1/2`, `1/2`. */
const INCHES = '(\\d+(?:\\.\\d+)?(?:\\s*-?\\s*\\d+/\\d+)?|\\d+/\\d+)'
/** Feet, and the inches after them: `24'-3"`, `24' 3 1/2"`, `24'`, `24 ft`. */
const FEET_LENGTH = new RegExp(`${BEFORE}(\\d+)\\s*(?:'|ft\\.?|feet|foot)(?![\\p{L}])(?:\\s*-?\\s*${INCHES}\\s*(?:"|in\\b|inch(?:es)?\\b))?`, 'giu')
/** Inches alone: `97"`, `48 in`. */
const INCH_LENGTH = new RegExp(`${BEFORE}${INCHES}\\s*(?:"|in\\b|inch(?:es)?\\b)`, 'giu')
const ANGLE = new RegExp(`${BEFORE}(\\d+(?:[.,]\\d+)?)\\s*(?:°|º|˚|deg\\.?|degrees?|grados?)(?![\\p{L}\\p{N}])`, 'giu')
/** What may stand between a size's first length and its second: the first's unit and the times sign. */
const TIMES_BETWEEN = new RegExp(`^\\s*(?:${METRIC_UNIT})?\\s*[×xX*]\\s*$`, 'u')
/** A bare number just before the times sign, which takes the second length's unit. */
const BARE_BEFORE = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?)\s*[×xX*]\s*$/u

const perMetre = (unit: string): number => (/^(?:mm|milli)/i.test(unit) ? 1000 : /^(?:cm|centi)/i.test(unit) ? 100 : 1)
const metricUnit = (unit: string): FigureUnit => (/^(?:mm|milli)/i.test(unit) ? 'mm' : /^(?:cm|centi)/i.test(unit) ? 'cm' : 'm')

/** SHT-90: the lengths a text writes, metric and in feet and inches, in the order written. */
function lengths(text: string, decimalComma: boolean): WrittenFigure[] {
  const out: WrittenFigure[] = []
  const taken: [number, number][] = []
  const free = (start: number, end: number): boolean => taken.every(([a, b]) => end <= a || start >= b)
  for (const found of text.matchAll(FEET_LENGTH)) {
    const inches = found[2] === undefined ? null : inchesRead(found[2])
    const start = found.index
    const end = found.index + found[0].length
    // Feet alone are to the half foot; inches to half the part of an inch written.
    const half = inches === null ? FOOT / 2 : INCH / inches.parts / 2
    out.push({ kind: 'length', value: Number(found[1]) * FOOT + (inches?.inches ?? 0) * INCH, half, unit: 'ft-in', start, end, style: { places: inches === null ? 0 : inches.parts, comma: false, thousands: false, sign: '' } })
    taken.push([start, end])
  }
  for (const found of text.matchAll(INCH_LENGTH)) {
    const start = found.index
    const end = found.index + found[0].length
    if (!free(start, end)) continue
    const inches = inchesRead(found[1]!)
    out.push({ kind: 'length', value: inches.inches * INCH, half: INCH / inches.parts / 2, unit: 'ft-in', start, end, style: { places: inches.parts, comma: false, thousands: false, sign: '' } })
    taken.push([start, end])
  }
  for (const found of text.matchAll(METRIC_LENGTH)) {
    const start = found.index
    const end = found.index + found[1]!.length
    if (!free(start, end)) continue
    const read = numberRead(found[1]!, decimalComma)
    const per = perMetre(found[2]!)
    out.push({ kind: 'length', value: read.value / per, half: (0.5 * 10 ** -read.places) / per, unit: metricUnit(found[2]!), start, end, style: { places: read.places, comma: read.comma, thousands: read.thousands, sign: '' } })
  }
  return out.sort((a, b) => a.start - b.start)
}

/**
 * SHT-90: the sizes a text writes: two lengths with a times sign between them. The figure is the
 * first length, from its `start` to its `end`; `by` the second. A bare first number takes the
 * second's unit.
 */
function sizes(text: string, decimalComma: boolean): WrittenFigure[] {
  const all = lengths(text, decimalComma)
  const out: WrittenFigure[] = []
  for (const [i, second] of all.entries()) {
    const first = all[i - 1]
    if (first !== undefined && TIMES_BETWEEN.test(text.slice(first.end, second.start)) && !out.some((size) => size.by === first)) {
      out.push({ ...first, kind: 'size', by: second })
      continue
    }
    const bare = BARE_BEFORE.exec(text.slice(0, second.start))
    if (bare === null || (first !== undefined && first.end > bare.index)) continue
    const read = numberRead(bare[1]!, decimalComma)
    const per = second.unit === 'ft-in' ? 1 / FOOT : second.unit === 'mm' ? 1000 : second.unit === 'cm' ? 100 : 1
    const unit: FigureUnit = second.unit === 'ft-in' ? 'm' : second.unit
    out.push({ kind: 'size', value: read.value / per, half: (0.5 * 10 ** -read.places) / per, unit, start: bare.index, end: bare.index + bare[1]!.length, style: { places: read.places, comma: read.comma, thousands: false, sign: '' }, by: second })
  }
  return out
}

/** SHT-90: the angles a text writes, in degrees. */
function angles(text: string, decimalComma: boolean): WrittenFigure[] {
  return [...text.matchAll(ANGLE)].map((found) => {
    const read = numberRead(found[1]!, decimalComma || found[1]!.includes(','))
    return { kind: 'angle' as const, value: read.value, half: 0.5 * 10 ** -read.places, unit: 'deg' as const, start: found.index, end: found.index + found[1]!.length, style: { places: read.places, comma: read.comma, thousands: false, sign: '' as const } }
  })
}

/**
 * The figures of a kind a text writes, in the order written. A count is a whole cell, so a text
 * gives one or none. `decimalComma` reads `1,250 m²` as one and a quarter, as a plan with the
 * decimal comma writes it; otherwise a comma before three figures parts the thousands.
 */
export function readFigures(text: string, kind: FigureKind, decimalComma = false): WrittenFigure[] {
  const read = plain(text)
  if (read.length !== text.length) {
    // The fractions written as one character change the text's length: read it as written, and place each figure by the plain text.
    return readPlain(read, kind, decimalComma).map((figure) => ({ ...figure, start: 0, end: text.length }))
  }
  return readPlain(read, kind, decimalComma)
}

function readPlain(text: string, kind: FigureKind, decimalComma: boolean): WrittenFigure[] {
  if (kind === 'area') return areas(text, decimalComma)
  if (kind === 'level') return levels(text, decimalComma)
  if (kind === 'length') return lengths(text, decimalComma)
  if (kind === 'angle') return angles(text, decimalComma)
  if (kind === 'size') return sizes(text, decimalComma)
  return count(text)
}

/** The first figure of a kind a text writes, or null. */
export function readFigure(text: string, kind: FigureKind, decimalComma = false): WrittenFigure | null {
  return readFigures(text, kind, decimalComma)[0] ?? null
}

/** Whether a figure as written is the plan's: no further from it than half its last place. */
export function figureAgrees(figure: WrittenFigure, value: number): boolean {
  // Past the float noise of a figure read and a figure measured.
  return Math.abs(value - figure.value) <= figure.half + tolerance('lengthEqual')
}

function grouped(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** A figure in the plan's own units (square metres, metres, a count), written as `like` is. */
export function figureWritten(value: number, like: WrittenFigure): string {
  const style = like.style
  if (like.unit === 'count') return String(Math.round(value))
  if (like.unit === 'ft-in') {
    const parts = Math.max(1, style.places)
    const size = style.places === 0 ? `${Math.round(Math.abs(value) / FOOT)}'` : showLength(Math.abs(value), { length: 'ft-in', area: 'ft2', decimal: 'point', precision: Math.max(0, Math.round(Math.log2(parts))) })
    return `${signWritten(value, style.sign, Math.abs(value) < INCH / parts / 2)}${size}`
  }
  const figure = like.unit === 'ft2' ? value / SQUARE_FOOT : like.unit === 'mm' ? value * 1000 : like.unit === 'cm' ? value * 100 : value
  const fixed = Math.abs(figure).toFixed(style.places)
  const [whole, after] = fixed.split('.') as [string, string | undefined]
  const number = `${style.thousands ? grouped(whole) : whole}${after === undefined ? '' : `${style.comma ? ',' : '.'}${after}`}`
  if (like.kind !== 'level') return number
  return `${signWritten(figure, style.sign, Number(fixed) === 0)}${number}`
}

/** The sign a level is written with: as the text wrote it where it still holds, `±` for nought where it wrote one. */
function signWritten(value: number, written: FigureStyle['sign'], nought: boolean): string {
  if (nought) return written === '±' ? '±' : written === '' ? '' : written === '-' || written === '−' ? '±' : written
  if (value < 0) return written === '−' ? '−' : '-'
  return written === '' ? '' : '+'
}

/** The text with the figure written as another value, the same way: `14.0 m²` as `14.3 m²`; SHT-90: a size's second length as `by`. */
export function rewritten(text: string, figure: WrittenFigure, value: number, by?: number): string {
  if (figure.by !== undefined) {
    const second = by === undefined ? text : `${text.slice(0, figure.by.start)}${figureWritten(by, figure.by)}${text.slice(figure.by.end)}`
    return `${second.slice(0, figure.start)}${figureWritten(value, figure)}${second.slice(figure.end)}`
  }
  if (figure.end - figure.start === text.length && figure.start === 0 && figure.unit !== 'count') return figureWritten(value, figure)
  return `${text.slice(0, figure.start)}${figureWritten(value, figure)}${text.slice(figure.end)}`
}
