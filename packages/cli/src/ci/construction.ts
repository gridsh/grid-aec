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
