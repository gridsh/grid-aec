/**
 * CNT-77: a deck counted against its plan: each side's length and how much of it lies along a
 * wall's face on its floor (within `deckAgainstWall`), against the building; the rest is open, for
 * a fascia, and less the steps' width, for a railing. Its layout is `deckLayout` (`deck.ts`).
 * Grid's own count, citing no document.
 *
 * Pure: an item and a plan in, plain data out.
 */

import type { DeckSide, Item } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { floorOf } from './floors'
import { deckLayout, deckSideLength, type DeckLayout } from './deck'
import { tolerance } from './tolerances'
import { wallPlanSlices } from './wall'
import type { Vec2 } from './vec2'

/** One side of a deck against the plan. */
export interface DeckEdge {
  readonly side: DeckSide
  readonly length: number
  /** How much of it lies along a wall's face on its floor. */
  readonly against: number
  /** The rest: open, for a fascia. */
  readonly open: number
}

/** A deck counted against its plan. */
export interface DeckTakeoff {
  readonly id: string
  readonly floor: string
  readonly layout: DeckLayout
  /** Its back, its right, its front and its left, in that order. */
  readonly edges: readonly DeckEdge[]
  /** Its open edges' length, for a fascia. */
  readonly fascia: number
  /** Its open edges less its steps' width on an open side, for a railing. */
  readonly railing: number
}

const SIDES_ROUND: readonly DeckSide[] = ['back', 'right', 'front', 'left']

/** How much of the line from `a` to `b` lies within `near` of one of the shapes' sides, in metres. */
function lengthAlong(a: Vec2, b: Vec2, shapes: readonly (readonly Vec2[])[], near: number): number {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length === 0) return 0
  const dx = (b.x - a.x) / length
  const dy = (b.y - a.y) / length
  const off = (p: Vec2): number => Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx)
  const at = (p: Vec2): number => (p.x - a.x) * dx + (p.y - a.y) * dy
  const spans: [number, number][] = []
  for (const shape of shapes) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i]!
      const q = shape[(i + 1) % shape.length]!
      if (off(p) > near || off(q) > near) continue
      const lo = Math.max(0, Math.min(at(p), at(q)))
      const hi = Math.min(length, Math.max(at(p), at(q)))
      if (hi > lo) spans.push([lo, hi])
    }
  }
  spans.sort((x, y) => x[0] - y[0])
  let total = 0
  let end = 0
  for (const [lo, hi] of spans) {
    const from = Math.max(lo, end)
    if (hi > from) total += hi - from
    end = Math.max(end, hi)
  }
  return total
}

/** A deck's four corners on the plan, back left, back right, front right, front left, as its footprint's; read straight. */
export function deckCorners(item: Pick<Item, 'at' | 'size' | 'turn'>): Vec2[] {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const [width, depth] = item.size
  return [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => {
    const a = u! * width
    const b = v! * depth
    return { x: item.at[0] + cos * a - sin * b, y: item.at[1] + sin * a + cos * b }
  })
}

/** A deck counted against its plan: its layout, and each edge against the walls on its floor. */
export function deckTakeoff(item: Item, plan: FloorPlan): DeckTakeoff {
  const layout = deckLayout(item)
  const floor = floorOf(item)
  const shapes = plan.walls.filter((wall) => floorOf(wall) === floor).flatMap((wall) => wallPlanSlices(wall))
  const corners = deckCorners(item)
  const near = tolerance('deckAgainstWall')
  const edges = SIDES_ROUND.map((side, i): DeckEdge => {
    const length = deckSideLength(layout.width, layout.depth, side)
    const against = Math.min(length, lengthAlong(corners[i]!, corners[(i + 1) % 4]!, shapes, near))
    return { side, length, against, open: length - against }
  })
  const fascia = edges.reduce((sum, edge) => sum + edge.open, 0)
  const stepsSide = layout.steps === null ? undefined : edges.find((edge) => edge.side === layout.steps!.side)
  const gap = stepsSide === undefined ? 0 : Math.min(layout.steps!.width, stepsSide.open)
  return { id: item.id, floor, layout, edges, fascia, railing: fascia - gap }
}
