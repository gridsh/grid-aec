/**
 * QAR-24: the sheets' text clear of the drawing and large enough to read, as the construction set
 * prints it (`sheet/set/printed.ts`):
 *
 * - `sheet/text-over-line`: a text whose ink a line drawn on its sheet, the edge of a shape filled
 *   in ink, or a text drawn before it reaches into by more than `sheetTextTouch`. A line a
 *   white shape drawn after it hides there (the box round a tag) is not seen and does not count,
 *   nor what a drawing's box clips. Each finding names the sheet and the text, what it is over,
 *   and the shortest move straight up, down, left or right, in tenths of a millimetre, that clears
 *   it of every line, shape and text on the sheet inside the frame; a tag moves with its box.
 * - `sheet/text-small`: a text printed less than `sheetTextLeast` high: its size on the paper,
 *   at its drawing's scale. A sheet's texts of one height are one finding.
 *
 * Both are Grid's layout, and warn (`SHEET_LAYOUT_SEVERITY`).
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import { joined, name, said, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import type { Clip, Point, PrintedLine, PrintedPage, PrintedShape, PrintedTag, PrintedText } from '../../sheet/set/printed'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, paperMm, sheetLabel, sheetWhere, SHEET_LAYOUT_SEVERITY, textsSaid } from './sheetCommon'

const TOUCH = tolerance('sheetTextTouch')
/** The rounding of the figures worked out here, far below any length on paper: what reaches in by the touch and this is clear. */
const NOISE = tolerance('noLength')
/** How finely a line is walked to see whether a white shape hides it, in millimetres on the paper. */
const STEP = tolerance('sheetTextTouch')
/** The side of a cell of the index the page's parts are found by, in millimetres on the paper. */
const CELL = 10
/** A move is given in tenths of a millimetre. */
const TENTH = 0.1

interface Box { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y

function boxOf(points: readonly Point[], grow = 0): Box {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX: minX - grow, minY: minY - grow, maxX: maxX + grow, maxY: maxY + grow }
}

const meets = (a: Box, b: Box): boolean => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY
const holds = (clip: Clip | null, p: Point): boolean => clip === null || (p.x >= clip.minX && p.x <= clip.maxX && p.y >= clip.minY && p.y <= clip.maxY)
const sameTag = (a: PrintedTag | undefined, b: PrintedTag | undefined): boolean => a !== undefined && b !== undefined && a.of === b.of && a.id === b.id

function inside(polygon: readonly Point[], p: Point): boolean {
  let odd = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

/** Where `c0 + t * dc` lies within `lo` to `hi`, for `t` within `range`; null for nowhere. */
function within(c0: number, dc: number, lo: number, hi: number, range: readonly [number, number] | null): [number, number] | null {
  if (range === null) return null
  if (dc === 0) return c0 >= lo && c0 <= hi ? [range[0], range[1]] : null
  const a = (lo - c0) / dc
  const b = (hi - c0) / dc
  const t0 = Math.max(range[0], Math.min(a, b))
  const t1 = Math.min(range[1], Math.max(a, b))
  return t0 <= t1 ? [t0, t1] : null
}

/** A segment's part inside a clip, or null. */
function clippedSegment(a: Point, b: Point, clip: Clip | null): [Point, Point] | null {
  if (clip === null) return [a, b]
  const d = sub(b, a)
  const range = within(a.y, d.y, clip.minY, clip.maxY, within(a.x, d.x, clip.minX, clip.maxX, [0, 1]))
  if (range === null || range[1] - range[0] <= 0) return null
  return [{ x: a.x + d.x * range[0], y: a.y + d.y * range[0] }, { x: a.x + d.x * range[1], y: a.y + d.y * range[1] }]
}

/** A text's box as a frame: its foot's start, its unit ways along and up, its width and height. */
interface Frame { readonly o: Point; readonly u: Point; readonly v: Point; readonly width: number; readonly height: number }

function frameOf(box: readonly Point[]): Frame {
  const o = box[0]!
  const along = sub(box[1]!, o)
  const up = sub(box[3]!, o)
  const width = Math.hypot(along.x, along.y)
  const height = Math.hypot(up.x, up.y)
  return { o, u: { x: along.x / width, y: along.y / width }, v: { x: up.x / height, y: up.y / height }, width, height }
}

interface Cover extends PrintedShape { readonly box: Box }

/** Whether a white shape drawn after `order` hides a point. */
const hidden = (p: Point, order: number, covers: readonly Cover[]): boolean =>
  covers.some((c) => c.order > order && p.x >= c.box.minX && p.x <= c.box.maxX && p.y >= c.box.minY && p.y <= c.box.maxY && holds(c.clip, p) && inside(c.points, p))

/** Whether a stroke of `width` from `a` to `b` reaches into a text's box by more than the touch, where it shows. */
function shows(frame: Frame, a: Point, b: Point, width: number, order: number, clip: Clip | null, covers: readonly Cover[]): boolean {
  const grow = width / 2 - TOUCH - NOISE
  const pa = sub(a, frame.o)
  const d = sub(b, a)
  let range = within(dot(pa, frame.u), dot(d, frame.u), -grow, frame.width + grow, [0, 1])
  range = within(dot(pa, frame.v), dot(d, frame.v), -grow, frame.height + grow, range)
  if (clip !== null) range = within(a.y, d.y, clip.minY, clip.maxY, within(a.x, d.x, clip.minX, clip.maxX, range))
  if (range === null) return false
  const steps = Math.max(1, Math.ceil((Math.hypot(d.x, d.y) * (range[1] - range[0])) / STEP))
  for (let k = 0; k <= steps; k++) {
    const t = range[0] + ((range[1] - range[0]) * k) / steps
    if (!hidden({ x: a.x + d.x * t, y: a.y + d.y * t }, order, covers)) return true
  }
  return false
}

/** A convex shape's sides' unit normals, its separating axes. */
function axesOf(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length; i++) {
    const e = sub(points[(i + 1) % points.length]!, points[i]!)
    const length = Math.hypot(e.x, e.y)
    if (length > 0) out.push({ x: -e.y / length, y: e.x / length })
  }
  return out
}

function spread(points: readonly Point[], axis: Point): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const p of points) {
    const at = dot(p, axis)
    lo = Math.min(lo, at)
    hi = Math.max(hi, at)
  }
  return [lo, hi]
}

/** Whether two convex shapes overlap by more than the touch. */
function overlap(a: readonly Point[], b: readonly Point[]): boolean {
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const [a0, a1] = spread(a, axis)
    const [b0, b1] = spread(b, axis)
    if (Math.min(a1 - b0, b1 - a0) <= TOUCH + NOISE) return false
  }
  return true
}

/**
 * The stretch of `t` over which the convex `mover`, moved by `t` along the unit `way`, overlaps
 * the convex `other` by more than the touch; null when it never does.
 */
function blocked(mover: readonly Point[], other: readonly Point[], way: Point): [number, number] | null {
  let lo = -Infinity
  let hi = Infinity
  for (const axis of [...axesOf(mover), ...axesOf(other)]) {
    const [a0, a1] = spread(mover, axis)
    const [b0, b1] = spread(other, axis)
    const dn = dot(way, axis)
    if (Math.abs(dn) < NOISE) {
      if (Math.min(a1 - b0, b1 - a0) <= TOUCH + NOISE) return null
      continue
    }
    const first = (b0 + TOUCH + NOISE - a1) / dn
    const last = (b1 - TOUCH - NOISE - a0) / dn
    lo = Math.max(lo, Math.min(first, last))
    hi = Math.min(hi, Math.max(first, last))
    if (lo >= hi) return null
  }
  return [lo, hi]
}

/** A stroke as the shape a text must clear: its pen's width either side, and past each end. */
function strokeShape(a: Point, b: Point, width: number): Point[] {
  const d = sub(b, a)
  const length = Math.hypot(d.x, d.y)
  const half = Math.max(width / 2, TOUCH)
  const u = { x: (d.x / length) * half, y: (d.y / length) * half }
  const n = { x: -u.y, y: u.x }
  const s = sub(a, u)
  const e = { x: b.x + u.x, y: b.y + u.y }
  return [{ x: s.x + n.x, y: s.y + n.y }, { x: e.x + n.x, y: e.y + n.y }, { x: e.x - n.x, y: e.y - n.y }, { x: s.x - n.x, y: s.y - n.y }]
}

/** The convex hull of some points. */
function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  if (sorted.length < 3) return sorted
  const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    return out
  }
  return [...half(sorted).slice(0, -1), ...half([...sorted].reverse()).slice(0, -1)]
}

/** A page's parts found by where they are. */
class Index<T> {
  private readonly cells = new Map<string, number[]>()

  constructor(readonly items: readonly T[], boxes: readonly Box[]) {
    boxes.forEach((box, i) => this.each(box, (key) => {
      const kept = this.cells.get(key)
      if (kept === undefined) this.cells.set(key, [i])
      else kept.push(i)
    }))
  }

  private each(box: Box, act: (key: string) => void): void {
    for (let x = Math.floor(box.minX / CELL); x <= Math.floor(box.maxX / CELL); x++) {
      for (let y = Math.floor(box.minY / CELL); y <= Math.floor(box.maxY / CELL); y++) act(`${x},${y}`)
    }
  }

  near(box: Box): T[] {
    const found = new Set<number>()
    this.each(box, (key) => {
      for (const i of this.cells.get(key) ?? []) found.add(i)
    })
    return [...found].sort((a, b) => a - b).map((i) => this.items[i]!)
  }
}

/** The page's area for text: inside its frame, else its paper; null for anywhere. */
function areaOf(page: PrintedPage): Box | null {
  const frame = page.lines.filter((line) => line.parts.includes('frame'))
  if (frame.length > 0) return boxOf(frame.flatMap((line) => [line.a, line.b]), -Math.max(...frame.map((line) => line.width)) / 2)
  const paper = page.covers.find((cover) => cover.parts.includes('paper'))
  return paper === undefined ? null : boxOf(paper.points)
}

/** What a line draws, by the innermost part it belongs to. */
function lineKind(parts: readonly string[]): 'tag' | 'wall' | 'section' | 'dimension' | 'opening' | 'frame' | 'line' {
  const part = parts[0] ?? ''
  if (part.startsWith('wall-tag') || part === 'schedule-mark') return 'tag'
  if (part.startsWith('wall') || part.endsWith('-wall') || part === 'jamb') return 'wall'
  if (part.startsWith('section-mark')) return 'section'
  if (part.startsWith('dimension') || part === 'extension' || part.endsWith('-dimension') || part.endsWith('-dimensions')) return 'dimension'
  if (part.startsWith('door') || part.startsWith('window') || part === 'opening') return 'opening'
  if (part === 'frame' || part.startsWith('title')) return 'frame'
  return 'line'
}

export interface Over {
  readonly lines: readonly PrintedLine[]
  readonly fills: number
  readonly texts: readonly PrintedText[]
}

interface Obstacle {
  readonly points: readonly Point[]
  readonly box: Box
  readonly of: object
  readonly tag: PrintedTag | undefined
}

type Way = 'up' | 'down' | 'left' | 'right'

const WAYS: readonly (readonly [Way, Point])[] = [
  ['up', { x: 0, y: -1 }],
  ['down', { x: 0, y: 1 }],
  ['left', { x: -1, y: 0 }],
  ['right', { x: 1, y: 0 }],
]

/** A sheet read for the check: its texts in drawing order, its lines, inked shapes and white shapes found by where they are. */
class Sheet {
  readonly texts: readonly PrintedText[]
  private readonly covers: readonly Cover[]
  private readonly lines: Index<PrintedLine>
  private readonly fills: Index<PrintedShape>
  private readonly area: Box | null
  private obstacles: Index<Obstacle> | null = null

  constructor(private readonly page: PrintedPage) {
    this.texts = [...page.texts].sort((a, b) => a.order - b.order)
    this.covers = page.covers.map((cover) => ({ ...cover, box: boxOf(cover.points) }))
    this.lines = new Index(page.lines, page.lines.map((line) => boxOf([line.a, line.b], line.width / 2)))
    this.fills = new Index(page.fills, page.fills.map((fill) => boxOf(fill.points)))
    this.area = areaOf(page)
  }

  /** What a text is over: the lines and inked shapes that show in its box, and the texts drawn before it that it meets. */
  over(text: PrintedText, before: readonly PrintedText[]): Over {
    const frame = frameOf(text.box)
    const box = boxOf(text.box)
    const lines = this.lines.near(box).filter((line) => shows(frame, line.a, line.b, line.width, line.order, line.clip, this.covers))
    const centre = { x: (text.box[0].x + text.box[2].x) / 2, y: (text.box[0].y + text.box[2].y) / 2 }
    const fills = this.fills.near(box).filter((fill) => {
      const edges = fill.points.map((p, i) => [p, fill.points[(i + 1) % fill.points.length]!] as const)
      if (edges.some(([a, b]) => shows(frame, a, b, 0, fill.order, fill.clip, this.covers))) return true
      return inside(fill.points, centre) && holds(fill.clip, centre) && !hidden(centre, fill.order, this.covers)
    }).length
    const texts = before.filter((other) =>
      meets(boxOf(other.box), box) &&
      // The same words set twice in one place are one text.
      !(other.text === text.text && other.box.every((p, i) => Math.hypot(p.x - text.box[i]!.x, p.y - text.box[i]!.y) <= TOUCH)) &&
      overlap(text.box, other.box))
    return { lines, fills, texts }
  }

  /** Everything on the page a text must clear, as convex shapes: each line as its pen draws it, each inked shape, each text. */
  private obstaclesOf(): Index<Obstacle> {
    if (this.obstacles !== null) return this.obstacles
    const items: Obstacle[] = []
    for (const line of this.page.lines) {
      const seen = clippedSegment(line.a, line.b, line.clip)
      if (seen === null) continue
      const points = strokeShape(seen[0], seen[1], line.width)
      items.push({ points, box: boxOf(points), of: line, tag: line.tag })
    }
    for (const fill of this.page.fills) {
      const points = hull(fill.points)
      if (points.length >= 3) items.push({ points, box: boxOf(points), of: fill, tag: fill.tag })
    }
    for (const text of this.page.texts) items.push({ points: text.box, box: boxOf(text.box), of: text, tag: text.tag })
    this.obstacles = new Index(items, items.map((item) => item.box))
    return this.obstacles
  }

  /**
   * The shortest move straight up, down, left or right, in whole tenths of a millimetre, that
   * clears a text of everything on its page and keeps it in the area; null when none does. A tag
   * moves with its box.
   */
  clearMove(text: PrintedText): { readonly way: Way; readonly by: number } | null {
    const all = this.obstaclesOf()
    const own = (item: Obstacle): boolean => item.of === text || sameTag(item.tag, text.tag)
    const mover = hull([...text.box, ...all.items.filter((item) => item.of !== text && sameTag(item.tag, text.tag)).flatMap((item) => item.points)])
    const start = boxOf(mover)
    const reach = this.area === null ? 1000 : Math.max(this.area.maxX - this.area.minX, this.area.maxY - this.area.minY)
    let best: { way: Way; by: number } | null = null
    for (const [way, d] of WAYS) {
      const swept: Box = {
        minX: Math.min(start.minX, start.minX + d.x * reach), maxX: Math.max(start.maxX, start.maxX + d.x * reach),
        minY: Math.min(start.minY, start.minY + d.y * reach), maxY: Math.max(start.maxY, start.maxY + d.y * reach),
      }
      const spans = all.near(swept).filter((item) => !own(item)).flatMap((item) => {
        const span = blocked(mover, item.points, d)
        return span === null || span[1] <= 0 ? [] : [span]
      })
      const inSpans = (t: number): (readonly [number, number])[] => spans.filter(([lo, hi]) => lo < t - NOISE && t < hi - NOISE)
      // The first tenth past every stretch it would sit in.
      let by = TENTH
      for (let round = 0; round <= spans.length && inSpans(by).length > 0; round++) by = Math.ceil(Math.max(...inSpans(by).map(([, hi]) => hi)) / TENTH - NOISE) * TENTH
      if (inSpans(by).length > 0) continue
      const at: Box = { minX: start.minX + d.x * by, maxX: start.maxX + d.x * by, minY: start.minY + d.y * by, maxY: start.maxY + d.y * by }
      if (this.area !== null && (at.minX < this.area.minX || at.maxX > this.area.maxX || at.minY < this.area.minY || at.maxY > this.area.maxY)) continue
      if (best === null || by < best.by - NOISE) best = { way, by }
    }
    return best
  }
}

/** What a text is over, in words: the texts by their words, the lines by what they draw. */
function overSaid(over: Over): Value {
  const parts: Value[] = over.texts.slice(0, 2).map((other) => said('ci.over.text', { text: name(other.text) }))
  if (over.texts.length > 2) parts.push(said('ci.over.texts', { count: over.texts.length - 2 }))
  const kinds = [...new Set(over.lines.map((line) => lineKind(line.parts)))]
  if (over.lines.length > 0) {
    const kind = kinds.length === 1 && kinds[0] !== 'line' ? kinds[0]! : null
    parts.push(kind !== null ? said(`ci.over.${kind}` as MessageKey) : over.lines.length === 1 ? said('ci.over.aLine') : said('ci.over.line', { count: over.lines.length }))
  }
  if (over.fills > 0) parts.push(said('ci.over.fill'))
  return parts.length === 1 ? parts[0]! : joined(parts, 'join.comma', 'join.and')
}

/** SHT-78: the texts of a printed page that `sheet/text-over-line` finds over something, in drawing order, each with what it is over. */
export function textsOver(page: PrintedPage): { readonly text: PrintedText; readonly over: Over }[] {
  const read = new Sheet(page)
  return read.texts.flatMap((text, i) => {
    const over = read.over(text, read.texts.slice(0, i))
    return over.lines.length + over.fills + over.texts.length === 0 ? [] : [{ text, over }]
  })
}

function overLines(sheet: CiSheet): CiFinding[] {
  const read = new Sheet(sheet.printed)
  const out: CiFinding[] = []
  read.texts.forEach((text, i) => {
    const over = read.over(text, read.texts.slice(0, i))
    if (over.lines.length + over.fills + over.texts.length === 0) return
    const move = read.clearMove(text)
    out.push(finding({
      code: 'sheet/text-over-line',
      severity: SHEET_LAYOUT_SEVERITY,
      where: [sheetWhere(sheet)],
      about: sheetLabel(sheet),
      found: words('ci.found.textOver', { text: name(text.text), over: overSaid(over) }),
      fits: move === null ? words('ci.fits.textNoRoom') : words('ci.fits.textMove', { by: paperMm(move.by), way: said(`ci.way.${move.way}`) }),
      fix: fixOf('sheet/text-over-line'),
    }))
  })
  return out
}

function tooSmall(sheet: CiSheet): CiFinding[] {
  const least = limit('sheetTextLeast')
  const byHeight = new Map<string, { height: number; texts: string[] }>()
  for (const text of sheet.printed.texts) {
    // Half a hundredth under is the rounding of a size worked out through a drawing's scale.
    if (text.height >= least - 0.005) continue
    const key = JSON.stringify(paperMm(text.height, least))
    const kept = byHeight.get(key)
    if (kept === undefined) byHeight.set(key, { height: text.height, texts: [text.text] })
    else kept.texts.push(text.text)
  }
  return [...byHeight.values()].map(({ height, texts }) => finding({
    code: 'sheet/text-small',
    severity: SHEET_LAYOUT_SEVERITY,
    where: [sheetWhere(sheet)],
    about: sheetLabel(sheet),
    found: words('ci.found.textSmall', { texts: textsSaid(texts), height: paperMm(height, least), least: paperMm(least) }),
    fits: words('ci.fits.textSmall', { least: paperMm(least) }),
    fix: fixOf('sheet/text-small', { least: paperMm(least) }),
  }))
}

export const sheetTextCheck: CiCheck = {
  name: words('ci.check.sheetText'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    if (sheets === null) return []
    return sheets.flatMap((sheet) => [...overLines(sheet), ...tooSmall(sheet)])
  },
}
