/**
 * How a door or window opens, as a facade shows it (SHT-39): the usual marks of an elevation,
 * worked out here so the viewer only draws them.
 *
 * - `hinge`: two lines from the hinged edge's middle to the far edge's head and foot, drawn dashed:
 *   a leaf or casement, a pair of them hinged at their outer edges, a high-level window.
 * - `fold`: a zigzag across the panels of a folding door, drawn dashed.
 * - `slide`: an arrow along the panel, one for each panel of a sliding door or window, one into
 *   the wall for a pocket door.
 * - `lift`: an upward arrow for a roller or a garage door.
 *
 * A fixed window has none, a doorless opening has none, and a door that states neither its kind nor
 * its hinge is undecided and has none. Each mark is polylines in the facade's own `[u, z]`.
 * The ranges follow `openingParts` (the 3D parts), so a mark sits on the leaf or sash drawn there.
 */

import type { Opening, Wall } from '../types/floorplan'
import { doorKindOf, foldingPanels, pairLeaves, partHeight, partWidth, windowKindOf } from './openingKinds'
import { limit } from './tolerances'
import { openingSpan } from './wall'

export type FacadeOpeningMarkKind = 'hinge' | 'fold' | 'slide' | 'lift'

/** One mark: the lines it is drawn with, each a polyline of `[u, z]` points. */
export interface FacadeOpeningMark {
  readonly kind: FacadeOpeningMarkKind
  readonly paths: readonly (readonly (readonly [number, number])[])[]
}

type Range = readonly [number, number]
type Pair = readonly [number, number]

/** The wall's terms: along from its start, up from the floor. */
interface Region {
  readonly along: Range
  readonly up: Range
}

/** How far the head of an arrow reaches back along it, as a share of the arrow. */
const HEAD_BACK = 0.25
/** How far the head's barbs spread to each side, as a share of the arrow's length. */
const HEAD_SPREAD = 0.12
/** How much of a panel an arrow covers, as a share of the panel's width. */
const ARROW_SHARE = 0.6

/**
 * The marks of one opening, in the facade's terms. `uAt` takes a place along the wall to `u`
 * and `zAt` a height up from the floor to `z`, as the facade sees the opening.
 */
export function facadeOpeningMarks(opening: Opening, wall: Wall, uAt: (along: number) => number, zAt: (up: number) => number): readonly FacadeOpeningMark[] {
  if (opening.type === 'opening' || wall.virtual === true || !(wall.thickness > 0)) return []
  const span = openingSpan(opening)
  const [a0, a1] = [span.from, span.to]
  const width = a1 - a0
  const bottom = opening.sill
  const top = opening.sill + opening.height
  const face = Math.min(limit('frameFace'), width / 4, opening.height / 4)
  const startHung = (opening.hinge ?? 'start') === 'start'
  const fromHinge = (s0: number, s1: number): Range => (startHung ? [a0 + s0, a0 + s1] : [a1 - s1, a1 - s0])
  const at = (along: number, up: number): Pair => [uAt(along), zAt(up)]
  const marks: FacadeOpeningMark[] = []

  // A leaf or casement hinged at one end of `region`: the hinged edge's middle to the far head and foot.
  const hinged = (region: Region, hingeAtStart: boolean): FacadeOpeningMark => {
    const [near, far] = hingeAtStart ? region.along : [region.along[1], region.along[0]]
    return { kind: 'hinge', paths: [[at(far, region.up[0]), at(near, (region.up[0] + region.up[1]) / 2), at(far, region.up[1])]] }
  }
  // An arrow along `along` at height `up`, pointing toward its end `toEnd` or its start.
  const arrow = (along: Range, up: number, toEnd: boolean): FacadeOpeningMark => {
    const length = along[1] - along[0]
    const tip = toEnd ? along[1] : along[0]
    const tail = toEnd ? along[0] : along[1]
    const back = toEnd ? tip - length * HEAD_BACK : tip + length * HEAD_BACK
    const spread = length * HEAD_SPREAD
    return { kind: 'slide', paths: [[at(tail, up), at(tip, up)], [at(back, up + spread), at(tip, up), at(back, up - spread)]] }
  }
  const shrunk = (range: Range): Range => {
    const margin = ((range[1] - range[0]) * (1 - ARROW_SHARE)) / 2
    return [range[0] + margin, range[1] - margin]
  }
  const sliding = (inside: Range, rise: Range): FacadeOpeningMark[] => {
    const middle = (inside[0] + inside[1]) / 2
    const up = (rise[0] + rise[1]) / 2
    return [arrow(shrunk([inside[0], middle]), up, false), arrow(shrunk([middle, inside[1]]), up, true)]
  }

  if (opening.type === 'door') {
    const states = (opening.kind !== undefined && opening.kind !== null) || opening.hinge !== undefined
    if (!states) return []
    const kind = doorKindOf(opening.kind)
    const clear: Range = [bottom, top - face]
    const inside: Range = [a0 + face, a1 - face]
    if (kind === 'single' || kind === 'folding') {
      const opens = Math.min(partWidth(width, opening.opens), width - face) - face
      const leaf = fromHinge(face, face + opens)
      if (kind === 'single') marks.push(hinged({ along: leaf, up: clear }, startHung))
      else {
        const panels = foldingPanels(opens + face, limit('foldingPanel'))
        const points: Pair[] = []
        for (let k = 0; k <= panels; k++) points.push(at(leaf[0] + ((leaf[1] - leaf[0]) * k) / panels, k % 2 === 0 ? clear[1] : clear[0]))
        marks.push({ kind: 'fold', paths: [points] })
      }
    } else if (kind === 'double') {
      const [main] = pairLeaves(width, opening.opens)
      const split = Math.min(Math.max(main, face), width - face)
      marks.push(hinged({ along: fromHinge(face, split), up: clear }, startHung), hinged({ along: fromHinge(split, width - face), up: clear }, !startHung))
    } else if (kind === 'sliding') {
      marks.push(...sliding(inside, clear))
    } else if (kind === 'pocket') {
      marks.push(arrow(shrunk(inside), (clear[0] + clear[1]) / 2, !startHung))
    } else {
      const centre = (a0 + a1) / 2
      const [z0, z1] = [clear[0] + (clear[1] - clear[0]) * 0.2, clear[1] - (clear[1] - clear[0]) * 0.2]
      const spread = (z1 - z0) * HEAD_SPREAD
      marks.push({ kind: 'lift', paths: [[at(centre, z0), at(centre, z1)], [at(centre - spread, z1 - (z1 - z0) * HEAD_BACK), at(centre, z1), at(centre + spread, z1 - (z1 - z0) * HEAD_BACK)]] })
    }
    return marks
  }

  // A window with no kind stated is drawn as before, with no marks.
  if (opening.kind === undefined || opening.kind === null) return []
  const kind = windowKindOf(opening.kind)
  const inside: Range = [a0 + face, a1 - face]
  const rise: Range = [bottom + face, top - face]
  if (kind === 'fixed') return []
  if (kind === 'sliding') return sliding(inside, rise)
  const inner = inside[1] - inside[0]
  if (kind === 'double') {
    const [main] = pairLeaves(inner, opening.opens === undefined ? undefined : { ...opening.opens, width: Math.min(opening.opens.width, inner) })
    const split = startHung ? inside[0] + main : inside[1] - main
    const [first, second]: [Range, Range] = startHung ? [[inside[0], split], [split, inside[1]]] : [[split, inside[1]], [inside[0], split]]
    return [hinged({ along: first, up: rise }, startHung), hinged({ along: second, up: rise }, !startHung)]
  }
  const opensWide = Math.min(partWidth(width, opening.opens), inner)
  const opensHigh = Math.min(partHeight(opening.height, opening.opens), rise[1] - rise[0])
  const along: Range = startHung ? [inside[0], inside[0] + opensWide] : [inside[1] - opensWide, inside[1]]
  return [hinged({ along, up: [rise[0], rise[0] + opensHigh] }, startHung)]
}
