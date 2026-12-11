/**
 * SHT-6: a drawing's SVG elements drawn onto a canvas as paths and text, so Skia's PDF writer
 * keeps them vector. Skia draws an SVG handed to it as an image at a fixed resolution, so the
 * sheet at a true scale walks its own elements instead: the same tree its SVG file is written
 * from (`toSvg`), drawn once onto a PDF page and once onto the PNG's canvas.
 *
 * It draws what Grid's pictures and sheets write, and nothing more: `VECTOR_TAGS`, with their
 * colours, line widths, dashes and transforms written on each element, as `planScene` writes
 * them. Colours and widths are inherited from a group, as in SVG. Text is drawn in the sheet's
 * own sans face (`SANS`) whatever family an element names, so a sheet reads the same on every
 * machine. A test draws the lab's buildings and fails on a tag or attribute not handled here.
 *
 * SHT-82: it also draws the pages an agent composes itself (`compose/`): `ellipse`, and `tspan`
 * runs inside a `text`, each chunk anchored as SVG anchors it. A composed page names its faces,
 * so `face` maps a `font-family` to one of the sheet's two; left out, every text is in the sans,
 * as before.
 */
import type { Path2D, SKRSContext2D } from '@napi-rs/canvas'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { SANS, sheetFont } from './fonts'

type Ctx = SKRSContext2D
type Canvas = typeof import('@napi-rs/canvas')

/** The elements drawn. Any other is left out (a test holds the pictures to this list). */
export const VECTOR_TAGS = ['svg', 'g', 'path', 'line', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'text', 'tspan'] as const

/**
 * The attributes read, besides each tag's own geometry. Anything else (`data-*`, `aria-*`,
 * `role`, `pointer-events`, `class`, `xmlns`) says what a part is, never how it looks.
 */
export const VECTOR_STYLE = [
  'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity', 'opacity',
  'fill-rule', 'transform', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'dy',
] as const

const GEOMETRY: Readonly<Record<string, readonly string[]>> = {
  svg: ['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio'],
  path: ['d'],
  line: ['x1', 'y1', 'x2', 'y2'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'],
  polygon: ['points'],
  polyline: ['points'],
  text: ['x', 'y', 'dx'],
  tspan: ['x', 'y', 'dx'],
}

/** Whether an attribute only says what a part is, never how it looks: `data-*`, `aria-*`, `role` and the like. */
export function vectorIgnores(name: string): boolean {
  return name.startsWith('data-') || name.startsWith('aria-') || ['role', 'pointer-events', 'xmlns', 'class', 'key'].includes(name)
}

/** Whether the walker reads an attribute of a tag: a style or the tag's geometry. */
export function vectorAttribute(tag: string, name: string): boolean {
  return (VECTOR_STYLE as readonly string[]).includes(name) || (GEOMETRY[tag] ?? []).includes(name)
}

/** The paint and text style an element draws with, inherited from its groups as in SVG. */
export interface VectorStyle {
  readonly fill: string
  readonly stroke: string
  readonly strokeWidth: number
  readonly dash: readonly number[]
  readonly cap: CanvasLineCap
  readonly join: CanvasLineJoin
  readonly fillOpacity: number
  readonly strokeOpacity: number
  readonly fillRule: CanvasFillRule
  readonly fontSize: number
  readonly bold: boolean
  readonly anchor: CanvasTextAlign
  /** The `font-family` named, as written; null where none is. */
  readonly family: string | null
}

type Style = VectorStyle

/** The style before any element sets one: SVG's own initial values. */
export const VECTOR_START: VectorStyle = {
  fill: '#000000', stroke: 'none', strokeWidth: 1, dash: [], cap: 'butt', join: 'miter',
  fillOpacity: 1, strokeOpacity: 1, fillRule: 'nonzero', fontSize: 16, bold: false, anchor: 'start', family: null,
}

const num = (value: unknown, otherwise = 0): number => {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : otherwise
}

const numbers = (text: string): number[] => (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

/** An element's style: what it sets, else its parent's. */
export function vectorStyle(node: SvgNode, parent: VectorStyle): VectorStyle {
  const a = node.attrs
  const has = (name: string): boolean => a[name] !== undefined
  const text = (name: string): string => String(a[name])
  const dash = has('stroke-dasharray') ? (text('stroke-dasharray') === 'none' ? [] : numbers(text('stroke-dasharray'))) : parent.dash
  const anchor = has('text-anchor') ? ({ middle: 'center', end: 'right', start: 'left' } as const)[text('text-anchor') as 'middle' | 'end' | 'start'] ?? 'left' : parent.anchor
  const weight = has('font-weight') ? text('font-weight') : null
  return {
    fill: has('fill') ? text('fill') : parent.fill,
    stroke: has('stroke') ? text('stroke') : parent.stroke,
    strokeWidth: has('stroke-width') ? num(a['stroke-width'], 1) : parent.strokeWidth,
    dash: dash.some((d) => d > 0) ? dash : [],
    cap: has('stroke-linecap') ? (text('stroke-linecap') as CanvasLineCap) : parent.cap,
    join: has('stroke-linejoin') ? (text('stroke-linejoin') as CanvasLineJoin) : parent.join,
    fillOpacity: has('fill-opacity') ? num(a['fill-opacity'], 1) : parent.fillOpacity,
    strokeOpacity: has('stroke-opacity') ? num(a['stroke-opacity'], 1) : parent.strokeOpacity,
    fillRule: has('fill-rule') ? (text('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero') : parent.fillRule,
    fontSize: has('font-size') ? num(a['font-size'], parent.fontSize) : parent.fontSize,
    bold: weight === null ? parent.bold : weight === 'bold' || num(weight) >= 600,
    anchor,
    family: has('font-family') ? text('font-family') : parent.family,
  }
}

/** Applies an SVG `transform` list: translate, scale, rotate (about a point too) and matrix. */
function applyTransform(ctx: Ctx, transform: string): void {
  for (const [, name, args] of transform.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args ?? '')
    switch (name) {
      case 'translate': ctx.translate(v[0] ?? 0, v[1] ?? 0); break
      case 'scale': ctx.scale(v[0] ?? 1, v[1] ?? v[0] ?? 1); break
      case 'rotate': {
        const angle = ((v[0] ?? 0) * Math.PI) / 180
        if (v.length >= 3) { ctx.translate(v[1]!, v[2]!); ctx.rotate(angle); ctx.translate(-v[1]!, -v[2]!) } else ctx.rotate(angle)
        break
      }
      case 'matrix': if (v.length === 6) ctx.transform(v[0]!, v[1]!, v[2]!, v[3]!, v[4]!, v[5]!); break
    }
  }
}

function paint(ctx: Ctx, path: Path2D, style: Style, opacity: number, closed: boolean): void {
  if (closed && style.fill !== 'none') {
    ctx.globalAlpha = opacity * style.fillOpacity
    ctx.fillStyle = style.fill
    ctx.fill(path, style.fillRule)
  }
  if (style.stroke !== 'none' && style.strokeWidth > 0) {
    ctx.globalAlpha = opacity * style.strokeOpacity
    ctx.strokeStyle = style.stroke
    ctx.lineWidth = style.strokeWidth
    ctx.lineCap = style.cap
    ctx.lineJoin = style.join
    ctx.setLineDash([...style.dash])
    ctx.stroke(path)
    ctx.setLineDash([])
  }
  ctx.globalAlpha = 1
}

function pointsPath(canvas: Canvas, text: string, close: boolean): Path2D {
  const v = numbers(text)
  const path = new canvas.Path2D()
  for (let i = 0; i + 1 < v.length; i += 2) {
    if (i === 0) path.moveTo(v[i]!, v[i + 1]!)
    else path.lineTo(v[i]!, v[i + 1]!)
  }
  if (close) path.closePath()
  return path
}

/** Text is set at this size and scaled to the element's, so a size under a point stays exact. */
const TEXT_SET = 100

/** Maps a `font-family` (null where none is named) to the face drawn: one the sheet registers. */
export type FaceOf = (family: string | null) => string

const SANS_ALWAYS: FaceOf = () => SANS

/** A text's width at size 1 in a face, semibold when `bold`. */
export type TextWidth = (text: string, face: string, bold: boolean) => number

/** One piece of a text drawn in one style, from its start on the foot line, in the text's own units. */
export interface TextRun {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly style: VectorStyle
  /** How far it runs, in the text's own units. */
  readonly width: number
  /** The chunk it is in: a new one starts at the text and at each `tspan` given its own x or y. */
  readonly chunk: number
}

const SHIFT: Readonly<Record<string, number>> = { left: 0, start: 0, center: 0.5, right: 1, end: 1 }

/**
 * The runs of a text holding `tspan`s, laid out as SVG lays them: the pen moves on by each run's
 * width; a `tspan` with its own x or y starts a new chunk there, and `dx` and `dy` move the pen.
 * Each chunk is anchored as a whole, by the anchor of the element it starts at.
 */
export function textRuns(node: SvgNode, style: VectorStyle, width: TextWidth, face: FaceOf = SANS_ALWAYS): TextRun[] {
  const laid: TextRun[] = []
  const anchors: string[] = [style.anchor]
  let x = num(node.attrs['x']) + num(node.attrs['dx'])
  let y = num(node.attrs['y']) + num(node.attrs['dy'])
  const walk = (children: readonly SvgChild[], at: VectorStyle): void => {
    for (const child of children) {
      if (typeof child === 'string') {
        if (child.length === 0) continue
        const w = width(child, face(at.family), at.bold) * at.fontSize
        laid.push({ text: child, x, y, style: at, width: w, chunk: anchors.length - 1 })
        x += w
        continue
      }
      if (child.tag !== 'tspan') continue
      const inner = vectorStyle(child, at)
      const a = child.attrs
      if (a['x'] !== undefined || a['y'] !== undefined) {
        if (a['x'] !== undefined) x = num(a['x'])
        if (a['y'] !== undefined) y = num(a['y'])
        anchors.push(inner.anchor)
      }
      x += num(a['dx'])
      y += num(a['dy'])
      walk(child.children, inner)
    }
  }
  walk(node.children, style)
  const runs: TextRun[] = []
  for (let chunk = 0; chunk < anchors.length; chunk++) {
    const parts = laid.filter((run) => run.chunk === chunk)
    if (parts.length === 0) continue
    const start = parts[0]!.x
    const end = Math.max(...parts.map((run) => run.x + run.width))
    const shift = (end - start) * (SHIFT[anchors[chunk]!] ?? 0)
    for (const run of parts) runs.push({ ...run, x: run.x - shift })
  }
  return runs
}

function drawText(ctx: Ctx, node: SvgNode, style: Style, opacity: number, face: FaceOf): void {
  if (node.children.some((child) => typeof child !== 'string' && child.tag === 'tspan')) {
    drawRuns(ctx, node, style, opacity, face)
    return
  }
  const words = node.children.filter((child): child is string => typeof child === 'string').join('')
  if (words.length === 0 || style.fill === 'none' || style.fontSize <= 0) return
  const k = style.fontSize / TEXT_SET
  ctx.save()
  ctx.translate(num(node.attrs['x']) + num(node.attrs['dx']), num(node.attrs['y']) + num(node.attrs['dy']))
  ctx.scale(k, k)
  ctx.font = sheetFont(face(style.family), TEXT_SET, style.bold ? 600 : 400)
  // No ligatures, so every letter has its own text in the PDF (as `pdf.ts` sets).
  ctx.textRendering = 'optimizeSpeed'
  ctx.textAlign = style.anchor
  ctx.textBaseline = 'alphabetic'
  ctx.globalAlpha = opacity * style.fillOpacity
  ctx.fillStyle = style.fill
  ctx.fillText(words, 0, 0)
  ctx.restore()
}

/** A text holding `tspan`s: each run drawn from its start, as `textRuns` lays them out. */
function drawRuns(ctx: Ctx, node: SvgNode, style: Style, opacity: number, face: FaceOf): void {
  ctx.save()
  ctx.textRendering = 'optimizeSpeed'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const width: TextWidth = (text, name, bold) => {
    ctx.font = sheetFont(name, TEXT_SET, bold ? 600 : 400)
    return ctx.measureText(text).width / TEXT_SET
  }
  for (const run of textRuns(node, style, width, face)) {
    const s = run.style
    if (s.fill === 'none' || s.fontSize <= 0) continue
    const k = s.fontSize / TEXT_SET
    ctx.save()
    ctx.translate(run.x, run.y)
    ctx.scale(k, k)
    ctx.font = sheetFont(face(s.family), TEXT_SET, s.bold ? 600 : 400)
    ctx.globalAlpha = opacity * s.fillOpacity
    ctx.fillStyle = s.fill
    ctx.fillText(run.text, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

/** A nested `<svg>`: its box on the parent, and its `viewBox` fitted into it, centred, aspect kept. */
function enterSvg(ctx: Ctx, canvas: Canvas, node: SvgNode): void {
  const a = node.attrs
  const x = num(a['x'])
  const y = num(a['y'])
  ctx.translate(x, y)
  const box = a['viewBox'] === undefined ? null : numbers(String(a['viewBox']))
  if (box === null || box.length !== 4 || a['width'] === undefined || a['height'] === undefined) return
  const width = num(a['width'])
  const height = num(a['height'])
  const clip = new canvas.Path2D()
  clip.rect(0, 0, width, height)
  ctx.clip(clip)
  const [bx, by, bw, bh] = box as [number, number, number, number]
  if (!(bw > 0 && bh > 0)) return
  const s = Math.min(width / bw, height / bh)
  ctx.translate((width - bw * s) / 2, (height - bh * s) / 2)
  ctx.scale(s, s)
  ctx.translate(-bx, -by)
}

function drawNode(ctx: Ctx, canvas: Canvas, node: SvgNode, parent: Style, parentOpacity: number, face: FaceOf): void {
  if (!(VECTOR_TAGS as readonly string[]).includes(node.tag)) return
  const style = vectorStyle(node, parent)
  const opacity = parentOpacity * num(node.attrs['opacity'], 1)
  const a = node.attrs
  ctx.save()
  if (a['transform'] !== undefined) applyTransform(ctx, String(a['transform']))
  switch (node.tag) {
    case 'svg': enterSvg(ctx, canvas, node); drawNodes(ctx, canvas, node.children, style, opacity, face); break
    case 'g': drawNodes(ctx, canvas, node.children, style, opacity, face); break
    case 'path': paint(ctx, new canvas.Path2D(String(a['d'] ?? '')), style, opacity, true); break
    case 'line': {
      const path = new canvas.Path2D()
      path.moveTo(num(a['x1']), num(a['y1']))
      path.lineTo(num(a['x2']), num(a['y2']))
      paint(ctx, path, style, opacity, false)
      break
    }
    case 'rect': {
      const path = new canvas.Path2D()
      const r = num(a['rx'] ?? a['ry'])
      if (r > 0) path.roundRect(num(a['x']), num(a['y']), num(a['width']), num(a['height']), r)
      else path.rect(num(a['x']), num(a['y']), num(a['width']), num(a['height']))
      paint(ctx, path, style, opacity, true)
      break
    }
    case 'circle': {
      const path = new canvas.Path2D()
      path.arc(num(a['cx']), num(a['cy']), num(a['r']), 0, 2 * Math.PI)
      path.closePath()
      paint(ctx, path, style, opacity, true)
      break
    }
    case 'ellipse': {
      const rx = num(a['rx'])
      const ry = num(a['ry'])
      if (!(rx > 0 && ry > 0)) break
      const path = new canvas.Path2D()
      path.ellipse(num(a['cx']), num(a['cy']), rx, ry, 0, 0, 2 * Math.PI)
      path.closePath()
      paint(ctx, path, style, opacity, true)
      break
    }
    case 'polygon': paint(ctx, pointsPath(canvas, String(a['points'] ?? ''), true), style, opacity, true); break
    case 'polyline': paint(ctx, pointsPath(canvas, String(a['points'] ?? ''), false), style, opacity, true); break
    case 'text': drawText(ctx, node, style, opacity, face); break
  }
  ctx.restore()
}

function drawNodes(ctx: Ctx, canvas: Canvas, nodes: readonly SvgChild[], style: Style, opacity: number, face: FaceOf): void {
  for (const node of nodes) if (typeof node !== 'string') drawNode(ctx, canvas, node, style, opacity, face)
}

export interface VectorOptions {
  /** The face each text is drawn in, from the `font-family` it names; the sans for every text when left out. */
  readonly face?: FaceOf
}

/**
 * Draws elements onto a canvas, in the canvas's current units: on a sheet, millimetres, scaled
 * to the page by the caller. The sheet's fonts must be registered first (`registerSheetFonts`).
 */
export function drawVector(ctx: Ctx, canvas: Canvas, nodes: readonly SvgChild[], options: VectorOptions = {}): void {
  drawNodes(ctx, canvas, nodes, VECTOR_START, 1, options.face ?? SANS_ALWAYS)
}
