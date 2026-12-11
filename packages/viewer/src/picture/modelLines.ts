/**
 * An elevation's and a section's lines from the exact hidden-line drawing of the building's 3D
 * model, when the picture is given the line crate to draw with (its `lines` option): every edge
 * seen, once, each where the model has it, cut where a nearer part hides it.
 *
 * The picture keeps its own fills, tones, hatches, marks and words, laid farthest first as
 * before; the edges of the faces are taken off them (`withoutEdges`) and drawn from the model
 * instead, over the fills, each with the pen its role takes (`lines/weights`). Without the
 * crate, for a state of the plan other than as built, or when the crate refuses the drawing, the
 * picture is as it was.
 *
 * Pure: no DOM, no React.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { PlanState, SectionLine } from '@ongrid/floorplan/geometry'
import { drawView, viewScene, type SetView, type ViewScene } from '@ongrid/floorplan/lines/views'
import { SceneError, type SyncLines } from '@ongrid/floorplan/lines/views/drawer'
import { cutsStructure, weighLines, type LineRole, type WeighedLine } from '@ongrid/floorplan/lines/weights'
import { joinedCuts } from '@ongrid/floorplan/lines/hatch'
import type { Box, DrawnFigure, FigureSettings } from '@ongrid/floorplan/figures/types'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import { lengthText } from './look'
import type { LinePart, Look } from './look'
import type { SvgChild, SvgNode } from './svgNode'
import { el } from './svgNode'

/** The line crate a picture draws its edges with, or none to draw them as before. */
export type ModelLines = SyncLines | null

/** The crate to draw with: the one given, as built only. */
export function modelLinesFor(asked: ModelLines | undefined, state: PlanState | undefined): SyncLines | null {
  if (state !== undefined && state !== 'after') return null
  return asked ?? null
}

/** Each plan's scene, laid once for all its pictures: a sheet's elevations and sections share it. */
const laid = new WeakMap<FloorPlan, ViewScene>()

/**
 * A view's lines, weighed, in the picture's metres; null when the model cannot be drawn, so the
 * picture draws as before.
 */
export function modelLines(plan: FloorPlan, view: SetView, drawer: SyncLines): WeighedLine[] | null {
  try {
    let scene = laid.get(plan)
    if (scene === undefined) {
      scene = viewScene(plan)
      laid.set(plan, scene)
    }
    const drawn = drawView(plan, view, drawer, { scene })
    // The walls, slabs and roofs cut together are one shape, as the drafting has it: no line at their joints.
    const lines = view.kind === 'section' || view.kind === 'plan' ? joinedCuts(drawn.lines, cutsStructure) : drawn.lines
    return weighLines(lines, view.kind)
  } catch (error) {
    // A refusal draws the picture as before; anything else is a fault, and is not hidden.
    if (error instanceof SceneError) return null
    throw error
  }
}

/**
 * The lines with what lies inside any of the boxes taken out: the part of a line hidden by
 * something drawn in front of it that the model does not have. A line along a box's side is kept.
 */
export function linesOutside(lines: readonly WeighedLine[], boxes: readonly Box[]): WeighedLine[] {
  if (boxes.length === 0) return [...lines]
  const out: WeighedLine[] = []
  for (const line of lines) {
    let piece: (readonly [number, number])[] = []
    const end = (): void => {
      if (piece.length >= 2) out.push({ ...line, points: piece })
      piece = []
    }
    for (let k = 1; k < line.points.length; k++) {
      const [a, b] = [line.points[k - 1]!, line.points[k]!]
      // Where the segment runs inside each box, as shares of its length (Liang and Barsky's clipping).
      const inside: [number, number][] = []
      for (const box of boxes) {
        let [t0, t1] = [0, 1]
        const d = [b[0] - a[0], b[1] - a[1]]
        const tests: [number, number][] = [[-d[0]!, a[0] - box[0]], [d[0]!, box[2] - a[0]], [-d[1]!, a[1] - box[1]], [d[1]!, box[3] - a[1]]]
        let hit = true
        for (const [p, q] of tests) {
          // Strictly inside: a line on a side, or touching one, is not hidden.
          if (p === 0) {
            if (q <= 0) hit = false
            continue
          }
          const t = q / p
          if (p < 0) t0 = Math.max(t0, t)
          else t1 = Math.min(t1, t)
        }
        if (hit && t1 > t0) inside.push([t0, t1])
      }
      inside.sort((x, y) => x[0] - y[0])
      const at = (t: number): readonly [number, number] => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
      let t = 0
      for (const [from, to] of inside) {
        if (from > t) {
          if (piece.length === 0) piece.push(at(t))
          piece.push(at(from))
        }
        if (to > t) {
          end()
          t = to
        }
      }
      if (t < 1) {
        if (piece.length === 0) piece.push(at(t))
        piece.push(b)
      }
    }
    end()
  }
  return out
}

/** The part of the look each role is drawn with. */
const ROLE_PART: Readonly<Record<LineRole, LinePart>> = {
  cut: 'wallOutline',
  near: 'elevationNear',
  back: 'elevationBack',
  far: 'elevationFar',
  opening: 'elevationOpening',
  hidden: 'elevationOpening',
  figure: 'elevationOpening',
}

/** The lines as paths, one for each role and ink: y up on the model, down on the picture. */
export function modelLineNodes(lines: readonly WeighedLine[], part: string, width: (part: LinePart) => number, ink: (line: WeighedLine) => string, dash: readonly number[]): SvgNode {
  const groups = new Map<string, { role: LineRole; ink: string; d: string[] }>()
  for (const line of lines) {
    if (line.points.length < 2) continue
    const colour = ink(line)
    const key = `${line.role} ${colour}`
    const group = groups.get(key) ?? { role: line.role, ink: colour, d: [] }
    group.d.push(line.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${lengthText(p[0])},${lengthText(-p[1])}`).join(''))
    groups.set(key, group)
  }
  const order: readonly LineRole[] = ['far', 'back', 'hidden', 'opening', 'near', 'cut', 'figure']
  const paths = [...groups.values()]
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || (a.ink < b.ink ? -1 : a.ink > b.ink ? 1 : 0))
    .map((g) =>
      el('path', {
        'data-part': `${part}-${g.role}`,
        d: g.d.join(''),
        fill: 'none',
        stroke: g.ink,
        'stroke-width': lengthText(width(ROLE_PART[g.role])),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        ...(g.role === 'hidden' ? { 'stroke-dasharray': dash.map(lengthText).join(' ') } : {}),
      })
    )
  return el('g', { 'data-part': part }, paths)
}

/**
 * The nodes with the edges the model draws taken off: each node `strip` names loses its stroke
 * and keeps its fill; a node `drop` names is left out. The rest stand as they were.
 */
export function withoutEdges(nodes: readonly SvgChild[], strip: (node: SvgNode, parent: SvgNode | null) => boolean, drop: (node: SvgNode) => boolean = () => false, parent: SvgNode | null = null): SvgChild[] {
  const out: SvgChild[] = []
  for (const node of nodes) {
    if (typeof node === 'string') {
      out.push(node)
      continue
    }
    if (drop(node)) continue
    const children = withoutEdges(node.children, strip, drop, node)
    const attrs = strip(node, parent) && node.attrs['stroke'] !== undefined ? { ...node.attrs, stroke: 'none' } : node.attrs
    out.push({ ...node, attrs, children })
  }
  return out
}

/** Scale figures as paths: filled with the paper (`white`), a light tone (`tone`) or an outline only (`line`), always with the finest pen. */
export function figureNodes(figures: readonly DrawnFigure[], treatment: FigureSettings['treatment'], look: Look, width: number): SvgNode | null {
  if (figures.length === 0) return null
  const fill = treatment === 'white' ? look.colors.paper : treatment === 'tone' ? look.colors.dimension : 'none'
  return el(
    'g',
    { 'data-part': 'figures' },
    figures.map((f) =>
      el('path', {
        'data-part': 'figure',
        'data-slot': f.slot,
        'data-recipe': f.recipe,
        d: f.rings.map((ring) => `M${ring.map((p) => `${lengthText(p[0])},${lengthText(-p[1])}`).join('L')}Z`).join(''),
        fill,
        ...(treatment === 'tone' ? { 'fill-opacity': 0.35 } : {}),
        'fill-rule': 'evenodd',
        stroke: treatment === 'tone' ? 'none' : look.ink,
        'stroke-width': lengthText(width),
        'stroke-linejoin': 'round',
      })
    )
  )
}

/** A 2D affine map as SVG writes it: x' = a·x + c·y + e, y' = b·x + d·y + f. */
type Affine = readonly [number, number, number, number, number, number]

const IDENTITY: Affine = [1, 0, 0, 1, 0, 0]

/** `m` after `n`: n's map, then m's. */
const after = (m: Affine, n: Affine): Affine => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]

/** An SVG `transform`'s map: translate, scale, rotate and matrix, in their order. */
function transformOf(text: string): Affine {
  let m = IDENTITY
  for (const [, name, list] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = list!.split(/[\s,]+/).filter((s) => s !== '').map(Number)
    let step: Affine = IDENTITY
    if (name === 'translate') step = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]
    else if (name === 'scale') step = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]
    else if (name === 'matrix' && v.length === 6) step = v as unknown as Affine
    else if (name === 'rotate') {
      const t = ((v[0] ?? 0) * Math.PI) / 180
      const [c, s, cx, cy] = [Math.cos(t), Math.sin(t), v[1] ?? 0, v[2] ?? 0]
      step = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]
    }
    m = after(m, step)
  }
  return m
}

const numberOf = (value: unknown, otherwise: number): number => {
  const v = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(v) ? v : otherwise
}

/**
 * The boxes of a picture's words, in its metres with y up as the figures have them: every text
 * (room names, level marks, chains' figures, notes), sized as the labels are sized, through the
 * transforms of the groups it stands in, and the paper a level mark's words stand on.
 */
export function wordBoxes(nodes: readonly SvgChild[], map: Affine = IDENTITY): Box[] {
  const boxes: Box[] = []
  const add = (m: Affine, x0: number, y0: number, x1: number, y1: number): void => {
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [m[0] * x! + m[2] * y! + m[4], m[1] * x! + m[3] * y! + m[5]] as const)
    const xs = corners.map((p) => p[0])
    const ys = corners.map((p) => p[1])
    boxes.push([Math.min(...xs), -Math.max(...ys), Math.max(...xs), -Math.min(...ys)])
  }
  for (const node of nodes) {
    if (typeof node === 'string') continue
    const m = node.attrs['transform'] === undefined ? map : after(map, transformOf(String(node.attrs['transform'])))
    if (node.tag === 'text') {
      const text = node.children.filter((c): c is string => typeof c === 'string').join('')
      if (text.trim() === '') continue
      const size = numberOf(node.attrs['font-size'], 12)
      const wide = estimateTextWidth(text, size)
      const x = numberOf(node.attrs['x'], 0)
      const y = numberOf(node.attrs['y'], 0) + numberOf(node.attrs['dy'], 0)
      const anchor = node.attrs['text-anchor']
      const x0 = anchor === 'middle' ? x - wide / 2 : anchor === 'end' ? x - wide : x
      const middle = node.attrs['dominant-baseline'] === 'middle' || node.attrs['dominant-baseline'] === 'central'
      add(m, x0, middle ? y - size / 2 : y - 0.8 * size, x0 + wide, middle ? y + size / 2 : y + 0.25 * size)
      continue
    }
    if (node.attrs['data-part'] === 'level-backing') {
      const x = numberOf(node.attrs['x'], 0)
      const y = numberOf(node.attrs['y'], 0)
      add(m, x, y, x + numberOf(node.attrs['width'], 0), y + numberOf(node.attrs['height'], 0))
      continue
    }
    boxes.push(...wordBoxes(node.children, m))
  }
  return boxes
}

/** A section's line as the view module asks it. */
export const sectionView = (line: SectionLine): SetView => ({ kind: 'section', line })
