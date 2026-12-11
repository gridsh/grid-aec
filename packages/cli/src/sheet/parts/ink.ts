/**
 * SHT-79: the box round a drawing's ink: every line with half its pen, every filled shape, and
 * every word by the size it is set at, in the drawing's own units after its transforms. White,
 * unpainted and see-through shapes are no ink: they print nothing on white paper. A word's width is
 * the viewer's estimate (`estimateTextWidth`), never the font's, so the box is the same on every
 * machine. Pure: elements in, a box out.
 */
import { estimateTextWidth } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { apply, IDENTITY, andThen, transformOf, type Matrix, type Point } from './transform'

/** A box in the drawing's own units, y down. */
export interface Box {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

interface Paint {
  readonly fill: string
  readonly stroke: string
  readonly strokeWidth: number
  readonly fontSize: number
  readonly anchor: string
  readonly opacity: number
  readonly fillOpacity: number
  readonly strokeOpacity: number
}

const START: Paint = { fill: '#000000', stroke: 'none', strokeWidth: 1, fontSize: 16, anchor: 'start', opacity: 1, fillOpacity: 1, strokeOpacity: 1 }

/** How far a word stands above and below its baseline, as shares of its size. */
const ASCENT = 0.78
const DESCENT = 0.24

const num = (value: unknown, otherwise = 0): number => {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : otherwise
}

const numbers = (text: string): number[] => (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

/** Whether a colour prints on white paper. */
function inked(colour: string): boolean {
  const c = colour.trim().toLowerCase()
  return c !== 'none' && c !== 'transparent' && c !== '#fff' && c !== '#ffffff' && c !== 'white'
}

function paintOf(node: SvgNode, parent: Paint): Paint {
  const a = node.attrs
  const has = (name: string): boolean => a[name] !== undefined
  return {
    fill: has('fill') ? String(a['fill']) : parent.fill,
    stroke: has('stroke') ? String(a['stroke']) : parent.stroke,
    strokeWidth: has('stroke-width') ? num(a['stroke-width'], 1) : parent.strokeWidth,
    fontSize: has('font-size') ? num(a['font-size'], parent.fontSize) : parent.fontSize,
    anchor: has('text-anchor') ? String(a['text-anchor']) : parent.anchor,
    opacity: parent.opacity * num(a['opacity'] ?? 1, 1),
    fillOpacity: has('fill-opacity') ? num(a['fill-opacity'], 1) : parent.fillOpacity,
    strokeOpacity: has('stroke-opacity') ? num(a['stroke-opacity'], 1) : parent.strokeOpacity,
  }
}

/** The points of an SVG path's outline, curves and arcs sampled finely enough for a box. */
export function pathPoints(d: string): Point[] {
  const out: Point[] = []
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  let i = 0
  let command = ''
  let at: Point = { x: 0, y: 0 }
  let start: Point = { x: 0, y: 0 }
  const next = (): number => Number(tokens[i++])
  const isNumber = (): boolean => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]!)
  const sample = (f: (t: number) => Point): void => {
    for (let s = 1; s <= 16; s++) out.push(f(s / 16))
  }
  while (i < tokens.length) {
    if (!isNumber()) command = tokens[i++]!
    const rel = command === command.toLowerCase()
    const base = rel ? at : { x: 0, y: 0 }
    switch (command.toLowerCase()) {
      case 'm': {
        at = { x: base.x + next(), y: base.y + next() }
        start = at
        out.push(at)
        command = rel ? 'l' : 'L'
        break
      }
      case 'l': at = { x: base.x + next(), y: base.y + next() }; out.push(at); break
      case 'h': at = { x: (rel ? at.x : 0) + next(), y: at.y }; out.push(at); break
      case 'v': at = { x: at.x, y: (rel ? at.y : 0) + next() }; out.push(at); break
      case 'c': {
        const p0 = at
        const p1 = { x: base.x + next(), y: base.y + next() }
        const p2 = { x: base.x + next(), y: base.y + next() }
        const p3 = { x: base.x + next(), y: base.y + next() }
        sample((t) => {
          const u = 1 - t
          return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y }
        })
        at = p3
        break
      }
      case 's':
      case 'q': {
        const p0 = at
        const p1 = { x: base.x + next(), y: base.y + next() }
        const p2 = { x: base.x + next(), y: base.y + next() }
        sample((t) => {
          const u = 1 - t
          return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y }
        })
        at = p2
        break
      }
      case 't': at = { x: base.x + next(), y: base.y + next() }; out.push(at); break
      case 'a': {
        const rx = Math.abs(next())
        const ry = Math.abs(next())
        const rotation = (next() * Math.PI) / 180
        const large = next() !== 0
        const sweep = next() !== 0
        const to = { x: base.x + next(), y: base.y + next() }
        out.push(...arcPoints(at, to, rx, ry, rotation, large, sweep))
        at = to
        break
      }
      case 'z': at = start; out.push(at); break
      default: i++
    }
  }
  return out
}

/** An elliptical arc from `from` to `to`, sampled, as SVG's endpoint form gives it. */
function arcPoints(from: Point, to: Point, rx: number, ry: number, phi: number, large: boolean, sweep: boolean): Point[] {
  if (rx === 0 || ry === 0) return [to]
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (from.x - to.x) / 2
  const dy = (from.y - to.y) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  const k = grow > 1 ? Math.sqrt(grow) : 1
  const a = rx * k
  const b = ry * k
  const square = Math.max(0, (a * a * b * b - a * a * y1 * y1 - b * b * x1 * x1) / (a * a * y1 * y1 + b * b * x1 * x1))
  const sign = large === sweep ? -1 : 1
  const cx1 = sign * Math.sqrt(square) * ((a * y1) / b)
  const cy1 = sign * Math.sqrt(square) * (-(b * x1) / a)
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const t0 = angle(1, 0, (x1 - cx1) / a, (y1 - cy1) / b)
  let span = angle((x1 - cx1) / a, (y1 - cy1) / b, (-x1 - cx1) / a, (-y1 - cy1) / b)
  if (!sweep && span > 0) span -= 2 * Math.PI
  if (sweep && span < 0) span += 2 * Math.PI
  const points: Point[] = []
  for (let s = 1; s <= 24; s++) {
    const t = t0 + (span * s) / 24
    points.push({ x: cx + a * Math.cos(t) * cos - b * Math.sin(t) * sin, y: cy + a * Math.cos(t) * sin + b * Math.sin(t) * cos })
  }
  return points
}

/** How much a map stretches a length, on average over its two axes. */
const stretch = (m: Matrix): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))

class Collect {
  minX = Infinity
  minY = Infinity
  maxX = -Infinity
  maxY = -Infinity

  add(p: Point, reach = 0): void {
    this.minX = Math.min(this.minX, p.x - reach)
    this.minY = Math.min(this.minY, p.y - reach)
    this.maxX = Math.max(this.maxX, p.x + reach)
    this.maxY = Math.max(this.maxY, p.y + reach)
  }

  box(): Box | null {
    return Number.isFinite(this.minX) ? { minX: this.minX, minY: this.minY, maxX: this.maxX, maxY: this.maxY } : null
  }
}

function shapePoints(node: SvgNode): { points: Point[]; closed: boolean } {
  const a = node.attrs
  switch (node.tag) {
    case 'path': return { points: pathPoints(String(a['d'] ?? '')), closed: true }
    case 'line': return { points: [{ x: num(a['x1']), y: num(a['y1']) }, { x: num(a['x2']), y: num(a['y2']) }], closed: false }
    case 'rect': {
      const x = num(a['x'])
      const y = num(a['y'])
      const w = num(a['width'])
      const h = num(a['height'])
      return { points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], closed: true }
    }
    case 'circle': {
      const cx = num(a['cx'])
      const cy = num(a['cy'])
      const r = num(a['r'])
      return { points: Array.from({ length: 32 }, (_, i) => ({ x: cx + r * Math.cos((i * Math.PI) / 16), y: cy + r * Math.sin((i * Math.PI) / 16) })), closed: true }
    }
    case 'polygon':
    case 'polyline': {
      const v = numbers(String(a['points'] ?? ''))
      const points: Point[] = []
      for (let i = 0; i + 1 < v.length; i += 2) points.push({ x: v[i]!, y: v[i + 1]! })
      return { points, closed: node.tag === 'polygon' }
    }
    default: return { points: [], closed: false }
  }
}

function walk(node: SvgChild, m: Matrix, parent: Paint, into: Collect): void {
  if (typeof node === 'string') return
  const paint = paintOf(node, parent)
  if (paint.opacity <= 0) return
  const here = andThen(transformOf(node.attrs['transform'] === undefined ? undefined : String(node.attrs['transform'])), m)
  if (node.tag === 'text') {
    const words = node.children.filter((child): child is string => typeof child === 'string').join('')
    if (words.length === 0 || !inked(paint.fill) || paint.fillOpacity <= 0 || paint.fontSize <= 0) return
    const x = num(node.attrs['x'])
    const y = num(node.attrs['y']) + num(node.attrs['dy'])
    const width = estimateTextWidth(words, paint.fontSize)
    const left = paint.anchor === 'middle' ? x - width / 2 : paint.anchor === 'end' ? x - width : x
    for (const corner of [{ x: left, y: y - ASCENT * paint.fontSize }, { x: left + width, y: y - ASCENT * paint.fontSize }, { x: left + width, y: y + DESCENT * paint.fontSize }, { x: left, y: y + DESCENT * paint.fontSize }]) into.add(apply(here, corner))
    return
  }
  const { points, closed } = shapePoints(node)
  if (points.length > 0) {
    const stroked = inked(paint.stroke) && paint.strokeOpacity > 0 && paint.strokeWidth > 0
    const filled = closed && inked(paint.fill) && paint.fillOpacity > 0
    if (stroked || filled) {
      const reach = stroked ? (paint.strokeWidth * stretch(here)) / 2 : 0
      for (const p of points) into.add(apply(here, p), reach)
    }
  }
  for (const child of node.children) walk(child, here, paint, into)
}

/** The box round the ink of the elements, after the map given (none by default); null when they print nothing. */
export function inkBox(nodes: readonly SvgChild[], m: Matrix = IDENTITY): Box | null {
  const into = new Collect()
  for (const node of nodes) walk(node, m, START, into)
  return into.box()
}
