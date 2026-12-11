/**
 * LVL-9: a section as a picture.
 *
 * Nothing here works out the section: the core does (`planSection`), and gives the cut parts
 * joined, what lies beyond them farthest first, the ground, the levels, the rooms and what it
 * took. This paints them, in the plan's looks and paper line weights (SHT-1):
 *
 * - what lies beyond the cut first, farthest first, each face filled with paper so it hides what is
 *   behind it, in the light `beyond` line;
 * - the cut parts solid, in the walls' tone, under the heavy outline the plan's cut walls have
 *   (written twice the `cut` pen, its inner half under the fill), or solid with no outline in a
 *   screen look; SHT-76: in a paper look, paper under that outline, each part hatched by what it
 *   is made of and, at 1:50 and larger, in its layers, a glazed part two thin lines
 *   (`sectionCut.ts`), and nothing tinted;
 * - CNT-48: the fixtures and furniture the line cuts, in paper with a light outline, over the cut;
 * - what the section takes that the plan does not state, over the cut in a light tint and a dashed
 *   outline, never a hatch (a hatch reads as a material);
 * - VEW-65: the earth under the ground, in the cut, filled with paper and hatched as a material, the
 *   building's part below the ground left out of it, over the picture's whole width (`sectionEarth`);
 * - the ground line, twice as heavy as the cut, out to the picture's edges;
 * - each room's name and height, and the level of every floor, roof and the ground beside the
 *   building, each on a datum line back to what it marks and staggered clear of the next (VEW-84,
 *   `levelMarks.ts`); LVL-20: a sloped roof's eaves and ridge, and under it each room's headroom
 *   bands, a dashed line at each band's height where the room has that much over its floor;
 * - under it, the section's name and line, and the list of what was taken.
 *
 * SHT-80: a drawing part may ask for its level marks on a side of its choosing, its headroom bands
 * left off, and its earth and ground line across a stretch of its own; each left out is drawn as
 * before.
 *
 * Pure: no DOM, no React.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Bounds, MaterialHatch, SectionLayer, PlanSection, PlanState, SectionChain, SectionLine, SectionPiece, Vec2 } from '@ongrid/floorplan/geometry'
import { hatchRings, levelText, limit, metresText, planSection, sectionBuildUp, sectionChains, sectionEarth, sectionGroundLine, tolerance } from '@ongrid/floorplan/geometry'
import { buildUpNodes } from './sectionBuildUp'
import { CUT_HATCHES, cutDrafting, cutKindOf, hatchedPiece, hatchesClearOf, materialCutKind, type CutDrafting } from './sectionCut'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import { FRAME_MARGIN, fitTo, pathOf } from '../canvas2d/viewport'
import { labelObstacles, placeLabel } from './sectionLabels'
import { cutOpeningNodes, faceOpeningNodes, type OpeningPens } from './sectionOpenings'
import { chainBands, sectionChainNodes } from './sectionDimensions'
import { levelMarksBeside, levelMarksWidth, levelSidesAs, type BuildingSpan, type LevelMarkInput, type LevelSidesAsked } from './levelMarks'
import type { PictureKey } from './faults'
import { wrapText } from './faults'
import { TEXT_PX, lengthText, lineMetres, paperScaleOf } from './look'
import type { Look } from './look'
import type { Picture, PictureOptions } from './planSvg'
import { DEFAULT_WIDTH, displayOfPicture, lookOf } from './planSvg'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'
import { DEFAULT_LANGUAGE, languageDecimal, num, said, type Language, type MessageKey, type Said } from '@ongrid/floorplan/messages'
import { guardNodes, type GuardRect } from './guardShapes'
import { drawingText, saidText, type DrawingWords } from './words'
import { METRES, showLength, type Display } from '@ongrid/floorplan/types/units'
import { scaleBarNodes, sectionTitle } from './sideTitle'
import { highestLimit, limitLineNodes, type LimitLineInput } from './limitLines'
import { SECTION_TINT, keysTogether, roomUses, usesKeyBand } from './useColour'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { sectionContextNodes } from './sectionContext'
import { beyondPart, sectionTiers } from './sectionDepth'
import { gridHeadroomPx, gridMarkNodes } from './gridMarks'
import { phaseSideOf, withSectionPhases } from './phaseSides'
import { sectionFigures } from '@ongrid/floorplan/figures/drawings'
import type { FigureSettings } from '@ongrid/floorplan/figures/types'
import { figureNodes, modelLineNodes, modelLines, modelLinesFor, withoutEdges, wordBoxes, type ModelLines } from './modelLines'

export interface SectionPictureOptions {
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** Height in pixels. By default it follows the section's shape, between 0.4 and 2.5 times the width. */
  readonly height?: number
  /** A named look or one of your own, as for a plan: `working` by default. */
  readonly look?: PictureOptions['look']
  /** N in 1:N for a paper look's pens, as for a plan; the picture's own when left out. */
  readonly paperScale?: number
  /** The section's name on the drawing and in the list under it. `A` by default. */
  readonly label?: string
  /** SHT-34: the section's own title after its letter in the band under it ("Section B–B: Through the stair"); none when left out. */
  readonly title?: string
  /** MSG-11: the language of its words; the plan's own display language when left out. */
  readonly language?: Language
  /** VEW-20: the units its levels and heights are written in; the plan's own display when left out. */
  readonly display?: Display
  /** VEW-89: the dimension chains up its left side and along the cut. On by default. */
  readonly dimensions?: boolean
  /**
   * VEW-92: drawn at this paper scale (N in 1:N) as a drawing of a set: its name in the band under
   * it ends with the scale ("Section A–A 1:100") and a scale bar follows it. The caller sizes the
   * picture to the scale; nothing is added when left out.
   */
  readonly heading?: { readonly scale: number }
  /** ARE-100: the person's height limit, a dashed line at each level it reaches over the floors it is for. None when left out. */
  readonly limits?: readonly LimitLineInput[]
  /** SHT-45: `use` fills each room it cuts by its use, with the uses in a key under it. Plain when left out. */
  readonly colourBy?: 'use'
  /** SHT-62: the layers in the cut walls, slabs and roofs, the footings, ceiling voids and roof falls. On by default. */
  readonly buildUps?: boolean
  /** SHT-40: on a plan with phases, the building before the work or after it (the default), its work marked and keyed (`phaseSides.ts`). */
  readonly state?: PlanState
  /**
   * The line crate to draw the edges with, from the building's 3D model exactly as seen and cut
   * (`modelLines.ts`); left out or none, the section's own edges. Used only as built.
   */
  readonly lines?: ModelLines
  /** Scale figures in the rooms cut, in the finest pen; none when left out. */
  readonly figures?: FigureSettings
  /**
   * SHT-76: in a paper look at 1:50 and larger, the hatch a stated build-up's layer is drawn with,
   * by its material: the construction set gives the one its types sheet draws it with. Left out,
   * or null for a material, a layer is hatched by the kind its material names (`sectionCut.ts`).
   */
  readonly layerHatch?: (material: string) => MaterialHatch | null
  /** SHT-80: the side the level marks stand on: `auto` (the default), each on its part's side; or `left`, `right` or `both`. */
  readonly levelSides?: LevelSidesAsked
  /** SHT-80: under a sloped roof, each room's headroom bands (LVL-20); on when left out. */
  readonly headroom?: boolean
  /** SHT-80: the stretch across the section, in metres, the earth and the ground line are drawn over; the picture's width when left out. */
  readonly span?: { readonly from: number; readonly to: number }
}

/** A section's picture, with the section it was drawn from, for the words that go with it. */
export interface SectionPicture extends Picture {
  readonly section: PlanSection
  /** VEW-89: the dimension chains drawn on it; none when they were turned off. */
  readonly chains: readonly SectionChain[]
}

/** VEW-89: the chains a section is drawn with: none when they are turned off. */
const chainsOf = (section: PlanSection, options: Pick<SectionPictureOptions, 'dimensions'>): SectionChain[] => (options.dimensions === false ? [] : sectionChains(section))

const MIN_SHAPE = 0.4
const MAX_SHAPE = 2.5
/** How opaque the tint over an assumed part is: light enough to leave the cut's outline readable. */
const ASSUMED_TINT = 0.22
/** A dash and its gap, in pixels, in the key's swatch. */
const ASSUMED_DASH_PX = [4, 3] as const
const KEY_MARGIN_PX = 16
/** SHT-76: how far a part's hatch keeps clear of a word over it, in pixels: the paper halo round room names. */
const HALO_PX = 2
const KEY_LINE_PX = 17
/** VEW-65: how far apart the earth's hatch lines are: in millimetres on paper, in pixels on screen. */
const EARTH_MM = 2
const EARTH_PX = 9

const n = (value: number): string => lengthText(value)
/** What an assumed part, a ceiling void and the key's swatch are filled with: a light tint, or none in a drafted look (SHT-76). */
const assumedFill = (look: Look, tinted: boolean): Attrs => (tinted ? { fill: look.colors.dimension, 'fill-opacity': ASSUMED_TINT } : { fill: 'none' })
const pixelGroup = (at: Vec2, mpp: number): string => `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})`
const piecesPath = (pieces: readonly SectionPiece[]): string => pieces.map((p) => pathOf(p.outline) + p.holes.map(pathOf).join('')).join('')
const lineOf = (a: Vec2, b: Vec2): string => `M${a.x.toFixed(4)},${(-a.y).toFixed(4)}L${b.x.toFixed(4)},${(-b.y).toFixed(4)}`
/** VEW-86: a line through points in order; two points are `lineOf`'s line. */
const polylineOf = (points: readonly Vec2[]): string => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(4)},${(-p.y).toFixed(4)}`).join('')

/**
 * MSG-11: the words of a section: its language, the call's or the plan's own, with that
 * language's decimal mark, or the one the plan's display states. English keeps the point, as a
 * section writes its levels in metres whatever the display says.
 */
function sectionWords(plan: FloorPlan, asked: Language | undefined): DrawingWords {
  const language = asked ?? plan.display?.language ?? DEFAULT_LANGUAGE
  return { language, decimal: language === DEFAULT_LANGUAGE ? 'point' : (plan.display?.decimal ?? languageDecimal(language)) }
}

/**
 * VEW-20: the units the levels and heights are written in: the call's, else the plan's display,
 * else metres, with the drawing's own decimal mark.
 */
function unitsOf(plan: FloorPlan, options: SectionPictureOptions, tongue: DrawingWords): Display {
  const base = displayOfPicture(plan, { ...(options.display === undefined ? {} : { labels: { display: options.display } }) }) ?? METRES
  return { ...base, decimal: tongue.decimal }
}

/**
 * The levels beside the drawing: every floor on the left; the roofs and the ground on the right.
 * VEW-84: each beside the building on the side its part stands, a parapet's top with its roof's.
 */
function levelLabels(section: PlanSection, tongue: DrawingWords, units: Display): LevelMarkInput[] {
  const word = (key: MessageKey, level: number): string => drawingText(tongue, key, { level: levelText(level, units) })
  const floors: LevelMarkInput[] = section.levels.map((l) => ({
    level: l.level,
    words: `${levelText(l.level, units)} ${l.name || l.floor}`,
    part: 'section-level',
    prefer: 'left',
    ...(l.from === undefined || l.to === undefined ? {} : { from: l.from, to: l.to }),
    attrs: { 'data-floor': l.floor }
  }))
  const roofs: LevelMarkInput[] = section.roofs.flatMap((r) => {
    const at = { prefer: 'right' as const, from: r.from, to: r.to, attrs: { 'data-floor': r.floor } }
    // LVL-20: a sloped roof the floor states is marked at its eaves and its ridge; any other at its top.
    const tops: LevelMarkInput[] =
      r.pitch !== undefined && r.pitch > 0 && r.eaves !== undefined && r.ridge !== undefined
        ? [
            { ...at, level: r.eaves, words: word('drawing.section.eaves', r.eaves), part: 'section-eaves-level' },
            { ...at, level: r.ridge, words: word('drawing.section.ridge', r.ridge), part: 'section-ridge-level' }
          ]
        : [{ ...at, level: r.level, words: word('drawing.section.roof', r.level), part: 'section-roof-level' }]
    return r.parapet === undefined ? tops : [...tops, { ...at, level: r.parapet, words: word('drawing.section.parapet', r.parapet), part: 'section-parapet-level' }]
  })
  const ground: LevelMarkInput = { level: section.ground.level, words: word('drawing.section.ground', section.ground.level), part: 'section-ground-level', prefer: 'right' }
  return [...floors, ...roofs, ground]
}

/** VEW-84: how far across the section the building stands, the level marks beside it; the section's bounds when it draws nothing of it. */
const buildingOf = (section: PlanSection): BuildingSpan => section.building ?? { from: section.bounds.min.x, to: section.bounds.max.x }

/** What the picture frames: the section, with room beside the building for the level marks, in pixels. */
function frameOf(section: PlanSection, width: number, height: number | undefined, tongue: DrawingWords, units: Display, chains: readonly SectionChain[], readable = false, top: number | null = null, levels: LevelSidesAsked = 'auto'): { framed: Bounds; width: number; height: number } {
  const { left, right } = levelSidesAs(levelLabels(section, tongue, units), buildingOf(section), levels)
  const bands = chainBands(chains)
  const base = section.bounds
  const shape = base.width > 0 && base.height > 0 ? base.height / base.width : 0.5
  const own = Math.round(width * Math.min(Math.max(shape, MIN_SHAPE), MAX_SHAPE))
  // VEW-92: left to its own shape, a tall section is framed no taller than a reader keeps its words readable at.
  const tall = height ?? Math.max(1, readable ? Math.min(own, limit('drawingReadableSide')) : own)
  let framed = base
  // The labels are in pixels and the frame in metres: a few rounds settle how many metres they take.
  for (let round = 0; round < 4; round++) framed = aroundSection(section, levelMarksWidth(left) + bands.left, levelMarksWidth(right), fitTo(framed, width / tall).width / width, bands.bottom, top)
  return { framed, width, height: tall }
}

/**
 * The section's bounds with room for the level marks beside the building, `leftPx` and `rightPx`
 * wide, at `mpp` metres a pixel: the frame widens only where the marks reach past the bounds.
 */
function aroundSection(section: PlanSection, leftPx: number, rightPx: number, mpp: number, bottomPx = 0, top: number | null = null): Bounds {
  const base = section.bounds
  const building = buildingOf(section)
  const min = { x: Math.min(base.min.x, building.from - leftPx * mpp), y: base.min.y - Math.max(TEXT_PX.dimension * 2, bottomPx) * mpp }
  // ARE-100: up to a height limit's line and its words over it.
  const max = { x: Math.max(base.max.x, building.to + rightPx * mpp), y: Math.max(base.max.y, top ?? -Infinity) + Math.max(TEXT_PX.dimension * 2, gridHeadroomPx(section.gridMarks)) * mpp }
  return { min, max, width: max.x - min.x, height: max.y - min.y }
}

/**
 * SHT-23: what a section frames when one pixel is `metresPerPixel` metres, its level marks beside
 * it, in metres with y up: a sheet that draws several sections at one scale sizes each picture to it.
 */
export function sectionFraming(plan: FloorPlan, section: PlanSection, metresPerPixel: number, options: Pick<SectionPictureOptions, 'language' | 'display' | 'dimensions' | 'limits' | 'levelSides'> = {}): Bounds {
  const tongue = sectionWords(plan, options.language)
  const { left, right } = levelSidesAs(levelLabels(section, tongue, unitsOf(plan, options, tongue)), buildingOf(section), options.levelSides)
  const bands = chainBands(chainsOf(section, options))
  // `frameOf` sizes the marks at the zoom `fitTo` frames with its margin round the frame.
  return aroundSection(section, levelMarksWidth(left) + bands.left, levelMarksWidth(right), metresPerPixel * (1 + 2 * FRAME_MARGIN), bands.bottom, highestLimit(options.limits))
}

/** Words at a point of the section, in pixels: centred, upright. */
function words(at: Vec2, text: string, mpp: number, attrs: Attrs, dy = 0): SvgNode {
  return el('g', { transform: pixelGroup(at, mpp) }, [el('text', { y: n(dy), ...attrs }, [text])])
}

/** SHT-80: the sentence that says where the section's line runs and the way it looks, as the band under it writes it. */
export function sectionLineWords(plan: FloorPlan, section: PlanSection, language?: Language): string {
  const tongue = sectionWords(plan, language)
  const { from, to, toward } = section.line
  const point = (p: Vec2) => said('drawing.section.point', { x: num(metresText(p.x)), y: num(metresText(p.y)) })
  return drawingText(tongue, `drawing.section.line.${toward}`, { from: point(from), to: point(to) })
}

/** The band under the drawing: the section's name and line, then what was taken, marked first. */
function sectionKey(section: PlanSection, label: string, width: number, look: Look, tongue: DrawingWords, heading?: { readonly scale: number; readonly metresPerPixel: number }, name?: string, more: readonly { readonly words: string; readonly said?: Said }[] = [], tinted = true): PictureKey {
  const nodes: SvgNode[] = []
  const text = (y: number, words: string, x = KEY_MARGIN_PX, size: number = TEXT_PX.warning): SvgNode => el('text', { x, y: n(y), fill: look.colors.label, 'font-family': look.colors.font, 'font-size': size }, [words])
  const { from, to, toward } = section.line
  const point = (p: Vec2) => said('drawing.section.point', { x: num(metresText(p.x)), y: num(metresText(p.y)) })
  let y = KEY_MARGIN_PX + TEXT_PX.title
  nodes.push(el('text', { 'data-part': 'title', x: KEY_MARGIN_PX, y: n(y), fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.title }, [sectionTitle(label, tongue, heading?.scale, name)]))
  // VEW-92: at a paper scale, its scale bar under its name.
  if (heading !== undefined) {
    const bar = scaleBarNodes(look, KEY_MARGIN_PX, y + 10, heading.metresPerPixel, heading.scale, width, tongue)
    nodes.push(...bar.nodes)
    y += 10 + bar.height
  }
  y += KEY_LINE_PX
  nodes.push(el('g', { 'data-part': 'section-line' }, [text(y, drawingText(tongue, `drawing.section.line.${toward}`, { from: point(from), to: point(to) }))]))
  const marked = section.assumed.filter((a) => a.hatched)
  // SHT-62: and the build-ups and foundations drawn, which the plan does not state either.
  const listed: readonly { readonly words: string; readonly said?: Said }[] = [...section.assumed.filter((a) => !a.hatched), ...more]
  const inner = Math.max(width - 2 * KEY_MARGIN_PX - 30, 80)
  const entry = (words: string, swatch: SvgNode | null): void => {
    const lines = wrapText(words, TEXT_PX.warning, inner)
    y += 4
    nodes.push(el('g', { 'data-part': 'section-taken' }, [
      ...(swatch === null ? [] : [el('g', { transform: `translate(${KEY_MARGIN_PX} ${n(y + 4)})` }, [swatch])]),
      ...lines.map((line, i) => text(y + KEY_LINE_PX * (i + 1) - 4, line, KEY_MARGIN_PX + 30))
    ]))
    y += KEY_LINE_PX * lines.length
  }
  // VEW-38: where the line stands against the building, first: a line that misses it, or stops inside it.
  const reach: Array<'misses' | 'startInside' | 'endInside'> = [
    ...(section.reach.missesBuilding ? (['misses'] as const) : []),
    ...(section.reach.startInside ? (['startInside'] as const) : []),
    ...(section.reach.endInside ? (['endInside'] as const) : [])
  ]
  for (const key of reach) {
    const lines = wrapText(drawingText(tongue, `drawing.section.reach.${key}`), TEXT_PX.warning, inner)
    y += 4
    nodes.push(el('g', { 'data-part': 'section-reach', 'data-reach': key }, lines.map((line, i) => text(y + KEY_LINE_PX * (i + 1) - 4, line))))
    y += KEY_LINE_PX * lines.length
  }
  if (marked.length > 0) {
    y += KEY_LINE_PX
    nodes.push(text(y, drawingText(tongue, 'drawing.section.hatched')))
    for (const a of marked) entry(saidText(tongue, a.words, a.said), el('rect', { 'data-part': 'key-swatch', x: 0, y: 0, width: 22, height: 10, ...assumedFill(look, tinted), stroke: look.colors.label, 'stroke-width': 1, 'stroke-dasharray': ASSUMED_DASH_PX.join(' ') }))
  }
  if (listed.length > 0) {
    y += KEY_LINE_PX
    nodes.push(text(y, drawingText(tongue, 'drawing.section.listed')))
    for (const a of listed) entry(saidText(tongue, a.words, a.said), null)
  }
  // SHT-44: the neighbours cut, their footings, the underpinning and the party walls.
  const round = section.context?.notes ?? []
  if (round.length > 0) {
    y += KEY_LINE_PX
    nodes.push(el('g', { 'data-part': 'section-context-key' }, [text(y, drawingText(tongue, 'drawing.section.context.heading'))]))
    for (const note of round) entry(saidText(tongue, note.words, note.said), null)
  }
  return { height: Math.ceil(y + KEY_MARGIN_PX), nodes }
}

/**
 * SHT-76: the parts of the cut, each paper hatched by its kind, over the cut's paper and inside
 * its heavy outline, which is their one edge, as a poche has: every part at 1:100 and smaller, each as one poche; at 1:50
 * and larger each piece no layer of its part lies in (a part with no build-up, a rib a slab's
 * layers skip).
 */
function cutPartNodes(section: PlanSection, drafting: CutDrafting, layers: readonly SectionLayer[], kinds: ReadonlyMap<string, keyof typeof CUT_HATCHES>, look: Look): SvgNode[] {
  const near = tolerance('shellGrid')
  const within = (inner: readonly Vec2[], outer: readonly Vec2[]): boolean => {
    const xs = outer.map((p) => p.x)
    const ys = outer.map((p) => p.y)
    return inner.every((p) => p.x >= Math.min(...xs) - near && p.x <= Math.max(...xs) + near && p.y >= Math.min(...ys) - near && p.y <= Math.max(...ys) + near)
  }
  return section.parts.flatMap((part) => {
    if (part.kind === 'item' || part.glazed === true) return []
    const key = `${part.kind}:${part.id}`
    const own = layers.filter((layer) => layer.part === part.kind && layer.id === part.id)
    const rings = part.rings.filter((ring) => !own.some((layer) => within(layer.ring, ring)))
    if (rings.length === 0) return []
    const kind = kinds.get(key) ?? 'concrete'
    return [hatchedPiece({ 'data-part': 'section-cut-part', 'data-kind': part.kind, 'data-id': part.id, 'data-floor': part.floor, 'data-material': kind }, rings, CUT_HATCHES[kind], drafting, look, false)]
  })
}

/** SHT-76: a pane cut, as a drafter draws glass: its two long faces in thin lines, nothing filled. */
function draftedGlass(id: string, ring: readonly Vec2[], pen: number, ink: string): SvgNode {
  const xs = ring.map((p) => p.x)
  const ys = ring.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // A pane on a slope (a rooflight's) is a four-sided band: its long sides are its faces.
  const slant = ring.length === 4 && ring.some((p, i) => p.x !== ring[(i + 1) % 4]!.x && p.y !== ring[(i + 1) % 4]!.y)
  const [p0, p1, p2, p3] = ring as [Vec2, Vec2, Vec2, Vec2]
  const length = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y)
  const faces = slant
    ? length(p0, p1) + length(p2, p3) >= length(p1, p2) + length(p3, p0)
      ? lineOf(p0, p1) + lineOf(p2, p3)
      : lineOf(p1, p2) + lineOf(p3, p0)
    : x1 - x0 >= y1 - y0
      ? lineOf({ x: x0, y: y0 }, { x: x1, y: y0 }) + lineOf({ x: x0, y: y1 }, { x: x1, y: y1 })
      : lineOf({ x: x0, y: y0 }, { x: x0, y: y1 }) + lineOf({ x: x1, y: y0 }, { x: x1, y: y1 })
  return el('g', { 'data-part': 'section-glass', 'data-id': id }, [el('path', { 'data-part': 'section-glass-face', d: faces, fill: 'none', stroke: ink, 'stroke-width': n(pen) })])
}

/**
 * The section of `plan` along `line` as a picture, framed with its level marks, and the list of
 * what it took under it.
 */
export function sectionPicture(plan: FloorPlan, line: SectionLine, options: SectionPictureOptions = {}): SectionPicture {
  const section = planSection(plan, line, options.state)
  const look = lookOf(options.look)
  const label = options.label ?? 'A'
  const tongue = sectionWords(plan, options.language)
  const requested = options.width ?? DEFAULT_WIDTH
  if (!Number.isInteger(requested) || requested < 1) throw new RangeError(`The picture's width must be a whole number of pixels, at least 1: got ${requested}`)
  const units = unitsOf(plan, options, tongue)
  const chains = chainsOf(section, options)
  const { framed, width, height } = frameOf(section, requested, options.height, tongue, units, chains, options.width === undefined, highestLimit(options.limits), options.levelSides)
  const view = fitTo(framed, width / height, 0)
  const mpp = view.width / width
  const lines = lineMetres(look, mpp, options.paperScale)
  const paper = look.colors.paper
  const nodes: SvgNode[] = []
  // SHT-76: a paper look drafts its cut: paper, hatched by what each part is made of; no tint.
  const drafting = cutDrafting(look, mpp, options.paperScale)
  const cutFill = drafting === null ? look.colors.wall : paper

  // SHT-47: the structural grid's lines, under everything the drawing draws.
  nodes.push(...gridMarkNodes(section.gridMarks, section.bounds.min.y, section.bounds.max.y, mpp, look, options.paperScale))

  // What lies beyond, farthest first: each face hides what is behind it.
  const pens: OpeningPens = { ink: look.wallOutline ?? look.ink, paper, solid: cutFill, heavy: lines.width('wallOutline'), light: lines.width('elevationBack'), mpp }
  const tiers = sectionTiers(section.beyond)
  const beyond: SvgNode[] = section.beyond.flatMap((face, i) => {
    const tier = tiers[i]!
    const pen = n(lines.width(beyondPart(tier)))
    return [
      face.edge === null
        ? el('path', { 'data-part': 'section-beyond', 'data-kind': face.kind, 'data-id': face.id, 'data-tier': String(tier), d: piecesPath(face.pieces), fill: paper, 'fill-rule': 'evenodd', stroke: look.colors.dimension, 'stroke-width': pen, 'stroke-linejoin': 'round' })
        : el('path', { 'data-part': 'section-beyond', 'data-kind': face.kind, 'data-id': face.id, 'data-tier': String(tier), 'data-edge': 'true', d: lineOf(face.edge[0], face.edge[1]), fill: 'none', stroke: look.colors.dimension, 'stroke-width': pen }),
      ...faceOpeningNodes(face.openings ?? [], pens)
    ]
  })
  nodes.push(el('g', { 'data-part': 'section-beyond-group' }, beyond))
  // SHT-60: the guards: those seen beyond the cut here, over the faces; those cut over the cut, below.
  const guardRects = (cut: boolean): GuardRect[] => section.guards.filter((g) => g.cut === cut).map((g) => ({ id: g.id, kind: g.kind, stated: g.stated, cut, x0: g.from, x1: g.to, bottom: g.bottom, top: g.top }))
  const seenGuards = guardRects(false)
  if (seenGuards.length > 0) nodes.push(el('g', { 'data-part': 'section-guard-group', 'data-cut': 'false' }, guardNodes('section-guard', seenGuards, { ink: look.colors.dimension, paper, cutFill, width: n(lines.width('elevationBack')), text: n })))

  // VEW-65: the earth, in the cut over the picture's whole width: paper, so it hides what lies beyond
  // it, hatched at 45 degrees as a material is, the building's part below the ground left out.
  const earth = options.span === undefined ? sectionEarth(section, view.x, view.x + view.width) : sectionEarth(section, options.span.from, options.span.to)
  if (earth.pieces.length > 0) {
    const spacing = look.lines.unit === 'mm' ? (EARTH_MM * (options.paperScale ?? paperScaleOf(mpp))) / 1000 : EARTH_PX * mpp
    const hatch = earth.pieces.flatMap((piece) => hatchRings([piece.outline, ...piece.holes], spacing, Math.PI / 4)).map(([a, b]) => lineOf(a, b)).join('')
    nodes.push(
      el('g', { 'data-part': 'section-earth-group' }, [
        el('path', { 'data-part': 'section-earth', d: piecesPath(earth.pieces), fill: paper, 'fill-rule': 'evenodd', stroke: 'none' }),
        ...(hatch === '' ? [] : [el('path', { 'data-part': 'section-earth-hatch', d: hatch, fill: 'none', stroke: look.lines.unit === 'mm' ? look.ink : look.colors.dimension, 'stroke-width': n(lines.width('hatch')) })])
      ])
    )
  }

  // VEW-91: the site's ponds and lakes the line runs through: their water down to the bed, over the earth.
  const water = section.water ?? []
  if (water.length > 0) {
    nodes.push(el('g', { 'data-part': 'section-water-group' }, water.map((w, i) => {
      const ring = [...w.bed.map(([x, y]) => ({ x, y })).reverse(), { x: w.x0, y: w.level }, { x: w.x1, y: w.level }]
      return el('g', { 'data-part': 'section-water', 'data-id': w.id }, [
        el('path', { 'data-part': 'section-water-body', d: pathOf(ring), fill: look.site.poolFill, stroke: look.site.poolEdge, 'stroke-width': n(lines.width('elevationBack')), 'stroke-linejoin': 'round' }),
        el('path', { 'data-part': 'section-water-level', d: lineOf({ x: w.x0, y: w.level }, { x: w.x1, y: w.level }), fill: 'none', stroke: look.site.poolEdge, 'stroke-width': n(lines.width('elevationGround')) }),
      ], `water:${i}`)
    })))
  }

  // SHT-45: each room cut filled by its use, over what lies beyond it, light enough to read its lines.
  const tinted = new Set<RoomUse>()
  if (options.colourBy === 'use') {
    const uses = roomUses(plan)
    const fills = section.rooms.flatMap((room) => {
      const use = uses.get(`${room.floor}\u0000${room.room}`)
      if (use === undefined || room.open === true) return []
      tinted.add(use)
      const ring = [{ x: room.from, y: room.floorLevel }, { x: room.to, y: room.floorLevel }, { x: room.to, y: room.floorLevel + room.height }, { x: room.from, y: room.floorLevel + room.height }]
      return [el('path', { 'data-part': 'section-room-use', 'data-id': room.room, 'data-floor': room.floor, 'data-use': use, d: pathOf(ring), fill: look.tints.uses[use], 'fill-opacity': SECTION_TINT, stroke: 'none' })]
    })
    if (fills.length > 0) nodes.push(el('g', { 'data-part': 'section-uses' }, fills))
  }
  // SHT-44: the neighbours and their footings under the cut; the underpinning and party walls over it.
  const context = sectionContextNodes(section, look, lines, mpp, tongue, units, drafting)
  nodes.push(...context.under)
  // SHT-62: the build-ups and foundations, worked out beside the section; the footings go under the cut.
  const built = options.buildUps === false ? null : sectionBuildUp(plan, section)
  const kinds = new Map(section.parts.map((part) => [`${part.kind}:${part.id}`, cutKindOf(plan, part)]))
  const kindHatch = (key: string): MaterialHatch => CUT_HATCHES[kinds.get(key) ?? 'concrete']
  // SHT-76: a layer of a stated build-up by its material's hatch, else by what its material or its part is.
  const layerHatch = (layer: { readonly part: string; readonly id: string; readonly kind: string; readonly material?: string }): MaterialHatch | null => {
    if (layer.material !== undefined) {
      const named = options.layerHatch?.(layer.material) ?? null
      const kind = named === null ? materialCutKind(layer.material) : null
      return named ?? (kind === null ? kindHatch(`${layer.part}:${layer.id}`) : CUT_HATCHES[kind])
    }
    // A layer Grid takes: its part's solid by the part's kind; a screed or covering open.
    return layer.kind === 'solid' ? kindHatch(`${layer.part}:${layer.id}`) : null
  }
  const buildUp = built === null ? null : buildUpNodes(built, look, lines, mpp, options.paperScale, drafting === null ? null : { drafting, hatchOf: layerHatch })
  if (buildUp?.under != null) nodes.push(buildUp.under)

  // The cut: solid, under the heavy outline in a paper look; SHT-76: drafted, each part hatched in it.
  const cutPath = piecesPath(section.cut)
  if (cutPath !== '') {
    const cut: SvgNode[] = []
    if (look.wallOutline !== null) {
      cut.push(el('path', { 'data-part': 'section-cut-outline', d: cutPath, fill: 'none', stroke: look.wallOutline, 'stroke-width': n(2 * lines.width('wallOutline')), 'stroke-linejoin': 'miter' }))
    }
    cut.push(el('path', { 'data-part': 'section-cut', d: cutPath, fill: cutFill, 'fill-rule': 'evenodd' }))
    // The layers drawn: those of the parts the build-ups drew in layers.
    const drawnLayers = (built?.layers ?? []).filter((layer) => (buildUp?.layered ?? []).includes(`${layer.part}:${layer.id}`))
    if (drafting !== null) cut.push(...cutPartNodes(section, drafting, drawnLayers, kinds, look))
    nodes.push(el('g', { 'data-part': 'section-cut-group' }, cut))
  }

  if (buildUp?.over != null) nodes.push(buildUp.over)

  // VEW-23: a glazed wall is cut as glass in a frame, never solid: paper inside a frame, a glass
  // line along its long way, and a mullion where the cut ends (the frame's short sides).
  const panes = section.glass.flatMap((part) => part.rings.map((ring) => ({ id: part.id, ring })))
  if (panes.length > 0 && drafting !== null) nodes.push(el('g', { 'data-part': 'section-glass-group' }, panes.map(({ id, ring }) => draftedGlass(id, ring, lines.width('glass'), look.ink))))
  else if (panes.length > 0) {
    const frame = look.wallOutline ?? look.ink
    const glassNodes: SvgNode[] = panes.map(({ id, ring }) => {
      const xs = ring.map((p) => p.x)
      const ys = ring.map((p) => p.y)
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const wide = x1 - x0 >= y1 - y0
      // SHT-53: a pane on a slope (a rooflight's) is a four-sided band: its glass line joins the middles of its short sides.
      const slant = ring.length === 4 && ring.some((p, i) => p.x !== ring[(i + 1) % 4]!.x && p.y !== ring[(i + 1) % 4]!.y)
      const [p0, p1, p2, p3] = ring as [Vec2, Vec2, Vec2, Vec2]
      const long = slant && Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p3.x - p2.x, p3.y - p2.y) >= Math.hypot(p2.x - p1.x, p2.y - p1.y) + Math.hypot(p0.x - p3.x, p0.y - p3.y)
      const middle = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      const mid = slant ? (long ? lineOf(middle(p1, p2), middle(p3, p0)) : lineOf(middle(p0, p1), middle(p2, p3))) : wide ? lineOf({ x: x0, y: (y0 + y1) / 2 }, { x: x1, y: (y0 + y1) / 2 }) : lineOf({ x: (x0 + x1) / 2, y: y0 }, { x: (x0 + x1) / 2, y: y1 })
      const mullions = slant ? (long ? lineOf(p1, p2) + lineOf(p3, p0) : lineOf(p0, p1) + lineOf(p2, p3)) : wide ? lineOf({ x: x0, y: y0 }, { x: x0, y: y1 }) + lineOf({ x: x1, y: y0 }, { x: x1, y: y1 }) : lineOf({ x: x0, y: y0 }, { x: x1, y: y0 }) + lineOf({ x: x0, y: y1 }, { x: x1, y: y1 })
      return el('g', { 'data-part': 'section-glass', 'data-id': id }, [
        el('path', { 'data-part': 'section-glass-frame', d: pathOf(ring), fill: paper, stroke: frame, 'stroke-width': n(2 * lines.width('wallOutline')), 'stroke-linejoin': 'miter' }),
        el('path', { 'data-part': 'section-glass-line', d: mid, fill: 'none', stroke: frame, 'stroke-width': n(lines.width('wallOutline')) }),
        el('path', { 'data-part': 'section-mullion', d: mullions, fill: 'none', stroke: frame, 'stroke-width': n(2 * lines.width('wallOutline')) })
      ])
    })
    nodes.push(el('g', { 'data-part': 'section-glass-group' }, glassNodes))
  }
  nodes.push(...context.over)

  // SHT-48: the doors and windows the line cuts, as their glass, frame, sill and head.
  nodes.push(...cutOpeningNodes(section.openings, pens))

  // CNT-48: the fixtures and furniture the line cuts: paper in a light outline, over the cut, so a
  // kitchen island reads as a thing standing in the room and never as structure.
  const items = section.items.filter((part) => part.rings.length > 0)
  if (items.length > 0) {
    const outline = look.lines.unit === 'mm' ? look.ink : look.colors.dimension
    nodes.push(el('g', { 'data-part': 'section-item-group' }, items.map((part) => el('path', { 'data-part': 'section-item', 'data-id': part.id, d: part.rings.map((ring) => pathOf(ring)).join(''), fill: paper, stroke: outline, 'stroke-width': n(lines.width('wallOutline')), 'stroke-linejoin': 'round' }))))
  }

  // The edges from the building's model, in place of the faces' and the cut's own: the cut's
  // outline drawn as before, twice the cut pen with its inner half under the fill, along the
  // model's cut; what lies beyond and the fittings cut over the cut. The doors and windows cut
  // keep their own drawing (glass, frame, sill and head).
  const drawer = modelLinesFor(options.lines, options.state)
  const model = drawer === null || section.cut.length === 0 ? null : modelLines(plan, { kind: 'section', line }, drawer)
  if (model !== null) {
    const outline = model.filter((l) => l.role === 'cut').map((l) => polylineOf(l.points.map(([x, y]) => ({ x, y })))).join('')
    const kept = withoutEdges(nodes, (node, parent) => node.attrs['data-part'] === 'section-beyond' || node.attrs['data-part'] === 'section-item' || parent?.attrs['data-part'] === 'section-opening-beyond') as SvgNode[]
    nodes.splice(0, nodes.length, ...kept.map((node) => (node.attrs['data-part'] !== 'section-cut-group' ? node : { ...node, children: node.children.map((c) => (typeof c !== 'string' && c.attrs['data-part'] === 'section-cut-outline' ? { ...c, attrs: { ...c.attrs, d: outline } } : c)) })))
    const seen = model.filter((l) => l.kind !== 'cut' || (l.role !== 'cut' && l.role !== 'opening'))
    nodes.push(modelLineNodes(seen, 'section-lines', (part) => lines.width(part), () => look.colors.dimension, lines.dash('above')))
  }
  // The figures stand here, over the cut and under the guards; they are placed last, clear of every word.
  const figuresAt = nodes.length

  const cutGuards = guardRects(true)
  if (cutGuards.length > 0) nodes.push(el('g', { 'data-part': 'section-guard-group', 'data-cut': 'true' }, guardNodes('section-guard', cutGuards, { ink: look.wallOutline ?? look.ink, paper, cutFill, width: n(Math.max(lines.width('wallOutline'), lines.width('elevationBack'))), text: n })))

  // SHT-54: a stated ceiling: the void over it in a light tint and a dashed outline, as what Grid
  // took is, then its boards solid in the cut's ink, the bulkheads' sides with them.
  const ceilings = section.ceilings ?? []
  if (ceilings.length > 0) {
    const pen = lines.width('hatch')
    const ink = look.lines.unit === 'mm' ? look.ink : look.colors.label
    nodes.push(
      el('g', { 'data-part': 'section-ceiling-group' }, ceilings.map((c) => el('g', { 'data-part': 'section-ceiling', 'data-id': c.room, 'data-floor': c.floor }, [
        ...(c.above.length === 0 ? [] : [el('path', { 'data-part': 'section-ceiling-void', d: piecesPath(c.above), ...assumedFill(look, drafting === null), 'fill-rule': 'evenodd', stroke: ink, 'stroke-width': n(pen), 'stroke-dasharray': `${n(pen * 6)} ${n(pen * 4)}`, 'stroke-linejoin': 'round' })]),
        ...(c.cut.length === 0 ? [] : [el('path', { 'data-part': 'section-ceiling-cut', d: piecesPath(c.cut), fill: look.ink, 'fill-rule': 'evenodd', stroke: look.ink, 'stroke-width': n(lines.width('wallOutline')), 'stroke-linejoin': 'miter' })])
      ])))
    )
  }

  // What was taken, over the cut: a light tint and a dashed outline, which no material has.
  const marked = section.assumed.filter((a) => a.hatched && a.pieces.length > 0)
  if (marked.length > 0) {
    const pen = lines.width('hatch')
    const outline = look.lines.unit === 'mm' ? look.ink : look.colors.label
    nodes.push(el('g', { 'data-part': 'section-assumed-group' }, marked.map((a) => el('path', { 'data-part': 'section-assumed', 'data-kind': a.kind, 'data-ids': a.ids.join(' '), d: piecesPath(a.pieces), ...assumedFill(look, drafting === null), 'fill-rule': 'evenodd', stroke: outline, 'stroke-width': n(pen), 'stroke-dasharray': `${n(pen * 6)} ${n(pen * 4)}`, 'stroke-linejoin': 'round' }))))
  }

  // The ground outside the building, in a facade's ground line (LVL-8), so the two drawings match;
  // VEW-65: out to the picture's edges with the earth.
  const g = section.ground
  if (earth.segments.length > 0) {
    // CNT-49: on a slope, the line follows the ground along the cut.
    // VEW-86: through spot levels, through every point of its profile.
    const d = earth.segments.map(([a, b]) => polylineOf(sectionGroundLine(g, a, b).map(([x, y]) => ({ x, y })))).join('')
    nodes.push(el('path', { 'data-part': 'section-ground', 'data-stated': String(g.stated), d, fill: 'none', stroke: look.ink, 'stroke-width': n(lines.width('elevationGround')), 'stroke-linecap': 'butt' }))
  }

  // VEW-38: a line that ends inside the building breaks the cut there: a zigzag across its height.
  const ends = [...(section.reach.startInside ? [0] : []), ...(section.reach.endInside ? [section.length] : [])]
  if (ends.length > 0) {
    const ys = section.bounds
    const zig = (x: number): string => {
      const steps = 6
      const amp = 5 * mpp
      const top = ys.max.y
      const step = (ys.max.y - ys.min.y) / steps
      return Array.from({ length: steps + 1 }, (_, i) => `${i === 0 ? 'M' : 'L'}${(x + (i % 2 === 0 ? -amp : amp)).toFixed(4)},${(-(top - i * step)).toFixed(4)}`).join('')
    }
    nodes.push(el('g', { 'data-part': 'section-break-group' }, ends.map((x) => el('path', { 'data-part': 'section-break', 'data-at': x === 0 ? 'start' : 'end', d: zig(x), fill: 'none', stroke: look.ink, 'stroke-width': n(lines.width('wallOutline')), 'stroke-linejoin': 'miter' }))))
  }

  // LVL-57: a sloping ceiling's line on the cut, a cut line from wall face to wall face.
  const ceilingLines = section.rooms.flatMap((room) => (room.ceiling ?? []).filter((line) => line.length >= 2).map((line) => ({ room, line })))
  if (ceilingLines.length > 0) {
    nodes.push(
      el(
        'g',
        { 'data-part': 'section-ceiling-slopes' },
        ceilingLines.map(({ room, line }) =>
          el('path', { 'data-part': 'section-ceiling-slope', 'data-id': room.room, d: polylineOf(line.map((p) => ({ x: p.at, y: p.level }))), fill: 'none', stroke: look.wallOutline ?? look.ink, 'stroke-width': n(lines.width('wallOutline')), 'stroke-linejoin': 'miter' })
        )
      )
    )
  }

  // LVL-20: under a sloped roof, each headroom band a dashed line over the room's floor where it has
  // that much height, with its figure at its start.
  const bands = options.headroom === false ? [] : section.rooms.flatMap((room) => (room.headroom ?? []).map((band) => ({ room, band })))
  if (bands.length > 0) {
    const pen = lines.width('elevationLevel')
    nodes.push(
      el(
        'g',
        { 'data-part': 'section-headroom-group' },
        bands.map(({ room, band }) => {
          const y = room.floorLevel + band.height
          const figure = units.length === 'm' ? num(metresText(band.height)) : showLength(band.height, units)
          return el('g', { 'data-part': 'section-headroom', 'data-id': room.room, 'data-height': n(band.height) }, [
            el('path', { d: lineOf({ x: band.from, y }, { x: band.to, y }), fill: 'none', stroke: look.colors.dimension, 'stroke-width': n(pen), 'stroke-dasharray': `${n(pen * 6)} ${n(pen * 4)}` }),
            words({ x: band.from, y }, drawingText(tongue, 'drawing.section.headroom', { height: figure }), mpp, { 'text-anchor': 'start', fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }, -3)
          ])
        })
      )
    )
  }

  // Each room: its name and height, in the largest empty part of the room's cut (VEW-50), clear of
  // every line and off the solid parts, on a halo of paper so they read on a dark fill.
  const roomWords: Attrs = { 'text-anchor': 'middle', fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.roomArea }
  const roomNodes: SvgNode[] = []
  const obstacles = labelObstacles(section)
  const haloNodes: SvgNode[] = []
  const halo = (text: string, at: Vec2, dy: number, attrs: Attrs): SvgNode[] => {
    haloNodes.push(words(at, text, mpp, { ...attrs, fill: 'none', stroke: paper, 'stroke-width': 4, 'stroke-linejoin': 'round' }, dy))
    return [words(at, text, mpp, attrs, dy)]
  }
  for (const room of section.rooms) {
    const across = (room.to - room.from) / mpp
    const tall = room.height / mpp
    const height = units.length === 'm' ? drawingText(tongue, 'drawing.section.height', { height: num(metresText(room.height)) }) : showLength(room.height, units)
    const name = room.name || room.room
    const attrs = { 'data-part': 'section-room', 'data-id': room.room, 'data-floor': room.floor, 'data-height': n(room.height), 'data-height-stated': String(room.heightStated) }
    const fits = (text: string): boolean => estimateTextWidth(text, TEXT_PX.roomArea) + 8 <= across
    const area = { from: room.from, to: room.to, bottom: room.floorLevel, top: room.floorLevel + room.height }
    const soft = { ...roomWords, fill: look.colors.labelSoft }
    const wide = (a: string, b: string): number => Math.max(estimateTextWidth(a, TEXT_PX.roomArea), estimateTextWidth(b, TEXT_PX.roomArea)) + 8
    // VEW-56: an open-air room or a void has no ceiling, so no height is written; a room too thin
    // for a second line keeps its name.
    const showHeight = room.open !== true
    const both = showHeight && tall >= TEXT_PX.roomArea * 3 && fits(name) && fits(height) ? placeLabel(area, { width: wide(name, height) * mpp, height: (2 * TEXT_PX.roomArea + 8) * mpp }, obstacles) : null
    if (both !== null) {
      roomNodes.push(el('g', attrs, [...halo(name, both, -2, roomWords), ...halo(height, both, TEXT_PX.roomArea + 2, soft)]))
      continue
    }
    const alone = (text: string, words: Attrs): SvgNode[] | null => {
      if (tall < TEXT_PX.roomArea * 1.5 || !fits(text)) return null
      const at = placeLabel(area, { width: wide(text, text) * mpp, height: (TEXT_PX.roomArea + 6) * mpp }, obstacles)
      return at === null ? null : halo(text, at, 4, words)
    }
    // The name is the room's own word: it goes before the height, which only follows a name that does not fit.
    const one = alone(name, roomWords) ?? (showHeight && !fits(name) ? alone(height, soft) : null)
    // Every room keeps its name: one with no clear place for it, a thin one, has it at the middle of its cut.
    const fallback = (): SvgNode[] => halo(name, { x: (room.from + room.to) / 2, y: room.floorLevel + room.height / 2 }, 4, roomWords)
    roomNodes.push(el('g', attrs, one ?? fallback()))
  }
  // ARE-90: each site thing the line runs through, named over it with its level, where its name fits.
  const thingNodes: SvgNode[] = []
  for (const thing of section.things ?? []) {
    const text = `${thing.label} ${levelText(thing.level, units)}`
    if (estimateTextWidth(text, TEXT_PX.dimension) + 4 > (thing.to - thing.from) / mpp) continue
    const attrs = { 'text-anchor': 'middle', fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }
    thingNodes.push(el('g', { 'data-part': 'section-thing', 'data-id': thing.id, 'data-kind': thing.kind, 'data-level': n(thing.level), 'data-stated': String(thing.stated) }, halo(text, { x: (thing.from + thing.to) / 2, y: thing.level }, -4, attrs)))
  }
  if (buildUp?.ceilings != null) nodes.push(buildUp.ceilings)
  nodes.push(el('g', { 'data-part': 'section-room-halos' }, haloNodes))
  nodes.push(el('g', { 'data-part': 'section-rooms' }, roomNodes))
  if (thingNodes.length > 0) nodes.push(el('g', { 'data-part': 'section-things' }, thingNodes))

  // The levels beside the building (VEW-84), each on a datum line back to what it marks.
  const building = buildingOf(section)
  const sides = levelSidesAs(levelLabels(section, tongue, units), building, options.levelSides)
  nodes.push(el('g', { 'data-part': 'section-levels' }, levelMarksBeside(sides, building, mpp, look, lines.width('elevationLevel'))))
  // ARE-100: the person's height limit over the cut parts of the floors it is for.
  if (options.limits !== undefined && options.limits.length > 0) {
    const spanOf = (floors: readonly string[]): BuildingSpan | null => {
      const own = new Set(floors)
      const xs = section.parts.filter((p) => own.has(p.floor)).flatMap((p) => p.rings.flatMap((ring) => ring.map((q) => q.x)))
      return xs.length === 0 ? null : { from: Math.min(...xs), to: Math.max(...xs) }
    }
    nodes.push(el('g', { 'data-part': 'section-height-limits' }, limitLineNodes(options.limits, spanOf, building, mpp, look, lines.width('elevationLevel'))))
  }

  // VEW-89: the dimension chains, past the level marks on the left and under the drawing.
  if (chains.length > 0) nodes.push(el('g', { 'data-part': 'section-dimensions' }, sectionChainNodes(chains, levelMarksWidth(sides.left), mpp, look, options.paperScale, units)))
  // SHT-76: each part's hatch kept clear of the words over it, a halo's width round them.
  if (drafting !== null) {
    const halo = HALO_PX * mpp
    const clear = wordBoxes(nodes).map(([x0, y0, x1, y1]) => [x0 - halo, y0 - halo, x1 + halo, y1 + halo] as const)
    nodes.splice(0, nodes.length, ...(hatchesClearOf(nodes, clear) as SvgNode[]))
  }

  // The words are placed first; a figure moves or is left out, never a word.
  const figureSettings = options.figures
  const figures = figureSettings === undefined ? null : figureNodes(sectionFigures(plan, section, { figures: figureSettings, scale: options.paperScale ?? paperScaleOf(mpp), avoid: wordBoxes(nodes) }).figures, figureSettings.treatment, look, lines.width('elevationOpening'))
  if (figures !== null) nodes.splice(figuresAt, 0, figures)

  const key =keysTogether(sectionKey(section, label, width, look, tongue, options.heading === undefined ? undefined : { scale: options.heading.scale, metresPerPixel: mpp }, options.title, buildUp?.notes ?? [], drafting === null), usesKeyBand(tinted, look, tongue, width))
  const cutRooms = new Set(section.rooms.map((r) => `${r.floor}\u0000${r.room}`)).size
  const title = drawingText(tongue, cutRooms === 1 ? 'drawing.section.title.one' : 'drawing.section.title.many', { section: said('drawing.section.name', { label }), count: cutRooms })
  // SHT-40: the work of its state marked, and keyed under its own band.
  const phased = withSectionPhases({ nodes, key, look, metresPerPixel: mpp, paperScale: options.paperScale, width, words: tongue }, section, phaseSideOf(plan, options.state))
  const picture: SectionPicture = { width, height, view, look, rooms: cutRooms, undecidedDoors: [], nodes: phased.nodes, key: phased.key, title, section, chains }
  return tongue.language === DEFAULT_LANGUAGE ? picture : { ...picture, language: tongue.language }
}
