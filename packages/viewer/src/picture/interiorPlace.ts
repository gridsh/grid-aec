/**
 * SHT-78: where a room's interior elevation mark stands. A drafter draws the mark as a symbol of
 * one size on the paper, whatever the scale, and sets it in its room where nothing else is
 * written or drawn: off the room's name, its area and level, the tags, the door swings, the
 * dimension lines and the walls. The mark is tried at the point under the room's label first,
 * then at the room's other points, nearest first, and stands at the first where all of it is
 * inside the room and clear of every line and word drawn so far. A room with no such point keeps
 * the mark's middle inside it where it covers least: fewest words over something, then wholly
 * inside, then fewest lines, then nearest the point under the label. The arrows point at their
 * walls wherever the mark stands.
 *
 * What is drawn is read from the picture's own elements (`sceneInk`): every stroke and edge as a
 * straight piece, an arc as short pieces along it, and every word's box as the plan's other
 * marks read them (`wordBoxes`), all in plan metres, y up.
 *
 * Pure: no DOM, no React.
 */
import type { Box as FigureBox } from '@ongrid/floorplan/figures/types'
import { pointInPolygon, rectInsidePolygon, type Holes, type Vec2 } from '@ongrid/floorplan/geometry'
import { overlaps, segmentCrossesBox, type Box } from '../canvas2d/labelPlacement'
import { after, IDENTITY, numberOf, transformOf, wordBoxes, type Affine } from './modelLines'
import type { SvgChild } from './svgNode'

/** A straight piece of ink, in plan metres, y up, and half its pen's width when it has one. */
export type Piece = readonly [Vec2, Vec2] | readonly [Vec2, Vec2, number]

/** What a picture has drawn: its lines and edges as straight pieces and its words as boxes, in plan metres, y up. */
export interface SceneInk {
  readonly pieces: readonly Piece[]
  readonly words: readonly Box[]
}

/** A mark's footprint at a point: the boxes of its view numbers, and of its disc and arrows. */
export interface MarkFootprint {
  readonly numbers: readonly Box[]
  readonly body: readonly Box[]
}

/** The room a mark stands in. */
export interface MarkRoom {
  readonly polygon: readonly Vec2[]
  readonly holes?: Holes
}

/** Where a mark stands, and whether it is clear there of every line and word. */
export interface MarkPlace {
  readonly at: Vec2
  readonly clear: boolean
}

/** Parts that fill an area rather than draw a line, and the screen's own highlights: not ink a mark keeps off. */
const NOT_INK = new Set(['room', 'flat', 'shadow', 'picked', 'pulse'])
/** Elements that draw nothing where they stand. */
const NOT_DRAWN = new Set(['defs', 'pattern', 'clipPath', 'mask', 'marker', 'title', 'desc'])
/** How many straight pieces an arc or a curve is drawn as. */
const ARC_PIECES = 8

const toBox = ([minX, minY, maxX, maxY]: FigureBox): Box => ({ minX, minY, maxX, maxY })

/** A point of an element's own frame on the plan: through the map, then y turned up. */
const onPlan = (m: Affine, x: number, y: number): Vec2 => ({ x: m[0] * x + m[2] * y + m[4], y: -(m[1] * x + m[3] * y + m[5]) })

/**
 * What the picture's elements draw (`nodes`, in the picture's frame, y down), as straight pieces
 * and word boxes in plan metres, y up: every path, line, polyline, polygon, rect and circle, through
 * the transforms of the groups it stands in, and every text. A room's or a unit's fill and the
 * screen's highlights are left out: a mark stands on a room's floor.
 */
export function sceneInk(nodes: readonly SvgChild[]): SceneInk {
  const pieces: Piece[] = []
  const walk = (list: readonly SvgChild[], map: Affine, pen: number): void => {
    for (const node of list) {
      if (typeof node === 'string' || NOT_DRAWN.has(node.tag)) continue
      if (NOT_INK.has(String(node.attrs['data-part'] ?? ''))) continue
      const m = node.attrs['transform'] === undefined ? map : after(map, transformOf(String(node.attrs['transform'])))
      const a = node.attrs
      // The pen's width, in the element's own units as a group passes it down, then on the plan.
      const width = a['stroke'] === 'none' ? 0 : numberOf(a['stroke-width'], pen)
      const half = (width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))) / 2
      const ring = (points: readonly (readonly [number, number])[], closed: boolean): void => {
        const piece = (p: readonly [number, number], q: readonly [number, number]): void => {
          pieces.push([onPlan(m, p[0], p[1]), onPlan(m, q[0], q[1]), half])
        }
        for (let i = 1; i < points.length; i++) piece(points[i - 1]!, points[i]!)
        if (closed && points.length > 2) piece(points[points.length - 1]!, points[0]!)
      }
      if (node.tag === 'path') for (const run of pathRuns(String(a['d'] ?? ''))) ring(run, false)
      else if (node.tag === 'line') ring([[numberOf(a['x1'], 0), numberOf(a['y1'], 0)], [numberOf(a['x2'], 0), numberOf(a['y2'], 0)]], false)
      else if (node.tag === 'polyline' || node.tag === 'polygon') {
        const v = String(a['points'] ?? '').split(/[\s,]+/).filter((s) => s !== '').map(Number)
        const points: [number, number][] = []
        for (let i = 0; i + 1 < v.length; i += 2) points.push([v[i]!, v[i + 1]!])
        ring(points, node.tag === 'polygon')
      } else if (node.tag === 'rect') {
        const [x, y, w, h] = [numberOf(a['x'], 0), numberOf(a['y'], 0), numberOf(a['width'], 0), numberOf(a['height'], 0)]
        ring([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true)
      } else if (node.tag === 'circle' || node.tag === 'ellipse') {
        const [cx, cy] = [numberOf(a['cx'], 0), numberOf(a['cy'], 0)]
        const rx = numberOf(a['r'] ?? a['rx'], 0)
        const ry = numberOf(a['r'] ?? a['ry'], 0)
        const points: [number, number][] = []
        for (let i = 0; i < 2 * ARC_PIECES; i++) points.push([cx + rx * Math.cos((i * Math.PI) / ARC_PIECES), cy + ry * Math.sin((i * Math.PI) / ARC_PIECES)])
        ring(points, true)
      }
      if (node.tag !== 'text') walk(node.children, m, width)
    }
  }
  walk(nodes, IDENTITY, 0)
  return { pieces, words: wordBoxes(nodes).map(toBox) }
}

/** The runs of points a path's `d` draws, in its own frame: lines as they are, arcs and curves as short straight pieces. */
export function pathRuns(d: string): [number, number][][] {
  const tokens = d.match(/[MmLlHhVvZzAaCcQqSsTt]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
  const runs: [number, number][][] = []
  let run: [number, number][] = []
  let at: [number, number] = [0, 0]
  let start: [number, number] = [0, 0]
  let command = ''
  let i = 0
  const num = (): number => Number(tokens[i++])
  const isNumber = (): boolean => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)
  const close = (): void => {
    if (run.length > 1) runs.push(run)
    run = []
  }
  while (i < tokens.length) {
    if (!isNumber()) command = tokens[i++]!
    const rel = command === command.toLowerCase()
    const base: [number, number] = rel ? at : [0, 0]
    switch (command.toUpperCase()) {
      case 'M': {
        close()
        at = [base[0] + num(), base[1] + num()]
        start = at
        run = [at]
        // Further pairs after a move are lines.
        command = rel ? 'l' : 'L'
        break
      }
      case 'L': at = [base[0] + num(), base[1] + num()]; run.push(at); break
      case 'H': at = [(rel ? at[0] : 0) + num(), at[1]]; run.push(at); break
      case 'V': at = [at[0], (rel ? at[1] : 0) + num()]; run.push(at); break
      case 'Z': {
        run.push(start)
        close()
        at = start
        run = [at]
        break
      }
      case 'A': {
        const [rx, ry, turn, large, sweep] = [num(), num(), num(), num(), num()]
        const to: [number, number] = [base[0] + num(), base[1] + num()]
        run.push(...arcPoints(at, to, rx, ry, turn, large !== 0, sweep !== 0))
        at = to
        break
      }
      case 'C': case 'S': case 'Q': case 'T': {
        // A curve stays within its control points: drawn through them, as pieces round its hull.
        const count = { C: 3, S: 2, Q: 2, T: 1 }[command.toUpperCase() as 'C' | 'S' | 'Q' | 'T']
        for (let k = 0; k < count; k++) {
          at = [base[0] + num(), base[1] + num()]
          run.push(at)
        }
        break
      }
      default:
        i++
    }
    if (tokens.length > 0 && i > tokens.length) break
  }
  close()
  return runs.map((points) => points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))).filter((points) => points.length > 1)
}

/** An SVG arc from `from` to `to` as points along it (SVG's endpoint form, its appendix F.6.5), `to` last. */
function arcPoints(from: readonly [number, number], to: [number, number], rx0: number, ry0: number, turnDegrees: number, large: boolean, sweep: boolean): [number, number][] {
  let rx = Math.abs(rx0)
  let ry = Math.abs(ry0)
  if (rx === 0 || ry === 0 || (from[0] === to[0] && from[1] === to[1])) return [to]
  const phi = (turnDegrees * Math.PI) / 180
  const [c, s] = [Math.cos(phi), Math.sin(phi)]
  const dx = (from[0] - to[0]) / 2
  const dy = (from[1] - to[1]) / 2
  const x1 = c * dx + s * dy
  const y1 = -s * dx + c * dy
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (grow > 1) {
    rx *= Math.sqrt(grow)
    ry *= Math.sqrt(grow)
  }
  const top = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const root = Math.sqrt(Math.max(0, top / (rx * rx * y1 * y1 + ry * ry * x1 * x1))) * (large === sweep ? -1 : 1)
  const cx1 = (root * rx * y1) / ry
  const cy1 = (-root * ry * x1) / rx
  const cx = c * cx1 - s * cy1 + (from[0] + to[0]) / 2
  const cy = s * cx1 + c * cy1 + (from[1] + to[1]) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const theta = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  if (sweep && delta < 0) delta += 2 * Math.PI
  const points: [number, number][] = []
  for (let k = 1; k <= ARC_PIECES; k++) {
    const t = theta + (delta * k) / ARC_PIECES
    const [ex, ey] = [rx * Math.cos(t), ry * Math.sin(t)]
    points.push(k === ARC_PIECES ? to : [c * ex - s * ey + cx, s * ex + c * ey + cy])
  }
  return points
}

const grown = (box: Box, by: number): Box => ({ minX: box.minX - by, minY: box.minY - by, maxX: box.maxX + by, maxY: box.maxY + by })
const moved = (box: Box, by: Vec2): Box => ({ minX: box.minX + by.x, minY: box.minY + by.y, maxX: box.maxX + by.x, maxY: box.maxY + by.y })
const boxOfAll = (boxes: readonly Box[]): Box => ({
  minX: Math.min(...boxes.map((b) => b.minX)),
  minY: Math.min(...boxes.map((b) => b.minY)),
  maxX: Math.max(...boxes.map((b) => b.maxX)),
  maxY: Math.max(...boxes.map((b) => b.maxY)),
})
const pieceBox = ([a, b]: Piece): Box => ({ minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) })

/** The most points of a room a mark is tried at. */
const MOST_TRIES = 6000

/** How far a mark keeps off what is drawn, in plan metres: off a word's estimated box, and off a line's ink. */
export interface MarkClearance {
  readonly words: number
  readonly lines: number
}

/**
 * Where a room's mark stands: `preferred` when all of it (`footprint`, at the origin, in plan
 * metres) is inside the room and clear of `ink`; else the clear point of the room nearest it,
 * tried every `step` metres or coarser in a large room; else the point of the room where fewest
 * words stand over something, then where it is wholly inside the room, then where it covers
 * fewest lines, then the nearest. The same input gives the same point.
 */
export function placeMark(preferred: Vec2, footprint: MarkFootprint, room: MarkRoom, ink: SceneInk, step: number, clearance: MarkClearance): MarkPlace {
  const holes = room.holes ?? []
  const all = [...footprint.numbers, ...footprint.body]
  const reach = boxOfAll(all)
  const xs = room.polygon.map((p) => p.x)
  const ys = room.polygon.map((p) => p.y)
  const extent = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
  // Only what could meet the mark anywhere in the room is read.
  const near = grown({ minX: extent.minX + reach.minX, minY: extent.minY + reach.minY, maxX: extent.maxX + reach.maxX, maxY: extent.maxY + reach.maxY }, Math.max(clearance.words, clearance.lines))
  const pieces = ink.pieces.filter((piece) => overlaps(grown(pieceBox(piece), (piece[2] ?? 0) + clearance.lines), near))
  const words = ink.words.filter((word) => overlaps(word, near))
  // A piece meets a box when its middle line meets the box grown by half its pen and the clearance.
  const onLine = (box: Box): number => pieces.filter((piece) => segmentCrossesBox(piece[0], piece[1], grown(box, (piece[2] ?? 0) + clearance.lines))).length
  const onWord = (box: Box): number => words.filter((word) => overlaps(word, grown(box, clearance.words))).length
  const cell = Math.max(step, Math.sqrt(((extent.maxX - extent.minX) * (extent.maxY - extent.minY)) / MOST_TRIES))

  const inside = (at: Vec2): boolean => all.every((box) => rectInsidePolygon(moved(box, at), room.polygon, holes))
  const clearAt = (at: Vec2): boolean => all.every((box) => onWord(moved(box, at)) === 0 && onLine(moved(box, at)) === 0)

  if (pointInPolygon(preferred, room.polygon, holes) && inside(preferred) && clearAt(preferred)) return { at: preferred, clear: true }

  // The room's points on a grid through the preferred point, nearest first; ties go by y, then x, for the same answer every time.
  const tries: Vec2[] = []
  const i0 = Math.floor((extent.minX - preferred.x) / cell)
  const i1 = Math.ceil((extent.maxX - preferred.x) / cell)
  const j0 = Math.floor((extent.minY - preferred.y) / cell)
  const j1 = Math.ceil((extent.maxY - preferred.y) / cell)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const at = { x: preferred.x + i * cell, y: preferred.y + j * cell }
      if (pointInPolygon(at, room.polygon, holes)) tries.push(at)
    }
  }
  const distance = (at: Vec2): number => Math.hypot(at.x - preferred.x, at.y - preferred.y)
  tries.sort((p, q) => distance(p) - distance(q) || q.y - p.y || p.x - q.x)
  for (const at of tries) if (inside(at) && clearAt(at)) return { at, clear: true }

  // No clear point: each of its numbers on a line or a word is a word over something, and so is
  // each word its disc or an arrow covers.
  let best: { at: Vec2; cost: readonly number[] } | null = null
  for (const at of tries) {
    const numbers = footprint.numbers.map((box) => moved(box, at))
    const body = footprint.body.map((box) => moved(box, at))
    const cost = [
      numbers.filter((box) => onLine(box) + onWord(box) > 0).length + words.filter((word) => body.some((box) => overlaps(word, grown(box, clearance.words)))).length,
      inside(at) ? 0 : 1,
      [...numbers, ...body].reduce((sum, box) => sum + onLine(box), 0),
    ]
    if (best === null || lessThan(cost, best.cost)) best = { at, cost }
  }
  return { at: best?.at ?? preferred, clear: false }
}

/** Whether one list of costs comes before another, the first that differs deciding. */
function lessThan(a: readonly number[], b: readonly number[]): boolean {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k]! < b[k]!
  return false
}
