/**
 * SHT-62: a section's build-ups and foundations, painted. The core works them out
 * (`sectionBuildUp`); this only draws them, in the section's look:
 *
 * - footings and ground beams under the cut, as the cut is drawn (the walls' tone under the heavy
 *   outline), so they read as the structure they are and join it where they meet;
 * - over the cut, each layer that is not solid: insulation in paper, hatched; a cavity in paper,
 *   open; screed and a covering in paper under a light tint; each in a fine outline; a membrane a
 *   line; a flat roof's falls as tapered insulation under its waterproofing;
 * - each ceiling void: the ceiling a line at the room's stated height, the void over it dashed.
 *
 * A part whose thinnest layer would be thinner than `LAYER_LEAST_PX` on the picture keeps its one
 * solid, so a drawing at a small scale stays clean.
 *
 * SHT-76: a paper look drafts them instead (`sectionCut.ts`): no tint anywhere. The footings are
 * paper, hatched as concrete under the cut's outline. At the look's detail scale every layer of
 * every part is drawn, however thin, each hatched (insulation as before, a cavity open, any other
 * by `layerHatch`) in a fine outline, its membranes in the medium pen; at 1:100 and smaller none
 * is, nor the falls: each part is one poche. Pure: no DOM, no React.
 */
import type { MaterialHatch, SectionBuildUp, SectionLayer, Vec2 } from '@ongrid/floorplan/geometry'
import { hatchRings } from '@ongrid/floorplan/geometry'
import { pathOf } from '../canvas2d/viewport'
import { lengthText, paperScaleOf, type Look, type LineMetres } from './look'
import { CUT_HATCHES, hatchedPiece, type CutDrafting } from './sectionCut'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** The thinnest a layer is drawn, in pixels: a part with a thinner one is drawn as one solid. */
export const LAYER_LEAST_PX = 2
/** How far apart insulation's hatch lines are: in millimetres on paper, in pixels on screen. */
const INSULATION_MM = 1
const INSULATION_PX = 4
/** How dark the tint over screed and a covering is. */
const SCREED_TINT = 0.18
const COVERING_TINT = 0.35

const n = (value: number): string => lengthText(value)
const lineOf = (a: Vec2, b: Vec2): string => `M${a.x.toFixed(4)},${(-a.y).toFixed(4)}L${b.x.toFixed(4)},${(-b.y).toFixed(4)}`
const polylineOf = (points: readonly Vec2[]): string => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(4)},${(-p.y).toFixed(4)}`).join('')

/** What is drawn under the cut, over it, and with the rooms; null where there is nothing. */
export interface BuildUpPaint {
  readonly under: SvgNode | null
  readonly over: SvgNode | null
  readonly ceilings: SvgNode | null
  /** The parts drawn with their layers, as `kind:id`. */
  readonly layered: readonly string[]
  /** What was taken, for the key: a build-up's or a fall's only when one is drawn. */
  readonly notes: SectionBuildUp['notes']
}

/**
 * SHT-76: how a paper look drafts the build-ups (`cutDrafting`), and the hatch of each layer that
 * is not insulation or a cavity: by its material's, else its part's kind; null leaves it open.
 */
export interface BuildUpDrafting {
  readonly drafting: CutDrafting
  readonly hatchOf: (layer: SectionLayer) => MaterialHatch | null
}

/** The build-up of a section as picture nodes, at `mpp` metres a pixel; drafted in a paper look (SHT-76). */
export function buildUpNodes(built: SectionBuildUp, look: Look, lines: LineMetres, mpp: number, paperScale?: number, drafted: BuildUpDrafting | null = null): BuildUpPaint {
  if (drafted !== null) return draftedNodes(built, look, lines, mpp, paperScale, drafted)
  const paper = look.colors.paper
  const ink = look.lines.unit === 'mm' ? look.ink : look.colors.label
  const fine = lines.width('hatch')
  const spacing = look.lines.unit === 'mm' ? (INSULATION_MM * (paperScale ?? paperScaleOf(mpp))) / 1000 : INSULATION_PX * mpp
  const hatchOf = (rings: readonly (readonly Vec2[])[]): string => hatchRings(rings, spacing, (3 * Math.PI) / 4).map(([a, b]) => lineOf(a, b)).join('')

  // Footings: as the cut is drawn, under it.
  const footings = built.footings.map((f) => {
    const d = pathOf(f.ring)
    return el('g', { 'data-part': 'section-footing', 'data-kind': f.kind, 'data-id': f.id, 'data-floor': f.floor }, [
      ...(look.wallOutline === null ? [] : [el('path', { d, fill: 'none', stroke: look.wallOutline, 'stroke-width': n(2 * lines.width('wallOutline')), 'stroke-linejoin': 'miter' })]),
      el('path', { d, fill: look.colors.wall })
    ])
  })

  // The layers of each part, when every one of them reads at this scale.
  const byPart = new Map<string, SectionLayer[]>()
  for (const layer of built.layers) {
    const key = `${layer.part}:${layer.id}`
    byPart.set(key, [...(byPart.get(key) ?? []), layer])
  }
  const least = LAYER_LEAST_PX * mpp
  const layered = [...byPart].filter(([, layers]) => layers.every((l) => l.thickness >= least)).map(([key]) => key)
  const shown = new Set(layered)
  const layerNodes: SvgNode[] = []
  for (const key of layered) {
    for (const layer of byPart.get(key)!) {
      if (layer.kind === 'solid') continue
      const d = pathOf(layer.ring)
      const attrs = { 'data-part': 'section-layer', 'data-kind': layer.kind, 'data-id': layer.id, 'data-of': layer.part }
      const tint = layer.kind === 'screed' ? SCREED_TINT : layer.kind === 'covering' ? COVERING_TINT : 0
      const hatch = layer.kind === 'insulation' ? hatchOf([layer.ring]) : ''
      layerNodes.push(
        el('g', attrs, [
          el('path', { d, fill: paper, stroke: 'none' }),
          ...(tint > 0 ? [el('path', { d, fill: look.colors.dimension, 'fill-opacity': tint, stroke: 'none' })] : []),
          ...(hatch === '' ? [] : [el('path', { d: hatch, fill: 'none', stroke: ink, 'stroke-width': n(fine) })]),
          el('path', { d, fill: 'none', stroke: ink, 'stroke-width': n(fine), 'stroke-linejoin': 'miter' })
        ])
      )
    }
  }
  const membranes = built.membranes
    .filter((m) => shown.has(`${m.part}:${m.id}`))
    .map((m) => el('path', { 'data-part': 'section-membrane', 'data-id': m.id, 'data-of': m.part, d: lineOf(m.line[0], m.line[1]), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('wallOutline')) }))
  // A flat roof's falls: shown with its layers, tapered insulation under the waterproofing.
  const falls = built.falls
    .filter((f) => shown.has(`roof:${f.id}`))
    .map((f) => {
      const d = pathOf(f.ring)
      const hatch = hatchOf([f.ring])
      return el('g', { 'data-part': 'section-fall', 'data-floor': f.floor }, [
        el('path', { d, fill: paper, stroke: 'none' }),
        ...(hatch === '' ? [] : [el('path', { d: hatch, fill: 'none', stroke: ink, 'stroke-width': n(fine) })]),
        el('path', { d, fill: 'none', stroke: ink, 'stroke-width': n(fine), 'stroke-linejoin': 'miter' }),
        el('path', { 'data-part': 'section-membrane', d: polylineOf(f.top), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('wallOutline')) })
      ])
    })
  const over = [...layerNodes, ...membranes, ...falls]

  return painted(built, footings, over, ceilingNodes(built, look, lines), layered, falls.length > 0)
}

/** The parts of the paint, each in its group, and the notes for what is drawn. */
function painted(built: SectionBuildUp, footings: readonly SvgNode[], over: readonly SvgNode[], ceilings: readonly SvgNode[], layered: readonly string[], fallsDrawn: boolean): BuildUpPaint {
  return {
    under: footings.length === 0 ? null : el('g', { 'data-part': 'section-footings' }, footings),
    over: over.length === 0 ? null : el('g', { 'data-part': 'section-build-ups' }, over),
    ceilings: ceilings.length === 0 ? null : el('g', { 'data-part': 'section-ceilings' }, ceilings),
    layered,
    notes: built.notes.filter((note) => (note.kind === 'build-up' ? layered.length > 0 : note.kind === 'fall' ? fallsDrawn : true))
  }
}

/** The ceiling voids: the ceiling a line, the void over it dashed. */
function ceilingNodes(built: SectionBuildUp, look: Look, lines: LineMetres): SvgNode[] {
  const ink = look.lines.unit === 'mm' ? look.ink : look.colors.label
  const dash = lines.width('elevationLevel')
  return built.ceilings.map((c) =>
    el('g', { 'data-part': 'section-ceiling', 'data-id': c.room, 'data-floor': c.floor, 'data-void': n(c.over - c.level) }, [
      el('path', {
        'data-part': 'section-ceiling-void',
        d: pathOf([{ x: c.from, y: c.level }, { x: c.to, y: c.level }, { x: c.to, y: c.over }, { x: c.from, y: c.over }]),
        fill: 'none',
        stroke: look.colors.dimension,
        'stroke-width': n(dash),
        'stroke-dasharray': `${n(dash * 6)} ${n(dash * 4)}`
      }),
      el('path', { 'data-part': 'section-ceiling-line', d: lineOf({ x: c.from, y: c.level }, { x: c.to, y: c.level }), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('wallOutline')) })
    ])
  )
}

/** SHT-76: the build-ups drafted: see the module's header. */
function draftedNodes(built: SectionBuildUp, look: Look, lines: LineMetres, mpp: number, paperScale: number | undefined, { drafting, hatchOf }: BuildUpDrafting): BuildUpPaint {
  const outline = look.wallOutline ?? look.ink
  const footings = built.footings.map((f) =>
    el('g', { 'data-part': 'section-footing', 'data-kind': f.kind, 'data-id': f.id, 'data-floor': f.floor, 'data-material': 'concrete' }, [
      el('path', { d: pathOf(f.ring), fill: 'none', stroke: outline, 'stroke-width': n(2 * lines.width('wallOutline')), 'stroke-linejoin': 'miter' }),
      hatchedPiece({}, [f.ring], CUT_HATCHES.concrete, drafting, look)
    ])
  )
  if (drafting.layers === false) return painted(built, footings, [], ceilingNodes(built, look, lines), [], false)
  // A picture at no paper scale: only the parts whose every layer reads on it, as a screen look's.
  const least = drafting.layers === 'readable' ? LAYER_LEAST_PX * mpp : 0
  const thin = new Set(built.layers.filter((layer) => layer.thickness < least).map((layer) => `${layer.part}:${layer.id}`))
  const shown = (part: string, id: string): boolean => !thin.has(`${part}:${id}`)
  // Insulation as every section has hatched it, its lines 1 mm apart on paper at 135 degrees.
  const insulation: MaterialHatch = { angles: [135], spacing: (INSULATION_MM * (paperScale ?? paperScaleOf(mpp))) / 1000 / drafting.spacing }
  const layerNodes = built.layers.filter((layer) => shown(layer.part, layer.id)).map((layer) => {
    const hatch = layer.kind === 'insulation' ? insulation : layer.kind === 'cavity' ? null : hatchOf(layer)
    const attrs: Record<string, string> = { 'data-part': 'section-layer', 'data-kind': layer.kind, 'data-id': layer.id, 'data-of': layer.part, 'data-thickness': n(layer.thickness), ...(layer.material === undefined ? {} : { 'data-material': layer.material }) }
    return hatchedPiece(attrs, [layer.ring], hatch, drafting, look)
  })
  const membranes = built.membranes.filter((m) => shown(m.part, m.id)).map((m) => el('path', { 'data-part': 'section-membrane', 'data-id': m.id, 'data-of': m.part, d: lineOf(m.line[0], m.line[1]), fill: 'none', stroke: look.ink, 'stroke-width': n(drafting.pen('medium')) }))
  const falls = built.falls.filter((f) => shown('roof', f.id)).map((f) =>
    el('g', { 'data-part': 'section-fall', 'data-floor': f.floor }, [
      hatchedPiece({}, [f.ring], insulation, drafting, look),
      el('path', { 'data-part': 'section-membrane', d: polylineOf(f.top), fill: 'none', stroke: look.ink, 'stroke-width': n(drafting.pen('medium')) })
    ])
  )
  const layered = [...new Set(built.layers.filter((layer) => shown(layer.part, layer.id)).map((layer) => `${layer.part}:${layer.id}`))]
  return painted(built, footings, [...layerNodes, ...membranes, ...falls], ceilingNodes(built, look, lines), layered, falls.length > 0)
}
