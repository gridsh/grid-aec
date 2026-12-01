/**
 * CMD-86: the picture of a plan compared with a drawing. The plan is drawn pale with the
 * comparison look through the one drawing function (`planPicture`), framed round the plan and the
 * drawing both; the drawing's wall lines, room outlines and openings go over it in blue, and each
 * difference is ringed in red with its number, as the answer numbers it. Nothing is measured
 * here: the places come from the drawing and the comparison (`against.ts`).
 */
import { computeBounds, type FloorPlan } from '@ongrid/floorplan/geometry'
import { COMPARISON_COLORS, COMPARISON_LOOK, PICTURE_FONT, planPicture } from '@ongrid/viewer/src/picture'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { pictureToPng } from '../draw/drawPlan'
import type { Drawing, P } from '../drawing/model'
import type { DrawingComparison, FloorPair } from './against'

/** The drawing's colour over the pale plan. */
export const DRAWING_BLUE = '#1f5fbf'
const WIDTH = 1200

const pathOf = (pts: readonly P[], closed: boolean): string => `M${pts.map(([x, y]) => `${x.toFixed(4)},${(-y).toFixed(4)}`).join('L')}${closed ? 'Z' : ''}`

export interface AgainstView {
  readonly png: Uint8Array
  readonly width: number
  readonly height: number
  readonly pxPerMetre: number
  readonly floor: string
}

/** The picture of one floor of the comparison, `title` its name for its accessible label. */
export async function againstView(plan: FloorPlan, drawing: Drawing, comparison: DrawingComparison, pair: FloorPair, title: string): Promise<AgainstView> {
  const key = pair.storey
  const rooms = key === null ? [] : drawing.rooms.filter((r) => r.floor === key)
  const walls = key === null ? [] : drawing.walls.filter((w) => w.floor === key)
  const openings = key === null ? [] : drawing.openings.filter((o) => o.floor === key)
  const marks = comparison.differences.filter((d) => d.floor === pair.floor)
  const lines: (readonly [P, P])[] = walls.flatMap((w) => [...w.faces, ...(w.footprint === null ? [] : w.footprint.map((a, i) => [a, w.footprint![(i + 1) % w.footprint!.length]!] as const))])
  const planPoints = plan.walls.filter((w) => (w.floor ?? null) === null || w.floor === pair.floor).flatMap((w) => [{ x: w.start[0], y: w.start[1] }, { x: w.end[0], y: w.end[1] }])
  const drawnPoints = [...lines.flat(), ...rooms.flatMap((r) => r.outline), ...openings.map((o) => o.at), ...marks.map((m) => m.at)].map(([x, y]) => ({ x, y }))
  // Round the walls' axes and the drawing, out past the thickest wall's faces.
  const pad = Math.max(0, ...plan.walls.map((w) => w.thickness ?? 0))
  const box = computeBounds([...planPoints, ...drawnPoints])
  const frame = computeBounds([{ x: box.min.x - pad, y: box.min.y - pad }, { x: box.max.x + pad, y: box.max.y + pad }])
  const base = planPicture(plan, { floor: pair.floor, width: WIDTH, look: COMPARISON_LOOK, ...(frame.width > 0 && frame.height > 0 ? { frame } : {}) })
  const mpp = base.view.width / base.width
  const px = (n: number): number => n * mpp
  const nodes: SvgNode[] = []
  if (lines.length > 0) nodes.push(el('path', { d: lines.map((l) => pathOf(l, false)).join(''), fill: 'none', stroke: DRAWING_BLUE, 'stroke-width': px(1.5), 'stroke-linecap': 'round' }))
  if (rooms.length > 0) nodes.push(el('path', { d: rooms.map((r) => pathOf(r.outline, true)).join(''), fill: 'none', stroke: DRAWING_BLUE, 'stroke-width': px(1), 'stroke-dasharray': `${px(5)} ${px(4)}`, opacity: 0.8 }))
  for (const o of openings) {
    const [x, y] = o.at
    if (o.along === null) nodes.push(el('circle', { cx: x, cy: -y, r: px(4), fill: DRAWING_BLUE }))
    else {
      const h = o.width / 2
      nodes.push(el('line', { x1: x - o.along[0] * h, y1: -(y - o.along[1] * h), x2: x + o.along[0] * h, y2: -(y + o.along[1] * h), stroke: DRAWING_BLUE, 'stroke-width': px(4), opacity: 0.6 }))
    }
  }
  for (const m of marks) {
    const [x, y] = m.at
    nodes.push(el('circle', { cx: x, cy: -y, r: px(11), fill: '#ffffff', 'fill-opacity': 0.85, stroke: COMPARISON_COLORS.removed, 'stroke-width': px(2) }))
    nodes.push(el('text', { x, y: -y + px(4), 'text-anchor': 'middle', 'font-family': PICTURE_FONT, 'font-size': px(11), 'font-weight': 'bold', fill: COMPARISON_COLORS.removed }, [String(m.n)]))
  }
  // The key, in the top left corner: the plan pale, the drawing blue, each difference ringed.
  const kx = base.view.x + px(12)
  const ky = base.view.y + px(18)
  nodes.push(el('rect', { x: kx - px(6), y: ky - px(14), width: px(330), height: px(22), fill: '#ffffff', 'fill-opacity': 0.9 }))
  nodes.push(el('text', { x: kx, y: ky, 'font-family': PICTURE_FONT, 'font-size': px(12), fill: '#333333' }, [
    el('tspan', { fill: '#9c998f' }, ['plan (pale)']),
    '  ',
    el('tspan', { fill: DRAWING_BLUE }, ['drawing (blue)']),
    '  ',
    el('tspan', { fill: COMPARISON_COLORS.removed }, ['differences (red, numbered)']),
  ]))
  const picture = { ...base, nodes: [...base.nodes, ...nodes], title }
  const png = await pictureToPng(picture)
  return { png, width: picture.width, height: picture.height, pxPerMetre: 1 / mpp, floor: pair.floor }
}
