/**
 * The named views the tool server draws: a floor plan, a sheet of plans side by side at one
 * scale, a facade (LVL-8), the 3D model from a side of the drawing, an eye-level view from inside
 * a room, and a section along a line (LVL-9).
 *
 * Every picture is the viewer's own drawing (`planPicture`, `planStill`): only the camera and
 * the frame are chosen here. A 3D picture is taken from one camera record (VEW-3, `cameraAsk.ts`).
 */
import type { Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'
import { poleOfInaccessibility, type Bounds, type CameraRecord, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import type { Picture } from '@ongrid/viewer/src/picture'
import { LOOKS as PICTURE_LOOKS, CAPTION_PX, DEFAULT_WIDTH, comparisonPicture, withRoomMarks, facadePicture, sitePlanPicture, fileHeight, fullHeight, pictureToSvg, planPicture, PICTURE_FONT, type ComparisonPictureOptions, type FaultLine, type PictureShow, type TracePicture } from '@ongrid/viewer/src/picture'
import { facadeChains, planFacade, planFloors, planSection, resolveFloor, type BuildingComparison, type Facade, type FacadeChain, type FacadeChainOptions, type FacadeSide, type PlanState, type RoofPlan, type SitePlan } from '@ongrid/floorplan/geometry'
import { el, toSvg } from '@ongrid/viewer/src/picture/svgNode'
import { sectionFraming, sectionPicture } from '@ongrid/viewer/src/picture/section'
import type { LimitLineInput } from '@ongrid/viewer/src/picture/limitLines'
import { interiorElevationPicture } from '@ongrid/viewer/src/picture/interiorElevation'
import type { InteriorElevation } from '@ongrid/floorplan/geometry/interiorElevation'
import { facadeFraming } from '@ongrid/viewer/src/picture/facade'
import type { LabelledAs } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { DRAWING_PIXEL_PT, drawnPixels, pointsPerMetre } from '../sheet/sideDrawings'
import type { PlanSection, SectionLine } from '@ongrid/floorplan/geometry/section'
import type { SectionChain } from '@ongrid/floorplan/geometry/sectionDimensions'
import type { DrawingMarksAsked } from '@ongrid/floorplan/geometry/drawingMarks'
import { planStill, stillRoofShown, type SceneSun } from '@ongrid/viewer/src/still'
import { loadCanvas } from './canvas'
import { registerScriptFonts } from '../sheet/fonts'
import { pictureToPng } from './drawPlan'
import { pixelTransform, type PixelTransform } from './pictureTransform'
import { partBounds, pixelBoxes, type PartBox } from './partBoxes'
import { forSkia } from './skiaText'
import { captionHeight, captioned, withLabelMetadata } from './stamp'
import { HEADING_PX, captionLines, fitTitle, type SheetMark } from './compareSheet'

import { drawingLook, pictureLook, type LookName } from './viewNames'
import { onPaper } from './planPaper'
import type { IsoPaperName as PaperName } from '../sheet/drawingPapers'

/** SHT-10: a picture for an agent is always on light paper (`pictureLook`); VEW-76's looks for people are for plans. */
function lookOf(look: LookName): 'working' | 'technical' | 'simple' | 'large' {
  return pictureLook(look)
}

export interface PlanView {
  readonly png: Uint8Array
  readonly width: number
  readonly height: number
  readonly pxPerMetre: number
  /** Plan views: where each room, opening and wall is on the picture, in image pixels (VEW-6). */
  readonly boxes?: readonly PartBox[]
  /** Plan views: the doors drawn with the "undecided" mark (`Picture.undecidedDoors`). */
  readonly undecidedDoors?: readonly string[]
  /** The same picture as the viewer's SVG, made only when called (VEW-62). */
  readonly svg?: () => string
  /** Plan views: the plan's metres the picture covers, y up as the plan states it (VEW-62). */
  readonly bounds?: WorldBounds
  readonly pixelToMetres?: PixelTransform
  /** VEW-105: a plan at a paper scale: how it was drawn, the paper and its print size, in English. */
  readonly paperLines?: readonly string[]
}

/** VEW-62: the part of the plan, in metres, that a plan picture covers. */
export interface WorldBounds {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/** The SVG of a picture as the PNG draws it, made when asked for. */
function svgOf(picture: Picture): () => string {
  return () => pictureToSvg(picture, 1, { label: true })
}

/**
 * VEW-87: the size a view is asked at. `width` lays the picture out at that many pixels across;
 * `aspect` (width over height) makes the whole file that shape, its key and caption band
 * included; `scale` draws the same picture with that many pixels per picture pixel.
 */
export interface PictureSize {
  readonly width?: number
  readonly aspect?: number
  readonly scale?: number
  /**
   * VEW-92: for an elevation or a section, N in 1:N: the picture laid out at that paper scale, as
   * the sheet lays it out, with its title and a scale bar under it. Not with `width` or `aspect`.
   */
  readonly paperScale?: number
  /** VEW-105: for a plan, the paper it is laid out for: at `paperScale`, or at the largest scale that fits it. */
  readonly paper?: PaperName
}

/**
 * VEW-87: a picture drawn at the size asked. With an aspect, the drawing's own height is the
 * file's height less its bands: drawn once with the caption band alone taken off, and again only
 * when a key band turns out to be under it too.
 */
function sizedPicture<P extends Picture>(size: PictureSize | undefined, draw: (pixels: { width?: number; height?: number }) => P): P {
  const width = size?.width
  if (size?.aspect === undefined) return draw(width === undefined ? {} : { width })
  const across = width ?? DEFAULT_WIDTH
  const total = Math.max(1, Math.round(across / size.aspect))
  const first = draw({ width: across, height: Math.max(1, total - CAPTION_PX) })
  const bands = fileHeight(first) - first.height
  return bands === CAPTION_PX ? first : draw({ width: across, height: Math.max(1, total - bands) })
}

/** VEW-87: what every view of a laid-out picture hands back, at the scale asked. */
async function scaledView(picture: Picture, space: PixelTransform['space'], scale = 1): Promise<Pick<PlanView, 'png' | 'width' | 'height' | 'pxPerMetre' | 'pixelToMetres' | 'svg'>> {
  return {
    png: await pictureToPng(picture, { scale }),
    width: Math.round(picture.width * scale),
    height: Math.round(fileHeight(picture) * scale),
    pxPerMetre: (picture.width / picture.view.width) * scale,
    pixelToMetres: pixelTransform(picture, space, { scale }),
    svg: svgOf(picture),
  }
}

function scaledBox(box: PartBox, scale: number): PartBox {
  if (scale === 1) return box
  const round = (n: number): number => Math.round(n * scale * 10) / 10
  return { ...box, box: { x: round(box.box.x), y: round(box.box.y), width: round(box.box.width), height: round(box.box.height) } }
}

export async function planView(
  plan: FloorPlan,
  options: { floor?: string; look: LookName; dimensions: boolean; ids?: boolean; labelled?: LabelledAs; display?: Display; frame?: Bounds; faults?: readonly FaultLine[]; show?: PictureShow; language?: Language; marks?: DrawingMarksAsked; trace?: TracePicture; site?: boolean; size?: PictureSize },
): Promise<PlanView> {
  // VEW-2's check view: every room, door and window carries its id. VEW-6: a frame crops.
  // MSG-8: the result record's lines, marked on the drawing and listed under it.
  const extra = {
    ...(options.ids || options.display || options.labelled ? { labels: { ...(options.ids ? { ids: true } : {}), ...(options.display ? { display: options.display } : {}), ...(options.labelled ? { labelled: options.labelled } : {}) } } : {}),
    ...(options.frame ? { frame: options.frame } : {}),
    ...(options.faults ? { faults: options.faults } : {}),
    // SHT-7: what the picture shows.
    ...(options.show ? { show: options.show } : {}),
    // MSG-11: Grid's own words on the drawing in this language (the display's own when left out).
    ...(options.language ? { language: options.language } : {}),
    // LVL-9: the marks for the plan's other drawings.
    ...(options.marks ? { marks: options.marks } : {}),
    // HND-10: the trace image under the plan, read from the project folder by the caller.
    ...(options.trace ? { trace: options.trace } : {}),
    // VEW-85: the site faint under the floor.
    ...(options.site ? { site: true } : {}),
  }
  // VEW-87: at the width, shape and scale asked. VEW-105: or at a paper scale, on a paper.
  const own = { floor: options.floor ?? null, look: lookOf(options.look), showDimensions: options.dimensions, ...extra }
  const scale = options.size?.scale ?? 1
  const paper = onPaper(plan, own, options.size, scale)
  const picture = paper?.drawn.picture ?? sizedPicture(options.size, (pixels) => planPicture(plan, { ...own, ...pixels }))
  const boxes = pixelBoxes(partBounds(plan, options.floor), picture).map((box) => scaledBox(box, scale))
  return { ...(await scaledView(picture, 'plan', scale)), boxes, undecidedDoors: picture.undecidedDoors, ...(paper === null ? {} : { paperLines: paper.lines }),
    // The view is in screen coordinates, y down: the plan's y runs the other way.
    bounds: { minX: picture.view.x, minY: -(picture.view.y + picture.view.height), maxX: picture.view.x + picture.view.width, maxY: -picture.view.y } }
}

/**
 * VEW-4: one floor as the preview page draws it: the viewer's own SVG, each part with its
 * `data-id`, and each part's box in the SVG's own frame (plan metres, y down), so the page can
 * frame a room without measuring anything itself.
 */
export function planDrawing(plan: FloorPlan, floor: string, look: 'working' | 'technical' | 'dark' | 'simple' | 'large', trace?: TracePicture): { svg: string; boxes: Array<{ id: string; kind: string; x: number; y: number; width: number; height: number }> } {
  // VEW-67: the trace image under the plan, as grid_view draws it.
  const picture = planPicture(plan, { floor, look, showDimensions: true, ...(trace === undefined ? {} : { trace }) })
  const round = (n: number): number => Math.round(n * 1000) / 1000
  const boxes = partBounds(plan, floor).map((part) => ({ id: part.id, kind: part.kind, x: round(part.bounds.min.x), y: round(-part.bounds.max.y), width: round(part.bounds.width), height: round(part.bounds.height) }))
  // The page draws this in the plan's own frame and carries the label itself: no caption band here.
  return { svg: pictureToSvg(picture, 1, { label: false }), boxes }
}

/** LVL-9: a section along a line through every floor, with the section it was drawn from. */
export async function sectionView(plan: FloorPlan, line: SectionLine, look: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true, limits?: readonly LimitLineInput[], colourBy?: 'use', named?: { readonly label: string; readonly title?: string }, state?: PlanState): Promise<PlanView & { readonly section: PlanSection; readonly chains: readonly SectionChain[] }> {
  // MSG-11: the drawing's own words in the language asked for, else the plan's own. VEW-89: its dimension chains unless turned off.
  // ARE-100: the person's height limit drawn on it, when given.
  // SHT-45: its rooms by use when asked.
  // SHT-34: its own letter and title.
  // SHT-40: on a plan with phases, the building in the state asked, its work marked.
  const own = { look: drawingLook(look), ...(language === undefined ? {} : { language }), ...(display === undefined ? {} : { display }), ...(dimensions ? {} : { dimensions: false }), ...(limits === undefined || limits.length === 0 ? {} : { limits }), ...(colourBy === undefined ? {} : { colourBy }), ...named, ...(state === undefined ? {} : { state }) }
  // VEW-92: at a paper scale, laid out at it, as the sheet lays a section out.
  const paper = size?.paperScale
  const picture = paper === undefined
    ? sizedPicture(size, (pixels) => sectionPicture(plan, line, { ...own, ...pixels }))
    : sectionPicture(plan, line, { ...own, ...sectionPaperPixels(plan, line, paper, own), paperScale: paper, heading: { scale: paper } })
  return { ...(await scaledView(picture, 'section', size?.scale)), section: picture.section, chains: picture.chains }
}

/** VEW-113: one wall of a room seen square on from inside, with the elevation it was drawn from. */
export async function interiorView(plan: FloorPlan, room: string, wall: string, look: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true): Promise<PlanView & { readonly elevation: InteriorElevation }> {
  const own = { look: drawingLook(look), ...(language === undefined ? {} : { language }), ...(display === undefined ? {} : { display }), ...(dimensions ? {} : { dimensions: false }) }
  const picture = sizedPicture(size, (pixels) => interiorElevationPicture(plan, room, wall, { ...own, ...pixels }))
  return { ...(await scaledView(picture, 'facade', size?.scale)), elevation: picture.elevation }
}

/** VEW-92: an elevation's pixels at 1:N, its frame's margin included, as the sheet sizes it. SHT-33: with the room its chains take, when asked. */
export function facadePaperPixels(plan: FloorPlan, side: FacadeSide, scale: number, limits?: readonly LimitLineInput[], state?: PlanState, dimensions?: FacadeChainOptions): { readonly width: number; readonly height: number } {
  const facade = planFacade(plan, side, state)
  const chained = dimensions === undefined ? undefined : { chains: facadeChains(facade, dimensions), metresPerPixel: DRAWING_PIXEL_PT / pointsPerMetre(scale) }
  return drawnPixels(facadeFraming(facade, limits, chained), 1 + 2 * FRAME_MARGIN, scale)
}

/** VEW-92: a section's pixels at 1:N, its level marks beside it, as the sheet sizes it. */
export function sectionPaperPixels(plan: FloorPlan, line: SectionLine, scale: number, options: { readonly language?: Language; readonly display?: Display; readonly dimensions?: boolean; readonly limits?: readonly LimitLineInput[]; readonly state?: PlanState } = {}): { readonly width: number; readonly height: number } {
  const metresPerPixel = DRAWING_PIXEL_PT / pointsPerMetre(scale)
  return drawnPixels(sectionFraming(plan, planSection(plan, line, options.state), metresPerPixel, options), 1, scale)
}

/**
 * LVL-8: one side of the building in elevation, every floor at its level. The core works out what
 * is seen (`planFacade`); the viewer draws it (`facadePicture`), in the look asked for.
 */
export async function facadeView(plan: FloorPlan, options: { side: FacadeSide; look: LookName; language?: Language; display?: Display; size?: PictureSize; limits?: readonly LimitLineInput[]; colourBy?: 'use'; state?: PlanState; dimensions?: FacadeChainOptions }): Promise<PlanView & { readonly facade: Facade; readonly chains: readonly FacadeChain[] }> {
  // ARE-100: the person's height limit drawn on it, when given.
  // SHT-45: its faces by the use behind them when asked.
  // SHT-40: on a plan with phases, the building in the state asked, its work marked.
  // SHT-33: its dimension chains, when asked.
  const own = { side: options.side, look: drawingLook(options.look), ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { display: options.display }), ...(options.limits === undefined || options.limits.length === 0 ? {} : { limits: options.limits }), ...(options.colourBy === undefined ? {} : { colourBy: options.colourBy }), ...(options.state === undefined ? {} : { state: options.state }), ...(options.dimensions === undefined ? {} : { dimensions: options.dimensions }) }
  // VEW-92: at a paper scale, laid out at it, as the sheet lays an elevation out.
  const paper = options.size?.paperScale
  const picture = paper === undefined
    ? sizedPicture(options.size, (pixels) => facadePicture(plan, { ...own, ...pixels }))
    : facadePicture(plan, { ...own, ...facadePaperPixels(plan, options.side, paper, options.limits, options.state, options.dimensions), paperScale: paper, heading: { scale: paper } })
  return { ...(await scaledView(picture, 'facade', options.size?.scale)), facade: picture.facade, chains: picture.chains }
}

/**
 * VEW-85: the site plan: the plot seen from above with every building on it. The core works out
 * what is drawn (`sitePlan`); the viewer draws it (`sitePlanPicture`), in the look asked for.
 */
export async function siteView(plan: FloorPlan, options: { look: LookName; language?: Language; display?: Display; size?: PictureSize; dimensions?: readonly { readonly from: Vec2; readonly to: Vec2 }[] }): Promise<PlanView & { readonly sitePlan: SitePlan; readonly scaleBar: { readonly metres: number; readonly words: string } }> {
  const picture = sizedPicture(options.size, (pixels) => sitePlanPicture(plan, { look: drawingLook(options.look), ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { display: options.display }), ...(options.dimensions === undefined ? {} : { dimensions: options.dimensions }), ...pixels }))
  return { ...(await scaledView(picture, 'plan', options.size?.scale)), sitePlan: picture.sitePlan, scaleBar: picture.scaleBar,
    bounds: { minX: picture.view.x, minY: -(picture.view.y + picture.view.height), maxX: picture.view.x + picture.view.width, maxY: -picture.view.y } }
}

/**
 * VEW-118: the roof plan: every roof from above. The core works out its lines (`roofPlan`); the
 * viewer draws it (`roofPlanPicture`), in the look asked for. Loaded only for a roof plan.
 */
export async function roofView(plan: FloorPlan, options: { look: LookName; language?: Language; display?: Display; size?: PictureSize }): Promise<PlanView & { readonly roofPlan: RoofPlan; readonly scaleBar: { readonly metres: number; readonly words: string } }> {
  const { roofPlanPicture } = await import('@ongrid/viewer/src/picture/roofPlan')
  const picture = sizedPicture(options.size, (pixels) => roofPlanPicture(plan, { look: drawingLook(options.look), ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { display: options.display }), ...pixels }))
  return { ...(await scaledView(picture, 'plan', options.size?.scale)), roofPlan: picture.roofPlan, scaleBar: picture.scaleBar,
    bounds: { minX: picture.view.x, minY: -(picture.view.y + picture.view.height), maxX: picture.view.x + picture.view.width, maxY: -picture.view.y } }
}

/**
 * WRT-8: a comparison as one picture of a floor: the later plan pale, what was removed and added
 * in their colours, and the changed rooms labelled with their old and new area. The core says
 * what changed (`marks`); the viewer draws it (`comparisonPicture`).
 */
export async function comparisonView(comparison: Pick<BuildingComparison, 'aligned' | 'marks'>, later: FloorPlan, floor: string | undefined, language?: Language, told: Omit<ComparisonPictureOptions, 'floor' | 'language' | 'width'> = {}): Promise<PlanView & { readonly floor: string }> {
  const shown = resolveFloor(later, floor)
  // MSG-34: its key, its labels and its caption in `language`, else the later plan's own.
  // CMD-61: with its title, its numbered changes and issues and its turn, when told them.
  const picture = comparisonPicture(comparison.aligned, later, comparison.marks, { ...told, floor: shown, ...(language === undefined ? {} : { language }) })
  const png = await pictureToPng(picture)
  return { png, width: picture.width, height: fileHeight(picture), pxPerMetre: picture.width / picture.view.width, floor: shown }
}

/** One drawing of a sheet: a plan, its title, the floor drawn and (VEW-74) its frame and sizes. */
export interface SheetEntry {
  readonly plan: FloorPlan
  readonly title: string
  readonly floor?: string
  readonly frame?: Bounds
  readonly showDimensions?: boolean
  /** CMD-92: the rooms to mark on its drawing (grid_compare's picture), each on its floor. */
  readonly marks?: readonly SheetMark[]
  /** CMD-92: what differs in it, in lines under its column. */
  readonly caption?: readonly string[]
}

/** CMD-92: what a sheet says over its plans: the line of what is compared and the key of its marks. */
export interface SheetHeading {
  readonly title: string
  readonly key: readonly { readonly text: string; readonly colour: string }[]
}

const SHEET_WIDTH = 2400
const GAP = 40
const TITLE = 48
const FLOOR_NAME = 30

/**
 * Several plans side by side, every one at the same scale, each under its title. MSG-11: the
 * plans' own words and the label in `language`; each plan's own display language when left out.
 * VEW-74: an entry may give the part of the plan to frame and whether to draw its sizes, so the
 * floors of one plan side by side all frame the same part of it.
 */
export async function sheetView(plans: readonly SheetEntry[], look: LookName, language?: Language, heading?: SheetHeading): Promise<PlanView & { readonly panels: readonly { floor: string | null; pixelToMetres: PixelTransform }[] }> {
  const tongue = language === undefined ? {} : { language }
  const canvasModule = await loadCanvas()
  const { createCanvas, loadImage, GlobalFonts } = canvasModule
  registerScriptFonts(canvasModule)
  // The pictures' text is written the way Skia draws it right (`forSkia`, VEW-7).
  const installed = (family: string): boolean => GlobalFonts.has(family)
  // VEW-37: with no floor asked, every floor of a plan is drawn, the highest first, stacked in
  // the plan's column; a plan of one floor, or a floor asked for, is one drawing as before.
  const columns = plans.map((p) => {
    const floors = p.floor ? [p.floor] : planFloors(p.plan).length > 1 ? [...planFloors(p.plan)].reverse().map((f) => f.id) : [null]
    return floors.map((id) => ({ id, name: id === null || floors.length === 1 ? null : (planFloors(p.plan).find((f) => f.id === id)?.name ?? id) }))
  })
  const own = (p: SheetEntry) => ({ ...(p.frame === undefined ? {} : { frame: p.frame }), ...(p.showDimensions === undefined ? {} : { showDimensions: p.showDimensions }) })
  const first = plans.map((p, i) => columns[i]!.map((f) => planPicture(p.plan, { floor: f.id, look: lookOf(look), ...own(p), ...tongue })))
  // One scale for every floor of every option: the columns' widths, in metres, fill the sheet.
  const metres = first.reduce((sum, pictures) => sum + Math.max(...pictures.map((picture) => picture.view.width)), 0)
  const pxPerMetre = (SHEET_WIDTH - GAP * (plans.length - 1)) / metres
  let x = 0
  let tallest = 0
  // CMD-92: a heading row over the option titles, which sit in their own row above every drawing.
  const head = heading === undefined ? 0 : HEADING_PX
  const top = head + TITLE
  const parts: string[] = []
  const panels: { floor: string | null; pixelToMetres: PixelTransform }[] = []
  plans.forEach((p, i) => {
    const columnWidth = Math.max(1, Math.round(Math.max(...first[i]!.map((picture) => picture.view.width)) * pxPerMetre))
    let y = top
    columns[i]!.forEach((f, j) => {
      const view = first[i]![j]!.view
      const width = Math.max(1, Math.round(view.width * pxPerMetre))
      const height = Math.max(1, Math.round(view.height * pxPerMetre))
      const bare = planPicture(p.plan, { floor: f.id, look: lookOf(look), width, height, ...own(p), ...tongue })
      const picture = withRoomMarks(bare, (p.marks ?? []).filter((mark) => f.id === null || mark.floor === f.id))
      if (f.name !== null) {
        parts.push(toSvg(forSkia([el('text', { x: x + columnWidth / 2, y: y + FLOOR_NAME - 8, 'text-anchor': 'middle', 'font-family': PICTURE_FONT, 'font-size': 20, fill: '#000000' }, [f.name])], installed)))
        y += FLOOR_NAME
      }
      // One label for the whole sheet, stamped below, not one per plan (MSG-3).
      const svg = pictureToSvg({ ...picture, nodes: forSkia(picture.nodes, installed) }, 1, { label: false })
      const left = x + Math.round((columnWidth - width) / 2)
      parts.push(svg.replace(/^<svg /, `<svg x="${left}" y="${y}" `))
      panels.push({ floor: f.id, pixelToMetres: pixelTransform(picture, 'plan', { x: left, y }) })
      // The drawing's own band of title and key sits under it: count it, so it is never cut off.
      y += fullHeight(picture) + (f.name !== null ? 8 : 0)
    })
    const size = fitTitle(p.title, columnWidth)
    const title = el('text', { x: x + columnWidth / 2, y: top - 14, 'text-anchor': 'middle', 'font-family': PICTURE_FONT, 'font-size': size, 'font-weight': 'bold', fill: '#000000' }, [p.title])
    parts.push(toSvg(forSkia([title], installed)))
    // CMD-92: what differs in this option, under its drawings.
    const lines = (p.caption ?? []).flatMap((line) => captionLines(line, columnWidth))
    if (lines.length > 0) {
      y += 10
      lines.forEach((line, k) => parts.push(toSvg(forSkia([el('text', { x: x + columnWidth / 2, y: y + 16 + k * 20, 'text-anchor': 'middle', 'font-family': PICTURE_FONT, 'font-size': 16, fill: '#333333' }, [line])], installed))))
      y += lines.length * 20 + 6
    }
    x += columnWidth + GAP
    tallest = Math.max(tallest, y - top)
  })
  const width = x - GAP
  const height = tallest + top
  if (heading !== undefined) {
    parts.push(toSvg(forSkia([el('text', { x: 8, y: 26, 'font-family': PICTURE_FONT, 'font-size': 22, 'font-weight': 'bold', fill: '#000000' }, [heading.title])], installed)))
    let at = 8
    for (const entry of heading.key) {
      parts.push(`<rect x="${at}" y="${head - 18}" width="14" height="14" fill="${entry.colour}"/>`)
      parts.push(toSvg(forSkia([el('text', { x: at + 20, y: head - 6, 'font-family': PICTURE_FONT, 'font-size': 16, fill: '#333333' }, [entry.text])], installed)))
      at += 20 + Math.ceil(entry.text.length * 16 * 0.56) + 28
    }
  }
  const paper = PICTURE_LOOKS[lookOf(look)].colors.paper
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${paper}"/>${parts.join('')}</svg>`
  const image = await loadImage(Buffer.from(sheet))
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  context.fillStyle = paper
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  // VEW-17: one label for the whole sheet, in a caption band under the plans.
  const captionedSheet = captioned(createCanvas, canvas, { paper, ink: PICTURE_LOOKS[lookOf(look)].colors.labelSoft }, language)
  return { png: withLabelMetadata(await captionedSheet.encode('png'), language), width, height: captionedSheet.height, pxPerMetre, panels }
}

const STILL_W = 1200
const STILL_H = 800
const DEG = Math.PI / 180

async function png(image: { data: Uint8ClampedArray; width: number; height: number }, language?: Language): Promise<Uint8Array> {
  const { createCanvas, ImageData } = await loadCanvas()
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.putImageData(new ImageData(image.data, image.width, image.height), 0, 0)
  // VEW-17: the label in a caption band under the picture, and in the file's own metadata.
  return withLabelMetadata(await captioned(createCanvas, canvas, undefined, language).encode('png'), language)
}

export interface CameraView {
  readonly png: Uint8Array
  /** VEW-3: the camera the picture was taken with, the one record the app's 3D view opens at too. */
  readonly camera: CameraRecord
  /** VEW-19: whether the roof is drawn. */
  readonly roof: boolean
}

/**
 * VEW-3: the 3D model as one camera record sees it, with its floor cut away (`cut`). The picture
 * is the app's own scene, taken with `recordCamera`, the settings the app's 3D view opens at for
 * the same record. A camera outside every room sees the ground grid; one in a room does not.
 * VEW-19: the roof is drawn as `roof` says, else as every still decides (`stillRoofShown`).
 */
export async function cameraView(plan: FloorPlan, camera: CameraRecord, language?: Language, roof?: boolean, sun?: SceneSun, size?: PictureSize, look: 'light' | 'presentation' = 'light'): Promise<CameraView> {
  const drawn = roof ?? stillRoofShown(plan, { focus: camera.cut, inside: camera.standingIn.room !== null })
  // VEW-17: the caption band under the still is part of its size.
  // VEW-26: a record framed in portrait (a tower) is drawn standing up, as many pixels.
  const [across, high] = camera.aspectRatio < 1 ? [STILL_H, STILL_W] : [STILL_W, STILL_H]
  // VEW-87: the width and shape asked, else the record's own; the scale on top.
  const asked = size?.width ?? (size?.aspect === undefined ? across : STILL_W)
  const tall = size?.aspect !== undefined ? asked / size.aspect : (asked * high) / across
  const scale = size?.scale ?? 1
  const width = Math.max(1, Math.round(asked * scale))
  const height = Math.max(1, Math.round(tall * scale))
  const image = planStill(plan, { camera, width, height: height - captionHeight(width), look, supersample: 2, roof: drawn, ...(sun === undefined ? {} : { sun }) })
  return { png: await png(image, language), camera, roof: drawn }
}

/**
 * Where to stand in a room to look toward a point or a heading (degrees clockwise from the top
 * of the drawing): back from its middle, away from what is looked at, so more of the room is seen.
 */
export function eyeStand(polygon: readonly Vec2[], toward: Vec2 | number, holes: readonly (readonly Vec2[])[] = []): Vec2 {
  const centre = poleOfInaccessibility(polygon, undefined, holes).point
  const heading = typeof toward === 'number' ? toward : ((Math.atan2(toward.x - centre.x, toward.y - centre.y) / DEG) % 360 + 360) % 360
  return standBack(polygon, holes, centre, heading)
}

/** A point behind the room's middle, opposite the heading, still well inside the room. */
function standBack(polygon: readonly Vec2[], holes: readonly (readonly Vec2[])[], centre: Vec2, heading: number): Vec2 {
  const dir = { x: -Math.sin(heading * DEG), y: -Math.cos(heading * DEG) }
  let best = centre
  for (let step = 0.25; step < 20; step += 0.25) {
    const p = { x: centre.x + dir.x * step, y: centre.y + dir.y * step }
    if (!insideBy(polygon, p, 0.4) || holes.some((hole) => insideBy(hole, p, 0) || !outsideBy(hole, p, 0.4))) break
    best = p
  }
  return best
}

/** Whether a point is at least `margin` from every side of a hole. */
function outsideBy(ring: readonly Vec2[], p: Vec2, margin: number): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < margin) return false
  }
  return true
}

function insideBy(polygon: readonly Vec2[], p: Vec2, margin: number): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside
  }
  if (!inside) return false
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!
    const b = polygon[(i + 1) % polygon.length]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < margin) return false
  }
  return true
}
