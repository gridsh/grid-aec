/**
 * QAR-24: what a built sheet prints, read back from its elements the way the PDF draws them
 * (`vector.ts`): each text with its ink box on the paper and its height, each line, each shape
 * filled in ink, and each white shape that covers what was drawn under it, in paper millimetres
 * and in the order they are drawn. `grid ci` holds the construction set's sheets to it: no text
 * over a line or another text, none too small to read.
 *
 * It reads what is drawn and changes nothing. A text's box is its ink, as the sheet's own face
 * sets it (`InkMeasure`): from the top of its tallest letter to the foot of its lowest, not the
 * whole line's height, so two lines of a table, set one under the other, never touch.
 *
 * Pure but for the measure, which the caller gives: no file, no canvas here.
 */
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { VECTOR_TAGS } from '../vector'
import { SET_PAPER } from './look'

export interface Point { readonly x: number; readonly y: number }

/** The paper's part a drawing is clipped to, as a box on the paper; null where nothing clips. */
export interface Clip { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }

/** A text's ink, at size 1 in the size's own units, from the point it is set at with its start on it. */
export interface Ink {
  /** How far the text runs on from its start: where the next text would begin. */
  readonly width: number
  /** How far its ink reaches left of its start, right of it, above its foot line and below it. */
  readonly left: number
  readonly right: number
  readonly ascent: number
  readonly descent: number
}

/** Measures a text's ink in the sheet's sans face, at size 1, semibold when `bold`. */
export type InkMeasure = (text: string, bold: boolean) => Ink

/** The marks a text prints for a part of the plan: a door's, a window's, a room's or a wall's tag. */
export interface PrintedTag {
  readonly of: string
  /** The part's id, for the code that reads it: it never prints. */
  readonly id: string
}

export interface PrintedText {
  readonly text: string
  /**
   * Its ink box on the paper: four corners in order round it, from the foot of its start. A
   * text turned with its drawing has a turned box.
   */
  readonly box: readonly [Point, Point, Point, Point]
  /** Its height as printed: its size on the paper, in millimetres. */
  readonly height: number
  readonly order: number
  /** The `data-part` of the text and of the groups round it, the innermost first. */
  readonly parts: readonly string[]
  /** The part of the plan it is a tag of, when it is one. */
  readonly tag?: PrintedTag
  readonly clip: Clip | null
}

export interface PrintedLine {
  readonly a: Point
  readonly b: Point
  /** The pen's width on the paper, in millimetres. */
  readonly width: number
  readonly order: number
  readonly parts: readonly string[]
  /** The tag it draws a part of (its box), when it is one. */
  readonly tag?: PrintedTag
  readonly clip: Clip | null
}

/** A shape filled with paint: in ink, it is drawing a text must keep off; in white, it covers what was drawn under it. */
export interface PrintedShape {
  readonly points: readonly Point[]
  readonly order: number
  readonly parts: readonly string[]
  readonly tag?: PrintedTag
  readonly clip: Clip | null
}

export interface PrintedPage {
  readonly texts: readonly PrintedText[]
  readonly lines: readonly PrintedLine[]
  /** The shapes filled in ink (black or the grey). */
  readonly fills: readonly PrintedShape[]
  /** The shapes filled in white, each covering what was drawn before it. */
  readonly covers: readonly PrintedShape[]
}

type Matrix = readonly [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

const at = (m: Matrix, x: number, y: number): Point => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] })

/** How much a matrix scales a length, whichever way it runs (its area's square root). */
const scaleOf = (m: Matrix): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))

const num = (value: unknown, otherwise = 0): number => {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : otherwise
}

const numbers = (text: string): number[] => (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

/** An SVG `transform` list as one matrix, as `vector.ts` applies it. */
function transformOf(text: string): Matrix {
  let m = IDENTITY
  for (const [, name, args] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args ?? '')
    switch (name) {
      case 'translate': m = times(m, [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]); break
      case 'scale': m = times(m, [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]); break
      case 'rotate': {
        const angle = ((v[0] ?? 0) * Math.PI) / 180
        const turn: Matrix = [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]
        m = v.length >= 3 ? times(times(times(m, [1, 0, 0, 1, v[1]!, v[2]!]), turn), [1, 0, 0, 1, -v[1]!, -v[2]!]) : times(m, turn)
        break
      }
      case 'matrix': if (v.length === 6) m = times(m, v as unknown as Matrix); break
    }
  }
  return m
}

interface Style {
  readonly fill: string
  readonly stroke: string
  readonly strokeWidth: number
  readonly fontSize: number
  readonly bold: boolean
  readonly anchor: 'start' | 'middle' | 'end'
}

const INITIAL: Style = { fill: '#000000', stroke: 'none', strokeWidth: 1, fontSize: 16, bold: false, anchor: 'start' }

function styleOf(node: SvgNode, parent: Style): Style {
  const a = node.attrs
  const has = (name: string): boolean => a[name] !== undefined
  const text = (name: string): string => String(a[name])
  const weight = has('font-weight') ? text('font-weight') : null
  const anchor = has('text-anchor') ? text('text-anchor') : parent.anchor
  return {
    fill: has('fill') ? text('fill') : parent.fill,
    stroke: has('stroke') ? text('stroke') : parent.stroke,
    strokeWidth: has('stroke-width') ? num(a['stroke-width'], 1) : parent.strokeWidth,
    fontSize: has('font-size') ? num(a['font-size'], parent.fontSize) : parent.fontSize,
    bold: weight === null ? parent.bold : weight === 'bold' || num(weight) >= 600,
    anchor: anchor === 'middle' || anchor === 'end' ? anchor : 'start',
  }
}

const isPaper = (colour: string): boolean => colour.trim().toLowerCase() === SET_PAPER || colour.trim().toLowerCase() === 'white'
const painted = (colour: string): boolean => colour.trim() !== '' && colour.trim().toLowerCase() !== 'none' && colour.trim().toLowerCase() !== 'transparent'

/** The subpaths of an SVG path, each as its points in the path's own units, curves and arcs in short straight pieces. */
export function pathPoints(d: string): { points: Point[]; closed: boolean }[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
  const out: { points: Point[]; closed: boolean }[] = []
  let current: { points: Point[]; closed: boolean } | null = null
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let command = ''
  let i = 0
  // The last control point, for a smooth curve's reflection.
  let control: Point | null = null
  let quad: Point | null = null
  const read = (): number => Number(tokens[i++])
  const hasNumber = (): boolean => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]!)
  const lineTo = (nx: number, ny: number): void => {
    if (current === null) {
      current = { points: [{ x, y }], closed: false }
      out.push(current)
    }
    current.points.push({ x: nx, y: ny })
    x = nx
    y = ny
  }
  const curve = (p1: Point, p2: Point, end: Point): void => {
    const from = { x, y }
    for (let k = 1; k <= 8; k++) {
      const t = k / 8
      const u = 1 - t
      lineTo(u * u * u * from.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * end.x, u * u * u * from.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * end.y)
    }
  }
  const arc = (rx: number, ry: number, turn: number, large: boolean, sweep: boolean, ex: number, ey: number): void => {
    const sx = x
    const sy = y
    if (rx === 0 || ry === 0 || (sx === ex && sy === ey)) return lineTo(ex, ey)
    // The arc's centre from its two ends, as the SVG specification's notes on arcs work it out.
    const phi = (turn * Math.PI) / 180
    const cos = Math.cos(phi)
    const sin = Math.sin(phi)
    const dx = (sx - ex) / 2
    const dy = (sy - ey) / 2
    const x1 = cos * dx + sin * dy
    const y1 = -sin * dx + cos * dy
    let a = Math.abs(rx)
    let b = Math.abs(ry)
    const grow = (x1 * x1) / (a * a) + (y1 * y1) / (b * b)
    if (grow > 1) {
      a *= Math.sqrt(grow)
      b *= Math.sqrt(grow)
    }
    const top = a * a * b * b - a * a * y1 * y1 - b * b * x1 * x1
    const root = Math.sqrt(Math.max(0, top / (a * a * y1 * y1 + b * b * x1 * x1))) * (large === sweep ? -1 : 1)
    const cx1 = (root * a * y1) / b
    const cy1 = (-root * b * x1) / a
    const cx = cos * cx1 - sin * cy1 + (sx + ex) / 2
    const cy = sin * cx1 + cos * cy1 + (sy + ey) / 2
    const angle = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    const start = angle(1, 0, (x1 - cx1) / a, (y1 - cy1) / b)
    let swept = angle((x1 - cx1) / a, (y1 - cy1) / b, (-x1 - cx1) / a, (-y1 - cy1) / b)
    if (!sweep && swept > 0) swept -= 2 * Math.PI
    if (sweep && swept < 0) swept += 2 * Math.PI
    const steps = Math.max(2, Math.ceil(Math.abs(swept) / (Math.PI / 12)))
    for (let k = 1; k <= steps; k++) {
      const t = start + (swept * k) / steps
      const ux = a * Math.cos(t)
      const uy = b * Math.sin(t)
      lineTo(k === steps ? ex : cos * ux - sin * uy + cx, k === steps ? ey : sin * ux + cos * uy + cy)
    }
  }
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i]!)) command = tokens[i++]!
    else if (command === '') {
      i++
      continue
    }
    const relative = command === command.toLowerCase()
    const ox = relative ? x : 0
    const oy = relative ? y : 0
    switch (command.toUpperCase()) {
      case 'M': {
        if (!hasNumber()) break
        const nx = read() + ox
        const ny = read() + oy
        current = { points: [{ x: nx, y: ny }], closed: false }
        out.push(current)
        x = startX = nx
        y = startY = ny
        // Pairs after a move are lines.
        command = relative ? 'l' : 'L'
        control = quad = null
        continue
      }
      case 'L': if (hasNumber()) lineTo(read() + ox, read() + oy); control = quad = null; break
      case 'H': if (hasNumber()) lineTo(read() + ox, y); control = quad = null; break
      case 'V': if (hasNumber()) lineTo(x, read() + oy); control = quad = null; break
      case 'C': {
        if (!hasNumber()) break
        const p1 = { x: read() + ox, y: read() + oy }
        const p2 = { x: read() + ox, y: read() + oy }
        const end = { x: read() + ox, y: read() + oy }
        curve(p1, p2, end)
        control = p2
        quad = null
        break
      }
      case 'S': {
        if (!hasNumber()) break
        const p1: Point = control === null ? { x, y } : { x: 2 * x - control.x, y: 2 * y - control.y }
        const p2 = { x: read() + ox, y: read() + oy }
        const end = { x: read() + ox, y: read() + oy }
        curve(p1, p2, end)
        control = p2
        quad = null
        break
      }
      case 'Q': {
        if (!hasNumber()) break
        const q = { x: read() + ox, y: read() + oy }
        const end = { x: read() + ox, y: read() + oy }
        curve({ x: x + (2 / 3) * (q.x - x), y: y + (2 / 3) * (q.y - y) }, { x: end.x + (2 / 3) * (q.x - end.x), y: end.y + (2 / 3) * (q.y - end.y) }, end)
        quad = q
        control = null
        break
      }
      case 'T': {
        if (!hasNumber()) break
        const q: Point = quad === null ? { x, y } : { x: 2 * x - quad.x, y: 2 * y - quad.y }
        const end = { x: read() + ox, y: read() + oy }
        curve({ x: x + (2 / 3) * (q.x - x), y: y + (2 / 3) * (q.y - y) }, { x: end.x + (2 / 3) * (q.x - end.x), y: end.y + (2 / 3) * (q.y - end.y) }, end)
        quad = q
        control = null
        break
      }
      case 'A': {
        if (!hasNumber()) break
        const rx = read()
        const ry = read()
        const turn = read()
        const large = read() !== 0
        const sweep = read() !== 0
        arc(rx, ry, turn, large, sweep, read() + ox, read() + oy)
        control = quad = null
        break
      }
      case 'Z': {
        if (current !== null) {
          current.closed = true
          current = null
        }
        x = startX
        y = startY
        control = quad = null
        continue
      }
      default:
        // A command Grid does not write: its numbers are passed over.
        while (hasNumber()) i++
        continue
    }
  }
  return out.filter((path) => path.points.length > 0)
}

/** The points of a `points` attribute. */
function pointList(text: string): Point[] {
  const v = numbers(text)
  const out: Point[] = []
  for (let i = 0; i + 1 < v.length; i += 2) out.push({ x: v[i]!, y: v[i + 1]! })
  return out
}

/** The outline of a shape element in its own units: each subpath, closed or open. */
function outlineOf(node: SvgNode): { points: Point[]; closed: boolean }[] {
  const a = node.attrs
  switch (node.tag) {
    case 'path': return pathPoints(String(a['d'] ?? ''))
    case 'line': return [{ points: [{ x: num(a['x1']), y: num(a['y1']) }, { x: num(a['x2']), y: num(a['y2']) }], closed: false }]
    case 'rect': {
      const x = num(a['x'])
      const y = num(a['y'])
      const w = num(a['width'])
      const h = num(a['height'])
      if (!(w > 0 && h > 0)) return []
      return [{ points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], closed: true }]
    }
    case 'circle': {
      const r = num(a['r'])
      if (!(r > 0)) return []
      const cx = num(a['cx'])
      const cy = num(a['cy'])
      return [{ points: Array.from({ length: 32 }, (_, k) => ({ x: cx + r * Math.cos((k * Math.PI) / 16), y: cy + r * Math.sin((k * Math.PI) / 16) })), closed: true }]
    }
    case 'polygon': return [{ points: pointList(String(a['points'] ?? '')), closed: true }]
    case 'polyline': return [{ points: pointList(String(a['points'] ?? '')), closed: false }]
    default: return []
  }
}

const clipped = (outer: Clip | null, inner: Clip): Clip =>
  outer === null ? inner : { minX: Math.max(outer.minX, inner.minX), minY: Math.max(outer.minY, inner.minY), maxX: Math.min(outer.maxX, inner.maxX), maxY: Math.min(outer.maxY, inner.maxY) }

/** The tag a text prints, from the group round it that says it is one. */
function tagOf(chain: readonly SvgNode[]): PrintedTag | undefined {
  for (let k = chain.length - 1; k >= 0; k--) {
    const a = chain[k]!.attrs
    if (a['data-part'] === 'schedule-mark' && a['data-of'] !== undefined) return { of: String(a['data-of']), id: String(a['data-id'] ?? '') }
    // SHT-91: a wall's tag by the wall it names.
    if (a['data-part'] === 'wall-tag') return { of: 'wall', id: String(a['data-wall'] ?? a['data-tag'] ?? '') }
  }
  return undefined
}

/**
 * What a page prints, read from its elements as `drawVector` draws them: the same tags, the same
 * styles inherited from a group, the same transforms, and a nested drawing's box clipping it.
 */
export function printedPage(nodes: readonly SvgChild[], measure: InkMeasure): PrintedPage {
  const texts: PrintedText[] = []
  const lines: PrintedLine[] = []
  const fills: PrintedShape[] = []
  const covers: PrintedShape[] = []
  let order = 0
  const partsOf = (chain: readonly SvgNode[]): string[] =>
    chain.flatMap((node) => (node.attrs['data-part'] === undefined ? [] : [String(node.attrs['data-part'])])).reverse()

  const walk = (node: SvgNode, parent: Style, outer: Matrix, clip: Clip | null, chain: readonly SvgNode[]): void => {
    if (!(VECTOR_TAGS as readonly string[]).includes(node.tag)) return
    if (num(node.attrs['opacity'], 1) <= 0) return
    const style = styleOf(node, parent)
    const a = node.attrs
    let m = a['transform'] === undefined ? outer : times(outer, transformOf(String(a['transform'])))
    const here = [...chain, node]
    if (node.tag === 'svg') {
      m = times(m, [1, 0, 0, 1, num(a['x']), num(a['y'])])
      const box = a['viewBox'] === undefined ? null : numbers(String(a['viewBox']))
      let inner = clip
      if (box !== null && box.length === 4 && a['width'] !== undefined && a['height'] !== undefined) {
        const width = num(a['width'])
        const height = num(a['height'])
        const corners = [at(m, 0, 0), at(m, width, 0), at(m, width, height), at(m, 0, height)]
        inner = clipped(clip, { minX: Math.min(...corners.map((p) => p.x)), minY: Math.min(...corners.map((p) => p.y)), maxX: Math.max(...corners.map((p) => p.x)), maxY: Math.max(...corners.map((p) => p.y)) })
        const [bx, by, bw, bh] = box as [number, number, number, number]
        if (bw > 0 && bh > 0) {
          const s = Math.min(width / bw, height / bh)
          m = times(times(times(m, [1, 0, 0, 1, (width - bw * s) / 2, (height - bh * s) / 2]), [s, 0, 0, s, 0, 0]), [1, 0, 0, 1, -bx, -by])
        }
      }
      for (const child of node.children) if (typeof child !== 'string') walk(child, style, m, inner, here)
      return
    }
    if (node.tag === 'g') {
      for (const child of node.children) if (typeof child !== 'string') walk(child, style, m, clip, here)
      return
    }
    if (node.tag === 'text') {
      const words = node.children.filter((child): child is string => typeof child === 'string').join('')
      // A text in white is a halo or a cut-out, never words to read; one in no colour prints nothing.
      if (words.trim().length === 0 || !painted(style.fill) || isPaper(style.fill) || style.fontSize <= 0) return
      const ink = measure(words, style.bold)
      const k = style.fontSize
      const start = num(a['x']) - (style.anchor === 'middle' ? ink.width * k / 2 : style.anchor === 'end' ? ink.width * k : 0)
      const foot = num(a['y']) + num(a['dy'])
      const left = start - ink.left * k
      const right = start + ink.right * k
      const top = foot - ink.ascent * k
      const bottom = foot + ink.descent * k
      if (!(right > left) || !(bottom > top)) return
      const tag = tagOf(here)
      texts.push({
        text: words,
        box: [at(m, left, bottom), at(m, right, bottom), at(m, right, top), at(m, left, top)],
        height: style.fontSize * scaleOf(m),
        order: order++,
        parts: partsOf(here),
        ...(tag === undefined ? {} : { tag }),
        clip,
      })
      return
    }
    const outline = outlineOf(node)
    if (outline.length === 0) return
    const parts = partsOf(here)
    const thisOrder = order++
    const tag = tagOf(here)
    const tagged = tag === undefined ? {} : { tag }
    // A line is never filled; every other shape is, closed, as the PDF fills it.
    if (node.tag !== 'line' && painted(style.fill)) {
      for (const sub of outline) {
        if (sub.points.length < 3) continue
        const shape: PrintedShape = { points: sub.points.map((p) => at(m, p.x, p.y)), order: thisOrder, parts, ...tagged, clip }
        if (isPaper(style.fill)) covers.push(shape)
        else fills.push(shape)
      }
    }
    if (painted(style.stroke) && !isPaper(style.stroke) && style.strokeWidth > 0) {
      const width = style.strokeWidth * scaleOf(m)
      for (const sub of outline) {
        const points = sub.points.map((p) => at(m, p.x, p.y))
        const ends = sub.closed && points.length > 2 ? [...points, points[0]!] : points
        for (let k = 0; k + 1 < ends.length; k++) {
          const p = ends[k]!
          const q = ends[k + 1]!
          if (p.x === q.x && p.y === q.y) continue
          lines.push({ a: p, b: q, width, order: thisOrder, parts, ...tagged, clip })
        }
      }
    }
  }
  for (const node of nodes) if (typeof node !== 'string') walk(node, INITIAL, IDENTITY, null, [])
  return { texts, lines, fills, covers }
}
