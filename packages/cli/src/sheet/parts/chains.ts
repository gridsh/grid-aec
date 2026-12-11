/**
 * SHT-79: the dimension chains a plan part asks for, by kind and side, taken from the chains the
 * working plans draw (`outsideDimensions` and `gridDimensions` in the geometry core) and never
 * made anew: a side's openings chain and its overall size as the core places them, and a grid's
 * spacing at the end of its lines that faces the side. A side keeps the core's spacing between its
 * chains, nearest the building first, with no gap where a chain not asked for would stand. An
 * overall size the core draws only on the bottom and left of a plan is drawn on the top or right
 * at the same distance from that side's walls.
 */
import { gridDimensions, outsideDimensions, type Dimension, type DimensionSide, type PlanDrawing, type Vec2 } from '@ongrid/floorplan/geometry'
import type { PlanGrid } from '@ongrid/floorplan/geometry'
import type { ChainAsked, ChainKind, ChainSide } from './contract'

/** The plan's side a compass letter names: n is the plan's top as drawn unturned, y up. */
const SIDE_OF: Readonly<Record<ChainSide, DimensionSide>> = { n: 'top', e: 'right', s: 'bottom', w: 'left' }
const OUTWARD: Readonly<Record<ChainSide, Vec2>> = { n: { x: 0, y: 1 }, e: { x: 1, y: 0 }, s: { x: 0, y: -1 }, w: { x: -1, y: 0 } }

/** A chain's dimension, with what it was asked as. */
export interface ChainDimension {
  readonly dimension: Dimension
  readonly kind: ChainKind
  readonly side: ChainSide
}

const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const plus = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, y: a.y + b.y * k })

function withOffset(dim: Dimension, offset: number): Dimension {
  if (offset === dim.offset) return dim
  return { ...dim, offset, labelAt: plus(dim.labelAt, dim.normal, offset - dim.offset) }
}

/** The side a grid dimension stands on: the compass letter nearest the way its normal points. */
function sideOfNormal(normal: Vec2): ChainSide {
  return (Object.keys(OUTWARD) as ChainSide[]).reduce((best, side) => (dot(normal, OUTWARD[side]) > dot(normal, OUTWARD[best]) ? side : best))
}

/** A grid with its lines' ends swapped, so the core's spacing chain stands at their other end. */
function turnedAbout(grid: PlanGrid): PlanGrid {
  return { ...grid, lines: grid.lines.map((line) => ({ ...line, from: line.to, to: line.from, along: { x: -line.along.x, y: -line.along.y } })) }
}

/** A grid's spacing chains on a side: the core's, at whichever end of each set's lines faces it. */
function gridChains(drawing: PlanDrawing, side: ChainSide): Dimension[] {
  const out: Dimension[] = []
  for (const grid of drawing.grids ?? []) {
    if (grid.polar !== undefined) {
      out.push(...gridDimensions(grid).filter((dim) => sideOfNormal(dim.normal) === side))
      continue
    }
    for (const made of [gridDimensions(grid), gridDimensions(turnedAbout(grid))]) {
      // The spacing line to line, not the overall the core puts at the far end.
      out.push(...made.filter((dim) => !dim.id.endsWith(':overall') && sideOfNormal(dim.normal) === side && !out.some((had) => had.id === dim.id)))
    }
  }
  return out
}

/** The overall size on a side, from the core, or the opposite side's carried across the building. */
function overallOn(all: readonly Dimension[], side: ChainSide): Dimension[] {
  const own = all.filter((dim) => dim.kind === 'overall' && dim.side === SIDE_OF[side])
  if (own.length > 0) return own
  const opposite: ChainSide = side === 'n' ? 's' : side === 's' ? 'n' : side === 'e' ? 'w' : 'e'
  const across = all.filter((dim) => dim.kind === 'overall' && dim.side === SIDE_OF[opposite] && dim.chain === undefined)
  // The depth of the building the other way: the overall size on a side square to this one.
  const square = all.find((dim) => dim.kind === 'overall' && dim.chain === undefined && (side === 'n' || side === 's' ? dim.side === 'left' || dim.side === 'right' : dim.side === 'top' || dim.side === 'bottom'))
  if (square === undefined) return []
  return across.map((dim) => {
    const out = { x: -dim.normal.x, y: -dim.normal.y }
    const by = square.value
    return { ...dim, id: `${dim.id}-${side}`, side: SIDE_OF[side], from: plus(dim.from, out, by), to: plus(dim.to, out, by), normal: out, labelAt: plus(dim.labelAt, out, by + 2 * dim.offset) }
  })
}

/**
 * The dimensions a part's chains draw, each with the kind and side asked. The chains of one side
 * (or one facade line of its own) are laid nearest the building first, openings then overall, at
 * the offsets the core gives the first of its chains there.
 */
export function chainDimensions(drawing: PlanDrawing, asked: readonly ChainAsked[]): ChainDimension[] {
  if (asked.length === 0) return []
  const all = outsideDimensions(drawing, { overall: true, chains: true })
  const out: ChainDimension[] = []
  // A line the core draws no chain on takes the nearest offset it gives any.
  const nearest = Math.min(...all.map((dim) => dim.offset))
  const sides = [...new Set(asked.map((chain) => chain.side))]
  for (const side of sides) {
    const kinds = new Set(asked.filter((chain) => chain.side === side).map((chain) => chain.kind))
    // The outside chains by the line they stand on, each line's strings in the core's order.
    const lines = new Map<string, { kind: ChainKind; dims: Dimension[] }[]>()
    const add = (kind: ChainKind, dims: readonly Dimension[]): void => {
      for (const dim of dims) {
        const line = dim.chain ?? dim.side ?? side
        const strings = lines.get(line) ?? []
        const string = strings.find((s) => s.kind === kind)
        if (string === undefined) strings.push({ kind, dims: [dim] })
        else string.dims.push(dim)
        lines.set(line, strings)
      }
    }
    if (kinds.has('openings')) add('openings', all.filter((dim) => dim.kind === 'opening' && dim.side === SIDE_OF[side]))
    if (kinds.has('overall')) add('overall', overallOn(all, side))
    for (const [line, strings] of lines) {
      // The offsets the core gives the chains of this line, nearest first.
      const offsets = [...new Set(all.filter((dim) => (dim.chain ?? dim.side) === line).map((dim) => dim.offset))].sort((a, b) => a - b)
      strings.forEach((string, index) => {
        const offset = offsets.length === 0 ? nearest : offsets[Math.min(index, offsets.length - 1)]!
        for (const dim of string.dims) out.push({ dimension: withOffset(dim, offset), kind: string.kind, side })
      })
    }
    if (kinds.has('grids')) for (const dim of gridChains(drawing, side)) out.push({ dimension: dim, kind: 'grids', side })
  }
  return out
}
