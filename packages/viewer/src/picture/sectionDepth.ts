/**
 * A section's depth drawn (SHT-51): what lies beyond the cut is drawn in the pen of its plane, the
 * nearest plane heaviest, as an elevation grades its faces. Pure: no DOM, no React.
 */
import { tolerance, type SectionFace } from '@ongrid/floorplan/geometry'
import type { LinePart } from './look'

/** The line part of a plane beyond the cut, 0 the nearest. */
const TIER_PARTS: readonly LinePart[] = ['elevationNear', 'elevationBack', 'elevationFar']

/**
 * Each face's plane beyond the cut: 0 the nearest, 1 set back, 2 furthest back. Faces within
 * `facadeSameDepth` of the plane's first share it, as in a facade.
 */
export function sectionTiers(faces: readonly Pick<SectionFace, 'depth'>[]): readonly (0 | 1 | 2)[] {
  const sorted = [...new Set(faces.map(({ depth }) => depth))].sort((a, b) => a - b)
  const tiers = new Map<number, 0 | 1 | 2>()
  let rank = 0
  let start: number | null = null
  for (const depth of sorted) {
    if (start !== null && depth - start > tolerance('facadeSameDepth')) {
      rank++
      start = depth
    }
    start ??= depth
    tiers.set(depth, Math.min(rank, 2) as 0 | 1 | 2)
  }
  return faces.map(({ depth }) => tiers.get(depth)!)
}

/** The line part a face beyond the cut is drawn with, by its plane. */
export const beyondPart = (tier: 0 | 1 | 2): LinePart => TIER_PARTS[tier]!
