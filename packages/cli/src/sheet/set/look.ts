/**
 * SHT-66: the construction set's look: the technical look (SHT-1) in black on white, with one
 * grey, kept for what lies beyond the cut or stands already. Cut walls are white inside their
 * black cut outline, as a set at 1:100 draws them, and at 1:50 their material hatches show in
 * black. Nothing is coloured, tinted or shaded. The pens and line weights are the technical
 * look's own: this changes colours only.
 */
import type { Look, PlanLook } from '@ongrid/viewer/src/picture/look'
import { TECHNICAL_COLORS, TECHNICAL_LOOK, TECHNICAL_SITE } from '@ongrid/viewer/src/picture/look'
import type { AttrValue, SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'

export const SET_INK = '#000000'
export const SET_PAPER = '#ffffff'
/** The one grey: what lies beyond the cut, and what stands already on a plan with phases. */
export const SET_GREY = '#8c8c8c'

const COLORS: PlanLook = {
  ...TECHNICAL_COLORS,
  room: SET_PAPER,
  outdoorRoom: SET_PAPER,
  edge: SET_GREY,
  wall: SET_PAPER,
  wallExterior: SET_PAPER,
  wallInside: SET_PAPER,
  wallPartition: SET_PAPER,
  virtual: SET_GREY,
  window: SET_PAPER,
  label: SET_INK,
  labelSoft: SET_INK,
  dimension: SET_INK,
  dimensionSoft: SET_GREY,
  dimensionText: SET_INK,
  dimensionSoftText: SET_INK,
  warning: SET_INK,
}

/** Every colour a set's drawing may use: black, white and the one grey. */
export const SET_COLOURS: readonly string[] = [SET_INK, SET_PAPER, SET_GREY]

export const SET_LOOK: Look = {
  ...TECHNICAL_LOOK,
  colors: COLORS,
  ink: SET_INK,
  wallOutline: SET_INK,
  phases: { existing: SET_GREY, new: SET_INK, demolished: SET_INK, newOpening: SET_INK },
  site: {
    ...TECHNICAL_SITE,
    pathEdge: SET_GREY,
    pavingFill: SET_PAPER,
    pavingEdge: SET_GREY,
    poolFill: SET_PAPER,
    treeEdge: SET_GREY,
  },
  walls: { ...TECHNICAL_LOOK.walls, fill: { outside: SET_PAPER, inside: SET_PAPER, partition: SET_PAPER } },
}

const NAMED: Readonly<Record<string, string>> = { black: '#000000', white: '#ffffff', grey: '#808080', gray: '#808080' }

/** A colour's lightness from 0 (black) to 1 (white), or null for none, a pattern or a form not read here. */
function lightness(colour: string): number | null {
  const text = NAMED[colour.trim().toLowerCase()] ?? colour.trim().toLowerCase()
  let rgb: number[] | null = null
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)
  if (hex !== null) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((c) => c + c).join('') : hex[1]!
    rgb = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))
  }
  const fn = /^rgba?\(([^)]*)\)$/.exec(text)
  if (fn !== null) rgb = fn[1]!.split(',').slice(0, 3).map((v) => Number(v.trim()))
  if (rgb === null || rgb.some((v) => !Number.isFinite(v))) return null
  return (0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!) / 255
}

/**
 * The one of black, white and the set's grey a colour seen on white paper reads as: `opacity`
 * of it over white. Pale tones (glass, a light wash) read as white, dark ones as black, the
 * middle as the grey; none and patterns stay as they are.
 */
export function setColour(colour: string, opacity = 1): string {
  const seen = lightness(colour)
  if (seen === null) return colour
  const onPaper = 1 - (1 - seen) * Math.max(0, Math.min(1, opacity))
  return onPaper > 0.8 ? SET_PAPER : onPaper < 0.3 ? SET_INK : SET_GREY
}

interface Paint { readonly fill: string; readonly stroke: string; readonly fillOpacity: number; readonly strokeOpacity: number; readonly opacity: number }
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'text'])
const UNSEEN = new Set(['fill-opacity', 'stroke-opacity', 'opacity'])
const numberOf = (value: unknown, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function monochromeNode(node: SvgChild, inherited: Paint): SvgChild {
  if (typeof node === 'string') return node
  const a = node.attrs
  const paint: Paint = {
    fill: a['fill'] === undefined ? inherited.fill : String(a['fill']),
    stroke: a['stroke'] === undefined ? inherited.stroke : String(a['stroke']),
    fillOpacity: a['fill-opacity'] === undefined ? inherited.fillOpacity : numberOf(a['fill-opacity'], 1),
    strokeOpacity: a['stroke-opacity'] === undefined ? inherited.strokeOpacity : numberOf(a['stroke-opacity'], 1),
    opacity: inherited.opacity * numberOf(a['opacity'] ?? 1, 1),
  }
  const attrs: Record<string, AttrValue> = Object.fromEntries(Object.entries(a).filter(([name]) => !UNSEEN.has(name)))
  if (SHAPES.has(node.tag)) {
    attrs['fill'] = setColour(paint.fill, paint.opacity * paint.fillOpacity)
    attrs['stroke'] = setColour(paint.stroke, paint.opacity * paint.strokeOpacity)
  } else {
    if (a['fill'] !== undefined) attrs['fill'] = setColour(paint.fill, paint.opacity * paint.fillOpacity)
    if (a['stroke'] !== undefined) attrs['stroke'] = setColour(paint.stroke, paint.opacity * paint.strokeOpacity)
  }
  return { ...node, attrs, children: node.children.map((child) => monochromeNode(child, paint)) }
}

/**
 * SHT-66: a set's sheet in black, white and the one grey and nothing else: every fill and stroke
 * as it reads on white paper (`setColour`), no see-through paint. The drawings' own looks are
 * already black on white; this keeps a pale tone a picture adds (a facade's glass, a depth wash)
 * from printing as a colour of its own.
 */
export function monochrome(nodes: readonly SvgNode[]): SvgNode[] {
  const paper: Paint = { fill: SET_INK, stroke: 'none', fillOpacity: 1, strokeOpacity: 1, opacity: 1 }
  return nodes.map((node) => monochromeNode(node, paper) as SvgNode)
}
