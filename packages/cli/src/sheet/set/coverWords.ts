/**
 * SHT-75: the cover's "Assumed, please confirm": the author's own lines (`assumed` in the words
 * file beside the plan), then each wish the brief marks `assumed` that none of them already says,
 * in the brief's own words and figures ("\"Bathroom\" area assumed 4.5 m²"). One line a wish,
 * however many lines its check gives, and never what was drawn: the cover asks the person to
 * confirm the assumption, it does not measure it.
 *
 * Pure: the brief's lines in (`brief/lines.ts`), the cover's lines out.
 */
import type { BriefLine } from '../../brief/lines'
import { FIGURES, type FigureName } from '../../brief/brief'

/** QAR-24: the mark on each printed line of the author's own words, so a check of the sheet reads it as theirs. */
export const AUTHOR_WORDS = 'author-words'

/** One wish the brief marks assumed, as the cover prints it, and what tells it apart. */
export interface BriefAssumption {
  readonly text: string
  /** What it is about, as the brief names it: a room's name, or the words before its figure. */
  readonly subject: string
  /** The figures it asks for, as written: `["3", "4"]` for 3 x 4. */
  readonly figures: readonly string[]
}

const NUMBER = /\d+(?:[.,]\d+)?/g
const numbersIn = (text: string): string[] => [...text.matchAll(NUMBER)].map((m) => m[0].replace(',', '.'))
const plain = (text: string): string => text.toLowerCase().replace(/["“”]/g, '').replace(/\s+/g, ' ').trim()

/** The line's words after its state ("missed (should, assumed): "), up to what was drawn. */
function asked(line: BriefLine): string {
  const said = line.text.replace(/^[a-z]+ \([^)]*\):\s*/, '')
  const cut = said.search(/[,;] (?:not )?drawn\b/)
  return (cut < 0 ? said : said.slice(0, cut)).replace(/[.:]\s*$/, '').trim()
}

/** Each wish the brief marks assumed, once, in the brief's order. */
export function briefAssumptions(lines: readonly BriefLine[]): BriefAssumption[] {
  const seen = new Set<string>()
  const out: BriefAssumption[] = []
  for (const line of lines) {
    if (line.source !== 'assumed' || line.where === null || seen.has(line.where)) continue
    seen.add(line.where)
    const figure = line.where.startsWith('figures.') ? (line.where.slice('figures.'.length) as FigureName) : null
    const unit = line.unit === null || line.asked === null ? '' : ` ${line.unit}`
    // A figure's line names each door or room it measured; the wish is the figure, said once.
    const text = figure !== null && figure in FIGURES
      ? `${FIGURES[figure].what}: assumed ${line.asked ?? ''}${unit}`.trim()
      : `${asked(line)}${unit}`
    const quoted = /"([^"]+)"/.exec(text)?.[1]
    const subject = quoted ?? text.split(/:| assumed\b/)[0]!.trim()
    out.push({ text, subject, figures: line.asked === null ? [] : numbersIn(line.asked) })
  }
  return out
}

/**
 * The author's assumed lines, then each of the brief's not already said: a line of the author's
 * says one when it names its subject and every figure it asks for.
 */
export function coverAssumed(own: readonly string[], brief: readonly BriefAssumption[]): string[] {
  const said = own.map((line) => ({ words: plain(line), figures: new Set(numbersIn(line)) }))
  const left = brief.filter((wish) => !said.some((line) => line.words.includes(plain(wish.subject)) && wish.figures.every((figure) => line.figures.has(figure))))
  return [...own, ...left.map((wish) => wish.text)]
}
