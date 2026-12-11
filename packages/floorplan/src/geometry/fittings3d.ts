/**
 * MOD-5: the parts the plan already states, drawn in 3D as themselves, for the 3D views and the
 * 3D files that ask for them (`buildScene` gives them in `fittings`; the plain exports and every
 * drawing, the DXF and the IFC read nothing of them):
 *
 * - a **deck** item: boards `deckBoardGap` apart across its depth, joists under them at their
 *   centres (`deckLayout`), its posts and its treads;
 * - a **kitchen run**: a carcass for each unit, a recessed plinth, a worktop with its overhang,
 *   butt-jointed at its corners as the cut list has it and cut for the sink and the hob, 3 mm
 *   between the units' fronts, and a
 *   cornice where the run states one;
 * - a **rooflight**: its glass, its frame and its kerb on the roof, a lined reveal through the
 *   roof and a portal at the glass, on a pitch and on a flat roof;
 * - a **downstand beam**: each beam a grid's lines carry (`planBeams`), hung from the slab or flat
 *   roof over its floor.
 *
 * Sizes are the plan's own. Where the plan leaves one out, a size of Grid's own is used, each one
 * named in `FALLBACK_SIZES` and listed in the fitting's `fallbacks`, so what an answer says of it
 * is read from the scene and not worked out twice. Each part names the element of the level-of-
 * development scheme it stands for (`lod`).
 *
 * Every member is a convex solid, its faces counter-clockwise seen from outside, in the storey's
 * own heights (metres above its floor level), as the guards' are. Pure and never throws: a part
 * that cannot be drawn is left out.
 */

import type { Item } from '../types/floorplan'
import type { PartPoint, PartSolid } from './facadeParts'
import type { PlanBeam } from './beams'
import type { RooflightPlace } from './roofs'
import { planeAt } from './roofs'
import { deckLayout, deckTreads } from './deck'
import { itemElevation, itemPen } from './items'
import { runFill, runLegs, runUnits, runDepth, type RunLeg } from './kitchenRuns'
import { limit, tolerance } from './tolerances'
import { signedArea, type Vec2 } from './vec2'
import { cutOutline, piecesAsRings } from './polygons'
import { convexPieces } from './roofGlass'

/**
 * The sizes Grid draws a part at when the plan does not state one, in metres. Each is a size of
 * Grid's own for drawing, not a figure from any document, and each is read from the table of
 * tolerances (`docs/tolerances.md`).
 */
export const FALLBACK_SIZES = {
  /** A worktop's thickness when the run states none. */
  get worktopThickness(): number { return limit('worktopThickness') },
  /** A plinth's height when the run states none. */
  get plinthHeight(): number { return limit('plinthHeight') },
  /** How far a plinth stands back from the units' fronts. */
  get plinthRecess(): number { return limit('plinthRecess') },
  /** The hole a sink or a hob gets in the worktop when its unit states none: the unit's width and the run's depth, less this on every side. */
  get cutoutMargin(): number { return limit('cutoutMargin') },
  /** The cornice a run states: its height and how far it stands out, hung from the room's ceiling. */
  get corniceHeight(): number { return limit('corniceHeight') },
  get corniceDepth(): number { return limit('corniceDepth') }
}

/** The names of Grid's own sizes. */
export type FallbackName = 'worktopThickness' | 'plinthHeight' | 'plinthRecess' | 'cutoutMargin' | 'corniceHeight' | 'corniceDepth'

/** Sizes of the drawing that are no plan figure and no fallback: how a part is built, read from the table of tolerances. */
export const FITTING_BUILD = {
  /** The gap between two units' fronts. */
  get unitGap(): number { return limit('fittingUnitGap') },
  /** A joist's width. */
  get joistWidth(): number { return limit('deckJoistWidth') },
  /** A rooflight's kerb: how high it stands over the roof's top and how thick it is. */
  get kerbHeight(): number { return limit('rooflightKerbHeight') },
  get kerbThickness(): number { return limit('rooflightKerbThickness') },
  /** A rooflight's frame: its face's width and its depth. */
  get frameFace(): number { return limit('rooflightFrameFace') },
  get frameDepth(): number { return limit('rooflightFrameDepth') },
  /** A rooflight's glass. */
  get glassThickness(): number { return limit('rooflightGlassThickness') },
  /** The lining of a rooflight's reveal. */
  get liningThickness(): number { return limit('rooflightLiningThickness') }
}

/** The kinds of part a fitting is drawn from. */
export type FittingPart = 'deck' | 'kitchen-run' | 'rooflight' | 'beam'

/** What a member of a fitting is. */
export type FittingMemberKind = 'board' | 'joist' | 'post' | 'tread' | 'carcass' | 'plinth' | 'worktop' | 'cornice' | 'kerb' | 'frame' | 'glass' | 'lining' | 'beam'

/** One convex solid of a fitting, and the material it is drawn in (a name of `MESH_MATERIALS`). */
export interface FittingMember {
  readonly kind: FittingMemberKind
  readonly material: string
  readonly solid: PartSolid
}

/** A size Grid drew a part at because the plan states none. */
export interface FallbackUse {
  readonly name: FallbackName
  /** The size, in metres. */
  readonly metres: number
}

/** A part the plan states, drawn as itself. */
export interface SceneFitting {
  /** `deck:<item>`, `run:<item>`, `rooflight:<id>` or `beam:<id>`. */
  readonly id: string
  readonly part: FittingPart
  /** The id of the item, rooflight or beam it is drawn for. */
  readonly source: string
  /** The element of the level-of-development scheme the part stands for. */
  readonly lod: string
  readonly members: readonly FittingMember[]
  /** The sizes it was drawn at that the plan does not state, each once. */
  readonly fallbacks: readonly FallbackUse[]
  /** A rooflight's portal: the glass's outline, counter-clockwise seen from above it. */
  readonly portal?: readonly PartPoint[]
}

/**
 * Every size of Grid's own the fittings were drawn at, once each, with the fittings (their ids) that
 * took it: what an answer says so a person knows which sizes are Grid's and which are the plan's.
 */
export function fallbacksUsed(fittings: readonly Pick<SceneFitting, 'id' | 'fallbacks'>[]): { readonly name: FallbackName; readonly metres: number; readonly fittings: readonly string[] }[] {
  const found = new Map<FallbackName, { metres: number; fittings: string[] }>()
  for (const fitting of fittings) {
    for (const use of fitting.fallbacks) {
      const own = found.get(use.name) ?? { metres: use.metres, fittings: [] }
      own.fittings.push(fitting.id)
      found.set(use.name, own)
    }
  }
  return [...found].map(([name, own]) => ({ name, metres: own.metres, fittings: own.fittings }))
}

/** The colour a view draws each material of a fitting in, as `#rrggbb`: the file kinds' own. */
export const FITTING_TONES: Readonly<Record<string, string>> = {
  deck: '#9e7852',
  timber: '#806142',
  joinery: '#d1c7b3',
  worktop: '#73757a',
  kerb: '#b8b8b3',
  frame: '#59595c',
  ceiling: '#f0ede8',
  slab: '#9e9e99'
}

/** The element each part stands for. */
export const FITTING_LOD: Readonly<Record<FittingPart, string>> = {
  deck: 'G2040',
  'kitchen-run': 'E2010',
  rooflight: 'B3020',
  beam: 'B1010'
}

// ── Solids ──────────────────────────────────────────────────────────────────────────────────

const at = (p: Vec2, z: number): PartPoint => ({ x: p.x, y: p.y, z })

/** The ring counter-clockwise, whichever way it was given. */
const ccw = (ring: readonly Vec2[]): Vec2[] => (signedArea(ring) < 0 ? [...ring].reverse() : [...ring])

/**
 * A solid on a convex outline between two surfaces: `bottom` and `top` give the height at each
 * point of the outline, so a solid can lie on a slope. Its foot, its top, then a face on each side.
 */
export function prismBetween(outline: readonly Vec2[], bottom: (p: Vec2) => number, top: (p: Vec2) => number): PartSolid {
  const ring = ccw(outline)
  const sides = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return [at(a, bottom(a)), at(b, bottom(b)), at(b, top(b)), at(a, top(a))]
  })
  return [[...ring].reverse().map((p) => at(p, bottom(p))), ring.map((p) => at(p, top(p))), ...sides]
}

/** A solid on a convex outline standing straight up from `bottom` to `top`. */
export const upright = (outline: readonly Vec2[], bottom: number, top: number): PartSolid => prismBetween(outline, () => bottom, () => top)

/** Whether a ring has an area worth drawing. */
const drawn = (ring: readonly Vec2[]): boolean => ring.length >= 3 && Math.abs(signedArea(ring)) > tolerance('noArea')

/** The rectangle `half` either side of the piece from `a` to `b`'s middle line... as four corners, counter-clockwise. */
function rectOf(centre: Vec2, along: Vec2, across: Vec2, length: number, width: number): Vec2[] {
  const [l, w] = [length / 2, width / 2]
  const corner = (s: number, t: number): Vec2 => ({ x: centre.x + along.x * s * l + across.x * t * w, y: centre.y + along.y * s * l + across.y * t * w })
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
}

/** The ring between an outer ring and an inner one of as many corners, as one mitred piece on each side: four trapezoids for a rectangle. */
export function ringPieces(outer: readonly Vec2[], inner: readonly Vec2[]): Vec2[][] {
  const [o, i] = [ccw(outer), signedArea(outer) < 0 ? [...inner].reverse() : [...inner]]
  return o.map((a, k) => {
    const next = (k + 1) % o.length
    return [a, o[next]!, i[next]!, i[k]!]
  })
}

// ── A deck ──────────────────────────────────────────────────────────────────────────────────

/**
 * A deck standing on its floor, in the storey's heights: `lift` is the floor under it. Boards run
 * across its depth `deckBoardGap` apart, on joists at the layout's centres, its posts under its
 * frame, and each tread of its steps up from the ground.
 */
export function deckFitting(item: Item, lift: number): SceneFitting | null {
  const pen = itemPen(item)
  const layout = deckLayout({ size: item.size, height: item.height, deck: item.deck })
  const { width, depth } = layout
  if (!(width > 0 && depth > 0 && layout.height > 0)) return null
  const base = lift + itemElevation(item)
  const top = base + layout.height
  const thick = Math.min(limit('deckBoardThickness'), layout.frame / 2)
  const gap = limit('deckBoardGap')
  const box = (u0: number, v0: number, u1: number, v1: number): Vec2[] => pen.box(u0 / width, v0 / depth, u1 / width, v1 / depth)
  const members: FittingMember[] = []
  // Boards: each the board width with the gap between, the last one ripped to end flush with the deck's front.
  const board = layout.boards.width
  const rows = Math.ceil((depth + gap) / (board + gap) - tolerance('noLength'))
  for (let k = 0; k < rows; k++) {
    const v0 = -depth / 2 + k * (board + gap)
    const v1 = Math.min(depth / 2, v0 + board)
    if (v1 - v0 > tolerance('noLength')) members.push({ kind: 'board', material: 'deck', solid: upright(box(-width / 2, v0, width / 2, v1), top - thick, top) })
  }
  // Joists: under the boards at the layout's centres, from the deck's back to its front.
  const half = FITTING_BUILD.joistWidth / 2
  for (const u of layout.joists.at) {
    // The joist at either end is drawn whole, its outer face flush with the deck's side.
    const centre = Math.min(width / 2 - half, Math.max(-width / 2 + half, u))
    const [u0, u1] = [centre - half, centre + half]
    members.push({ kind: 'joist', material: 'timber', solid: upright(box(u0, -depth / 2, u1, depth / 2), top - layout.frame, top - thick) })
  }
  // Posts under the frame, as the deck's own layout stands them.
  const under = top - layout.frame
  const post = layout.posts.size / 2
  for (const v of layout.posts.rows) for (const u of layout.posts.along) members.push({ kind: 'post', material: 'timber', solid: upright(box(u - post, v - post, u + post, v + post), base, under) })
  for (const tread of deckTreads(layout)) {
    const { u0, v0, u1, v1 } = tread.box
    members.push({ kind: 'tread', material: 'deck', solid: upright(box(u0, v0, u1, v1), base, base + tread.top) })
  }
  return { id: `deck:${item.id}`, part: 'deck', source: item.id, lod: FITTING_LOD.deck, members, fallbacks: [] }
}

// ── A kitchen run ───────────────────────────────────────────────────────────────────────────

/** A convex piece in a leg's own terms: `a` along its back from the leg's start, `c` from its back toward its front. */
type Piece = readonly (readonly [number, number])[]

/** Where a leg's points stand on the plan: straight, or (a curved run) along its curve. */
interface LegFrame {
  readonly point: (a: number, c: number) => Vec2
  /** Whether it follows a curve, and so is cut into facets. */
  readonly curved: boolean
  readonly length: number
}

/** A piece clipped to the half plane `value <=` (or `>=`) its `axis` coordinate, kept convex. */
function clipPiece(piece: Piece, axis: 0 | 1, value: number, keepAbove: boolean): Piece {
  const inside = (p: readonly [number, number]): boolean => (keepAbove ? p[axis] >= value : p[axis] <= value)
  const out: [number, number][] = []
  for (let i = 0; i < piece.length; i++) {
    const a = piece[i]!
    const b = piece[(i + 1) % piece.length]!
    if (inside(a)) out.push([a[0], a[1]])
    if (inside(a) !== inside(b)) {
      const t = (value - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** A piece on the plan as rings: one when the leg is straight; for a curved run, one for each facet of its curve. */
function onPlan(frame: LegFrame, piece: Piece): Vec2[][] {
  if (!frame.curved) return [piece.map(([a, c]) => frame.point(a, c))]
  const [a0, a1] = [Math.min(...piece.map((p) => p[0])), Math.max(...piece.map((p) => p[0]))]
  const [c0, c1] = [Math.min(...piece.map((p) => p[1])), Math.max(...piece.map((p) => p[1]))]
  const facets = Math.max(1, Math.ceil((a1 - a0) / 0.25))
  const out: Vec2[][] = []
  for (let k = 0; k < facets; k++) {
    const [s0, s1] = [a0 + ((a1 - a0) * k) / facets, a0 + ((a1 - a0) * (k + 1)) / facets]
    out.push([frame.point(s0, c0), frame.point(s1, c0), frame.point(s1, c1), frame.point(s0, c1)])
  }
  return out
}

/** A fallback used once. */
function note(uses: FallbackUse[], name: FallbackName): number {
  const metres = FALLBACK_SIZES[name]
  if (!uses.some((u) => u.name === name)) uses.push({ name, metres })
  return metres
}

/**
 * A kitchen run standing on its floor: `lift` is the floor under it, `ceiling` the height of its
 * room's ceiling over that floor (a cornice hangs from it). Each unit has a carcass `unitGap` from
 * the next, on a plinth that stands back from the fronts; the worktop lies over them with its
 * overhang, in pieces of the stock length it states, butt-jointed at each corner as the cut list has it and cut for each sink
 * and hob; a corner unit, which runs round a corner, is a carcass on each leg.
 */
export function kitchenFitting(item: Item, lift: number, ceiling: number): SceneFitting | null {
  const run = item.run ?? {}
  const depth = runDepth(item)
  const legs = runLegs(item)
  if (!(depth > 0) || legs.length === 0 || !(item.height > 0)) return null
  const fallbacks: FallbackUse[] = []
  const base = lift + itemElevation(item)
  const top = base + item.height
  const thickness = Math.min(run.worktop?.thickness ?? note(fallbacks, 'worktopThickness'), item.height / 2)
  // As the plan's own reading and the cut list have it: no overhang unless the run states one.
  const overhang = run.worktop?.overhang ?? 0
  const plinth = run.plinth ?? note(fallbacks, 'plinthHeight')
  const recess = note(fallbacks, 'plinthRecess')
  const underside = top - thickness
  const foot = base + Math.min(plinth, Math.max(0, (underside - base) / 2))
  const pen = itemPen(item)
  const curved = item.curve !== undefined
  const frames: LegFrame[] = legs.map((leg) => ({
    length: leg.length,
    curved,
    point: curved
      ? (a, c) => pen.point(a / item.size[0] - 0.5, c / depth - 0.5)
      : (a, c) => ({ x: leg.start.x + leg.dir.x * a + leg.normal.x * c, y: leg.start.y + leg.dir.y * a + leg.normal.y * c })
  }))
  const members: FittingMember[] = []
  const add = (kind: FittingMemberKind, material: string, frame: LegFrame, piece: Piece, bottom: number, high: number): void => {
    if (!(high - bottom > tolerance('noLength'))) return
    for (const ring of onPlan(frame, piece)) if (drawn(ring)) members.push({ kind, material, solid: upright(ring, bottom, high) })
  }
  /** The stretch of a leg's back its own box covers: past an inside corner's square, and on past the end round an outside one. */
  const stretch = (leg: RunLeg, across: number): [number, number] => [leg.before === 'in' ? across : 0, leg.length + (leg.after === 'out' ? across : 0)]
  const rect = (from: number, to: number, c0: number, c1: number): Piece => [[from, c0], [to, c0], [to, c1], [from, c1]]

  // The carcasses: a piece for each unit on each leg it stands on, a gap between neighbours, the run's two ends left square.
  const units = runUnits(item)
  const fill = runFill(item)
  const gap = FITTING_BUILD.unitGap
  let before = 0
  const starts = fill.map((f) => {
    const s = before
    before += Math.max(0, f.to - f.from)
    return s
  })
  if (units.length === 0) {
    for (const [i, leg] of legs.entries()) {
      const [from, to] = stretch(leg, depth)
      add('carcass', 'joinery', frames[i]!, rect(from, to, 0, depth), foot, underside)
    }
  } else {
    for (const unit of units) {
      for (const [i, leg] of legs.entries()) {
        const f = fill[i]!
        const own = Math.max(0, f.to - f.from)
        const [lo, hi] = [Math.max(unit.from, starts[i]!), Math.min(unit.to, starts[i]! + own)]
        if (!(hi > lo)) continue
        let from = f.from + (lo - starts[i]!)
        let to = f.from + (hi - starts[i]!)
        if (unit.index > 0 && lo === unit.from) from += gap / 2
        if (unit.index < units.length - 1 && hi === unit.to) to -= gap / 2
        // The leg's last unit takes the square round an outside corner, which the leg owns.
        if (hi === starts[i]! + own && leg.after === 'out') to = leg.length + depth
        add('carcass', 'joinery', frames[i]!, rect(from, to, 0, depth), foot, underside)
      }
    }
  }

  // The plinth, set back from the fronts, along every leg.
  for (const [i, leg] of legs.entries()) {
    const [from, to] = stretch(leg, depth)
    add('plinth', 'joinery', frames[i]!, rect(from, to, 0, depth - recess), base, foot)
  }

  // The worktop as the cut list has it: butt-jointed, the earlier leg's piece running through each corner and the later one
  // butting into it; one piece for each stock length of a leg, a hole where a sink or a hob stands.
  const wide = depth + overhang
  const stock = run.worktop?.stock ?? null
  const holes = units.filter((u) => u.kind === 'sink' || u.kind === 'hob')
  for (const [i, leg] of legs.entries()) {
    const [from, to] = stretch(leg, wide)
    const parts = stock === null || !(to - from > stock) ? 1 : Math.ceil((to - from) / stock)
    const each = (to - from) / parts
    for (let p = 0; p < parts; p++) {
      const piece = rect(from + p * each, from + (p + 1) * each, 0, wide)
      let pieces: Piece[] = [piece]
      for (const hole of holes.filter((h) => h.leg === i)) {
        const margin = hole.cutout === undefined ? note(fallbacks, 'cutoutMargin') : 0
        const size = hole.cutout ?? [hole.width - 2 * margin, depth - 2 * margin]
        const [h0, h1] = [hole.along - size[0] / 2, hole.along + size[0] / 2]
        const [k0, k1] = [depth / 2 - size[1] / 2, depth / 2 + size[1] / 2]
        if (!(h1 > h0 && k1 > k0)) continue
        pieces = pieces.flatMap((whole) => {
          const [a0, a1] = [Math.min(...whole.map((q) => q[0])), Math.max(...whole.map((q) => q[0]))]
          if (a0 > h0 || a1 < h1) return [whole]
          const band = clipPiece(clipPiece(whole, 1, k0, true), 1, k1, false)
          return [clipPiece(whole, 1, k1, true), clipPiece(whole, 1, k0, false), clipPiece(band, 0, h0, false), clipPiece(band, 0, h1, true)]
        })
      }
      for (const part of pieces) add('worktop', 'worktop', frames[i]!, part, underside, top)
    }
  }

  // A cornice along the line of the wall units' fronts, hung from the ceiling.
  // The run states the depth its wall units' fronts stand at, back from the wall; the cornice runs along that line.
  const front = run.cornice
  if (front !== undefined && front > 0 && ceiling > 0) {
    const height = note(fallbacks, 'corniceHeight')
    const out = Math.min(note(fallbacks, 'corniceDepth'), front)
    for (const [i, leg] of legs.entries()) {
      const [from, to] = stretch(leg, front)
      add('cornice', 'joinery', frames[i]!, rect(from, to, front - out, front), base + ceiling - height, base + ceiling)
    }
  }
  return members.length === 0 ? null : { id: `run:${item.id}`, part: 'kitchen-run', source: item.id, lod: FITTING_LOD['kitchen-run'], members, fallbacks }
}

// ── A rooflight ─────────────────────────────────────────────────────────────────────────────

/**
 * A rooflight on its roof: `thickness` is the roof's. On the slope its plane gives (a flat roof's
 * plane is level), a kerb stands round the hole, a frame on the kerb with the glass in it, and a
 * lining runs down the reveal through the roof. The glass's outline is the portal.
 */
export function rooflightFitting(place: RooflightPlace, thickness: number): SceneFitting | null {
  const outline = ccw(place.outline)
  if (outline.length !== 4 || !drawn(outline)) return null
  const { plane } = place
  const under = (p: Vec2): number => planeAt(plane, p)
  const over = (p: Vec2): number => planeAt(plane, p) + thickness
  const grow = (by: number): Vec2[] => {
    const centre = { x: outline.reduce((s, p) => s + p.x, 0) / 4, y: outline.reduce((s, p) => s + p.y, 0) / 4 }
    const half = [Math.hypot(outline[1]!.x - outline[0]!.x, outline[1]!.y - outline[0]!.y) / 2, Math.hypot(outline[2]!.x - outline[1]!.x, outline[2]!.y - outline[1]!.y) / 2]
    const along = { x: (outline[1]!.x - outline[0]!.x) / (2 * half[0]!), y: (outline[1]!.y - outline[0]!.y) / (2 * half[0]!) }
    const across = { x: (outline[2]!.x - outline[1]!.x) / (2 * half[1]!), y: (outline[2]!.y - outline[1]!.y) / (2 * half[1]!) }
    return rectOf(centre, along, across, 2 * (half[0]! + by), 2 * (half[1]! + by))
  }
  const members: FittingMember[] = []
  const kerbOuter = grow(FITTING_BUILD.kerbThickness)
  const kerbTop = (p: Vec2): number => over(p) + FITTING_BUILD.kerbHeight
  for (const ring of ringPieces(kerbOuter, outline)) members.push({ kind: 'kerb', material: 'kerb', solid: prismBetween(ring, over, kerbTop) })
  // The frame sits on the kerb: its outer edge the kerb's, its inner `frameFace` in from it.
  const frameInner = grow(FITTING_BUILD.kerbThickness - FITTING_BUILD.frameFace)
  const frameBottom = kerbTop
  const frameTop = (p: Vec2): number => kerbTop(p) + FITTING_BUILD.frameDepth
  for (const ring of ringPieces(kerbOuter, frameInner)) members.push({ kind: 'frame', material: 'frame', solid: prismBetween(ring, frameBottom, frameTop) })
  // The glass fills the frame's opening, its middle at the frame's middle.
  const glassBottom = (p: Vec2): number => kerbTop(p) + (FITTING_BUILD.frameDepth - FITTING_BUILD.glassThickness) / 2
  const glassTop = (p: Vec2): number => glassBottom(p) + FITTING_BUILD.glassThickness
  members.push({ kind: 'glass', material: 'glass', solid: prismBetween(frameInner, glassBottom, glassTop) })
  // The reveal's lining: a ring inside the hole, from the roof's underside up to its top.
  const lined = grow(-FITTING_BUILD.liningThickness)
  for (const ring of ringPieces(outline, lined)) members.push({ kind: 'lining', material: 'ceiling', solid: prismBetween(ring, under, over) })
  const portal = frameInner.map((p) => at(p, glassTop(p)))
  return { id: `rooflight:${place.rooflight.id}`, part: 'rooflight', source: place.rooflight.id, lod: FITTING_LOD.rooflight, members, fallbacks: [], portal }
}

// ── A downstand beam ────────────────────────────────────────────────────────────────────────

/**
 * A downstand beam: a box along each straight piece of its path, `depth` under the underside it
 * hangs from; `level` is its floor's level. `walls` are the footprints of the floor's walls: a beam
 * is drawn where it hangs over a room and stops at a wall's face, so one laid on an outside wall's
 * line is not drawn through that wall.
 */
export function beamFitting(beam: PlanBeam, level: number, walls: readonly (readonly Vec2[])[] = []): SceneFitting | null {
  const members: FittingMember[] = []
  const cutters = walls.map((ring) => [ring.map((p): [number, number] => [p.x, p.y])])
  for (const piece of beam.pieces) {
    if (!drawn(piece)) continue
    const left = cutters.length === 0 ? null : cutOutline('difference', [[piece.map((p): [number, number] => [p.x, p.y])]], cutters)
    const rings = left === null ? [piece] : piecesAsRings(left).flatMap((part) => convexPieces(part.outline))
    for (const ring of rings) if (drawn(ring)) members.push({ kind: 'beam', material: 'slab', solid: upright(ring, beam.bottom - level, beam.top - level) })
  }
  return members.length === 0 ? null : { id: `beam:${beam.id}`, part: 'beam', source: beam.id, lod: FITTING_LOD.beam, members, fallbacks: [] }
}
