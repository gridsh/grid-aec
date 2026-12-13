/**
 * VEW-7: the files of `grid sheet` and `grid_sheet`. SHT-66: with no layout, the construction set
 * (`set/build.ts`): every sheet of the set in one vector PDF. The words are read from the plan's own
 * `<plan>.sheet.json` beside it (SHT-17; `plan.json` also reads an older `sheet.json`), or from
 * the file named; the PDF goes into `exports/` beside the plan, or to the file named. Every file goes through the project (`projectFiles.ts`).
 */
import path from 'path'
import { planFloors, traceFloor } from '@ongrid/floorplan/geometry'
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { SheetWordsRefused, type SheetWords } from '@ongrid/floorplan/types/sheet'
import { accessNotes } from './accessNotes'
import { parseSheetWordsChecked } from './claims'
import { exportBaseOf, exportTime, writeBesidePlan } from '../command/export'
import { loadPlan, loadPlanText, PlanRefused, type LoadedPlan } from '../command/plan'
import { UsageError } from '../command/options'
import { labelledOf } from '../command/labelsArg'
import { askedLanguage, languageFor, spokenPlan } from '../command/language'
import { say, type Language } from '@ongrid/floorplan/messages'
import { quoted, type Project } from '../fs/projectFiles'
import { sheetPages, SHEET_LAYOUTS, type SheetLayout } from './pages'
import { readAccess } from '../quantities/accessMarks'
import { holdsWork } from './worksSheet'
import { sheetPdf } from './pdf'
import { readTrace } from '../trace/traceImage'
import { sheetDay } from './sheetDay'
import { sheetBranding } from './brand'
import { readReview, REVIEW_PARTS, reviewPartsOf, type ReviewPart } from './reviewPages'
import { floorOption } from '../command/plan'
import { sheetFloorView, viewedPlan } from '../draw/floorViews'
// SHT-6: the drawing's layout and files load only when one is made: a chunk of their own.
import type { DrawingRequest, DrawingSet } from './drawingSheet'
import type { ConstructionSet } from './set/build'
import type { SetIssueInput, SetRevisions } from './set/revisions'
import type { SetIssued } from './set/build'
import { EVERY_PAPER, SCALE_MAX, scaleText, type PaperName } from './drawingPapers'
import { paperInFileName, paperKey, readImperialScale, ScaleRefused } from './usPapers'
import { readBrief } from '../brief/brief'
import { readFirm } from '../firm/standards'

export const SHEET_FILE = 'sheet.json'
export const SHEET_SUFFIX = '.sheet.json'
const SHEET_FILE_MAX_BYTES = 64 * 1024

/**
 * `lang`: MSG-11's `--lang`, as given; read with `sheetLanguage`. SHT-6: `scale`, `paper`,
 * `floor` and `roomSizes` are the drawing's (`--layout drawing`), as given.
 */
export interface SheetRequest {
  readonly layout?: string
  readonly sheet?: string
  readonly out?: string
  readonly lang?: string
  readonly scale?: string
  readonly paper?: string
  readonly floor?: string
  readonly roomSizes?: string
  /** VEW-116: `--labels`, which rooms a drawing labels, as given. */
  readonly labels?: string
  /** SHT-20: `--split`, a drawing's floor too large for the paper cut over pages. */
  readonly split?: boolean
  /** SHT-16: the date to write on the sheet, as given (the form `grid export --date` takes). */
  readonly date?: string
  /** VEW-122: a floor view's name, printed as a drawing at a true scale. */
  readonly view?: string
  /** SHT-66: `--set`, the set asked for: `construction`, the one Grid makes. The default with no layout. */
  readonly set?: string
}

/** SHT-66: the sets `grid sheet --set` makes. */
export const SHEET_SETS = ['construction'] as const

/** SHT-66: what makes a PDF of pages: the construction set, or one of VEW-7's sheets. */
export type SheetMade = SheetLayout | 'construction'

/** SHT-6: what `grid sheet` makes: the construction set (SHT-66), one of VEW-7's sheets, or one drawing at a true scale. */
export type SheetKind = SheetMade | 'drawing'
export const SHEET_KINDS: readonly SheetKind[] = ['construction', ...SHEET_LAYOUTS, 'drawing']

/** The options only a drawing takes, by the name the command gives them. */
const DRAWING_OPTIONS = [['scale', '--scale'], ['paper', '--paper'], ['floor', '--floor'], ['roomSizes', '--room-sizes'], ['labels', '--labels'], ['split', '--split'], ['view', '--view']] as const

/**
 * SHT-6: the sheet a request asks for. `--layout drawing`, or no layout with a drawing's own
 * option (`--scale`, `--paper`, `--floor`, `--room-sizes`), is the drawing; else VEW-7's layout.
 */
export function sheetKindOf(request: SheetRequest): SheetKind {
  const drawingAsked = DRAWING_OPTIONS.filter(([field]) => request[field] !== undefined && request[field] !== false).map(([, option]) => option)
  if (request.set !== undefined) {
    if (!(SHEET_SETS as readonly string[]).includes(request.set)) throw new UsageError(`--set takes ${SHEET_SETS.join(' or ')}.`)
    if (request.layout !== undefined) throw new UsageError(`--set makes the ${request.set} set, and --layout ${request.layout} another sheet: give one of them.`)
    if (drawingAsked.length > 0) throw new UsageError(`${drawingAsked.join(' and ')} ${drawingAsked.length === 1 ? 'is' : 'are'} for a drawing at a scale (--layout drawing), not the ${request.set} set: its scales and paper are in the plan's sheets settings.`)
    return checkSheetRequest(request)
  }
  if (request.layout === 'drawing' || (request.layout === undefined && drawingAsked.length > 0)) {
    checkDrawingRequest(request)
    return 'drawing'
  }
  if (request.layout !== undefined && (SHEET_LAYOUTS as readonly string[]).includes(request.layout) && drawingAsked.length > 0) {
    throw new UsageError(`${drawingAsked.join(' and ')} ${drawingAsked.length === 1 ? 'is' : 'are'} for a drawing at a scale (--layout drawing), not a ${request.layout} sheet: leave ${drawingAsked.length === 1 ? 'it' : 'them'} out.`)
  }
  return checkSheetRequest(request)
}

/**
 * SHT-6: `--scale`, as `1:100` or `100`: N, a whole number from 1 to `SCALE_MAX`. SHT-38: or an
 * imperial scale, `1/4"=1'-0"` or `1" = 20'`, read as its N (1:48, 1:240).
 */
export function scaleOption(text: string): number {
  const match = /^(?:1:)?(\d{1,4})$/.exec(text.trim())
  let scale = match === null ? NaN : Number(match[1])
  if (match === null) {
    try {
      scale = readImperialScale(text) ?? NaN
    } catch (error) {
      if (error instanceof ScaleRefused) throw new UsageError(`--scale ${JSON.stringify(text)} is not taken: ${error.message}.`)
      throw error
    }
  }
  if (!Number.isInteger(scale) || scale < 1 || scale > SCALE_MAX) {
    throw new UsageError(`--scale takes 1:N, N a whole number from 1 to ${SCALE_MAX}, such as 1:50, 1:100 or 1:200, or an imperial scale such as 1/4"=1'-0" or 1"=20'.`)
  }
  return scale
}

/** SHT-6: `--paper`: A4 to A0; SHT-38: or Letter, Legal, Tabloid and ARCH A to ARCH E, in any case, with or without the space. */
export function paperOption(text: string): PaperName {
  const paper = EVERY_PAPER.find((name) => paperKey(name) === paperKey(text.trim()))
  if (paper === undefined) throw new UsageError(`--paper takes ${EVERY_PAPER.slice(0, -1).join(', ')} or ${EVERY_PAPER.at(-1)}.`)
  return paper
}

/** SHT-6: the drawing's request, read and checked. The floor is checked against the plan when it is read. */
export function checkDrawingRequest(request: SheetRequest): DrawingRequest {
  if (request.out !== undefined && path.extname(request.out).toLowerCase() !== '.pdf') {
    throw new UsageError('--out must name a .pdf file: the SVG and the PNG are written beside it.')
  }
  if (request.roomSizes !== undefined && request.roomSizes !== 'on' && request.roomSizes !== 'off') {
    throw new UsageError('--room-sizes takes on or off.')
  }
  const labels = labelledOf(request.labels)
  exportTime(request.date)
  if (request.view !== undefined && request.floor !== undefined) throw new UsageError('--view prints a floor view, which names its own floor: leave --floor or --view out.')
  return {
    ...(request.view === undefined ? {} : { viewName: request.view }),
    ...(request.scale === undefined ? {} : { scale: scaleOption(request.scale) }),
    ...(request.paper === undefined ? {} : { paper: paperOption(request.paper) }),
    ...(request.floor === undefined ? {} : { floor: request.floor }),
    ...(request.roomSizes === undefined ? {} : { roomSizes: request.roomSizes === 'on' }),
    ...(labels === undefined ? {} : { labels }),
    ...(request.split === true ? { split: true } : {}),
  }
}

/**
 * SHT-64: `--include`, as given: words from `REVIEW_PARTS` joined by commas. Refused for a drawing
 * at a scale, which prints one floor and no record pages.
 */
export function includeOption(text: string | undefined, kind: SheetKind): ReviewPart[] {
  if (text === undefined) return []
  if (kind === 'drawing') throw new UsageError('--include is for a client, check, access or works sheet, not a drawing at a scale: leave it out.')
  const words = text.split(',').map((word) => word.trim()).filter((word) => word !== '')
  const { parts, unknown } = reviewPartsOf(words)
  if (words.length === 0 || unknown !== null) throw new UsageError(`--include takes ${REVIEW_PARTS.slice(0, -1).join(', ')} or ${REVIEW_PARTS.at(-1)}, joined by commas, such as revisions,brief,seen.`)
  return [...parts]
}

/** The language a sheet request asks for (`--lang`), as `askedLanguage` reads it; undefined when none is asked. */
export function sheetLanguage(request: SheetRequest): Language | undefined {
  return askedLanguage(request.lang)
}

export function checkSheetRequest(request: SheetRequest): SheetMade {
  const layouts = `${SHEET_LAYOUTS.join(', ')} or drawing`
  // SHT-66: no layout is the construction set, black on white, the main thing Grid makes.
  if (request.layout === undefined) {
    if (request.sheet !== undefined) throw new UsageError(say('en', 'sheet.set.refused.words'))
    if (request.out !== undefined && path.extname(request.out).toLowerCase() !== '.pdf') throw new UsageError('--out must name a .pdf file.')
    exportTime(request.date)
    return 'construction'
  }
  const layout = request.layout
  if (!(SHEET_LAYOUTS as readonly string[]).includes(layout)) throw new UsageError(`--layout takes ${layouts}.`)
  if (layout !== 'client' && request.sheet !== undefined) {
    throw new UsageError(`--sheet gives the words of a client sheet; ${layout === 'check' ? 'a check' : layout === 'works' ? 'a works' : 'an access'} sheet takes none: leave --sheet out.`)
  }
  if (request.out !== undefined && path.extname(request.out).toLowerCase() !== '.pdf') {
    throw new UsageError('--out must name a .pdf file.')
  }
  exportTime(request.date)
  return layout as SheetLayout
}

/**
 * The file's text. A missing file is no words (null) when `mayBeMissing`, else a refusal. A
 * refusal names the file as `shown`.
 */
function readSheetFile(project: Project, file: string, shown: string, mayBeMissing: boolean): string | null {
  try {
    return project.readText(file, SHEET_FILE_MAX_BYTES).text
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' && mayBeMissing) return null
    if (code === 'ENOENT') throw new PlanRefused(`There is no file ${quoted(shown)}.`)
    if (code === 'EISDIR') throw new PlanRefused(`${quoted(shown)} is a folder, not a sheet file.`)
    if (code === 'EFBIG') throw new PlanRefused(`${quoted(shown)} is larger than ${SHEET_FILE_MAX_BYTES / 1024} KB, the most Grid reads in a sheet file.`)
    throw error
  }
}

/** SHT-17: the words file of a plan file, beside it: its name without `.json`, then `.sheet.json`. */
export function sheetFileOf(planFile: string): string {
  const name = path.basename(planFile)
  const base = name.toLowerCase().endsWith('.json') ? name.slice(0, -'.json'.length) : name
  return path.join(path.dirname(planFile), `${base}${SHEET_SUFFIX}`)
}

/**
 * The words for a client sheet: the file named, else the plan's own `<plan>.sheet.json` beside
 * it, else none. Only the project's own plan, `plan.json`, also reads the older shared
 * `sheet.json`, so another plan in the folder never gets its words. A file named is called what
 * it was named; the one beside the plan, by its path in the project.
 */
export function readSheetWords(project: Project, planFile: string, loaded: LoadedPlan, given: string | undefined): SheetWords | null {
  const candidates = given !== undefined ? [given] : [sheetFileOf(planFile)]
  if (given === undefined && path.basename(planFile).toLowerCase() === 'plan.json') candidates.push(path.join(path.dirname(planFile), SHEET_FILE))
  let shown = given ?? ''
  let text: string | null = null
  for (const file of candidates) {
    shown = given ?? project.relative(project.resolve(file))
    text = readSheetFile(project, file, shown, given === undefined)
    if (text !== null) break
  }
  if (text === null) return null
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new PlanRefused(`${quoted(shown)} is not JSON.`)
  }
  try {
    return parseSheetWordsChecked(raw, planFloors(loaded.plan).map((floor) => floor.id))
  } catch (error) {
    if (error instanceof SheetWordsRefused) throw new PlanRefused(`${quoted(shown)} is not a sheet: ${error.message}.`)
    throw error
  }
}

/**
 * SHT-25: what a caller may hand the making of a sheet: the plan already read (the tool server's,
 * kept frozen by CMD-51), so it is not read and checked again, and what to call after each page.
 */
export interface SheetMaking {
  readonly read?: LoadedPlan
  /** Called after each page is drawn: how many are done, of how many. */
  readonly onPage?: (done: number, total: number) => void
  /** SHT-64: the revisions, the brief and the seen notes beside the plan, printed on pages of their own. */
  readonly include?: readonly ReviewPart[]
  /**
   * SHT-74: the construction set's `--since`: the issue its clouds compare the plan with, by its
   * name (`rev-A`) or its letter; the last issue whose plan differs from the plan now when left out.
   */
  readonly since?: string
  /**
   * SHT-100: the construction set's `--renumber`: its sheets numbered afresh, as with no issue,
   * where they would hold the numbers of the last issue; the cover says so.
   */
  readonly renumber?: boolean
}

/**
 * SHT-25: the loaded plan with its plan frozen, so what the geometry works out from it (the
 * envelope, the facades, the sections, the floor slices) is kept for the whole sheet instead of
 * worked out again for each drawing. A sheet only reads the plan; nothing changes it in place.
 */
function frozenPlan<T extends { readonly plan: FloorPlan }>(loaded: T): T {
  deepFreeze(loaded.plan)
  return loaded
}

/** A sheet made and not yet written: the plan as read, the PDF and its laid-out pages. */
export interface MadeSheet {
  readonly loaded: LoadedPlan
  readonly pdf: Uint8Array
  /** What is on each page; a floor page, or its continuation, also says which floor; SHT-66: a set's sheet, its number. */
  readonly pages: readonly { readonly kind: string; readonly title: string | null; readonly floor?: string; readonly number?: string }[]
  /** The name of the file in `exports/`, and why Grid changed the sheet's name, when it did. */
  readonly fileName: string
  readonly note?: string
  /** Each page as a small PNG, when asked for (VEW-62). */
  readonly previews?: readonly Uint8Array[]
}

/**
 * Reads the plan and makes the sheet. `grid sheet --out` writes it where it is told. MSG-11: its
 * words are in `language` when one is asked for, else the plan's own (`display.language`), else
 * English.
 */
export async function makeSheet(project: Project, planFile: string, layout: SheetMade, words: SheetWords | null, language?: Language, date?: string, previews = false, made: SheetMaking = {}): Promise<MadeSheet> {
  if (layout === 'construction') return makeSet(project, planFile, words, language, date, previews, made)
  const read = made.read ?? loadPlan(project, planFile)
  const lang = await languageFor(language, read.plan)
  // MSG-22: the floor the plan names in no list, named in the sheet's language.
  const loaded = frozenPlan(spokenPlan(read, lang))
  // SHT-32: a works sheet draws the work, so a plan that states none is refused.
  if (layout === 'works' && !holdsWork(loaded.plan)) throw new PlanRefused(say('en', 'sheet.works.refused'))
  const { base, note } = exportBaseOf(planFile)
  const notes = layout === 'client' ? accessNotes(project, planFile, loaded) : []
  // SHT-27: the access sheet's measurements, against the brief beside the plan.
  const access = layout === 'access' ? { access: readAccess(project, planFile, loaded.plan) } : {}
  // SHT-46: the logo the words name, and the views they name checked against the plan.
  const branding = layout === 'client' ? sheetBranding(project, loaded, words, lang) : {}
  const review = (made.include ?? []).length === 0 ? {} : { review: readReview(project, planFile, loaded, made.include!, lang) }
  // SHT-31: the plan's trace image, when it can be read, for the "Drawn from" page.
  const traced = layout === 'access' || loaded.plan.referenceImage === undefined ? null : readTrace(project, loaded.plan, traceFloor(loaded.plan).floor, lang)
  const trace = traced?.picture ? { trace: { floor: traceFloor(loaded.plan).floor, picture: traced.picture, line: traced.line } } : {}
  // SHT-66: a brief that says no renders keeps 3D stills and views off the sheet.
  const renders = readBrief(project, planFile).brief?.renders === false ? { renders: false } : {}
  const sheet = sheetPages(loaded, words, layout, { name: base, date: sheetDay(date), accessNotes: notes, language: lang, ...access, ...branding, ...review, ...trace, ...renders })
  // The laid-out sheet is the one written: text that did not fit flows onto continuation pages.
  const { pdf, sheet: laidOut, previews: small } = await sheetPdf(loaded.plan, sheet, { previews, ...(made.onPage === undefined ? {} : { onPage: made.onPage }) })
  const pages = laidOut.pages.map((page) => (page.floor === null ? { kind: page.kind, title: page.title } : { kind: page.kind, title: page.title, floor: page.floor }))
  const fileName = `${base}-${layout}.pdf`
  const shown = previews ? { previews: small } : {}
  return note === undefined
    ? { loaded, pdf, pages, fileName, ...shown }
    // The name the sheet shows and its file in exports/ start with: true of --out as well.
    : { loaded, pdf, pages, fileName, note: `Named the sheet ${base}: ${note}.`, ...shown }
}

export interface SheetDone {
  readonly loaded: LoadedPlan
  /** The real path written. */
  readonly written: string
  readonly pages: MadeSheet['pages']
  readonly note?: string
  readonly previews?: readonly Uint8Array[]
}

/**
 * Makes the sheet and writes it into `exports/` beside the plan, replacing an earlier copy, as
 * `grid export` writes its files. The command and the tool server both call this.
 */
export async function sheetIntoProject(project: Project, planFile: string, layout: SheetMade, words: SheetWords | null, language?: Language, date?: string, previews = false, making: SheetMaking = {}): Promise<SheetDone> {
  const made = await makeSheet(project, planFile, layout, words, language, date, previews, making)
  const { loaded, pdf, pages, fileName, note } = made
  const written = writeBesidePlan(project, planFile, fileName, pdf)
  const shown = made.previews === undefined ? {} : { previews: made.previews }
  return note === undefined ? { loaded, written, pages, ...shown } : { loaded, written, pages, note, ...shown }
}

/**
 * SHT-74: the plan's issues and what each changed, for the set's revision table, letters and
 * clouds (`set/revisions.ts`); null when the plan has none. `since` names the issue the clouds
 * compare with, by its name or its letter: refused, naming the issues, when it names none.
 */
async function readSetRevisions(project: Project, planFile: string, read: LoadedPlan, language: Language, since: string | undefined): Promise<{ readonly revisions: SetRevisions; readonly issued: SetIssued } | null> {
  const { planIssues } = await import('../versions/named')
  const { setRevisions } = await import('./set/revisions')
  const { from, issues } = planIssues(project, planFile)
  if (issues.length === 0) {
    if (since !== undefined) throw new PlanRefused(say(language, 'sheet.set.since.none'))
    return null
  }
  const { revisionLetter } = await import('./reviewPages')
  const planOf = (text: string): FloorPlan | null => {
    try {
      // SHT-100: as the set draws the plan now: in its language, and kept frozen.
      const loaded = loadPlanText(project, planFile, text, read.file)
      return frozenPlan(spokenPlan(loaded, language)).plan
    } catch {
      // A version Grid can't read changes no sheet.
      return null
    }
  }
  let compared: number | undefined
  if (since !== undefined) {
    const byName = issues.map((issue) => issue.name).lastIndexOf(since)
    const byLetter = issues.findIndex((_, i) => revisionLetter(i) === since.trim().toUpperCase())
    compared = byName >= 0 ? byName : byLetter >= 0 ? byLetter : undefined
    if (compared === undefined) throw new PlanRefused(say(language, 'sheet.set.since.unknown', { since: JSON.stringify(since), issues: issues.map((issue, i) => `${issue.name} (${revisionLetter(i)})`).join(', ') }))
  }
  const now = project.readText(planFile).text
  const inputs = issues.map((issue) => ({ ...issue, plan: planOf(issue.text) }))
  const words = from === 'tags' ? await wordsAtTags(project, planFile, inputs) : undefined
  return { revisions: setRevisions(inputs, { plan: read.plan, text: now }, compared), issued: { issues: inputs, text: now, ...(words === undefined ? {} : { words }) } }
}

/**
 * SHT-100: the words file beside the plan as each tagged issue's commit holds it, so the set of
 * the issue is made again with the sheet list, template, paper and scales it had: null where the
 * commit holds none, and not known (left out) where it can't be read. A start marker keeps the
 * plan alone, so an issue that is one is made again with the words as they are now.
 */
async function wordsAtTags(project: Project, planFile: string, issues: readonly SetIssueInput[]): Promise<(SheetWords | null | undefined)[]> {
  const { committedVersion, planTags } = await import('../versions/git')
  let commits: Map<string, string>
  try {
    commits = new Map(planTags(project, planFile).tags.map((tag) => [tag.name, tag.commit]))
  } catch {
    return issues.map(() => undefined)
  }
  const files = [sheetFileOf(planFile), ...(path.basename(planFile).toLowerCase() === 'plan.json' ? [path.join(path.dirname(planFile), SHEET_FILE)] : [])]
  return issues.map((issue) => {
    const commit = commits.get(issue.name)
    if (commit === undefined) return undefined
    for (const file of files) {
      let text: string
      try {
        text = committedVersion(project, file, commit).text
      } catch {
        // Not in that commit: the next name the words are kept under.
        continue
      }
      try {
        return parseSheetWordsChecked(JSON.parse(text), issue.plan === null ? [] : planFloors(issue.plan).map((floor) => floor.id))
      } catch {
        return undefined
      }
    }
    return null
  })
}

/**
 * SHT-66: reads the plan and lays out the construction set, not yet drawn into a PDF: its pages,
 * the plan as drawn, and the name it is made under. SHT-74: with the plan's revisions.
 */
export async function readConstructionSet(project: Project, planFile: string, given: SheetWords | null, language?: Language, date?: string, made: SheetMaking = {}): Promise<{ readonly set: ConstructionSet; readonly loaded: LoadedPlan; readonly name: string; readonly base: string; readonly note?: string }> {
  const read = made.read ?? loadPlan(project, planFile)
  const firm = readFirm(project, planFile)?.sheets ?? null
  const lang = await languageFor(language ?? (read.plan.display?.language === undefined ? firm?.language : undefined), read.plan)
  const loaded = frozenPlan(spokenPlan(read, lang))
  const words = given ?? readSheetWords(project, planFile, loaded, undefined)
  const { base, note } = exportBaseOf(planFile)
  const { constructionSet } = await import('./set/build')
  const { SetSettingsRefused } = await import('./set/settings')
  const { sheetMeasure } = await import('./drawingFiles')
  const name = words?.name ?? loaded.plan.name ?? loaded.plan.title ?? loaded.plan.site?.name ?? base
  const issuedRead = await readSetRevisions(project, planFile, read, lang, made.since)
  const revisions = issuedRead?.revisions ?? null
  // SHT-75: the brief's assumed wishes go on the cover, for the person to confirm; a brief that can't be read gives none.
  const brief = readBrief(project, planFile).brief
  let set: ConstructionSet
  try {
    // SHT-100: the issues, for the sheet numbers the set holds, unless it is numbered afresh.
    set = await constructionSet(loaded, { name, words, firm, language: lang, date: sheetDay(date), measure: await sheetMeasure(), revisions, brief, issued: issuedRead?.issued ?? null, ...(made.renumber === true ? { renumber: true } : {}) })
  } catch (error) {
    if (error instanceof SetSettingsRefused) throw new PlanRefused(error.message)
    throw error
  }
  return note === undefined ? { set, loaded, name, base } : { set, loaded, name, base, note }
}

/** SHT-66: how small a set's page is drawn for an answer to show, in pixels across. */
const SET_PREVIEW_WIDTH = 600

/**
 * SHT-66: reads the plan and makes the construction set: its words from the file beside the plan
 * (`words` when the caller read them), the firm's sheet settings from `firm-standards.json`, and
 * the plan's own `sheets` over both. The language is the one asked, else the plan's, else the
 * firm's, else English.
 */
async function makeSet(project: Project, planFile: string, given: SheetWords | null, language?: Language, date?: string, previews = false, made: SheetMaking = {}): Promise<MadeSheet> {
  const { set, loaded, name, base, note } = await readConstructionSet(project, planFile, given, language, date, made)
  const { drawingSheetPdf, drawingSheetPng } = await import('./drawingFiles')
  const pdf = await drawingSheetPdf(set.pages, name)
  const small: Uint8Array[] = []
  for (const [i, page] of set.pages.entries()) {
    if (previews) small.push(await drawingSheetPng(page, SET_PREVIEW_WIDTH))
    made.onPage?.(i + 1, set.pages.length)
  }
  const pages = set.pages.map((page) => ({ kind: page.family, title: page.title, number: page.number, ...(page.floor === undefined ? {} : { floor: page.floor }) }))
  const fileName = `${base}-construction.pdf`
  const shown = previews ? { previews: small } : {}
  // SHT-70: what the set says of the plan's own drawings (clipped to a viewport, left off) goes with the answer.
  const said = [...(note === undefined ? [] : [`Named the sheet ${base}: ${note}.`]), ...set.notes]
  return said.length === 0
    ? { loaded, pdf, pages, fileName, ...shown }
    : { loaded, pdf, pages, fileName, note: said.join(' '), ...shown }
}

/** SHT-6: a drawing at a scale made and not yet written: its files and how they are named. */
export interface MadeDrawing {
  readonly loaded: LoadedPlan
  /** SHT-20: every page, at one scale on one paper. */
  readonly set: DrawingSet
  /** One PDF of every page; an SVG and a PNG of each page, in order. */
  readonly files: { readonly pdf: Uint8Array; readonly svgs: readonly string[]; readonly pngs: readonly Uint8Array[] }
  /** The name of the files in `exports/`, without the extension. */
  readonly stem: string
  readonly note?: string
}

/**
 * The drawing's file names: the plan's export name, its floor by its place when one floor of
 * several is drawn, `-drawing`, and its scale and paper (`-1-100-A3`) once the sheet is made.
 * SHT-20: every floor of a plan of several is drawn under no floor's place.
 */
function drawingStem(planFile: string, loaded: LoadedPlan, floors: readonly string[], made?: { scale: number; paper: string }): { stem: string; note?: string } {
  const { base, note } = exportBaseOf(planFile)
  const all = planFloors(loaded.plan)
  const place = all.length > 1 && floors.length === 1 ? `-floor-${all.findIndex((f) => f.id === floors[0]) + 1}` : ''
  const stem = `${base}${place}-drawing${made === undefined ? '' : `-1-${made.scale}-${paperInFileName(made.paper)}`}`
  return note === undefined ? { stem } : { stem, note: `Named the sheet ${base}: ${note}.` }
}

/** SHT-20: the name of a page's SVG or PNG: the drawing's own when it has one page, else `-page-<n>` after it. */
export function pageFile(stem: string, pages: number, index: number, extension: 'svg' | 'png'): string {
  return pages === 1 ? `${stem}.${extension}` : `${stem}-page-${index + 1}.${extension}`
}

/**
 * SHT-6: reads the plan and makes the drawing at a true scale. The project's name is the sheet
 * words' name (`sheet.json`), else the plan's title, else the site's name (CNT-50), else the
 * export name of the plan's file.
 * SHT-20: every floor when none is asked for, all at one scale on one paper.
 */
export async function makeDrawing(project: Project, planFile: string, given: DrawingRequest, words: SheetWords | null, language?: Language, date?: string, made: SheetMaking = {}): Promise<MadeDrawing> {
  const read = made.read ?? loadPlan(project, planFile)
  const lang = await languageFor(language, read.plan)
  // VEW-122: a floor view: its floor, only its annotations, and its turn.
  const view = given.viewName === undefined ? undefined : sheetFloorView(project, planFile, given)
  const request: DrawingRequest = view === undefined ? given : { ...given, view, floor: view.floor }
  // MSG-22: the floor the plan names in no list, named in the drawing's language.
  const spoken = spokenPlan(read, lang)
  const loaded = frozenPlan(view === undefined ? spoken : { ...spoken, plan: viewedPlan(spoken.plan, view) })
  const floor = floorOption(loaded.plan, request.floor)
  const named = drawingStem(planFile, loaded, floor === undefined ? planFloors(loaded.plan).map((f) => f.id) : [floor])
  // CNT-50: else the site's own name.
  const projectName = words?.name ?? loaded.plan.title ?? loaded.plan.site?.name ?? exportBaseOf(planFile).base
  const { DrawingDoesNotFit, drawingSheets } = await import('./drawingSheet')
  const { drawingSheetFiles, sheetMeasure } = await import('./drawingFiles')
  let set: DrawingSet
  try {
    set = drawingSheets(loaded, { ...request, ...(floor === undefined ? {} : { floor }) }, { project: projectName, ...(words?.drawing === undefined ? {} : { drawing: words.drawing }), ...(words?.floors === undefined ? {} : { floorWords: words.floors }), titleWords: words, date: sheetDay(date), language: lang, measure: await sheetMeasure() })
  } catch (error) {
    if (error instanceof DrawingDoesNotFit) throw new PlanRefused(error.message)
    throw error
  }
  const { stem } = drawingStem(planFile, loaded, set.floors, { scale: set.scale, paper: set.paper })
  const first = set.sheets[0]!
  const title = set.floors.length === 1 ? first.words.drawing : set.sheets.map((sheet) => sheet.words.drawing).filter((t, i, all) => all.indexOf(t) === i).join(', ')
  const files = await drawingSheetFiles(set.sheets, `${projectName}: ${title}`, made.onPage)
  return named.note === undefined ? { loaded, set, files, stem } : { loaded, set, files, stem, note: named.note }
}

/** SHT-6: one line on what the drawing is: its floor, scale and paper, and what Grid chose. SHT-20: its pages when it has several. */
export function drawingLine(set: DrawingSet): string {
  // SHT-38: the scales tried, as written: 1:100, 1:200 and 1:500, or the imperial ones for a plan in feet.
  const tried = `${set.tried.slice(0, -1).map(scaleText).join(', ')} and ${scaleText(set.tried.at(-1)!)}`
  const chosen = set.chosen.scale && set.chosen.paper
    ? ` (the largest of ${tried} ${set.floors.length > 1 ? 'every floor fits' : 'the floor fits'}, on the smallest paper)`
    : set.chosen.scale ? ` (the largest of ${tried} ${set.floors.length > 1 ? 'every floor fits' : 'the floor fits'} on it)`
    : set.chosen.paper ? ` (the smallest paper ${set.floors.length > 1 ? 'every floor fits' : 'the floor fits'} at that scale)` : ''
  // SHT-38: an imperial scale also says its 1:N.
  const scale = scaleText(set.scale) === `1:${set.scale}` ? scaleText(set.scale) : `${scaleText(set.scale)} (1:${set.scale})`
  const first = set.sheets[0]!
  if (set.sheets.length === 1) return `${first.words.drawing} at ${scale} on ${first.paper.name} ${first.paper.orientation}${chosen}.`
  if (set.floors.length === 1) return `${first.words.drawing} at ${scale} on ${set.paper}, over ${set.sheets.length} pages${chosen}.`
  const split = set.sheets.filter((sheet) => sheet.part?.index === 1)
  const parts = split.length === 0 ? '' : `; ${split.map((sheet) => `${sheet.words.drawing} over ${sheet.part!.count} pages`).join(', ')}`
  return `${set.floors.length} floors at ${scale} on ${set.paper}, ${set.sheets.length} pages${parts}${chosen}.`
}

export interface DrawingDone {
  readonly loaded: LoadedPlan
  readonly set: DrawingSet
  /** The real paths written: the PDF, and the SVG and PNG of each page. */
  readonly written: { readonly pdf: string; readonly svgs: readonly string[]; readonly pngs: readonly string[] }
  /** Each page's PNG, for a tool's answer to show. */
  readonly pngs: readonly Uint8Array[]
  readonly note?: string
}

/** SHT-6: makes the drawing and writes its PDF, SVGs and PNGs into `exports/` beside the plan. */
export async function drawingIntoProject(project: Project, planFile: string, request: DrawingRequest, words: SheetWords | null, language?: Language, date?: string, making: SheetMaking = {}): Promise<DrawingDone> {
  const made = await makeDrawing(project, planFile, request, words, language, date, making)
  const pages = made.set.sheets.length
  const written = {
    pdf: writeBesidePlan(project, planFile, `${made.stem}.pdf`, made.files.pdf),
    svgs: made.files.svgs.map((svg, i) => writeBesidePlan(project, planFile, pageFile(made.stem, pages, i, 'svg'), svg)),
    pngs: made.files.pngs.map((png, i) => writeBesidePlan(project, planFile, pageFile(made.stem, pages, i, 'png'), png)),
  }
  const done = { loaded: made.loaded, set: made.set, written, pngs: made.files.pngs }
  return made.note === undefined ? done : { ...done, note: made.note }
}

/** SHT-6: `--out`'s PDF, and the SVG and PNG of each page beside it (SHT-20: `-page-<n>` when there are several). */
export function drawingOutFiles(out: string, pages = 1): { pdf: string; svgs: string[]; pngs: string[] } {
  const stem = out.slice(0, -path.extname(out).length)
  const each = Array.from({ length: pages }, (_, i) => i)
  return { pdf: out, svgs: each.map((i) => pageFile(stem, pages, i, 'svg')), pngs: each.map((i) => pageFile(stem, pages, i, 'png')) }
}

export type { PaperName }
