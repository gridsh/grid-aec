/**
 * SHT-82: what is on a composed page, for the checks that read the finished set: each Grid part
 * placed on it (an element with `data-grid-part`, as `docs/drawing-parts.md` makes them), each
 * text with its ink box and size, and each line drawn outside the parts, all in page millimetres
 * from the page's top-left corner, y down. It walks the page as `vector.ts` draws it: the same
 * styles, transforms, viewports and text runs.
 *
 * A part's box is its own drawing's: the nested `svg` it is the root group of (or is), mapped
 * onto the page; a part placed with no `svg` round it has the box of its ink.
 *
 * Pure but for the measure, which the caller gives.
 */
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { pathPoints } from '../set/printed'
import { textRuns, VECTOR_START, vectorStyle, type FaceOf, type VectorStyle } from '../vector'
import type { ComposedPage } from './page'

/** A box on the page: left, top, right, bottom, in millimetres. */
export type Box = readonly [number, number, number, number]

/** A line on the page from (x1, y1) to (x2, y2), in millimetres. */
export type Segment = readonly [number, number, number, number]

/** SVG's six numbers a, b, c, d, e, f: a point (x, y) goes to (a x + c y + e, b x + d y + f). */
export type Matrix = readonly [number, number, number, number, number, number]

export interface PlacedPart {
  /** The part, as its `data-grid-part` names it: `plan:ground`. */
  readonly part: string
  /** The hash of the plan file it was drawn from (`data-grid-plan`); null where it names none. */
  readonly plan: string | null
  /** The scale Grid drew it at, the denominator (`data-grid-scale`); null where it names none. */
  readonly scale: number | null
  /** The scale it prints at on this page: its own, divided by how much the page grows it. */
  readonly placedScale: number | null
  /** From the part's millimetres to the page's. */
  readonly transform: Matrix
  /**
   * SHT-84: from the frame the part's drawing is in (a plan part's plan metres, an elevation's,
   * a section's or a wall's own metres, y down) to the part's millimetres: the own transform of
   * the root group that carries `data-grid-part`, as `grid part` writes it. Left out where that
   * group has none, or the part is an `svg`.
   */
  readonly drawing?: Matrix
  /** Where it falls on the page; null for a part with nothing drawn and no `svg` round it. */
  readonly box: Box | null
}

export interface PlacedText {
  readonly text: string
  /** Its ink on the page, from the top of its tallest letter to the foot of its lowest. */
  readonly box: Box
  /** Its letters' size on the page, in millimetres. */
  readonly size: number
  /** Degrees it is turned on the page, clockwise; left out when it is level. */
  readonly angle?: number
  /** The part it is drawn in, as its place in the page's `parts`; left out for the page's own text. */
  readonly part?: number
}

export interface PageParts {
  /** The page's number in the set, from 1. */
  readonly page: number
  readonly file: string
  readonly width: number
  readonly height: number
  readonly parts: readonly PlacedPart[]
  readonly texts: readonly PlacedText[]
  /** Every line stroked outside the parts: lines, and the sides of shapes, curves in short pieces. */
  readonly lines: readonly Segment[]
}

/** A text's ink at size 1, from its start on the foot line. */
export interface TextInk {
  /** How far it runs on from its start. */
  readonly width: number
  /** How far its letters reach left of its start, right of it, above its foot line and below it. */
  readonly left: number
  readonly right: number
  readonly ascent: number
  readonly descent: number
}

export type InkOf = (text: string, face: string, bold: boolean) => TextInk

interface Point { readonly x: number; readonly y: number }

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

/** How much a matrix grows a length, whichever way it runs: its area's square root. */
const growth = (m: Matrix): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))

const num = (value: unknown, otherwise = 0): number => {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : otherwise
}

const numbers = (text: string): number[] => (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

/** A `transform` list as one matrix, as `vector.ts` applies it. */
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

/** A nested `svg`: its box in its parent's units, and the matrix into its own, as `vector.ts` enters it. */
function viewportOf(node: SvgNode): { readonly rect: Box | null; readonly inner: Matrix } {
  const a = node.attrs
  const x = num(a['x'])
  const y = num(a['y'])
  const moved: Matrix = [1, 0, 0, 1, x, y]
  const box = a['viewBox'] === undefined ? null : numbers(String(a['viewBox']))
  if (box === null || box.length !== 4 || a['width'] === undefined || a['height'] === undefined) return { rect: null, inner: moved }
  const width = num(a['width'])
  const height = num(a['height'])
  const rect: Box = [x, y, x + width, y + height]
  const [bx, by, bw, bh] = box as [number, number, number, number]
  if (!(bw > 0 && bh > 0)) return { rect, inner: moved }
  const s = Math.min(width / bw, height / bh)
  return { rect, inner: times(moved, [s, 0, 0, s, (width - bw * s) / 2 - bx * s, (height - bh * s) / 2 - by * s]) }
}

/** The outline of a shape in its own units: each piece, closed or open. */
function outlineOf(node: SvgNode): { points: Point[]; closed: boolean }[] {
  const a = node.attrs
  const round = (cx: number, cy: number, rx: number, ry: number): { points: Point[]; closed: boolean }[] =>
    rx > 0 && ry > 0 ? [{ points: Array.from({ length: 32 }, (_, k) => ({ x: cx + rx * Math.cos((k * Math.PI) / 16), y: cy + ry * Math.sin((k * Math.PI) / 16) })), closed: true }] : []
  const list = (text: string): Point[] => {
    const v = numbers(text)
    const out: Point[] = []
    for (let i = 0; i + 1 < v.length; i += 2) out.push({ x: v[i]!, y: v[i + 1]! })
    return out
  }
  switch (node.tag) {
    case 'path': return pathPoints(String(a['d'] ?? ''))
    case 'line': return [{ points: [{ x: num(a['x1']), y: num(a['y1']) }, { x: num(a['x2']), y: num(a['y2']) }], closed: false }]
    case 'rect': {
      const x = num(a['x'])
      const y = num(a['y'])
      const w = num(a['width'])
      const h = num(a['height'])
      return w > 0 && h > 0 ? [{ points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], closed: true }] : []
    }
    case 'circle': return round(num(a['cx']), num(a['cy']), num(a['r']), num(a['r']))
    case 'ellipse': return round(num(a['cx']), num(a['cy']), num(a['rx']), num(a['ry']))
    case 'polygon': return [{ points: list(String(a['points'] ?? '')), closed: true }]
    case 'polyline': return [{ points: list(String(a['points'] ?? '')), closed: false }]
    default: return []
  }
}

const mm = (n: number): number => {
  const r = Math.round(n * 100) / 100
  return r === 0 ? 0 : r
}

const boxOf = (points: readonly Point[]): Box => [
  mm(Math.min(...points.map((p) => p.x))), mm(Math.min(...points.map((p) => p.y))),
  mm(Math.max(...points.map((p) => p.x))), mm(Math.max(...points.map((p) => p.y))),
]

interface PartAt {
  readonly part: string
  readonly plan: string | null
  readonly scale: number | null
  readonly transform: Matrix
  readonly drawing: Matrix | null
  /** Its own drawing's box on the page, when an `svg` gives it. */
  readonly frame: Box | null
  /** Its ink on the page so far. */
  readonly ink: Point[]
}

/** What is on one page, with its number in the set. */
export function pageParts(page: ComposedPage, number: number, ink: InkOf, face: FaceOf): PageParts {
  const parts: PartAt[] = []
  const texts: PlacedText[] = []
  const lines: Segment[] = []
  const width = (text: string, name: string, bold: boolean): number => ink(text, name, bold).width

  const walk = (node: SvgNode, parent: VectorStyle, opacity: number, outer: Matrix, inside: readonly number[], frame: { readonly rect: Box; readonly m: Matrix } | null, isPage = false): void => {
    const style = vectorStyle(node, parent)
    const seen = opacity * num(node.attrs['opacity'], 1)
    const a = node.attrs
    const m = a['transform'] === undefined ? outer : times(outer, transformOf(String(a['transform'])))
    let inner = m
    let own: { readonly rect: Box; readonly m: Matrix } | null = null
    if (node.tag === 'svg') {
      const view = viewportOf(node)
      inner = times(m, view.inner)
      if (view.rect !== null) own = { rect: view.rect, m }
    }
    let here = inside
    if (a['data-grid-part'] !== undefined) {
      const frameOf = own ?? frame
      const scale = num(a['data-grid-scale'], Number.NaN)
      parts.push({
        part: String(a['data-grid-part']),
        plan: a['data-grid-plan'] === undefined ? null : String(a['data-grid-plan']),
        scale: Number.isFinite(scale) && scale > 0 ? scale : null,
        // SHT-83: from the part's millimetres: a root group's own transform (a plan part's, from plan metres) is the part's, not its placing.
        transform: node.tag === 'svg' ? inner : outer,
        drawing: node.tag !== 'svg' && a['transform'] !== undefined ? transformOf(String(a['transform'])) : null,
        frame: frameOf === null ? null : boxOf([at(frameOf.m, frameOf.rect[0], frameOf.rect[1]), at(frameOf.m, frameOf.rect[2], frameOf.rect[1]), at(frameOf.m, frameOf.rect[2], frameOf.rect[3]), at(frameOf.m, frameOf.rect[0], frameOf.rect[3])]),
        ink: [],
      })
      here = [...inside, parts.length - 1]
    }
    const inked = (points: readonly Point[]): void => {
      for (const index of here) parts[index]!.ink.push(...points)
    }
    switch (node.tag) {
      case 'svg':
      case 'g':
        // The page's own svg frames no part: a part placed on it with no svg of its own has its ink's box.
        for (const child of node.children) if (typeof child !== 'string') walk(child, style, seen, inner, here, node.tag === 'svg' && !isPage ? own : null)
        return
      case 'text': {
        if (seen <= 0 || style.fill === 'none') return
        const runs = textRuns(node, style, width, face)
        const chunks = [...new Set(runs.map((run) => run.chunk))]
        for (const chunk of chunks) {
          const pieces = runs.filter((run) => run.chunk === chunk && run.style.fontSize > 0 && run.style.fill !== 'none')
          const words = pieces.map((run) => run.text).join('')
          if (words.trim() === '') continue
          const corners: Point[] = []
          for (const run of pieces) {
            const k = ink(run.text, face(run.style.family), run.style.bold)
            const s = run.style.fontSize
            const left = run.x - k.left * s
            const right = run.x + k.right * s
            const top = run.y - k.ascent * s
            const foot = run.y + k.descent * s
            corners.push(at(m, left, top), at(m, right, top), at(m, right, foot), at(m, left, foot))
          }
          const angle = Math.round((Math.atan2(m[1], m[0]) * 180) / Math.PI * 100) / 100
          const size = mm(Math.max(...pieces.map((run) => run.style.fontSize)) * growth(m))
          const innermost = here[here.length - 1]
          texts.push({ text: words, box: boxOf(corners), size, ...(angle === 0 ? {} : { angle }), ...(innermost === undefined ? {} : { part: innermost }) })
          inked(corners)
        }
        return
      }
      default: {
        if (seen <= 0) return
        const outline = outlineOf(node)
        const stroked = style.stroke !== 'none' && style.strokeWidth > 0 && style.strokeOpacity > 0
        const filled = style.fill !== 'none' && style.fillOpacity > 0 && node.tag !== 'line'
        if (!stroked && !filled) return
        for (const piece of outline) {
          const points = piece.points.map((p) => at(m, p.x, p.y))
          inked(points)
          if (!stroked || here.length > 0) continue
          const ends = piece.closed && points.length > 2 ? [...points, points[0]!] : points
          for (let i = 0; i + 1 < ends.length; i++) {
            const p = ends[i]!
            const q = ends[i + 1]!
            if (p.x === q.x && p.y === q.y) continue
            lines.push([mm(p.x), mm(p.y), mm(q.x), mm(q.y)])
          }
        }
      }
    }
  }
  for (const node of page.nodes) walk(node, VECTOR_START, 1, IDENTITY, [], null, true)

  const fine = (m: Matrix): Matrix => m.map((n) => {
    const r = Math.round(n * 1e6) / 1e6
    return r === 0 ? 0 : r
  }) as unknown as Matrix
  const placed: PlacedPart[] = parts.map((part) => ({
    part: part.part,
    plan: part.plan,
    scale: part.scale,
    placedScale: part.scale === null || growth(part.transform) === 0 ? null : Math.round((part.scale / growth(part.transform)) * 100) / 100,
    transform: fine(part.transform),
    ...(part.drawing === null ? {} : { drawing: fine(part.drawing) }),
    box: part.frame ?? (part.ink.length === 0 ? null : boxOf(part.ink)),
  }))
  return { page: number, file: page.file, width: page.width, height: page.height, parts: placed, texts, lines }
}
