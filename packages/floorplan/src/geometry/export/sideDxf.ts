/**
 * SHT-29: a section or an elevation as a DXF, layered as the plan's DXF is.
 *
 * The drawing is the core's own (`planSection` with its `sectionChains`, `planFacade`), written in
 * its frame: x across, as the person looking sees it, and y up, in metres from the ground floor's
 * floor level. Each part goes on its category's layer (`dxfProfile.ts`):
 *
 * - `cut`: the cut's joined outline, and the glazed walls cut, as outlines; `cut-fill`: each cut
 *   part's solid fill, named in the extended data by its wall, column, room or floor;
 * - `seen`: what lies beyond the cut, or the facade's faces, with their doors and windows and a
 *   sloped roof's edges, and the items the line cuts. Each face is drawn nearest first, less what
 *   is drawn already (the cut, then the faces nearer than it), so no line hidden behind a nearer
 *   face is written: the drawing reads as the picture does without fills to hide it;
 * - `ground`: the ground line, past the building on both sides of an elevation;
 * - `side-text`: the level marks beside the building and each room's name; `assumed`: the cut
 *   parts a section takes that the plan does not state, dashed (its words are the notes);
 * - `dimensions`: a section's chains (VEW-89) and an elevation's levels, as dimension entities.
 *
 * Every distance on paper (the marks, the chains' places) is a multiple of the sheet's text sizes,
 * so it is the same on paper at any scale. Pure: a plan in, the file's text out.
 */
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping'
import type { FloorPlan } from '../../types/floorplan'
import { displayOf, type Display } from '../../types/units'
import type { Dimension } from '../dimensions'
import { facadeGroundLine, planFacade, type Facade, type FacadeSide } from '../facade'
import { cutOutline, inPieces, piecesAsRings, ringOf } from '../polygons'
import { levelText, planSection, sectionGroundLine, type PlanSection, type SectionLine, type SectionPart, type SectionPiece } from '../section'
import { sectionChains } from '../sectionDimensions'
import type { Vec2 } from '../vec2'
import { toDxfDrawing, type DxfDrawingFile, type DxfDrawingThing, type DxfOptions, type DxfPaperSizes, type DxfPartRef } from './dxf'

export interface SideDxfOptions extends Pick<DxfOptions, 'profile' | 'scale' | 'units'> {
  /** The drawing's title, as the person reads it: "Section A", "North elevation". */
  readonly title: string
}

/** A section's DXF, with the section it was made from. */
export interface SectionDxf extends DxfDrawingFile {
  readonly section: PlanSection
}

/** An elevation's DXF, with the facade it was made from. */
export interface FacadeDxf extends DxfDrawingFile {
  readonly facade: Facade
}

/** How far a level mark reaches out from the building, and the chains past it, in text heights of a label. */
const MARK_LABELS = 10
const CHAIN_GAP_LABELS = 3
const CHAIN_STEP_LABELS = 4
/** How far an elevation's ground line runs past the building at each end, in label heights. */
const GROUND_RUN_LABELS = 8

/** The display a plan's levels are written in: its own length unit, with a point, as a DXF's text is. */
const levelsDisplay = (plan: FloorPlan): Display => displayOf(plan.display?.length ?? 'm')

/** The part a cut piece names in the extended data. */
function partOf(part: Pick<SectionPart, 'kind' | 'id'>): DxfPartRef | undefined {
  switch (part.kind) {
    case 'wall':
      return { kind: 'wall', ids: [part.id] }
    case 'column':
      return { kind: 'column', ids: [part.id] }
    case 'item':
      return { kind: 'item', ids: [part.id] }
    case 'floor':
      return { kind: 'room', ids: [part.id] }
    case 'slab':
    case 'roof':
    case 'parapet':
    case 'plinth':
      return { kind: 'floor', ids: [part.id] }
    default:
      return undefined
  }
}

const piecePolygon = (piece: SectionPiece): Polygon => [ringOf(piece.outline), ...piece.holes.map(ringOf)]

/** A piece's outline and holes, each a closed polyline. */
function outlines(category: 'cut' | 'seen' | 'assumed', pieces: readonly { readonly outline: readonly Vec2[]; readonly holes: readonly (readonly Vec2[])[] }[], part?: DxfPartRef): DxfDrawingThing[] {
  return pieces.flatMap((piece) => [piece.outline, ...piece.holes]).filter((ring) => ring.length >= 2).map((ring) => ({ type: 'polyline' as const, category, points: ring, closed: true, ...(part === undefined ? {} : { part }) }))
}

/**
 * What is drawn already, nearest first: a shape is seen only where nothing nearer stands. The
 * union is grown as each shape is drawn; a failed cut (rare, `cutOutline`) draws the shape whole.
 */
class Cover {
  private union: MultiPolygon = []

  /** Everything drawn so far, joined. */
  get covered(): MultiPolygon {
    return this.union
  }

  seen(shape: Polygon): MultiPolygon {
    if (this.union.length === 0) return [shape]
    return cutOutline('difference', shape, [this.union]) ?? [shape]
  }

  add(shape: Polygon): void {
    this.union = cutOutline('union', this.union, [shape]) ?? this.union
  }
}

/** The stretches of a segment inside a region: cut where it crosses an edge, each kept by its middle. */
function segmentIn(a: Vec2, b: Vec2, region: MultiPolygon): [Vec2, Vec2][] {
  const ts = [0, 1]
  const d = { x: b.x - a.x, y: b.y - a.y }
  for (const ring of region.flat()) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const p = ring[i]!
      const q = ring[i + 1]!
      const e = { x: q[0] - p[0], y: q[1] - p[1] }
      const denom = d.x * e.y - d.y * e.x
      if (denom === 0) continue
      const t = ((p[0] - a.x) * e.y - (p[1] - a.y) * e.x) / denom
      const s = ((p[0] - a.x) * d.y - (p[1] - a.y) * d.x) / denom
      if (t > 0 && t < 1 && s >= 0 && s <= 1) ts.push(t)
    }
  }
  ts.sort((x, y) => x - y)
  const at = (t: number): Vec2 => ({ x: a.x + d.x * t, y: a.y + d.y * t })
  const kept: [Vec2, Vec2][] = []
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1]! <= ts[i]!) continue
    if (!inPieces(region, at((ts[i]! + ts[i + 1]!) / 2))) continue
    const last = kept[kept.length - 1]
    if (last !== undefined && last[1].x === at(ts[i]!).x && last[1].y === at(ts[i]!).y) last[1] = at(ts[i + 1]!)
    else kept.push([at(ts[i]!), at(ts[i + 1]!)])
  }
  return kept
}

/** A segment less a covered region: the stretches outside it. */
function segmentOutside(a: Vec2, b: Vec2, covered: MultiPolygon, box: Polygon): [Vec2, Vec2][] {
  const open = covered.length === 0 ? [box] : (cutOutline('difference', box, [covered]) ?? [box])
  return segmentIn(a, b, open)
}

/** A box round a segment, past it on every side, for cutting it against what is covered. */
function boxRound(a: Vec2, b: Vec2): Polygon {
  const pad = 1 + Math.hypot(b.x - a.x, b.y - a.y)
  const x0 = Math.min(a.x, b.x) - pad
  const x1 = Math.max(a.x, b.x) + pad
  const y0 = Math.min(a.y, b.y) - pad
  const y1 = Math.max(a.y, b.y) + pad
  return [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]
}

/** A level mark: a short line out from the building's left edge, and its figure and name over it. */
function levelMark(x: number, level: number, words: string, size: DxfPaperSizes): DxfDrawingThing[] {
  const reach = size.label * MARK_LABELS
  return [
    { type: 'line', category: 'side-text', from: { x: x - reach, y: level }, to: { x: x - size.gap, y: level } },
    { type: 'text', category: 'side-text', at: { x: x - reach, y: level + size.gap }, words, size: 'text', centred: false },
  ]
}

/** A chain's dimensions moved out to their place: the `n`th chain of its side, past `past` metres. */
const setOut = (dims: readonly Dimension[], past: number, n: number, size: DxfPaperSizes): Dimension[] =>
  dims.map((d) => ({ ...d, offset: past + size.label * (CHAIN_GAP_LABELS + n * CHAIN_STEP_LABELS) }))

/** The things a section draws at a scale. */
function sectionThings(plan: FloorPlan, section: PlanSection, size: DxfPaperSizes): DxfDrawingThing[] {
  const things: DxfDrawingThing[] = []
  const display = levelsDisplay(plan)
  // The fills first, under every line, one per part cut.
  for (const part of section.parts) {
    const loops = part.rings.filter((ring) => ring.length >= 3)
    if (loops.length === 0) continue
    const named = partOf(part)
    things.push({ type: 'hatch', category: 'cut-fill', loops, ...(named === undefined ? {} : { part: named }) })
  }
  things.push(...outlines('cut', section.cut))
  for (const part of section.glass) things.push(...outlines('cut', part.rings.map((ring) => ({ outline: ring, holes: [] })), partOf(part)))
  for (const part of section.items) things.push(...outlines('seen', part.rings.map((ring) => ({ outline: ring, holes: [] })), partOf(part)))
  for (const assumed of section.assumed) if (assumed.hatched) things.push(...outlines('assumed', assumed.pieces))

  // What lies beyond, nearest first, each less what is drawn nearer.
  const cover = new Cover()
  for (const piece of section.cut) cover.add(piecePolygon(piece))
  for (const part of [...section.glass, ...section.items]) for (const ring of part.rings) if (ring.length >= 3) cover.add([ringOf(ring)])
  for (const face of [...section.beyond].reverse()) {
    // SHT-54: a bulkhead beyond the cut is its room's ceiling.
    const named: DxfPartRef | undefined = face.kind === 'ceiling' ? { kind: 'room', ids: [face.id] } : partOf({ kind: face.kind, id: face.id })
    for (const piece of face.pieces) {
      if (piece.outline.length < 3) continue
      const shape = piecePolygon(piece)
      things.push(...outlines('seen', piecesAsRings(cover.seen(shape)), named))
      cover.add(shape)
    }
    if (face.edge !== null) {
      const [a, b] = face.edge
      for (const [from, to] of segmentOutside(a, b, cover.covered, boxRound(a, b))) things.push({ type: 'line', category: 'seen', from, to, ...(named === undefined ? {} : { part: named }) })
    }
  }

  // The ground line, wherever no floor stands through the ground.
  for (const [x0, x1] of section.ground.segments) {
    const points = sectionGroundLine(section.ground, x0, x1).map(([x, y]) => ({ x, y }))
    if (points.length >= 2) things.push({ type: 'polyline', category: 'ground', points, closed: false })
  }

  // The level marks on the building's left, and each room's name in it.
  const left = section.building?.from ?? 0
  for (const level of section.levels) things.push(...levelMark(left, level.level, `${levelText(level.level, display)} ${level.name}`, size))
  for (const room of section.rooms) {
    const middle = room.open === true ? room.floorLevel + size.name * 2 : room.floorLevel + room.height / 2
    things.push({ type: 'text', category: 'side-text', at: { x: (room.from + room.to) / 2, y: middle }, words: room.name, size: 'name' })
  }

  // The chains: the vertical ones past the level marks, the horizontal ones under the cut.
  const chains = sectionChains(section)
  const count = { vertical: 0, horizontal: 0 }
  for (const chain of chains) {
    const past = chain.axis === 'vertical' ? size.label * MARK_LABELS : 0
    for (const dimension of setOut(chain.dimensions, past, count[chain.axis]++, size)) things.push({ type: 'dimension', dimension })
  }
  return things
}

const rect = (u0: number, u1: number, bottom: number, top: number): Polygon => [[[u0, bottom], [u1, bottom], [u1, top], [u0, top], [u0, bottom]]]

/** The things an elevation draws at a scale. */
function facadeThings(plan: FloorPlan, facade: Facade, size: DxfPaperSizes): DxfDrawingThing[] {
  const things: DxfDrawingThing[] = []
  const extent = facade.extent
  if (extent === null) return things
  const cover = new Cover()
  for (const face of [...facade.faces].reverse()) {
    const named: DxfPartRef | undefined = face.wall !== null ? { kind: 'wall', ids: [face.wall] } : face.column !== undefined ? { kind: 'column', ids: [face.column] } : { kind: 'floor', ids: [face.floor] }
    const outline: Pair[] = face.outline.map(([u, z]) => [u, z])
    if (outline.length < 3) continue
    const shape: Polygon = [[...outline, outline[0]!]]
    const seen = cover.seen(shape)
    things.push(...outlines('seen', piecesAsRings(seen), named))
    // Its doors and windows, and a window's lights, sill and head, where the face is seen.
    for (const opening of face.openings) {
      const part: DxfPartRef = { kind: opening.type === 'door' ? 'door' : opening.type === 'window' ? 'window' : 'opening', ids: [opening.id] }
      const shapes = [rect(opening.u0, opening.u1, opening.bottom, opening.top), ...(opening.window === undefined ? [] : [...opening.window.lights, ...[opening.window.sill, opening.window.head].filter((r) => r !== null)].map((r) => rect(r.u0, r.u1, r.bottom, r.top)))]
      for (const one of shapes) {
        const inside = seen.length === 0 ? [] : (cutOutline('intersection', one, [seen]) ?? [])
        things.push(...outlines('seen', piecesAsRings(inside), part))
      }
    }
    // A sloped roof's edges on its plane.
    for (const line of face.roofLines) {
      const a = { x: line.from[0], y: line.from[1] }
      const b = { x: line.to[0], y: line.to[1] }
      for (const [from, to] of segmentIn(a, b, seen)) things.push({ type: 'line', category: 'seen', from, to, part: named })
    }
    cover.add(shape)
  }

  // The ground line, past the building at both ends.
  const run = size.label * GROUND_RUN_LABELS
  const ground = facadeGroundLine(facade, extent.u0 - run, extent.u1 + run).map(([x, y]) => ({ x, y }))
  if (ground.length >= 2) things.push({ type: 'polyline', category: 'ground', points: ground, closed: false })

  // Each level it marks, once, on the left, and the chain of them past the marks.
  const display = levelsDisplay(plan)
  const names = new Map(facade.levels.map((level) => [level.floor, level.name]))
  const levels: number[] = []
  for (const mark of facade.marks) {
    if (levels.some((level) => Math.abs(level - mark.level) < size.gap)) continue
    levels.push(mark.level)
    const name = mark.kind === 'floor' && mark.floor !== null ? names.get(mark.floor) : undefined
    things.push(...levelMark(extent.u0, mark.level, name === undefined ? levelText(mark.level, display) : `${levelText(mark.level, display)} ${name}`, size))
  }
  levels.sort((a, b) => a - b)
  const dimension = (id: string, kind: Dimension['kind'], from: number, to: number, n: number): Dimension => {
    const a = { x: extent.u0, y: from }
    const b = { x: extent.u0, y: to }
    const offset = size.label * (MARK_LABELS + CHAIN_GAP_LABELS + n * CHAIN_STEP_LABELS)
    return { id, kind, from: a, to: b, value: to - from, normal: { x: -1, y: 0 }, offset, labelAt: { x: extent.u0 - offset, y: (from + to) / 2 }, measuredTo: ['face', 'face'] }
  }
  for (let i = 0; i + 1 < levels.length; i++) things.push({ type: 'dimension', dimension: dimension(`level-${i}`, 'wall', levels[i]!, levels[i + 1]!, 0) })
  if (levels.length > 2) things.push({ type: 'dimension', dimension: dimension('overall', 'overall', levels[0]!, levels[levels.length - 1]!, 1) })
  return things
}

/** SHT-29: the section along `line` as a DXF, its notes what it takes that the plan does not state. */
export function sectionDxf(plan: FloorPlan, line: SectionLine, options: SideDxfOptions): SectionDxf {
  const section = planSection(plan, line)
  const { title, ...rest } = options
  const file = toDxfDrawing({ key: 'section', title, notes: section.assumed.map((a) => a.words), draw: (size) => sectionThings(plan, section, size) }, rest)
  return { ...file, section }
}

/** SHT-29: one side of the building in elevation as a DXF. */
export function facadeDxf(plan: FloorPlan, side: FacadeSide, options: SideDxfOptions): FacadeDxf {
  const facade = planFacade(plan, side)
  const { title, ...rest } = options
  const file = toDxfDrawing({ key: `elevation-${side}`, title, notes: [], draw: (size) => facadeThings(plan, facade, size) }, rest)
  return { ...file, facade }
}
