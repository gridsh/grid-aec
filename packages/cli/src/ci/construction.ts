/**
 * QAR-24: the construction set `grid ci` checks, built in memory as `grid sheet` makes it from the
 * project (`readConstructionSet`): the words beside the plan, the firm's sheet settings and the
 * plan's issues. Each sheet is read back for what it prints (`sheet/set/printed.ts`). Nothing is
 * written.
 *
 * A set Grid cannot make here (no canvas to measure its text, a words file or sheet settings it
 * refuses) is said in one line, for the sheet checks to warn of: the rest of `grid ci` runs.
 */
import { FILE_LANGUAGES, loadLanguage } from '@ongrid/floorplan/messages'
import { CanvasMissing } from '../draw/canvas'
import { PlanRefused, type LoadedPlan } from '../command/plan'
import { readFirm } from '../firm/standards'
import type { Project } from '../fs/projectFiles'
import { FontsMissing } from '../sheet/fonts'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { SetPage } from '../sheet/set/page'
import { readScale } from './checks/pagesRead'
import type { CiConstruction, CiSet } from './context'

/** The keys under which a plan holds words the person wrote, which a sheet may print as written. */
const WORD_KEYS = new Set(['name', 'title', 'label', 'note', 'notes', 'text', 'description', 'mark', 'address', 'client', 'caption'])

/** Every text in a value, or, with `keys`, every text under one of those keys. */
function textsOf(value: unknown, keys: ReadonlySet<string> | null, out: string[] = [], key = ''): string[] {
  if (typeof value === 'string') {
    if ((keys === null || keys.has(key)) && value.trim().length > 0) out.push(value.trim())
  } else if (Array.isArray(value)) {
    for (const item of value) textsOf(item, keys, out, key)
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) textsOf(v, keys, out, k)
  }
  return out
}

/** SHT-90: the words the person wrote in the plan (its names, labels, notes and marks), which a page may print as written. */
export const planWords = (plan: unknown): string[] => textsOf(plan, WORD_KEYS)

const wordsOf = (node: SvgChild): string => (typeof node === 'string' ? node : node.children.map(wordsOf).join(''))

/**
 * SHT-98: the drawings a sheet holds, by id, each with N in 1:N of its scale, for the comparison
 * with the set before a change: a floor's plan by its family and floor (`plans:ground`), each
 * elevation and section by its view (`elevation:north`, `section:A`), any other drawing of an
 * elevations or sections sheet by its family and title, each detail by its wall and junction, each
 * viewport by its id; a sheet of a scale that holds none of these, its family. A sheet drawn to no
 * scale (the cover, the schedules) holds none.
 */
export function sheetDrawings(page: Pick<SetPage, 'family' | 'floor' | 'ratio' | 'nodes'>): { readonly id: string; readonly scale: number | null }[] {
  const out: { id: string; scale: number | null }[] = []
  const ratio = page.ratio ?? null
  if (page.floor !== undefined) out.push({ id: `${page.family}:${page.floor}`, scale: ratio })
  const walk = (nodes: readonly SvgChild[]): void => {
    nodes.forEach((node, i) => {
      if (typeof node === 'string') return
      const part = node.attrs['data-part']
      if (part === 'side-drawing') {
        const after = nodes.slice(i + 1).filter((n): n is SvgNode => typeof n !== 'string')
        const title = after.find((n) => n.attrs['data-part'] === 'view-title')
        const written = after.find((n) => n.attrs['data-part'] === 'view-scale')
        const view = node.attrs['data-view']
        const id = typeof view === 'string' ? view : `${page.family}:${title === undefined ? out.length + 1 : wordsOf(title).trim()}`
        out.push({ id, scale: (written === undefined ? null : readScale(wordsOf(written))?.scale) ?? ratio })
        return
      }
      if (part === 'detail') {
        const meets = node.attrs['data-meets']
        out.push({ id: `detail:${String(node.attrs['data-wall'])}${meets === undefined ? '' : `/${String(meets)}`}:${String(node.attrs['data-kind'])}`, scale: Number(node.attrs['data-scale']) || ratio })
        return
      }
      if (part === 'viewport') {
        out.push({ id: `viewport:${String(node.attrs['data-viewport'])}`, scale: Number(node.attrs['data-scale']) || ratio })
        return
      }
      walk(node.children)
    })
  }
  walk(page.nodes)
  if (out.length === 0 && ratio !== null) out.push({ id: page.family, scale: ratio })
  return out
}

/** The construction set of a plan file, read back sheet by sheet, or why it could not be made. */
export async function constructionOf(project: Project, file: string, read: LoadedPlan): Promise<CiConstruction> {
  try {
    // The sheet's layout and fonts load only when a set is made, as `grid sheet` loads them.
    const { readConstructionSet, readSheetWords } = await import('../sheet/sheetFile')
    const { sheetInk } = await import('../sheet/set/ink')
    const { printedPage } = await import('../sheet/set/printed')
    const { set, loaded, name } = await readConstructionSet(project, file, null, undefined, undefined, { read })
    const ink = await sheetInk()
    // Every language Grid has words for, for the check of software traces.
    for (const language of FILE_LANGUAGES) await loadLanguage(language)
    const given = [
      name,
      ...planWords(loaded.plan),
      ...textsOf(readFirm(project, file)?.sheets ?? null, null),
      ...textsOf(readSheetWords(project, file, loaded, undefined), null),
    ]
    return {
      plan: set.plan,
      given: [...new Set(given)],
      sheets: set.pages.map((page) => ({
        number: page.number,
        title: page.title,
        family: page.family,
        ...(page.floor === undefined ? {} : { floor: page.floor }),
        printed: printedPage(page.nodes, ink),
        drawings: sheetDrawings(page),
      })),
    }
  } catch (error) {
    if (error instanceof PlanRefused || error instanceof CanvasMissing || error instanceof FontsMissing) return { problem: error.message }
    throw error
  }
}

/** The set with its construction set built, for `grid ci` and `grid_ci`. */
export async function withConstruction(set: CiSet, project: Project, file: string, read: LoadedPlan): Promise<CiSet> {
  return { ...set, construction: await constructionOf(project, file, read) }
}
