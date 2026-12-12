/**
 * SHT-83: a set an agent composed and made into one PDF with `grid compose`, read for the checks
 * of `grid ci --composed` (`pages*.ts`) from the parts file beside the PDF (`<set>.parts.json`,
 * `sheet/compose/sidecar.ts`): its pages, each with the Grid parts placed on it, its texts and its
 * lines, all in page millimetres from the top-left corner, y down. Every `pages/*` check reads the
 * set through this module.
 *
 * - **A page's number** is a text of the page's own, outside every part, that reads as a sheet
 *   number (`A-101`, `A101`, `A1.01`, `S-2`, alone or after `Sheet` or `Drawing no.`); where a
 *   page has several, the one nearest its bottom-right corner, where a title block stands. Its
 *   **title** is the tallest other text of the page's own, the one nearest the
 *   number among texts of one height.
 * - **A mark's sheet** is a text inside a part that reads as a sheet number written with a hyphen
 *   or a point (`A-301`, `A3.01`, a detail's `3/A-501`), as `grid part` writes the sheet a section
 *   mark is given under its letter. A tag (`D1`, `W01a`) or a room's number never reads as one.
 * - **The texts near a part** are the page's own texts whose middle is inside the part's box, or
 *   under it, across its width and at most `CAPTION_REACH_MM` below it, the nearest part above
 *   taking each.
 * - **A written scale** is `1:50` (`1 : 50`, `Scale 1:50`) or an imperial one (`1/4" = 1'-0"`,
 *   `1" = 20'`); `at A3` (or `@ A3`) after it names the paper it is written for.
 *
 * It reads files only through the project, and changes nothing.
 */
import { name, said, type Value } from '@ongrid/floorplan/messages'
import { PathRefused, type Project } from '../../fs/projectFiles'
import { partsFileOf } from '../../sheet/compose/composeFolder'
import type { Box, PageParts, PlacedPart, PlacedText, Segment } from '../../sheet/compose/sidecar'
import { EVERY_PAPER, paperSize, type PaperName } from '../../sheet/drawingPapers'
import { PART_KINDS } from '../../sheet/parts/contract'
import { paperKey, readImperialScale, ScaleRefused } from '../../sheet/usPapers'
import { words } from '../finding'

/** The set was not made with `grid compose`, or its parts file cannot be read: one line, naming the file. */
export class ComposedRefused extends Error {
  override readonly name = 'ComposedRefused'
}

/** The largest parts file read: a set of 500 pages of many texts. */
export const PARTS_FILE_MAX_BYTES = 64 * 1024 * 1024

/** How far under a part's box a text is still that part's caption, in millimetres on the page. */
export const CAPTION_REACH_MM = 25

/** A Grid part as placed on a composed page, read. */
export interface ComposedPart extends PlacedPart {
  /** Its place in its page's `parts`, as a text's `part` names it. */
  readonly index: number
  /** Its kind and name, from `kind:name` (`plan:ground`); null where its id does not read so. */
  readonly kind: string | null
  readonly of: string | null
  /** Whether Grid can check it: a kind Grid draws, the plan it was drawn from and its scale. */
  readonly known: boolean
}

/** A text of a page, with where it stands. */
export interface ComposedText extends PlacedText {
  /** Its place in its page's texts. */
  readonly index: number
}

/** One page of the set, read. */
export interface ComposedPage {
  /** Its place in the set, from 1. */
  readonly page: number
  readonly file: string
  readonly width: number
  readonly height: number
  readonly parts: readonly ComposedPart[]
  readonly texts: readonly ComposedText[]
  readonly lines: readonly Segment[]
  /** Its number, as its own text gives it (`A-101`); null where none reads as one. */
  readonly number: string | null
  /** Its title, as its own text gives it; null where it has none but its number. */
  readonly title: string | null
}

export interface ComposedSet {
  /** The PDF and its parts file, as the project names them. */
  readonly pdf: string
  readonly partsFile: string
  readonly pages: readonly ComposedPage[]
}

/** The PDF a set is named by, and its parts file beside it. Throws `ComposedRefused`. */
export function composedFiles(composed: string): { readonly pdf: string; readonly partsFile: string } {
  if (!/\.pdf$/i.test(composed)) throw new ComposedRefused(words('ci.composed.notPdf', { file: name(composed) }))
  return { pdf: composed, partsFile: partsFileOf(composed) }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isBox = (value: unknown): value is Box => Array.isArray(value) && value.length === 4 && value.every(isNumber)

/** One page of the parts file, held to the shape `grid compose` writes; null where it is not. */
function pageOf(raw: unknown, at: number): PageParts | null {
  if (!isObject(raw) || !isNumber(raw['width']) || !isNumber(raw['height']) || typeof raw['file'] !== 'string') return null
  const parts = raw['parts']
  const texts = raw['texts']
  const lines = raw['lines']
  if (!Array.isArray(parts) || !Array.isArray(texts) || !Array.isArray(lines)) return null
  for (const part of parts) {
    if (!isObject(part) || typeof part['part'] !== 'string') return null
    if (!(part['plan'] === null || typeof part['plan'] === 'string')) return null
    if (!(part['scale'] === null || isNumber(part['scale'])) || !(part['placedScale'] === null || isNumber(part['placedScale']))) return null
    if (!(part['box'] === null || isBox(part['box']))) return null
    if (!Array.isArray(part['transform']) || part['transform'].length !== 6 || !part['transform'].every(isNumber)) return null
    // SHT-84: the root group's own map, where the part has one.
    if (part['drawing'] !== undefined && !(Array.isArray(part['drawing']) && part['drawing'].length === 6 && part['drawing'].every(isNumber))) return null
  }
  for (const text of texts) {
    if (!isObject(text) || typeof text['text'] !== 'string' || !isBox(text['box']) || !isNumber(text['size'])) return null
    if (text['part'] !== undefined && !(Number.isInteger(text['part']) && (text['part'] as number) >= 0 && (text['part'] as number) < parts.length)) return null
  }
  for (const line of lines) if (!isBox(line)) return null
  return { page: at, file: raw['file'], width: raw['width'], height: raw['height'], parts: parts as unknown as PlacedPart[], texts: texts as unknown as PlacedText[], lines: lines as unknown as Segment[] }
}

/** A part's kind and name, from its id: `plan:ground`. */
function partId(id: string): { readonly kind: string; readonly of: string } | null {
  const at = id.indexOf(':')
  if (at <= 0 || at === id.length - 1) return null
  return { kind: id.slice(0, at), of: id.slice(at + 1) }
}

/** A sheet number, alone or after a word that names it. */
const NUMBER_WORDS = /^(?:(?:sheet|drawing|dwg)(?:\s*(?:no\.?|number|#))?\s*[:.]?\s*)?([A-Z]{1,3}[-.]?\d{1,4}(?:\.\d{1,3})?)$/i
/** A mark's sheet: a hyphen or a point in it, and a detail's number before a slash. */
const MARK_SHEET = /^(?:\d{1,3}\s*\/\s*)?([A-Z]{1,3}(?:[-.]\d{1,4}(?:\.\d{1,3})?|\d{1,4}\.\d{1,3}))$/i

/** A sheet number as two pages compare it: in capitals, with no space. */
export const sheetKey = (text: string): string => text.toUpperCase().replace(/\s+/g, '')

/** The sheet number a page's own text reads as, or null. */
export function readSheetNumber(text: string): string | null {
  const found = NUMBER_WORDS.exec(text.trim())
  return found === null ? null : found[1]!.toUpperCase()
}

/** The sheet a mark's text names, or null where it names none. */
export function readMarkSheet(text: string): string | null {
  const found = MARK_SHEET.exec(text.trim())
  return found === null ? null : found[1]!.toUpperCase()
}

const middle = (box: Box): { readonly x: number; readonly y: number } => ({ x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 })

/** A page read: its parts named, its texts numbered, its number and title found. */
function pageRead(page: PageParts): ComposedPage {
  const kinds: readonly string[] = PART_KINDS
  const parts: ComposedPart[] = page.parts.map((part, index) => {
    const id = partId(part.part)
    return {
      ...part,
      index,
      kind: id?.kind ?? null,
      of: id?.of ?? null,
      known: id !== null && kinds.includes(id.kind) && part.plan !== null && part.scale !== null && part.placedScale !== null && part.box !== null,
    }
  })
  const texts: ComposedText[] = page.texts.map((text, index) => ({ ...text, index }))
  const own = texts.filter((text) => text.part === undefined)
  const corner = (text: ComposedText): number => Math.hypot(page.width - text.box[2], page.height - text.box[3])
  const numbered = own.filter((text) => readSheetNumber(text.text) !== null).sort((a, b) => corner(a) - corner(b) || a.index - b.index)
  const number = numbered[0] ?? null
  const near = (text: ComposedText): number => (number === null ? 0 : Math.hypot(middle(text.box).x - middle(number.box).x, middle(text.box).y - middle(number.box).y))
  const titled = own
    .filter((text) => text !== number && readSheetNumber(text.text) === null)
    .sort((a, b) => b.size - a.size || near(a) - near(b) || a.index - b.index)
  return { page: page.page, file: page.file, width: page.width, height: page.height, parts, texts, lines: page.lines, number: number === null ? null : readSheetNumber(number.text), title: titled[0]?.text ?? null }
}

/**
 * The set named by its PDF: its parts file read and every page held to the shape `grid compose`
 * writes. Throws `ComposedRefused` for a parts file that is not there or not one, naming it, and
 * the project's own refusal for a path outside it.
 */
export function readComposedSet(project: Project, composed: string): ComposedSet {
  const { pdf, partsFile } = composedFiles(composed)
  const shown = { pdf: name(project.relative(project.resolve(pdf))), parts: name(project.relative(project.resolve(partsFile))) }
  let text: string
  try {
    text = project.readText(partsFile, PARTS_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    const code = (error as { readonly code?: unknown } | null)?.code
    throw new ComposedRefused(words(code === 'ENOENT' ? 'ci.composed.missing' : 'ci.composed.unread', shown))
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ComposedRefused(words('ci.composed.notParts', shown))
  }
  if (!isObject(raw) || raw['units'] !== 'mm' || !Array.isArray(raw['pages'])) throw new ComposedRefused(words('ci.composed.notParts', shown))
  const pages = (raw['pages'] as unknown[]).map((page, i) => pageOf(page, i + 1))
  if (pages.some((page) => page === null)) throw new ComposedRefused(words('ci.composed.notParts', shown))
  return { pdf: project.relative(project.resolve(pdf)), partsFile: project.relative(project.resolve(partsFile)), pages: (pages as PageParts[]).map(pageRead) }
}

/** The set held in memory, as the parts file holds it: for the library and the tests. */
export function composedSetOf(parts: { readonly pages: readonly PageParts[] }, pdf = 'set.pdf'): ComposedSet {
  return { pdf, partsFile: partsFileOf(pdf), pages: parts.pages.map((page, i) => pageRead({ ...page, page: i + 1 })) }
}

/** The page's own texts near a part: in its box, or under it within `CAPTION_REACH_MM`, the nearest part above taking each. */
export function textsNear(page: ComposedPage, part: ComposedPart): ComposedText[] {
  const placed = page.parts.filter((p) => p.box !== null)
  const owner = (text: ComposedText): ComposedPart | null => {
    const m = middle(text.box)
    const inside = placed.filter((p) => m.x >= p.box![0] && m.x <= p.box![2] && m.y >= p.box![1] && m.y <= p.box![3])
    if (inside.length > 0) return inside.sort((a, b) => (a.box![2] - a.box![0]) * (a.box![3] - a.box![1]) - (b.box![2] - b.box![0]) * (b.box![3] - b.box![1]))[0]!
    const above = placed.filter((p) => m.x >= p.box![0] && m.x <= p.box![2] && text.box[1] >= p.box![3] && text.box[1] - p.box![3] <= CAPTION_REACH_MM)
    return above.sort((a, b) => b.box![3] - a.box![3])[0] ?? null
  }
  return page.texts.filter((text) => text.part === undefined && owner(text) === part)
}

/** A scale as written on a page: N in 1:N, and the paper it is written for, when the text names one. */
export interface WrittenScale {
  readonly scale: number
  readonly paper: PaperName | null
}

const METRIC = /(?:^|[^\d.,])1\s*:\s*(\d+(?:[.,]\d+)?)(?![\d.,]*\d)/
const IMPERIAL = /((?:\d+\s+)?\d+(?:\s*\/\s*\d+)?(?:\.\d+)?\s*(?:"|''|in\b|inch(?:es)?\b)\s*=\s*\d+(?:\.\d+)?\s*(?:'|ft\b|feet\b|foot\b)(?:\s*-?\s*\d+(?:\.\d+)?\s*(?:"|''|in\b))?)/i
const PAPER_AT = new RegExp(`(?:\\bat|@)\\s*(${EVERY_PAPER.map((paper) => paper.replace(/\s+/g, '[\\s_-]*')).sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z0-9])`, 'i')

/** The scale a text reads as, or null where it reads as none. */
export function readScale(text: string): WrittenScale | null {
  let scale: number | null = null
  const metric = METRIC.exec(text)
  if (metric !== null) scale = Number(metric[1]!.replace(',', '.'))
  if (scale === null) {
    const imperial = IMPERIAL.exec(text)
    if (imperial !== null) {
      try {
        scale = readImperialScale(imperial[1]!.replace(/''/g, '"'))
      } catch (error) {
        if (!(error instanceof ScaleRefused)) throw error
      }
    }
  }
  if (scale === null || !(scale > 0)) return null
  const at = PAPER_AT.exec(text)
  const paper = at === null ? null : EVERY_PAPER.find((one) => paperKey(one) === paperKey(at[1]!)) ?? null
  return { scale, paper }
}

/** The page's size against a paper's, by their long sides: how much larger the page prints than the paper. */
export function pageOverPaper(page: Pick<ComposedPage, 'width' | 'height'>, paper: PaperName): number {
  const size = paperSize(paper)
  return Math.max(page.width, page.height) / Math.max(size.width, size.height)
}

/** A page as a line names it: by its number when it has one, and its file. */
export function pageLabel(page: ComposedPage): Value {
  return page.number === null
    ? said('ci.thing.page', { page: page.page, file: name(page.file) })
    : said('ci.thing.pageNumbered', { page: page.page, number: page.number, file: name(page.file) })
}

/** A page as a finding's `where` holds it. */
export const pageWhere = (page: ComposedPage): string => `page:${page.page}`

/** A place on a page, in millimetres to a tenth: `(120.0, 250.0) mm`. */
export function pagePlace(at: { readonly x: number; readonly y: number }): string {
  return words('ci.pagePlace', { x: at.x.toFixed(1), y: at.y.toFixed(1) })
}

/** Where a text stands, as a line names it: its middle. */
export const textPlace = (text: PlacedText): string => pagePlace(middle(text.box))
