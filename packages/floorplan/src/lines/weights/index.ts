/**
 * The pen each line of a view is drawn with, from the drafting table (`geometry/drafting.ts`):
 * what the view cuts with the heaviest pen, an edge in view with the next, and the further back
 * a line lies the finer its pen.
 *
 * - **Cut**: a wall, a slab, a roof, a column, a stair or a beam the view cuts takes the `cut`
 *   pen; a door's or a window's frame and leaf cut, the `medium` one; glass and a fitting cut,
 *   `fine`.
 * - **In view**: an edge of a building's part takes its plane's pen. The planes are the
 *   distinct depths of the parts' lines, nearest first, those within `facadeSameDepth` of each
 *   other one plane: the front plane (`near`), the next (`back`) and every one behind (`far`).
 *   A silhouette (an outline, where the part stands against what lies behind it) takes a pen a
 *   step heavier than its plane's: `medium` on the front plane, the profile next after the cut.
 *   In a plan an edge in view below the cut is `medium`, as the drafting table has it.
 * - **Openings, joints, glazing and materials**: a door's and a window's own edges, a joint
 *   between two parts in one plane, the edges of glass and a change of material on a face, the
 *   `opening` role and the finest pen.
 * - **Hidden** lines, asked for, the finest pen; a **figure**'s, the finest too, whatever its
 *   treatment, so it never reads as part of the building.
 *
 * The role is what a picture's look draws the line as; the pen is the drafting table's weight
 * for a sheet. Nothing here looks at the paper: the same line keeps its role at every scale.
 */
import { DRAFTED_WEIGHTS, type LineWeight } from '../../geometry/drafting'
import { tolerance } from '../../geometry/tolerances'
import type { SetView, ViewLine } from '../views'

/** What a line is drawn as. */
export type LineRole = 'cut' | 'near' | 'back' | 'far' | 'opening' | 'hidden' | 'figure'

/** A line with its role, its plane's tier (0 the front) and its pen. */
export interface WeighedLine extends ViewLine {
  readonly role: LineRole
  readonly tier: 0 | 1 | 2
  readonly pen: LineWeight
}

/** The parts of a door or a window, and its glass. */
const OPENING_PARTS: ReadonlySet<string> = new Set(['frame', 'leaf', 'glass', 'window', 'door', 'sill', 'sash', 'head'])
/** The parts a cut through takes the heaviest pen for: the building's structure and its shell. */
const STRUCTURE: ReadonlySet<string> = new Set(['wall', 'slab', 'roof', 'parapet', 'column', 'beam', 'stair', 'floor', 'rake', 'ramp', 'facade'])

/**
 * Each depth's plane: depths within `same` of the first of a run share its plane, ranked from
 * the front, every plane past the second the third.
 */
export function depthTiers(depths: readonly number[], same: number = tolerance('facadeSameDepth')): Map<number, 0 | 1 | 2> {
  const sorted = [...new Set(depths)].sort((x, y) => x - y)
  const tiers = new Map<number, 0 | 1 | 2>()
  let rank = 0
  let start: number | null = null
  for (const depth of sorted) {
    if (start !== null && depth - start > same) {
      rank++
      start = depth
    }
    start ??= depth
    tiers.set(depth, Math.min(rank, 2) as 0 | 1 | 2)
  }
  return tiers
}

const TIER_ROLE = ['near', 'back', 'far'] as const
const TIER_PEN: readonly LineWeight[] = ['fine', 'finest', 'finest']
/** A silhouette's pen, a step heavier than its plane's: the front plane's profile next after the cut. */
const PROFILE_PEN: readonly LineWeight[] = ['medium', 'fine', 'fine']

/** The role and pen of one line, its plane's tier given. */
export function weighLine(line: ViewLine, view: SetView['kind'], tier: 0 | 1 | 2): { readonly role: LineRole; readonly pen: LineWeight } {
  if (line.part.floor === 'figure' || line.kind === 'figure') return { role: 'figure', pen: 'finest' }
  if (line.kind === 'hidden') return { role: 'hidden', pen: 'finest' }
  const kind = line.part.kind
  if (line.kind === 'cut') {
    if (STRUCTURE.has(kind)) return { role: 'cut', pen: kind === 'column' ? DRAFTED_WEIGHTS.cutColumn : DRAFTED_WEIGHTS.cutWall }
    if (kind === 'glass') return { role: 'opening', pen: DRAFTED_WEIGHTS.windowGlass }
    if (OPENING_PARTS.has(kind)) return { role: 'opening', pen: kind === 'leaf' ? DRAFTED_WEIGHTS.doorLeaf : DRAFTED_WEIGHTS.windowFrame }
    return { role: 'near', pen: DRAFTED_WEIGHTS.fixture }
  }
  // A joint between parts in one plane, a change of material or glass is no edge in depth.
  if (line.kind === 'glazing' || line.kind === 'material' || line.kind === 'border' || OPENING_PARTS.has(kind)) return { role: 'opening', pen: 'finest' }
  if (view === 'plan') return kind === 'item' ? { role: 'near', pen: DRAFTED_WEIGHTS.furniture } : { role: 'near', pen: DRAFTED_WEIGHTS.edgeInView }
  // A silhouette, where a part stands against what lies behind it, reads before a crease of its plane.
  return { role: TIER_ROLE[tier], pen: (line.kind === 'outline' ? PROFILE_PEN : TIER_PEN)[tier]! }
}

/** Every line of a view weighed: its plane from the depths of the building's own edges in view. */
export function weighLines(lines: readonly ViewLine[], view: SetView['kind']): WeighedLine[] {
  const planes = lines.filter((l) => l.kind !== 'cut' && l.kind !== 'hidden' && l.part.floor !== 'figure' && !OPENING_PARTS.has(l.part.kind)).map((l) => l.depth)
  const tiers = depthTiers(planes)
  const sorted = [...tiers.keys()]
  // A line not on a plane of its own (an opening's, a figure's) takes the plane at or behind it.
  const tierOf = (depth: number): 0 | 1 | 2 => tiers.get(depth) ?? tiers.get(sorted.find((d) => d >= depth - tolerance('facadeSameDepth')) ?? NaN) ?? 2
  return lines.map((line) => {
    const tier = tierOf(line.depth)
    return { ...line, tier, ...weighLine(line, view, tier) }
  })
}

/** Whether a line is a cut through the building's structure or shell: those cut together are drawn as one shape. */
export function cutsStructure(line: ViewLine): boolean {
  return line.kind === 'cut' && line.part.floor !== 'figure' && STRUCTURE.has(line.part.kind)
}
