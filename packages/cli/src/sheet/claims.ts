/**
 * SHT-12: the words of a client sheet are the author's, and they print above Grid's own figures,
 * where a claim reads as Grid's. Grid refuses the ones it never says itself (MSG-3's approval
 * words: complies, passes, approved, certified) and the access claims, "accessible" and its kin:
 * Grid measures doors, corridors and turning space and never says a room or a building is
 * accessible. Quotes within prose are left alone. Quoting a whole headline, introductory
 * paragraph or cover line leaves it as the author's claim.
 */
import { approvalWords } from '@ongrid/rules'
import { DEFAULT_LANGUAGE, say } from '@ongrid/floorplan/messages'
import { SheetWordsRefused, parseSheetWords, type SheetWords } from '@ongrid/floorplan/types/sheet'

/** Each access claim, as a pattern over lower-case text. Spanish and English. */
const ACCESS_CLAIMS: readonly RegExp[] = [
  /\b(?:in)?accessib(?:le|ility)\b/,
  /\bwheelchair[- ](?:friendly|ready|safe|usable)\b/,
  /\bbarrier[- ]free\b/,
  /\bada\b/,
  /\b(?:meets?|satisf(?:y|ies)|conforms? to|follows?) (?:the |an? |all )?(?:\w+ ){0,3}(?:standards?|requirements?)\b/,
  /(?<!\p{L})(?:sin barreras|accesible|accesibilidad)(?!\p{L})/u,
]

const QUOTED = /"(?:[^"\\]|\\.)*"|“[^”]*”/g

const QUOTED_FIELD = /^(?:"((?:[^"\\]|\\.)*)"|“([^”]*)”)[.!?]?$/u

function claimText(text: string, cover: boolean): string {
  const normalized = text.trim().replace(/\s+/gu, ' ').replace(/\p{Pd}/gu, '-')
  const wrapped = cover ? QUOTED_FIELD.exec(normalized) : null
  return wrapped?.[1] ?? wrapped?.[2] ?? normalized
}

function accessClaims(text: string): string[] {
  const lower = text.replace(QUOTED, ' ').toLowerCase()
  const found: string[] = []
  for (const pattern of ACCESS_CLAIMS) {
    for (const hit of lower.matchAll(new RegExp(pattern.source, pattern.flags.includes('u') ? 'gu' : 'g'))) if (!found.includes(hit[0])) found.push(hit[0])
  }
  return found
}

/** The claims in each text of the words, by the field's name. */
export function sheetClaims(words: SheetWords): { field: string; found: string[] }[] {
  const texts: [string, string][] = []
  if (words.headline !== undefined) texts.push(['headline', words.headline])
  if (words.drawing !== undefined) texts.push(['drawing', words.drawing])
  // SHT-41: a phase is printed in the title block, where "approved" would read as Grid's.
  if (words.phase !== undefined) texts.push(['phase', words.phase])
  words.intro?.forEach((p, i) => texts.push([`intro[${i}]`, p]))
  // The cover's own words print the same way: the design idea, and the lists of what was assumed, what is to decide and the notes.
  for (const field of ['idea', 'assumed', 'toDecide', 'notes'] as const) words[field]?.forEach((line, i) => texts.push([`${field}[${i}]`, line]))
  // A floor is named by its place in the words, never by its key, which may be anything.
  Object.values(words.floors ?? {}).forEach((paragraphs, f) => paragraphs.forEach((p, i) => texts.push([`floors (key ${f + 1}) paragraph ${i + 1}`, p])))
  // SHT-46: the author and each view's caption print beside Grid's pictures and figures too. The
  // disclaimer is left out: it is where the author says what the sheet is not ("not certified",
  // "no promise it complies"), so the words a claim is made of are its own there.
  if (words.author !== undefined) texts.push(['author', words.author])
  words.views?.forEach((view, i) => { if (view.caption !== undefined) texts.push([`views[${i}].caption`, view.caption]) })
  return texts
    .map(([field, text]) => {
      const claim = claimText(text, field === 'headline' || /^(?:intro|idea|assumed|toDecide|notes)\[/.test(field))
      return { field, found: [...approvalWords(claim), ...accessClaims(claim)] }
    })
    .filter((t) => t.found.length > 0)
}

/** Throws `SheetWordsRefused` naming the first field with a claim and the words, never the text around them. */
export function refuseClaims(words: SheetWords): void {
  const [first] = sheetClaims(words)
  if (first === undefined) return
  const said = first.found.map((word) => `"${word}"`).join(', ')
  throw new SheetWordsRefused(say(DEFAULT_LANGUAGE, 'sheet.claim.refused', { field: first.field, words: said }))
}

/** The words, checked for their shape and limits (`parseSheetWords`) and then for claims. */
export function parseSheetWordsChecked(raw: unknown, floorIds: readonly string[]): SheetWords {
  const words = parseSheetWords(raw, floorIds)
  refuseClaims(words)
  return words
}
