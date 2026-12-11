/**
 * SHT-54: a room's ceiling and its bulkheads in a section.
 *
 * A room that states a ceiling (LVL-4) is drawn as the 3D model builds it (`roomCeiling`): a thin
 * board whose underside is at the piece's height above the room's floor, the flat part of the
 * ceiling at the room's height and each lowered zone at its own. Along the line this gives:
 *
 * - the boards the line cuts, one per stretch of a piece, joined by a vertical board where two
 *   stretches of different height meet (the bulkhead's side, cut);
 * - the void over each stretch, from the board up to the top of the room's storey: the space the
 *   ceiling leaves above it. Under a sloped roof the underside is the roof's own and no void is given;
 * - the edges of each lowered zone that stand against the flat part of the ceiling, between the
 *   two heights, for the section to lay down as faces beyond the cut, which hide what is behind them.
 *
 * Pure and total: a ceiling that cannot be worked out gives nothing. The section's own
 * coordinates are the module's: `x` across, `y` the height from the ground floor's floor level.
 */
import type { MultiPolygon } from 'polygon-clipping'
import type { Room } from '../types/floorplan'
import type { CeilingPiece } from './envelope'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { inPieces, piecesAsRings } from './polygons'
import { tolerance } from './tolerances'

/** One edge of a lowered zone, seen as a face between two heights when it stands beyond the cut. */
export interface CeilingEdge {
  readonly a: Vec2
  readonly b: Vec2
  /** The plan's direction the face looks toward. */
  readonly outward: Vec2
  readonly y0: number
  readonly y1: number
}

export interface CeilingOnSection {
  /** The boards cut, as rings, counter-clockwise: each stretch's board and each step between two. */
  readonly cut: readonly (readonly Vec2[])[]
  /** The void over each stretch of the ceiling, up to the top of the storey, as rings. */
  readonly above: readonly (readonly Vec2[])[]
  /** The edges of the zones that face the flat ceiling, to be drawn as faces where they lie beyond the line. */
  readonly edges: readonly CeilingEdge[]
  /** The height of the flat part's underside and each zone's, in metres from the datum, lowest first. */
  readonly levels: readonly { readonly zone: string | null; readonly level: number }[]
}

export interface CeilingInput {
  readonly room: Room
  /** `roomCeiling`'s pieces for the room. */
  readonly pieces: readonly CeilingPiece[]
  /** The level of the room's floor, its own rise included. */
  readonly floorLevel: number
  /** The top of the room's storey, to lift the void to; null under a sloped roof, where none is given. */
  readonly top: number | null
  /** Where the line crosses a shape of the plan, as stretches of x. */
  readonly stretches: (pieces: MultiPolygon) => readonly (readonly [number, number])[]
  readonly snap: (v: number) => number
}

const board = (snap: (v: number) => number, x0: number, x1: number, y0: number, y1: number): Vec2[] => [
  { x: snap(x0), y: snap(y0) },
  { x: snap(x1), y: snap(y0) },
  { x: snap(x1), y: snap(y1) },
  { x: snap(x0), y: snap(y1) }
]

/** The room's ceiling along the line, or null when it has none to draw. */
export function ceilingOnSection(input: CeilingInput): CeilingOnSection | null {
  const { pieces, floorLevel, top, stretches, snap } = input
  if (pieces.length === 0) return null
  const thick = tolerance('ceilingBoard')
  const none = tolerance('noLength')
  const levelOf = (piece: CeilingPiece): number => floorLevel + piece.height

  const runs: { from: number; to: number; level: number }[] = []
  for (const piece of pieces) {
    for (const [from, to] of stretches(piece.pieces)) runs.push({ from, to, level: levelOf(piece) })
  }
  runs.sort((p, q) => p.from - q.from)

  const cut: Vec2[][] = []
  const above: Vec2[][] = []
  for (const run of runs) {
    cut.push(board(snap, run.from, run.to, run.level, run.level + thick))
    if (top !== null && top - (run.level + thick) > none) above.push(board(snap, run.from, run.to, run.level + thick, top))
  }
  // Where one stretch ends and another of a different height begins, the board turns through the step.
  for (let i = 0; i + 1 < runs.length; i++) {
    const p = runs[i]!
    const q = runs[i + 1]!
    if (Math.abs(q.from - p.to) > none || Math.abs(q.level - p.level) <= none) continue
    const x = p.to
    cut.push(board(snap, x - thick / 2, x + thick / 2, Math.min(p.level, q.level), Math.max(p.level, q.level) + thick))
  }

  // The edges of each zone that stand against the flat part of the ceiling.
  const flat = pieces.find((piece) => piece.zone === null)
  const edges: CeilingEdge[] = []
  if (flat !== undefined) {
    const reach = tolerance('gap')
    for (const zone of pieces) {
      if (zone.zone === null) continue
      const zoneLevel = levelOf(zone)
      const flatLevel = levelOf(flat)
      if (Math.abs(zoneLevel - flatLevel) <= none) continue
      // A lowered zone's side faces the flat ceiling; a raised one (a recess) faces into itself.
      const lowered = zoneLevel < flatLevel
      for (const ring of piecesAsRings(zone.pieces)) {
        const sign = signedArea(ring.outline) >= 0 ? 1 : -1
        for (let i = 0; i < ring.outline.length; i++) {
          const a = ring.outline[i]!
          const b = ring.outline[(i + 1) % ring.outline.length]!
          const dx = b.x - a.x
          const dy = b.y - a.y
          const len = Math.hypot(dx, dy)
          if (!(len > none)) continue
          // Outward of the zone: to the right of a counter-clockwise ring's direction.
          const out: Vec2 = { x: (sign * dy) / len, y: (-sign * dx) / len }
          const probe: Vec2 = { x: (a.x + b.x) / 2 + out.x * reach, y: (a.y + b.y) / 2 + out.y * reach }
          if (!inPieces(flat.pieces, probe)) continue
          edges.push({ a, b, outward: lowered ? out : { x: -out.x, y: -out.y }, y0: Math.min(zoneLevel, flatLevel), y1: Math.max(zoneLevel, flatLevel) })
        }
      }
    }
  }

  if (cut.length === 0 && edges.length === 0) return null
  return {
    cut,
    above,
    edges,
    levels: pieces.map((piece) => ({ zone: piece.zone, level: snap(levelOf(piece)) })).sort((p, q) => p.level - q.level)
  }
}
