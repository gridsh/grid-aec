/**
 * SHT-80: where an elevation's, a section's or a room's wall's layers fall, in part millimetres,
 * read from the elements drawn where they were drawn (a level's words as staggered, a chain's
 * figure where it stands, a grid's bubble as raised) and from the drawing for what is there drawn
 * or not (each opening's box, the ground line's ends). Pure: elements in, plain data out.
 */
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { ChainSide, PartPoint, SideAnchors, SideChainKind } from './contract'
import { everyElement, type Seen } from './anchors'
import { pathPoints } from './ink'
import { apply, fine, type Matrix } from './transform'

const textOf = (node: SvgNode): string => node.children.filter((child): child is string => typeof child === 'string').join('')
const num = (value: unknown): number => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}
const point = (p: { readonly x: number; readonly y: number }): PartPoint => ({ x: fine(p.x), y: fine(p.y) })
const anchorOf = (seen: Seen): PartPoint => point(apply(seen.matrix, { x: num(seen.node.attrs['x']), y: num(seen.node.attrs['y']) }))

/** The level marks drawn in `group` (`facade-levels`, `section-levels`): each mark's words, level, height, datum's ends and side. */
export function levelAnchors(seen: readonly Seen[], group: string): NonNullable<SideAnchors['levels']> {
  const out: { text: string; value: number; y: number; ends: readonly [number, number]; side: 'left' | 'right'; at: PartPoint }[] = []
  for (const levels of seen.filter((s) => s.node.attrs['data-part'] === group)) {
    for (const mark of levels.node.children) {
      if (typeof mark === 'string' || mark.attrs['data-level'] === undefined) continue
      const marks = everyElement([mark], levels.matrix)
      const own = marks[0]!
      const text = marks.find((s) => s.node.tag === 'text')
      if (text === undefined) continue
      const origin = apply(own.matrix, { x: 0, y: 0 })
      const xs = marks.filter((s) => s.node.tag === 'path').flatMap((s) => pathPoints(String(s.node.attrs['d'] ?? '')).map((p) => apply(s.matrix, p).x))
      out.push({
        text: textOf(text.node),
        value: num(mark.attrs['data-level']),
        y: fine(origin.y),
        ends: [fine(Math.min(...xs)), fine(Math.max(...xs))],
        side: text.node.attrs['text-anchor'] === 'end' ? 'left' : 'right',
        at: anchorOf(text),
      })
    }
  }
  return out.sort((a, b) => a.value - b.value || (a.side === b.side ? 0 : a.side === 'left' ? -1 : 1))
}

/** The grid lines drawn: each grid line's name, where it stands across and its bubble. */
export function gridAnchors(seen: readonly Seen[]): NonNullable<SideAnchors['grids']> {
  return seen.filter((s) => s.node.attrs['data-part'] === 'grid-mark').map((mark) => {
    const kids = everyElement(mark.node.children, mark.matrix)
    const line = kids.find((s) => s.node.attrs['data-part'] === 'grid-line')
    const bubble = kids.find((s) => s.node.attrs['data-part'] === 'grid-bubble')
    const x = line === undefined ? 0 : apply(line.matrix, pathPoints(String(line.node.attrs['d'] ?? ''))[0] ?? { x: 0, y: 0 }).x
    return {
      grid: String(mark.node.attrs['data-grid'] ?? ''),
      name: String(mark.node.attrs['data-line'] ?? ''),
      x: fine(x),
      bubble: bubble === undefined ? point({ x, y: 0 }) : point(apply(bubble.matrix, { x: num(bubble.node.attrs['cx']), y: num(bubble.node.attrs['cy']) })),
    }
  })
}

/** The chains asked, each with its figures where they stand; a chain the drawing has none of has no figures. */
export function chainAnchors(seen: readonly Seen[], asked: readonly { readonly kind: SideChainKind; readonly side: ChainSide }[]): NonNullable<SideAnchors['chains']> {
  const out = asked.map((chain) => ({ kind: chain.kind, side: chain.side, figures: [] as { text: string; at: PartPoint }[] }))
  for (const drawn of seen.filter((s) => s.node.attrs['data-part'] === 'part-chain')) {
    const chain = out.find((c) => c.kind === drawn.node.attrs['data-kind'] && c.side === drawn.node.attrs['data-side'])
    if (chain === undefined) continue
    for (const text of everyElement(drawn.node.children, drawn.matrix).filter((s) => s.node.attrs['data-part'] === 'dimension-text')) chain.figures.push({ text: textOf(text.node), at: anchorOf(text) })
  }
  return out
}

/** The tags written: each opening's tag and where its words stand. */
export function tagAnchors(seen: readonly Seen[], part: string): NonNullable<SideAnchors['tags']> {
  return seen.filter((s) => s.node.attrs['data-part'] === part).flatMap((tag) => {
    const text = everyElement(tag.node.children, tag.matrix).find((s) => s.node.tag === 'text')
    return text === undefined ? [] : [{ id: String(tag.node.attrs['data-id'] ?? ''), tag: String(tag.node.attrs['data-tag'] ?? textOf(text.node)), at: anchorOf(text) }]
  })
}

/** The caption written in `part`: its words and where they stand; undefined when it is not drawn. */
export function captionAnchor(seen: readonly Seen[], part: string): SideAnchors['caption'] {
  const group = seen.find((s) => s.node.attrs['data-part'] === part)
  if (group === undefined) return undefined
  const text = group.node.tag === 'text' ? group : everyElement(group.node.children, group.matrix).find((s) => s.node.tag === 'text')
  return text === undefined ? undefined : { text: textOf(text.node), at: anchorOf(text) }
}

/** Every element of the part with the map from its own frame to the part. */
export function seenIn(nodes: readonly SvgNode[], fromPicture: Matrix): Seen[] {
  return everyElement(nodes, fromPicture)
}

/** The box of the drawing in the part, and how far the part reaches past it on each side. */
export function drawingAnchors(toPart: Matrix, box: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number }, size: { readonly width: number; readonly height: number }): Pick<SideAnchors, 'drawing' | 'beyond'> {
  // The drawing's box in its own metres, y up: its top left is (minX, maxY).
  const a = apply(toPart, { x: box.minX, y: box.maxY })
  const b = apply(toPart, { x: box.maxX, y: box.minY })
  const drawing = { x: fine(Math.min(a.x, b.x)), y: fine(Math.min(a.y, b.y)), width: fine(Math.abs(b.x - a.x)), height: fine(Math.abs(b.y - a.y)) }
  return { drawing, beyond: { left: drawing.x, top: drawing.y, right: fine(size.width - drawing.x - drawing.width), bottom: fine(size.height - drawing.y - drawing.height) } }
}
