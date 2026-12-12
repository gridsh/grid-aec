/**
 * SHT-86: which set `grid ci` and `grid_ci` check: the one that ships. A composed set, named in
 * the call (`composed`) or by `composed` in the plan's words file (`<plan>.sheet.json`), is checked
 * with `pages/*` and Grid's own construction set is not built; with none named, Grid's own set is
 * checked with `sheet/*`, as always. `sheets` says otherwise: `own` checks Grid's own set though a
 * composed one is named in the words file, `both` checks both, each as when checked alone.
 */
import { name, say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { PlanRefused, type LoadedPlan } from '../command/plan'
import type { Project } from '../fs/projectFiles'
import { composedOfWords } from '../sheet/set/settings'
import { composedOf, type CiComposed } from './composed'
import { ComposedRefused } from './checks/pagesRead'
import { words } from './finding'

/** The sets a call may name to check beside the one that ships. */
export const CI_SHEETS = ['own', 'both'] as const

/** The set checked: Grid's own (`sheet/*`), the composed one (`pages/*`), or both. */
export type CiWhich = 'own' | 'composed' | 'both'

/** How the composed set was named: in the call, or by the plan's words file. */
export type CiNamed = { readonly by: 'call' } | { readonly by: 'sheet'; readonly file: string }

/** A call that names the sets in a way that cannot be: said in a sentence, for the tool to refuse with. */
export class CiSetRefused extends Error {
  override readonly name = 'CiSetRefused'
}

export interface CiPick {
  readonly which: CiWhich
  readonly composed: CiComposed | null
  /** How the composed set was named; null when none is checked. */
  readonly named: CiNamed | null
}

/** The composed set the plan's words file names (null when it names none or cannot be read: the sheet checks say why), and the file. */
async function namedBySheet(project: Project, file: string, read: LoadedPlan): Promise<{ readonly pdf: string | null; readonly from: string }> {
  // The sheet's layout and fonts load only when a set is made: the words file is read by the same reader, on its own.
  const { readSheetWords, sheetFileOf } = await import('../sheet/sheetFile')
  const from = project.relative(project.resolve(sheetFileOf(file)))
  try {
    return { pdf: composedOfWords(readSheetWords(project, file, read, undefined)), from }
  } catch (error) {
    if (error instanceof PlanRefused) return { pdf: null, from }
    throw error
  }
}

/** The sets to check for a call, and the composed one read. Throws `CiSetRefused` or `ComposedRefused` with the sentence to say. */
export async function pickSet(
  project: Project,
  file: string,
  read: LoadedPlan,
  plan: FloorPlan,
  given: { readonly composed?: string; readonly sheets?: string }
): Promise<CiPick> {
  const sheets = given.sheets
  if (sheets === 'own') {
    if (given.composed !== undefined) throw new CiSetRefused(say('en', 'ci.set.ownAlone', { composed: 'composed', sheets: 'sheets' }))
    return { which: 'own', composed: null, named: null }
  }
  let pdf = given.composed ?? null
  let named: CiNamed = { by: 'call' }
  if (pdf === null) {
    const sheet = await namedBySheet(project, file, read)
    if (sheet.pdf === null) {
      if (sheets === 'both') throw new CiSetRefused(say('en', 'ci.set.bothAlone', { sheets: 'sheets', file: name(sheet.from) }))
      return { which: 'own', composed: null, named: null }
    }
    pdf = sheet.pdf
    named = { by: 'sheet', file: sheet.from }
  }
  try {
    return { which: sheets === 'both' ? 'both' : 'composed', composed: composedOf(project, file, plan, pdf), named }
  } catch (error) {
    // A set the plan's words file names, which cannot be read, says where it was named.
    if (error instanceof ComposedRefused && named.by === 'sheet') throw new ComposedRefused(words('ci.set.fromSheet', { file: name(named.file), pdf: name(pdf), why: error.message }))
    throw error
  }
}

/** The one line the answer opens with: which set was checked, and how it was named. */
export function setLine(pick: CiPick): string {
  if (pick.composed === null || pick.named === null) return words('ci.set.own')
  const named = pick.named.by === 'call' ? words('ci.set.byArg') : words('ci.set.bySheet', { file: name(pick.named.file) })
  return words(pick.which === 'both' ? 'ci.set.both' : 'ci.set.composed', { pdf: name(pick.composed.set.pdf), named })
}
