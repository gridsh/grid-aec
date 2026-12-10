/**
 * The three forms of an object made of upright blocks, as faces of the line scene.
 *
 * A fixture, a piece of furniture or a tree is raised as blocks: each an outline standing from a
 * bottom to a top, in metres. From the same blocks:
 *
 * - **fine** is every block as it is;
 * - **medium** is every block with the points that move its outline by less than a twentieth of a
 *   millimetre on paper left out, and the blocks too small to show at all dropped;
 * - **coarse** is the object as one solid: the footprint of the blocks at each height, joined, its
 *   outline simplified within a tenth of a millimetre on paper, and stacked heights of one footprint
 *   made one block, so blocks that overlap give no face inside the solid. Blocks turned across each
 *   other join in many corners, so this form can have more faces than the full shape;
 *   `lineSceneAt` then keeps the full shape.
 *
 * The errors are paper figures, so the forms are made for the drawing they are drawn in: a 1:200
 * drawing's coarse form lets go of more than a 1:100 drawing's. Medium and coarse never move an
 * outline by more than 0.2 mm on paper, whatever the scale they serve; a round plant keeps the
 * sides it needs to do that, so only an object of straight parts becomes a few faces.
 *
 * Each material keeps its own faces. Every face carries the object's part id.
 */
import type { LineFace, Phase } from '../../picture/contracts/scene'
import { counterClockwise, footprintsOf, joinFlat, prismFaces, simplifyFootprint, simplifyRing, uncovered, type Footprint, type Pt } from './shape'
import { formAt, type Forms } from './level'

export { formAt, type Forms }

/** What a drawing shows of an object: a plan shows it from above only, any other drawing shows its height too. */
export type View = 'plan' | 'any'

/** The errors a form may have, in millimetres on paper. */
export const FORMS_ERROR = {
  /** What the coarse form may move an outline by. */
  coarseOnPaper: 0.1,
  /** What the medium form may move an outline by; a block smaller than this in every direction is not drawn. */
  mediumOnPaper: 0.05,
  /** What no form may move an outline by. */
  limitOnPaper: 0.2,
} as const

/** One block of an object: an outline in the plan, standing from `bottom` to `top`, in metres. */
export interface Block {
  readonly outline: readonly Pt[]
  readonly bottom: number
  readonly top: number
  /** The block's own material, where it differs from the object's. */
  readonly material?: string | null
}

/** An object to draw, in the line scene's own frame: metres from its origin. */
export interface Body {
  readonly part: string
  readonly kind: string
  readonly material: string | null
  readonly phase: Phase
  readonly blocks: readonly Block[]
}

/** How big a body's box is, and where: its smallest and largest corner, in metres. */
export interface Box {
  readonly low: readonly [number, number, number]
  readonly high: readonly [number, number, number]
}

/** The box round a body's blocks. */
export function boxOf(body: Pick<Body, 'blocks'>): Box {
  const low: [number, number, number] = [Infinity, Infinity, Infinity]
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const block of body.blocks) {
    low[2] = Math.min(low[2], block.bottom)
    high[2] = Math.max(high[2], block.top)
    for (const [x, y] of block.outline) {
      low[0] = Math.min(low[0], x)
      low[1] = Math.min(low[1], y)
      high[0] = Math.max(high[0], x)
      high[1] = Math.max(high[1], y)
    }
  }
  return { low, high }
}

/** Metres a number of paper millimetres is at 1:`scale`. */
const onModel = (paper: number, scale: number): number => (paper * scale) / 1000

const materialOf = (body: Body, block: Block): string | null => (block.material === undefined ? body.material : block.material)

function faces(body: Body, material: string | null, footprint: Footprint, bottom: number, top: number, shows?: { readonly lid?: readonly Footprint[]; readonly floor?: readonly Footprint[] }): LineFace[] {
  return prismFaces(footprint, bottom, top, shows).map((rings) => ({ part: body.part, kind: body.kind, material, phase: body.phase, rings }))
}

/** Every block as it is. */
function fine(body: Body): LineFace[] {
  return body.blocks.flatMap((block) => faces(body, materialOf(body, block), [counterClockwise(block.outline)], block.bottom, block.top))
}

/** Every block with its outline simplified within `eps`, and the blocks smaller than that in every direction left out (the largest is kept, so nothing is left with nothing). */
function simplified(body: Body, eps: number): LineFace[] {
  const size = (block: Block): number => {
    const xs = block.outline.map((p) => p[0])
    const ys = block.outline.map((p) => p[1])
    return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), block.top - block.bottom)
  }
  const shown = body.blocks.filter((block) => size(block) >= eps)
  const kept = shown.length > 0 ? shown : [...body.blocks].sort((a, b) => size(b) - size(a)).slice(0, 1)
  return kept.flatMap((block) => faces(body, materialOf(body, block), [simplifyRing(counterClockwise(block.outline), eps, true)], block.bottom, block.top))
}

/** One band of heights an object has one footprint over. */
interface Band {
  bottom: number
  top: number
  footprints: Footprint[]
}

const keyOf = (footprints: readonly Footprint[]): string => JSON.stringify(footprints.map((f) => f.map((ring) => ring.map((p) => [Math.round(p[0] * 1e6), Math.round(p[1] * 1e6)]))))

/** Heights nearer than this, in metres, are one height. */
const SAME_HEIGHT = 1e-3

/** The object's blocks of one material as stacked solids, each the joined footprint of the blocks standing at its heights. */
function bandsOf(blocks: readonly Block[], eps: number): Band[] {
  const heights = [...new Set(blocks.flatMap((b) => [b.bottom, b.top]))].sort((a, b) => a - b)
  // Heights a millimetre apart are one height: a sliver of a band is a face to draw and nothing to see. A thin part
  // higher or lower than that keeps its own band, since its footprint may be all the plan shows of it.
  const levels: number[] = []
  for (const z of heights) if (levels.length === 0 || z - levels[levels.length - 1]! >= SAME_HEIGHT) levels.push(z)
  if (levels.length < 2) levels.push(heights[heights.length - 1]!)
  const bands: Band[] = []
  for (let i = 0; i + 1 < levels.length; i++) {
    const [bottom, top] = [levels[i]!, levels[i + 1]!]
    const middle = (bottom + top) / 2
    const standing = blocks.filter((b) => b.bottom < middle && b.top > middle)
    if (standing.length === 0) continue
    const footprints = footprintsOf(standing.map((b) => b.outline))
      .map((f) => simplifyFootprint(f, eps, true))
      .filter((f): f is Footprint => f !== null)
    if (footprints.length === 0) continue
    const last = bands[bands.length - 1]
    if (last !== undefined && last.top === bottom && keyOf(last.footprints) === keyOf(footprints)) last.top = top
    else bands.push({ bottom, top, footprints })
  }
  return bands
}

/** The object's footprint as one block from its lowest to its highest, material by material: what a plan shows of it, with no line for a step in its height. */
function planSymbol(body: Body, eps: number): LineFace[] {
  const byMaterial = new Map<string | null, Block[]>()
  for (const block of body.blocks) {
    const material = materialOf(body, block)
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), block])
  }
  return [...byMaterial].flatMap(([material, blocks]) => {
    const [bottom, top] = [Math.min(...blocks.map((b) => b.bottom)), Math.max(...blocks.map((b) => b.top))]
    return footprintsOf(blocks.map((b) => b.outline))
      .map((f) => simplifyFootprint(f, eps))
      .flatMap((f) => (f === null ? [] : faces(body, material, f, bottom, top)))
  })
}

/** The object as one solid, material by material. A plan is drawn from above, so it takes the plan symbol. */
function coarse(body: Body, scale: number, view: View): LineFace[] {
  const eps = onModel(FORMS_ERROR.coarseOnPaper, scale)
  return seamless(view === 'plan' ? planSymbol(body, eps) : joinedBands(body, eps))
}

/**
 * The object's blocks joined into stacked solids, material by material. Where one band stands on
 * another, the lower one's top shows only where the upper one does not cover it and the upper
 * one's bottom only where it overhangs: no face lies inside the solid, so the line crate finds no
 * sheet there to draw.
 */
function joinedBands(body: Body, eps: number): LineFace[] {
  const byMaterial = new Map<string | null, Block[]>()
  for (const block of body.blocks) {
    const material = materialOf(body, block)
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), block])
  }
  return [...byMaterial].flatMap(([material, blocks]) => {
    const bands = bandsOf(blocks, eps)
    return bands.flatMap((band, i) => {
      const [below, above] = [bands[i - 1], bands[i + 1]]
      return band.footprints.flatMap((f) => {
        const lid = above !== undefined && above.bottom === band.top ? uncovered([f], above.footprints) : [f]
        const floor = below !== undefined && below.top === band.bottom ? uncovered([f], below.footprints) : [f]
        return faces(body, material, f, band.bottom, band.top, { lid, floor })
      })
    })
  })
}

/** A form's faces with those of one material in one plane made one, where the blocks' sides meet: a seam between two of them would let what is behind show through. */
function seamless(faces: readonly LineFace[]): LineFace[] {
  const groups = new Map<string, LineFace[]>()
  for (const face of faces) {
    const key = `${face.part}|${face.kind}|${face.material}|${face.phase}`
    groups.set(key, [...(groups.get(key) ?? []), face])
  }
  return [...groups.values()].flatMap((group) => joinFlat(group.map((face) => face.rings)).map((rings) => ({ ...group[0]!, rings })))
}

/** Every point rounded to a whole micrometre, as the scene keeps them, so a tie between two points is a tie in whole numbers and is broken the same way wherever the object stands. */
function inMicrometres(body: Body): Body {
  const round = (v: number): number => Math.round(v * 1e6) / 1e6 + 0
  return { ...body, blocks: body.blocks.map((b) => ({ ...b, outline: b.outline.map((p): Pt => [round(p[0]), round(p[1])]), bottom: round(b.bottom), top: round(b.top) })) }
}

/**
 * The three forms of a body for a drawing at 1:`scale`. In a plan the coarse form is the plan symbol, whose outline is right from above and says nothing of the height. Where a form comes out with nothing in it
 * (an object smaller than the error), the object is drawn as the one box round it.
 */
export function bodyForms(stated: Body, scale: number, view: View = 'any'): Forms {
  const body = inMicrometres(stated)
  const whole = fine(body)
  const box = (): LineFace[] => {
    const { low, high } = boxOf(body)
    return faces(body, body.material, [[[low[0], low[1]], [high[0], low[1]], [high[0], high[1]], [low[0], high[1]]]], low[2], high[2])
  }
  const outline = coarse(body, scale, view)
  return { coarse: outline.length > 0 ? outline : box(), medium: seamless(simplified(body, onModel(FORMS_ERROR.mediumOnPaper, scale))), fine: seamless(whole) }
}
