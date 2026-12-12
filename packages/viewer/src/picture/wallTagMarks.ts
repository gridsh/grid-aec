/**
 * SHT-67: each wall segment's tag on a floor plan, as the core names it (`wallTags`): in a small
 * box by the segment's middle, outside the wall on an outside wall and beside it on any other,
 * never over a line.
 *
 * The core gives each segment's centre line, thickness and outward side; this lays the boxes out
 * against what the scene has already placed (VEW-31's mark layout: the walls' pieces, fixtures,
 * stairs and lifts, the dimension lines, their figures and ticks, the room labels and the door
 * swings) and against each other. A box is tried at the segment's middle just past its face,
 * then slid along the segment, then stepped further out; on an inside wall on either side. The
 * first place clear of everything is taken. A tag with no clear place is still drawn, once, where
 * it lies on the fewest things, and says so (`clear: false`), so no segment is ever left without
 * its tag.
 *
 * A tag reads as the dimensions' figures do: across the sheet on a wall that runs more across
 * than up it, turned a quarter to read from the right on one that runs more up it, so its box
 * stands in the band between the wall and its first chain of dimensions on every side.
 *
 * Text is sized in pixels as a dimension's figure is, so a sheet prints it at 2.5 mm. Pure: no
 * DOM, no React.
 */
import type { Dimension, Vec2 } from '@ongrid/floorplan/geometry'
import { boxIndex } from '@ongrid/floorplan/geometry/boxIndex'
import type { Box as IndexBox } from '@ongrid/floorplan/geometry/polygons'
import type { WallTag } from '@ongrid/floorplan/geometry/wallTags'
import { dimensionTextBox, estimateTextWidth, overlaps, type Box } from '../canvas2d/labelPlacement'
import { TEXT_PX } from './look'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'

/** A tag's text, in pixels: a dimension's figure's size. */
export const WALL_TAG_PX = TEXT_PX.dimension
/** Space round the text inside its box, and between a wall's face (past its pen) and the box, in pixels. */
const PAD_PX = 2
const GAP_PX = 4
/** How far clear of anything a box keeps, its own pen and a figure's ink that its box leaves out, in pixels. */
const CLEAR_PX = 2
/** The text's share of its size above and below the baseline, as the labels measure it. */
const ASCENT = 0.75
const DESCENT = 0.25
/** How many places spread along the segment either side of its middle, and how many steps out, are tried. */
const ALONG_STEPS = 4
const OUT_STEPS = 4

/** An outline nothing may lie on, with how far its pen reaches past it, in metres. */
export interface InkedOutline {
  readonly outline: readonly Vec2[]
  readonly ink: number
}

/** What a tag keeps off, in plan metres. */
export interface WallTagObstacles {
  /** Walls' pieces, fixtures, stairs, lifts: outlines no tag may touch. */
  readonly outlines: readonly (readonly Vec2[] | InkedOutline)[]
  /** Dimension lines and figures, room labels, door swings: boxes no tag may touch. */
  readonly boxes: readonly Box[]
}

/** One tag as it is drawn. */
export interface PlacedWallTag {
  readonly tag: string
  readonly wall: string
  /** The middle of its box, in plan metres. */
  readonly at: Vec2
  readonly box: Box
  /** Turned a quarter, to read from the right, along a wall that runs up the sheet. */
  readonly turned: boolean
  /** False when every place tried lay on something, and it is drawn at the first. */
  readonly clear: boolean
}

/** The box round a tag's text centred at `at`, in plan metres: on its side when the text is turned. */
export function wallTagBox(text: string, at: Vec2, mpp: number, turned = false): Box {
  const long = (estimateTextWidth(text, WALL_TAG_PX) / 2 + PAD_PX) * mpp
  const short = ((WALL_TAG_PX * (ASCENT + DESCENT)) / 2 + PAD_PX) * mpp
  const half = turned ? { x: short, y: long } : { x: long, y: short }
  return { minX: at.x - half.x, maxX: at.x + half.x, minY: at.y - half.y, maxY: at.y + half.y }
}

const toIndex = (b: Box): IndexBox => ({ x0: b.minX, y0: b.minY, x1: b.maxX, y1: b.maxY })

/** Whether the segment from `a` to `b` passes through the box. */
function segmentHitsBox(a: Vec2, b: Vec2, box: Box): boolean {
  let t0 = 0
  let t1 = 1
  const d = { x: b.x - a.x, y: b.y - a.y }
  const edges: [number, number][] = [
    [-d.x, a.x - box.minX],
    [d.x, box.maxX - a.x],
    [-d.y, a.y - box.minY],
    [d.y, box.maxY - a.y],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return false
  }
  return true
}

function pointInRing(p: Vec2, ring: readonly Vec2[]): boolean {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

/** Whether a box touches an outline: an edge through it, or one inside the other. */
export function boxTouchesOutline(box: Box, outline: readonly Vec2[]): boolean {
  if (outline.length === 0) return false
  for (let i = 0; i < outline.length; i++) {
    if (segmentHitsBox(outline[i]!, outline[(i + 1) % outline.length]!, box)) return true
  }
  return outline.length >= 3 && pointInRing({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }, outline)
}

/**
 * A dimension's figure as it is drawn at `at`: the box the labels give it, turned along its line
 * in a look that turns its figures (`draftedDimensions`), the way the picture turns the text.
 */
export function figureBox(at: Vec2, dim: Dimension, mpp: number, turned: boolean): Box {
  const flat = dimensionTextBox(at, dim, mpp)
  if (!turned) return flat
  const a = { x: dim.from.x + dim.normal.x * dim.offset, y: dim.from.y + dim.normal.y * dim.offset }
  const b = { x: dim.to.x + dim.normal.x * dim.offset, y: dim.to.y + dim.normal.y * dim.offset }
  // Read from below or from the right: a line's way turned into (-90, 90] degrees, as the text is.
  let degrees = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  if (degrees > 90) degrees -= 180
  if (degrees <= -90) degrees += 180
  if (degrees === 0) return flat
  const turn = (degrees * Math.PI) / 180
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const corners = [
    { x: flat.minX, y: flat.minY },
    { x: flat.maxX, y: flat.minY },
    { x: flat.maxX, y: flat.maxY },
    { x: flat.minX, y: flat.maxY },
  ].map((p) => ({ x: at.x + (p.x - at.x) * c - (p.y - at.y) * s, y: at.y + (p.x - at.x) * s + (p.y - at.y) * c }))
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

const grown = (box: Box, by: number): Box => ({ minX: box.minX - by, maxX: box.maxX + by, minY: box.minY - by, maxY: box.maxY + by })

/** Each tag's box, laid out in tag order against the obstacles and the tags placed before it. */
export function layoutWallTags(tags: readonly WallTag[], obstacles: WallTagObstacles, mpp: number): PlacedWallTag[] {
  const outlines = obstacles.outlines.map((o): InkedOutline => ('outline' in o ? o : { outline: o as readonly Vec2[], ink: 0 }))
  const outlineBoxes = outlines.map((o) => {
    const xs = o.outline.map((p) => p.x)
    const ys = o.outline.map((p) => p.y)
    return grown({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, o.ink)
  })
  const nearOutlines = boxIndex(outlineBoxes.map(toIndex))
  const nearBoxes = boxIndex(obstacles.boxes.map(toIndex))
  const placed: PlacedWallTag[] = []
  // The tags placed so far, filed by square of the plan, so a floor of many tags does not try each against all.
  const cell = Math.max(wallTagBox('W000a', { x: 0, y: 0 }, mpp).maxX * 8, Number.MIN_VALUE)
  const filed = new Map<string, Box[]>()
  const cells = (box: Box): string[] => {
    const out: string[] = []
    for (let i = Math.floor(box.minX / cell); i <= Math.floor(box.maxX / cell); i++) for (let j = Math.floor(box.minY / cell); j <= Math.floor(box.maxY / cell); j++) out.push(`${i},${j}`)
    return out
  }
  const placedNear = (box: Box): Box[] => [...new Set(cells(box).flatMap((key) => filed.get(key) ?? []))]
  // Past the face by the widest pen an outline is drawn in, so a box never sits on the wall's line.
  const pen = outlines.reduce((most, o) => Math.max(most, o.ink), 0)
  // How many things a box lies on: none is clear. `enough` stops the count once it is reached.
  const hits = (drawn: Box, enough: number): number => {
    const box = grown(drawn, CLEAR_PX * mpp)
    const key = toIndex(box)
    let count = 0
    for (const i of nearBoxes.near(key)) if (overlaps(box, obstacles.boxes[i]!) && ++count >= enough) return count
    for (const i of nearOutlines.near(key)) if (boxTouchesOutline(grown(box, outlines[i]!.ink), outlines[i]!.outline) && ++count >= enough) return count
    for (const other of placedNear(box)) if (overlaps(box, other) && ++count >= enough) return count
    return count
  }
  for (const tag of tags) {
    const run = { x: tag.end.x - tag.start.x, y: tag.end.y - tag.start.y }
    const long = Math.hypot(run.x, run.y)
    const dir = long > 0 ? { x: run.x / long, y: run.y / long } : { x: 1, y: 0 }
    const normal = { x: -dir.y, y: dir.x }
    // An outside wall's tag stands outside; only where no place there is clear does it try the inside.
    const sideSets = tag.outward !== null ? [[tag.outward], [{ x: -tag.outward.x, y: -tag.outward.y }]] : [[normal, { x: -normal.x, y: -normal.y }]]
    const turned = Math.abs(dir.y) > Math.abs(dir.x)
    const size = wallTagBox(tag.tag, { x: 0, y: 0 }, mpp, turned)
    const half = { x: size.maxX, y: size.maxY }
    // Along the segment, the box stays within its length where it can.
    const halfAlong = Math.abs(dir.x) * half.x + Math.abs(dir.y) * half.y
    const room = Math.max(0, long / 2 - halfAlong)
    const evenly = [0, ...Array.from({ length: ALONG_STEPS }, (_, i) => ((i + 1) / ALONG_STEPS) * room).flatMap((d) => [d, -d])]
    const tried: { at: Vec2; box: Box }[] = []
    let found: { at: Vec2; box: Box } | null = null
    search: for (const sides of sideSets) for (let step = 0; step < OUT_STEPS; step++) {
      // Each side's line of places at this step: the middle, places spread along the segment, and
      // the places just clear of each end of everything in the way, nearest the middle first.
      const places: { along: number; side: number; base: Vec2 }[] = []
      sides.forEach((side, k) => {
        const across = Math.abs(side.x) * half.x + Math.abs(side.y) * half.y
        const reach = tag.thickness / 2 + pen + GAP_PX * mpp + across + step * 2 * across
        const base = { x: tag.middle.x + side.x * reach, y: tag.middle.y + side.y * reach }
        const ends = [wallTagBox(tag.tag, { x: base.x - dir.x * room, y: base.y - dir.y * room }, mpp, turned), wallTagBox(tag.tag, { x: base.x + dir.x * room, y: base.y + dir.y * room }, mpp, turned)]
        const band = grown({ minX: Math.min(ends[0]!.minX, ends[1]!.minX), maxX: Math.max(ends[0]!.maxX, ends[1]!.maxX), minY: Math.min(ends[0]!.minY, ends[1]!.minY), maxY: Math.max(ends[0]!.maxY, ends[1]!.maxY) }, CLEAR_PX * mpp)
        const inWay = [
          ...nearBoxes.near(toIndex(band)).map((i) => obstacles.boxes[i]!),
          ...nearOutlines.near(toIndex(band)).map((i) => outlineBoxes[i]!),
          ...placedNear(band).filter((box) => overlaps(box, band)),
        ]
        const margin = (CLEAR_PX + 0.5) * mpp
        const alongs = [...evenly]
        for (const box of inWay) {
          const span = [box.minX, box.maxX].flatMap((x) => [box.minY, box.maxY].map((y) => (x - base.x) * dir.x + (y - base.y) * dir.y))
          alongs.push(Math.min(...span) - halfAlong - margin, Math.max(...span) + halfAlong + margin)
        }
        for (const along of alongs) if (Math.abs(along) <= room) places.push({ along, side: k, base })
      })
      places.sort((a, b) => Math.abs(a.along) - Math.abs(b.along) || a.side - b.side)
      for (const { along, base } of places) {
        const at = { x: base.x + dir.x * along, y: base.y + dir.y * along }
        const box = wallTagBox(tag.tag, at, mpp, turned)
        tried.push({ at, box })
        if (hits(box, 1) === 0) {
          found = { at, box }
          break search
        }
      }
    }
    // None clear: the place on the fewest things, the first tried of those.
    let chosen = found ?? tried[0]!
    if (found === null) {
      let least = Infinity
      for (const place of tried) {
        const count = hits(place.box, least)
        if (count < least) {
          least = count
          chosen = place
        }
      }
    }
    placed.push({ tag: tag.tag, wall: tag.wall, at: chosen.at, box: chosen.box, turned, clear: found !== null })
    for (const key of cells(chosen.box)) filed.set(key, [...(filed.get(key) ?? []), chosen.box])
  }
  return placed
}

/** The tags as drawn: each its box, in the dimensions' pen and the paper's fill, and its text in it. */
export function wallTagNodes(placed: readonly PlacedWallTag[], mpp: number, paint: { readonly box: Attrs; readonly text: Attrs }): SvgNode[] {
  if (placed.length === 0) return []
  const baseline = (WALL_TAG_PX * (ASCENT - DESCENT)) / 2
  return [
    el(
      'g',
      { 'data-part': 'wall-tags', 'pointer-events': 'none' },
      placed.map((tag) =>
        el(
          'g',
          { 'data-part': 'wall-tag', 'data-tag': tag.tag, 'data-wall': tag.wall, 'data-clear': tag.clear ? undefined : 'false' },
          [
            el('rect', { 'data-part': 'wall-tag-box', x: tag.box.minX, y: -tag.box.maxY, width: tag.box.maxX - tag.box.minX, height: tag.box.maxY - tag.box.minY, ...paint.box }),
            el('g', { transform: `translate(${tag.at.x} ${-tag.at.y}) scale(${mpp})` }, [
              el('text', { 'data-part': 'wall-tag-text', dy: String(baseline), ...(tag.turned ? { transform: 'rotate(-90)' } : {}), ...paint.text, 'font-size': WALL_TAG_PX }, [tag.tag]),
            ]),
          ],
          `wall-tag:${tag.tag}`
        )
      ),
      'wall-tags'
    ),
  ]
}
