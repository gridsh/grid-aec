/**
 * WRT-114: a room that goes round others (`around <room> [<room> ...]` on its line): a floor plate
 * round its core, a hall round a court.
 *
 *   room <id> "<name>" <use|-> <width> x <depth> at x,y around <room> [<room> ...]
 *   room <id> "<name>" <use|-> polygon x,y x,y x,y ... around <room>
 *
 * The room is its own outline less each room it names, grown by the wall between the two, so the
 * walls round the core are worked out as every other wall is. A named room standing free inside
 * it is a hole in it (ARE-6), as a room standing free in `rest` is; one that reaches its edge cuts
 * a notch. Unlike `rest`, only the rooms named are cut, and the room keeps the outline it is
 * written with, so other rooms may be placed by it.
 *
 * Pure: outlines in, the room's outline and its holes out, or the pieces it falls into.
 */
import type { MultiPolygon } from 'polygon-clipping'
import { leftOver, type RestPiece, type RestShape } from './rest'

type P = readonly [number, number]

/**
 * The floor of `outline` round the rooms `inner`, each already grown by the wall between: one
 * shape with its holes, or every piece it falls into (none when nothing is left).
 */
export function aroundShape(outline: readonly P[], inner: readonly MultiPolygon[]): { shape: RestShape } | { pieces: RestPiece[] } {
  return leftOver(outline, inner)
}
