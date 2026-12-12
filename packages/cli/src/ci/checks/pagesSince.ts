/**
 * SHT-98: a composed set against the same set before a change (`grid ci --composed <after.pdf>
 * --since-set <before.pdf>`, `grid_ci` with `composed` and `since_set`), both read from their
 * parts files (`pagesRead.ts`) and compared page by page (`sinceCompare.ts`). Each warns: a change
 * may need it, so each names what changed and leaves it to the person.
 *
 * - `pages/renumbered`: a page whose number or title changed, a page that came or went, or the
 *   drawings of some pages now on others, where no drawing came or went that needs it; one line
 *   for each, with the pages after it that moved. Where a drawing that came or went needs it, it
 *   is named only when the pages after it moved, with the drawing as the reason.
 * - `pages/rescaled`: a part that prints at another scale than before, by its id, one line each.
 * - `pages/revision-missing`: a page whose parts were drawn again from a plan that draws them
 *   otherwise, or whose own words changed, and whose revision reads as it did before; or which
 *   carries no mark of its revision by what changed, where the set's other changed pages do.
 *
 * **A page's revision** is what its own texts (outside its parts) write of it: a revision written
 * after its word (`Rev B`, `Revision: C`, `REV P2`, `Rev. 03`) and every date (`2026-12-12`,
 * `12.12.2026`, `12/12/2026`, `12 Dec 2026`). It reads as before where every one of them is as it
 * was. **Its letter** is the last revision written after its word. **A mark** of it is a text of
 * the page's own that is the letter alone or in a triangle (`B`, `△B`), as a revision cloud is
 * lettered, in the box of a part drawn again or within `pagesCaptionReach` of it, or within that
 * reach of a text that changed.
 */
import { limit } from '@ongrid/floorplan/geometry'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { imperialScaleText } from '../../sheet/usPapers'
import type { Box } from '../../sheet/compose/sidecar'
import type { CiCheck, CiContext, CiSinceComposed } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { pageLabel, pageWhere, sheetKey, type ComposedPage, type ComposedPart, type ComposedSet, type ComposedText } from './pagesRead'
import { compareSets, rescaled, type DrawingSeen, type SetsCompared, type SheetSeen, type SinceEvent } from './sinceCompare'

/** A page as the comparison reads it, with the page and its parts beside. */
export interface PageSeen extends SheetSeen {
  readonly page: ComposedPage
  /** The part each drawing is, by the drawing. */
  readonly parts: ReadonlyMap<DrawingSeen, ComposedPart>
  /** Whether it is of the set before. */
  readonly before: boolean
}

function pageSeen(page: ComposedPage, before: boolean): PageSeen {
  const parts = new Map<DrawingSeen, ComposedPart>()
  for (const part of page.parts) {
    if (part.kind === null || part.of === null) continue
    parts.set({ id: part.part, scale: part.placedScale }, part)
  }
  return { at: page.page, number: page.number, title: page.title, drawings: [...parts.keys()], page, parts, before }
}

const kept = new WeakMap<CiSinceComposed, { readonly compared: SetsCompared<PageSeen>; readonly after: ComposedSet }>()

/** The composed set compared with the set before, once for a check. */
export function composedSince(context: CiContext): SetsCompared<PageSeen> | null {
  const since = context.set.since?.composed
  const after = context.set.composed?.set
  if (since === undefined || after === undefined) return null
  const known = kept.get(since)
  if (known !== undefined && known.after === after) return known.compared
  const compared = compareSets(since.set.pages.map((p) => pageSeen(p, true)), after.pages.map((p) => pageSeen(p, false)))
  kept.set(since, { compared, after })
  return compared
}

/** A page as a list names it: its number, else its place. */
export function pageNamed(page: ComposedPage): string {
  return page.number ?? words('ci.since.pageUnnumbered', { page: page.page })
}

/** Some pages, by number, joined. */
const pagesSaid = (pages: readonly PageSeen[]): Value => joined(pages.map((p) => name(pageNamed(p.page))), 'join.comma', 'join.and')

/** How many moved sheets a line lists before it counts the rest. */
const MOVED_LISTED = 3

/** The sheets after a change that moved: the first few, `A-302 → A-304`, and how many more. */
export function movedSaid(moved: readonly { readonly from: string; readonly to: string }[]): Value {
  const shown = moved.slice(0, MOVED_LISTED).map((m) => said('ci.since.move', { from: name(m.from), to: name(m.to) }))
  return moved.length <= MOVED_LISTED ? joined(shown, 'join.comma', 'join.and') : said('ci.since.moveMore', { moves: joined(shown, 'join.comma', 'join.comma'), count: moved.length - MOVED_LISTED })
}

/** What a change to the sheets was, in words, with its reason and the sheets after it that moved. */
export function eventFound<S extends SheetSeen>(
  event: SinceEvent<S>,
  named: (sheets: readonly S[]) => Value,
  number: (sheet: S) => string
): string {
  const { before, after } = event.group
  const was = before[0]
  const is = after[0]
  const what: Value =
    event.kind === 'came'
      ? said(after.length === 1 ? 'ci.since.came' : 'ci.since.cameMany', { after: named(after) })
      : event.kind === 'went'
        ? said(before.length === 1 ? 'ci.since.went' : 'ci.since.wentMany', { before: named(before) })
        : event.kind === 'regrouped'
          ? said('ci.since.regrouped', { before: named(before), after: named(after) })
          : event.kind === 'retitled'
            ? said('ci.since.retitled', { before: named(before), title: name(is!.title ?? ''), was: name(was!.title ?? '') })
            : said('ci.since.renumbered', { before: named(before), number: name(number(is!)) })
  const reason: Value = event.needs.length === 0 ? said('ci.since.noNeed') : said('ci.since.need', { drawings: joined(event.needs.map((id) => name(id)), 'join.comma', 'join.and') })
  if (event.moved.length === 0) return words('ci.found.since', { what, reason })
  const moves = movedSaid(event.moved.map((m) => ({ from: number(m.before), to: number(m.after) })))
  return words('ci.found.sinceMoved', { what, reason, count: event.moved.length, moves })
}

/** The page a line about a change is about: the first after it, else the first before. */
const aboutPage = (event: SinceEvent<PageSeen>): PageSeen => event.group.after[0] ?? event.group.before[0]!

/** Where a finding about pages of both sets stands: each page after as `page:N`, each before as `before:page:N`. */
export const sinceWhere = (pages: readonly PageSeen[]): string[] => pages.map((p) => (p.before ? `before:${pageWhere(p.page)}` : pageWhere(p.page)))

function renumberedFindings(compared: SetsCompared<PageSeen>): CiFinding[] {
  return compared.events.filter((e) => e.named).map((event) => {
    const about = aboutPage(event)
    return finding({
      code: 'pages/renumbered',
      severity: 'warn',
      where: [...sinceWhere(event.group.after), ...sinceWhere(event.group.before), ...sinceWhere(event.moved.map((m) => m.after))],
      about: about.before ? said('ci.since.pageBefore', { page: pageLabel(about.page) }) : pageLabel(about.page),
      found: eventFound(event, pagesSaid, (p) => pageNamed(p.page)),
      fits: words(event.needs.length === 0 ? 'ci.fits.sinceKeep' : 'ci.fits.sinceInsert'),
      fix: fixOf('pages/renumbered'),
    })
  })
}

/** A scale as a line gives it: `1:50`, or the imperial one in a plan in feet. */
export function scaleSaid(scale: number, feet: boolean): string {
  const shown = String(Math.round(scale * 100) / 100)
  return (feet ? imperialScaleText(Math.round(scale)) : null) ?? `1:${shown}`
}

function rescaledFindings(context: CiContext, compared: SetsCompared<PageSeen>): CiFinding[] {
  const feet = context.display.length === 'ft-in'
  return rescaled(compared).map((pair) => finding({
    code: 'pages/rescaled',
    severity: 'warn',
    where: [pageWhere(pair.after.sheet.page), `before:${pageWhere(pair.before.sheet.page)}`, pair.id],
    about: pageLabel(pair.after.sheet.page),
    found: words('ci.found.sinceRescaled', {
      part: name(pair.id),
      was: scaleSaid(pair.before.drawing.scale!, feet),
      now: scaleSaid(pair.after.drawing.scale!, feet),
      before: name(pageNamed(pair.before.sheet.page)),
    }),
    fits: words('ci.fits.sinceRescaled', { was: scaleSaid(pair.before.drawing.scale!, feet) }),
    fix: fixOf('pages/rescaled'),
  }))
}

// ---------------------------------------------------------------------------------------------
// A page's revision

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december'
/** A revision after its word: `Rev B`, `Revision: C`, `REV P2`, `Rev. 03`. The word in any case, the revision in capitals or figures. */
const REVISION = /(?:^|[^A-Za-z])(?:[Rr]ev(?:ision)?|REV(?:ISION)?)\.?\s*[:#]?\s*([A-Z]{1,2}\d{0,2}|\d{1,3})(?![A-Za-z0-9])/g
/** A date: `2026-12-12`, `12.12.2026`, `12/12/26`, `12 Dec 2026`, `Dec 12, 2026`. */
const DATE = new RegExp(`(?<![\\d])(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}|\\d{1,2}\\s+(?:${MONTHS})\\.?\\s+\\d{4}|(?:${MONTHS})\\.?\\s+\\d{1,2},?\\s+\\d{4})(?![\\d])`, 'gi')
/** A revision's mark: its letter alone, or in a triangle. */
const MARK = /^[△▲Δ∆▵⚠]?\s*([A-Z]{1,2}\d{0,2}|\d{1,3})$/

/** The revisions and dates a text writes, in the order written. */
export function readRevisions(text: string): { readonly revisions: string[]; readonly dates: string[] } {
  const revisions = [...text.matchAll(REVISION)].map((m) => m[1]!)
  const dates = [...text.matchAll(DATE)].map((m) => m[0].replace(/\s+/g, ' ').toLowerCase())
  return { revisions, dates }
}

/** A page's revision, as its own texts write it. */
export interface PageRevision {
  /** Every revision written after its word, and every date, as the page writes them. */
  readonly written: readonly string[]
  /** Its letter: the last revision written after its word; null where none is. */
  readonly letter: string | null
  /** The texts that write it. */
  readonly texts: ReadonlySet<ComposedText>
}

export function pageRevision(page: ComposedPage): PageRevision {
  const written: string[] = []
  const texts = new Set<ComposedText>()
  let letter: string | null = null
  for (const text of page.texts) {
    if (text.part !== undefined) continue
    const read = readRevisions(text.text)
    if (read.revisions.length === 0 && read.dates.length === 0) continue
    texts.add(text)
    written.push(...read.revisions.map((r) => `rev ${r}`), ...read.dates)
    if (read.revisions.length > 0) letter = read.revisions[read.revisions.length - 1]!
  }
  return { written, letter, texts }
}

const revisionKey = (revision: PageRevision): string => [...revision.written].sort().join('\u0000')

/** The page's own texts, less its number, its revision and the marks of a revision. */
function ownWords(page: ComposedPage, revision: PageRevision): ComposedText[] {
  return page.texts.filter((text) => {
    if (text.part !== undefined || revision.texts.has(text)) return false
    if (page.number !== null && sheetKey(text.text.trim()) === sheetKey(page.number)) return false
    if (/^(?:(?:sheet|drawing|dwg)(?:\s*(?:no\.?|number|#))?\s*[:.]?\s*)/i.test(text.text.trim()) && page.number !== null && sheetKey(text.text).endsWith(sheetKey(page.number))) return false
    return !MARK.test(text.text.trim())
  })
}

const grown = (box: Box, by: number): Box => [box[0] - by, box[1] - by, box[2] + by, box[3] + by]
const middleIn = (text: ComposedText, box: Box): boolean => {
  const x = (text.box[0] + text.box[2]) / 2
  const y = (text.box[1] + text.box[3]) / 2
  return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]
}

/** What changed on a page of the set after, against the pages it was before. */
interface PageChange {
  readonly page: PageSeen
  /** The pages it was before. */
  readonly was: readonly PageSeen[]
  /** Its parts drawn again, or new on it. */
  readonly parts: readonly ComposedPart[]
  /** Its own words that are new. */
  readonly texts: readonly ComposedText[]
}

/** Each page of the set after that changed and was in the set before, in its order. */
export function pagesChanged(context: CiContext, compared: SetsCompared<PageSeen>): PageChange[] {
  const alike = context.set.since?.composed?.alike ?? ((b: ComposedPart, a: ComposedPart): boolean => b.plan === a.plan)
  const out: PageChange[] = []
  for (const group of compared.groups) {
    if (group.before.length === 0) continue
    const wordsBefore = new Map<string, number>()
    for (const was of group.before) for (const text of ownWords(was.page, pageRevision(was.page))) wordsBefore.set(text.text.trim(), (wordsBefore.get(text.text.trim()) ?? 0) + 1)
    for (const page of group.after) {
      const parts: ComposedPart[] = []
      for (const [drawing, part] of page.parts) {
        const pair = compared.pairs.find((p) => p.after.drawing === drawing)
        if (pair === undefined) {
          parts.push(part)
          continue
        }
        const before = pair.before.sheet.parts.get(pair.before.drawing)!
        if (!alike(before, part)) parts.push(part)
      }
      const left = new Map(wordsBefore)
      const texts: ComposedText[] = []
      for (const text of ownWords(page.page, pageRevision(page.page))) {
        const key = text.text.trim()
        const n = left.get(key) ?? 0
        if (n > 0) left.set(key, n - 1)
        else texts.push(text)
      }
      if (parts.length > 0 || texts.length > 0) out.push({ page, was: group.before, parts, texts })
    }
  }
  return out.sort((a, b) => a.page.at - b.page.at)
}

/** Whether a page marks its revision by what changed on it. */
function marked(change: PageChange, letter: string): boolean {
  const reach = limit('pagesCaptionReach')
  const near = [...change.parts.filter((p) => p.box !== null).map((p) => grown(p.box!, reach)), ...change.texts.map((t) => grown(t.box, reach))]
  return change.page.page.texts.some((text) => {
    if (text.part !== undefined) return false
    const read = MARK.exec(text.text.trim())
    return read !== null && read[1] === letter && near.some((box) => middleIn(text, box))
  })
}

/** What changed on a page, in words: its parts drawn again and its words. */
function changeSaid(change: PageChange): Value {
  const parts = [...new Set(change.parts.map((p) => p.part))]
  const texts = [...new Set(change.texts.map((t) => t.text.trim()))]
  const partsSaid = joined(parts.map((p) => name(p)), 'join.comma', 'join.and')
  const textsSaid = texts.length <= 2 ? joined(texts.map((t) => name(t)), 'join.comma', 'join.and') : said('ci.since.textsMore', { texts: joined(texts.slice(0, 2).map((t) => name(t)), 'join.comma', 'join.comma'), count: texts.length - 2 })
  if (parts.length > 0 && texts.length > 0) return said('ci.since.changedBoth', { parts: partsSaid, texts: textsSaid })
  return parts.length > 0 ? said('ci.since.changedParts', { parts: partsSaid }) : said('ci.since.changedTexts', { texts: textsSaid })
}

function revisionFindings(context: CiContext, compared: SetsCompared<PageSeen>): CiFinding[] {
  const changes = pagesChanged(context, compared)
  const out: CiFinding[] = []
  const moved: PageChange[] = []
  for (const change of changes) {
    const now = pageRevision(change.page.page)
    const before = change.was.map((p) => revisionKey(pageRevision(p.page)))
    if (!before.includes(revisionKey(now))) {
      moved.push(change)
      continue
    }
    out.push(finding({
      code: 'pages/revision-missing',
      severity: 'warn',
      where: [pageWhere(change.page.page), ...sinceWhere(change.was), ...new Set(change.parts.map((p) => p.part))],
      about: pageLabel(change.page.page),
      found: words(now.written.length === 0 ? 'ci.found.sinceRevisionNone' : 'ci.found.sinceRevisionSame', {
        change: changeSaid(change),
        revision: joined([...new Set(now.written)].map((w) => name(w.replace(/^rev /, 'Rev '))), 'join.comma', 'join.and'),
      }),
      fits: words('ci.fits.sinceRevision'),
      fix: fixOf('pages/revision-missing'),
    }))
  }
  // A mark by what changed, where the set's other changed pages carry theirs.
  const lettered = moved.filter((change) => pageRevision(change.page.page).letter !== null)
  const marks = new Map(lettered.map((change) => [change, marked(change, pageRevision(change.page.page).letter!)]))
  const markedPages = lettered.filter((change) => marks.get(change) === true)
  if (markedPages.length > 0) {
    for (const change of lettered) {
      if (marks.get(change) === true) continue
      const letter = pageRevision(change.page.page).letter!
      out.push(finding({
        code: 'pages/revision-missing',
        severity: 'warn',
        where: [pageWhere(change.page.page), ...sinceWhere(change.was), ...new Set(change.parts.map((p) => p.part))],
        about: pageLabel(change.page.page),
        found: words('ci.found.sinceUnmarked', { change: changeSaid(change), letter: name(letter), others: joined(markedPages.map((c) => name(pageNamed(c.page.page))), 'join.comma', 'join.and') }),
        fits: words('ci.fits.sinceUnmarked', { letter: name(letter) }),
        fix: fixOf('pages/revision-missing'),
      }))
    }
  }
  return out.sort((a, b) => Number(a.where[0]!.slice('page:'.length)) - Number(b.where[0]!.slice('page:'.length)))
}

/** How many pages of the set after changed, came and went, against the set before. */
export interface SinceCounts {
  readonly changed: number
  readonly came: number
  readonly went: number
}

/** The counts the answer's line gives: a page changed where its parts, its words, its number, its title or a scale on it did. */
export function composedSinceCounts(context: CiContext): SinceCounts | null {
  const compared = composedSince(context)
  if (compared === null) return null
  const changed = new Set(pagesChanged(context, compared).map((c) => c.page))
  for (const group of compared.groups) {
    if (group.before.length === 0) continue
    if (group.before.length !== 1 || group.after.length !== 1) for (const page of group.after) changed.add(page)
    else if (sheetKey(group.before[0]!.number ?? '') !== sheetKey(group.after[0]!.number ?? '') || (group.before[0]!.title ?? '') !== (group.after[0]!.title ?? '')) changed.add(group.after[0]!)
  }
  for (const pair of rescaled(compared)) changed.add(pair.after.sheet)
  return { changed: changed.size, came: compared.sheetsCame, went: compared.sheetsWent }
}

export const pagesSinceCheck: CiCheck = {
  name: words('ci.check.pagesSince'),
  composed: true,
  since: 'composed',
  warnsOnly: true,
  run(context) {
    const compared = composedSince(context)
    if (compared === null) return []
    return [...renumberedFindings(compared), ...rescaledFindings(context, compared), ...revisionFindings(context, compared)]
  },
}
