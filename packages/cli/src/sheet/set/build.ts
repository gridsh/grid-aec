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
 * SHT-87: with no list, every family but the ones printed on request (`ON_REQUEST`) is printed.
 * SHT-75: the families are the words file's list, else the firm's, the cover always first; a
 * family listed with nothing to draw for the plan, and a cover with no idea and no assumptions,
 * are said in the `notes`. The brief's assumed wishes go on the cover.
 * SHT-100: after an issue the sheet numbers hold. The set of the last issue before the plan drawn
 * is made again in memory, from the plan at that issue and the issues up to it (and so, in turn,
 * from the issue before it), and each sheet now takes the number of the sheet that held its
 * drawings then (`held.ts`, `keptNumbers`): a drawing keeps its scale and its sheet, what is new
 * takes an inserted number, and a number no sheet holds now is withdrawn, listed so in the index.
 * `renumber` numbers afresh, and the cover says so.
 * SHT-101: with no paper stated, the set chooses its paper with its scale (`paperChoice.ts`): the
 * smallest paper of the template's series that holds its plans, elevations and sections at 1:50,
 * else at the next usual scale. After an issue the set keeps the paper the issue was printed on.
 */
import { say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import type { Brief } from '../../brief/brief'
import type { LoadedPlan } from '../../command/plan'
import { projectWithPlace } from '../../describe/site'
import type { MeasureText } from '../drawingSheet'
import { sheetDate } from '../pages'
import { placeDate } from '../titleFields'
import type { SetContext } from './context'
import { briefAssumptions, type BriefAssumption } from './coverWords'
import { SET_FAMILIES, type SetSlot } from './families'
import { monochrome } from './look'
import { createHash } from 'crypto'
import { heldOf, pageKeys, type HeldSet } from './held'
import { keptNumbers, setNumbers } from './numbering'
import { numbered, setPaperOf, type SetPage } from './page'
import type { PaperName } from '../drawingPapers'
import { setSettings, type FirmSheets, type SetSettings } from './settings'
import { setTitleBlock, REVISION_PLACEHOLDER, SET_BLOCK_WIDTH, type SetRevisionRow } from './titleBlock'
import { latestLetter, revisedPage, revisedPages, setRevisions, type SetIssueInput, type SetRevisions } from './revisions'
import { revisionLetter } from '../reviewPages'
import { viewportFamily, viewportPages } from './viewport'

/**
 * SHT-100: the plan's issues with their plans, oldest first, the text of the plan drawn and, where
 * known, the words file each issue had (null: none; left out or undefined: not known, and read as
 * the words now).
 */
export interface SetIssued {
  readonly issues: readonly SetIssueInput[]
  readonly text: string
  readonly words?: readonly (SheetWords | null | undefined)[]
}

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
  /** SHT-75: the brief beside the plan, for the wishes it marks assumed; none when left out. */
  readonly brief?: Brief | null
  /**
   * SHT-100: the plan's issues with their plans, oldest first, and the text of the plan drawn: the
   * set holds the sheet numbers of the last issue before the plan drawn. None, or no issue before
   * it: numbered afresh.
   */
  readonly issued?: SetIssued | null
  /** SHT-100: `--renumber`: numbered afresh after an issue all the same, and the cover says so. */
  readonly renumber?: boolean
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

/** SHT-87: the families the set prints only when `sheets.list` names them. */
export const ON_REQUEST: readonly string[] = ['interior-elevations']

/**
 * The slots the set prints, in order: the list when the settings give one (SHT-75: the cover
 * first, listed or not), else every slot but those printed on request (SHT-87; one a viewport of
 * the plan's own names stays, for that drawing); only those with a family, or (SHT-70) with a
 * drawing of the plan's own to print.
 */
function slotsOf(settings: SetSettings, plan: FloorPlan): SetSlot[] {
  const index = SET_FAMILIES.filter((slot) => slot.index === true)
  const drawn = new Set((plan.viewports ?? []).map(viewportFamily))
  const listed = settings.list === null ? SET_FAMILIES.filter((slot) => !ON_REQUEST.includes(slot.name) || drawn.has(slot.name)) : [...index, ...settings.list.flatMap((name) => SET_FAMILIES.filter((slot) => slot.name === name && slot.index !== true))]
  return listed.filter((slot) => slot.family !== null || (slot.index !== true && drawn.has(slot.name)))
}

/** A plan's text as its parts, whatever its spacing: two texts of one plan read the same. */
function sameText(a: string, b: string): boolean {
  if (a === b) return true
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b))
  } catch {
    return false
  }
}

/**
 * SHT-100: the last issue before the plan drawn, by its place among the issues: the one before the
 * issue the plan drawn is (the first of the last issues that hold it), else the last; -1 for none.
 */
export function heldIssue(issues: readonly Pick<SetIssueInput, 'text'>[], text: string, words?: { readonly now: SheetWords | null; readonly at: readonly (SheetWords | null | undefined)[] }): number {
  const sameWords = (at: number): boolean => {
    const then = words?.at[at]
    return then === undefined || JSON.stringify(then) === JSON.stringify(words!.now)
  }
  let drawn = issues.length
  while (drawn > 0 && sameText(issues[drawn - 1]!.text, text) && sameWords(drawn - 1)) drawn--
  return drawn - 1
}

/** SHT-101: an issue's sheets, and the paper it was printed on. */
interface IssuedSet {
  readonly held: HeldSet
  readonly paper: PaperName
}

/** The sets of issues made again, by what makes them, so a set made twice in one run reads its issues once. */
const issuedKept = new Map<string, IssuedSet | null>()
const ISSUED_KEPT_MAX = 16

/** SHT-100: the sheets of the set as it was at the issue `at`: made again from the plan at it and the issues up to it. */
async function issuedSheets(loaded: LoadedPlan, options: SetOptions, at: number): Promise<IssuedSet | null> {
  const issues = options.issued!.issues.slice(0, at + 1)
  const issue = issues[at]!
  if (issue.plan === null) return null
  const known = options.issued!.words?.slice(0, at + 1)
  const words = known?.[at] === undefined ? options.words : known[at]!
  const key = createHash('sha256').update(JSON.stringify([loaded.file, options.name, words, known ?? null, options.firm, options.language, options.brief ?? null, issues.map((one) => [one.name, one.at, one.description, one.by, one.text])])).digest('hex')
  if (issuedKept.has(key)) return issuedKept.get(key)!
  const day = issue.at === null ? options.date : new Date(issue.at)
  const set = await constructionSet({ ...loaded, plan: issue.plan }, {
    ...options,
    words,
    date: Number.isNaN(day.getTime()) ? options.date : day,
    revisions: setRevisions(issues, { plan: issue.plan, text: issue.text }),
    issued: { issues, text: issue.text, ...(known === undefined ? {} : { words: known }) },
    renumber: false,
  })
  const held = { held: heldOf(set.pages, set.settings.template, INDEX_FAMILIES), paper: set.settings.paper }
  if (issuedKept.size >= ISSUED_KEPT_MAX) issuedKept.delete(issuedKept.keys().next().value!)
  issuedKept.set(key, held)
  return held
}

/** The families that index the set: their sheets are known by their family alone, as they are made last. */
const INDEX_FAMILIES: ReadonlySet<string> = new Set(SET_FAMILIES.filter((slot) => slot.index === true).map((slot) => slot.name))

export async function constructionSet(loaded: LoadedPlan, options: SetOptions): Promise<ConstructionSet> {
  const { language, measure, date, words } = options
  // SHT-75: the brief's assumed wishes, read against the plan only when there is a brief.
  const briefAssumed: BriefAssumption[] = options.brief === undefined || options.brief === null ? [] : briefAssumptions((await import('../../brief/lines')).briefLines(loaded.plan, options.brief))
  const settings = setSettings(loaded.plan, words?.sheets, options.firm, language)
  const plan = setPlan(loaded.plan, settings)
  const drawn: LoadedPlan = plan === loaded.plan ? loaded : { ...loaded, plan }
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
  // SHT-100: the sheets of the last issue before the plan drawn, whose numbers the set holds; none on a template other than theirs.
  const issued = options.issued ?? null
  const source = issued === null ? -1 : heldIssue(issued.issues, issued.text, issued.words === undefined ? undefined : { now: words, at: issued.words })
  const numberingNotes = source >= 0 && options.renumber === true ? [say(language, 'sheet.set.numbering.afresh', { letter: revisionLetter(source), name: options.issued!.issues[source]!.name })] : []
  const issuedHeld = source >= 0 && options.renumber !== true ? await issuedSheets(loaded, options, source) : null
  const issuedSet = issuedHeld !== null && issuedHeld.held.template === settings.template ? issuedHeld : null
  const held = issuedSet?.held ?? null
  let context: SetContext = {
    loaded: drawn, settings, paper: setPaperOf(settings.paper), language, measure, date, project, words, planScale: null, revisions, briefAssumed, held, numberingNotes,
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
  // SHT-101: a paper no setting states is the issue's, after an issue, else the one chosen with the scale.
  if (settings.paperStated !== true) {
    const chosen = issuedSet?.paper ?? (await (await import('./paperChoice')).chosenPaper(context, slots.map((slot) => slot.name)))?.paper
    if (chosen !== undefined && chosen !== settings.paper) context = { ...context, paper: setPaperOf(chosen), settings: { ...settings, paper: chosen } }
  }
  const paper = context.paper
  const made = new Map<SetSlot, SetPage[]>()
  const notes: string[] = []
  const titles = { openings: say(language, 'sheet.set.schedule.openings'), rooms: say(language, 'sheet.set.schedule.rooms') }
  for (const slot of slots.filter((one) => one.index !== true)) {
    const own = slot.family === null || (settings.list === null && ON_REQUEST.includes(slot.name)) ? [] : await (await slot.family()).pages(context, [])
    // SHT-70: the plan's own drawings that name the family, after its sheets.
    const viewports = viewportPages(context, slot.name, plan.viewports ?? [])
    // SHT-88: and what the family says of its own layout.
    notes.push(...own.flatMap((page) => page.said ?? []), ...viewports.said)
    const drawnPages = [...own, ...viewports.pages]
    // SHT-75: a family the list names that has nothing to draw for this plan is said, not drawn empty.
    if (drawnPages.length === 0 && settings.list?.includes(slot.name) === true) notes.push(say(language, 'sheet.set.list.nothing', { family: slot.name }))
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
  let withdrawn: readonly { readonly number: string; readonly title: string }[] = []
  for (let pass = 0; pass < 3; pass++) {
    const order = slots.flatMap((slot) => (made.get(slot) ?? []).map((page) => ({ slot, page })))
    // SHT-100: after an issue, each sheet holds the number of the sheet that held its drawings.
    const keys = held === null ? [] : pageKeys(order.map(({ page }) => page), INDEX_FAMILIES)
    const kept = held === null ? null : keptNumbers(order.map(({ slot }, i) => ({ slot, keys: keys[i]! })), held, settings.template)
    const numbers = kept?.numbers ?? setNumbers(order.map(({ slot }) => slot), settings.template)
    withdrawn = kept?.withdrawn ?? []
    if (kept !== null) context = { ...context, withdrawn: { sheets: kept.withdrawn, letter: revisionLetter(source + 1) } }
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
  // SHT-75: a cover with no idea and no assumptions says which fields of the words file would hold them.
  const spoken = (words?.idea ?? []).length + (words?.assumed ?? []).length + (words?.toDecide ?? []).length + briefAssumed.length
  if (spoken === 0) notes.push(say(language, 'sheet.set.cover.empty'))
  // SHT-100: how the set was numbered, and the sheets of the last issue no sheet holds now.
  notes.push(...numberingNotes)
  if (withdrawn.length > 0) notes.push(say(language, 'sheet.set.numbering.withdrawn', { letter: revisionLetter(source), sheets: withdrawn.map((sheet) => `${sheet.number} (${sheet.title})`).join(', ') }))
  return { pages: pages.map((page) => ({ ...page, nodes: monochrome(page.nodes) })), settings: context.settings, plan, notes }
}
