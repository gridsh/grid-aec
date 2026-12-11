/**
 * SHT-77: a section's line on a plan, broken where it would run through words. A drafter lifts the
 * pen at a room's name, an area, a wall's tag or a figure and sets it down on the far side, so the
 * words stay readable. Where the line ends its two marks, their arrows and their letters stand
 * where they are; the heavy mark at an end is lifted too where a figure stands on it.
 *
 * Pure: no DOM, no React.
 */
import type { Box } from '@ongrid/floorplan/figures/types'
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'

/** A stretch of the cut line along its own length, from its start, in metres. */
export type Stretch = readonly [number, number]

/**
 * The stretches of the line from `from` to `to` that are drawn: the whole line less the part inside
 * each of `words` grown by `clear` on every side, in metres on the plan. A line that would vanish,
 * wholly under words or shorter than `keep` twice over, is drawn at its two ends, `keep` long each,
 * as the marks of where it runs. Stretches are in order along the line and never touch each other.
 */
export function drawnStretches(from: Vec2, to: Vec2, words: readonly Box[], clear: number, keep: number): Stretch[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length === 0) return [[0, 0]]
  const d = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
  const gaps: [number, number][] = []
  for (const [minX, minY, maxX, maxY] of words) {
    let a = -Infinity
    let b = Infinity
    let inside = true
    for (const [at, dir, min, max] of [[from.x, d.x, minX - clear, maxX + clear], [from.y, d.y, minY - clear, maxY + clear]] as const) {
      if (Math.abs(dir) < tolerance('parallel')) {
        if (at < min || at > max) inside = false
        continue
      }
      const t0 = (min - at) / dir
      const t1 = (max - at) / dir
      a = Math.max(a, Math.min(t0, t1))
      b = Math.min(b, Math.max(t0, t1))
    }
    if (!inside || a >= b) continue
    const start = Math.max(a, 0)
    const end = Math.min(b, length)
    if (start < end) gaps.push([start, end])
  }
  gaps.sort((p, q) => p[0] - q[0])
  const merged: [number, number][] = []
  for (const gap of gaps) {
    const last = merged[merged.length - 1]
    if (last !== undefined && gap[0] <= last[1]) last[1] = Math.max(last[1], gap[1])
    else merged.push([gap[0], gap[1]])
  }
  const out: Stretch[] = []
  let at = 0
  for (const [start, end] of merged) {
    if (start > at) out.push([at, start])
    at = end
  }
  if (length > at) out.push([at, length])
  if (out.length > 0) return out
  return length <= 2 * keep ? [[0, length]] : [[0, keep], [length - keep, length]]
}

/** The parts of `stretches` between `lo` and `hi` along the line. */
export function stretchesWithin(stretches: readonly Stretch[], lo: number, hi: number): Stretch[] {
  return stretches.flatMap(([a, b]) => {
    const start = Math.max(a, lo)
    const end = Math.min(b, hi)
    return start < end ? [[start, end] as const] : []
  })
}
