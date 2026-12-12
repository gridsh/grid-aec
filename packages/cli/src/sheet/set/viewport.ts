/**
 * SHT-70 (C51): the plan author's own drawings on the construction set. A viewport holds SVG
 * path data and notes in metres, in its own frame (x to the right, y up from its bottom left
 * corner, as the plan's axes run); the set prints it true to its scale, in the set's four pens,
 * with its title and scale under it, on a page of the family it names after that family's own
 * pages. Nothing Grid draws limits what a model may draw here.
 *
 * The one check made is that a drawing stays in its viewport: every path is read into straight
 * pieces (curves and arcs followed closely) and cut to the frame, and a note whose start lies
 * outside is left off. What was cut or left off is said in the set's report (`notes`), as is a
 * path that is no path data, a viewport too large for the paper at its scale, and a sheet name
 * the set does not have (its viewport goes with the details). Nothing is measured, checked or
 * exported from a viewport.
 *
 * SHT-87: a viewport too large for the paper at its scale is printed at the next usual scale that
 * fits, and the report says which; only one that fits at none is left out, and the report says so.
 *
 * Pure: no file, no canvas.
 */
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan, Viewport, ViewportWeight } from '@ongrid/floorplan/types/floorplan'
import { draftingScaleFor, PEN_WIDTHS } from '@ongrid/floorplan/geometry/drafting'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { inFeet, lead, scaleBarNodes, scaleText, textNode, TEXT_MM, wrap, type MeasureText } from '../drawingSheet'
import { COMMON_SCALES } from '../drawingPapers'
import { IMPERIAL_COMMON } from '../usPapers'
import type { SetContext } from './context'
import { SET_FAMILY_NAMES, type SetFamilyName } from './names'
import { areaOf, framedNodes, type SetArea, type SetPage } from './page'

/** The family a viewport that names none, or a name the set does not have, is printed with. */
export const VIEWPORT_SHEET: SetFamilyName = 'details'
/** How far a curve or an arc may stray from the straight pieces it is read as, in paper millimetres. */
const FLATNESS_MM = 0.05
/** The most straight pieces one curve or arc is read as. */
const PIECES_MOST = 64
/** The space between two drawings on a page, in millimetres. */
const SPACING_MM = 10
/** A dashed path's dash and gap, as many times its pen's width. */
const DASH = [6, 3] as const

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

// ---------------------------------------------------------------------------------------------
// Reading path data

const COMMAND = /[MmLlHhVvCcSsQqTtAaZz]/
const ARGS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

function tokens(d: string): (string | number)[] | null {
  const out: (string | number)[] = []
  const pattern = /([MmLlHhVvCcSsQqTtAaZz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([\s,]+)|(.)/g
  for (const m of d.matchAll(pattern)) {
    if (m[1] !== undefined) out.push(m[1])
    else if (m[2] !== undefined) out.push(Number(m[2]))
    else if (m[4] !== undefined) return null
  }
  return out
}

/** The pieces a cubic or quadratic curve, or an arc, is read as: enough that none strays more than `flat` metres. */
function piecesFor(span: number, flat: number): number {
  if (!(span > 0) || !(flat > 0)) return 1
  return Math.max(1, Math.min(PIECES_MOST, Math.ceil(Math.sqrt(span / flat))))
}

/** An SVG arc from `a` to `b` as points after `a`, by the arc's centre form (SVG's own conversion). */
function arcPoints(a: Vec2, rx0: number, ry0: number, turn: number, large: boolean, sweep: boolean, b: Vec2, flat: number): Vec2[] {
  if (Math.hypot(b.x - a.x, b.y - a.y) <= tolerance('noLength')) return []
  let rx = Math.abs(rx0)
  let ry = Math.abs(ry0)
  if (rx <= tolerance('noLength') || ry <= tolerance('noLength')) return [b]
  const phi = (turn * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (a.x - b.x) / 2
  const dy = (a.y - b.y) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (grow > 1) {
    rx *= Math.sqrt(grow)
    ry *= Math.sqrt(grow)
  }
  const top = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const bottom = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / bottom))
  const cx1 = (k * rx * y1) / ry
  const cy1 = (-k * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (a.x + b.x) / 2
  const cy = sin * cx1 + cos * cy1 + (a.y + b.y) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const start = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  if (sweep && delta < 0) delta += 2 * Math.PI
  const count = piecesFor(Math.abs(delta) * Math.max(rx, ry), flat)
  const out: Vec2[] = []
  for (let i = 1; i <= count; i++) {
    const t = start + (delta * i) / count
    if (i === count) out.push(b)
    else out.push({ x: cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, y: cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos })
  }
  return out
}

/**
 * SVG path data as polylines of points, in the data's own units, every curve and arc followed by
 * straight pieces no more than `flat` away from it. Null when the data cannot be read.
 */
export function pathPolylines(d: string, flat: number): Vec2[][] | null {
  const list = tokens(d)
  if (list === null) return null
  const lines: Vec2[][] = []
  let line: Vec2[] = []
  let at: Vec2 = { x: 0, y: 0 }
  let start: Vec2 = at
  let control: Vec2 | null = null
  let lastCommand = ''
  let i = 0
  const end = (): void => {
    if (line.length > 1) lines.push(line)
    line = []
  }
  const to = (p: Vec2): void => {
    if (line.length === 0) line.push(at)
    line.push(p)
    at = p
  }
  while (i < list.length) {
    const head = list[i]
    if (typeof head !== 'string' || !COMMAND.test(head)) return null
    i++
    let command = head
    do {
      const upper = command.toUpperCase()
      const relative = command !== upper
      const count = ARGS[upper]!
      const args = list.slice(i, i + count)
      if (args.length < count || args.some((value) => typeof value !== 'number' || !Number.isFinite(value))) return null
      i += count
      const v = args as number[]
      const point = (x: number, y: number): Vec2 => (relative ? { x: at.x + x, y: at.y + y } : { x, y })
      switch (upper) {
        case 'M': {
          end()
          at = point(v[0]!, v[1]!)
          start = at
          control = null
          // Pairs after a move are lines.
          command = relative ? 'l' : 'L'
          break
        }
        case 'L': to(point(v[0]!, v[1]!)); control = null; break
        case 'H': to({ x: relative ? at.x + v[0]! : v[0]!, y: at.y }); control = null; break
        case 'V': to({ x: at.x, y: relative ? at.y + v[0]! : v[0]! }); control = null; break
        case 'C':
        case 'S': {
          const from = at
          const c1: Vec2 = upper === 'C' ? point(v[0]!, v[1]!) : control !== null && /[CcSs]/.test(lastCommand) ? { x: 2 * at.x - control.x, y: 2 * at.y - control.y } : at
          const c2 = upper === 'C' ? point(v[2]!, v[3]!) : point(v[0]!, v[1]!)
          const p = upper === 'C' ? point(v[4]!, v[5]!) : point(v[2]!, v[3]!)
          const count = piecesFor(Math.hypot(c1.x - from.x, c1.y - from.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(p.x - c2.x, p.y - c2.y), flat)
          for (let k = 1; k <= count; k++) {
            const t = k / count
            const u = 1 - t
            to(k === count ? p : { x: u * u * u * from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p.x, y: u * u * u * from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p.y })
          }
          control = c2
          break
        }
        case 'Q':
        case 'T': {
          const from = at
          const c: Vec2 = upper === 'Q' ? point(v[0]!, v[1]!) : control !== null && /[QqTt]/.test(lastCommand) ? { x: 2 * at.x - control.x, y: 2 * at.y - control.y } : at
          const p = upper === 'Q' ? point(v[2]!, v[3]!) : point(v[0]!, v[1]!)
          const count = piecesFor(Math.hypot(c.x - from.x, c.y - from.y) + Math.hypot(p.x - c.x, p.y - c.y), flat)
          for (let k = 1; k <= count; k++) {
            const t = k / count
            const u = 1 - t
            to(k === count ? p : { x: u * u * from.x + 2 * u * t * c.x + t * t * p.x, y: u * u * from.y + 2 * u * t * c.y + t * t * p.y })
          }
          control = c
          break
        }
        case 'A': {
          const p = point(v[5]!, v[6]!)
          for (const q of arcPoints(at, v[0]!, v[1]!, v[2]!, v[3] !== 0, v[4] !== 0, p, flat)) to(q)
          at = p
          control = null
          break
        }
        case 'Z': {
          if (line.length > 0) to(start)
          end()
          at = start
          control = null
          break
        }
      }
      lastCommand = command
      // A close takes no numbers: numbers after it start no command.
      if (count === 0) break
    } while (i < list.length && typeof list[i] === 'number')
  }
  end()
  return lines
}

// ---------------------------------------------------------------------------------------------
// Cutting to the frame

/** A segment cut to the box from (0, 0) to (w, h), as the share of it kept (Liang and Barsky), or null when none is. */
function keptShare(a: Vec2, b: Vec2, w: number, h: number): readonly [number, number] | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const slack = tolerance('noLength')
  let t0 = 0
  let t1 = 1
  for (const [p, q] of [[-dx, a.x + slack], [dx, w + slack - a.x], [-dy, a.y + slack], [dy, h + slack - a.y]] as const) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return null
  }
  return [t0, t1]
}

/** What cutting a drawing to its frame did. */
export interface FrameCut {
  /** The pieces kept, in metres of the frame. */
  readonly lines: Vec2[][]
  /** Whether anything was cut off. */
  readonly cut: boolean
}

/** Polylines cut to the frame from (0, 0) to (width, height): the parts inside, and whether anything was left outside. */
export function cutToFrame(lines: readonly (readonly Vec2[])[], width: number, height: number): FrameCut {
  const out: Vec2[][] = []
  let cut = false
  // A point found within the slack of an edge is put on it.
  const along = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: Math.max(0, Math.min(width, a.x + (b.x - a.x) * t)), y: Math.max(0, Math.min(height, a.y + (b.y - a.y) * t)) })
  for (const line of lines) {
    let current: Vec2[] = []
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]!
      const b = line[i + 1]!
      const kept = keptShare(a, b, width, height)
      if (kept === null) {
        cut = true
        if (current.length > 1) out.push(current)
        current = []
        continue
      }
      const [t0, t1] = kept
      if (t0 > 0) {
        cut = true
        if (current.length > 1) out.push(current)
        current = [along(a, b, t0)]
      } else if (current.length === 0) current = [along(a, b, 0)]
      current.push(along(a, b, t1))
      if (t1 < 1) {
        cut = true
        out.push(current)
        current = []
      }
    }
    if (current.length > 1) out.push(current)
  }
  return { lines: out, cut }
}

// ---------------------------------------------------------------------------------------------
// Drawing

/** A viewport as the set draws it: its size on paper, and its elements with its top left at (x, y). */
export interface DrawnViewport {
  readonly id: string
  readonly width: number
  readonly height: number
  readonly nodes: (x: number, y: number) => SvgNode[]
  /** What the set's report says of it: each sentence. */
  readonly said: readonly string[]
}

/** The pen of a weight at a scale, in paper millimetres: the drafting standard's for that scale (`drafting.ts`). */
export function viewportPen(weight: ViewportWeight, scale: number): number {
  return PEN_WIDTHS[draftingScaleFor(scale)][weight]
}

/** A viewport laid out: its paths read and cut to its frame, its notes kept or left off, true to its scale. */
export function drawnViewport(viewport: Viewport, measure: MeasureText, language: Language): DrawnViewport {
  const k = 1000 / viewport.scale
  const width = viewport.width * k
  const height = viewport.height * k
  const flat = (FLATNESS_MM * viewport.scale) / 1000
  const said: string[] = []
  let cutPaths = 0
  let unread = 0
  const drawn: { lines: Vec2[][]; weight: ViewportWeight; dashed: boolean }[] = []
  for (const path of viewport.paths ?? []) {
    const lines = pathPolylines(path.d, flat)
    if (lines === null) {
      unread++
      continue
    }
    const kept = cutToFrame(lines, viewport.width, viewport.height)
    if (kept.cut) cutPaths++
    drawn.push({ lines: kept.lines, weight: path.weight ?? 'fine', dashed: path.dashed === true })
  }
  const notes = (viewport.notes ?? []).filter((note) => {
    const [x, y] = note.at
    const slack = tolerance('noLength')
    return x >= -slack && y >= -slack && x <= viewport.width + slack && y <= viewport.height + slack
  })
  const notesOff = (viewport.notes ?? []).length - notes.length
  const title = JSON.stringify(viewport.title)
  if (cutPaths > 0) said.push(say(language, 'sheet.set.viewport.clipped', { title, count: cutPaths }))
  if (notesOff > 0) said.push(say(language, 'sheet.set.viewport.notesOff', { title, count: notesOff }))
  if (unread > 0) said.push(say(language, 'sheet.set.viewport.unread', { title, count: unread }))
  const scale = scaleText(viewport.scale)
  const titleLines = wrap(measure, viewport.title, TEXT_MM.caption, Math.max(width, 40))
  return {
    id: viewport.id,
    width,
    height: height + 2 + titleLines.length * lead(TEXT_MM.caption) + lead(TEXT_MM.note),
    said,
    nodes: (x, y) => {
      const paper = (p: Vec2): string => `${n(x + p.x * k)},${n(y + height - p.y * k)}`
      const paths = drawn.flatMap((one) => {
        const pen = viewportPen(one.weight, viewport.scale)
        const d = one.lines.map((line) => line.map((p, i) => `${i === 0 ? 'M' : 'L'}${paper(p)}`).join('')).join('')
        if (d === '') return []
        return [el('path', {
          'data-part': 'viewport-path',
          'data-weight': one.weight,
          d,
          fill: 'none',
          stroke: '#000000',
          'stroke-width': n(pen),
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          ...(one.dashed ? { 'stroke-dasharray': `${n(DASH[0] * pen)} ${n(DASH[1] * pen)}` } : {}),
        })]
      })
      const noteNodes = notes.map((note) => textNode(x + note.at[0] * k, y + height - note.at[1] * k, TEXT_MM.note, note.text, { 'data-part': 'viewport-note' }))
      const under = y + height + 2
      const titled = titleLines.map((line, i) => textNode(x, under + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'font-weight': 600, 'data-part': 'viewport-title' }))
      const scaleNode = textNode(x, under + titleLines.length * lead(TEXT_MM.caption) + lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, say(language, 'sheet.set.viewport.scale', { scale }), { 'data-part': 'viewport-scale' })
      return [el('g', { 'data-part': 'viewport', 'data-viewport': viewport.id, 'data-scale': viewport.scale, 'data-width': n(width), 'data-height': n(height) }, [...paths, ...noteNodes, ...titled, scaleNode])]
    },
  }
}

/** The family a viewport is printed with: the one it names, else the details. */
export function viewportFamily(viewport: Pick<Viewport, 'sheet'>): SetFamilyName {
  const named = viewport.sheet
  return named !== undefined && (SET_FAMILY_NAMES as readonly string[]).includes(named) ? (named as SetFamilyName) : VIEWPORT_SHEET
}

/** Drawings laid out on an area, row by row, in order: each page's, with the drawings too large for an empty page apart. */
export function packed<T extends { readonly width: number; readonly height: number }>(items: readonly T[], area: Pick<SetArea, 'width' | 'height'>, spacing = SPACING_MM): { pages: { item: T; x: number; y: number }[][]; tooLarge: T[] } {
  const pages: { item: T; x: number; y: number }[][] = []
  const tooLarge: T[] = []
  let page: { item: T; x: number; y: number }[] = []
  let x = 0
  let y = 0
  let row = 0
  for (const item of items) {
    if (item.width > area.width + tolerance('noLength') || item.height > area.height + tolerance('noLength')) {
      tooLarge.push(item)
      continue
    }
    if (x > 0 && x + item.width > area.width) {
      x = 0
      y += row + spacing
      row = 0
    }
    if (y + item.height > area.height) {
      pages.push(page)
      page = []
      x = 0
      y = 0
      row = 0
    }
    page.push({ item, x, y })
    x += item.width + spacing
    row = Math.max(row, item.height)
  }
  if (page.length > 0) pages.push(page)
  return { pages, tooLarge }
}

/** How much of a page's foot a scale bar takes, in millimetres. */
const BAR_SPACE_MM = 8

/**
 * SHT-70: a page drawn to one scale carries a scale bar at the foot of its drawing area, as every
 * sheet of the set drawn to a scale does: the area left for the drawings, and the bar's elements.
 */
export function withScaleBar(area: SetArea, scale: number | null, plan: FloorPlan, language: Language): { area: SetArea; bar: SvgNode[] } {
  const left: SetArea = { ...area, height: area.height - BAR_SPACE_MM }
  if (scale === null) return { area: left, bar: [] }
  return { area: left, bar: scaleBarNodes(scale, area.x, area.y + area.height - BAR_SPACE_MM + 2, language, inFeet(plan)).nodes }
}

/**
 * The pages a family's viewports are printed on, after the family's own, and what the set's
 * report says of them. The pages carry the family's name, so they are numbered in its series.
 */
export function viewportPages(context: SetContext, family: SetFamilyName, viewports: readonly Viewport[]): { pages: SetPage[]; said: string[] } {
  const { language, measure, paper } = context
  const said: string[] = []
  const mine = viewports.filter((viewport) => viewportFamily(viewport) === family)
  if (mine.length === 0) return { pages: [], said }
  for (const viewport of mine) {
    if (viewport.sheet !== undefined && viewport.sheet !== family) said.push(say(language, 'sheet.set.viewport.sheetUnknown', { title: JSON.stringify(viewport.title), sheet: JSON.stringify(viewport.sheet), family }))
  }
  const first = mine.map((viewport) => drawnViewport(viewport, measure, language))
  const title = (items: readonly DrawnViewport[], from: readonly Viewport[]): string => {
    const titles = items.map((item) => from.find((viewport) => viewport.id === item.id)!.title)
    return titles.length === 1 ? titles[0]! : say(language, 'sheet.set.viewport.page', { titles: titles.join(', ') })
  }
  const probe = context.block(title(first, mine), null)
  const { area } = withScaleBar(areaOf(paper, probe), null, context.loaded.plan, language)
  // SHT-87: a viewport that does not fit the paper at its scale falls to the next usual scale that does.
  const ladder: readonly number[] = inFeet(context.loaded.plan) ? IMPERIAL_COMMON : COMMON_SCALES
  const fits = (item: DrawnViewport): boolean => item.width <= area.width + tolerance('noLength') && item.height <= area.height + tolerance('noLength')
  const effective = mine.map((viewport, i) => {
    if (fits(first[i]!)) return viewport
    for (const scale of ladder.filter((one) => one > viewport.scale)) {
      const fallen = { ...viewport, scale }
      if (!fits(drawnViewport(fallen, measure, language))) continue
      said.push(say(language, 'sheet.set.viewport.scaleFall', { title: JSON.stringify(viewport.title), from: scaleText(viewport.scale), to: scaleText(scale), paper: paper.name }))
      return fallen
    }
    return viewport
  })
  const drawn = effective.map((viewport, i) => (viewport === mine[i] ? first[i]! : drawnViewport(viewport, measure, language)))
  const { pages, tooLarge } = packed(drawn, area)
  for (const item of tooLarge) {
    const viewport = effective.find((one) => one.id === item.id)!
    said.push(say(language, 'sheet.set.viewport.tooLarge', { title: JSON.stringify(viewport.title), scale: scaleText(viewport.scale), paper: paper.name }))
  }
  for (const item of drawn) if (!tooLarge.includes(item)) said.push(...item.said)
  const out = pages.map((placed) => {
    const items = placed.map((one) => one.item)
    const pageTitle = title(items, effective)
    const scales = [...new Set(placed.map((one) => effective.find((viewport) => viewport.id === one.item.id)!.scale))]
    const scale = scales.length === 1 ? scaleText(scales[0]!) : say(language, 'sheet.set.viewport.scales')
    const bar = withScaleBar(areaOf(paper, probe), scales.length === 1 ? scales[0]! : null, context.loaded.plan, language).bar
    const content = [...placed.flatMap((one) => one.item.nodes(area.x + one.x, area.y + one.y)), ...bar]
    return {
      family,
      title: pageTitle,
      scale,
      ...(scales.length === 1 ? { ratio: scales[0]! } : {}),
      paper,
      number: '',
      nodes: framedNodes(paper, context.block(pageTitle, scale), content),
    }
  })
  return { pages: out, said }
}
