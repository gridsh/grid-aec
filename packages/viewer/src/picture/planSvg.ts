/**
 * A plan as a picture: one floor, drawn whole, as an SVG file.
 *
 * No browser, no running app and no stylesheet: the colours, line widths and font are written
 * on each element. The elements are the ones the app's 2D view draws for the same plan, size
 * and look (`planScene`), byte for byte; the file only adds its own `<svg>` root and a sheet
 * of paper behind them.
 *
 * Pure: no DOM, no React. For PNG, see `drawPlan` in the `grid-aec` package.
 */
import { METRES, showArea, shownAreaUnit, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Bounds, Dimension, DrawingMarks, DrawingMarksAsked, PlanDrawing } from '@ongrid/floorplan/geometry'
import {
  boundsWithDimensions,
  buildDimensions,
  buildFloorPlan,
  computeBounds,
  drawingMarks,
  floorLevelOf,
  levelText,
  limit,
  titlesNameLevels,
  marksExtent,
  floorAbove,
  flowKindOf,
  isPointKind,
  materialHatch,
  materialHatched,
  openingSymbol,
  planAreaFigures,
  planFlats,
  planFlatTypes,
  planFloors,
  planForFloor,
  planWallMaterials,
  resolveFloor,
  sitePlan,
  tracePlacement,
  validateFloorDoorSweeps,
  withPatterns
} from '@ongrid/floorplan/geometry'
import type { TracePlacement } from '@ongrid/floorplan/geometry'
import type { DoorHanding } from '../canvas2d/doorHanding'
import type { LabelStyle } from '../canvas2d/labelPlacement'
import { doorHandingOf } from '../canvas2d/doorHanding'
import type { Viewport } from '../canvas2d/viewport'
import { FRAME_MARGIN, fitTo, viewBoxOf } from '../canvas2d/viewport'
import { sitePlanNodes } from './sitePlan'
import { footprintKey, footprintNodes, footprintsAsked, footprintTypes, withoutFlatInsides } from './footprints'
import type { Look, LookName, PlanLook } from './look'
import { LOOKS, detailShown, fileLook, lengthText, lineMetres, toLook } from './look'
import { drawnHanding, planScene, roomKeyOf, type SceneShade } from './scene'
import type { FaultLine, PictureKey } from './faults'
import { faultKey, faultsOnFloor } from './faults'
import { keyEntries, northArrowNode, numberedNotes, roomKeyBand, stackBands, tagKeyEntries, writingBand } from './writing'
import { clearElevationMarks, drawingMarkNodes } from './drawingMarks'
import { framedByLayout, layoutMarks, markObstacles } from './markLayout'
import { drawnWallTagsOn } from '@ongrid/floorplan/geometry/wallTags'
import { ROOM_USES } from '@ongrid/floorplan/types/floorplan'
import type { SvgNode } from './svgNode'
import { modelLineNodes, planModelOutlines, wordBoxes, type ModelLines } from './modelLines'
import { el, toSvg } from './svgNode'
import { ENGLISH_WORDS, drawingText, saidText, wordsOf, type DrawingWords } from './words'

export interface PictureOptions {
  /** Which floor to draw. Unset, or a floor the plan does not have, means its ground floor. */
  readonly floor?: string | null
  /**
   * The line crate to outline the cut walls with, from the building's 3D model exactly as the
   * plan's cut passes through it (`modelLines.ts`); left out or none, the walls' own outlines.
   */
  readonly lines?: ModelLines
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /**
   * Height in pixels. By default it follows the floor's shape, between 0.4 and 2.5 times the
   * width, so the plan fills the picture.
   */
  readonly height?: number
  /**
   * A named look (SHT-1): `working` (the default: the screen and every picture an agent gets),
   * `technical` (black on white with lines in millimetres on paper, for sheets and files to hand
   * on) or `dark`. `light` is the older name for `working`. Or a look, or colours, of your own.
   */
  readonly look?: LookName | 'light' | Look | PlanLook
  /**
   * N in the output scale 1:N, for a look whose lines are in millimetres on paper: its pen set
   * and its line widths follow it. Left out, it is the picture's own, each pixel a CSS pixel
   * (96 to the inch) on paper.
   */
  readonly paperScale?: number
  /** The overall and room dimensions. On by default. */
  readonly showDimensions?: boolean
  /**
   * SHT-6: each room's own width and depth (its room dimensions), when the dimensions are shown.
   * On by default; off leaves the dimensions outside the plan only.
   */
  readonly roomSizes?: boolean
  /** How the room tags read: capitals, room numbers, how the area is rounded. Plain by default. */
  readonly labels?: LabelStyle
  /**
   * The part of the floor to frame, in plan metres (VEW-6: a crop or a zoom onto one room). The
   * whole floor and its dimensions when left out. Labels and lines keep their size in pixels.
   */
  readonly frame?: Bounds
  /**
   * What went wrong (MSG-8): every line of the plan's result record (`inspectPlan` in
   * `@ongrid/rules`), in its order. The lines on the floor drawn get a numbered mark on their
   * part, with their words beside it, and are listed under the drawing by the same numbers.
   * None by default.
   */
  readonly faults?: readonly FaultLine[]
  /**
   * SHT-7: what the picture shows. Each is on by default: `title` and `key` (the plan's own, in
   * the band under the drawing; `key: true` adds a key the plan does not ask for), `notes`,
   * `sketch`, `areas`, `swings`, `warnings` (door warnings and MSG-8's marks and list) and
   * `above` (SHT-11: the dashed outline of the floor above).
   * `colourBy: 'use'` fills each room by its use, SHT-10's `colourBy: 'finish'` by its floor
   * finish (CNT-15), and either puts what each fill stands for in the key, which is then drawn
   * unless `key: false` leaves it off. So is the key of a drawing whose walls are hatched by
   * their material (SHT-10's detail, at 1:50 and larger).
   */
  readonly show?: PictureShow
  /**
   * MSG-11: the language Grid's own words on the picture are written in (its key, its list of
   * what to look at, its label), with that language's decimal mark unless the display states
   * one. The display's own language when left out (`labels.display`, else the plan's
   * `display`), else English. Room names and the plan's own words are drawn as written.
   */
  readonly language?: Language
  /**
   * LVL-9: the marks for the plan's other drawings: `section`, a section's cut line with the way it
   * looks; `elevations`, a mark outside each main side looking at the building; `levels`, each
   * room's floor level; ARE-15's `schedule`, each room's and opening's mark in the schedules, by
   * id; SHT-72's `interiors`, a mark in each room whose walls are drawn in interior elevation.
   * None by default.
   */
  readonly marks?: DrawingMarksAsked
  /**
   * HND-10 (C31): the plan's trace image, read by the caller: the picture itself, as a `data:`
   * address of a PNG or a JPEG, and its size in pixels. It is drawn on the floor it lies under,
   * where the plan places it and at its opacity, over the rooms' fills and under every line of the
   * plan, and the view frames it with the drawing. The viewer reads no file and fetches nothing. Not drawn when left out.
   */
  readonly trace?: TracePicture
  /**
   * VEW-85: the site drawn faint under the floor (`sitePlanNodes`): the plot, its things and their
   * labels, the set-back lines, the street edges and every building's footprint, framed with the
   * floor, so an upper floor's plan shows what lies round the building. Off by default.
   */
  readonly site?: boolean
  /**
   * SHT-79: the dimensions drawn, in place of the ones `showDimensions` and `roomSizes` choose:
   * worked out from the floor's drawing by the caller (a drawing part asks for chains by kind and
   * side). Grid's own choice when left out.
   */
  readonly dimensionsOf?: (drawing: PlanDrawing) => readonly Dimension[]
  /**
   * SHT-79: what of the marks asked for (`marks`) is drawn, once they are placed: a drawing part
   * keeps one floor level, or drops the site's spot levels. All of them when left out.
   */
  readonly marksKept?: (marks: DrawingMarks) => DrawingMarks
}

/** HND-10: a trace image as a picture is given it: a PNG or a JPEG as a `data:` address, and its size in pixels. */
export interface TracePicture {
  readonly href: string
  readonly width: number
  readonly height: number
}

/** The only addresses a trace image is drawn from: the picture itself, never a file or the network. */
const TRACE_HREF = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]*={0,2}$/

/** SHT-7: what a picture shows. */
export interface PictureShow {
  readonly title?: boolean
  readonly key?: boolean
  readonly notes?: boolean
  readonly sketch?: boolean
  readonly areas?: boolean
  readonly swings?: boolean
  readonly warnings?: boolean
  readonly above?: boolean
  readonly colourBy?: 'use' | 'finish' | null
  /**
   * CNT-9: parts picked out, by id, each in its colour (`GROUP_COLOURS`, `HIGHLIGHT_COLOUR`), and
   * what each colour stands for in the key, which is then drawn.
   */
  readonly paint?: ReadonlyMap<string, string>
  readonly paintKey?: readonly { readonly colour: string; readonly words: string }[]
  /** CNT-58: shadows the core cast, each a polygon of rings of [x, y] in plan metres, shaded over the floors. */
  readonly shade?: SceneShade
  /**
   * VEW-108: each flat drawn as one footprint with its name and type, tinted by type with a key,
   * its rooms unlabelled and only the overall dimensions drawn, titled a site plan. Left out, when
   * the floor drawn is site-sized and its flats are small against it (`footprintsAsked`); true
   * whenever the floor has flats; false never.
   */
  readonly footprints?: boolean
  /** SHT-67: each wall segment's tag (`drawnWallTagsOn`: SHT-91, the same in every phase), in a box by its middle. Left out, on in the technical look, a drawing to build from, and off in every other. */
  readonly wallTags?: boolean
}

/** A picture before it is written out. */
export interface Picture {
  /** Size in pixels. */
  readonly width: number
  readonly height: number
  /** What part of the plan it shows, in plan metres with y down. */
  readonly view: Viewport
  readonly look: Look
  /** How many rooms it draws, for the picture's description. */
  readonly rooms: number
  /**
   * The doors it draws with the "undecided" mark, by opening id: doors whose hinge or swing the
   * plan does not state, in a look that marks them (`technical`). Empty in any other look.
   */
  readonly undecidedDoors: readonly string[]
  /**
   * The plan's elements: exactly what the app's 2D view draws inside its `<svg>`, and, when the
   * plan states its north, the north arrow in the corner of the view (CNT-3).
   */
  readonly nodes: readonly SvgNode[]
  /**
   * The key under the drawing, when the picture was given faults: `height` more pixels below
   * the plan's `height`. Null otherwise.
   */
  readonly key: PictureKey | null
  /** MSG-11: the language of its own words, for the label and the description. English when left out. */
  readonly language?: Language
  /** What the picture is, for its accessible name: a floor plan's when left out. LVL-8: a facade's; LVL-9: a section's. */
  readonly title?: string
  /**
   * VEW-109: a picture for a program to read (`minimap.ts`): no caption band under it, and no
   * paper behind it when `transparent`. Left out on every other picture.
   */
  readonly plain?: { readonly transparent: boolean }
}

/** The picture's whole height in pixels: the plan and the key under it. */
export function fullHeight(picture: Pick<Picture, 'height' | 'key'>): number {
  return picture.height + (picture.key?.height ?? 0)
}

export const DEFAULT_WIDTH = 1200
const MIN_SHAPE = 0.4
const MAX_SHAPE = 2.5

/** Which way each door of the plan opens, by opening id. */
export function handingsOf(plan: FloorPlan): Map<string, DoorHanding> {
  return new Map(plan.openings.map((opening) => [opening.id, doorHandingOf(opening)]))
}

/**
 * Doors whose swing runs into something (a wall, or another door), with what they say and
 * what they hit, and a wide door with no kind drawn as one leaf (CNT-14). The warnings that only
 * say a value is missing are left out: that door has no symbol, so there is nothing to point at.
 *
 * Only for the floor shown (QAR-7): `slice` is its `planForFloor` and `drawing` the
 * `buildFloorPlan(slice)` the view draws, so nothing is built twice and no other floor is checked.
 */
export function doorWarningsOf(
  slice: FloorPlan,
  drawing: PlanDrawing,
  words: DrawingWords = ENGLISH_WORDS
): Map<string, { messages: string[]; hits: Set<string> }> {
  const byDoor = new Map<string, { messages: string[]; hits: Set<string> }>()
  for (const issue of validateFloorDoorSweeps(slice, drawing, doorHandingOf)) {
    // CNT-14: a wide door drawn as one leaf has its arc to point at, so its question is marked too.
    if (issue.hits.length === 0 && issue.code !== 'opening/wide-single-leaf') continue
    const entry = byDoor.get(issue.id) ?? { messages: [], hits: new Set<string>() }
    // MSG-11: in the drawing's language, from the sentence's key and values.
    const message = saidText(words, issue.message, issue.said)
    if (!entry.messages.includes(message)) entry.messages.push(message)
    issue.hits.forEach((id) => entry.hits.add(id))
    byDoor.set(issue.id, entry)
  }
  return byDoor
}

/** What a door's warning mark says: all its messages, in one line. */
export function warningMessages(
  warnings: ReadonlyMap<string, { readonly messages: readonly string[] }>
): Map<string, string> {
  return new Map([...warnings].map(([id, { messages }]) => [id, messages.join(' ')]))
}

function undecidedIn(drawing: PlanDrawing, handings: ReadonlyMap<string, DoorHanding>): string[] {
  // CNT-14: a door whose kind slides, rolls or lifts is drawn from its kind and is never undecided.
  return drawing.openings.filter((o) => o.type === 'door' && openingSymbol(o, drawnHanding(o, handings.get(o.id))) === null).map((o) => o.id)
}

/**
 * The doors on a floor whose hinge or swing the plan does not state, by opening id: the ones a
 * look that marks them (`technical`) draws as undecided. Unset, or a floor the plan does not
 * have, means its ground floor.
 */
export function undecidedDoorsOf(plan: FloorPlan, floor?: string | null): string[] {
  const slice = planForFloor(withPatterns(plan), resolveFloor(plan, floor))
  return undecidedIn(buildFloorPlan(slice), handingsOf(slice))
}

/** What a plan view frames: the drawing and its dimensions, which sit outside the walls. */
export function framingOf(drawing: PlanDrawing, dimensions: readonly Dimension[]): Bounds {
  // VEW-31: the dimensions as they are drawn, with the grids' names past the chains in their way.
  const layout = layoutMarks(drawing, dimensions)
  return framedByLayout(drawing, boundsWithDimensions(drawing, layout.dimensions), layout)
}

/**
 * SHT-10: the look a picture written to a file or handed to an agent is drawn in: the one asked
 * for, on light paper whatever the screen's theme (`fileLook`): `dark` draws the working look.
 */
export function fileLookOf(look: PictureOptions['look']): Look {
  return fileLook(lookOf(look))
}

/** The look a picture is drawn in. */
export function lookOf(look: PictureOptions['look']): Look {
  if (look === undefined || look === 'light') return LOOKS.working
  if (typeof look === 'string') {
    const named = LOOKS[look]
    if (!named) throw new RangeError(`Grid has no look called ${JSON.stringify(look)}: use working, technical, dark, simple or large`)
    return named
  }
  return toLook(look)
}

function paperScaleOption(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`The paper scale is N in 1:N, a number above 0: got ${value}`)
  return value
}

function pixels(name: string, value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`The picture's ${name} must be a whole number of pixels, at least 1: got ${value}`)
  }
  return value
}

/** The size of the picture: as asked, or a width with a height that follows the plan. */
function sizeOf(framed: Bounds, options: PictureOptions): { width: number; height: number } {
  const width = pixels('width', options.width ?? DEFAULT_WIDTH)
  if (options.height !== undefined) return { width, height: pixels('height', options.height) }
  const shape = framed.width > 0 && framed.height > 0 ? framed.height / framed.width : 0.75
  const clamped = Math.min(Math.max(shape, MIN_SHAPE), MAX_SHAPE)
  return { width, height: Math.max(1, Math.round(width * clamped)) }
}

function framePicture(plan: FloorPlan, options: PictureOptions) {
  const floor = resolveFloor(plan, options.floor)
  // LVL-8: a plan's opening patterns are drawn as the plain openings they expand into.
  const slice = planForFloor(withPatterns(plan), floor)
  const drawing = buildFloorPlan(slice)
  // VEW-108: a site-sized floor's flats as footprints, with the overall sizes only.
  const footprints = footprintsAsked(drawing, options.frame, options.show?.footprints)
  // VEW-76: a look for people draws the overall sizes only, and large print none.
  const people = lookOf(options.look).forPeople
  const dimensions = options.dimensionsOf !== undefined
    ? [...options.dimensionsOf(drawing)]
    : options.showDimensions === false || people?.large === true
      ? []
      : people !== undefined || footprints
        ? buildDimensions(drawing, { chains: false, rooms: false, grids: false })
        : buildDimensions(drawing, { rooms: options.roomSizes !== false })
  const around = framingOf(drawing, dimensions)
  // LVL-9: the marks stand outside the drawing and its dimensions, and the view frames them too.
  const placed = marksOf(plan, floor, drawing, around, options.marks)
  // SHT-79: and only those the caller keeps.
  const asked = placed === null || options.marksKept === undefined ? placed : options.marksKept(placed)
  // HND-10: the trace image under this floor, framed with the drawing so a floor not yet traced shows it whole.
  const trace = traceOf(plan, floor, options.trace)
  // VEW-85: the site under the floor, framed with it.
  const site = options.site === true ? sitePlan(plan) : null
  const frameWith = (marks: DrawingMarks | null): Bounds => {
    const marked = marks === null ? around : withMarks(around, marks)
    const drawn = site?.bounds == null ? marked : computeBounds([marked.min, marked.max, site.bounds.min, site.bounds.max])
    return options.frame ?? (trace === null ? drawn : withTrace(drawn, trace.placement, drawing.walls.length + drawing.rooms.length > 0))
  }
  // VEW-31: an elevation mark stands clear of the chains and the grids' bubbles, which are drawn in
  // pixels: how far apart is in metres at the scale the picture ends up at, which the frame sets.
  // Cleared at the scale before the marks, then again at the scale they gave it.
  let marks = asked
  if (asked !== null && asked.elevations.length > 0) {
    const layout = layoutMarks(drawing, dimensions)
    const drafted = lookOf(options.look).draftedDimensions
    const sizeAt = (framed: Bounds): { width: number; height: number; scale: number } => {
      const size = sizeOf(framed, options)
      return { ...size, scale: fitTo(framed, size.width / size.height).width / size.width }
    }
    let scale = sizeAt(frameWith(asked)).scale
    for (let pass = 0; pass < 2; pass++) {
      marks = clearElevationMarks(asked, markObstacles(drawing, layout, scale, drafted), scale)
      scale = Math.max(scale, sizeAt(frameWith(marks)).scale)
    }
  }
  const framed = frameWith(marks)
  const { width, height } = sizeOf(framed, options)
  return { floor, slice, drawing, dimensions, marks, trace, site, footprints, framed, width, height, view: fitTo(framed, width / height) }
}

/** HND-10: the plan's trace image placed under `floor`, or null when it lies under another or none is given. */
function traceOf(plan: FloorPlan, floor: string, given: TracePicture | undefined): { placement: TracePlacement; picture: TracePicture; opacity: number } | null {
  const image = plan.referenceImage
  if (given === undefined || image === undefined) return null
  if (!TRACE_HREF.test(given.href)) throw new RangeError('A trace image is drawn from a PNG or a JPEG given as a data: address, never from a file or the network')
  const placement = tracePlacement(plan, given)
  if (placement === null || placement.floor !== floor) return null
  return { placement, picture: given, opacity: image.opacity }
}

/** The frame round the drawing and the trace image's corners; the image alone on a floor with nothing drawn yet. */
function withTrace(around: Bounds, placement: TracePlacement, drawn: boolean): Bounds {
  return computeBounds(drawn ? [around.min, around.max, ...placement.corners] : [...placement.corners])
}

/** HND-10: the trace image, drawn under every line of the plan. */
function traceNode(trace: { placement: TracePlacement; picture: TracePicture; opacity: number }): SvgNode {
  // To ten figures: a picture's corner far from the origin must not move by a rounding.
  const matrix = trace.placement.matrix.map((n) => String(Number(n.toPrecision(10)))).join(' ')
  return el('image', {
    'data-part': 'trace-image',
    href: trace.picture.href,
    x: 0,
    y: 0,
    width: trace.picture.width,
    height: trace.picture.height,
    preserveAspectRatio: 'none',
    opacity: lengthText(trace.opacity),
    transform: `matrix(${matrix})`
  })
}

function marksOf(plan: FloorPlan, floor: string, drawing: PlanDrawing, around: Bounds, given: DrawingMarksAsked | undefined): DrawingMarks | null {
  // VEW-117: the ground at each outside door, unless the picture says otherwise, on a plan of more than one floor.
  const doorLevels = given?.doorLevels ?? titlesNameLevels(plan)
  const asked = given === undefined ? (doorLevels ? { doorLevels } : undefined) : { ...given, doorLevels }
  if (asked === undefined || (asked.section == null && (asked.sections ?? []).length === 0 && asked.elevations !== true && asked.levels !== true && asked.schedule == null && asked.access == null && asked.setOut !== true && (asked.interiors ?? []).length === 0)) {
    if (asked !== undefined && asked.doorLevels === true) {
      const doors = drawingMarks(plan, floor, drawing, around, asked)
      return (doors.doorLevels ?? []).length > 0 ? doors : null
    }
    return null
  }
  return drawingMarks(plan, floor, drawing, around, asked)
}

/** The frame round the drawing and its marks, with half a mark's distance round each, for its symbol. */
function withMarks(around: Bounds, marks: DrawingMarks): Bounds {
  const reach = limit('elevationMarkOffset') / 2
  const points = marksExtent(marks).flatMap((p) => [
    { x: p.x - reach, y: p.y - reach },
    { x: p.x + reach, y: p.y + reach }
  ])
  return computeBounds([around.min, around.max, ...points])
}

/**
 * SHT-6: the part of the plan a picture with these options frames before its margin, in plan
 * metres with y up: the drawing, its dimensions and its marks, or `frame` when it is given. A
 * sheet at a true scale sizes its picture from it.
 */
export function pictureFrame(plan: FloorPlan, options: PictureOptions = {}): Bounds {
  return framePicture(plan, options).framed
}

/**
 * VEW-108: whether the picture `planPicture` makes with these options draws the floor's flats as
 * footprints, so a caller that titles it (a sheet) calls it a site plan.
 */
export function footprintsShown(plan: FloorPlan, options: PictureOptions = {}): boolean {
  const drawing = buildFloorPlan(planForFloor(withPatterns(plan), resolveFloor(plan, options.floor)))
  return footprintsAsked(drawing, options.frame, options.show?.footprints)
}

/** One frame for separate floor pictures drawn at the same size. */
export function buildingPictureFrame(plan: FloorPlan, options: Omit<PictureOptions, 'floor' | 'frame'> = {}): Bounds {
  const frames = planFloors(plan).map(({ id }) => pictureFrame(plan, { ...options, floor: id }))
  const occupied = frames.filter(({ width, height }) => width > 0 || height > 0)
  return computeBounds(occupied.flatMap(({ min, max }) => [min, max]))
}

/** VEW-26: the fewest pixels a metre a long floor's piece is drawn at, so its rooms' labels have room. */
export const TILE_PX_PER_METRE = 12
/** VEW-26: how much of its length each piece of a long floor shares with the next, so no room is lost at a seam. */
const TILE_OVERLAP = 0.05

/**
 * VEW-26: the pieces a floor far longer than it is wide is drawn in, along its length, left to
 * right or top to bottom: none when its picture's shape holds it (its short side at least
 * `MIN_SHAPE` of its long one) or it is drawn whole at `TILE_PX_PER_METRE` or more. Each piece is
 * a frame for `planPicture`, overlapping the next a little, short enough along the floor to be
 * drawn at that scale; a floor wide as well as long is drawn as large as its width lets it be.
 */
export function pictureTiles(plan: FloorPlan, options: Omit<PictureOptions, 'frame'> = {}): Bounds[] {
  const framed = pictureFrame(plan, options)
  const along = framed.width >= framed.height ? 'x' : 'y'
  const long = Math.max(framed.width, framed.height)
  const short = Math.min(framed.width, framed.height)
  if (!(long > 0) || short / long >= MIN_SHAPE) return []
  // A wide floor is drawn across the picture's width; a tall one down its height, which stops at MAX_SHAPE times it.
  const width = options.width ?? DEFAULT_WIDTH
  const pixels = along === 'x' ? width : width * MAX_SHAPE
  if (pixels / long >= TILE_PX_PER_METRE) return []
  // Each piece is drawn with its overlap and the picture's margin round it.
  const count = Math.max(2, Math.ceil((long * (1 + 2 * TILE_OVERLAP) * (1 + 2 * FRAME_MARGIN) * TILE_PX_PER_METRE) / pixels))
  const piece = long / count
  const overlap = piece * TILE_OVERLAP
  const start = along === 'x' ? framed.min.x : framed.max.y
  return Array.from({ length: count }, (_, i) => {
    const from = Math.max(0, i * piece - overlap)
    const to = Math.min(long, (i + 1) * piece + overlap)
    return along === 'x'
      ? computeBounds([{ x: start + from, y: framed.min.y }, { x: start + to, y: framed.max.y }])
      : computeBounds([{ x: framed.min.x, y: start - to }, { x: framed.max.x, y: start - from }])
  })
}

/**
 * The size of the picture `planPicture` makes with these options, and the part of the plan it
 * shows, without drawing it: no labels are placed, so it is quick on a large plan.
 */
export function pictureView(plan: FloorPlan, options: PictureOptions = {}): Pick<Picture, 'width' | 'height' | 'view'> {
  const { width, height, view } = framePicture(plan, options)
  return { width, height, view }
}

/**
 * WRT-7, MSG-11: the display a picture's labels are written in: the call's, else the plan's own,
 * with the language asked for. A language asked for on a plan with no display gets that
 * language's own (a decimal comma for Spanish). Undefined for plain metres in English.
 */
export function displayOfPicture(plan: FloorPlan, options: PictureOptions): Display | undefined {
  const asked = options.language
  const own = options.labels?.display
  if (own !== undefined) return asked === undefined ? own : { ...own, language: asked }
  if (plan.display === undefined && (asked === undefined || asked === 'en')) return undefined
  return statedDisplay({ ...(plan.display ?? {}), ...(asked === undefined ? {} : { language: asked }) })
}

/**
 * VEW-76: the other units a picture for people writes its sizes and areas in, after the drawing's
 * own: metres for a drawing in feet and inches, or in tsubo or jo (ARE-109), feet and inches for any other.
 */
export function secondDisplay(display: Display | undefined, language: Language): Display {
  const own = display ?? METRES
  return own.length === 'ft-in' || shownAreaUnit(own) === 'jo' || shownAreaUnit(own) === 'tsubo' ? statedDisplay({ length: 'm', area: 'm2', language }) : statedDisplay({ length: 'ft-in', area: 'ft2', language })
}

/** VEW-76: the label style of a look for people: each room's sizes, both units, large print. */
function peopleLabels(people: Look['forPeople'], labels: LabelStyle | undefined, display: Display | undefined, language: Language): LabelStyle | undefined {
  if (people === undefined) return labels
  return { ...labels, sizes: !people.large, alsoIn: secondDisplay(display, language), large: people.large }
}

/**
 * VEW-76: the floor's total under a picture for people, from the core's area figures, with the
 * rule it follows, in the drawing's units and the other; and its outdoor space apart, when it has some.
 */
function floorTotals(plan: FloorPlan, floor: string, display: Display | undefined, words: DrawingWords): string[] {
  const figures = planAreaFigures(plan, { floors: [floor] }).floors[0]
  if (figures === undefined) return []
  const also = secondDisplay(display, words.language)
  const both = (area: number): { area: string; also: string } => ({ area: showArea(area, display ?? METRES), also: ` (${showArea(area, also, also.area === 'ft2' ? 0 : 1)})` })
  const lines = figures.rooms.length === 0 ? [] : [drawingText(words, 'drawing.total', both(figures.net))]
  if (figures.outdoor !== undefined && figures.outdoor > 0) lines.push(drawingText(words, 'drawing.total.outdoor', both(figures.outdoor)))
  return lines
}

/** VEW-76: how much larger the title and the totals under a large-print picture are. */
const LARGE_BAND = 1.5

/** Lays out one floor of a plan as a picture, framed the way the 2D view frames it. */
export function planPicture(plan: FloorPlan, options: PictureOptions = {}): Picture {
  const { floor, slice, drawing: whole, dimensions, marks, trace, site, footprints, width, height, view } = framePicture(plan, options)
  const display = displayOfPicture(plan, options)
  const words = wordsOf(display)
  const look = lookOf(options.look)
  // VEW-108: the flats as footprints over a drawing without their rooms, in their types' tints.
  const flats = footprints ? planFlats(slice) : []
  const types = footprints ? footprintTypes(whole, flats, planFlatTypes(slice).map((type) => type.id), look, words) : []
  const drawing = footprints ? withoutFlatInsides(whole, flats) : whole
  // VEW-76: a picture for people carries none of the check's notes, door warnings or the floor above.
  const people = look.forPeople
  const all = people === undefined ? (options.faults ?? []) : []
  const faults = faultsOnFloor(all, floor, new Map(slice.openings.map((opening) => [opening.id, opening.wall])))
  const handings = handingsOf(slice)
  const asked = options.show ?? {}
  const show: PictureShow = people === undefined ? asked : { ...asked, warnings: false, above: false, colourBy: asked.colourBy ?? 'use' }
  const on = (part: Exclude<keyof PictureShow, 'colourBy' | 'key' | 'paint' | 'paintKey' | 'shade' | 'footprints'>): boolean => show[part] !== false
  const uses = new Map(slice.rooms.flatMap((room) => (room.use === undefined ? [] : [[room.id, room.use] as const])))
  // SHT-10: each room's floor finish, and the plan's finishes in the order its rooms first name
  // them, so a finish keeps its tint on every floor; the plan's wall materials, for their hatch.
  const finishOrder = [...new Set(plan.rooms.flatMap((room) => (room.finishes?.floor === undefined ? [] : [room.finishes.floor])))]
  const finishes = { rooms: new Map(slice.rooms.flatMap((room) => (room.finishes?.floor === undefined ? [] : [[room.id, room.finishes.floor] as const]))), order: finishOrder }
  const materials = planWallMaterials(plan)
  const mpp = view.width / width
  // SHT-11: the floor above, worked out only when it is shown.
  const above = on('above') ? floorAbove(slice) : undefined
  const planNodes = planScene({
    drawing,
    handings,
    doorWarnings: people === undefined ? warningMessages(doorWarningsOf(slice, drawing, words)) : new Map(),
    dimensions,
    metersPerPixel: mpp,
    view,
    look,
    ...(options.paperScale === undefined ? {} : { paperScale: paperScaleOption(options.paperScale) }),
    // WRT-7: the labels and dimensions are in the call's display, else the plan's own.
    labels: peopleLabels(people, display === undefined ? options.labels : { ...options.labels, display }, display, words.language),
    faults,
    uses,
    finishes,
    materials,
    ...(above === undefined ? {} : { above }),
    // ARE-15: the schedules' marks go by the room labels, which the scene places.
    ...(marks === null || marks.schedule.length === 0 ? {} : { scheduleMarks: marks.schedule }),
    // SHT-68: and each room's level and interior elevation mark, under its label.
    ...(marks === null || (marks.levels.length === 0 && (marks.interiors ?? []).length === 0) ? {} : { roomMarks: { levels: marks.levels, interiors: marks.interiors ?? [], later: [...(marks.section === null ? [] : [marks.section]), ...marks.sections].map((cut) => [cut.from, cut.to] as const) } }),
    ...(footprints ? { footprints: footprintNodes(whole, flats, types, look, mpp, options.paperScale) } : {}),
    // SHT-67: the wall segments' tags, on a drawing to build from unless asked otherwise.
    ...((show.wallTags ?? look.name === 'technical') ? { wallTags: drawnWallTagsOn(plan, floor) } : {}),
    show: {
      notes: on('notes'),
      sketch: on('sketch'),
      areas: on('areas'),
      swings: on('swings'),
      warnings: on('warnings'),
      above: on('above'),
      colourBy: show.colourBy ?? null,
      paint: show.paint ?? null,
      ...(show.shade === undefined ? {} : { shade: show.shade })
    }
  })
  const pens = lineMetres(look, mpp, options.paperScale)
  const scene = planModelOutlines(planNodes, plan, floor, options.lines ?? null, (lines) => modelLineNodes(lines, 'plan-model-below', (part) => pens.width(part), () => look.ink, pens.dash('above'))) as typeof planNodes
  // CNT-3: a plan that states its north gets a north arrow in the corner of the view.
  // SHT-68: the scene drew the rooms' levels and interior marks under their labels.
  const outside = marks === null ? null : { ...marks, levels: [], interiors: [] }
  const withMarkNodes = outside === null ? scene : [...scene, ...drawingMarkNodes(outside, look, view.width / width, options.paperScale, words, markObstacles(drawing, layoutMarks(drawing, dimensions), view.width / width, look.draftedDimensions), outside.section === null && outside.sections.length === 0 ? [] : wordBoxes(scene))]
  const withNorth = drawing.north === null ? withMarkNodes : [...withMarkNodes, northArrowNode(drawing.north, view, view.width / width, look.colors)]
  // HND-10: the trace image over the rooms' fills, which would hide it, and under every line the
  // plan draws: walls, openings, dimensions and labels.
  const fills = withNorth.findIndex((node) => node.attrs['data-part'] !== 'room')
  const at = fills < 0 ? withNorth.length : fills
  const traced = trace === null ? withNorth : [...withNorth.slice(0, at), traceNode(trace), ...withNorth.slice(at)]
  // VEW-85: the site faint under everything; on the floor that draws the plot already, only what it does not.
  const units = { ...(display ?? METRES), decimal: words.decimal }
  const nodes = site === null ? traced : [...sitePlanNodes(site, look, mpp, words, units, { faint: true, plot: drawing.site === null, ...(options.paperScale === undefined ? {} : { paperScale: options.paperScale }) }), ...traced]
  // SHT-7: the title and the key in a band under the drawing, then what went wrong (MSG-8).
  // CNT-50: with the site's name (when the plan has no title) and its address after it, as stated.
  // VEW-117: with the floor's finished floor level after them, on a plan of more than one floor.
  const floorLevel = titlesNameLevels(plan) ? floorLevelOf(plan, floor) : null
  const levelWords = floorLevel === null ? undefined : drawingText(words, 'drawing.floor.level', { floor: planFloors(plan).find((f) => f.id === floor)?.name ?? floor, level: levelText(floorLevel, units) })
  const titled = [plan.title ?? plan.site?.name, plan.site?.address, levelWords].filter((part): part is string => part !== undefined)
  // VEW-108: a floor drawn as footprints is titled a site plan.
  const titles = footprints ? [drawingText(words, 'drawing.site.title'), ...titled] : titled
  const title = on('title') && titles.length > 0 ? titles.join(drawingText(words, 'join.comma')) : null
  const painted = show.paintKey ?? []
  // CNT-10: a drawing of work keys its phases unless the key is turned off.
  const shownUses = show.colourBy === 'use' ? ROOM_USES.filter((use) => drawing.rooms.some((room) => uses.get(room.id) === use)) : []
  // SHT-10: the floor finishes tinted on this floor, and the materials hatched on it.
  const tinted = look.tints.finishes
  const shownFinishes = show.colourBy === 'finish' && tinted.length > 0 ? finishOrder.filter((finish) => drawing.rooms.some((room) => finishes.rooms.get(room.id) === finish)).map((finish) => ({ finish, colour: tinted[finishOrder.indexOf(finish) % tinted.length]! })) : []
  const detail = detailShown(look, mpp, options.paperScale) ? look.detail : null
  // VEW-120: only the walls the scene hatches (`materialHatched`), so the key lists a material only
  // when a wall of it is hatched, and no kind's fill a hatched wall is not drawn in.
  const hatchedWalls = detail === null || detail.hatches.length === 0 ? new Set<string>() : new Set(drawing.walls.filter((wall) => materialHatched(wall, materials)).map((wall) => wall.id))
  const shownMaterials =
    detail === null
      ? []
      : materials.flatMap((material) => {
          const hatch = materialHatch(materials, material, detail.hatches)
          return hatch !== null && drawing.walls.some((wall) => hatchedWalls.has(wall.id) && wall.material === material) ? [{ material, angles: hatch.angles, spacing: hatch.spacing, ink: look.ink }] : []
        })
  // CNT-10: a drawing of work keys its phases unless the key is turned off. SHT-10: so does one
  // whose colours or hatches carry a meaning of the plan's own: its rooms tinted, its walls hatched.
  // VEW-17: a note's words are in the band, numbered; its mark on the plan carries the number.
  const numbered = numberedNotes(on('notes') ? drawing.notes : drawing.notes.filter((note) => note.kind !== 'note'))
  // CNT-52: so does a drawing with points or tags with words: a point's symbol, a tag's number in the key.
  const keyedItems = drawing.items.some((item) => isPointKind(item.kind)) || numbered.some((note) => note.kind === 'tag')
  // CMD-99: and a drawing that shows a named flow, keyed by its kind.
  const flows = on('sketch') && drawing.sketch.some((item) => flowKindOf(item.category) !== null)
  const keyed = show.key === true || (show.key !== false && (footprints || keyedItems || flows || painted.length > 0 || drawing.notes.some((note) => note.kind === 'key') || drawing.walls.some((wall) => wall.phase !== undefined) || shownUses.length > 0 || shownFinishes.length > 0 || shownMaterials.length > 0))
  const marked = on('warnings') && faults.length > 0
  const tags = keyed ? tagKeyEntries(numbered, words) : []
  const entries = keyed ? [...footprintKey(types), ...keyEntries(drawing, look.colors, { swings: on('swings'), sketch: on('sketch'), uses: shownUses, marks: marked, above: (above?.lines.length ?? 0) > 0, painted, phases: look.phases, walls: look.walls.fill, useFills: look.tints.uses, finishes: shownFinishes, materials: shownMaterials, hatched: hatchedWalls, tags }, words)] : []
  // CNT-52: a tag the key lists is not listed again under the notes; the others keep their numbers.
  const bandNotes = numbered.flatMap((note, index) => (keyed && note.kind === 'tag' ? [] : [{ text: note.text ?? '', number: index + 1 }]))
  const totals = people === undefined || !on('areas') ? [] : floorTotals(plan, floor, display, words)
  const writing = writingBand(title, entries, width, look.colors, words, bandNotes.map((note) => note.text), bandNotes.map((note) => note.number), totals, people?.large === true ? LARGE_BAND : 1)
  const listed = options.faults === undefined || !on('warnings') ? null : faultKey(faults, all.length - faults.length, width, look.colors, words)
  // VEW-13: the rooms written as their numbers, and their names, unless the key is turned off.
  const rooms = show.key === false ? null : roomKeyBand(roomKeyOf(scene), width, look.colors, words)
  const key = stackBands(stackBands(writing, rooms), listed)
  const undecidedDoors = look.undecidedDoors ? undecidedIn(drawing, handings) : []
  const drawn = footprints ? whole.flats.filter((flat) => flat.rings.length > 0).length : 0
  const picture: Picture = { width, height, view, look, rooms: whole.rooms.length, undecidedDoors, nodes, key, ...(footprints ? { title: drawingText(words, drawn === 1 ? 'drawing.footprints.picture.one' : 'drawing.footprints.picture.many', { count: drawn }) } : {}) }
  return words.language === 'en' ? picture : { ...picture, language: words.language }
}

/** How a picture is written as a file. */
export interface PictureFileOptions {
  /**
   * A picture once had a caption band under it. SHT-66: a drawing carries nothing that says what
   * drew it, so no picture has the band; `false` leaves the frame out of the file.
   */
  readonly label?: boolean
}

/**
 * VEW-17: the height the caption band under a picture took, in pixels. SHT-66: no picture has
 * the band now; the figure stays for the callers that leave room for a band a picture has not.
 */
export const CAPTION_PX = 26

/** The picture's file height in pixels: the drawing and its key. SHT-66: no caption band, whatever `label` says. */
export function fileHeight(picture: Pick<Picture, 'height' | 'key'> & Pick<Partial<Picture>, 'plain'>, _label = true): number {
  void _label
  return fullHeight(picture)
}

/**
 * The picture as an SVG file. `scale` multiplies its size in pixels and nothing else: the
 * drawing is the same, only finer. SHT-66: no label under it.
 */
export function pictureToSvg(picture: Picture, scale = 1, options: PictureFileOptions = {}): string {
  const { view, look, key } = picture
  // The file keeps the frame the label's band once asked for, so a reader of its parts finds them where it did.
  const framed = options.label !== false && picture.plain === undefined
  const language = picture.language ?? 'en'
  const words = { ...ENGLISH_WORDS, language }
  if (key || framed) {
    // The plan in its own frame at the top, in plan metres; the key under it, in pixels.
    const total = fileHeight(picture)
    const plan = el(
      'svg',
      { x: 0, y: 0, width: picture.width, height: picture.height, viewBox: viewBoxOf(view), preserveAspectRatio: 'xMidYMid meet' },
      picture.nodes
    )
    const root = el(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: Math.round(picture.width * scale),
        height: Math.round(total * scale),
        viewBox: `0 0 ${picture.width} ${total}`,
        role: 'img',
        'aria-label': key
          ? picture.title === undefined
            ? drawingText(words, 'drawing.picture.keyed', { count: picture.rooms })
            : drawingText(words, 'drawing.picture.titled.keyed', { title: picture.title })
          : (picture.title ?? drawingText(words, 'drawing.picture', { count: picture.rooms }))
      },
      [
        el('rect', { 'data-part': 'paper', x: 0, y: 0, width: picture.width, height: total, fill: look.colors.paper }),
        plan,
        ...(key ? [el('g', { 'data-part': 'key', transform: `translate(0 ${picture.height})` }, key.nodes)] : []),
      ]
    )
    return `${toSvg(root)}\n`
  }
  const paper = el('rect', {
    'data-part': 'paper',
    x: view.x,
    y: view.y,
    width: view.width,
    height: view.height,
    fill: look.colors.paper
  })
  const root = el(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: Math.round(picture.width * scale),
      height: Math.round(picture.height * scale),
      viewBox: viewBoxOf(view),
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': picture.title ?? drawingText(words, 'drawing.picture', { count: picture.rooms })
    },
    // VEW-109: a transparent picture has no paper.
    picture.plain?.transparent === true ? picture.nodes : [paper, ...picture.nodes]
  )
  return `${toSvg(root)}\n`
}

/**
 * One floor of a plan as an SVG file, with its colours, line widths and font written in.
 *
 * ```ts
 * const svg = planToSvg(plan, { floor: 'ground', width: 1600 })
 * ```
 */
export function planToSvg(plan: FloorPlan, options: PictureOptions = {}): string {
  return pictureToSvg(planPicture(plan, options))
}
