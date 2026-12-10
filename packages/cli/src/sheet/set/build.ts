/**
 * SHT-66: the construction set: every family of `families.ts` that draws something, in the set's
 * order, on one paper, each sheet numbered and under the one title block, with the cover's index
 * made last from the sheets that follow it. Black on white, true to scale, and nothing on any
 * sheet that says what drew it.
 *
 * The set depends on the plan, its settings, the words beside it and the date, and nothing else:
 * the same plan gives the same pages, and the same PDF. SHT-74: and on the plan's issues, when it
 * has some (`revisions.ts`): the revision table, each sheet's letter and the clouds.
 * SHT-70 (C51): each family's sheets are followed by the plan's own drawings that name it
 * (`viewport.ts`), and what clipping them did is the set's `notes`.
 */
import { say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import type { LoadedPlan } from '../../command/plan'
import { projectWithPlace } from '../../describe/site'
import type { MeasureText } from '../drawingSheet'
import { sheetDate } from '../pages'
import { placeDate } from '../titleFields'
import type { SetContext } from './context'
import { SET_FAMILIES, type SetSlot } from './families'
import { monochrome } from './look'
import { setNumbers } from './numbering'
import { numbered, setPaperOf, type SetPage } from './page'
import { setSettings, type FirmSheets, type SetSettings } from './settings'
import { setTitleBlock, REVISION_PLACEHOLDER, SET_BLOCK_WIDTH, type SetRevisionRow } from './titleBlock'
import { latestLetter, revisedPage, revisedPages, type SetRevisions } from './revisions'
import { viewportFamily, viewportPages } from './viewport'

export interface SetOptions {
  /** The project's name, before the site's name and address. */
  readonly name: string
  readonly words: SheetWords | null
  readonly firm: FirmSheets | null
  readonly language: Language
  readonly date: Date
  readonly measure: MeasureText
  /** SHT-74: the plan's issues and what each changed (`setRevisions`); none leaves the revision as the words give it. */
  readonly revisions?: SetRevisions | null
}

export interface ConstructionSet {
  readonly pages: readonly SetPage[]
  readonly settings: SetSettings
  /** The plan as the set drew it, in the set's units. */
  readonly plan: FloorPlan
  /** SHT-70: what the set says of the plan's own drawings: what was clipped to its viewport or left off, each a sentence. */
  readonly notes: readonly string[]
}

/**
 * The plan as the set draws it: in the units the plan states, else the template's (feet and
 * inches and square feet for the US template, metres for ISO). Only how lengths are shown changes.
 */
export function setPlan(plan: FloorPlan, settings: Pick<SetSettings, 'template'>): FloorPlan {
  if (plan.display?.length !== undefined || settings.template !== 'us') return plan
  return { ...plan, display: { ...(plan.display ?? {}), length: 'ft-in', area: plan.display?.area ?? 'ft2' } }
}

/**
 * The slots the set prints, in order: the firm's list when it gives one, else every slot; only
 * those with a family, or (SHT-70) with a drawing of the plan's own to print.
 */
function slotsOf(settings: SetSettings, plan: FloorPlan): SetSlot[] {
  const listed = settings.list === null ? SET_FAMILIES : settings.list.flatMap((name) => SET_FAMILIES.filter((slot) => slot.name === name))
  const drawn = new Set((plan.viewports ?? []).map(viewportFamily))
  return listed.filter((slot) => slot.family !== null || (slot.index !== true && drawn.has(slot.name)))
}

export async function constructionSet(loaded: LoadedPlan, options: SetOptions): Promise<ConstructionSet> {
  const { language, measure, date, words } = options
  const settings = setSettings(loaded.plan, words?.sheets, options.firm, language)
  const plan = setPlan(loaded.plan, settings)
  const drawn: LoadedPlan = plan === loaded.plan ? loaded : { ...loaded, plan }
  const paper = setPaperOf(settings.paper)
  const project = projectWithPlace(options.name, plan, language)
  const dateText = placeDate(date, plan) ?? sheetDate(date, language)
  const status = settings.status ?? say(language, 'sheet.status.draft')
  // SHT-74: each issue's day, as the sheet writes its own date.
  const revisions = options.revisions === undefined || options.revisions === null || options.revisions.issues.length === 0 ? null : options.revisions
  const dayOf = (at: string | null): string => {
    if (at === null) return ''
    const day = new Date(`${at.slice(0, 10)}T00:00:00Z`)
    return Number.isNaN(day.getTime()) ? '' : placeDate(day, plan) ?? sheetDate(day, language)
  }
  const table: SetRevisionRow[] = (revisions?.issues ?? []).map((issue) => ({ letter: issue.letter, date: dayOf(issue.at), description: issue.description, by: issue.by ?? '' }))
  let context: SetContext = {
    loaded: drawn, settings, paper, language, measure, date, project, words, planScale: null, revisions,
    block: (title, scale, width) => setTitleBlock(measure, {
      project,
      client: words?.client ?? null,
      architect: words?.architect ?? null,
      title,
      scale: scale ?? say(language, 'sheet.set.index.noScale'),
      date: dateText,
      revision: revisions === null ? words?.revision ?? '' : REVISION_PLACEHOLDER,
      status,
      drawnBy: settings.drawnBy ?? '',
      checkedBy: settings.checkedBy ?? '',
      revisions: table,
    }, width ?? SET_BLOCK_WIDTH, language),
  }
  const slots = slotsOf(settings, plan)
  const made = new Map<SetSlot, SetPage[]>()
  const notes: string[] = []
  const titles = { openings: say(language, 'sheet.set.schedule.openings'), rooms: say(language, 'sheet.set.schedule.rooms') }
  for (const slot of slots.filter((one) => one.index !== true)) {
    const own = slot.family === null ? [] : await (await slot.family()).pages(context, [])
    // SHT-70: the plan's own drawings that name the family, after its sheets.
    const viewports = viewportPages(context, slot.name, plan.viewports ?? [])
    notes.push(...viewports.said)
    const drawnPages = [...own, ...viewports.pages]
    const pages = revisions === null ? drawnPages : revisedPages(drawnPages, revisions, titles)
    made.set(slot, pages)
    const planScale = pages.find((page) => page.family === 'plans')?.ratio
    if (planScale !== undefined && context.planScale === null) context = { ...context, planScale }
  }
  // The index is made from the numbered sheets; an index that takes more pages moves the numbers
  // after it, so it is made again with them.
  const indexers = slots.filter((slot) => slot.index === true)
  for (const slot of indexers) made.set(slot, [{ family: slot.name, title: '', scale: null, paper, nodes: [], number: '' }])
  let pages: SetPage[] = []
  for (let pass = 0; pass < 3; pass++) {
    const order = slots.flatMap((slot) => (made.get(slot) ?? []).map((page) => ({ slot, page })))
    const numbers = setNumbers(order.map(({ slot }) => slot), settings.template)
    pages = order.map(({ page }, i) => numbered(page, numbers[i]!))
    const others = pages.filter((page) => !indexers.some((slot) => slot.name === page.family))
    let moved = false
    // SHT-74: the index changes with any sheet it lists: its letter is the latest of theirs.
    const indexLetter = revisions === null ? null : latestLetter(others.map((page) => page.revision ?? ''), revisions)
    for (const slot of indexers) {
      const before = made.get(slot)!.length
      const drawnIndex = slot.family === null ? [] : await (await slot.family()).pages(context, others)
      const index = indexLetter === null ? drawnIndex : drawnIndex.map((page) => revisedPage(page, indexLetter))
      made.set(slot, index)
      if (index.length !== before) moved = true
    }
    if (!moved) {
      pages = slots.flatMap((slot) => made.get(slot) ?? []).map((page, i) => numbered(page, numbers[i]!))
      break
    }
  }
  return { pages: pages.map((page) => ({ ...page, nodes: monochrome(page.nodes) })), settings, plan, notes }
}
