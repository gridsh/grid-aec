/**
 * SHT-76: a section's cut drawn as a drafter draws it, in a paper look: no part is filled with a
 * tone. The cut's outline is the heaviest pen, as before; inside it each part is paper, hatched:
 *
 * - at the look's detail scale (1:50 and larger, `detailShown`), in its layers
 *   (`sectionBuildUp.ts`): each layer of a stated build-up hatched by its material with the hatch
 *   the wall, floor and roof types sheet draws it with (`layerHatch`), insulation in its own close
 *   hatch, a cavity open; a layer Grid takes, and a part with no layers, by the part's kind;
 * - at 1:100 and smaller, as one poche: the part's outline and a plain hatch by its kind, its
 *   layers merged, as drafting does.
 *
 * A part's kind is what it is made of: `masonry`, `concrete` or `timber`, read from the material
 * its wall type or build-up names (`materialFamily`), else from the part: a partition is timber,
 * any other wall masonry, a slab, stair, ramp, column or beam concrete, a flat roof concrete and a
 * sloped one timber. A glazed wall is cut as glass, two thin lines (`section.ts`).
 *
 * Nothing here works out geometry: the hatch lines are the core's (`hatchRings`). Pure: no DOM.
 */
import type { MaterialHatch, SectionPart, Vec2 } from '@ongrid/floorplan/geometry'
import { buildUpMaterial, hatchRings, materialFamily, roofBuildUp, slabBuildUp, wallHatchMaterial, type MaterialFamily } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pathOf } from '../canvas2d/viewport'
import { detailShown, hatchSpacingMetres, lengthText, paperScaleOf, penSetFor, type Look, type Pen } from './look'
import type { Box } from '@ongrid/floorplan/figures/types'
import { linesOutside } from './modelLines'
import type { SvgChild, SvgNode } from './svgNode'
import { el } from './svgNode'

/** What a cut part is made of, as a drafter hatches it. */
export type CutKind = 'masonry' | 'concrete' | 'timber'

/**
 * The plain hatch of each kind, as the plans' material hatches are given: masonry diagonal,
 * concrete crossed, timber diagonal at twice the spacing, so the three are told apart.
 */
export const CUT_HATCHES: Readonly<Record<CutKind, MaterialHatch>> = {
  masonry: { angles: [45], spacing: 1 },
  concrete: { angles: [45, -45], spacing: 1 },
  timber: { angles: [45], spacing: 2 }
}

/** The kind each material family is cut as; `other` says nothing, so the part decides. */
const FAMILY_KINDS: Readonly<Record<MaterialFamily, CutKind | null>> = {
  brick: 'masonry',
  block: 'masonry',
  stone: 'masonry',
  render: 'masonry',
  concrete: 'concrete',
  cladding: 'timber',
  other: null
}

/** The kind a material in the person's own words is cut as, or null when its words say nothing. */
export function materialCutKind(material: string): CutKind | null {
  return FAMILY_KINDS[materialFamily(material)]
}

/** Whether a roof part is level: each of its bands has one top and one foot. */
const levelBand = (part: SectionPart): boolean => part.rings.every((ring) => new Set(ring.map((p) => p.y)).size === 2)

/** SHT-76: the kind a cut part is hatched as: its named material's, else its own. */
export function cutKindOf(plan: FloorPlan, part: SectionPart): CutKind {
  const named = (material: string | null): CutKind | null => (material === null ? null : materialCutKind(material))
  if (part.kind === 'wall') {
    const wall = plan.walls.find((w) => w.id === part.id)
    if (wall === undefined) return 'masonry'
    return named(wallHatchMaterial(plan, wall)) ?? (wall.kind === 'partition' ? 'timber' : 'masonry')
  }
  if (part.kind === 'slab') {
    const own = slabBuildUp(plan, part.floor)
    return named(own === null ? null : buildUpMaterial(own)) ?? 'concrete'
  }
  if (part.kind === 'roof') {
    const own = part.id === part.floor ? roofBuildUp(plan, part.floor) : null
    return named(own === null ? null : buildUpMaterial(own)) ?? (levelBand(part) ? 'concrete' : 'timber')
  }
  if (part.kind === 'parapet' || part.kind === 'plinth') return 'masonry'
  if (part.kind === 'floor') return 'timber'
  return 'concrete'
}

/** How a paper look draws its cut, at one zoom and scale; null for a look that fills its cut. */
export interface CutDrafting {
  /**
   * Whether the parts are drawn in their layers: at a paper scale, at the look's detail scale; a
   * picture asked at no paper scale, each part whose every layer reads on it (`LAYER_LEAST_PX`).
   */
  readonly layers: boolean | 'readable'
  /** How far apart a hatch's lines are at its spacing 1, in metres. */
  readonly spacing: number
  /** A pen of the look at this scale, in metres. */
  readonly pen: (pen: Pen) => number
}

/**
 * SHT-76: whether and how a look drafts a section's cut: a paper look that outlines its walls
 * and has a detail scale does, at every scale; a screen look fills it in the walls' tone.
 */
export function cutDrafting(look: Look, metresPerPixel: number, paperScale?: number): CutDrafting | null {
  const lines = look.lines
  if (lines.unit !== 'mm' || look.wallOutline === null || look.detail === null) return null
  const scale = paperScale ?? paperScaleOf(metresPerPixel)
  const pens = lines.pens[penSetFor(scale)]
  return {
    layers: paperScale === undefined ? 'readable' : detailShown(look, metresPerPixel, paperScale),
    spacing: hatchSpacingMetres(look, metresPerPixel, paperScale),
    pen: (pen) => (pens[pen] * scale) / 1000
  }
}

const lineOf = (a: Vec2, b: Vec2): string => `M${a.x.toFixed(4)},${(-a.y).toFixed(4)}L${b.x.toFixed(4)},${(-b.y).toFixed(4)}`

/** A hatch's lines over rings, `spacing` metres apart at its spacing 1, its angles counter-clockwise from x. */
export function hatchPath(rings: readonly (readonly Vec2[])[], hatch: MaterialHatch, spacing: number): string {
  return hatch.angles.flatMap((angle) => hatchRings(rings, spacing * hatch.spacing, (angle * Math.PI) / 180)).map(([a, b]) => lineOf(a, b)).join('')
}

/**
 * A piece of the cut as a drafter draws it: paper, its hatch in the finest pen (none for null),
 * and its outline in the fine one, or none where the cut's heavy outline is its only edge.
 */
export function hatchedPiece(attrs: Record<string, string>, rings: readonly (readonly Vec2[])[], hatch: MaterialHatch | null, drafting: CutDrafting, look: Look, outlined = true): SvgNode {
  const d = rings.map((ring) => pathOf(ring)).join('')
  const lines = hatch === null ? '' : hatchPath(rings, hatch, drafting.spacing)
  return el('g', attrs, [
    el('path', { d, fill: look.colors.paper, stroke: 'none' }),
    ...(lines === '' ? [] : [el('path', { 'data-part': 'section-hatch', d: lines, fill: 'none', stroke: look.ink, 'stroke-width': lengthText(drafting.pen('finest')) })]),
    ...(outlined ? [el('path', { d, fill: 'none', stroke: look.ink, 'stroke-width': lengthText(drafting.pen('fine')), 'stroke-linejoin': 'miter' })] : [])
  ])
}

/** A hatch's path read back as its lines, y up: each `M x,y L x,y` as `hatchPath` writes it. */
const linesOf = (d: string): { points: (readonly [number, number])[] }[] =>
  [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ points: [[Number(m[1]), -Number(m[2])], [Number(m[3]), -Number(m[4])]] }))

/**
 * SHT-76: the drawing with every part's hatch (`section-hatch`) taken out from behind its words,
 * `boxes` in metres with y up, as a drafter leaves a hatch clear round a name that runs over it.
 */
export function hatchesClearOf(nodes: readonly SvgChild[], boxes: readonly Box[]): SvgChild[] {
  if (boxes.length === 0) return [...nodes]
  return nodes.map((node) => {
    if (typeof node === 'string') return node
    if (node.attrs['data-part'] !== 'section-hatch') return node.children.length === 0 ? node : { ...node, children: hatchesClearOf(node.children, boxes) }
    const kept = linesOutside(linesOf(String(node.attrs['d'])), boxes)
    return { ...node, attrs: { ...node.attrs, d: kept.map((line) => line.points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(4)},${(-y).toFixed(4)}`).join('')).join('') } }
  })
}
