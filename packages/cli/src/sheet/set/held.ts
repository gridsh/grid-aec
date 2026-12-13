/**
 * SHT-100: the sheets of the last issue, as the set after it keeps them. Once a set is issued its
 * sheet numbers hold: each drawing stays on the number it had at the last issue, at the scale it
 * had, and only what is new since takes a number of its own (`numbering.ts`, `keptNumbers`).
 *
 * A sheet is known by what it holds, as `grid ci` reads Grid's own sheets: each drawing by its id
 * (`plans:<floor>` for a floor's plan, the view a side drawing names, `elevation:<side>` or
 * `section:<letter>`, else its family and title; `detail:<wall>/<meets>:<kind>`;
 * `viewport:<id>`), and a sheet with no drawing (a cover, a schedule) by its family and title. A
 * drawing on more sheets than one (a floor split over pages, a schedule that goes on) is each
 * time its id again, then `#2`, `#3`.
 *
 * Pure: pages in, the sheets held out.
 */
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { SetTemplate } from '@ongrid/floorplan/types/sheet'
import type { SetPage } from './page'

/** One sheet of the last issue: its number, family and title, and what it holds, by key. */
export interface HeldSheet {
  readonly number: string
  readonly family: string
  readonly title: string
  /** Its keys: the ids of its drawings, else its family and title, each with its `#n` on its second sheet on. */
  readonly keys: readonly string[]
  /** N in 1:N of what it prints at a true scale; null for a sheet drawn to no scale. */
  readonly ratio: number | null
}

/** The sheets of the last issue, in the set's order, and the template they were numbered by. */
export interface HeldSet {
  readonly template: SetTemplate
  readonly sheets: readonly HeldSheet[]
}

/** A sheet withdrawn since the last issue: its number and title, kept unused, and the number of the sheet it follows in the index. */
export interface WithdrawnSheet {
  readonly number: string
  readonly title: string
  /** The number of the sheet now in the set it follows; null when it comes before them all. */
  readonly after: string | null
}

/** The words of a node: every text under it, in order. */
function wordsOf(node: SvgChild): string {
  return typeof node === 'string' ? node : node.children.map(wordsOf).join('')
}

/** The drawings a page holds, by id, in the order it holds them; the same ids `grid ci` reads Grid's own sheets by. */
export function pageDrawingIds(page: Pick<SetPage, 'family' | 'floor' | 'nodes'>): string[] {
  const out: string[] = []
  if (page.floor !== undefined) out.push(`${page.family}:${page.floor}`)
  const walk = (nodes: readonly SvgChild[]): void => {
    nodes.forEach((node, i) => {
      if (typeof node === 'string') return
      const part = node.attrs['data-part']
      if (part === 'side-drawing') {
        const view = node.attrs['data-view']
        if (typeof view === 'string') {
          out.push(view)
          return
        }
        const title = nodes.slice(i + 1).find((n): n is SvgNode => typeof n !== 'string' && n.attrs['data-part'] === 'view-title')
        out.push(`${page.family}:${title === undefined ? out.length + 1 : wordsOf(title).trim()}`)
        return
      }
      if (part === 'detail') {
        const meets = node.attrs['data-meets']
        out.push(`detail:${String(node.attrs['data-wall'])}${meets === undefined ? '' : `/${String(meets)}`}:${String(node.attrs['data-kind'])}`)
        return
      }
      if (part === 'viewport') {
        out.push(`viewport:${String(node.attrs['data-viewport'])}`)
        return
      }
      walk(node.children)
    })
  }
  walk(page.nodes)
  return out
}

/**
 * Each page's keys, in the set's order: its drawings' ids, else its family and title (its family
 * alone for a family in `untitled`, the index made last); an id met again on a later page with
 * `#2`, `#3`.
 */
export function pageKeys(pages: readonly Pick<SetPage, 'family' | 'title' | 'floor' | 'nodes'>[], untitled: ReadonlySet<string> = new Set()): string[][] {
  const seen = new Map<string, number>()
  return pages.map((page) => {
    const ids = pageDrawingIds(page)
    const raw = ids.length === 0 ? [untitled.has(page.family) ? page.family : `${page.family}|${page.title}`] : [...new Set(ids)]
    return raw.map((id) => {
      const count = (seen.get(id) ?? 0) + 1
      seen.set(id, count)
      return count === 1 ? id : `${id}#${count}`
    })
  })
}

/** The sheets of a set as the next set keeps them. */
export function heldOf(pages: readonly SetPage[], template: SetTemplate, untitled: ReadonlySet<string> = new Set()): HeldSet {
  const keys = pageKeys(pages, untitled)
  return {
    template,
    sheets: pages.map((page, i) => ({ number: page.number, family: page.family, title: page.title, keys: keys[i]!, ratio: page.ratio ?? null })),
  }
}

/** The one scale every sheet of the family held printed at, as N in 1:N; none when it held none, or several. */
export function heldScale(held: HeldSet | null | undefined, family: string): number | undefined {
  const ratios = new Set((held?.sheets ?? []).filter((sheet) => sheet.family === family).map((sheet) => sheet.ratio))
  if (ratios.size !== 1) return undefined
  const [ratio] = [...ratios]
  return ratio ?? undefined
}

/** The number of the first sheet that held the drawing, by its id; none for a drawing new since. */
export function heldSheetOf(held: HeldSet | null | undefined, id: string): string | undefined {
  return held?.sheets.find((sheet) => sheet.keys.includes(id))?.number
}

/**
 * The drawings of a family in runs, by the sheet each was on at the last issue: the drawings in
 * order, each run those next to each other that one sheet held, or that are new since. Null when
 * nothing is held for them, and the family lays out afresh.
 */
export function heldRuns(held: HeldSet | null | undefined, ids: readonly string[]): number[][] | null {
  if (held === null || held === undefined) return null
  const sheets = ids.map((id) => heldSheetOf(held, id) ?? null)
  if (sheets.every((sheet) => sheet === null)) return null
  const runs: number[][] = []
  sheets.forEach((sheet, i) => {
    const last = runs[runs.length - 1]
    if (last !== undefined && sheets[last[0]!] === sheet) last.push(i)
    else runs.push([i])
  })
  return runs
}
