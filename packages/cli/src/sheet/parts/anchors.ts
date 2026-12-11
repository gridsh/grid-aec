/**
 * SHT-79: where a plan part's layers fall, in part millimetres, for a page to annotate next to:
 * read from the elements drawn, where they were drawn (a room's name as placed, a chain's figure
 * where it stands, a grid's bubble past the chains), and from the floor's drawing for what is
 * there whether drawn or not (each room's label point and area, each opening's box and mark).
 * Pure: the part's elements and the floor's drawing in, plain data out.
 */
import type { PlanDrawing, Vec2 } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import type { ChainDimension } from './chains'
import type { ChainKind, ChainSide, PartBox, PartPoint, PlanAnchors } from './contract'
import { pathPoints } from './ink'
import type { ResolvedLayers } from './planPart'
import { apply, applyDirection, fine, andThen, transformOf, type Matrix } from './transform'

export interface Seen {
  readonly node: SvgNode
  /** The map from the element's own frame to the part. */
  readonly matrix: Matrix
}

/** Every element of the part with the map from its own frame to the part. */
export function everyElement(nodes: readonly SvgChild[], m: Matrix, into: Seen[] = []): Seen[] {
  for (const node of nodes) {
    if (typeof node === 'string') continue
    const here = andThen(transformOf(node.attrs['transform'] === undefined ? undefined : String(node.attrs['transform'])), m)
    into.push({ node, matrix: here })
    everyElement(node.children, here, into)
  }
  return into
}

const point = (p: Vec2): PartPoint => ({ x: fine(p.x), y: fine(p.y) })
const textOf = (node: SvgNode): string => node.children.filter((child): child is string => typeof child === 'string').join('')
const num = (value: unknown): number => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}
/** A text's anchor on the part: its x and y through its own map. */
const anchorOf = (seen: Seen): PartPoint => point(apply(seen.matrix, { x: num(seen.node.attrs['x']), y: num(seen.node.attrs['y']) }))
const originOf = (seen: Seen): PartPoint => point(apply(seen.matrix, { x: 0, y: 0 }))

function boxOf(points: readonly Vec2[]): PartBox {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x: fine(x), y: fine(y), width: fine(Math.max(...xs) - x), height: fine(Math.max(...ys) - y) }
}

/** What the anchors read besides the elements: the layers drawn, the chains asked and each section's way of looking. */
export interface AnchorContext {
  readonly layers: ResolvedLayers
  readonly chains: readonly ChainDimension[]
  readonly sections: readonly { readonly name: string; readonly look: Vec2 }[]
}

/**
 * The anchors of a plan part. `fromPicture` maps the picture's own frame (plan metres, y down) to
 * the part, `toPart` plan metres (y up).
 */
export function planAnchors(plan: FloorPlan, drawing: PlanDrawing, nodes: readonly SvgNode[], fromPicture: Matrix, toPart: Matrix, context: AnchorContext): PlanAnchors {
  const seen = everyElement(nodes, fromPicture)
  const { layers } = context
  const byKey = new Map(seen.flatMap((s) => (s.node.key === undefined ? [] : [[s.node.key, s] as const])))

  const rooms = drawing.rooms.map((room) => {
    const label = byKey.get(`label:${room.id}`)
    return { id: room.id, name: room.name, label: label === undefined ? point(apply(toPart, room.labelAt)) : originOf(label), area: fine(room.area) }
  })

  const marks = scheduleMarkLabels(surveyPlan(plan)).openings
  const openings = drawing.openings.map((opening) => {
    const stations = opening.path ?? [opening.from, opening.to].map((p) => ({ point: p, normal: opening.normal }))
    const corners = stations.flatMap(({ point: p, normal }) => [-1, 1].map((k) => ({ x: p.x + (k * normal.x * opening.thickness) / 2, y: p.y + (k * normal.y * opening.thickness) / 2 })))
    return { id: opening.id, type: opening.type, mark: marks.get(opening.id) ?? null, box: boxOf(corners.map((p) => apply(toPart, p))) }
  })

  const out: { -readonly [K in keyof PlanAnchors]: PlanAnchors[K] } = { rooms, openings }

  if (layers.grids) {
    out.grids = seen.filter((s) => s.node.attrs['data-part'] === 'grid').flatMap((grid) => {
      const kids = everyElement(grid.node.children, grid.matrix).filter((s) => grid.node.children.includes(s.node))
      return kids.filter((s) => s.node.attrs['data-part'] === 'grid-line').map((line) => {
        const points = pathPoints(String(line.node.attrs['d'] ?? '')).map((p) => apply(line.matrix, p))
        const index = String(line.node.key ?? '').slice(1)
        const bubbles = kids.filter((s) => s.node.attrs['data-part'] === 'grid-bubble' && String(s.node.key ?? '').startsWith(`b${index}-`)).map((s) => point(apply(s.matrix, { x: num(s.node.attrs['cx']), y: num(s.node.attrs['cy']) })))
        return { grid: String(grid.node.attrs['data-id'] ?? ''), name: String(line.node.attrs['data-line'] ?? ''), from: point(points[0] ?? { x: 0, y: 0 }), to: point(points[points.length - 1] ?? { x: 0, y: 0 }), bubbles }
      })
    })
  }

  if (layers.chains.length > 0) {
    const asked = new Map(context.chains.map((chain) => [chain.dimension.id, chain] as const))
    const figures = new Map<string, { kind: ChainKind; side: ChainSide; figures: { text: string; at: PartPoint }[] }>()
    for (const chain of layers.chains) figures.set(`${chain.kind}|${chain.side}`, { kind: chain.kind, side: chain.side, figures: [] })
    for (const dim of seen.filter((s) => s.node.attrs['data-part'] === 'dimension')) {
      const chain = asked.get(String(dim.node.attrs['data-id'] ?? ''))
      if (chain === undefined) continue
      for (const text of everyElement(dim.node.children, dim.matrix).filter((s) => s.node.attrs['data-part'] === 'dimension-text')) {
        figures.get(`${chain.kind}|${chain.side}`)?.figures.push({ text: textOf(text.node), at: anchorOf(text) })
      }
    }
    out.chains = [...figures.values()]
  }

  if (layers.sections !== false) {
    out.sections = seen.filter((s) => s.node.attrs['data-part'] === 'section-mark').map((mark) => {
      const name = String(mark.node.attrs['data-label'] ?? '')
      const look = context.sections.find((cut) => cut.name === name)?.look ?? { x: 0, y: 1 }
      const heads = everyElement(mark.node.children, mark.matrix).filter((s) => s.node.attrs['data-part'] === 'section-mark-head').map(originOf)
      const sheet = mark.node.attrs['data-sheet']
      return { name, sheet: sheet === undefined ? null : String(sheet), heads, looking: point(applyDirection(toPart, look)) }
    })
  }

  if (layers.levels !== 'none') {
    out.levels = seen.filter((s) => s.node.attrs['data-part'] === 'level-mark').flatMap((mark) => {
      const text = everyElement(mark.node.children, mark.matrix).find((s) => s.node.tag === 'text')
      return text === undefined ? [] : [{ text: textOf(text.node), at: anchorOf(text), room: String(mark.node.attrs['data-id'] ?? ''), level: num(mark.node.attrs['data-level']) }]
    })
  }

  if (layers.furniture && layers.furnitureNumbers) {
    out.furniture = seen.filter((s) => s.node.attrs['data-part'] === 'furniture-number').map((mark) => ({ id: String(mark.node.attrs['data-id']), kind: String(mark.node.attrs['data-kind']), number: num(mark.node.attrs['data-number']), at: originOf(mark) }))
  }

  return out
}
