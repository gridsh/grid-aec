/**
 * A 3D drawing written as SVG in a style: paper, washes by use, materials' patterns, shadows,
 * the cut's poché, figures, lines, an exploded view's guides, rooms' names, and the scale (or
 * "No scale" for a perspective). Millimetres on paper, y down.
 *
 * Every pattern and shadow is laid inside what the drawing shows of its face, and a piece of one
 * thinner on paper than `SLIVER` is left out, as is a pattern's line shorter than it.
 */
import { DRAFTING_TYPEFACE, HATCH_SPACING, TEXT_HEIGHTS } from '../../geometry/drafting'
import { MATERIAL_HATCHES, materialHatch } from '../../geometry/materialHatch'
import { hatchRegion, type Point, type Region } from '../hatch'
import type { Drawing3D } from '../drawings'
import { STYLES, lineStrokes, onPaper, tintOfUse, type Stroke, type Style, type StyleName } from '.'

/** A fill's piece thinner than this on paper, millimetres, is a sliver and left out. */
export const SLIVER = 0.2

const f = (n: number): string => (Math.round(n * 1000) / 1000 + 0).toString()

/** The pieces of a region at least `SLIVER` thick on paper: twice the area over the outline's length. */
export function withoutSlivers(region: Region, perMillimetre: number): Region {
  return region.filter((polygon) => {
    const outer = polygon[0]!
    let area = 0
    let around = 0
    for (let i = 0; i < outer.length; i++) {
      const p = outer[i]!
      const q = outer[(i + 1) % outer.length]!
      area += p[0] * q[1] - q[0] * p[1]
      around += Math.hypot(q[0] - p[0], q[1] - p[1])
    }
    const holes = polygon.slice(1).reduce((sum, ring) => {
      let a = 0
      for (let i = 0; i < ring.length; i++) a += ring[i]![0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * ring[i]![1]
      return sum + Math.abs(a / 2)
    }, 0)
    const net = Math.abs(area / 2) - holes
    return around > 0 && (2 * net) / around / perMillimetre >= SLIVER
  })
}

/** A pattern's lines inside a region, each at least `SLIVER` long on paper. */
export function patternLines(region: Region, spacing: number, angles: readonly number[], perMillimetre: number): [Point, Point][] {
  return angles.flatMap((angle) => hatchRegion(region, spacing, angle)).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) / perMillimetre >= SLIVER)
}

const pathOf = (region: Region, perMillimetre: number): string =>
  region
    .flatMap((polygon) => polygon.map((ring) => 'M' + ring.map((p) => onPaper(p, perMillimetre)).map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z'))
    .join('')

function strokeSvg(stroke: Stroke): string {
  const opacity = stroke.opacity === 1 ? '' : ` opacity="${f(stroke.opacity)}"`
  if (stroke.widths.length <= 1) {
    const dash = stroke.dash === null ? '' : ` stroke-dasharray="${stroke.dash.map(f).join(' ')}"`
    const d = 'M' + stroke.points.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')
    return `<path d="${d}" fill="none" stroke="${stroke.colour}" stroke-width="${f(stroke.widths[0] ?? 0.1)}" stroke-linecap="round" stroke-linejoin="round"${dash}${opacity}/>`
  }
  // A tapered stroke is its outline, filled: each side offset by half its width there.
  const left: Point[] = []
  const right: Point[] = []
  const n = stroke.points.length
  for (let i = 0; i < n; i++) {
    const a = stroke.points[Math.max(0, i - 1)]!
    const b = stroke.points[Math.min(n - 1, i + 1)]!
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const w = (stroke.widths[i] ?? stroke.widths[0]!) / 2
    const p = stroke.points[i]!
    left.push([p[0] + nx * w, p[1] + ny * w])
    right.push([p[0] - nx * w, p[1] - ny * w])
  }
  const d = 'M' + [...left, ...right.reverse()].map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z'
  return `<path d="${d}" fill="${stroke.colour}"${opacity}/>`
}

/** How a drawing is written. */
export interface SvgOptions {
  /** The hand's seed: the same seed draws the same lines. */
  readonly seed?: number
  /** The scale whose pens a perspective takes. */
  readonly pens?: number
}

/** A 3D drawing as SVG in a style. */
export function drawingSvg(drawing: Drawing3D, name: StyleName, options: SvgOptions = {}): string {
  const style: Style = STYLES[name]
  const per = drawing.perMillimetre
  const scale = drawing.scale === null ? (options.pens ?? 100) : Number(drawing.scale.slice(2))
  const parts: string[] = []
  const lines = lineStrokes(drawing.lines, style, { perMillimetre: per, scale, seed: options.seed ?? 1 })

  // The page: every line, fill (the building's shadow on the ground among them) and name, and the frame of a perspective.
  const points: Point[] = [...lines.flatMap((s) => s.points), ...drawing.fills.flatMap((x) => x.region.flat(2).map((p) => onPaper(p, per))), ...drawing.labels.flatMap((l) => [onPaper([l.box[0], l.box[1]], per), onPaper([l.box[2], l.box[3]], per)])]
  if (drawing.frame !== null) points.push(onPaper([drawing.frame[0], drawing.frame[1]], per), onPaper([drawing.frame[2], drawing.frame[3]], per))
  const margin = 10
  const x0 = Math.min(...points.map((p) => p[0]), 0) - margin
  const y0 = Math.min(...points.map((p) => p[1]), 0) - margin
  const x1 = Math.max(...points.map((p) => p[0]), 0) + margin
  const y1 = Math.max(...points.map((p) => p[1]), 0) + margin + TEXT_HEIGHTS.note * 2
  parts.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" fill="${style.paper}"/>`)

  // Washes by use, under everything.
  if (style.wash) {
    const uses = [...new Set(drawing.fills.filter((x) => x.kind === 'tone' && x.of !== null).map((x) => x.of!))].sort()
    for (const fill of drawing.fills) if (fill.kind === 'tone' && fill.of !== null) parts.push(`<path d="${pathOf(withoutSlivers(fill.region, per), per)}" fill="${tintOfUse(uses, fill.of)}" fill-opacity="0.35" fill-rule="evenodd"/>`)
  }

  // Materials' patterns on the faces seen.
  if (style.patterns) {
    const materials = [...new Set(drawing.faces.filter((x) => x.kind === 'wall' && x.material !== null).map((x) => x.material!))].sort()
    drawing.faces.forEach((face, i) => {
      if (face.kind !== 'wall' || face.material === null) return
      const hatch = materialHatch(materials, face.material, MATERIAL_HATCHES)
      if (hatch === null) return
      const segments = patternLines(withoutSlivers(drawing.shown[i]!, per), HATCH_SPACING * hatch.spacing * 2 * per, hatch.angles, per)
      if (segments.length > 0) parts.push(`<path d="${segments.map(([a, b]) => [onPaper(a, per), onPaper(b, per)]).map(([a, b]) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`).join('')}" stroke="${style.ink}" stroke-width="0.09" stroke-opacity="0.6" fill="none"/>`)
    })
  }

  // Shadows, then the shade of faces turned from the sun.
  for (const fill of drawing.fills) {
    if (fill.kind !== 'shadow' && fill.kind !== 'shade') continue
    const region = withoutSlivers(fill.region, per)
    if (region.length === 0) continue
    const tone = fill.kind === 'shadow' ? style.shadowTone : style.shadeTone
    if (style.shadow === 'tone') parts.push(`<path d="${pathOf(region, per)}" fill="${style.ink}" fill-opacity="${f(tone)}" fill-rule="evenodd"/>`)
    else {
      const segments = patternLines(region, (fill.kind === 'shadow' ? 0.8 : 1.4) * per, [fill.kind === 'shadow' ? 45 : -45], per)
      if (segments.length > 0) parts.push(`<path d="${segments.map(([a, b]) => [onPaper(a, per), onPaper(b, per)]).map(([a, b]) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`).join('')}" stroke="${style.ink}" stroke-width="0.1" fill="none"/>`)
    }
  }

  // The cut's poché.
  for (const fill of drawing.fills) {
    if (fill.kind !== 'cut') continue
    if (style.cut === 'solid') parts.push(`<path d="${pathOf(fill.region, per)}" fill="${style.ink}" fill-rule="evenodd"/>`)
    else if (style.cut === 'tone') parts.push(`<path d="${pathOf(fill.region, per)}" fill="${style.ink}" fill-opacity="0.55" fill-rule="evenodd"/>`)
    else {
      const segments = patternLines(fill.region, 0.7 * per, [45], per)
      parts.push(`<path d="${segments.map(([a, b]) => [onPaper(a, per), onPaper(b, per)]).map(([a, b]) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`).join('')}" stroke="${style.ink}" stroke-width="0.13" fill="none"/>`)
    }
  }

  // Figures: White filled with the paper, Tone a light grey with no outline.
  for (const fill of drawing.fills) {
    if (fill.kind !== 'figure') continue
    parts.push(`<path d="${pathOf(fill.region, per)}" fill="${fill.of === 'tone' ? '#c8c8c8' : style.paper}" fill-rule="evenodd"/>`)
  }

  for (const stroke of lines) parts.push(strokeSvg(stroke))

  // An exploded view's guides, dotted in the finest pen.
  for (const [a, b] of drawing.guides) {
    const [p, q] = [onPaper(a, per), onPaper(b, per)]
    parts.push(`<path d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}" stroke="${style.ink}" stroke-width="0.13" stroke-dasharray="0.4 1.2" stroke-linecap="round" fill="none"/>`)
  }

  // Rooms' names, on leaders where they stand off.
  for (const label of drawing.labels) {
    const [l, b] = onPaper([label.box[0], label.box[1]], per)
    if (label.leader !== null) {
      const [p, q] = [onPaper(label.leader[0], per), onPaper(label.leader[1], per)]
      parts.push(`<path d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}" stroke="${style.ink}" stroke-width="0.13" fill="none"/>`)
    }
    parts.push(`<text x="${f(l)}" y="${f(b)}" font-family="${DRAFTING_TYPEFACE.family.replace(/"/g, "'")}" font-size="${f(TEXT_HEIGHTS.roomName)}" fill="${style.ink}">${escape(label.text)}</text>`)
  }

  if (drawing.frame !== null) {
    const [a, b] = [onPaper([drawing.frame[0], drawing.frame[3]], per), onPaper([drawing.frame[2], drawing.frame[1]], per)]
    parts.push(`<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(b[0] - a[0])}" height="${f(b[1] - a[1])}" fill="none" stroke="${style.ink}" stroke-width="0.25"/>`)
  }
  parts.push(`<text x="${f(x0 + margin)}" y="${f(y1 - TEXT_HEIGHTS.note)}" font-family="${DRAFTING_TYPEFACE.family.replace(/"/g, "'")}" font-size="${f(TEXT_HEIGHTS.note)}" fill="${style.ink}">${drawing.scale ?? 'No scale'}</text>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(x1 - x0)}mm" height="${f(y1 - y0)}mm" viewBox="${f(x0)} ${f(y0)} ${f(x1 - x0)} ${f(y1 - y0)}">${parts.join('')}</svg>\n`
}

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
