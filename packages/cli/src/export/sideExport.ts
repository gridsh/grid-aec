/**
 * SHT-29: `grid export --side <side>` or `--section x1,y1:x2,y2 [--toward left|right]`, with
 * `--format dxf|pdf|svg`: one side of the building in elevation, or a section along a line, as a
 * file. The tool server's `grid_export` takes the same as `side`, `cut` and `toward`.
 *
 * - DXF: the core's (`facadeDxf`, `sectionDxf`), layered as the plan's DXF is, with the project's
 *   `dxf-layers.json` read as for a plan, and an A3 layout at `--scale` or the largest standard
 *   scale it fits at.
 * - PDF and SVG: one page at a true scale (`sidePage.ts`), `--scale` or the first of 1:100, 1:200
 *   and 1:500 it fits whole at, on the smallest paper; the PDF every line and letter vector.
 *
 * A side drawing holds every floor at its level: the options that pick a floor, or shape a model
 * or a table, are refused beside it. The file is named after the plan and the drawing
 * (`plan-south-elevation.dxf`, `plan-section.pdf`) and goes into `exports/` beside the plan, or to
 * `--out`. The drawing code loads only when a file is made.
 */
import path from 'path'
import { FACADE_SIDES, planFacade, planSection, type FacadeSide, type SectionLine, type DxfSheet, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, num, said } from '@ongrid/floorplan/messages'
import { exportBaseOf, ExportWriteFailed, writeBesidePlan } from '../command/export'
import { readSectionOption, towardOf } from '../command/section'
import { UsageError } from '../command/options'
import { loadPlan, PlanRefused, type LoadedPlan } from '../command/plan'
import { PathRefused, quoted, type Project } from '../fs/projectFiles'
import { projectDxfProfile } from './dxfProfile'
import { SCALE_MAX, SCALES_TRIED, scaleText, type IsoPaperName as PaperName } from '../sheet/drawingPapers'

/** The formats a side or a section is written in. */
export const SIDE_FORMATS = ['dxf', 'pdf', 'svg'] as const
export type SideFormat = (typeof SIDE_FORMATS)[number]

/** The label a section exported on its own is named by, as `grid draw` names it. */
const SECTION_LABEL = 'A'

/** What a request asks to draw: a side in elevation, or a section along a line. */
export type SideAsked = { readonly kind: 'elevation'; readonly side: FacadeSide } | { readonly kind: 'section'; readonly line: SectionLine }

/** The request as given, by the command's option names' fields. */
export interface SideRequest {
  readonly format?: string | undefined
  readonly side?: string | undefined
  readonly section?: string | undefined
  readonly toward?: string | undefined
  readonly scale?: string | undefined
  readonly out?: string | undefined
  readonly date?: string | undefined
}

/** The request read and checked. */
export interface SideChecked {
  readonly asked: SideAsked
  readonly format: SideFormat
  /** N in 1:N, when asked for. */
  readonly scale?: number
  readonly out?: string
  readonly date?: string
}

/** Whether a request asks for a side or a section, so the plan's export is not the one made. */
export const asksForSide = (request: Pick<SideRequest, 'side' | 'section' | 'toward'>): boolean => request.side !== undefined || request.section !== undefined || request.toward !== undefined

/**
 * Reads and checks a side or a section's request, before the plan is read. `others` are the
 * options given that a side drawing does not take (`--floor`, `--no-roofs`), by name.
 */
export function checkSideRequest(request: SideRequest, others: readonly string[] = []): SideChecked {
  if (request.side !== undefined && request.section !== undefined) throw new UsageError('--side draws one side of the building and --section a cut through it: give one of them.')
  if (request.toward !== undefined && request.section === undefined) throw new UsageError('--toward says which way a section looks: add --section, or leave --toward out.')
  if (others.length > 0) throw new UsageError(`${others.join(' and ')} ${others.length === 1 ? 'is' : 'are'} for the plan's own export: a side or a section shows every floor at its level. Leave ${others.length === 1 ? 'it' : 'them'} out.`)
  let asked: SideAsked
  if (request.side !== undefined) {
    if (!(FACADE_SIDES as readonly string[]).includes(request.side)) throw new UsageError(`--side ${JSON.stringify(request.side)} is not a side Grid draws: use one of ${FACADE_SIDES.join(', ')}, the sides of the drawing (north is its top).`)
    asked = { kind: 'elevation', side: request.side as FacadeSide }
  } else asked = { kind: 'section', line: readSectionOption(request.section!, towardOf(request.toward)) }
  if (request.format === undefined) throw new UsageError(`export needs --format: one of ${SIDE_FORMATS.join(', ')} for a side or a section.`)
  if (!(SIDE_FORMATS as readonly string[]).includes(request.format)) throw new UsageError(`--format ${JSON.stringify(request.format)} is not one a side or a section is written in: use one of ${SIDE_FORMATS.join(', ')}.`)
  const format = request.format as SideFormat
  const scale = request.scale === undefined ? undefined : sideScale(request.scale)
  if (request.out !== undefined && path.extname(request.out).toLowerCase() !== `.${format}`) throw new UsageError(`--out ${JSON.stringify(request.out)} does not end in .${format}: name a .${format} file.`)
  return { asked, format, ...(scale === undefined ? {} : { scale }), ...(request.out === undefined ? {} : { out: request.out }), ...(request.date === undefined ? {} : { date: request.date }) }
}

/** `--scale`, as `1:100` or `100`: N, a whole number from 1 to `SCALE_MAX`. */
function sideScale(text: string): number {
  const match = /^(?:1:)?(\d{1,4})$/.exec(text.trim())
  const scale = match === null ? Number.NaN : Number(match[1])
  if (!Number.isInteger(scale) || scale < 1 || scale > SCALE_MAX) throw new UsageError(`--scale takes 1:N, N a whole number from 1 to ${SCALE_MAX}, such as 1:50, 1:100 or 1:200.`)
  return scale
}

/** A side or a section made: its file's bytes and name, and what the answer says of it. */
export interface SideMade {
  readonly data: string | Uint8Array
  readonly fileName: string
  /** Set when Grid changed the plan file's name it names the file after. */
  readonly note?: string
  readonly kind: SideAsked['kind']
  /** Its title: "Section A–A", "South elevation". */
  readonly drawing: string
  readonly scale: number
  /** The paper of a PDF or SVG; A3, the sheet's, for a DXF. */
  readonly paper: PaperName
  /** A DXF's sheet: its scale and whether the drawing fits it; null for a PDF or an SVG. */
  readonly sheet: DxfSheet | null
  /** What a section takes that the plan does not state, each in a sentence; none for an elevation. */
  readonly assumed: readonly string[]
  /** The project's DXF profile file a DXF took its layers from, or null. */
  readonly dxfProfile: string | null
}

/** The part of the file's name after the plan's: `south-elevation`, `section`. */
const nameOf = (asked: SideAsked): string => (asked.kind === 'elevation' ? `${asked.side}-elevation` : 'section')

/** The drawing's words, refused when it draws nothing of the building. */
async function titled(plan: FloorPlan, asked: SideAsked): Promise<{ title: string; assumed: readonly string[] }> {
  const { elevationTitle, sectionTitle } = await import('@ongrid/viewer/src/picture/sideTitle')
  const { ENGLISH_WORDS } = await import('@ongrid/viewer/src/picture/words')
  if (asked.kind === 'elevation') {
    const facade = planFacade(plan, asked.side)
    if (facade.extent === null) throw new PlanRefused(english(said('drawing.export.side.noFace', { side: asked.side })))
    return { title: elevationTitle(plan, facade, ENGLISH_WORDS), assumed: [] }
  }
  const section = planSection(plan, asked.line)
  if (section.reach.missesBuilding) {
    const { from, to } = asked.line
    throw new PlanRefused(english(said('drawing.export.side.misses', { x1: num(String(from.x)), y1: num(String(from.y)), x2: num(String(to.x)), y2: num(String(to.y)) })))
  }
  return { title: sectionTitle(SECTION_LABEL, ENGLISH_WORDS), assumed: section.assumed.map((one) => one.words) }
}

/** Makes the file of a side or a section from the plan read. Refuses (`PlanRefused`) one that draws nothing of the building. */
export async function makeSide(project: Project, loaded: LoadedPlan, planFile: string, checked: SideChecked): Promise<SideMade> {
  const { plan } = loaded
  const { asked, format } = checked
  const { title, assumed } = await titled(plan, asked)
  const named = exportBaseOf(planFile)
  const fileName = `${named.base}-${nameOf(asked)}.${format}`
  const note = named.note === undefined ? {} : { note: `Named the export ${fileName}: ${named.note}.` }
  const common = { fileName, ...note, kind: asked.kind, drawing: title, assumed }
  if (format === 'dxf') {
    const { facadeDxf, sectionDxf } = await import('@ongrid/floorplan/geometry/export/sideDxf')
    const profile = projectDxfProfile(project)
    // The scale asked for, else the one the profile states, else the largest that fits (VEW-72's rule).
    const scale = checked.scale ?? (profile?.scaleStated === true ? profile.profile.scale : 'fit')
    const options = { title, units: plan.display?.length ?? 'm', scale, ...(profile === null ? {} : { profile: profile.profile }) } as const
    const made = asked.kind === 'elevation' ? facadeDxf(plan, asked.side, options) : sectionDxf(plan, asked.line, options)
    return { ...common, data: made.data, scale: made.sheet.scale, paper: 'A3', sheet: made.sheet, dxfProfile: profile?.file ?? null }
  }
  const page = await sidePageOf(loaded, planFile, checked, title, assumed)
  const { sidePageSvg } = await import('./sidePage')
  const data = format === 'svg' ? sidePageSvg(page) : await sidePagePdf(page, title)
  return { ...common, data, scale: page.scale, paper: page.paper.name, sheet: null, dxfProfile: null }
}

/** The page at the scale asked for, else the first of `SCALES_TRIED` the drawing fits whole at. */
async function sidePageOf(loaded: LoadedPlan, planFile: string, checked: SideChecked, title: string, assumed: readonly string[]): Promise<import('./sidePage').SidePage> {
  const { sidePage, SideDoesNotFit } = await import('./sidePage')
  const { sheetMeasure } = await import('../sheet/drawingFiles')
  const { sheetDate } = await import('../sheet/pages')
  const { sheetDay } = await import('../sheet/sheetDay')
  const { projectWithPlace } = await import('../describe/site')
  const { say } = await import('@ongrid/floorplan/messages')
  const { facadePicture } = await import('@ongrid/viewer/src/picture/facade')
  const { sectionPicture } = await import('@ongrid/viewer/src/picture/section')
  const { facadePaperPixels, sectionPaperPixels } = await import('../draw/views')
  const { plan } = loaded
  const { asked } = checked
  const language = 'en' as const
  const measure = await sheetMeasure()
  const project = projectWithPlace(plan.title ?? plan.site?.name ?? exportBaseOf(planFile).base, plan, language)
  const date = sheetDate(sheetDay(checked.date), language)
  const pictureAt = (scale: number) => asked.kind === 'elevation'
    ? facadePicture(plan, { side: asked.side, look: 'technical', language, paperScale: scale, ...facadePaperPixels(plan, asked.side, scale) })
    : sectionPicture(plan, asked.line, { look: 'technical', language, label: SECTION_LABEL, paperScale: scale, ...sectionPaperPixels(plan, asked.line, scale, { language }) })
  const wordsAt = (scale: number, paper: string) => ({
    project,
    drawing: title,
    caption: say(language, 'sheet.side.caption', { drawing: title, scale: scaleText(scale), paper }),
    scale: say(language, 'sheet.block.scaleOn', { scale: scaleText(scale), paper }),
    date,
    status: say(language, 'sheet.status.draft'),
    label: say(language, 'label'),
    notes: assumed,
  })
  const tooLarge = (scale: number) => (paper: PaperName): string => english(said('drawing.export.side.tooLarge', { paper, scale: scaleText(scale) }))
  const scales = checked.scale === undefined ? SCALES_TRIED : [checked.scale]
  let refused: Error | null = null
  for (const scale of scales) {
    // The paper is chosen with A3's name in the words, then they name the paper chosen: every
    // paper's name is two characters, so they wrap alike and the page lands on the same paper.
    try {
      const picture = pictureAt(scale)
      const page = sidePage(picture, wordsAt(scale, 'A3'), scale, measure, language, tooLarge(scale))
      return page.paper.name === 'A3' ? page : sidePage(picture, wordsAt(scale, page.paper.name), scale, measure, language, tooLarge(scale))
    } catch (error) {
      if (!(error instanceof SideDoesNotFit)) throw error
      refused ??= error
    }
  }
  throw new PlanRefused(refused!.message)
}

/** The page as a PDF of its paper's size, every line and letter vector, as the drawing at a scale is. */
async function sidePagePdf(page: import('./sidePage').SidePage, title: string): Promise<Uint8Array> {
  const { loadCanvas } = await import('../draw/canvas')
  const { registerSheetFonts } = await import('../sheet/fonts')
  const { drawVector } = await import('../sheet/vector')
  const { POINTS_PER_MM } = await import('../sheet/drawingFiles')
  const canvas = await loadCanvas()
  registerSheetFonts(canvas)
  const doc = new canvas.PDFDocument({ title, creator: 'Grid', producer: 'Grid' })
  const ctx = doc.beginPage(page.paper.width * POINTS_PER_MM, page.paper.height * POINTS_PER_MM)
  ctx.scale(POINTS_PER_MM, POINTS_PER_MM)
  drawVector(ctx as Parameters<typeof drawVector>[0], canvas, page.nodes)
  doc.endPage()
  return new Uint8Array(doc.close())
}

/** A side or a section written: where, and what was made. */
export interface SideDone {
  readonly loaded: LoadedPlan
  readonly written: string
  readonly made: SideMade
}

/** Reads the plan, makes the file and writes it into `exports/` beside the plan, or to `out`, inside the project. */
export async function sideIntoProject(project: Project, planFile: string, checked: SideChecked, read?: LoadedPlan): Promise<SideDone> {
  const loaded = read ?? loadPlan(project, planFile)
  const made = await makeSide(project, loaded, planFile, checked)
  if (checked.out === undefined) return { loaded, written: writeBesidePlan(project, planFile, made.fileName, made.data), made }
  try {
    return { loaded, written: project.writeFile(checked.out, made.data), made }
  } catch (error) {
    if (error instanceof PathRefused) throw error
    throw new ExportWriteFailed(`Can't write ${quoted(checked.out)}: ${(error as NodeJS.ErrnoException).code === 'ENOENT' ? 'its folder does not exist' : 'it cannot be written there'}. Nothing was written.`)
  }
}

/** The lines that say what was written: the drawing, its scale and paper or layers, and what a section took. */
export function sideLines(made: SideMade): string[] {
  const lines = [english(made.sheet === null
    ? said('drawing.export.side.page', { drawing: made.drawing, scale: made.scale, paper: made.paper })
    : said('drawing.export.side.dxf', { drawing: made.drawing, scale: made.scale }))]
  if (made.sheet !== null && !made.sheet.fits) {
    const fit = made.sheet.fitsAt === null ? '' : ` ${english(said('drawing.export.dxf.fitsAt', { scale: made.sheet.fitsAt }))}`
    lines.push(`${english(said('drawing.export.dxf.notFit.plan', { scale: made.scale }))}${fit}`)
  }
  if (made.assumed.length > 0) lines.push(english(said(made.assumed.length === 1 ? 'drawing.export.side.assumed.one' : 'drawing.export.side.assumed.many', { n: made.assumed.length, list: made.assumed.join(' ') })))
  if (made.note !== undefined) lines.push(made.note)
  return lines
}
