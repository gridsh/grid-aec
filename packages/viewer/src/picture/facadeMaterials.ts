/**
 * SHT-35: the wall materials on an elevation, drawn: each wall face of a material (CNT-15's wall
 * types) carries its family's pattern, in the face's ink at the hatch's pen, and in the working look
 * a light tone of its own; the key under the picture lists each material drawn with its pattern.
 *
 * The core decides which face is of which material and cuts each pattern to its face
 * (`facadeMaterials`, `bondLines`, `stippleDots`, `hatchRings`); this only says how large each
 * family's pattern is drawn and in what tone. A pattern is drawn at a size on paper, as a roof's
 * courses are (VEW-12): one base step of `BASE_MM` on paper in a look whose lines are on paper, of
 * `BASE_PX` pixels on the screen, so it reads alike at 1:200 and at 1:50.
 *
 * SHT-80: a roof covered in standing seam has its seams drawn down each plane's slope, where a
 * tiled roof's courses lie level along the eaves: on the side that looks at a plane's eaves they
 * stand square to the eaves; on a gable side no plane faces the side, so only the roof's edge is
 * drawn there, as before.
 *
 * Pure: no DOM, no React.
 */
import type { Facade, FacadeFace, FloorPlan, MaterialFamily, MaterialHatch, Segment, Vec2 } from '@ongrid/floorplan/geometry'
import { bondLines, facadeFaceRings, facadeMaterials, hatchLines, hatchRings, planFloors, roofBuildUp, stippleDots } from '@ongrid/floorplan/geometry'
import type { Look } from './look'
import { TECHNICAL_LOOK, lengthText, lineMetres, paperScaleOf } from './look'
import type { PictureKey } from './faults'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'
import { KEY_SWATCH, writingBand, type KeyEntry } from './writing'
import { ENGLISH_WORDS, drawingText, type DrawingWords } from './words'

/** The base step of every pattern: in millimetres on paper, and in pixels on the screen. */
const BASE_MM = 1
const BASE_PX = 4
/** The base step of a pattern in the key's swatch, in pixels. */
const SWATCH_BASE_PX = 2.5
/** How long a stipple's dot is drawn, as a share of its family's spacing. */
const DOT_SHARE = 0.15

/**
 * How each family is drawn, in base steps: masonry as courses with staggered joints (`course`,
 * `perpend`; a unit is two perpends long), render as a stipple (`dots`), concrete as panel joints
 * (`course` and upright joints in line, `grid`), and a material Grid does not know with the plan's
 * hatch for its place in the list (`hatch`).
 */
const PATTERNS: Readonly<Record<MaterialFamily, { readonly course?: number; readonly perpend?: number; readonly grid?: number; readonly dots?: number; readonly hatch?: number }>> = {
  brick: { course: 1, perpend: 1.5 },
  block: { course: 2, perpend: 2 },
  stone: { course: 3, perpend: 2.5 },
  render: { dots: 1.5 },
  cladding: { course: 1 },
  concrete: { course: 5, grid: 10 },
  other: { hatch: 1.5 }
}

/** The tone each family takes in a look whose lines are pixels (the working look); none on paper. */
const TONES: Readonly<Record<MaterialFamily, string | undefined>> = {
  brick: '#ecd3c6',
  block: '#e4e2dc',
  stone: '#ece4d2',
  render: '#f5f2ea',
  cladding: '#e8dcc6',
  concrete: '#dfdfdc',
  other: undefined
}

/** The patterns' lines and dots cut to `rings`, at a base step of `base`. */
function patternOf(family: MaterialFamily, index: number, rings: readonly (readonly Vec2[])[], base: number, hatches: readonly MaterialHatch[]): { lines: (readonly [Vec2, Vec2])[]; dots: Vec2[]; dotLength: number } {
  const p = PATTERNS[family]
  const lines: (readonly [Vec2, Vec2])[] = []
  let dots: Vec2[] = []
  if (p.course !== undefined) lines.push(...bondLines(rings, p.course * base, (p.perpend ?? 0) * base))
  if (p.grid !== undefined) lines.push(...hatchRings(rings, p.grid * base, Math.PI / 2))
  if (p.dots !== undefined) dots = stippleDots(rings, p.dots * base)
  // VEW-120: each hatch at its own spacing, as the plan draws it.
  const hatch = hatches.length > 0 ? hatches[index % hatches.length]! : null
  if (p.hatch !== undefined && hatch !== null) for (const angle of hatch.angles) lines.push(...hatchRings(rings, p.hatch * base * hatch.spacing, (angle * Math.PI) / 180))
  return { lines, dots, dotLength: (p.dots ?? 0) * base * DOT_SHARE }
}

/** SHT-35: what the elevation draws of its walls' materials: each face's tone and pattern, and the key. */
export interface FacadeMaterialDrawing {
  /** The tone of the face at this place in `facade.faces`, or undefined to keep the look's. */
  readonly tone: (face: number) => string | undefined
  /** The face's pattern, in its ink, to draw over its fill and under its openings. */
  readonly marks: (face: number, ink: string) => SvgNode[]
  /** The key's band, `width` pixels wide, or null when no material is drawn. */
  readonly band: (width: number) => PictureKey | null
}

/** SHT-35: the wall materials a facade shows, ready to draw at this zoom and scale. */
export function facadeMaterialDrawing(plan: Pick<FloorPlan, 'types' | 'walls'>, facade: Facade, look: Look, metresPerPixel: number, paperScale?: number, words: DrawingWords = ENGLISH_WORDS): FacadeMaterialDrawing {
  const materials = facadeMaterials(plan, facade)
  const onPaper = look.lines.unit === 'mm'
  const base = onPaper ? (BASE_MM * (paperScale ?? paperScaleOf(metresPerPixel))) / 1000 : BASE_PX * metresPerPixel
  const pen = lengthText(lineMetres(look, metresPerPixel, paperScale).width('hatch'))
  const hatches = (look.detail ?? TECHNICAL_LOOK.detail)?.hatches ?? []
  const byFace = new Map<number, (typeof materials)[number]>()
  for (const material of materials) for (const face of material.faces) byFace.set(face, material)
  const toneOf = (family: MaterialFamily): string | undefined => (onPaper ? undefined : TONES[family])
  const d = (lines: readonly (readonly [Vec2, Vec2])[], dots: readonly Vec2[], dotLength: number, flip: (p: Vec2) => Vec2): string =>
    lines.map(([a, b]) => `M${lengthText(flip(a).x)},${lengthText(flip(a).y)}L${lengthText(flip(b).x)},${lengthText(flip(b).y)}`).join('') +
    dots.map((p) => `M${lengthText(flip(p).x - dotLength / 2)},${lengthText(flip(p).y)}h${lengthText(dotLength)}`).join('')
  return {
    tone: (face) => {
      const material = byFace.get(face)
      return material === undefined ? undefined : toneOf(material.family)
    },
    marks: (face, ink) => {
      const material = byFace.get(face)
      const shape = facade.faces[face]
      if (material === undefined || shape === undefined) return []
      const pattern = patternOf(material.family, material.index, facadeFaceRings(shape), base, hatches)
      // The picture's y runs down the page: a height `z` is drawn at -z.
      const path = d(pattern.lines, pattern.dots, pattern.dotLength, (p) => ({ x: p.x, y: -p.y }))
      if (path === '') return []
      return [el('path', { 'data-part': 'facade-material', 'data-material': material.material, 'data-family': material.family, d: path, fill: 'none', stroke: ink, 'stroke-width': pen, 'stroke-linecap': 'butt', 'pointer-events': 'none' })]
    },
    band: (width) => {
      if (materials.length === 0) return null
      const { width: w, height: h } = KEY_SWATCH
      const box = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]
      const entries: KeyEntry[] = materials.map((material) => {
        // Drawn y up as on the facade, then turned to the swatch's y down.
        const pattern = patternOf(material.family, material.index, [box], SWATCH_BASE_PX, hatches)
        const flip = (p: Vec2): Vec2 => ({ x: p.x, y: h - p.y })
        return {
          swatch: 'pattern',
          color: look.ink,
          words: drawingText(words, 'drawing.key.material', { material: material.material }),
          pattern: { lines: pattern.lines.map(([a, b]) => [flip(a), flip(b)] as const), dots: pattern.dots.map(flip), fill: toneOf(material.family) ?? look.colors.paper }
        }
      })
      return writingBand(null, entries, width, look.colors, words)
    }
  }
}

/** SHT-80: how far apart a standing seam's seams are drawn, in metres on the roof, unless that is closer than a course. */
const SEAM_PITCH = 0.5
/** SHT-80: the words a covering's material names a standing seam with. */
const SEAM_WORDS = /\bseam/i

/**
 * SHT-80: the floors whose roof is covered in standing seam: the roof's build-up (C35) whose
 * covering, its first layer of kind `covering`, else its top layer, names a seam.
 */
export function standingSeamFloors(plan: FloorPlan): ReadonlySet<string> {
  const floors = new Set<string>()
  for (const floor of planFloors(plan)) {
    const layers = roofBuildUp(plan, floor.id)?.layers ?? []
    const covering = layers.find((layer) => layer.kind === 'covering') ?? layers[0]
    if (covering !== undefined && SEAM_WORDS.test(covering.material)) floors.add(floor.id)
  }
  return floors
}

/**
 * SHT-80: a roof plane's seams as seen, `[u, z]`, at least `least` apart: down the slope, which
 * on the facade runs along the plane's verges (its sides square to the eaves on the plan, so
 * parallel to the slope), and square to the eaves where the plane has no verge (a hipped plane
 * looking at the side).
 */
export function roofSeamLines(face: Pick<FacadeFace, 'outline' | 'roofLines'>, least: number): Segment[] {
  const ring = face.outline.map(([u, z]) => ({ x: u, y: z }))
  const verge = face.roofLines.find((line) => line.kind === 'verge' && Math.hypot(line.to[0] - line.from[0], line.to[1] - line.from[1]) > 0)
  const angle = verge === undefined ? Math.PI / 2 : Math.atan2(verge.to[1] - verge.from[1], verge.to[0] - verge.from[0])
  return hatchLines(ring, Math.max(SEAM_PITCH, least), angle)
}
