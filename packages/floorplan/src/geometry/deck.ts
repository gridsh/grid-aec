/**
 * CNT-77: a deck laid out and counted: a raised platform of boards on joists and posts, its width
 * along its back, its depth to its front and its height the top of its boards above the ground it
 * stands on (C6, `deck` in `types/floorplan.ts`).
 *
 * - Its boards run along its width, side by side from its back to its front, each `deckBoard`
 *   wide: its board area is its footprint's, and its boards' run their rows times its width.
 * - Its joists run from its back to its front, one at each end and as many between as keep each
 *   gap within its `joists` (else `deckJoists`).
 * - Its posts stand in rows along its back, its front and between, a post at each end of a row
 *   and as many between as keep each span within its `posts` (else `deckPosts`); the rows too.
 * - Its steps go down from one side (`steps`), centred on it, as many equal risers as keep each
 *   within `deckRiser`, each tread `deckGoing` deep, reaching out past that side.
 * - Its edges, against the plan, are `deckTakeoff.ts`'s (kept apart so the kinds registry, which
 *   draws a deck from this file, reads nothing of the walls).
 *
 * Grid's own way of drawing and counting a deck, citing no document: whether it needs a railing
 * or steps, and how its timbers are sized, is the person's to say.
 *
 * Pure: an item in, plain data out.
 */

import type { DeckSide, Item } from '../types/floorplan'
import { limit } from './tolerances'

/** A deck's steps, laid out. */
export interface DeckSteps {
  readonly side: DeckSide
  /** Their width along the side, in metres, centred on it. */
  readonly width: number
  /** Whether the width was stated, or Grid's own. */
  readonly widthStated: boolean
  /** How many risers, from the ground to the top of its boards, and each one's rise. */
  readonly risers: number
  readonly rise: number
  /** How many treads below its top, each `going` deep. */
  readonly treads: number
  readonly going: number
  /** How far they reach out past the side, in metres. */
  readonly reach: number
}

/**
 * A deck's layout in its own frame, in metres: `u` along its width from its left (-width / 2) to
 * its right, `v` from its back (-depth / 2) to its front.
 */
export interface DeckLayout {
  readonly width: number
  readonly depth: number
  readonly height: number
  /** Its board area, m². */
  readonly area: number
  readonly boards: { readonly rows: number; readonly width: number; readonly run: number }
  readonly joists: { readonly at: readonly number[]; readonly spacing: number; readonly stated: boolean; readonly run: number }
  readonly posts: { readonly along: readonly number[]; readonly rows: readonly number[]; readonly span: number; readonly stated: boolean; readonly size: number; readonly count: number }
  /** The depth of its boards and joists under its top; its posts stand up to it. */
  readonly frame: number
  readonly steps: DeckSteps | null
}

/** `count` points spread evenly from `from` to `to`, both ends included. */
function spread(from: number, to: number, count: number): number[] {
  if (count <= 1) return [(from + to) / 2]
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1))
}

/** How many equal pieces of at most `most` a length takes, at least one; a length a hair over a whole number of them takes no more. */
function pieces(length: number, most: number): number {
  return Math.max(1, Math.ceil(Number((length / most).toFixed(6))))
}

/** The length of a deck's side: its width along its back and front, its depth along its left and right. */
export function deckSideLength(width: number, depth: number, side: DeckSide): number {
  return side === 'front' || side === 'back' ? width : depth
}

/** A deck's layout from its size, its height and its own figures. */
export function deckLayout(item: Pick<Item, 'size' | 'height' | 'deck'>): DeckLayout {
  const [width, depth] = item.size
  const height = item.height
  const own = item.deck ?? {}
  const board = limit('deckBoard')
  const rows = pieces(depth, board)
  const spacing = own.joists ?? limit('deckJoists')
  const joists = spread(-width / 2, width / 2, pieces(width, spacing) + 1)
  const span = own.posts ?? limit('deckPosts')
  const size = Math.min(limit('deckPost'), Math.min(width, depth) / 4)
  const along = spread(-width / 2 + size / 2, width / 2 - size / 2, pieces(width - size, span) + 1)
  const postRows = spread(-depth / 2 + size / 2, depth / 2 - size / 2, pieces(depth - size, span) + 1)
  let steps: DeckSteps | null = null
  if (own.steps !== undefined) {
    const sideLength = deckSideLength(width, depth, own.steps.side)
    const risers = pieces(height, limit('deckRiser'))
    const going = limit('deckGoing')
    steps = {
      side: own.steps.side,
      width: Math.min(own.steps.width ?? limit('deckStepWidth'), sideLength),
      widthStated: own.steps.width !== undefined,
      risers,
      rise: height / risers,
      treads: risers - 1,
      going,
      reach: (risers - 1) * going,
    }
  }
  return {
    width,
    depth,
    height,
    area: width * depth,
    boards: { rows, width: board, run: rows * width },
    joists: { at: joists, spacing, stated: own.joists !== undefined, run: joists.length * depth },
    posts: { along, rows: postRows, span, stated: own.posts !== undefined, size, count: along.length * postRows.length },
    frame: Math.min(limit('deckFrame'), height / 2),
    steps,
  }
}

/** A box in the deck's own frame, in metres: from `u0`, `v0` to `u1`, `v1`. */
export interface DeckBox {
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
}

/** Each tread of a deck's steps as a box in its own frame, highest first, with the top it stands to. */
export function deckTreads(layout: DeckLayout): { readonly box: DeckBox; readonly top: number }[] {
  const steps = layout.steps
  if (steps === null) return []
  const { width, depth } = layout
  const half = steps.width / 2
  const out: { box: DeckBox; top: number }[] = []
  for (let k = 1; k <= steps.treads; k++) {
    const near = (k - 1) * steps.going
    const far = k * steps.going
    const top = layout.height - k * steps.rise
    const box =
      steps.side === 'front' ? { u0: -half, v0: depth / 2 + near, u1: half, v1: depth / 2 + far }
      : steps.side === 'back' ? { u0: -half, v0: -depth / 2 - far, u1: half, v1: -depth / 2 - near }
      : steps.side === 'left' ? { u0: -width / 2 - far, v0: -half, u1: -width / 2 - near, v1: half }
      : { u0: width / 2 + near, v0: -half, u1: width / 2 + far, v1: half }
    out.push({ box, top })
  }
  return out
}
