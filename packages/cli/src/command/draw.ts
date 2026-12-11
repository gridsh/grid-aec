/**
 * `grid draw <plan>`: one floor as an SVG picture, or as a PNG with `--png`, through `drawPlan`,
 * in the technical look, as a file to hand on, unless `--look` names another (SHT-1), with what went wrong marked on it by the numbers
 * `grid check` gives, and listed under it (MSG-8), and the plan's title, notes, key and sketch
 * (SHT-7); `--hide`, `--colour` and `--key` choose what it shows.
 * With `--3d`, the 3D model as the app opens it, as a PNG, through `drawStill`; with `--view`, a
 * view saved with the plan (VEW-3), through its camera record. With `--facade` (LVL-8), one side of
 * the building in elevation, every floor at its level, through `drawFacade`, with its dimension
 * chains (SHT-33). With `--section`, a
 * section along a line through every floor, through `drawSection` (LVL-9); `--marks` adds the
 * marks for the plan's other drawings to a floor plan. With `--site` (VEW-85), the site plan, through
 * `sitePlanPicture`; `--with-site` draws the site faint under a floor plan. With `--stack` (SHT-45),
 * the stacking diagram, every floor a band at its level, through `stackPicture`, coloured by
 * `--colour kind|zone|use`; `--colour use` fills a section's rooms and a facade's faces by use.
 * Written to `--out`, or to standard output when no file is named.
 */
import { DISPLAY_UNITS, displayFor } from '../quantities/units'
import { FILE_LOOK_NAMES, LOOK_NAMES, type LookName } from '@ongrid/viewer/src/picture/look'
import { inspectPlan } from '@ongrid/rules'
import { FACADE_SIDES, STACK_COLOURS, stackDiagram, type StackColour, cameraRecord, findView, limit, planFloors, resolveFloor, sitePlan, traceFloor, viewSetting, type FacadeChainOptions, type FacadeSide, type PlanState } from '@ongrid/floorplan/geometry'
import { pictureToPng } from '../draw/drawPlan'
import { pixelTransform, type PixelTransform } from '../draw/pictureTransform'
import { buildingPictureFrame, facadePicture, pictureToSvg, planPicture, sitePlanPicture, type Picture } from '@ongrid/viewer/src/picture'
import { COLOUR_BY, drawShowOf, type DrawShow } from './drawShow'
import { askPlan, fieldOf, QueryRefused } from '../quantities/query'
import { paintByField } from '../quantities/colourBy'
import { surveyPlan } from '../quantities/survey'
import { LABELS_HELP, labelledOf } from './labelsArg'
import { floorOption, PlanRefused, type LoadedPlan } from './plan'
import { nothingToDraw } from './planFile'
import { say } from '@ongrid/floorplan/messages'
import { PROJECT_OPTION, UsageError, type OptionSpecs } from './options'
import { askedLanguage, LANG_OPTION, languageFor, spokenPlan } from './language'
import type { SectionLine } from '@ongrid/floorplan/geometry/section'
import type { DrawingMarksAsked } from '@ongrid/floorplan/geometry/drawingMarks'
import { marksAsked, readMarks, readSectionOption, towardOf } from './section'
import { readSectionOptions } from './sectionSet'
import { withScheduleMarks } from '../quantities/schedule'
import { withAccessMarks } from '../quantities/accessMarks'
import type { Project } from '../fs/projectFiles'
import { checkCameraOptions, drawCamera, hasCameraOption } from './drawCamera'
import { readTrace } from '../trace/traceImage'
import { PAPER_SCALE_TEXTS, PaperDoesNotFit, planPaperLines, planPaperPicture, readPaper, readPaperScale, type PaperAsk, type PlanPaperPicture } from '../draw/planPaper'
import { PAPER_NAMES } from '../sheet/drawingPapers'
import { turnedPicture } from '@ongrid/viewer/src/picture/turned'
import { checkFloorViewDraw, turnedTransform, viewedPlan, type FloorView } from '../draw/floorViews'

export const DRAW_OPTIONS: OptionSpecs = {
  '--png': { takesValue: false, help: 'Draw a PNG instead of an SVG.' },
  '--3d': { takesValue: false, help: 'Draw the 3D model as the app opens it, as a PNG of 1200 by 800 pixels.' },
  '--from': { takesValue: true, help: 'With --3d: the side or corner of the drawing the camera stands on (north, north-east, east, south-east, south, south-west, west, north-west), or above, as grid_view\'s from does. south-east when left out.' },
  '--tilt': { takesValue: true, help: 'With --3d: degrees the camera looks down at what it is pointed at; below 0 it looks up. 30 when left out (80 with --from above).' },
  '--distance': { takesValue: true, help: 'With --3d: metres from the camera to what it is pointed at. As far as the whole building needs when left out.' },
  '--facade': { takesValue: true, help: 'Draw one side of the building in elevation instead of a floor plan: north, east, south or west, the sides of the drawing (north is its top). Every floor at its level, with its levels, overall height and overall width dimensioned. Not with --3d, --view or --floor.' },
  '--view': { takesValue: true, help: 'Draw a view saved with the plan (grid_save_view), by name: the 3D model through its camera, as a PNG of 1200 by 800 pixels, or a floor view as its floor plan, with its own annotations and turned as it was saved.' },
  '--out': { takesValue: true, help: 'The file to write, inside the project, ending in .svg or .png: the format follows the ending when --png and --3d are left out. Standard output when left out.' },
  '--floor': { takesValue: true, help: 'The floor to draw (a floor id from the plan). The ground floor when left out. With --3d, that floor as a cutaway; the whole building when left out.' },
  '--frame': { takesValue: true, help: say('en', 'view.frame.flag') },
  '--look': { takesValue: true, help: 'How the plan is drawn: technical (the default: black on white, lines in millimetres on paper) or working (as on screen, on light paper). With --3d or --view: light (the default) or presentation, a picture to show a person.' },
  '--hide': { takesValue: true, help: 'Parts to leave off, joined by commas: title, key, notes, sketch, dimensions, areas, swings, warnings, above (the dashed outline of the floor above). With --section or --facade, only dimensions: its dimension chains. Not with --3d.' },
  '--colour': { takesValue: true, help: say('en', 'draw.colour.flag') },
  '--key': { takesValue: false, help: 'Add a key under the drawing, even where the plan asks for none. Not with --3d.' },
  '--ids': { takesValue: false, help: 'The check view: draw the id of every room, door and window, as the plan file holds them. Not with --3d.' },
  '--labels': { takesValue: true, help: `${LABELS_HELP} Not with --3d.` },
  '--scale': { takesValue: true, help: 'PNG only: pixels per picture pixel, above 0 and up to 8 (up to 4 with --3d). 1 when left out.' },
  '--units': { takesValue: true, help: 'How areas and dimensions are written: m, cm, mm or ft-in. The plan\'s own display, or m, when left out. Not with --3d.' },
  '--decimal': { takesValue: true, help: 'The decimal mark: point or comma. The plan\'s own display, or point, when left out.' },
  ...LANG_OPTION,
  '--section': { takesValue: true, repeats: true, help: 'Draw a section instead of a floor plan: the line to cut along, x1,y1:x2,y2 in metres, through every floor, with its levels and room heights, and what it takes that the plan does not state dashed and listed. Its letter and title may come first, as B Through the stair=x1,y1:x2,y2. Give it again for more sections, to mark them all with --marks section. Not with --3d, --view or --facade.' },
  // SHT-40: an elevation or a section before or after the work.
  '--state': { takesValue: true, help: 'With --facade or --section, on a plan with phases: before draws the building before the work, its parts to be demolished dashed; after (the default) draws it after the work, its new parts toned. Each has a key naming the state.' },
  '--toward': { takesValue: true, help: 'With --section: the side of the line the section looks toward, walking from its first point to its second: left (the default) or right.' },
  '--marks': { takesValue: true, help: 'Marks to add to a floor plan, joined by commas: levels (each room\'s floor level), elevations (where each side of the building is seen from), section (the line of --section and the way it looks, on the plan, instead of drawing the section), schedule (each room\'s and opening\'s mark in the schedules: the room\'s number, D1, W1, O1), access, for what grid_measure what=access measures (each way in and route marked, each room\'s turning circle, each door\'s clear width and sill, each step, a number short of your own figure saying so), setout (each fixture\'s centre line and its dimensions from the wall faces). With --facade, only openings: each door\'s and window\'s sides, sill and head added to its dimension chains. Not with --3d or --view.' },
  // VEW-85: the site plan, and the site faint under a floor.
  '--site': { takesValue: false, help: 'Draw the site plan instead of a floor plan: the plot, every building in solid fill with its name, storeys and height, the site\'s things with their labels, the set-back lines, the street edges, a scale bar and north. Takes --look, --png, --scale, --units, --decimal and --out.' },
  // SHT-45: the stacking diagram.
  '--stack': { takesValue: false, help: say('en', 'draw.stack.flag') },
  '--with-site': { takesValue: false, help: 'Draw the site faint under the floor plan, framed with it: the plot, its things, the set-back lines and every building\'s footprint.' },
  // VEW-105: a floor plan at a stated scale, on a stated paper.
  '--paper-scale': { takesValue: true, help: say('en', 'view.paperScale.flag') },
  '--paper': { takesValue: true, help: say('en', 'view.paper.paperFlag') },
  ...PROJECT_OPTION,
}

export const MAX_SCALE = 8
/** A 3D still is drawn pixel by pixel in memory: 4 makes it 4800 by 3200. */
export const MAX_SCALE_3D = 4

export interface DrawRequest {
  readonly png: boolean
  /** The 3D model instead of a floor plan. */
  readonly threeD?: boolean
  /** VEW-3: a saved view's name: the 3D model through its camera. */
  readonly view?: string
  /** VEW-111: the 3D model's camera, as given: the side it stands on, its tilt and its distance. */
  readonly from?: string
  readonly tilt?: string
  readonly distance?: string
  /** VEW-122: a floor view, found by `--view`'s name: its floor, its annotations, turned. */
  readonly floorView?: FloorView
  /** LVL-8: one side of the building in elevation instead of a floor plan, as given. */
  readonly facade?: string
  readonly out?: string
  readonly floor?: string
  readonly frame?: string
  readonly scale?: string
  /** The check view: every room, door and window carries its id (VEW-2). */
  readonly ids?: boolean
  /** VEW-116: which rooms are labelled (`--labels`), as given: rooms, units or none. */
  readonly labels?: string
  /** The look's name, as given. */
  readonly look?: string
  /** WRT-7: the display's unit and decimal mark, as given. */
  readonly units?: string
  readonly decimal?: string
  /** SHT-7: the parts to leave off, as given: words joined by commas. */
  readonly hide?: string
  /** SHT-7: how rooms are filled, as given. */
  readonly colour?: string
  /** SHT-7: add a key the plan does not ask for. */
  readonly key?: boolean
  /** MSG-11: the language Grid's own words on the drawing are in (`--lang`), as given. */
  readonly lang?: string
  /** LVL-9: the line to cut a section along, as given (`x1,y1:x2,y2`). */
  readonly section?: string
  /** SHT-34: every `--section` given, in order, each `[<letter>[ <title>]=]x1,y1:x2,y2`; `section` alone when left out. */
  readonly sections?: readonly string[]
  /** LVL-9: the side the section looks toward, as given. */
  readonly toward?: string
  /** LVL-9: the marks to add to a floor plan, as given: words joined by commas. */
  readonly marks?: string
  /** VEW-85: the site plan instead of a floor plan. */
  readonly site?: boolean
  /** VEW-85: the site faint under the floor plan. */
  readonly withSite?: boolean
  /** VEW-105: the paper scale a floor plan is drawn at (`1:100`), and the paper it is laid out for (`A3`), as given. */
  readonly paperScale?: string
  readonly paper?: string
  /** SHT-45: the stacking diagram instead of a floor plan. */
  readonly stack?: boolean
  /** SHT-40: the state of the building an elevation or a section is drawn in, as given. */
  readonly state?: string
}

/** LVL-9: what `--section`, `--toward` and `--marks` ask for, read. */
export interface SectionAsked {
  /** The section to draw, when the picture is a section. */
  readonly section: SectionLine | null
  /** SHT-34: the section's own letter and title, when `--section` gave them. */
  readonly named?: { readonly label: string; readonly title?: string }
  /** The marks on a floor plan, when any are asked for. */
  readonly marks: DrawingMarksAsked | null
  /** SHT-27: the access marks are asked for, added once the plan and its brief are read. */
  readonly access: boolean
  /** ARE-15: the schedules' marks are asked for, added once the plan is read. */
  readonly schedule: boolean
  /** VEW-89: a section's dimension chains are left off (`--hide dimensions`). */
  readonly noChains?: true
}

/** What a drawn file is: a picture file's text or bytes, and the doors drawn as undecided. */
export interface DrawnFile {
  readonly file: string | Uint8Array
  readonly pixelToMetres?: PixelTransform
  readonly undecidedDoors: readonly string[]
  /** LVL-9: what a section took that the plan does not state, for standard error, when the file is one. */
  readonly sectionNote?: string | null
  /** HND-10: the line on the plan's trace image, for standard error, when a floor plan is drawn and the plan names one. */
  readonly traceNote?: string | null
  /** VEW-105: how a floor plan at a paper scale was drawn and prints, for standard error. */
  readonly paperNote?: string | null
}

/** CMD-25: the picture asked for is a PNG, whichever kind: a floor plan, the model, a saved view, a facade or a section. */
export function drawsPng(request: DrawRequest): boolean {
  return request.png || request.threeD === true
}

/**
 * CMD-27: the format follows the `--out` extension when no format is named: a `.png` file is a PNG
 * without `--png`. `--3d` and `--view` are PNGs already; an extension that clashes with a named
 * format is refused by `checkDrawRequest`.
 */
export function drawFormat<R extends DrawRequest>(request: R): R {
  if (request.png || request.threeD || request.out === undefined) return request
  return request.out.toLowerCase().endsWith('.png') ? { ...request, png: true } : request
}

/** CMD-25: said when a PNG would go to a terminal. */
export const PNG_TO_TERMINAL = 'A PNG is not shown in a terminal: name a file with --out, or send the output to a file or another program.'

/** The look `grid draw` uses when none is named: a file to hand on. */
export const DRAW_LOOK: LookName = 'technical'

/** MOD-4: the two looks a 3D picture takes, as `grid_view kind=3d` does: the working model, and a picture to show a person. */
export const STILL_LOOKS = ['light', 'presentation'] as const
export type StillLook = (typeof STILL_LOOKS)[number]

/** MOD-4: the look asked for a 3D picture (`--3d` or `--view`), or none; `checkDrawRequest` has refused any other. */
export function stillLookOf(request: Pick<DrawRequest, 'look' | 'threeD' | 'view'>): StillLook | undefined {
  const drawsStill = request.threeD === true || request.view !== undefined
  return drawsStill && (STILL_LOOKS as readonly (string | undefined)[]).includes(request.look) ? (request.look as StillLook) : undefined
}

/**
 * LVL-9: reads `--section`, `--toward` and `--marks`, and refuses, by name, an option that means
 * nothing with them: a section cuts every floor and has no plan labels, keys or ids.
 */
export function sectionAsked(request: DrawRequest): SectionAsked {
  // SHT-34: --section given more than once, or with its own letter or title.
  const texts = request.sections ?? (request.section === undefined ? [] : [request.section])
  if (request.toward !== undefined && texts.length === 0) throw new UsageError('--toward says which way a section looks: add --section, or leave --toward out.')
  const words = request.marks === undefined ? null : readMarks(request.marks.split(',').map((w) => w.trim()).filter((w) => w.length > 0))
  for (const [given, flag] of [[texts[0], '--section'], [request.marks, '--marks']] as const) {
    if (request.view !== undefined && given !== undefined) throw new UsageError(`${flag} is for a drawing, not a saved view of the 3D model: leave ${flag} or --view out.`)
    if (request.threeD && given !== undefined) throw new UsageError(`${flag} is for a drawing, not the 3D model: leave ${flag} or --3d out.`)
  }
  if (words?.has('section') && texts.length === 0) throw new UsageError('--marks section draws the line of a section on the plan: add --section with the line, or leave section out of --marks.')
  const named = texts.some((text) => text.includes('='))
  const cuts = named || texts.length > 1 ? readSectionOptions(texts, towardOf(request.toward)) : null
  const line = cuts !== null ? cuts[0]!.line : texts[0] === undefined ? null : readSectionOption(texts[0], towardOf(request.toward))
  if (cuts !== null && cuts.length > 1 && !words?.has('section')) throw new UsageError(say('en', 'view.sections.drawOne'))
  if (line !== null && !words?.has('section')) {
    if (words !== null) throw new UsageError('--marks marks a floor plan, and --section draws a section: add section to --marks to draw the plan with the section\'s line on it, or leave --marks out.')
    // VEW-89: a section takes --hide dimensions, to leave its dimension chains off, and nothing else to hide.
    const noChains = request.hide !== undefined && request.hide.split(',').map((w) => w.trim()).filter((w) => w.length > 0).join(',') === 'dimensions'
    for (const [given, flag] of [[request.floor, '--floor'], [noChains ? undefined : request.hide, '--hide'], [request.key || undefined, '--key'], [request.ids || undefined, '--ids'], [request.labels, '--labels'], [request.units, '--units'], [request.decimal, '--decimal']] as const) {
      if (given !== undefined) throw new UsageError(`${flag} is for a floor plan; a section cuts every floor and writes its levels in metres: leave ${flag} or --section out.`)
    }
    const own = cuts === null ? {} : { named: { label: cuts[0]!.label, ...(cuts[0]!.title === undefined ? {} : { title: cuts[0]!.title }) } }
    return { section: line, ...own, marks: null, schedule: false, access: false, ...(noChains ? { noChains: true as const } : {}) }
  }
  const marks = words === null ? null : cuts === null ? marksAsked(words, line) : { ...marksAsked(words, null), sections: cuts }
  return { section: null, marks, schedule: words?.has('schedule') === true, access: words?.has('access') === true }
}

/** Checks the options against each other, before the plan is read. */
export function checkDrawRequest(request: DrawRequest): { scale: number; look: LookName } {
  if (request.floorView !== undefined) checkFloorViewDraw(request)
  if (request.view !== undefined && request.floor !== undefined) throw new UsageError('--view draws the floors its camera was saved with: leave --floor or --view out.')
  // A still is always a PNG, so --png would say nothing.
  if (request.threeD && request.png) throw new UsageError('--png does nothing with --3d, which always draws a PNG: leave --png out.')
  checkCameraOptions(request, request.threeD === true, request.view !== undefined)
  if (request.facade !== undefined) checkFacadeRequest(request)
  if (request.site === true || request.withSite === true) checkSiteRequest(request)
  if (request.stack === true) checkStackRequest(request)
  // SHT-45: a section and a facade are coloured by use only.
  if ((request.section !== undefined || request.facade !== undefined) && request.colour !== undefined && request.colour !== 'use' && request.marks === undefined) {
    throw new UsageError(say('en', 'draw.side.colour', { given: JSON.stringify(request.colour) }))
  }
  labelledOf(request.labels)
  if (request.threeD && request.labels !== undefined) throw new UsageError('--labels sets the room labels of a floor plan, not the 3D model: leave --labels or --3d out.')
  // SHT-40: before or after the work, for an elevation or a section only.
  if (request.state !== undefined) {
    if (request.state !== 'before' && request.state !== 'after') throw new UsageError(`--state takes before or after: got ${JSON.stringify(request.state)}.`)
    if (request.facade === undefined && sectionAsked(request).section === null) throw new UsageError('--state draws an elevation or a section in a state of the building: add --facade or --section, or leave --state out.')
  }
  if (request.threeD && request.ids) throw new UsageError('--ids draws the ids on a floor plan, not on the 3D model: leave --ids or --3d out.')
  // MOD-4: a 3D picture takes the working model's look or the presentation look, as grid_view does.
  if ((request.threeD || request.view !== undefined) && request.look !== undefined && stillLookOf(request) === undefined) throw new UsageError('--look with --3d or --view takes light or presentation.')
  if (request.threeD && (request.units !== undefined || request.decimal !== undefined)) throw new UsageError('--units and --decimal write the labels of a floor plan, not the 3D model: leave them or --3d out.')
  if (request.units !== undefined && !(DISPLAY_UNITS as readonly string[]).includes(request.units)) throw new UsageError(`--units takes one of ${DISPLAY_UNITS.join(', ')}.`)
  if (request.decimal !== undefined && request.decimal !== 'point' && request.decimal !== 'comma') throw new UsageError('--decimal takes point or comma.')
  for (const [given, flag] of [[request.hide, '--hide'], [request.colour, '--colour'], [request.key || undefined, '--key']] as const) {
    if (request.threeD && given !== undefined) throw new UsageError(`${flag} is for a floor plan, not the 3D model: leave ${flag} or --3d out.`)
  }
  paperAskOf(request)
  // SHT-45: a stacking diagram's colours are its own, checked above.
  drawShowOf(request.stack === true ? { ...request, colour: undefined } : ownColour(request))
  const { section } = request.facade !== undefined ? { section: null } : sectionAsked(request)
  if (request.frame !== undefined && ((request.frame !== 'building' && request.frame !== 'floor') || request.threeD || request.facade !== undefined || section !== null)) {
    throw new UsageError(say('en', 'view.frame.refusal'))
  }
  const look = (request.look ?? DRAW_LOOK) as LookName
  // MOD-4: a still's look is read by `stillLookOf`; it is no drawing look, so these two refusals are not for it.
  const stillLook = stillLookOf(request) !== undefined
  // SHT-10: a file is always drawn on light paper, so the screen's dark look is refused by name.
  // SHT-10 adds one sentence here (ownWords.test.ts).
  if (!stillLook && (LOOK_NAMES as readonly string[]).includes(look) && !FILE_LOOK_NAMES.includes(look)) {
    throw new UsageError(`--look ${look} is the screen's dark theme, and a file is always drawn on light paper: use one of ${FILE_LOOK_NAMES.join(', ')}.`)
  }
  if (!stillLook && !(FILE_LOOK_NAMES as readonly string[]).includes(look)) {
    throw new UsageError(`--look ${JSON.stringify(request.look)} is not a look Grid draws: use one of ${FILE_LOOK_NAMES.join(', ')}.`)
  }
  const png = request.png || request.threeD === true
  const extension = png ? '.png' : '.svg'
  if (request.out !== undefined && !request.out.toLowerCase().endsWith(extension)) {
    const named = request.threeD ? (request.view !== undefined ? '--view' : '--3d') : '--png'
    throw new UsageError(png
      ? `${named} draws a PNG, and --out ${JSON.stringify(request.out)} does not end in .png: name a .png file${named === '--png' ? ', or leave --png out and name a .svg file' : ''}.`
      : `--out ${JSON.stringify(request.out)} does not end in .svg or .png: name a .svg file for an SVG, or a .png file for a PNG.`)
  }
  const drawn = stillLook ? DRAW_LOOK : look
  if (request.scale === undefined) return { scale: 1, look: drawn }
  if (!png) throw new UsageError('--scale only applies to a PNG: add --png or --3d, or leave --scale out.')
  const max = request.threeD ? MAX_SCALE_3D : MAX_SCALE
  const scale = Number(request.scale)
  if (!/^\d*\.?\d+$/.test(request.scale) || !(scale > 0) || scale > max) {
    throw new UsageError(`--scale takes a number above 0 and up to ${max}${request.threeD ? ' with --3d' : ''}: got ${JSON.stringify(request.scale)}.`)
  }
  return { scale, look: drawn }
}

/**
 * VEW-105: what `--paper-scale` and `--paper` ask for, read and checked, or null when neither is
 * given. A floor plan only: refused by name beside a picture of another kind.
 */
export function paperAskOf(request: DrawRequest): PaperAsk | null {
  if (request.paperScale === undefined && request.paper === undefined) return null
  const flag = request.paperScale !== undefined ? '--paper-scale' : '--paper'
  const section = request.section !== undefined && !(request.marks ?? '').split(',').map((w) => w.trim()).includes('section')
  const others: [unknown, string][] = [[request.view, '--view'], [request.threeD || undefined, '--3d'], [request.facade, '--facade'], [section || undefined, '--section'], [request.site || undefined, '--site']]
  for (const [given, other] of others) {
    if (given !== undefined) throw new UsageError(say('en', 'view.paper.drawOnly', { flag, other }))
  }
  const scale = request.paperScale === undefined ? undefined : readPaperScale(request.paperScale)
  if (scale === null) throw new UsageError(say('en', 'view.paper.flag', { flag: '--paper-scale', values: PAPER_SCALE_TEXTS.join(', '), given: JSON.stringify(request.paperScale) }))
  const paper = request.paper === undefined ? undefined : readPaper(request.paper)
  if (paper === null) throw new UsageError(say('en', 'view.paper.flag', { flag: '--paper', values: PAPER_NAMES.join(', '), given: JSON.stringify(request.paper) }))
  return { ...(scale === undefined ? {} : { scale }), ...(paper === undefined ? {} : { paper }) }
}

/**
 * LVL-8: a facade is one side of the whole building, in elevation: it takes the side, and how it is
 * drawn and written (--look, --png, --scale, --out), and refuses what belongs to a floor plan or
 * to the 3D model, by name.
 */
function checkFacadeRequest(request: DrawRequest): void {
  const side = request.facade!
  if (!(FACADE_SIDES as readonly string[]).includes(side)) {
    throw new UsageError(`--facade ${JSON.stringify(side)} is not a side Grid draws: use one of ${FACADE_SIDES.join(', ')}, the sides of the drawing (north is its top).`)
  }
  if (request.view !== undefined) throw new UsageError('--facade draws one side of the building and --view a saved view of the model: give one of them.')
  if (request.threeD) throw new UsageError('--facade draws one side of the building and --3d the model: give one of them.')
  if ((request.section ?? request.sections?.[0]) !== undefined) throw new UsageError('--facade draws one side of the building and --section a cut through it: give one of them.')
  if (request.floor !== undefined) throw new UsageError('--floor picks a floor plan; a facade shows every floor at its level: leave --floor or --facade out.')
  const planOnly: [unknown, string][] = [[request.ids || undefined, '--ids'], [request.labels, '--labels'], [request.key || undefined, '--key'], [request.units, '--units'], [request.decimal, '--decimal']]
  for (const [given, flag] of planOnly) {
    if (given !== undefined) throw new UsageError(`${flag} is for a floor plan, not a facade: leave ${flag} or --facade out.`)
  }
  facadeChainsAsked(request)
}

/**
 * SHT-33: the dimension chains a facade is drawn with: its levels, height and width, with the
 * doors' and windows' for `--marks openings`; none for `--hide dimensions`. Any other word is
 * refused by name.
 */
export function facadeChainsAsked(request: Pick<DrawRequest, 'hide' | 'marks'>): FacadeChainOptions | null {
  const words = (given: string | undefined): string[] => given === undefined ? [] : given.split(',').map((w) => w.trim()).filter((w) => w.length > 0)
  const hide = words(request.hide)
  const marks = words(request.marks)
  if (request.hide !== undefined && hide.join(',') !== 'dimensions') throw new UsageError('--hide with --facade takes dimensions only, to leave its dimension chains off: the other parts are a floor plan\'s.')
  if (request.marks !== undefined && marks.join(',') !== 'openings') throw new UsageError('--marks with --facade takes openings only, to add the doors\' and windows\' sizes, sills and heads to its dimension chains.')
  if (hide.length > 0 && marks.length > 0) throw new UsageError('--marks openings adds to the dimension chains that --hide dimensions leaves off: give one of them.')
  return hide.length > 0 ? null : marks.length > 0 ? { openings: true } : {}
}

/**
 * VEW-85: a site plan is the whole site from above: it takes how it is drawn and written, and
 * refuses what picks a floor or belongs to another picture, by name. The site under a floor is
 * for a floor plan only.
 */
function checkSiteRequest(request: DrawRequest): void {
  const flag = request.site === true ? '--site' : '--with-site'
  if (request.site === true && request.withSite === true) throw new UsageError('--site draws the site plan, and --with-site the site under a floor plan: give one of them.')
  const others: [unknown, string][] = [[request.threeD || undefined, request.view !== undefined ? '--view' : '--3d'], [request.facade, '--facade'], [request.section ?? request.sections?.[0], '--section']]
  const planOnly: [unknown, string][] = request.site === true ? [[request.floor, '--floor'], [request.frame, '--frame'], [request.ids || undefined, '--ids'], [request.labels, '--labels'], [request.hide, '--hide'], [request.colour, '--colour'], [request.key || undefined, '--key'], [request.marks, '--marks']] : []
  for (const [given, other] of [...others, ...planOnly]) {
    if (given !== undefined) throw new UsageError(`${other} does not go with ${flag}: leave one of them out.`)
  }
}

/** SHT-40: the state `--state` asks an elevation or a section to be drawn in, checked by `checkDrawRequest`. */
const stateOf = (request: DrawRequest): { readonly state?: PlanState } => (request.state === 'before' || request.state === 'after' ? { state: request.state } : {})

/**
 * SHT-45: a stacking diagram is every floor of the building: it takes its colour and how it is
 * drawn and written, and refuses what picks a floor or belongs to another picture, by name.
 */
function checkStackRequest(request: DrawRequest): void {
  const others: [unknown, string][] = [[request.threeD || undefined, request.view !== undefined ? '--view' : '--3d'], [request.facade, '--facade'], [request.section, '--section'], [request.toward, '--toward'], [request.site || undefined, '--site'], [request.withSite || undefined, '--with-site'], [request.floor, '--floor'], [request.frame, '--frame'], [request.ids || undefined, '--ids'], [request.hide, '--hide'], [request.key || undefined, '--key'], [request.marks, '--marks']]
  for (const [given, flag] of others) {
    if (given !== undefined) throw new UsageError(say('en', 'draw.stack.with', { flag }))
  }
  if (request.colour !== undefined && !(STACK_COLOURS as readonly string[]).includes(request.colour)) throw new UsageError(say('en', 'draw.stack.colour', { given: JSON.stringify(request.colour) }))
}

/**
 * The picture `grid draw` writes. HND-10: with the project the plan was read from, a floor plan
 * draws the plan's trace image under it, read from the project folder (`readTrace`).
 */
export async function drawFile(read: LoadedPlan, request: DrawRequest, scale: number, look: LookName = DRAW_LOOK, project?: Project): Promise<DrawnFile> {
  // MSG-11: the language asked for, else the plan's own, else English, with its messages loaded.
  const asked = askedLanguage(request.lang)
  const language = await languageFor(asked, read.plan)
  // MSG-22: the floor the plan names in no list, named in the drawing's language.
  const loaded = spokenPlan(read, language)
  const render = async (picture: Picture, space: PixelTransform['space']): Promise<Pick<DrawnFile, 'file' | 'pixelToMetres'>> => ({
    file: request.png ? await pictureToPng(picture, { scale }) : pictureToSvg(picture),
    pixelToMetres: pixelTransform(picture, space, { scale: request.png ? scale : 1 }),
  })
  if (request.facade !== undefined) {
    const side = request.facade as FacadeSide
    const tongue = language === 'en' && asked === undefined ? {} : { language }
    // SHT-45: each face tinted by the use of the room behind it, with --colour use.
    // SHT-33: its dimension chains unless --hide dimensions, the doors' and windows' with --marks openings.
    const chains = facadeChainsAsked(request)
    return { ...await render(facadePicture(loaded.plan, { side, look, ...tongue, ...(request.colour === 'use' ? { colourBy: 'use' as const } : {}), ...stateOf(request), ...(chains === null ? {} : { dimensions: chains }) }), 'facade'), undecidedDoors: [] }
  }
  // SHT-45: the stacking diagram, every floor a band at its level.
  if (request.stack === true) {
    if (stackDiagram(loaded.plan).columns.length === 0) throw new PlanRefused(say('en', 'draw.stack.nothing', { file: project?.shown(read.file) ?? read.file }))
    const { stackPicture } = await import('@ongrid/viewer/src/picture/stack')
    const tongue = language === 'en' && asked === undefined ? {} : { language }
    const units = request.units === undefined && request.decimal === undefined ? {} : { display: displayFor(request.units, request.decimal, loaded.plan, language) }
    const picture = stackPicture(loaded.plan, { look, colour: (request.colour ?? 'kind') as StackColour, ...tongue, ...units })
    return { file: request.png ? await pictureToPng(picture, { scale }) : pictureToSvg(picture), undecidedDoors: [] }
  }
  // VEW-85: the site plan, with the words in the language asked.
  if (request.site === true) {
    if (sitePlan(loaded.plan).bounds === null) throw new PlanRefused(say('en', 'plan.notAPlan.nothingToDraw', { file: project?.shown(read.file) ?? read.file }))
    const tongue = language === 'en' && asked === undefined ? {} : { language }
    const units = request.units === undefined && request.decimal === undefined ? {} : { display: displayFor(request.units, request.decimal, loaded.plan, language) }
    return { ...await render(sitePlanPicture(loaded.plan, { look, ...tongue, ...units }), 'plan'), undecidedDoors: [] }
  }
  const drawing = sectionAsked(request)
  if (drawing.section !== null) {
    // Loaded only for a section. MSG-11: its words in the language asked for, else the plan's own.
    const { drawSection } = await import('../draw/drawSection')
    const tongue = language === 'en' && asked === undefined ? {} : { language }
    const chainsOff = { ...(drawing.noChains === true ? { dimensions: false } : {}), ...(request.colour === 'use' ? { colourBy: 'use' as const } : {}) }
    const named = drawing.named ?? {}
    const drawn = await drawSection(loaded.plan, drawing.section, request.png ? { format: 'png', look, scale, ...tongue, ...chainsOff, ...named, ...stateOf(request) } : { format: 'svg', look, ...tongue, ...chainsOff, ...named, ...stateOf(request) })
    return { file: drawn.file, pixelToMetres: drawn.pixelToMetres, undecidedDoors: [], sectionNote: drawn.note }
  }
  // VEW-122: a floor view draws its own floor.
  const floor = floorOption(loaded.plan, request.floorView?.floor ?? request.floor)
  if (request.view !== undefined) {
    const saved = findView(loaded.plan.views, request.view)
    if (saved === null) {
      const names = (loaded.plan.views ?? []).slice(0, 20).map((v) => JSON.stringify(v.name))
      throw new UsageError(`--view names no view saved with this plan. ${names.length === 0 ? 'It has no saved views.' : `Its views: ${names.join(', ')}.`}`)
    }
    const { drawStill } = await import('../draw/drawStill')
    const shown = stillLookOf(request)
    const camera = cameraRecord(loaded.plan, viewSetting(saved))
    // MOD-4: a saved view framed in portrait is drawn standing up in the presentation look, as grid_view draws it.
    const { DEFAULT_STILL_HEIGHT, DEFAULT_STILL_WIDTH } = await import('@ongrid/viewer/src/still')
    const size = shown !== 'presentation' || camera.aspectRatio >= 1 ? {} : { width: DEFAULT_STILL_HEIGHT, height: DEFAULT_STILL_WIDTH }
    return { file: await drawStill(loaded.plan, { camera, ...size, scale, ...(shown === undefined ? {} : { look: shown }) }), undecidedDoors: [] }
  }
  if (request.threeD) {
    // Loaded only for a still: it brings Three and React with it.
    const { drawStill } = await import('../draw/drawStill')
    const shown = stillLookOf(request)
    // MOD-4: a presentation still looks lower, so the sky shows, unless a tilt or a side above is asked, as grid_view does.
    const lower = shown === 'presentation' && request.tilt === undefined && request.from !== 'above'
    const asked = lower ? { ...request, tilt: String(limit('presentationTilt')) } : request
    // VEW-111: a camera asked for (--from, --tilt, --distance) is taken as grid_view takes it, and a presentation still always has one.
    const camera = hasCameraOption(asked) ? drawCamera(loaded.plan, asked, floor) : undefined
    // A camera framed in portrait (a tower) is drawn standing up, as grid_view draws it.
    const { DEFAULT_STILL_HEIGHT, DEFAULT_STILL_WIDTH } = await import('@ongrid/viewer/src/still')
    const size = shown !== 'presentation' || camera === undefined || camera.aspectRatio >= 1 ? {} : { width: DEFAULT_STILL_HEIGHT, height: DEFAULT_STILL_WIDTH }
    return { file: await drawStill(loaded.plan, { focus: floor ?? null, ...(camera === undefined ? {} : { camera }), ...size, scale, ...(shown === undefined ? {} : { look: shown }), ...(language === 'en' ? {} : { language }) }), undecidedDoors: [] }
  }
  const display = request.units === undefined && request.decimal === undefined && asked === undefined ? undefined : displayFor(request.units, request.decimal, loaded.plan, language)
  const labelled = labelledOf(request.labels)
  const labels = { ...(request.ids || display || labelled ? { labels: { ...(request.ids ? { ids: true } : {}), ...(display ? { display } : {}), ...(labelled ? { labelled } : {}) } } : {}), ...paintedShow(loaded, request, resolveFloor(loaded.plan, floor)), ...(drawing.marks === null ? {} : { marks: markedFor(drawing, loaded, read.file, language, project) }) }
  // What went wrong, numbered as `grid check` numbers it, marked on the drawing (MSG-8).
  // VEW-15: from the file's text and its base, as `grid check` reads them, so the fields the reading adds are no notes.
  const faults = inspectPlan(loaded.text ?? loaded.plan, { ...(language === 'en' ? {} : { language, ...(loaded.plan.display?.decimal ? { decimal: loaded.plan.display.decimal } : {}) }), ...(loaded.base === undefined ? {} : { base: loaded.base.plan }) }).lines
  // CMD-45: a plan with nothing in it is refused, not drawn as a blank page.
  if (nothingToDraw(loaded.plan, faults)) throw new PlanRefused(say('en', 'plan.notAPlan.nothingToDraw', { file: project?.shown(read.file) ?? read.file }))
  // HND-10: the plan's trace image under the floor drawn, and its line for standard error.
  const shown = resolveFloor(loaded.plan, floor)
  const trace = project === undefined ? null : readTrace(project, loaded.plan, shown, language)
  const shared = request.frame !== 'floor' && planFloors(loaded.plan).length > 1
  const traceOn = traceFloor(loaded.plan).floor
  const buildingTrace = shared && project !== undefined && traceOn !== shown
    ? readTrace(project, loaded.plan, traceOn, language).picture
    : trace?.picture
  const site = request.withSite === true ? { site: true } : {}
  const frame = shared
    ? buildingPictureFrame(loaded.plan, { look, ...labels, ...site, ...(buildingTrace ? { trace: buildingTrace } : {}) })
    : undefined
  const options = { floor, look, faults, ...labels, ...site, ...(trace?.picture ? { trace: trace.picture } : {}), ...(frame ? { frame } : {}) }
  // VEW-122: a floor view's own annotations only, and its turn.
  const shownPlan = request.floorView === undefined ? loaded.plan : viewedPlan(loaded.plan, request.floorView)
  // VEW-105: at a paper scale, on a paper, with its band; refused, naming what fits, when the paper is too small.
  const paper = paperAskOf(request)
  const onPaper = paper === null ? null : paperPicture(shownPlan, options, paper)
  const picture = onPaper?.picture ?? planPicture(shownPlan, options)
  const paperNote = onPaper === null ? null : planPaperLines(onPaper, request.png ? scale : 1).join(' ')
  const turn = request.floorView?.turn ?? 0
  if (turn !== 0) {
    const turned = await render(turnedPicture(picture, turn, { keepWidth: true }), 'plan')
    const centre = { x: picture.view.x + picture.view.width / 2, y: -(picture.view.y + picture.view.height / 2) }
    return { ...turned, pixelToMetres: turnedTransform(turned.pixelToMetres!, centre, turn), undecidedDoors: picture.undecidedDoors, traceNote: trace?.line ?? null, paperNote }
  }
  return { ...await render(picture, 'plan'), undecidedDoors: picture.undecidedDoors, traceNote: trace?.line ?? null, paperNote }
}

/** VEW-105: a floor plan on a paper, a paper too small refused as the command refuses. */
function paperPicture(plan: LoadedPlan['plan'], options: Parameters<typeof planPicture>[1], ask: PaperAsk): PlanPaperPicture {
  try {
    return planPaperPicture(plan, options ?? {}, ask)
  } catch (error) {
    if (error instanceof PaperDoesNotFit) throw new UsageError(error.message)
    throw error
  }
}

/** CMD-94: the request with `--colour` kept only when it is one of the drawing's own ways (use, finish); any other word is a field. */
function ownColour<R extends { readonly colour?: string }>(request: R): R {
  return request.colour === undefined || (COLOUR_BY as readonly string[]).includes(request.colour) ? request : { ...request, colour: undefined }
}

/**
 * CMD-94: what the floor plan shows, and with `--colour` naming a field or fact, each part of the
 * floor coloured by its value, as grid_view colours it (`paintByField`). A name the plan has no
 * field or fact for is refused with the nearest.
 */
function paintedShow(loaded: LoadedPlan, request: DrawRequest, floor: string): DrawShow {
  const drawn = drawShowOf(ownColour(request))
  if (request.colour === undefined || (COLOUR_BY as readonly string[]).includes(request.colour)) return drawn
  try {
    const ask = askPlan(surveyPlan(loaded.plan))
    const painted = paintByField(ask, floor, fieldOf(ask, request.colour, '--colour'))
    return { ...drawn, show: { ...drawn.show, paint: painted.paint, paintKey: painted.key } }
  } catch (error) {
    if (error instanceof QueryRefused) throw new UsageError(error.message)
    throw error
  }
}

/** ARE-15 and SHT-27: the marks asked for, with the schedules' and the access measurements' added from the plan read. */
function markedFor(drawing: SectionAsked, loaded: LoadedPlan, planFile: string, language: string, project: Project | undefined): DrawingMarksAsked {
  const marks = drawing.schedule ? withScheduleMarks(drawing.marks!, loaded.plan) : drawing.marks!
  return drawing.access ? withAccessMarks(marks, project, planFile, loaded.plan, language) : marks
}

/** The line `grid draw` prints on standard error for doors drawn as undecided, or `null`. */
export function undecidedNote(ids: readonly string[]): string | null {
  if (ids.length === 0) return null
  const list = ids.map((id) => JSON.stringify(id)).join(', ')
  return `Drew ${ids.length === 1 ? 'a door' : `${ids.length} doors`} with no stated swing as undecided, a dashed line and "?": ${list}. Set each one's hinge and swing in the plan.\n`
}

