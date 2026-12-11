/**
 * SHT-83: `pages/sheet-missing`: a mark in a part on a composed page (a section's, an
 * elevation's or a detail's) whose sheet names no page of the set. A mark's sheet is read from
 * the part's texts (`readMarkSheet`), a page's number from its own (`pagesRead.ts`). A mark
 * written at both of its heads, or the same sheet named twice in one part, is one finding. It
 * fails, naming the page, the part, the sheet and where it is written.
 */
import { joined, name } from '@ongrid/floorplan/messages'
import type { CiCheck } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, readMarkSheet, sheetKey, textPlace, type ComposedPage } from './pagesRead'

/** How many of the set's numbers a line lists before it counts the rest. */
const LISTED = 4

function missingSheets(page: ComposedPage, numbers: readonly string[]): CiFinding[] {
  const known = new Set(numbers.map(sheetKey))
  const seen = new Set<string>()
  const out: CiFinding[] = []
  for (const text of page.texts) {
    if (text.part === undefined) continue
    const sheet = readMarkSheet(text.text)
    if (sheet === null || known.has(sheetKey(sheet))) continue
    const part = page.parts[text.part]!
    const key = `${text.part}\u0000${sheetKey(sheet)}`
    if (seen.has(key)) continue
    seen.add(key)
    const listed = numbers.slice(0, LISTED).map((n) => name(n))
    out.push(finding({
      code: 'pages/sheet-missing',
      severity: 'fail',
      where: [pageWhere(page), part.part],
      about: pageLabel(page),
      found: words('ci.found.sheetMissing', { sheet: name(sheet), place: textPlace(text), part: name(part.part) }),
      fits: numbers.length === 0
        ? words('ci.fits.sheetNoNumbers')
        : numbers.length <= LISTED
          ? words('ci.fits.sheetOfSet', { sheets: joined(listed, 'join.comma', 'join.or') })
          : words('ci.fits.sheetOfSetMore', { sheets: joined(listed, 'join.comma', 'join.comma'), count: numbers.length - LISTED }),
      fix: fixOf('pages/sheet-missing'),
    }))
  }
  return out
}

export const pagesMarksCheck: CiCheck = {
  name: words('ci.check.pagesMarks'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    const numbers = [...new Set(composed.set.pages.flatMap((page) => (page.number === null ? [] : [page.number])))]
    return composed.set.pages.flatMap((page) => missingSheets(page, numbers))
  },
}
