/**
 * SHT-30: a glazed wall seen in elevation as a curtain wall: glass divided by upright members
 * (mullions) and cross members (transoms) at a stated spacing. Pure: it works out only where the
 * members stand; the viewer draws them.
 */
import type { FloorPlan, Wall } from '../types/floorplan'
import { limit, tolerance } from './tolerances'
import { wallGlazed, wallTypeOf } from './partTypes'

/** How far apart a curtain wall's members stand, in metres. */
export interface CurtainSpacing {
  readonly mullion: number
  readonly transom: number
}

/** The spacing of a glazed wall's members: its type's own, else Grid's default; null for a wall that is not glazed. */
export function curtainWallOf(plan: Pick<FloorPlan, 'types'>, wall: Pick<Wall, 'wallType' | 'virtual'>): CurtainSpacing | null {
  if (!wallGlazed(plan, wall)) return null
  const type = wallTypeOf(plan, wall)
  return { mullion: type?.mullionSpacing ?? limit('curtainMullion'), transom: type?.transomSpacing ?? limit('curtainTransom') }
}

/** A member: where it stands across (`u`) or up (`z`), and the stretch of the face it runs over. */
export interface CurtainMember {
  readonly at: number
  readonly from: number
  readonly to: number
}

/** The members of a curtain wall's face: uprights by `u`, cross members by height. */
export interface CurtainGrid {
  readonly mullions: readonly CurtainMember[]
  readonly transoms: readonly CurtainMember[]
}

type Ring = readonly (readonly [number, number])[]

/** The lowest and highest point of a ring along `axis` (0: u, 1: z) at `at` on the other axis, or null when it misses. */
function spanAt(ring: Ring, axis: 0 | 1, at: number): readonly [number, number] | null {
  const other = axis === 0 ? 1 : 0
  const found: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const [lo, hi] = a[axis] <= b[axis] ? [a, b] : [b, a]
    if (at < lo[axis] || at > hi[axis] || hi[axis] - lo[axis] <= tolerance('noLength')) continue
    found.push(lo[other] + ((at - lo[axis]) / (hi[axis] - lo[axis])) * (hi[other] - lo[other]))
  }
  return found.length < 2 ? null : [Math.min(...found), Math.max(...found)]
}

/**
 * The members of a face at a spacing: the uprights from the face's left edge, the cross members
 * from its bottom, none on an edge, each running over the face's outline.
 */
export function curtainGrid(face: { readonly u0: number; readonly u1: number; readonly bottom: number; readonly top: number; readonly outline: Ring }, spacing: CurtainSpacing): CurtainGrid {
  const edge = tolerance('noLength')
  const at = (from: number, to: number, step: number): number[] => {
    const out: number[] = []
    for (let k = 1; from + k * step < to - edge; k++) out.push(Number((from + k * step).toFixed(6)) + 0)
    return out
  }
  const members = (axis: 0 | 1, stands: readonly number[]): CurtainMember[] =>
    stands.flatMap((x) => {
      const span = spanAt(face.outline, axis, x)
      return span === null || span[1] - span[0] <= edge ? [] : [{ at: x, from: span[0], to: span[1] }]
    })
  return {
    mullions: members(0, at(face.u0, face.u1, spacing.mullion)),
    transoms: members(1, at(face.bottom, face.top, spacing.transom))
  }
}
