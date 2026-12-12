/**
 * SHT-84: the tags a composed set draws against the tables it writes (`pagesTables.ts`), both ways:
 *
 * - `pages/tag-unscheduled`: a door's, window's or opening's tag a Grid part draws (a text of the
 *   part that is an opening's mark, as its anchors and the schedules give it: `D1`, `W3`) that no
 *   cell of any table on any page of the set writes. It fails, once for each tag, at the first
 *   place it is drawn.
 * - `pages/tag-undrawn`: a mark a table writes in a row's first cell, in the letters the plan's
 *   marks use, that no part of the set draws: neither a part's own text nor the page's own text
 *   in a part's box. A mark of an opening is held to it when the set has a plan part of the
 *   opening's floor; a mark that names no opening of the plan always is. A type's own name
 *   (`types`) is no tag. It fails, once for each mark, at the first cell that writes it.
 *
 * A cell holds a mark as one of its words, the words parted by spaces, commas, semicolons and
 * slashes; a range of marks of one letter, `D1–D4` or `W2-W5`, holds each mark from the first to
 * the last.
 */
import { joined, name } from '@ongrid/floorplan/messages'
import { markLetters, openingSchedule } from '../../quantities/schedule'
import type { CiCheck, CiContext } from '../context'
import type { CiComposed } from '../composed'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage, type ComposedPart, type ComposedText } from './pagesRead'
import { tableCells } from './pagesTables'

/** A tag's shape: the letters of its kind and its number, with a letter after it (`W01a`). */
const MARK = /^([A-Za-z]{1,3})(\d{1,4})([a-z]?)$/
/** The most marks a range is read as: past it, a range is no list of tags. */
const RANGE_MOST = 200

/** The marks a cell writes: each word that reads as a tag, each range opened up. */
export function cellMarks(text: string): string[] {
  const out: string[] = []
  const opened = text.replace(/\b([A-Za-z]{1,3})(\d{1,4})\s*[-–—]\s*\1(\d{1,4})\b/g, (whole, stem: string, from: string, to: string) => {
    const a = Number(from)
    const b = Number(to)
    if (!(b > a) || b - a > RANGE_MOST) return whole
    return Array.from({ length: b - a + 1 }, (_, i) => `${stem}${a + i}`).join(' ')
  })
  for (const word of opened.split(/[\s,;/]+/)) {
    const trimmed = word.replace(/^[([]+|[)\].:]+$/g, '')
    if (MARK.test(trimmed)) out.push(trimmed)
  }
  return out
}

interface Drawn {
  readonly page: ComposedPage
  readonly part: ComposedPart
  readonly text: ComposedText
}

const inBox = (text: ComposedText, part: ComposedPart): boolean => {
  if (part.box === null) return false
  const x = (text.box[0] + text.box[2]) / 2
  const y = (text.box[1] + text.box[3]) / 2
  return x >= part.box[0] && x <= part.box[2] && y >= part.box[1] && y <= part.box[3]
}

function tagFindings(context: CiContext, composed: CiComposed): CiFinding[] {
  const rows = openingSchedule(context.survey).rows
  const marks = new Map(rows.map((row) => [row.mark, row] as const))
  const letters = markLetters(context.plan)
  const stems = new Set([letters.door, letters.window, letters.opening, ...rows.map((row) => MARK.exec(row.mark)?.[1] ?? '')].filter((s) => s !== '').map((s) => s.toUpperCase()))
  const types = new Set([...(context.plan.types?.doors ?? []), ...(context.plan.types?.windows ?? [])].flatMap((type) => [type.id, type.name]))
  const cells = tableCells(composed.set.pages)
  const inTables = new Set(cells.flatMap(({ cell }) => cellMarks(cell.text)))
  const tableTexts = new Set(cells.map(({ cell }) => cell))

  // What the parts draw: a part's text that is an opening's mark; and the page's own text in a part's box, outside the tables, that reads as one.
  const byGrid = new Map<string, Drawn[]>()
  const drawnAt = new Set<string>()
  for (const page of composed.set.pages) {
    for (const text of page.texts) {
      const words = text.text.trim()
      if (text.part !== undefined) {
        if (!marks.has(words)) continue
        const at = byGrid.get(words) ?? []
        at.push({ page, part: page.parts[text.part]!, text })
        byGrid.set(words, at)
        drawnAt.add(words)
      } else if (!tableTexts.has(text) && MARK.test(words) && page.parts.some((part) => inBox(text, part))) {
        drawnAt.add(words)
      }
    }
  }

  const out: CiFinding[] = []
  const anyTable = inTables.size > 0
  for (const [tag, drawn] of byGrid) {
    if (inTables.has(tag)) continue
    const first = drawn[0]!
    const values = { tag: name(tag), place: textPlace(first.text), part: name(first.part.part), count: drawn.length - 1 }
    out.push(finding({
      code: 'pages/tag-unscheduled',
      severity: 'fail',
      where: [pageWhere(first.page), first.part.part, marks.get(tag)!.id],
      about: pageLabel(first.page),
      found: words(drawn.length === 1 ? 'ci.found.pagesTagUnscheduled' : 'ci.found.pagesTagUnscheduledMore', values),
      fits: words(anyTable ? 'ci.fits.pagesTagUnscheduled' : 'ci.fits.pagesTagNoTable', values),
      fix: fixOf('pages/tag-unscheduled'),
    }))
  }

  const planFloors = new Set(composed.set.pages.flatMap((page) => page.parts.filter((part) => part.kind === 'plan' && part.of !== null).map((part) => part.of!)))
  const seen = new Set<string>()
  for (const { page, cell, first } of cells) {
    if (!first) continue
    for (const tag of cellMarks(cell.text)) {
      const stem = MARK.exec(tag)![1]!.toUpperCase()
      if (seen.has(tag) || drawnAt.has(tag) || types.has(tag) || !stems.has(stem)) continue
      const row = marks.get(tag)
      if (row !== undefined && !planFloors.has(row.floor)) continue
      seen.add(tag)
      const values = { tag: name(tag), place: textPlace(cell), floor: row === undefined ? '' : context.floor(row.floor), part: row === undefined ? '' : context.opening(row.id) }
      out.push(finding({
        code: 'pages/tag-undrawn',
        severity: 'fail',
        where: row === undefined ? [pageWhere(page)] : [pageWhere(page), row.id],
        about: pageLabel(page),
        found: words(row === undefined ? 'ci.found.pagesTagNamesNone' : 'ci.found.pagesTagUndrawn', values),
        fits: row === undefined
          ? words('ci.fits.pagesTagNamesNone', { marks: joined([...marks.keys()].slice(0, 4).map((mark) => name(mark)), 'join.comma', 'join.or') })
          : words('ci.fits.pagesTagUndrawn', values),
        fix: fixOf('pages/tag-undrawn'),
      }))
    }
  }
  return out
}

export const pagesTagsCheck: CiCheck = {
  name: words('ci.check.pagesTags'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    return composed === null ? [] : tagFindings(context, composed)
  },
}

/** The marks the plan's openings carry, by mark, for the checks that read a table's rows. */
export function planMarks(context: CiContext): ReadonlyMap<string, { readonly id: string; readonly floor: string }> {
  return new Map(openingSchedule(context.survey).rows.map((row) => [row.mark, { id: row.id, floor: row.floor }] as const))
}

