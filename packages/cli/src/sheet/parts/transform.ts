/**
 * SHT-79: how a part sits on the paper. A part is drawn in paper millimetres from its top left
 * corner, y down: a plan point in metres (y up) goes to the part by one affine map, the six numbers
 * `[a, b, c, d, e, f]` of SVG's `matrix(a b c d e f)`, so that
 *
 *     x_mm = a·x + c·y + e,   y_mm = b·x + d·y + f.
 *
 * A turn is clockwise on the paper, in quarter turns: the frame's long side can be laid across
 * the sheet. Pure: numbers in, numbers out.
 */
import type { Bounds } from '@ongrid/floorplan/geometry'

/** The turns a part is drawn at, in degrees clockwise on the paper. */
export const PART_TURNS = [0, 90, 180, 270] as const
export type PartTurn = (typeof PART_TURNS)[number]

/** Six numbers of an affine map, as SVG's `matrix(a b c d e f)`. */
export type Matrix = readonly [number, number, number, number, number, number]

export interface Point {
  readonly x: number
  readonly y: number
}

/** A coordinate written out: to the micrometre, with no floating noise and no negative zero. */
export const fine = (value: number): number => Math.round(value * 1e6) / 1e6 + 0

/** Millimetres on the paper of a metre on the plan at 1:N. */
export const mmPerMetre = (scale: number): number => 1000 / scale

/** The part's size in millimetres: the frame at the scale, its sides swapped by a quarter turn. */
export function partSize(frame: Bounds, scale: number, turn: PartTurn): { readonly width: number; readonly height: number } {
  const k = mmPerMetre(scale)
  const across = frame.width * k
  const down = frame.height * k
  return turn === 90 || turn === 270 ? { width: fine(down), height: fine(across) } : { width: fine(across), height: fine(down) }
}

/**
 * The map from plan metres (y up) to part millimetres (y down, from the part's top left) of a
 * frame at 1:N turned clockwise on the paper. Unturned, the frame's top left corner (min x, max y)
 * is the part's origin; turned a quarter, its bottom left (min x, min y) is the part's top right.
 */
export function planToPart(frame: Bounds, scale: number, turn: PartTurn): Matrix {
  const k = mmPerMetre(scale)
  const { min, max } = frame
  switch (turn) {
    case 0: return [k, 0, 0, -k, -min.x * k, max.y * k].map(fine) as unknown as Matrix
    case 90: return [0, k, k, 0, -min.y * k, -min.x * k].map(fine) as unknown as Matrix
    case 180: return [-k, 0, 0, k, max.x * k, -min.y * k].map(fine) as unknown as Matrix
    case 270: return [0, -k, -k, 0, max.y * k, max.x * k].map(fine) as unknown as Matrix
  }
}

/** A point through a map. */
export function apply(m: Matrix, p: Point): Point {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }
}

/** A direction through a map, without its move, made a unit again. */
export function applyDirection(m: Matrix, p: Point): Point {
  const x = m[0] * p.x + m[2] * p.y
  const y = m[1] * p.x + m[3] * p.y
  const length = Math.hypot(x, y)
  return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length }
}

/** `first` then `second`: the map that does `first`, then `second` on what it gives. */
export function andThen(first: Matrix, second: Matrix): Matrix {
  const [a, b, c, d, e, f] = first
  const [A, B, C, D, E, F] = second
  return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]
}

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

/** The map from the picture's own frame (plan metres, y down, as the viewer draws) to the part. */
export function screenToPart(planMap: Matrix): Matrix {
  // A picture's point is (x, -y) of the plan's: the plan map with its y column turned over.
  const [a, b, c, d, e, f] = planMap
  return [a, b, -c, -d, e, f]
}

const numbers = (text: string): number[] => (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

/** An SVG `transform` list as one map: translate, scale, rotate (about a point too) and matrix, as `vector.ts` reads them. */
export function transformOf(text: string | undefined): Matrix {
  let m: Matrix = IDENTITY
  if (text === undefined) return m
  for (const [, name, args] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args ?? '')
    let step: Matrix = IDENTITY
    switch (name) {
      case 'translate': step = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]; break
      case 'scale': step = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]; break
      case 'rotate': {
        const r = ((v[0] ?? 0) * Math.PI) / 180
        const cos = Math.cos(r)
        const sin = Math.sin(r)
        const turn: Matrix = [cos, sin, -sin, cos, 0, 0]
        step = v.length >= 3 ? andThen(andThen([1, 0, 0, 1, -v[1]!, -v[2]!], turn), [1, 0, 0, 1, v[1]!, v[2]!]) : turn
        break
      }
      case 'matrix': if (v.length === 6) step = v as unknown as Matrix; break
    }
    // Each transform in the list applies inside the ones before it.
    m = andThen(step, m)
  }
  return m
}

/** The map as SVG writes it. */
export function matrixText(m: Matrix): string {
  return `matrix(${m.map(fine).join(' ')})`
}
