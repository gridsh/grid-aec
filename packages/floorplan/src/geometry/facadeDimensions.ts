/**
 * SHT-33: the dimension chains of an elevation, worked out from the facade alone (`planFacade`).
 *
 * A facade carries the plan's own kind of dimension (`Dimension`), in the facade's coordinates
 * (x is `u`, across the facade left to right as seen; y is the level, up from the ground floor's
 * floor level), as a section's chains do (VEW-89):
 *
 * - beside the building, on its left, up to three vertical chains, nearest first:
 *   - `openings`, only when asked: the ground, each floor's level, the sill and head of every door,
 *     window and doorless opening seen, up to the building's top;
 *   - `levels`: the ground where the chain stands, each floor's level, each roof's eaves and ridge
 *     or its top and each parapet's top (the facade's level marks, VEW-84), up to the top: the
 *     facade's highest point, named after the highest of those marks (a ridge's mark is its
 *     underside, so the chain runs on to its covering's top);
 *   - `height`: from the ground to the top;
 * - under the ground line, up to two horizontal chains, nearest first:
 *   - `openings`, only when asked: the building's two edges and the sides of every door and
 *     window and doorless opening seen;
 *   - `width`: the building's overall width, from the leftmost wall face to the rightmost (a
 *     roof's overhang is not the building's width). SHT-71: as the plans' outside chains measure
 *     it (`Facade.width`), every floor's walls and the dividing lines past them, so the elevation
 *     and the plan say one figure for one side.
 *
 * The vertical chains stand on the facade's left edge, its overhangs included, so no chain crosses
 * the roof; on a slope the ground they start from is the ground there. The horizontal ones stand
 * on the lowest ground under the building. Points closer than `chainSliver` are one point, and a
 * chain that would say no more than the next one out is left out. Each dimension has no offset:
 * the picture sets the chains out in its own pixels.
 *
 * Pure: derived, nothing stored.
 */
import type { Dimension, DimensionKind } from './dimensions'
import type { Facade } from './facade'
import { facadeGroundAt, facadeGroundLine } from './facade'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** What a chain of an elevation measures. */
export type FacadeChainKind = 'openings' | 'levels' | 'height' | 'width'

/** What one end of an elevation's dimension is at. */
export type FacadeChainEndKind = 'ground' | 'floor' | 'eaves' | 'ridge' | 'roof' | 'parapet' | 'top' | 'sill' | 'head' | 'edge' | 'side'

export interface FacadeChainEnd {
  readonly kind: FacadeChainEndKind
  /** The floor's id for a floor, eaves, ridge, roof or parapet; the opening's for a sill, head or side; empty for the ground, the top and an edge. */
  readonly id: string
}

/** One dimension of an elevation's chain, with what each of its ends is at. */
export interface FacadeDimension extends Dimension {
  readonly ends: readonly [FacadeChainEnd, FacadeChainEnd]
}

export interface FacadeChain {
  readonly kind: FacadeChainKind
  /** `vertical`: up the building's left side; `horizontal`: under the ground line. */
  readonly axis: 'vertical' | 'horizontal'
  /** Its dimensions in order: from the bottom up, or from the left across. */
  readonly dimensions: readonly FacadeDimension[]
}

/** What chains to work out besides the usual ones. */
export interface FacadeChainOptions {
  /** The doors' and windows' sides, sills and heads: two chains more, nearest the building. */
  readonly openings?: boolean
}

interface Point {
  readonly at: number
  readonly mark: FacadeChainEnd
}

/** Which mark is kept where two points of a chain are one. */
const RANK: Record<FacadeChainEndKind, number> = { floor: 7, ground: 6, edge: 6, ridge: 5, parapet: 5, roof: 5, eaves: 4, top: 3, head: 2, sill: 2, side: 1 }

/** The points in order, those closer than `chainSliver` to the one before them made one, the better mark kept. */
function merged(points: readonly Point[]): Point[] {
  const near = tolerance('chainSliver')
  const sorted = [...points].sort((a, b) => a.at - b.at || RANK[b.mark.kind] - RANK[a.mark.kind])
  const out: Point[] = []
  for (const p of sorted) {
    const last = out[out.length - 1]
    if (last !== undefined && p.at - last.at < near) {
      if (RANK[p.mark.kind] > RANK[last.mark.kind]) out[out.length - 1] = { at: last.at, mark: p.mark }
      continue
    }
    out.push(p)
  }
  return out
}

const sameAs = (a: readonly Point[], b: readonly Point[]): boolean => a.length === b.length && a.every((p, i) => Math.abs(p.at - b[i]!.at) < tolerance('chainSliver'))

/** A chain's dimensions through `points` in order, standing at `across` on the other axis. */
function chainOf(kind: FacadeChainKind, axis: FacadeChain['axis'], points: readonly Point[], across: number, measure: DimensionKind): FacadeChain {
  const at = (v: number): Vec2 => (axis === 'vertical' ? { x: across, y: v } : { x: v, y: across })
  const normal: Vec2 = axis === 'vertical' ? { x: -1, y: 0 } : { x: 0, y: -1 }
  const dimensions: FacadeDimension[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const from = at(a.at)
    const to = at(b.at)
    dimensions.push({
      id: `facade-${kind}-${axis}-${i - 1}`,
      kind: measure,
      from,
      to,
      value: b.at - a.at,
      normal,
      offset: 0,
      labelAt: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
      measuredTo: ['face', 'face'],
      side: axis === 'vertical' ? 'left' : 'bottom',
      ends: [a.mark, b.mark]
    })
  }
  return { kind, axis, dimensions }
}

/** SHT-33: an elevation's dimension chains, the vertical ones nearest the building first, then the horizontal ones nearest the ground line first. */
export function facadeChains(facade: Facade, options: FacadeChainOptions = {}): FacadeChain[] {
  const extent = facade.extent
  if (extent === null) return []
  const near = tolerance('chainSliver')

  // The top: the facade's highest point, named by the highest of its roofs' and parapets' marks
  // (a ridge is marked at its underside, VEW-84, and topped by its covering), else `top`.
  const tops = facade.marks.filter((m) => m.kind !== 'ground' && m.kind !== 'floor' && m.level <= extent.top + near)
  const named = [...tops].sort((a, b) => b.level - a.level || RANK[b.kind] - RANK[a.kind])[0]
  const top: Point = { at: extent.top, mark: named === undefined ? { kind: 'top', id: '' } : { kind: named.kind, id: named.floor ?? '' } }
  const ground: Point = { at: facadeGroundAt(facade, extent.u0), mark: { kind: 'ground', id: '' } }
  const within = (p: Point): boolean => p.at > ground.at && p.at < top.at
  const floors: Point[] = facade.marks.filter((m) => m.kind === 'floor').map((m) => ({ at: m.level, mark: { kind: 'floor', id: m.floor ?? '' } }))
  const roofs: Point[] = tops.filter((m) => m !== named).map((m) => ({ at: m.level, mark: { kind: m.kind, id: m.floor ?? '' } }))
  const seen = facade.faces.flatMap((f) => f.openings)
  const once = [...new Map(seen.map((o) => [o.id, o])).values()]

  const vertical: { kind: FacadeChainKind; points: Point[]; measure: DimensionKind }[] = []
  if (options.openings === true) {
    const heights: Point[] = once.flatMap((o) => [
      { at: o.bottom, mark: { kind: 'sill' as const, id: o.id } },
      { at: o.top, mark: { kind: 'head' as const, id: o.id } }
    ])
    vertical.push({ kind: 'openings', points: merged([ground, ...[...floors, ...heights].filter(within), top]), measure: 'opening' })
  }
  vertical.push({ kind: 'levels', points: merged([ground, ...[...floors, ...roofs].filter(within), top]), measure: 'wall' })
  if (ground.at < top.at) vertical.push({ kind: 'height', points: [ground, top], measure: 'overall' })

  const walls = facade.faces.filter((f) => f.kind === 'wall')
  const horizontal: { kind: FacadeChainKind; points: Point[]; measure: DimensionKind }[] = []
  if (walls.length > 0) {
    // SHT-71: the building's width as its plans' outside chains measure it, so both say one figure.
    const left: Point = { at: facade.width?.u0 ?? Math.min(...walls.map((f) => f.u0)), mark: { kind: 'edge', id: '' } }
    const right: Point = { at: facade.width?.u1 ?? Math.max(...walls.map((f) => f.u1)), mark: { kind: 'edge', id: '' } }
    if (options.openings === true) {
      const inside = (p: Point): boolean => p.at > left.at && p.at < right.at
      const sides: Point[] = once.flatMap((o) => [
        { at: o.u0, mark: { kind: 'side' as const, id: o.id } },
        { at: o.u1, mark: { kind: 'side' as const, id: o.id } }
      ])
      horizontal.push({ kind: 'openings', points: merged([left, ...sides.filter(inside), right]), measure: 'opening' })
    }
    horizontal.push({ kind: 'width', points: [left, right], measure: 'overall' })
  }
  const under = Math.min(...facadeGroundLine(facade, extent.u0, extent.u1).map(([, z]) => z))

  /** Each chain kept when it has a dimension and says more than the next one out. */
  const kept = (list: typeof vertical, axis: FacadeChain['axis'], across: number): FacadeChain[] =>
    list
      .filter((c, i) => c.points.length >= 2 && (i === list.length - 1 || !sameAs(c.points, list[i + 1]!.points)))
      .map((c) => chainOf(c.kind, axis, c.points, across, c.measure))
      .filter((c) => c.dimensions.length > 0 && c.dimensions.every((d) => d.value > 0))
  return [...kept(vertical, 'vertical', extent.u0), ...kept(horizontal, 'horizontal', under)]
}
