/**
 * CMD-72: an options sheet: up to `layoutOptions` plans of one brief side by side on one A3 page,
 * landscape, all at one true scale, so they compare by eye. Each panel is an option: its name and
 * file, its floors drawn as the drawing sheet draws them (`floorPicture`, the technical look),
 * floors alike drawn once as a typical floor with how many (`typicalFloors`, SHT-21), then the
 * brief's lines against it: how many are met and missed, the person's own figures (their chosen
 * ratios and sizes) as measured, and the lines it misses. The foot is the drawing sheet's title
 * block, its project with the site's name and address (the address block) and the scale bar.
 * SHT-66: no label, and nothing that says what drew it.
 *
 * The scale is the largest of the usual ones (`COMMON_SCALES`) every option's floors fit their
 * panel at; past 1:1000 the sheet is refused, saying which option is too large. Nothing is drawn
 * or measured here that the drawing sheet, the areas and the brief's lines do not already give.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { DEFAULT_LANGUAGE, say, type Language } from '@ongrid/floorplan/messages'
import { viewBoxOf } from '@ongrid/viewer/src/canvas2d/viewport'
import { pictureFrame, type PictureOptions } from '@ongrid/viewer/src/picture'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { LoadedPlan } from '../command/plan'
import { FIGURE_NAMES } from '../brief/brief'
import type { BriefLine } from '../brief/lines'
import { projectWithPlace } from '../describe/site'
import { planAreas } from '../quantities/areas'
import { surveyPlan } from '../quantities/survey'
import { COMMON_SCALES, PAPERS, scaleText } from './drawingPapers'
import { floorPicture, GAP, INK, lead, LINE, MARGIN, PAD, PAPER_FILL, QUIET, scaleBarNodes, TEXT_MM, textNode, titleBlock, withoutNorth, wrap, type DrawingSheet, type DrawingWords, type MeasureText } from './drawingSheet'
import { SHEET_LOOK, sheetDate } from './pages'
import { typicalFloors } from './typicalFloors'

/** One option to print: its letter, its file in the project, the plan read and the brief's lines against it. */
export interface OptionToPrint {
  readonly label: string
  readonly file: string
  readonly loaded: LoadedPlan
  readonly lines: readonly BriefLine[]
}

/** What the sheet printed for one option, for the answer. */
export interface OptionPrinted {
  readonly label: string
  readonly file: string
  /** The floors drawn, each with how many floors it stands for. */
  readonly drawn: ReadonlyArray<{ readonly floor: string; readonly title: string; readonly count: number }>
  readonly met: number
  readonly missed: number
  /** Lines of the brief that did not fit the panel, and so are not printed. */
  readonly notPrinted: number
}

/** The options do not fit side by side at any usual scale: the message says which is too large. */
export class OptionsDoNotFit extends Error {
  override readonly name = 'OptionsDoNotFit'
}

const n = (value: number): string => String(Math.round(value * 1000) / 1000)
/** The share of a panel's height its brief lines take, below its drawings. */
const TEXT_SHARE = 0.36
const PAPER = { name: 'A3' as const, width: PAPERS.A3.height, height: PAPERS.A3.width, orientation: 'landscape' as const }

interface FloorDrawn {
  readonly floor: string
  readonly title: string
  readonly count: number
  readonly options: PictureOptions
  readonly framed: ReturnType<typeof pictureFrame>
}

/** The floors of an option to draw: each set of alike floors once, the lowest of the set. */
function floorsOf(loaded: LoadedPlan, language: Language): FloorDrawn[] {
  const { plan } = loaded
  const floors = planFloors(plan)
  const sets = typicalFloors(plan, planAreas(surveyPlan(plan)), new Set())
  return sets.map((set) => {
    const floor = floors.find((f) => f.id === set[0])!
    const options: PictureOptions = { floor: floor.id, look: SHEET_LOOK, roomSizes: false, show: { title: false, key: false }, language }
    const title = set.length === 1 ? floor.name : say(language, 'sheet.typicalFloor.times', { title: say(language, 'sheet.typicalFloor'), count: set.length })
    return { floor: floor.id, title, count: set.length, options, framed: pictureFrame(plan, options) }
  })
}

/** A floor's size on the paper at 1:N with the space kept round it, in millimetres. */
const drawnAt = (framed: FloorDrawn['framed'], scale: number): { width: number; height: number } => ({
  width: (framed.width * 1000) / scale + 2 * PAD,
  height: (framed.height * 1000) / scale + 2 * PAD,
})

/** The brief's lines for a panel, in the order printed: the count, the person's figures, then what is missed. */
function briefText(lines: readonly BriefLine[], floors: readonly FloorDrawn[], language: Language): Array<{ text: string; strong: boolean }> {
  const figures = new Set<string>(FIGURE_NAMES)
  const met = lines.filter((line) => line.state === 'met').length
  const missed = lines.filter((line) => line.state === 'missed')
  const own = lines.filter((line) => figures.has(line.wish))
  const typical = floors.filter((floor) => floor.count > 1)
  return [
    { text: `The brief: ${met} met, ${missed.length} missed.`, strong: true },
    ...(typical.length === 0 ? [] : typical.map((floor) => ({ text: say(language, 'sheet.typicalFloor.stands', { count: floor.count, floors: floor.title }), strong: false }))),
    ...(own.length === 0 ? [] : [{ text: 'Your own figures:', strong: true }, ...own.map((line) => ({ text: line.text, strong: false }))]),
    ...(missed.filter((line) => !figures.has(line.wish)).length === 0 ? [] : [{ text: 'Missed:', strong: true }, ...missed.filter((line) => !figures.has(line.wish)).map((line) => ({ text: line.text, strong: false }))]),
  ]
}

/**
 * Lays the options out side by side on A3 landscape at one scale. Throws `OptionsDoNotFit` when
 * no usual scale fits every option in its panel.
 */
export function optionsSheet(options: readonly OptionToPrint[], words: { readonly project: string; readonly date: Date; readonly language?: Language; readonly measure: MeasureText }): { readonly sheet: DrawingSheet; readonly printed: readonly OptionPrinted[] } {
  const language = words.language ?? DEFAULT_LANGUAGE
  const first = options[0]!.loaded.plan
  const labels = options.map((option) => option.label).join(', ')

  // The foot: the title block at the right, its project with the site's name and address.
  const sheetWords = (scale: number): DrawingWords => ({
    project: projectWithPlace(words.project, first, language),
    drawing: `Options ${labels}, side by side`,
    caption: `${options.length} options of one brief at ${scaleText(scale)} on A3, each against the brief.`,
    scale: say(language, 'sheet.block.scaleOn', { scale: scaleText(scale), paper: PAPER.name }),
    date: sheetDate(words.date, language),
    // SHT-66: the status the first option's sheet settings give, else a draft.
    status: first.sheets?.status ?? say(language, 'sheet.status.draft'),
    notes: [],
  })
  const blockWidth = 110
  const footHeight = titleBlock(words.measure, sheetWords(COMMON_SCALES[COMMON_SCALES.length - 1]!), blockWidth, language).height
  const footTop = PAPER.height - MARGIN - footHeight
  const area = { x: MARGIN + PAD, y: MARGIN + PAD, width: PAPER.width - 2 * MARGIN - 2 * PAD, height: footTop - GAP - MARGIN - PAD }
  const panelWidth = (area.width - (options.length - 1) * GAP) / options.length
  const header = lead(TEXT_MM.caption) + 1
  const textHeight = area.height * TEXT_SHARE
  const drawingHeight = area.height - header - textHeight - GAP
  const floorsEach = options.map((option) => floorsOf(option.loaded, language))
  const titleHeight = lead(TEXT_MM.note)

  // The largest usual scale every option's floors fit their panel at, stacked one over the other.
  const fitsAt = (scale: number, floors: readonly FloorDrawn[]): boolean => {
    const sizes = floors.map((floor) => drawnAt(floor.framed, scale))
    return sizes.every((size) => size.width <= panelWidth) && sizes.reduce((sum, size) => sum + size.height + titleHeight, 0) <= drawingHeight
  }
  const scale = COMMON_SCALES.find((s) => floorsEach.every((floors) => fitsAt(s, floors)))
  if (scale === undefined) {
    const most = COMMON_SCALES[COMMON_SCALES.length - 1]!
    const k = floorsEach.findIndex((floors) => !fitsAt(most, floors))
    const sizes = floorsEach[k]!.map((floor) => drawnAt(floor.framed, most))
    throw new OptionsDoNotFit(`At ${scaleText(most)} option ${options[k]!.label} (${JSON.stringify(options[k]!.file)}) is ${Math.ceil(Math.max(...sizes.map((s) => s.width)))} x ${Math.ceil(sizes.reduce((sum, s) => sum + s.height, 0))} mm, larger than the ${Math.floor(panelWidth)} x ${Math.floor(drawingHeight)} mm its panel leaves on A3 beside ${options.length - 1} other${options.length === 2 ? '' : 's'}: print fewer options at once, or each with grid_sheet layout=drawing.`)
  }

  const nodes: SvgNode[] = [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: n(PAPER.width), height: n(PAPER.height), fill: PAPER_FILL }),
    el('rect', { 'data-part': 'frame', x: MARGIN, y: MARGIN, width: n(PAPER.width - 2 * MARGIN), height: n(PAPER.height - 2 * MARGIN), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame) }),
  ]
  const printed: OptionPrinted[] = []
  let firstDrawing: DrawingSheet['drawing'] | null = null
  options.forEach((option, k) => {
    const x = area.x + k * (panelWidth + GAP)
    const floors = floorsEach[k]!
    nodes.push(
      el('rect', { 'data-part': 'option', x: n(x - PAD / 2), y: n(area.y - PAD / 2), width: n(panelWidth + PAD), height: n(area.height + PAD), fill: 'none', stroke: INK, 'stroke-width': n(LINE.rule) }),
      textNode(x, area.y + lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, wrap(words.measure, `Option ${option.label}: ${option.file}`, TEXT_MM.caption, panelWidth, true)[0]!, { 'data-part': 'option-title', 'font-weight': 600 }),
    )
    // The floors, one over the other, each under its title, centred in the panel.
    let y = area.y + header
    for (const floor of floors) {
      nodes.push(textNode(x, y + lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, floor.title, { 'data-part': 'option-floor-title', fill: QUIET }))
      y += titleHeight
      const picture = floorPicture(option.loaded.plan, floor.options, floor.framed, scale)
      const drawn = { width: (picture.view.width * 1000) / scale, height: (picture.view.height * 1000) / scale }
      const box = { x: x + (panelWidth - drawn.width) / 2, y, width: drawn.width, height: drawn.height, view: picture.view }
      firstDrawing ??= box
      nodes.push(el('svg', { 'data-part': 'floor-drawing', x: n(box.x), y: n(box.y), width: n(box.width), height: n(box.height), viewBox: viewBoxOf(picture.view), preserveAspectRatio: 'xMidYMid meet' }, withoutNorth(picture.nodes)))
      y += drawn.height
    }
    // The brief's lines, wrapped to the panel, as many as its share of the height holds.
    const textTop = area.y + area.height - textHeight
    const most = Math.floor(textHeight / lead(TEXT_MM.note)) - 1
    const wrapped = briefText(option.lines, floors, language).flatMap((line) => wrap(words.measure, line.text, TEXT_MM.note, panelWidth, line.strong).map((text) => ({ text, strong: line.strong })))
    const shown = wrapped.length > most + 1 ? wrapped.slice(0, most) : wrapped
    const left = wrapped.length - shown.length
    const all = left === 0 ? shown : [...shown, { text: `and ${left} more line${left === 1 ? '' : 's'} of the brief, not printed.`, strong: false }]
    all.forEach((line, i) => nodes.push(textNode(x, textTop + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line.text, { 'data-part': 'option-brief', ...(line.strong ? { 'font-weight': 600 } : {}) })))
    printed.push({
      label: option.label,
      file: option.file,
      drawn: floors.map((floor) => ({ floor: floor.floor, title: floor.title, count: floor.count })),
      met: option.lines.filter((line) => line.state === 'met').length,
      missed: option.lines.filter((line) => line.state === 'missed').length,
      notPrinted: left,
    })
  })

  // The foot: the caption and scale bar at the left, the title block at the right.
  const laidWords = sheetWords(scale)
  const block = titleBlock(words.measure, laidWords, blockWidth, language)
  const sideX = MARGIN + PAD
  const sideTop = PAPER.height - MARGIN - block.height
  const captionLines = wrap(words.measure, laidWords.caption, TEXT_MM.caption, PAPER.width - 2 * MARGIN - blockWidth - GAP - PAD, true)
  captionLines.forEach((line, i) => nodes.push(textNode(sideX, sideTop + (i + 1) * lead(TEXT_MM.caption), TEXT_MM.caption, line, { 'data-part': 'caption', 'font-weight': 600 })))
  const barY = sideTop + captionLines.length * lead(TEXT_MM.caption) + 4
  const bar = scaleBarNodes(scale, sideX + 2, barY, language)
  nodes.push(...bar.nodes, ...block.nodes(PAPER.width - MARGIN - blockWidth, PAPER.height - MARGIN - block.height))

  const sheet: DrawingSheet = {
    paper: PAPER,
    scale,
    floor: printed[0]!.drawn[0]?.floor ?? '',
    drawing: firstDrawing ?? { x: area.x, y: area.y, width: 0, height: 0, view: { x: 0, y: 0, width: 0, height: 0 } as DrawingSheet['drawing']['view'] },
    scaleBar: { x: sideX + 2, y: barY, metres: bar.metres, length: bar.length, figure: bar.figure, unit: bar.unit },
    north: null,
    words: laidWords,
    nodes,
    chosen: { scale: true, paper: true },
    part: null,
  }
  return { sheet, printed }
}
