/**
 * MSG-11: the languages Grid writes in, and how far each has been checked.
 *
 * English is the source: every key is written in it first (`en.ts`). Another language is one
 * file with the same keys (`es.ts`), and starts as a draft no person has checked. A language is
 * marked reviewed only when a named person, an architect for the building terms, has read every
 * line of it; an AI is never recorded as that person.
 *
 * MSG-24: Grid writes in any language. A language Grid ships no file for is written in the
 * plan's own words for it (`display.words`, C32, supplied by the agent), and in English where the
 * plan gives none (`words.ts`).
 *
 * Pure: words in, words out.
 */

/** The languages Grid ships a file of its words for. */
export const LANGUAGES = ['en', 'es'] as const
export type ShippedLanguage = (typeof LANGUAGES)[number]

/**
 * MSG-43: the languages Grid ships a partial file for: a first slice of its words (the label, the
 * drawing's key, the sheet's title block), a draft no person has reviewed. A key the file lacks is
 * said in English. `LANGUAGES` stays the languages with every key.
 */
export const DRAFT_LANGUAGES = ['zh', 'de', 'fr', 'ja'] as const
export type DraftLanguage = (typeof DRAFT_LANGUAGES)[number]

/** MSG-43: every language Grid has a file of its words for, whole or in part. */
export const FILE_LANGUAGES: readonly (ShippedLanguage | DraftLanguage)[] = [...LANGUAGES, ...DRAFT_LANGUAGES]

/** MSG-43: the languages Grid has words for, as a sentence names them: a draft is said to be one. */
export function languagesGridHas(): string {
  return [...LANGUAGES, ...DRAFT_LANGUAGES.map((language) => `${language} (a draft, in part)`)].join(', ')
}

/**
 * MSG-24: a language Grid may write in: the primary subtag of a BCP-47 tag, in lower case (`de`,
 * `pt`, `zh`), as `readLanguage` reads it. The shipped ones have a file; any other is written in
 * the plan's own words for it, else in English.
 */
export type Language = string

export const DEFAULT_LANGUAGE: ShippedLanguage = 'en'

/**
 * How far each language's file has been checked. `source`: the language the keys are written
 * in. `draft translation, not reviewed`: written from the English, and read by no person yet.
 */
export const LANGUAGE_STATUS: Readonly<Record<ShippedLanguage, 'source' | 'draft translation, not reviewed' | 'reviewed'>> = {
  en: 'source',
  es: 'draft translation, not reviewed'
}

/** MSG-43: how far each partial file has been checked: none has been read by a person. */
export const DRAFT_STATUS: Readonly<Record<DraftLanguage, 'draft translation, not reviewed'>> = {
  zh: 'draft translation, not reviewed',
  de: 'draft translation, not reviewed',
  fr: 'draft translation, not reviewed',
  // MSG-51: Japanese, a first slice.
  ja: 'draft translation, not reviewed'
}

/**
 * MSG-24: a value for each shipped language, and MSG-42: for a draft that has one; read with
 * `ofLanguage`, which falls back for a language with none.
 */
export type ByLanguage<T> = Readonly<Record<ShippedLanguage, T> & Partial<Record<DraftLanguage, T>>>

/** The value a language has in a `ByLanguage` table, if it has one. */
export function ofLanguage<T>(table: ByLanguage<T>, language: Language): T | undefined {
  return (table as Readonly<Partial<Record<Language, T>>>)[language]
}

/** The decimal mark a language Grid has a file for writes when the plan's display does not choose one. */
export const LANGUAGE_DECIMAL: ByLanguage<'point' | 'comma'> = {
  en: 'point',
  es: 'comma',
  de: 'comma',
  fr: 'comma'
}

/** Whether Grid ships a file of its words for the language. */
export function isLanguage(value: unknown): value is ShippedLanguage {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)
}

/**
 * MSG-24: the decimal mark a language writes when the display does not choose one: the
 * language's own where Grid has a file for it, else a point. It never comes from the plan's words.
 */
export function languageDecimal(language: Language): 'point' | 'comma' {
  return ofLanguage(LANGUAGE_DECIMAL, language) ?? 'point'
}

/** A well-formed BCP-47 tag: a primary subtag of two or three letters, then any subtags. */
const TAG = /^([A-Za-z]{2,3})(?:[-_][A-Za-z0-9]{1,8})*$/

/**
 * The language a word names, for an option or an argument: `es`, `ES`, and a tag with a region,
 * `es-MX`, are all Spanish; MSG-24: any well-formed BCP-47 tag is its primary language, `pt-BR`
 * is `pt`. Null when the word is no language tag.
 */
export function readLanguage(value: unknown): Language | null {
  if (typeof value !== 'string') return null
  const tag = TAG.exec(value.trim())
  return tag === null ? null : tag[1]!.toLowerCase()
}

/**
 * MSG-22: the name of the floor a plan with no floor list stands on (C5), in each language: the
 * plan's language names it, and a floor the plan names keeps its own name. The Spanish is a draft
 * translation, not reviewed, as the rest of `es.ts` is.
 */
export const GROUND_FLOOR_NAME: ByLanguage<string> = {
  en: 'Ground floor',
  es: 'Planta baja',
  de: 'Erdgeschoss',
  fr: 'Rez-de-chaussée',
  ja: '1階'
}

/** CMD-137: the name of the floor a vessel with no floor list stands on: a ship's floor is a deck, never "Ground floor". */
export const DECK_FLOOR_NAME: ByLanguage<string> = {
  en: 'Deck',
  es: 'Cubierta',
  de: 'Deck',
  fr: 'Pont'
}
