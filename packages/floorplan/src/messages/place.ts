/**
 * MSG-44: the plan's place, and the conventions Grid fills in from it: the size of a door, a
 * window or a wall the person left out, the words for the ground floor and the skirting, and the
 * currency a rate card is offered in.
 *
 * The place is what the plan states: `site.country` (C10) first; a plan that names no country but
 * reads its lengths or areas in feet (`display.length` `ft-in`, `display.area` `ft2`) is read as
 * the United States, where plans are drawn in feet. Any other plan is Grid's metric default.
 *
 * Every size here is Grid's own plain convention for a place, the size a person there would draw
 * when they did not say: never a figure from a building code or a standard, never a rule, and
 * nothing is checked against it. A plan that states a size keeps it. The currencies are facts,
 * a country's money by its three-letter code, written here as data.
 *
 * Pure: a plan's fields in, conventions out.
 */
import { countryOf } from '../types/places'

/** The sets of conventions Grid has: its metric default and the United States'. */
export type PlaceConvention = 'metric' | 'us'

/** What the place was read from: the plan's country, its feet with no country, or nothing. */
export type PlaceReadFrom = 'country' | 'feet' | 'none'

/** The sizes Grid gives a part the person left unsized, in metres. */
export interface PlaceSizes {
  /** A door, and a doorless opening, between rooms or out. */
  readonly door: { readonly width: number; readonly height: number }
  /** A door Grid puts in a wall it adds between two rooms (a room split in two). */
  readonly innerDoor: { readonly width: number }
  readonly window: { readonly width: number; readonly height: number; readonly sill: number }
  /** The walls rooms text writes when its `walls` line does not say. */
  readonly walls: { readonly outside: number; readonly inside: number }
}

/** The words Grid writes for a place, in English. */
export interface PlaceWords {
  /** The floor at ground level, when the plan names none. */
  readonly groundFloor: string
  /** The trim along the foot of a room's walls. */
  readonly skirting: string
}

export interface Place {
  readonly convention: PlaceConvention
  readonly from: PlaceReadFrom
  /** The country's two-letter code, when the plan names one Grid lists. */
  readonly country: string | null
  readonly sizes: PlaceSizes
  readonly words: PlaceWords
  /** The place's currency, by its three-letter code; null when the place names none Grid knows. */
  readonly currency: string | null
}

/** A length in inches, in metres: exact, the inch being 25.4 mm by definition. */
const inches = (value: number): number => (value * 254) / 10_000

/** Grid's metric sizes: rooms text's own defaults, which every other default follows. */
export const METRIC_SIZES: PlaceSizes = {
  door: { width: 0.9, height: 2.1 },
  innerDoor: { width: 0.8 },
  window: { width: 1.2, height: 1.2, sill: 0.9 },
  walls: { outside: 0.3, inside: 0.1 },
}

/**
 * The sizes a plan in the United States is drawn with when it does not say: a 3 ft door 6 ft 8 in
 * high, a 2 ft 8 in door inside, a 4 ft window on a 3 ft sill, a framed inside wall 4 1/2 in
 * thick and an outside wall 6 1/2 in. Grid's own convention, not a code figure.
 */
export const US_SIZES: PlaceSizes = {
  door: { width: inches(36), height: inches(80) },
  innerDoor: { width: inches(32) },
  window: { width: inches(48), height: inches(48), sill: inches(36) },
  walls: { outside: inches(6.5), inside: inches(4.5) },
}

const METRIC_WORDS: PlaceWords = { groundFloor: 'Ground floor', skirting: 'skirting' }
const US_WORDS: PlaceWords = { groundFloor: 'First floor', skirting: 'baseboard' }

/** The places that draw in the United States' way: the country and its territories. */
const US_PLACES: ReadonlySet<string> = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM'])

const EURO = ['AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES', 'AD', 'MC', 'SM', 'VA', 'ME', 'XK']

/** A country's currency by its three-letter code, for the places plans are most often drawn in. */
const CURRENCIES: ReadonlyMap<string, string> = new Map<string, string>([
  ...EURO.map((code) => [code, 'EUR'] as const),
  ...[...US_PLACES, 'EC', 'SV'].map((code) => [code, 'USD'] as const),
  ['GB', 'GBP'], ['CA', 'CAD'], ['AU', 'AUD'], ['NZ', 'NZD'], ['CH', 'CHF'], ['LI', 'CHF'],
  ['JP', 'JPY'], ['CN', 'CNY'], ['IN', 'INR'], ['BR', 'BRL'], ['MX', 'MXN'], ['AR', 'ARS'],
  ['CL', 'CLP'], ['CO', 'COP'], ['PE', 'PEN'], ['UY', 'UYU'], ['SE', 'SEK'], ['NO', 'NOK'],
  ['DK', 'DKK'], ['IS', 'ISK'], ['PL', 'PLN'], ['CZ', 'CZK'], ['HU', 'HUF'], ['RO', 'RON'],
  ['TR', 'TRY'], ['ZA', 'ZAR'], ['KR', 'KRW'], ['SG', 'SGD'], ['HK', 'HKD'], ['AE', 'AED'],
  ['SA', 'SAR'], ['IL', 'ILS'], ['EG', 'EGP'], ['NG', 'NGN'], ['KE', 'KES'], ['TH', 'THB'],
  ['MY', 'MYR'], ['ID', 'IDR'], ['PH', 'PHP'], ['VN', 'VND'], ['TW', 'TWD'], ['UA', 'UAH'],
])

/** What a plan states that its place is read from. */
export interface PlaceFields {
  readonly display?: { readonly length?: string; readonly area?: string } | undefined
  readonly site?: { readonly country?: string } | undefined
}

/** The plan's place and the conventions Grid fills in from it (see the file's head). */
export function placeOf(plan: PlaceFields): Place {
  const named = plan.site?.country === undefined ? null : countryOf(plan.site.country)
  if (named !== null) {
    const us = US_PLACES.has(named.code)
    return { convention: us ? 'us' : 'metric', from: 'country', country: named.code, sizes: us ? US_SIZES : METRIC_SIZES, words: us ? US_WORDS : METRIC_WORDS, currency: CURRENCIES.get(named.code) ?? null }
  }
  if (plan.display?.length === 'ft-in' || plan.display?.area === 'ft2') {
    return { convention: 'us', from: 'feet', country: null, sizes: US_SIZES, words: US_WORDS, currency: 'USD' }
  }
  return { convention: 'metric', from: 'none', country: null, sizes: METRIC_SIZES, words: METRIC_WORDS, currency: null }
}

/**
 * A floor's name for a place, by its level (0 at the ground), as a first layout names the floors
 * it adds: the ground floor, then "Floor 1" up; in the United States the ground floor is the
 * first, so the one above is "Floor 2".
 */
export function placeFloorName(place: Place, level: number): string {
  if (level === 0) return place.words.groundFloor
  return `Floor ${place.convention === 'us' ? level + 1 : level}`
}

/** A word as a line or a heading starts it: `Baseboard`. */
export function capitalised(word: string): string {
  return word.length === 0 ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`
}
