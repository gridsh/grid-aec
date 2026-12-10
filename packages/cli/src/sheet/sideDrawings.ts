/**
 * SHT-23: the elevations and the sections of a client or check sheet. Pure: no file, no canvas.
 *
 * SHT-71 (C49): the sections are cut where the plan's `sections` say. With none, Grid chooses:
 * one along each wing of the building's lowest floor (a rectangle of its outline, the largest
 * first), through the wing's largest room; one across the building through its largest room when
 * every wing runs one way; and one along the flight of the stair, when there is one. Each is
 * moved off any wall that runs along it, and runs from a metre outside the building to a metre
 * outside it on the other side. A plain rectangle gets section A along its longer side and B
 * across it, as before. Every floor's plan on the sheet marks them all.
 *
 * Every side of the building and both sections are drawn at one scale, the largest usual one at
 * which each fits its place on its page, so they print true on A3 and can be measured against
 * each other. The pictures are the viewer's own (`facadePicture`, `sectionPicture`), and nothing
 * here works out a face or a cut: this only decides how large each picture is and where it goes.
 * A pixel is `DRAWING_PIXEL_PT` points on every one of them, so their words print alike.
 *
 * VEW-92: each elevation's title goes under it, as a planner titles it ("North (front)
 * elevation"), in the room a section's name takes; the page states the one scale.
 *
 * A section is drawn without the band under its picture: its name goes under it on the page
 * (`SECTION_NAME_PT`), and what it took that the plan does not state goes in the page's notes, so
 * a long list never shrinks the drawings.
 */
import { buildFloorPlan, floorEnvelope, planFacade, planFloors, planForFloor, planSection, planStairs, tolerance, withPatterns, type Bounds, type FacadeSide, type NamedSectionLine, type SectionAssumption, type SectionLine, type Vec2 } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { COMPASS_SIDES } from '@ongrid/floorplan/types/floorplan'
import type { Language } from '@ongrid/floorplan/messages'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { facadeFraming, facadePicture } from '@ongrid/viewer/src/picture/facade'
import { sectionFraming, sectionPicture } from '@ongrid/viewer/src/picture/section'
import { fullHeight, type Picture } from '@ongrid/viewer/src/picture/planSvg'
import { COMMON_SCALES } from './drawingPapers'
import { KEPT_DRAWN, keptIn } from '@ongrid/floorplan/geometry/kept'
import type { FacadePictureOptions } from '@ongrid/viewer/src/picture/facade'
import type { SectionPictureOptions } from '@ongrid/viewer/src/picture/section'

/** The drawing box of an elevations or sections page, in PDF points: the page's width inside its margins. */
export const DRAWINGS_BOX = { width: 1095, height: 524 } as const
/** How large one picture pixel prints, in points: a level's figure (11 px) at about 6.6 pt. */
export const DRAWING_PIXEL_PT = 0.6
/** The scales tried, largest drawing first: the usual ones for a building's sides, from 1:50. */
export const SIDE_SCALES: readonly number[] = COMMON_SCALES.filter((scale) => scale >= 50)
/** The room a section's name, or VEW-92 an elevation's title, takes under its picture, in points. */
export const SECTION_NAME_PT = 14
/** Points between two drawings on a page. */
const GAP_PT = 24
/** How far a section line runs past the building at each end, in metres. */
const SECTION_RUN = 1
/** How far a section line keeps from the middle of a wall that runs along it, past half the wall's thickness, in metres. */
const WALL_CLEAR = 0.15
/** The steps a section line is moved by, in metres, to keep off such a wall. */
const NUDGE = 0.3
const NUDGES = 6
/** A wall within this much of parallel to a line, as a share of its length, runs along it. */
const PARALLEL = 0.02
/** SHT-71: a wing is at least this wide, in metres, and adds at least this share of the floor's outline. */
const WING_LEAST = 2
const WING_SHARE = 0.2
/** SHT-71: the most wings Grid cuts, and the most lines on each axis of the outline it looks for them between. */
const WINGS_MOST = 4
const WING_LINES_MOST = 48
/** SHT-71: two cuts on one axis this close, in metres, are one. */
const CUTS_APART = 0.5

/** The options of a picture as one key: its fields in order, so the same options give the same key. */
const keyOf = (options: object): string => JSON.stringify(Object.entries(options).sort(([a], [b]) => (a < b ? -1 : 1)))

/**
 * SHT-25: an elevation's picture, kept with a frozen plan: the sheet draws it here to size it on
 * its page and again in the PDF, from the same options.
 */
export function keptFacadePicture(plan: FloorPlan, options: FacadePictureOptions): ReturnType<typeof facadePicture> {
  return keptIn(KEPT_DRAWN, plan, `facadePicture\u0000${keyOf(options)}`, () => facadePicture(plan, options))
}

/** SHT-25: a section's picture, kept with a frozen plan as an elevation's is. */
export function keptSectionPicture(plan: FloorPlan, line: SectionLine, options: SectionPictureOptions): ReturnType<typeof sectionPicture> {
  return keptIn(KEPT_DRAWN, plan, `sectionPicture\u0000${keyOf(line)}\u0000${keyOf(line.from)}\u0000${keyOf(line.to)}\u0000${keyOf(options)}`, () => sectionPicture(plan, line, options))
}

/** Points in a metre of the building at 1:N. */
export const pointsPerMetre = (scale: number): number => ((1000 / scale) * 72) / 25.4

/** One drawing on a page: what it is, its size in pixels, and its place and size on the page in points from the box's top left. */
export type PlacedDrawing =
  | (PlacedSize & { readonly of: 'facade'; readonly side: FacadeSide })
  | (PlacedSize & { readonly of: 'section'; readonly cut: NamedSectionLine })

interface PlacedSize {
  /** The picture's width and height in pixels, as the viewer is asked for it. */
  readonly width: number
  readonly height: number
  /** Where it is drawn, in points from the box's top left, and how large, its key under it included. */
  readonly x: number
  readonly y: number
  readonly drawn: { readonly width: number; readonly height: number }
}

/** The sheet's elevations and sections at their one scale; either list is empty when there is nothing to draw. */
export interface SideDrawings {
  /** N in 1:N. */
  readonly scale: number
  readonly elevations: readonly PlacedDrawing[]
  readonly sections: readonly PlacedDrawing[]
  /** The section lines, for the floor plans to mark. */
  readonly cuts: readonly NamedSectionLine[]
  /** What the sections took that the plan does not state, each once, with the sections that took it. */
  readonly taken: readonly { readonly labels: readonly string[]; readonly assumed: SectionAssumption }[]
}

/** The building's outline on the plan: every solid wall of every floor, or null when it has none. */
function buildingBounds(plan: FloorPlan): { bounds: Bounds; walls: { a: Vec2; b: Vec2; thickness: number }[]; lowest: string } | null {
  const floors = planFloors(plan)
  const patterned = withPatterns(plan)
  const walls: { a: Vec2; b: Vec2; thickness: number }[] = []
  for (const floor of floors) {
    for (const wall of buildFloorPlan(planForFloor(patterned, floor.id)).walls) {
      if (wall.virtual || wall.landscape === true) continue
      walls.push({ a: wall.centerline[0], b: wall.centerline[1], thickness: wall.thickness })
    }
  }
  if (walls.length === 0 || floors.length === 0) return null
  const xs = walls.flatMap((w) => [w.a.x, w.b.x])
  const ys = walls.flatMap((w) => [w.a.y, w.b.y])
  const min = { x: Math.min(...xs), y: Math.min(...ys) }
  const max = { x: Math.max(...xs), y: Math.max(...ys) }
  return { bounds: { min, max, width: max.x - min.x, height: max.y - min.y }, walls, lowest: floors[0]!.id }
}

/**
 * Where on the axis across a line it is cut: `start`, else the nearest step from it that keeps off
 * every wall running along the line, inside the building's span.
 */
function offWalls(start: number, across: 'x' | 'y', walls: readonly { a: Vec2; b: Vec2; thickness: number }[], span: readonly [number, number]): number {
  const along = across === 'y' ? 'x' : 'y'
  const running = walls.filter((w) => {
    const length = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
    return length > 0 && Math.abs(w.b[across] - w.a[across]) <= PARALLEL * length && Math.abs(w.b[along] - w.a[along]) > 0
  })
  const clear = (at: number): boolean => running.every((w) => Math.abs((w.a[across] + w.b[across]) / 2 - at) > w.thickness / 2 + WALL_CLEAR)
  for (let step = 0; step <= NUDGES; step++) {
    for (const at of step === 0 ? [start] : [start + step * NUDGE, start - step * NUDGE]) {
      if (at > span[0] && at < span[1] && clear(at)) return at
    }
  }
  return start
}

/**
 * SHT-71 (C49): the sections the sheets cut and the plans mark: the plan's own `sections`, in its
 * order, else those Grid chooses (`chosenSectionLines`).
 */
export function sheetSectionLines(plan: FloorPlan): NamedSectionLine[] {
  const stated = statedSectionLines(plan)
  return stated.length > 0 ? stated : chosenSectionLines(plan)
}

/** SHT-71 (C49): the section cuts the plan states, as lines. */
export function statedSectionLines(plan: FloorPlan): NamedSectionLine[] {
  return (plan.sections ?? []).map((cut) => ({
    label: cut.name,
    line: { from: { x: cut.from[0], y: cut.from[1] }, to: { x: cut.to[0], y: cut.to[1] }, toward: cut.looking ?? 'left' },
  }))
}

/** SHT-71 (C49): a section line as the plan's `sections` keep it, its points to the millimetre. */
export function sectionCutOf(cut: NamedSectionLine): { readonly name: string; readonly from: [number, number]; readonly to: [number, number]; readonly looking: 'left' | 'right' } {
  const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0
  return { name: cut.label, from: [mm(cut.line.from.x), mm(cut.line.from.y)], to: [mm(cut.line.to.x), mm(cut.line.to.y)], looking: cut.line.toward }
}

/** SHT-71: a wing of the building: a rectangle of its lowest floor's outline, on the plan's axes. */
interface Wing { readonly min: Vec2; readonly max: Vec2 }

/** Whether a point lies inside an outline of rings, its holes left out (even-odd). */
function insideRings(rings: readonly (readonly (readonly [number, number])[])[], p: Vec2): boolean {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!
      const [xj, yj] = ring[j]!
      if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/**
 * SHT-71: the wings of an outline whose every edge runs on the plan's axes, largest first: the
 * largest rectangle inside it, then each next largest that adds a share of it no wing yet covers,
 * at least `WING_LEAST` wide. One wing, the outline's box, when an edge runs on neither axis.
 */
export function wingsOf(rings: readonly (readonly (readonly [number, number])[])[]): Wing[] {
  const points = rings.flat()
  if (points.length === 0) return []
  const box: Wing = { min: { x: Math.min(...points.map((p) => p[0])), y: Math.min(...points.map((p) => p[1])) }, max: { x: Math.max(...points.map((p) => p[0])), y: Math.max(...points.map((p) => p[1])) } }
  const near = tolerance('chainPoint')
  const square = rings.every((ring) => ring.every((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    return Math.abs(q[0] - p[0]) <= near || Math.abs(q[1] - p[1]) <= near
  }))
  const lines = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1]! > near)
  const xs = lines(points.map((p) => p[0]))
  const ys = lines(points.map((p) => p[1]))
  if (!square || xs.length > WING_LINES_MOST || ys.length > WING_LINES_MOST) return [box]
  const [nx, ny] = [xs.length - 1, ys.length - 1]
  const cellArea = (i: number, j: number): number => (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!)
  const inside: boolean[][] = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => insideRings(rings, { x: (xs[i]! + xs[i + 1]!) / 2, y: (ys[j]! + ys[j + 1]!) / 2 })))
  const total = inside.reduce((sum, column, i) => column.reduce((s2, v, j) => s2 + (v ? cellArea(i, j) : 0), sum), 0)
  if (total <= 0) return [box]
  const covered: boolean[][] = inside.map((column) => column.map(() => false))
  const wings: Wing[] = []
  while (wings.length < WINGS_MOST) {
    let best: { i0: number; i1: number; j0: number; j1: number; area: number } | null = null
    for (let i0 = 0; i0 < nx; i0++) {
      for (let j0 = 0; j0 < ny; j0++) {
        if (!inside[i0]![j0]) continue
        let j1Most = ny
        for (let i1 = i0 + 1; i1 <= nx && inside[i1 - 1]![j0]; i1++) {
          // The tallest run of inside cells from j0 that every column i0..i1 has.
          let j1 = j0
          while (j1 < j1Most && inside[i1 - 1]![j1]) j1++
          j1Most = j1
          for (let top = j0 + 1; top <= j1Most; top++) {
            const width = xs[i1]! - xs[i0]!
            const height = ys[top]! - ys[j0]!
            if (Math.min(width, height) < WING_LEAST) continue
            const area = width * height
            if (best !== null && area <= best.area) continue
            let fresh = 0
            for (let i = i0; i < i1; i++) for (let j = j0; j < top; j++) if (!covered[i]![j]) fresh += cellArea(i, j)
            if (fresh < WING_SHARE * total) continue
            best = { i0, i1, j0, j1: top, area }
          }
        }
      }
    }
    if (best === null) break
    for (let i = best.i0; i < best.i1; i++) for (let j = best.j0; j < best.j1; j++) covered[i]![j] = true
    wings.push({ min: { x: xs[best.i0]!, y: ys[best.j0]! }, max: { x: xs[best.i1]!, y: ys[best.j1]! } })
  }
  return wings.length === 0 ? [box] : wings
}

/** SHT-71: where the plan's stair runs: the middle of its longest flight and the way it climbs, or of a room used as stair along its longer side. */
function stairRun(plan: FloorPlan, lowest: string): { readonly at: Vec2; readonly along: 'x' | 'y' } | null {
  const flights = planStairs(plan, () => new Set()).stairs.flatMap((stair) => stair.flights)
  const longest = flights.reduce<(typeof flights)[number] | null>((best, f) => (best === null || Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) > Math.hypot(best.to.x - best.from.x, best.to.y - best.from.y) ? f : best), null)
  if (longest !== null) {
    const along = Math.abs(longest.to.x - longest.from.x) >= Math.abs(longest.to.y - longest.from.y) ? 'x' : 'y'
    return { at: { x: (longest.from.x + longest.to.x) / 2, y: (longest.from.y + longest.to.y) / 2 }, along }
  }
  const stairIds = new Set(plan.rooms.filter((room) => room.use === 'stair').map((room) => room.id))
  if (stairIds.size === 0) return null
  for (const floor of [lowest, ...planFloors(plan).map((f) => f.id).filter((id) => id !== lowest)]) {
    const room = buildFloorPlan(planForFloor(plan, floor)).rooms.find((r) => stairIds.has(r.id) && r.polygon.length > 2)
    if (room === undefined) continue
    const xs = room.polygon.map((p) => p.x)
    const ys = room.polygon.map((p) => p.y)
    const along = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 'x' : 'y'
    return { at: { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 }, along }
  }
  return null
}

/**
 * SHT-71 (C49): the sections Grid chooses when the plan states none: one along each wing of the
 * lowest floor (`wingsOf`) through its largest room, one across the building through its largest
 * room when every wing runs one way, and one along the stair's flight; lettered A, B, C in that
 * order, each moved off the walls that run along it (`offWalls`), two on one line kept once, and
 * any that misses the building left out.
 */
export function chosenSectionLines(plan: FloorPlan): NamedSectionLine[] {
  const building = buildingBounds(plan)
  if (building === null) return []
  const { bounds, walls, lowest } = building
  const patterned = withPatterns(plan)
  const rooms = buildFloorPlan(planForFloor(patterned, lowest)).rooms.filter((room) => room.outdoor !== true)
  const largestIn = (wing: Wing | null): (typeof rooms)[number] | null =>
    rooms
      .filter((room) => wing === null || (room.labelAt.x >= wing.min.x && room.labelAt.x <= wing.max.x && room.labelAt.y >= wing.min.y && room.labelAt.y <= wing.max.y))
      .reduce<(typeof rooms)[number] | null>((best, room) => (best === null || room.area > best.area ? room : best), null)
  const middle = { x: (bounds.min.x + bounds.max.x) / 2, y: (bounds.min.y + bounds.max.y) / 2 }
  const through = largestIn(null)?.labelAt ?? middle
  // Walking east, the left is north; walking south, the left is east.
  const lineAlong = (along: 'x' | 'y', at: Vec2, span: readonly [number, number]): SectionLine => {
    if (along === 'x') {
      const y = offWalls(at.y, 'y', walls, span)
      return { from: { x: bounds.min.x - SECTION_RUN, y }, to: { x: bounds.max.x + SECTION_RUN, y }, toward: 'left' }
    }
    const x = offWalls(at.x, 'x', walls, span)
    return { from: { x, y: bounds.max.y + SECTION_RUN }, to: { x, y: bounds.min.y - SECTION_RUN }, toward: 'left' }
  }
  const outline = floorEnvelope(patterned, lowest)?.outline ?? null
  const wings = outline === null ? [] : wingsOf(outline.flat())
  const lines: SectionLine[] = []
  const axisOf = (line: SectionLine): 'x' | 'y' => (line.from.y === line.to.y ? 'x' : 'y')
  const add = (line: SectionLine): void => {
    const along = axisOf(line)
    const at = along === 'x' ? line.from.y : line.from.x
    if (lines.some((held) => axisOf(held) === along && Math.abs((along === 'x' ? held.from.y : held.from.x) - at) < CUTS_APART)) return
    lines.push(line)
  }
  if (wings.length <= 1) {
    // A plain building: A along its longer side and B across it, both through its largest room.
    const along = bounds.width >= bounds.height ? 'x' : 'y'
    add(lineAlong(along, through, along === 'x' ? [bounds.min.y, bounds.max.y] : [bounds.min.x, bounds.max.x]))
  } else {
    for (const wing of wings) {
      const along = wing.max.x - wing.min.x >= wing.max.y - wing.min.y ? 'x' : 'y'
      const room = largestIn(wing)
      const at = room?.labelAt ?? { x: (wing.min.x + wing.max.x) / 2, y: (wing.min.y + wing.max.y) / 2 }
      add(lineAlong(along, at, along === 'x' ? [wing.min.y, wing.max.y] : [wing.min.x, wing.max.x]))
    }
  }
  if (lines.every((line) => axisOf(line) === axisOf(lines[0]!))) {
    const across = axisOf(lines[0]!) === 'x' ? 'y' : 'x'
    add(lineAlong(across, through, across === 'x' ? [bounds.min.y, bounds.max.y] : [bounds.min.x, bounds.max.x]))
  }
  const stair = stairRun(patterned, lowest)
  if (stair !== null) add(lineAlong(stair.along, stair.at, stair.along === 'x' ? [bounds.min.y, bounds.max.y] : [bounds.min.x, bounds.max.x]))
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  return lines.filter((line) => !planSection(plan, line).reach.missesBuilding).map((line, i) => ({ line, label: letters[i] ?? String(i + 1) }))
}

/**
 * VEW-92: a drawing's pixels at 1:N, a pixel `DRAWING_PIXEL_PT` points on the paper: what it
 * frames, grown by `grow` for its margin. The sheet and `grid_view`'s `paper_scale` size every
 * elevation and section by it, so drawings at one scale have one number of pixels a metre.
 */
export function drawnPixels(frame: Bounds, grow: number, scale: number): { readonly width: number; readonly height: number } {
  const metresPerPixel = DRAWING_PIXEL_PT / pointsPerMetre(scale)
  return {
    width: Math.max(1, Math.round((frame.width * grow) / metresPerPixel)),
    height: Math.max(1, Math.round((frame.height * grow) / metresPerPixel)),
  }
}

interface Sized { readonly width: number; readonly height: number; readonly drawn: { readonly width: number; readonly height: number } }

/**
 * A picture's pixels for a frame at a scale, and its size on the page with its name under it
 * (`SECTION_NAME_PT`): an elevation's key included above its name, a section's left out (its
 * name and line are said on the page).
 */
function sizeOf(frame: Bounds, grow: number, scale: number, keyed: boolean, draw: (width: number, height: number) => Picture): Sized {
  const { width, height } = drawnPixels(frame, grow, scale)
  const picture = draw(width, height)
  const drawnWidth = picture.view.width * pointsPerMetre(scale)
  const drawnHeight = ((keyed ? fullHeight(picture) : picture.height) / picture.width) * drawnWidth + SECTION_NAME_PT
  return { width, height, drawn: { width: drawnWidth, height: drawnHeight } }
}

/**
 * The drawings in a grid of cells, the fewest columns at which each fits its cell, or null when
 * none does. Elevations stand on the foot of their cell, so a row's grounds line up; sections
 * hang from its top.
 */
function laidOut<T>(items: readonly (T & Sized)[], foot: boolean): (T & PlacedSize)[] | null {
  if (items.length === 0) return []
  for (let columns = 1; columns <= items.length; columns++) {
    const rows = Math.ceil(items.length / columns)
    const cell = { width: (DRAWINGS_BOX.width - (columns - 1) * GAP_PT) / columns, height: (DRAWINGS_BOX.height - (rows - 1) * GAP_PT) / rows }
    if (!items.every((item) => item.drawn.width <= cell.width && item.drawn.height <= cell.height)) continue
    return items.map((item, i) => {
      const column = i % columns
      const row = Math.floor(i / columns)
      const left = column * (cell.width + GAP_PT)
      const top = row * (cell.height + GAP_PT)
      return { ...item, x: left + (cell.width - item.drawn.width) / 2, y: foot ? top + cell.height - item.drawn.height : top }
    })
  }
  return null
}

/**
 * Every side of the building and its two sections, at the largest of `SIDE_SCALES` at which all
 * of them fit their pages, or null when the plan has no walls or nothing fits even at 1:1000.
 */
export function sideDrawings(plan: FloorPlan, options: { readonly language?: Language; readonly look: 'technical' }): SideDrawings | null {
  const cuts = sheetSectionLines(plan)
  const facades = COMPASS_SIDES.map((side) => ({ side, facade: planFacade(plan, side) })).filter(({ facade }) => facade.extent !== null)
  if (facades.length === 0 && cuts.length === 0) return null
  const sections = cuts.map((cut) => ({ cut, section: planSection(plan, cut.line) }))
  const language = options.language === undefined ? {} : { language: options.language }
  for (const scale of SIDE_SCALES) {
    const metresPerPixel = DRAWING_PIXEL_PT / pointsPerMetre(scale)
    const elevations = laidOut(facades.map(({ side, facade }) => ({
      of: 'facade' as const,
      side,
      ...sizeOf(facadeFraming(facade), 1 + 2 * FRAME_MARGIN, scale, true, (width, height) => keptFacadePicture(plan, { side, width, height, look: options.look, paperScale: scale, ...language })),
    })), true)
    if (elevations === null) continue
    // VEW-89: a sheet's sections are drawn without their dimension chains, so they keep the
    // elevations' usual scale; grid_view and grid draw give the chains.
    const cutsLaid = laidOut(sections.map(({ cut, section }) => ({
      of: 'section' as const,
      cut,
      ...sizeOf(sectionFraming(plan, section, metresPerPixel, { ...language, dimensions: false }), 1, scale, false, (width, height) => keptSectionPicture(plan, cut.line, { width, height, look: options.look, paperScale: scale, label: cut.label, dimensions: false, ...language })),
    })), false)
    if (cutsLaid === null) continue
    return { scale, elevations, sections: cutsLaid, cuts: sections.map(({ cut }) => cut), taken: takenOnce(sections) }
  }
  return null
}

/** What the sections took, each sentence once, with the names of the sections that took it. */
function takenOnce(sections: readonly { cut: NamedSectionLine; section: { assumed: readonly SectionAssumption[] } }[]): SideDrawings['taken'] {
  const byWords = new Map<string, { labels: string[]; assumed: SectionAssumption }>()
  for (const { cut, section } of sections) {
    for (const assumed of section.assumed) {
      const known = byWords.get(assumed.words)
      if (known === undefined) byWords.set(assumed.words, { labels: [cut.label], assumed })
      else if (!known.labels.includes(cut.label)) known.labels.push(cut.label)
    }
  }
  return [...byWords.values()]
}
