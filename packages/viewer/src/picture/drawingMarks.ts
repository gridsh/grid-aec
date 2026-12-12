/**
 * LVL-9: the marks a plan carries for its other drawings, as the core places them
 * (`drawingMarks`): a section's cut line with the way it looks, an elevation mark outside each
 * main side of the building, and the level of each room's floor; and ARE-15's schedule marks, each
 * room's and opening's mark in the schedules, in SHT-7's tag; and SHT-27's access marks, each way
 * as a dashed line with an arrow at its end, each turning circle at its size, and each door's and
 * step's words in a tag, drawn heavier where a number falls short of the person's own figure; and CNT-67's
 * set-out marks, each fixture's centre line as a chain line and its dimensions from the wall faces,
 * in the dimensions' colour with a tick at each end; and SHT-72's interior elevation marks, a small
 * disc in a room with an arrow at each wall drawn in elevation and the view's number beyond it,
 * SHT-78 clear of what else the room holds (`interiorPlace.ts`). Each symbol is drawn in pixels
 * round the point the core gives, so it reads the same at any zoom.
 *
 * Pure: no DOM, no React.
 */
import type { Box as WordBox } from '@ongrid/floorplan/figures/types'
import type { CompassPoint, DrawingMarks, InteriorMark, LevelMark, ScheduleMark, SetOutMark, Vec2 } from '@ongrid/floorplan/geometry'
import { levelText } from '@ongrid/floorplan/geometry'
import { dimensionText, estimateTextWidth, labelTextBottom, overlaps, type Box, type LabelKept, type PlacedLabel } from '../canvas2d/labelPlacement'
import type { Look } from './look'
import { TEXT_PX, lengthText, lineMetres } from './look'
import { wordBoxes } from './modelLines'
import { drawnStretches, stretchesWithin } from './sectionBreaks'
import { placeMark, sceneInk, type MarkFootprint, type MarkRoom, type Piece } from './interiorPlace'
import type { Attrs, SvgChild, SvgNode } from './svgNode'
import { el } from './svgNode'
import { ENGLISH_WORDS, drawingText, type DrawingWords } from './words'

const n = (value: number): string => lengthText(value)
const pixelGroup = (at: Vec2, mpp: number): string => `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})`

/** The heavy stroke at each end of a cut line, and the arrow and name beyond it, in pixels. */
const END_PX = 16
const ARROW_PX = 14
const NAME_PX = 28
/** An elevation mark's disc, in pixels. */
const DISC_PX = 12
/** How far under a room's label point its level stands, in pixels: below the name and the area. */
const LEVEL_DY_PX = 32
/** ARE-90: half a spot level's cross, in pixels. */
const SPOT_PX = 4
/** ARE-15: how far over a room's label point its mark's middle stands, in pixels: above its name. */
const ROOM_MARK_DY_PX = 24
/** ARE-15: how far out from its wall's face an opening's mark's middle stands, in pixels. */
const OPENING_MARK_PX = 14
/** VEW-117: how far out from an outside door's face the ground's mark stands, in pixels. */
const DOOR_LEVEL_PX = 12
/** SHT-7's tag: its height, and the room either side of its words, in pixels. */
const TAG_HEIGHT_PX = 17
const TAG_PAD_PX = 10

/** SHT-77: how much room a word gets round its estimated box beyond the pen's width, in pixels: the estimate is a little narrow for the widest capitals. */
const WORD_SLACK_PX = 2

/** SHT-72: an interior elevation mark's disc, how far its arrows and numbers reach from its middle, and how far under the room's label point it stands at most and at least, in pixels. */
const INTERIOR_DISC_PX = 5
const INTERIOR_ARROW_PX = 11
const INTERIOR_NUMBER_PX = 17
const INTERIOR_REACH_PX = INTERIOR_NUMBER_PX + 5
const INTERIOR_DY_PX = 44
const INTERIOR_MIN_DY_PX = 26
/** SHT-72: half an interior mark's arrow across its base, and how far a view's number's baseline is under its middle, in pixels. */
const INTERIOR_ARROW_HALF_PX = 4
const INTERIOR_NUMBER_BASELINE_PX = 3
/**
 * SHT-78: how far apart the points of a room are that its interior mark is tried at, and how far
 * it keeps off a line's ink beyond the pen, in pixels. A line is where it is drawn, so the mark
 * keeps less room off it than off a word, whose box is an estimate (`WORD_SLACK_PX`).
 */
const INTERIOR_STEP_PX = 2
const INTERIOR_LINE_SLACK_PX = 0.5

/** VEW-31: how far a mark is slid out a step at a time to clear what is in its way, in pixels, and the most steps. */
const NUDGE_PX = 4
const NUDGE_MAX = 400
/** VEW-31: how far an elevation mark's disc, arrow and letters reach round its point, in pixels. */
const ELEVATION_REACH_PX = DISC_PX + 11
/** VEW-31: a section head's box: its arrow and name, from the end of the cut, in pixels. */
const HEAD_REACH_PX = NAME_PX + 8

const squareAt = (at: Vec2, half: number): Box => ({ minX: at.x - half, maxX: at.x + half, minY: at.y - half, maxY: at.y + half })

/**
 * VEW-31: the point `at` slid out along `out`, a few pixels at a time, until a box of `half`
 * pixels round it meets none of `avoid`: the point itself when it is clear already.
 */
function clearOf(at: Vec2, out: Vec2, half: number, avoid: readonly Box[], mpp: number, centre: Vec2 = { x: 0, y: 0 }): Vec2 {
  let moved = at
  for (let step = 0; step <= NUDGE_MAX; step++) {
    moved = { x: at.x + out.x * NUDGE_PX * mpp * step, y: at.y + out.y * NUDGE_PX * mpp * step }
    const box = squareAt({ x: moved.x + centre.x * mpp, y: moved.y + centre.y * mpp }, half * mpp)
    if (!avoid.some((other) => overlaps(box, other))) return moved
  }
  return at
}

/**
 * VEW-31: the elevation marks slid out from the building until they touch no chain, figure or grid
 * bubble. `mpp` is metres per pixel. The marks given are not changed.
 */
export function clearElevationMarks(marks: DrawingMarks, avoid: readonly Box[], mpp: number): DrawingMarks {
  if (avoid.length === 0 || marks.elevations.length === 0) return marks
  return { ...marks, elevations: marks.elevations.map((mark) => ({ ...mark, at: clearOf(mark.at, { x: -mark.look.x, y: -mark.look.y }, ELEVATION_REACH_PX, avoid, mpp) })) }
}

/** MSG-11: the letters of the way a side faces, in the drawing's language (`drawing.mark.faces.*`). */
const short = (faces: CompassPoint, words: DrawingWords): string => drawingText(words, `drawing.mark.faces.${faces}`)

/** A triangle pointing along `dir` (on the plan, y up), from `from` px out to `to` px, in a pixel group. */
function arrow(dir: Vec2, from: number, to: number, half: number): string {
  const d = { x: dir.x, y: -dir.y }
  const side = { x: -d.y, y: d.x }
  const p = (along: number, across: number): string => `${n(d.x * along + side.x * across)},${n(d.y * along + side.y * across)}`
  return `M${p(to, 0)}L${p(from, half)}L${p(from, -half)}Z`
}

/** The marks' elements, over the drawing and under the north arrow. `mpp` is metres per pixel. */
export function drawingMarkNodes(marks: DrawingMarks, look: Look, mpp: number, paperScale?: number, words: DrawingWords = ENGLISH_WORDS, avoid: readonly Box[] = [], texts: readonly WordBox[] = []): SvgNode[] {
  const lines = lineMetres(look, mpp, paperScale)
  const ink = look.ink
  const nodes: SvgNode[] = []
  const name: Attrs = { 'text-anchor': 'middle', fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.note, 'font-weight': 'bold' }

  for (const mark of marks.elevations) {
    nodes.push(
      el('g', { 'data-part': 'elevation-mark', 'data-faces': mark.faces, 'data-facade': mark.facade, transform: pixelGroup(mark.at, mpp) }, [
        el('path', { d: arrow(mark.look, DISC_PX - 2, DISC_PX + 9, 7), fill: ink }),
        el('circle', { r: DISC_PX, fill: look.colors.paper, stroke: ink, 'stroke-width': n(lines.width('mark') / mpp) }),
        el('text', { y: '4', ...name, 'font-size': TEXT_PX.dimension }, [short(mark.faces, words)])
      ])
    )
  }

  const level: Attrs = { fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }
  for (const mark of marks.levels) nodes.push(levelMarkNode(mark, mark.at, LEVEL_DY_PX, look, mpp))

  // ARE-90: a spot level on the site: a small cross at its point, its level beside it.
  for (const spot of marks.spots ?? []) {
    nodes.push(
      el('g', { 'data-part': 'spot-level', ...(spot.thing === null ? {} : { 'data-id': spot.thing }), 'data-level': n(spot.level), transform: pixelGroup(spot.at, mpp) }, [
        el('path', { d: `M-${SPOT_PX},0L${SPOT_PX},0M0,-${SPOT_PX}L0,${SPOT_PX}`, fill: 'none', stroke: look.colors.labelSoft, 'stroke-width': n(lines.width('mark') / mpp) }),
        el('text', { x: SPOT_PX + 2, y: -SPOT_PX, ...level }, [levelText(spot.level)])
      ])
    )
  }

  // VEW-117: the ground at an outside door: a small triangle and the level, out from the door's outside face.
  for (const mark of marks.doorLevels ?? []) {
    const away = { x: mark.out.x, y: mark.out.y }
    const side = away.x < -0.1 ? 'end' : Math.abs(away.x) <= 0.1 ? 'middle' : 'start'
    nodes.push(
      el('g', { 'data-part': 'door-level-mark', 'data-id': mark.opening, 'data-level': n(mark.level), transform: pixelGroup(mark.at, mpp) }, [
        el('path', { d: `M${n(away.x * DOOR_LEVEL_PX - 4)},${n(-away.y * DOOR_LEVEL_PX + 7)}L${n(away.x * DOOR_LEVEL_PX + 4)},${n(-away.y * DOOR_LEVEL_PX + 7)}L${n(away.x * DOOR_LEVEL_PX)},${n(-away.y * DOOR_LEVEL_PX + 1)}Z`, fill: look.colors.labelSoft }),
        el('text', { x: n(away.x * (DOOR_LEVEL_PX + 8)), y: n(-away.y * (DOOR_LEVEL_PX + 8) + 3), 'text-anchor': side, ...level }, [drawingText(words, 'drawing.door.ground', { level: levelText(mark.level) })])
      ])
    )
  }

  // SHT-72: under the room's name and level, kept inside the room where it is deep enough.
  for (const mark of marks.interiors ?? []) {
    const dy = Math.max(INTERIOR_MIN_DY_PX, Math.min(INTERIOR_DY_PX, mark.below / mpp - INTERIOR_REACH_PX))
    nodes.push(interiorMarkNode(mark, { x: mark.at.x, y: mark.at.y - dy * mpp }, look, mpp, paperScale))
  }

  if (marks.access !== null) nodes.push(...accessMarkNodes(marks.access, look, mpp, lines))
  for (const mark of marks.setOut) nodes.push(setOutMarkNode(mark, look, mpp, lines))

  // SHT-23: the section named A, then any further ones, each drawn the same way under its own name,
  // under the other marks, which is why they are drawn last and put first.
  // SHT-77: every stroke of a cut is lifted where it would run through words, by the pen's width round
  // each word; the heads stand where they are.
  const cuts: SvgNode[] = []
  const cutAround = [...texts, ...wordBoxes(nodes)]
  const clear = lines.width('mark') + WORD_SLACK_PX * mpp
  /** The strokes from `at` along the unit `way`, over the stretches given, as one path's data. */
  const strokes = (at: Vec2, way: Vec2, stretches: readonly (readonly [number, number])[]): string =>
    stretches.map(([t0, t1]) => `M${n(at.x + way.x * t0)},${n(-(at.y + way.y * t0))}L${n(at.x + way.x * t1)},${n(-(at.y + way.y * t1))}`).join('')
  for (const cut of [...(marks.section === null ? [] : [marks.section]), ...marks.sections]) {
    const heavy = Math.max(lines.width('elevationGround'), lines.width('mark'))
    const span = { x: cut.to.x - cut.from.x, y: cut.to.y - cut.from.y }
    const length = Math.hypot(span.x, span.y)
    const along = length === 0 ? { x: 1, y: 0 } : { x: span.x / length, y: span.y / length }
    const lifted = drawnStretches(cut.from, cut.to, cutAround, clear, END_PX * mpp)
    /** The heavy mark at the end `at`, where the line has stretches within `END_PX` of it; `last` is the end the line runs to. */
    const endBit = (at: Vec2, inward: Vec2, last: boolean): SvgNode => {
      const reach = Math.min(END_PX * mpp, length)
      const near = last ? stretchesWithin(lifted, length - reach, length).map(([t0, t1]) => [length - t1, length - t0] as const).reverse() : stretchesWithin(lifted, 0, reach)
      return el('path', { 'data-part': 'section-mark-end', d: strokes(at, inward, near), fill: 'none', stroke: ink, 'stroke-width': n(heavy) })
    }
    // VEW-31: a head that would stand on a chain or a bubble slides out along the cut's line, which runs on to it.
    const headAt = (at: Vec2, out: Vec2): Vec2 => clearOf(at, out, HEAD_REACH_PX, avoid, mpp, { x: cut.look.x * (NAME_PX / 2), y: cut.look.y * (NAME_PX / 2) })
    const head = (at: Vec2, out: Vec2): SvgNode[] => {
      const stands = headAt(at, out)
      // The lead, which runs the line on to a head that slid out, is no mark of its own: lifted wholly, it is left out.
      const kept = stands === at ? [] : drawnStretches(at, stands, cutAround, clear, 0).filter(([t0, t1]) => t1 > t0)
      const lead = kept.length === 0 ? [] : [el('path', { 'data-part': 'section-mark-lead', d: strokes(at, out, kept), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('mark')), 'stroke-dasharray': lines.dash('chain').map(n).join(' ') })]
      return [
        ...lead,
        el('g', { 'data-part': 'section-mark-head', transform: pixelGroup(stands, mpp) }, [
          el('path', { d: arrow(cut.look, 2, ARROW_PX + 2, 6), fill: ink }),
          el('text', { x: n(cut.look.x * NAME_PX), y: n(-cut.look.y * NAME_PX + 5), ...name }, [cut.label])
        ])
      ]
    }
    const away = { x: -along.x, y: -along.y }
    cuts.push(
      el('g', { 'data-part': 'section-mark', 'data-label': cut.label }, [
        el('path', { 'data-part': 'section-mark-line', d: strokes(cut.from, along, lifted), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('mark')), 'stroke-dasharray': lines.dash('chain').map(n).join(' ') }),
        endBit(cut.from, along, false),
        endBit(cut.to, away, true),
        ...head(cut.from, away),
        ...head(cut.to, along)
      ])
    )
  }

  // ARE-15's schedule marks are drawn by the scene, over the room labels where it placed them
  // (`scheduleMarkNodes`).
  return [...cuts, ...nodes]
}

/** A room's level: a small triangle and the level from ±0.000, its words' baseline `dy` pixels under `at` and starting `x` pixels across, turned with a label turned `angle` degrees. */
function levelMarkNode(mark: LevelMark, at: Vec2, dy: number, look: Look, mpp: number, x = -10, angle = 0): SvgNode {
  const level: Attrs = { fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }
  const transform = `${pixelGroup(at, mpp)}${angle === 0 ? '' : ` rotate(${n(-angle)})`}`
  return el('g', { 'data-part': 'level-mark', 'data-id': mark.room, 'data-level': n(mark.level), 'data-stated': String(mark.stated), transform }, [
    el('path', { d: `M${n(x - 12)},${n(dy - 8)}L${n(x - 4)},${n(dy - 8)}L${n(x - 8)},${n(dy - 2)}Z`, fill: look.colors.labelSoft }),
    el('text', { x: n(x), y: n(dy), ...level }, [levelText(mark.level)])
  ])
}

/** SHT-72: an interior elevation mark: a disc with an arrow at each wall drawn and that view's number beyond it, centred on `at`. */
function interiorMarkNode(mark: InteriorMark, at: Vec2, look: Look, mpp: number, paperScale: number | undefined, clear?: boolean): SvgNode {
  const lines = lineMetres(look, mpp, paperScale)
  const ink = look.ink
  const name: Attrs = { 'text-anchor': 'middle', fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension, 'font-weight': 'bold' }
  return el('g', { 'data-part': 'interior-mark', 'data-id': mark.room, ...(clear === undefined ? {} : { 'data-clear': String(clear) }), transform: pixelGroup(at, mpp) }, [
    ...mark.views.map((view) => el('path', { d: arrow(view.look, INTERIOR_DISC_PX - 1, INTERIOR_ARROW_PX, INTERIOR_ARROW_HALF_PX), fill: ink })),
    el('circle', { r: INTERIOR_DISC_PX, fill: look.colors.paper, stroke: ink, 'stroke-width': n(lines.width('mark') / mpp) }),
    ...mark.views.map((view) => el('text', { 'data-part': 'interior-mark-view', x: n(view.look.x * INTERIOR_NUMBER_PX), y: n(-view.look.y * INTERIOR_NUMBER_PX + INTERIOR_NUMBER_BASELINE_PX), ...name }, [view.label]))
  ])
}

/**
 * SHT-68: under a placed label, in pixels: the level's baseline under the label's text, the depth
 * the level's line takes, and how far an interior mark's numbers reach from its middle.
 */
const PLACED_LEVEL_DY_PX = TEXT_PX.dimension + 2
const LEVEL_LINE_PX = PLACED_LEVEL_DY_PX + 5
const INTERIOR_HALF_PX = INTERIOR_NUMBER_PX + 6
/** SHT-68: the triangle before a level's words and the gap after it, in pixels. */
const LEVEL_SIGN_PX = 12

/** SHT-68: how wide a room's level is drawn, its triangle and its words, in pixels. */
function levelWidth(mark: LevelMark): number {
  return LEVEL_SIGN_PX + estimateTextWidth(levelText(mark.level), TEXT_PX.dimension)
}

/**
 * SHT-68: the room a room's label keeps by its text, in pixels: over it for its schedule mark
 * (`scheduleMarkNodes`, its tag's top `ROOM_MARK_DY_PX` and half a tag over the label's baseline,
 * less the name's own height `nameTop`), under it for its level and its interior elevation mark
 * (`roomMarkNodes`); none when it has none of them.
 */
export function roomMarksKept(nameTop: number, schedule: ScheduleMark | undefined, level: LevelMark | undefined, interior: InteriorMark | undefined): LabelKept | undefined {
  if (schedule === undefined && level === undefined && interior === undefined) return undefined
  return {
    above: schedule === undefined ? 0 : Math.max(0, ROOM_MARK_DY_PX + TAG_HEIGHT_PX / 2 - nameTop),
    below: (level === undefined ? 0 : LEVEL_LINE_PX) + (interior === undefined ? 0 : 2 * INTERIOR_HALF_PX),
    width: Math.max(
      schedule === undefined ? 0 : estimateTextWidth(schedule.mark, TEXT_PX.note) + TAG_PAD_PX,
      level === undefined ? 0 : levelWidth(level),
      interior === undefined ? 0 : 2 * INTERIOR_HALF_PX
    )
  }
}

/**
 * SHT-78: an interior elevation mark's footprint round its middle, in plan metres, y up: the box of
 * each view's number as the plan's words are read (`wordBoxes`), and the boxes of its disc and of
 * each arrow. A mark is a symbol of one size on the paper: its pixels are the sheet's, its numbers
 * a dimension's figure high (`TEXT_PX.dimension`), whatever the scale.
 */
export function interiorMarkFootprint(mark: InteriorMark, mpp: number): MarkFootprint {
  const size = TEXT_PX.dimension
  const numbers = mark.views.map((view): Box => {
    const half = estimateTextWidth(view.label, size) / 2
    const x = view.look.x * INTERIOR_NUMBER_PX
    // The number's letters reach 0.8 of its size over its baseline and 0.25 under it.
    const y = view.look.y * INTERIOR_NUMBER_PX - INTERIOR_NUMBER_BASELINE_PX
    return { minX: (x - half) * mpp, maxX: (x + half) * mpp, minY: (y - 0.25 * size) * mpp, maxY: (y + 0.8 * size) * mpp }
  })
  const arrows = mark.views.map((view): Box => {
    const ends = [INTERIOR_DISC_PX - 1, INTERIOR_ARROW_PX].map((r) => ({ x: view.look.x * r, y: view.look.y * r }))
    const side = { x: -view.look.y * INTERIOR_ARROW_HALF_PX, y: view.look.x * INTERIOR_ARROW_HALF_PX }
    const xs = ends.flatMap((p) => [p.x + side.x, p.x - side.x])
    const ys = ends.flatMap((p) => [p.y + side.y, p.y - side.y])
    return { minX: Math.min(...xs) * mpp, maxX: Math.max(...xs) * mpp, minY: Math.min(...ys) * mpp, maxY: Math.max(...ys) * mpp }
  })
  return { numbers, body: [squareAt({ x: 0, y: 0 }, INTERIOR_DISC_PX * mpp), ...arrows] }
}

/** SHT-78: the picture so far, for the interior marks to stand clear of: its elements, each room's floor by id, and lines drawn after them (the sections' cuts). */
export interface RoomMarkSetting {
  readonly drawn: readonly SvgChild[]
  readonly rooms: ReadonlyMap<string, MarkRoom>
  readonly later?: readonly Piece[]
}

/**
 * SHT-68: each room's level and SHT-72's interior elevation mark by the room's label where the
 * scene placed it (`placed`, by room): the level centred just under the label's text and turned
 * with it. SHT-78: the interior mark upright, its arrows to the walls it draws, at the point of its
 * room nearest the one under the label and its level where all of it is clear of what is drawn
 * (`setting`), else where it covers least (`placeMark`). The label kept room for it where it could
 * (`roomMarksKept`). A room whose label was not placed has them under its label point.
 */
export function roomMarkNodes(
  levels: readonly LevelMark[],
  interiors: readonly InteriorMark[],
  placed: ReadonlyMap<string, PlacedLabel>,
  look: Look,
  mpp: number,
  paperScale?: number,
  setting?: RoomMarkSetting
): SvgNode[] {
  const nodes: SvgNode[] = []
  const levelled = new Set<string>()
  for (const mark of levels) {
    const label = placed.get(mark.room)
    if (label === undefined) {
      nodes.push(levelMarkNode(mark, mark.at, LEVEL_DY_PX, look, mpp))
      continue
    }
    levelled.add(mark.room)
    const x = -levelWidth(mark) / 2 + LEVEL_SIGN_PX
    nodes.push(levelMarkNode(mark, label.at, labelTextBottom(label.form) + PLACED_LEVEL_DY_PX, look, mpp, x, label.form.angle))
  }
  const ink = setting === undefined ? null : sceneInk([...setting.drawn, ...nodes])
  const pieces: Piece[] = ink === null ? [] : [...ink.pieces, ...(setting?.later ?? [])]
  const words: Box[] = ink === null ? [] : [...ink.words]
  for (const mark of interiors) {
    const label = placed.get(mark.room)
    let at: Vec2
    if (label === undefined) {
      const dy = Math.max(INTERIOR_MIN_DY_PX, Math.min(INTERIOR_DY_PX, mark.below / mpp - INTERIOR_REACH_PX))
      at = { x: mark.at.x, y: mark.at.y - dy * mpp }
    } else {
      // Straight down the label's own lines, past its text and its level.
      const down = labelTextBottom(label.form) + (levelled.has(mark.room) ? LEVEL_LINE_PX : 0) + INTERIOR_HALF_PX
      const angle = (label.form.angle * Math.PI) / 180
      at = { x: label.at.x + Math.sin(angle) * down * mpp, y: label.at.y - Math.cos(angle) * down * mpp }
    }
    const room = setting?.rooms.get(mark.room)
    const footprint = interiorMarkFootprint(mark, mpp)
    const place = room === undefined || ink === null ? null : placeMark(at, footprint, room, { pieces, words }, INTERIOR_STEP_PX * mpp, { words: WORD_SLACK_PX * mpp, lines: INTERIOR_LINE_SLACK_PX * mpp })
    const stands = place?.at ?? at
    // The next room's mark keeps off this one.
    for (const box of [...footprint.numbers, ...footprint.body]) words.push({ minX: box.minX + stands.x, maxX: box.maxX + stands.x, minY: box.minY + stands.y, maxY: box.maxY + stands.y })
    nodes.push(interiorMarkNode(mark, stands, look, mpp, paperScale, place?.clear))
  }
  return nodes
}

/** CNT-67: how far past a fixture its centre line runs, the tick at each end of a set-out dimension, and its figure's lift off the line, in pixels. */
const CENTRE_LINE_PAST_PX = 8
const SET_OUT_TICK_PX = 7
const SET_OUT_TEXT_PX = 4

/**
 * CNT-67: one fixture's set-out: its centre line, a chain line run a little past its back and its
 * front, and each dimension from a wall face to it, a line with a 45-degree tick at each end and
 * its figure beside its middle, written as the plan's dimensions are.
 */
function setOutMarkNode(mark: SetOutMark, look: Look, mpp: number, lines: ReturnType<typeof lineMetres>): SvgNode {
  const colour = look.colors.dimension
  const [back, front] = mark.centreLine
  const span = Math.hypot(front.x - back.x, front.y - back.y)
  const along = span === 0 ? { x: 0, y: 1 } : { x: (front.x - back.x) / span, y: (front.y - back.y) / span }
  const past = CENTRE_LINE_PAST_PX * mpp
  const a = { x: back.x - along.x * past, y: back.y - along.y * past }
  const b = { x: front.x + along.x * past, y: front.y + along.y * past }
  const children: SvgNode[] = [
    el('path', { 'data-part': 'setout-centre-line', d: `M${n(a.x)},${n(-a.y)}L${n(b.x)},${n(-b.y)}`, fill: 'none', stroke: colour, 'stroke-width': n(lines.width('dimension')), 'stroke-dasharray': lines.dash('chain').map(n).join(' ') })
  ]
  for (const dim of mark.dimensions) {
    const length = Math.hypot(dim.to.x - dim.from.x, dim.to.y - dim.from.y)
    if (length === 0) continue
    const d = { x: (dim.to.x - dim.from.x) / length, y: (dim.to.y - dim.from.y) / length }
    const half = (SET_OUT_TICK_PX / 2) * mpp
    const tick = { x: ((d.x - d.y) * half) / Math.SQRT2, y: ((d.y + d.x) * half) / Math.SQRT2 }
    const ticks = [dim.from, dim.to].map((end) => `M${n(end.x - tick.x)},${n(-(end.y - tick.y))}L${n(end.x + tick.x)},${n(-(end.y + tick.y))}`).join('')
    const middle = { x: (dim.from.x + dim.to.x) / 2, y: (dim.from.y + dim.to.y) / 2 }
    // The figure stands beside the line, on its left as it runs from the face, read upright.
    const side = { x: -d.y, y: d.x }
    const angle = (Math.atan2(-d.y, d.x) * 180) / Math.PI
    const upright = angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle
    children.push(el('g', { 'data-part': 'setout-dimension', 'data-measures': dim.measures, 'data-wall': dim.wall, 'data-value': n(dim.value) }, [
      el('path', { d: `M${n(dim.from.x)},${n(-dim.from.y)}L${n(dim.to.x)},${n(-dim.to.y)}`, fill: 'none', stroke: colour, 'stroke-width': n(lines.width('dimension')) }),
      el('path', { d: ticks, fill: 'none', stroke: colour, 'stroke-width': n(lines.width('tick')) }),
      el('g', { transform: pixelGroup({ x: middle.x + side.x * SET_OUT_TEXT_PX * mpp, y: middle.y + side.y * SET_OUT_TEXT_PX * mpp }, mpp) }, [
        el('text', { 'text-anchor': 'middle', ...(upright !== 0 ? { transform: `rotate(${n(upright)})` } : {}), fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }, [dimensionText(dim.value)])
      ])
    ]))
  }
  return el('g', { 'data-part': 'setout-mark', 'data-id': mark.id, 'pointer-events': 'none' }, children)
}

/** SHT-27: how far out from its wall's face a door's or step's tag stands, in pixels, and how far a step's tag is from a door's. */
const ACCESS_TAG_PX = 16
const STEP_TAG_DY_PX = 19
/** SHT-27: the arrow at a way's end, in pixels. */
const ROUTE_ARROW_PX = 9

/** SHT-27: words in SHT-7's tag, centred on `middle` (pixels from the group's point), heavier when short. */
function tagNode(text: string, middle: Vec2, short: boolean, look: Look): SvgNode[] {
  const width = estimateTextWidth(text, TEXT_PX.dimension) + TAG_PAD_PX
  return [
    el('rect', { x: n(middle.x - width / 2), y: n(middle.y - TAG_HEIGHT_PX / 2), width: n(width), height: TAG_HEIGHT_PX, rx: '3', fill: look.colors.paper, stroke: look.colors.label, 'stroke-width': short ? 2 : 1 }),
    el('text', { x: n(middle.x), y: n(middle.y + 4), 'text-anchor': 'middle', fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension, ...(short ? { 'font-weight': 'bold' } : {}) }, [text])
  ]
}

/**
 * SHT-27: the access marks: the ways under everything else, then the turning circles, then the
 * doors' and steps' tags, so the words stay on top. `data-short` marks a number short of the
 * person's figure, which the tag's own words already say.
 */
function accessMarkNodes(marks: NonNullable<DrawingMarks['access']>, look: Look, mpp: number, lines: ReturnType<typeof lineMetres>): SvgNode[] {
  const ink = look.ink
  const nodes: SvgNode[] = []
  for (const route of marks.routes) {
    const d = route.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)},${n(-p.y)}`).join('')
    const last = route.points[route.points.length - 1]!
    const before = route.points[route.points.length - 2]!
    const span = Math.hypot(last.x - before.x, last.y - before.y)
    const dir = span === 0 ? { x: 1, y: 0 } : { x: (last.x - before.x) / span, y: (last.y - before.y) / span }
    nodes.push(el('g', { 'data-part': 'access-route', 'data-to': route.to }, [
      el('path', { d, fill: 'none', stroke: ink, 'stroke-width': n(lines.width('mark')), 'stroke-dasharray': lines.dash('virtual').map(n).join(' ') }),
      el('g', { transform: pixelGroup(last, mpp) }, [el('path', { d: arrow(dir, -ROUTE_ARROW_PX, 0, ROUTE_ARROW_PX / 2), fill: ink })])
    ]))
  }
  for (const circle of marks.turning) {
    nodes.push(el('g', { 'data-part': 'access-turning', 'data-id': circle.room, 'data-diameter': n(circle.radius * 2), 'data-short': String(circle.short) }, [
      el('circle', { cx: n(circle.at.x), cy: n(-circle.at.y), r: n(circle.radius), fill: 'none', stroke: ink, 'stroke-width': n(lines.width(circle.short ? 'step' : 'mark')), 'stroke-dasharray': lines.dash('above').map(n).join(' ') }),
      el('g', { transform: pixelGroup({ x: circle.at.x, y: circle.at.y - circle.radius }, mpp) }, tagNode(circle.label, { x: 0, y: 0 }, circle.short, look))
    ]))
  }
  const tagged = (part: string, mark: { id: string; at: Vec2; out: Vec2; label: string; short: boolean }, dy: number): SvgNode =>
    el('g', { 'data-part': part, 'data-id': mark.id, 'data-short': String(mark.short), 'pointer-events': 'none', transform: pixelGroup(mark.at, mpp) },
      tagNode(mark.label, { x: mark.out.x * ACCESS_TAG_PX, y: -mark.out.y * ACCESS_TAG_PX + dy }, mark.short, look))
  for (const door of marks.doors) nodes.push(tagged('access-door', door, 0))
  for (const step of marks.steps) nodes.push(tagged('access-step', step, marks.doors.some((d) => d.id === step.id) ? STEP_TAG_DY_PX : 0))
  return nodes
}

/**
 * SHT-91: the box each opening's schedule mark takes, in the plan's metres, as `scheduleMarkNodes`
 * draws it, so the wall tags placed before the marks keep clear of them.
 */
export function openingMarkBoxes(marks: readonly ScheduleMark[], mpp: number): Box[] {
  return marks.flatMap((mark) => {
    if (mark.of === 'room' || mark.out === null) return []
    const middle = { x: mark.at.x + mark.out.x * OPENING_MARK_PX * mpp, y: mark.at.y + mark.out.y * OPENING_MARK_PX * mpp }
    const half = { x: ((estimateTextWidth(mark.mark, TEXT_PX.note) + TAG_PAD_PX) / 2) * mpp, y: (TAG_HEIGHT_PX / 2) * mpp }
    return [{ minX: middle.x - half.x, maxX: middle.x + half.x, minY: middle.y - half.y, maxY: middle.y + half.y }]
  })
}

/**
 * ARE-15: each schedule mark in SHT-7's tag, its words over a box of paper, tied to its row by the
 * part's id: a room's over its name where the label was placed (`labelAt`), else over the room's
 * label point; an opening's just out from its wall's face.
 */
export function scheduleMarkNodes(marks: readonly ScheduleMark[], labelAt: ReadonlyMap<string, Vec2>, look: Look, mpp: number): SvgNode[] {
  const tag: Attrs = { 'text-anchor': 'middle', fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.note }
  return marks.map((mark) => {
    const middle = mark.out === null ? { x: 0, y: -ROOM_MARK_DY_PX } : { x: mark.out.x * OPENING_MARK_PX, y: -mark.out.y * OPENING_MARK_PX }
    const at = mark.of === 'room' ? labelAt.get(mark.id) ?? mark.at : mark.at
    const width = estimateTextWidth(mark.mark, TEXT_PX.note) + TAG_PAD_PX
    return el('g', { 'data-part': 'schedule-mark', 'data-of': mark.of, 'data-id': mark.id, 'data-mark': mark.mark, 'pointer-events': 'none', transform: pixelGroup(at, mpp) }, [
      el('rect', { x: n(middle.x - width / 2), y: n(middle.y - TAG_HEIGHT_PX / 2), width: n(width), height: TAG_HEIGHT_PX, rx: '3', fill: look.colors.paper, stroke: look.colors.label, 'stroke-width': 1 }),
      el('text', { x: n(middle.x), y: n(middle.y + 4.5), ...tag }, [mark.mark])
    ], `schedule-mark:${mark.of}:${mark.id}`)
  })
}
