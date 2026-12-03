/**
 * VEW-122: a floor picture turned on the page, for a floor view drawn turned to its reader.
 *
 * The turn is the picture's, never the plan's: the drawing is wrapped in one rotation about the
 * middle of its view, and the view is widened to the box round the turned view, at the same
 * scale, so nothing is cut off and every part of the plan turns with it without any geometry
 * being worked out again. Each text is turned back about its own anchor, so it keeps the angle it
 * had on the page and an upright label stays upright. The north arrow is not turned about the
 * middle with the drawing: it stays in the view's top right corner, turned by the same amount,
 * so it still points at the plan's north.
 *
 * A turn is in degrees counter-clockwise on the drawing, as a symbol's `turn` and the plan's north
 * are. The key under the drawing is in pixels and is kept as it is.
 *
 * Pure: a picture in, a picture out.
 */
import type { Picture } from './planSvg'
import { el, type SvgChild, type SvgNode } from './svgNode'

export interface TurnOptions {
  /**
   * Keep the picture at least as wide as it was, in pixels, widening the view to match: the key
   * band under it was laid out for that width. Off for a picture whose width the caller sets
   * from the view (a sheet at a true scale).
   */
  readonly keepWidth?: boolean
}

/** A coordinate written out: to the micrometre, with no floating noise. */
const fine = (value: number): number => Math.round(value * 1e6) / 1e6

/** A turn of any size as degrees from 0 up to 360. */
export function turnDegrees(turn: number): number {
  const wrapped = ((turn % 360) + 360) % 360
  return fine(wrapped) === 360 ? 0 : fine(wrapped)
}

/** The box round a width and height turned by `turn` degrees. */
export function turnedSize(width: number, height: number, turn: number): { readonly width: number; readonly height: number } {
  const rad = (turnDegrees(turn) * Math.PI) / 180
  // A quarter turn's cosine is not quite 0 in floating point: cleaned, so the box is exact.
  const c = Math.abs(fine(Math.cos(rad)))
  const s = Math.abs(fine(Math.sin(rad)))
  return { width: width * c + height * s, height: width * s + height * c }
}

/** A text node turned back by `turn` about its own anchor; every other node with its children so treated. */
function upright(node: SvgNode, turn: number): SvgNode {
  if (node.tag === 'text') {
    const x = Number(node.attrs['x'] ?? 0)
    const y = Number(node.attrs['y'] ?? 0)
    const before = node.attrs['transform']
    // The innermost transform: about the anchor in the text's own frame, before any of its own.
    const back = `rotate(${fine(turn)} ${Number.isFinite(x) ? x : 0} ${Number.isFinite(y) ? y : 0})`
    return { ...node, attrs: { ...node.attrs, transform: before === undefined ? back : `${String(before)} ${back}` } }
  }
  if (node.children.length === 0) return node
  return { ...node, children: node.children.map((child: SvgChild) => (typeof child === 'string' ? child : upright(child, turn))) }
}

/** The point a group's transform starts with `translate(x y)`, or null. */
function translateOf(node: SvgNode): { x: number; y: number } | null {
  const match = /^translate\(\s*(-?[\d.e+-]+)[\s,]+(-?[\d.e+-]+)\s*\)/.exec(String(node.attrs['transform'] ?? ''))
  if (match === null) return null
  const x = Number(match[1])
  const y = Number(match[2])
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/**
 * The picture turned by `turn` degrees counter-clockwise, at the same scale. A turn of 0 (or a
 * whole number of turns) is the picture itself.
 */
export function turnedPicture(picture: Picture, turn: number, options: TurnOptions = {}): Picture {
  const t = turnDegrees(turn)
  if (t === 0) return picture
  const { view } = picture
  const perMetre = picture.width / view.width
  const box = turnedSize(view.width, view.height, t)
  const width = Math.max(1, Math.round(box.width * perMetre), options.keepWidth === true ? picture.width : 0)
  const height = Math.max(1, Math.round(box.height * perMetre))
  const cx = view.x + view.width / 2
  const cy = view.y + view.height / 2
  const turnedView = { x: fine(cx - width / perMetre / 2), y: fine(cy - height / perMetre / 2), width: fine(width / perMetre), height: fine(height / perMetre) }
  const norths = picture.nodes.filter((node) => node.attrs['data-part'] === 'north-arrow')
  const drawing = picture.nodes.filter((node) => node.attrs['data-part'] !== 'north-arrow')
  // The page's y runs down: counter-clockwise on the drawing is a negative turn in SVG.
  const turnedDrawing = el('g', { 'data-part': 'turned', transform: `rotate(${fine(-t)} ${fine(cx)} ${fine(cy)})` }, drawing.map((node) => upright(node, t)))
  // The north arrow keeps its inset from the view's top right corner, and turns about its middle.
  const right = view.x + view.width
  const arrows = norths.map((node) => {
    const at = translateOf(node)
    if (at === null) return node
    const to = { x: turnedView.x + turnedView.width - (right - at.x), y: turnedView.y + (at.y - view.y) }
    return el('g', { 'data-part': 'north-arrow-turned', transform: `translate(${fine(to.x - at.x)} ${fine(to.y - at.y)}) rotate(${fine(-t)} ${fine(at.x)} ${fine(at.y)})` }, [node])
  })
  return { ...picture, width, height, view: turnedView, nodes: [turnedDrawing, ...arrows] }
}
