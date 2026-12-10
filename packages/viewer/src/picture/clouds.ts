/**
 * SHT-74: a revision cloud, as a drawing office marks what changed since the last issue: a
 * scalloped outline round a box, its arcs bulging outward, and the revision's letter in a
 * triangle at the box's top right corner. Drawn in the caller's units (paper millimetres on a
 * sheet, y down); what changed and where is worked out by the caller.
 *
 * Pure: no DOM, no React.
 */
import { lengthText } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** A box in the drawing's units, y down. */
export interface CloudBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface CloudStyle {
  readonly ink: string
  readonly paper: string
  readonly font: string
  /** The outline's line width. */
  readonly line: number
  /** How long one arc of the outline is, about: each side is cut into whole arcs near it. */
  readonly arc: number
  /** The side of the triangle. */
  readonly triangle: number
  /** The letter's size. */
  readonly text: number
}

const n = (value: number): string => lengthText(value)

/** How far an arc bulges out from its chord, as a share of the chord. */
const BULGE = 0.4

/** The scalloped outline round a box: each side cut into equal arcs, clockwise as the page reads it, each bulging out. */
export function cloudPath(box: CloudBox, arc: number): string {
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ]
  let d = `M${n(corners[0]!.x)},${n(corners[0]!.y)}`
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % 4]!
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const count = Math.max(1, Math.round(length / arc))
    // Outward of a side walked clockwise on a page whose y runs down: its direction turned left.
    const out = length === 0 ? { x: 0, y: 0 } : { x: (to.y - from.y) / length, y: -(to.x - from.x) / length }
    const bulge = (length / count) * BULGE
    for (let k = 0; k < count; k++) {
      const a = { x: from.x + ((to.x - from.x) * k) / count, y: from.y + ((to.y - from.y) * k) / count }
      const b = { x: from.x + ((to.x - from.x) * (k + 1)) / count, y: from.y + ((to.y - from.y) * (k + 1)) / count }
      const control = { x: (a.x + b.x) / 2 + out.x * 2 * bulge, y: (a.y + b.y) / 2 + out.y * 2 * bulge }
      d += `Q${n(control.x)},${n(control.y)} ${n(b.x)},${n(b.y)}`
    }
  })
  return `${d}Z`
}

/** The cloud round a box and its letter in a triangle at the top right corner, standing on the corner. */
export function revisionCloudNodes(box: CloudBox, letter: string, style: CloudStyle): SvgNode[] {
  const side = style.triangle
  const rise = (side * Math.sqrt(3)) / 2
  // The triangle's foot on the box's top edge, its right end past the corner by a third of a side.
  const right = box.x + box.width + side / 3
  const foot = box.y
  const points = [[right - side / 2, foot - rise], [right, foot], [right - side, foot]] as const
  return [
    el('path', { 'data-part': 'revision-cloud', 'data-letter': letter, d: cloudPath(box, style.arc), fill: 'none', stroke: style.ink, 'stroke-width': n(style.line), 'stroke-linejoin': 'round' }),
    el('g', { 'data-part': 'revision-triangle', 'data-letter': letter }, [
      el('polygon', { points: points.map(([x, y]) => `${n(x)},${n(y)}`).join(' '), fill: style.paper, stroke: style.ink, 'stroke-width': n(style.line), 'stroke-linejoin': 'round' }),
      el('text', { x: n(right - side / 2), y: n(foot - rise / 3 + style.text * 0.36), fill: style.ink, 'font-family': style.font, 'font-size': n(style.text), 'font-weight': 600, 'text-anchor': 'middle' }, [letter]),
    ]),
  ]
}
