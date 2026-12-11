/**
 * SHT-83: a composed set's text clear of its lines and large enough to read, by the rules
 * `sheet/text-over-line` and `sheet/text-small` hold Grid's own sheets to (`sheetText.ts`), on
 * what the parts file holds of each page: every text with its ink box and size, and every line
 * stroked outside the parts.
 *
 * - `pages/text-over-line`: a text a line or a text drawn before it reaches into by more than
 *   `sheetTextTouch` (`textsOver`, the sheets' own reading). A line counts along its middle: the
 *   parts file keeps no pen widths, no white shapes and no lines inside the parts. Each finding
 *   names the page, the text and where it stands, what it is over, and the shortest move up,
 *   down, left or right, in tenths of a millimetre, that clears its box of every line and text on
 *   the page and keeps it on the paper.
 * - `pages/text-small`: a text printed less than the least height, the firm's when its
 *   `firm-standards.json` states `sheets.smallestText`, else Grid's (`sheetTextLeast`). A page's
 *   texts of one height are one finding.
 *
 * Both warn: they are the page's layout, not a contradiction of the plan.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import type { PrintedPage, PrintedText, Point } from '../../sheet/set/printed'
import type { Box } from '../../sheet/compose/sidecar'
import type { CiCheck } from '../context'
import type { ComposedLeast } from '../composed'
import { finding, fixOf, words, type CiFinding, type CiSeverity } from '../finding'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage, type ComposedText } from './pagesRead'
import { paperMm, textsSaid } from './sheetCommon'
import { textsOver, type Over } from './sheetText'

/** How a composed page's text over a line and its text too small are told: its layout. */
export const PAGES_LAYOUT_SEVERITY: CiSeverity = 'warn'

const TOUCH = tolerance('sheetTextTouch')
const NOISE = tolerance('noLength')
/** A move is given in tenths of a millimetre. */
const TENTH = 0.1

const corners = (box: Box): [Point, Point, Point, Point] => [
  { x: box[0], y: box[3] }, { x: box[2], y: box[3] }, { x: box[2], y: box[1] }, { x: box[0], y: box[1] },
]

/** A composed page as the sheets' reading takes it: its texts in the order they are drawn, its lines outside the parts. */
export function printedOf(page: ComposedPage): PrintedPage {
  const texts: PrintedText[] = page.texts.map((text) => ({ text: text.text, box: corners(text.box), height: text.size, order: text.index, parts: text.part === undefined ? [] : ['grid-part'], clip: null }))
  const lines = page.lines.map((line, i) => ({ a: { x: line[0], y: line[1] }, b: { x: line[2], y: line[3] }, width: 0, order: page.texts.length + i, parts: [], clip: null }))
  return { texts, lines, fills: [], covers: [] }
}

/** What a text is over, in words: the texts by their words, then how many lines. */
function overSaid(over: Over): Value {
  const parts: Value[] = over.texts.slice(0, 2).map((other) => said('ci.over.text', { text: name(other.text) }))
  if (over.texts.length > 2) parts.push(said('ci.over.texts', { count: over.texts.length - 2 }))
  if (over.lines.length > 0) parts.push(over.lines.length === 1 ? said('ci.over.aLine') : said('ci.over.line', { count: over.lines.length }))
  return parts.length === 1 ? parts[0]! : joined(parts, 'join.comma', 'join.and')
}

type Way = 'up' | 'down' | 'left' | 'right'

/** How far two spans reach into each other: the less of the two ways they would part. */
const into = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1 - b0, b1 - a0)

/**
 * The shortest move straight up, down, left or right, in whole tenths of a millimetre, that clears
 * a text's box of every line and every other text on its page by more than the touch, and keeps
 * it on the paper; null when none does.
 */
export function clearMove(page: ComposedPage, text: ComposedText): { readonly way: Way; readonly by: number } | null {
  const others: Box[] = [
    ...page.lines.map((l): Box => [Math.min(l[0], l[2]), Math.min(l[1], l[3]), Math.max(l[0], l[2]), Math.max(l[1], l[3])]),
    ...page.texts.filter((t) => t !== text && !(t.text === text.text && t.box.every((v, i) => Math.abs(v - text.box[i]!) <= TOUCH))).map((t) => t.box),
  ]
  const [x0, y0, x1, y1] = text.box
  const clearAt = (dx: number, dy: number): boolean =>
    x0 + dx >= 0 && x1 + dx <= page.width && y0 + dy >= 0 && y1 + dy <= page.height &&
    others.every((o) => into(x0 + dx, x1 + dx, o[0], o[2]) <= TOUCH + NOISE || into(y0 + dy, y1 + dy, o[1], o[3]) <= TOUCH + NOISE)
  const ways: readonly (readonly [Way, number, number])[] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]
  let best: { way: Way; by: number } | null = null
  for (const [way, ux, uy] of ways) {
    // Where the box's leading side passes each other box's far side: the moves worth trying, in tenths.
    const tried = new Set<number>([1])
    for (const o of others) {
      const reach = uy < 0 ? y1 - o[1] : uy > 0 ? o[3] - y0 : ux < 0 ? x1 - o[0] : o[2] - x0
      if (reach - TOUCH > 0) tried.add(Math.ceil((reach - TOUCH) / TENTH - NOISE))
    }
    for (const tenths of [...tried].sort((a, b) => a - b)) {
      const by = tenths * TENTH
      if (best !== null && by >= best.by - NOISE) break
      if (clearAt(ux * by, uy * by)) {
        best = { way, by }
        break
      }
    }
  }
  return best
}

function overLines(page: ComposedPage): CiFinding[] {
  return textsOver(printedOf(page)).map(({ text, over }) => {
    const own = page.texts[text.order]!
    const move = clearMove(page, own)
    return finding({
      code: 'pages/text-over-line',
      severity: PAGES_LAYOUT_SEVERITY,
      where: [pageWhere(page)],
      about: pageLabel(page),
      found: words('ci.found.pagesTextOver', { text: name(own.text), place: textPlace(own), over: overSaid(over) }),
      fits: move === null ? words('ci.fits.pagesTextNoRoom') : words('ci.fits.textMove', { by: paperMm(move.by), way: said(`ci.way.${move.way}`) }),
      fix: fixOf('pages/text-over-line'),
    })
  })
}

function tooSmall(page: ComposedPage, least: ComposedLeast): CiFinding[] {
  const byHeight = new Map<string, { height: number; texts: ComposedText[] }>()
  for (const text of page.texts) {
    // Half a hundredth under is the rounding of a size worked out through a part's placing.
    if (text.size >= least.mm - 0.005) continue
    const key = JSON.stringify(paperMm(text.size, least.mm))
    const kept = byHeight.get(key)
    if (kept === undefined) byHeight.set(key, { height: text.size, texts: [text] })
    else kept.texts.push(text)
  }
  return [...byHeight.values()].map(({ height, texts }) => finding({
    code: 'pages/text-small',
    severity: PAGES_LAYOUT_SEVERITY,
    where: [pageWhere(page)],
    about: pageLabel(page),
    found: words('ci.found.pagesTextSmall', { texts: textsSaid(texts.map((t) => t.text)), place: textPlace(texts[0]!), height: paperMm(height, least.mm), least: paperMm(least.mm) }),
    fits: least.firm === null ? words('ci.fits.textSmall', { least: paperMm(least.mm) }) : words('ci.fits.pagesTextSmallFirm', { least: paperMm(least.mm), file: name(least.firm) }),
    fix: fixOf('pages/text-small', { least: paperMm(least.mm) }),
  }))
}

export const pagesTextCheck: CiCheck = {
  name: words('ci.check.pagesText'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    return composed.set.pages.flatMap((page) => [...overLines(page), ...tooSmall(page, composed.least)])
  },
}
