/**
 * Lengths and areas at the edge (WRT-7, lab AA-22, WR-18, R-2): the one reader of a length a
 * person or an agent types, and the one writer of a length or an area they read.
 *
 * The plan file always stores metres. A length comes in as a bare number in metres, or as text
 * with its unit: `3.81`, `3.81 m`, `381 cm`, `3810 mm`, `12'6"`, `12 ft 6 in`, `150"`, the
 * inches as US drawings write them (`23'-7 1/2"`, `23'7-1/2"`, `7½"`, WRT-103), and with the
 * decimal comma chosen, `3,81`. It goes out in the person's display: metres, centimetres,
 * millimetres or feet and inches, with a decimal point or comma.
 *
 * ARE-109: Japanese measures too. A length may be typed in shaku or ken (`9 shaku`, `3ken`, `9尺`,
 * `3間`) and shown in them; an area may be shown in tsubo, a ken square, or in jo, the floor one
 * mat covers, of a stated kind or size.
 *
 * Pure: text and numbers in, text and numbers out.
 */
import { limit, tolerance } from '../geometry/tolerances'
import { languageDecimal, type Language } from '../messages/languages'

/** The length units a plan file's display and rooms text name. */
export const LENGTH_UNITS = ['m', 'cm', 'mm', 'ft-in'] as const
export type LengthUnit = (typeof LENGTH_UNITS)[number]
/** ARE-109: the length units a figure may be shown in: those, and shaku and ken, which a call asks for. */
export const DISPLAY_LENGTHS = [...LENGTH_UNITS, 'shaku', 'ken'] as const
export type DisplayLength = (typeof DISPLAY_LENGTHS)[number]
export const AREA_UNITS = ['m2', 'ft2', 'jo', 'tsubo'] as const
export type AreaUnit = (typeof AREA_UNITS)[number]
/**
 * ARE-109: the kinds of mat a jo is counted by, each with its two sides in metres, and `listing`,
 * the floor a jo is counted at in Japanese property listings, in square metres.
 */
export const MAT_KINDS = ['kyoma', 'chukyoma', 'edoma', 'danchi', 'listing'] as const
export type MatKind = (typeof MAT_KINDS)[number]
/** A jo's mat: one of the kinds, or the square metres one mat covers. */
export type Mat = MatKind | number
export const DECIMAL_MARKS = ['point', 'comma'] as const
export type DecimalMark = (typeof DECIMAL_MARKS)[number]

/** How the person reads lengths and areas. Never stored in the geometry: the file is in metres. */
export interface Display {
  readonly length: DisplayLength
  readonly area: AreaUnit
  readonly decimal: DecimalMark
  /**
   * Decimals shown: for metres 2 (2.40), centimetres 1, millimetres 0 (2400); for feet and
   * inches, the inch is split into 2 ** precision parts (0: whole inches, 1: halves, 3: eighths).
   */
  readonly precision?: number
  /** MSG-11: the language Grid's words are written in; English when not given. */
  readonly language?: Language
  /** ARE-109: the mat a jo is counted by, needed when `area` is `jo`. */
  readonly mat?: Mat
}

export const METRES: Display = { length: 'm', area: 'm2', decimal: 'point' }

/** Exact by definition: 25.4 mm, and twelve of them. */
const INCH = 254 / 10_000
const FOOT = 12 * INCH
/** ARE-109: a shaku is 10/33 m by definition, a ken six of them, a tsubo a ken square. */
const SHAKU = 10 / 33
const KEN = 6 * SHAKU
const TSUBO = KEN * KEN
const PER_METRE: Record<Exclude<DisplayLength, 'ft-in'>, number> = { m: 1, cm: 100, mm: 1000, shaku: 1 / SHAKU, ken: 1 / KEN }
/** Each length unit's decimals when the display states none. */
const DECIMALS: Record<Exclude<DisplayLength, 'ft-in'>, number> = { m: 2, cm: 1, mm: 0, shaku: 1, ken: 2 }

/** ARE-109: each mat kind's sides in metres; `listing` is an area. */
const MAT_SIDES: Readonly<Record<Exclude<MatKind, 'listing'>, readonly [number, number]>> = {
  kyoma: [1.91, 0.955],
  chukyoma: [1.82, 0.91],
  edoma: [1.76, 0.88],
  danchi: [1.7, 0.85],
}
const LISTING_JO = 1.62

/** ARE-109: the square metres one mat covers. */
export function matArea(mat: Mat): number {
  if (typeof mat === 'number') return mat
  if (mat === 'listing') return LISTING_JO
  const [long, short] = MAT_SIDES[mat]
  return long * short
}

/** ARE-109: a mat named in words: its kind, or its square metres (`1.62`, `1.62 m2`, `1.62 m²`); null for anything else. */
export function readMat(value: unknown): Mat | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  if (typeof value !== 'string') return null
  const t = value.trim().toLowerCase()
  if ((MAT_KINDS as readonly string[]).includes(t)) return t as MatKind
  const area = /^(\d+(?:\.\d+)?|\.\d+)\s*(?:m2|m²|sq m)?$/.exec(t)
  if (area === null) return null
  const m2 = Number(area[1])
  return m2 > 0 ? m2 : null
}

/** WRT-103: the fractions of an inch written as one character, as typed fractions. */
const INCH_PARTS: Readonly<Record<string, string>> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' }

/** Why a length could not be read, in words, naming what was meant. Never the text sent. */
export class LengthRefused extends Error {
  override readonly name = 'LengthRefused'
}

/** A number as typed: digits with one decimal mark, the comma only when it is the person's mark. */
function numberOf(text: string, decimal: DecimalMark): number | null {
  const t = text.trim()
  if (decimal === 'comma') {
    if (/^[-+]?\d+(,\d+)?$/.test(t)) return Number(t.replace(',', '.'))
    if (/^[-+]?\d+\.\d+$/.test(t)) return Number(t)
    return null
  }
  if (/^[-+]?\d+,\d+$/.test(t)) throw new LengthRefused('has a decimal comma: write 3.81, or choose the decimal comma to type 3,81')
  if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return Number(t)
  return null
}

/** Whole and fractional inches: `6`, `6.5`, `6 1/2`, `1/2`, and as US drawings write them, `6-1/2` (WRT-103). */
function inchesOf(text: string, decimal: DecimalMark): number | null {
  const t = text.trim()
  const frac = /^(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\/(\d+)$/.exec(t)
  if (frac) {
    const whole = frac[1] === undefined ? 0 : Number(frac[1])
    const below = Number(frac[3])
    if (below === 0) return null
    return whole + Number(frac[2]) / below
  }
  return numberOf(t, decimal)
}

/**
 * A length in metres from what was typed. A number is metres; text may carry its unit. Refuses
 * what it cannot read, and a length past Grid's largest, in words.
 */
export function readLength(value: unknown, decimal: DecimalMark = 'point'): number {
  let metres: number | null = null
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new LengthRefused('is not a finite number')
    metres = value
  } else if (typeof value === 'string') {
    const t = value
      .trim()
      .toLowerCase()
      .replace(/[’′]/g, "'")
      .replace(/[”″]/g, '"')
      .replace(/''/g, '"')
      // WRT-103: an inch's fraction as one character, 7½" or ½", read as 7 1/2" and 1/2".
      .replace(/(\d?)([½¼¾⅛⅜⅝⅞])/g, (_, whole: string, part: string) => `${whole}${whole === '' ? '' : ' '}${INCH_PARTS[part]}`)
    if (t === '') throw new LengthRefused('is empty: write a length, such as 3.81 or 381 cm')
    const feetInches = /^([-+]?\d+(?:[.,]\d+)?)\s*(?:'|ft|feet|foot)\s*-?\s*(?:([\d./ ,-]+?)\s*(?:"|in|inch|inches))?$/.exec(t)
    const inchesOnly = /^([-+]?[\d./ ,-]+?)\s*(?:"|in|inch|inches)$/.exec(t)
    const withUnit = /^([-+]?[\d.,]+)\s*(mm|cm|km|m|millimetres?|centimetres?|kilometres?|metres?|millimeters?|centimeters?|kilometers?|meters?)$/.exec(t)
    // ARE-109: shaku and ken, in their words or their characters.
    const japanese = /^([-+]?[\d.,]+)\s*(shaku|ken|尺|間)$/.exec(t)
    if (japanese) {
      const n = numberOf(japanese[1]!, decimal)
      if (n !== null) metres = n * (japanese[2] === 'shaku' || japanese[2] === '尺' ? SHAKU : KEN)
    } else if (feetInches) {
      const feet = numberOf(feetInches[1]!, decimal)
      const inches = feetInches[2] === undefined ? 0 : inchesOf(feetInches[2], decimal)
      if (feet !== null && inches !== null) {
        if (inches >= 12) throw new LengthRefused(`has ${inches} inches after the feet: write them as feet, such as 13'0" for 12'12"`)
        metres = Math.sign(feet || 1) * (Math.abs(feet) * FOOT + inches * INCH)
      }
    } else if (inchesOnly) {
      const inches = inchesOf(inchesOnly[1]!, decimal)
      if (inches !== null) metres = inches * INCH
    } else if (withUnit) {
      const n = numberOf(withUnit[1]!, decimal)
      const unit = withUnit[2]!
      const per = unit.startsWith('mm') || unit.startsWith('milli') ? 1000 : unit.startsWith('cm') || unit.startsWith('centi') ? 100 : unit.startsWith('k') ? 1 / 1000 : 1
      if (n !== null) metres = n / per
    } else {
      metres = numberOf(t, decimal)
    }
    if (metres === null) throw new LengthRefused('is not a length Grid reads: write metres (3.81), or a number with its unit: 381 cm, 3810 mm, 12\'6", 150", 9 shaku, 3 ken')
  } else {
    throw new LengthRefused('takes a length: a number in metres, or text with its unit')
  }
  const largest = limit('largest')
  if (Math.abs(metres) > largest) throw new LengthRefused(`is ${Math.abs(metres).toExponential(2)} m, past the largest length Grid takes, ${largest.toExponential(0)} m`)
  return metres
}

/** The number with the person's decimal mark. */
function marked(text: string, decimal: DecimalMark): string {
  return decimal === 'comma' ? text.replace('.', ',') : text
}

/** How a length is meant: most are along the floor; a sill or an opening's height is read in inches in feet and inches. */
export type LengthKind = 'length' | 'height'

/**
 * A length for a person: `2.40 m`, `240.0 cm`, `2400 mm`, `7'-10 1/2"`; a height in feet and
 * inches is in inches, as `48"`. `unit: false` leaves the metric unit off (a dimension line).
 */
export function showLength(metres: number, display: Display = METRES, options: { kind?: LengthKind; unit?: boolean } = {}): string {
  const unit = options.unit ?? true
  if (display.length === 'ft-in') {
    const parts = 2 ** Math.max(0, Math.min(5, display.precision ?? 0))
    const sign = metres < 0 ? '-' : ''
    // MSG-37: a half is rounded away from zero, past the float noise of the metres behind it.
    const total = Math.round(((Math.abs(metres) + tolerance('lengthEqual')) / INCH) * parts) / parts
    const inchText = (inches: number): string => {
      const whole = Math.floor(inches + tolerance('noLength'))
      const rest = Math.round((inches - whole) * parts)
      if (rest === 0) return `${whole}`
      let num = rest
      let den = parts
      while (num % 2 === 0) {
        num /= 2
        den /= 2
      }
      return whole === 0 ? `${num}/${den}` : `${whole} ${num}/${den}`
    }
    if (options.kind === 'height') return `${sign}${inchText(total)}"`
    const feet = Math.floor(total / 12 + tolerance('noLength'))
    return `${sign}${feet}'-${inchText(total - feet * 12)}"`
  }
  const per = PER_METRE[display.length]
  const decimals = display.precision ?? DECIMALS[display.length]
  const text = marked(((metres + Math.sign(metres) * tolerance('lengthEqual')) * per).toFixed(decimals), display.decimal)
  return unit ? `${text} ${display.length}` : text
}

/** MSG-37: eighths of an inch, for a thickness in feet and inches. */
const THICKNESS_PRECISION = 3

/**
 * MSG-37: a wall's thickness, or a small step of one, for a person: in feet and inches in inches
 * to the eighth (`4 1/2"`), as a thickness is read; in any other display as `showLength`.
 */
export function showThickness(metres: number, display: Display = METRES): string {
  if (display.length !== 'ft-in') return showLength(metres, display)
  return showLength(metres, { ...display, precision: Math.max(display.precision ?? 0, THICKNESS_PRECISION) }, { kind: 'height' })
}

/** MSG-37: the display Grid has always written its answers in: metres with a point, two decimals. */
export function plainMetres(display: Display): boolean {
  return display.length === 'm' && display.area === 'm2' && display.decimal === 'point' && display.precision === undefined
}

/** An area for a person: `12.40 m²`, `133.5 sq ft`, `3.75 tsubo` or `7.5 jo`. A jo with no mat is written in square metres. */
export function showArea(squareMetres: number, display: Display = METRES, decimals?: number): string {
  if (display.area === 'ft2') return `${marked((squareMetres / (FOOT * FOOT)).toFixed(decimals ?? 1), display.decimal)} sq ft`
  if (display.area === 'tsubo') return `${marked((squareMetres / TSUBO).toFixed(decimals ?? 2), display.decimal)} tsubo`
  if (display.area === 'jo' && display.mat !== undefined) return `${marked((squareMetres / matArea(display.mat)).toFixed(decimals ?? 1), display.decimal)} jo`
  return `${marked(squareMetres.toFixed(decimals ?? 2), display.decimal)} m²`
}

/** ARE-109: the area unit a display writes in: square metres for a jo with no mat. */
export function shownAreaUnit(display: Pick<Display, 'area' | 'mat'>): AreaUnit {
  return display.area === 'jo' && display.mat === undefined ? 'm2' : display.area
}

/** ARE-109: an area in the display's own unit, as a number: square metres, square feet, tsubo or jo. */
export function areaIn(squareMetres: number, display: Pick<Display, 'area' | 'mat'>): number {
  const unit = shownAreaUnit(display)
  if (unit === 'ft2') return squareMetres / (FOOT * FOOT)
  if (unit === 'tsubo') return squareMetres / TSUBO
  if (unit === 'jo') return squareMetres / matArea(display.mat!)
  return squareMetres
}

/** The display a word names, for an option or an argument: `m`, `cm`, `mm`, `ft-in`, `shaku`, `ken`, each with `comma` for the decimal comma. */
export function displayOf(length: DisplayLength, decimal: DecimalMark = 'point', area?: AreaUnit, precision?: number, mat?: Mat): Display {
  const otherwise: AreaUnit = length === 'ft-in' ? 'ft2' : length === 'shaku' || length === 'ken' ? 'tsubo' : 'm2'
  return { length, area: area ?? otherwise, decimal, ...(precision !== undefined ? { precision } : {}), ...(mat !== undefined ? { mat } : {}) }
}

/**
 * MSG-11: the display a plan's own `display` states: metres when it names no length unit, and a
 * language's own decimal mark (a comma for Spanish) unless it names one.
 */
export function statedDisplay(stated: { readonly length?: DisplayLength | undefined; readonly area?: AreaUnit | undefined; readonly decimal?: DecimalMark | undefined; readonly precision?: number | undefined; readonly language?: Language | undefined; readonly mat?: Mat | undefined }): Display {
  const length = stated.length ?? 'm'
  const decimal = stated.decimal ?? languageDecimal(stated.language ?? 'en')
  // ARE-109: a jo with no mat cannot be counted, and is read as square metres.
  const area = stated.area === 'jo' && stated.mat === undefined ? 'm2' : stated.area
  const display = displayOf(length, decimal, area, stated.precision, area === 'jo' ? stated.mat : undefined)
  return stated.language === undefined ? display : { ...display, language: stated.language }
}

/** The units a plan file may state for its lengths, with metres per unit. Grid writes metres. */
export const FILE_UNITS: Readonly<Record<string, { metres: number; name: string }>> = {
  m: { metres: 1, name: 'metres' },
  cm: { metres: 1 / 100, name: 'centimetres' },
  mm: { metres: 1 / 1000, name: 'millimetres' },
  ft: { metres: FOOT, name: 'feet' },
  in: { metres: INCH, name: 'inches' },
}

/** Every length a plan file holds, by list: the fields, and those that are a point or a pair. */
const LENGTH_FIELDS: Readonly<Record<string, readonly string[]>> = {
  walls: ['start', 'end', 'thickness', 'height'],
  // CNT-14: the part of a door or window that opens is a length too.
  openings: ['offset', 'width', 'sill', 'height', 'opens.width', 'opens.height'],
  // LVL-53: a room's spot levels, each point and level.
  rooms: ['height', 'floorOffset', 'spotLevels.at', 'spotLevels.level'],
  floors: ['elevation', 'height', 'slab'],
  items: ['at', 'size', 'height'],
  // LVL-8: an opening pattern's spacing, and the lengths of the opening and the margins in it.
  patterns: ['spacing', 'opening.width', 'opening.sill', 'opening.height', 'opening.opens.width', 'opening.opens.height', 'margins.start', 'margins.end'],
}

/** CNT-15: every length a named type holds, by its list in `types`. A wall type's height may be a word, left as it is. */
const TYPE_LENGTH_FIELDS: Readonly<Record<string, readonly string[]>> = {
  walls: ['thickness', 'height'],
  doors: ['width', 'height', 'opens.width', 'opens.height'],
  windows: ['width', 'height', 'sill', 'opens.width', 'opens.height'],
}

/** `part` with the length at `path` (a field, or a field inside a field) scaled, when it is there. */
function scaledAt(part: Record<string, unknown>, path: readonly string[], scaled: (v: unknown) => unknown): Record<string, unknown> {
  const [head, ...rest] = path as [string, ...string[]]
  if (!(head in part)) return part
  if (rest.length === 0) return { ...part, [head]: scaled(part[head]) }
  const nested = part[head]
  // LVL-53: a list of parts, each scaled at the rest of the path.
  if (Array.isArray(nested)) {
    return { ...part, [head]: nested.map((each) => (typeof each === 'object' && each !== null && !Array.isArray(each) ? scaledAt(each as Record<string, unknown>, rest, scaled) : each)) }
  }
  if (typeof nested !== 'object' || nested === null) return part
  return { ...part, [head]: scaledAt(nested as Record<string, unknown>, rest, scaled) }
}

/**
 * A plan file that states its lengths in another unit (`"units": "mm"`), with every length in
 * metres and `units` set to `m`; `from` names the unit it was in. A value that is not a number
 * is left as it is, for the reader to name. Any other file is given back as it was.
 */
export function planInMetres<T>(raw: T): { raw: T; from: string | null } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { raw, from: null }
  const plan = raw as Record<string, unknown>
  const stated = typeof plan['units'] === 'string' ? (plan['units'] as string).trim().toLowerCase() : null
  if (stated === null || stated === 'm' || !Object.hasOwn(FILE_UNITS, stated)) return { raw, from: null }
  const k = FILE_UNITS[stated]!.metres
  // To a nanometre, so 3810 mm is written 3.81 and not 3.8100000000000005.
  const one = (x: unknown): unknown => (typeof x === 'number' && Number.isFinite(x) ? Number((x * k).toFixed(9)) : x)
  const scaled = (v: unknown): unknown => (Array.isArray(v) ? v.map(one) : one(v))
  const out: Record<string, unknown> = { ...plan, units: 'm' }
  for (const [list, fields] of Object.entries(LENGTH_FIELDS)) {
    if (!Array.isArray(plan[list])) continue
    out[list] = (plan[list] as unknown[]).map((part) => {
      if (typeof part !== 'object' || part === null || Array.isArray(part)) return part
      let next: Record<string, unknown> = { ...(part as Record<string, unknown>) }
      for (const field of fields) next = scaledAt(next, field.split('.'), scaled)
      return next
    })
  }
  // CNT-15 (C24): the named types' lengths, in the same unit.
  const types = plan['types']
  if (typeof types === 'object' && types !== null && !Array.isArray(types)) {
    const next: Record<string, unknown> = { ...(types as Record<string, unknown>) }
    for (const [list, fields] of Object.entries(TYPE_LENGTH_FIELDS)) {
      if (!Array.isArray(next[list])) continue
      next[list] = (next[list] as unknown[]).map((part) => {
        if (typeof part !== 'object' || part === null || Array.isArray(part)) return part
        let scaledPart: Record<string, unknown> = { ...(part as Record<string, unknown>) }
        for (const field of fields) scaledPart = scaledAt(scaledPart, field.split('.'), scaled)
        return scaledPart
      })
    }
    out['types'] = next
  }
  return { raw: out as T, from: stated }
}
