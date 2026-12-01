/**
 * ARE-129: a street frontage drawn as a run of short edges.
 *
 * The plot's boundary is a list of corners (C13), so a plot on a bend, a crescent or a cul-de-sac
 * draws its street front as many short edges. Consecutive street edges that turn by no more than
 * `frontageTurn` where they meet, take the same set-back and are on the same street (or on none
 * named) are one frontage: the site measure, the site limits and the set-back check name it once,
 * at its nearest edge, instead of once per edge. A frontage holds two edges or more; a corner
 * plot's two streets turn too sharply to be one.
 *
 * Pure: the boundary's edges in, plain data out. Never throws.
 */
import type { AskedSetback, BoundaryEdge } from './plot'
import type { EdgeDistance } from './site'
import { tolerance } from './tolerances'
import { said, type Said } from '../messages/say'

/** One street frontage: two or more street edges in a row. */
export interface Frontage {
  /** Its edges by number, in order along the boundary; it may run on past the last edge to the first. */
  readonly edges: readonly number[]
  /** Its length along its edges, in metres. */
  readonly length: number
}

const sameSetback = (a: AskedSetback | null, b: AskedSetback | null): boolean =>
  a === b || (a !== null && b !== null && a.distance === b.distance && a.from === b.from && a.source === b.source)

/** The turn, in degrees, from one edge's way to the next one's. */
function turnBetween(a: Pick<BoundaryEdge, 'from' | 'to' | 'length'>, b: Pick<BoundaryEdge, 'from' | 'to' | 'length'>): number {
  const ax = (a.to.x - a.from.x) / a.length
  const ay = (a.to.y - a.from.y) / a.length
  const bx = (b.to.x - b.from.x) / b.length
  const by = (b.to.y - b.from.y) / b.length
  return (Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * 180) / Math.PI
}

type FrontageEdge = Pick<BoundaryEdge, 'edge' | 'from' | 'to' | 'length' | 'street' | 'streetName' | 'setback'>

/** Whether an edge and the one after it are one frontage. */
function joined(a: FrontageEdge, b: FrontageEdge): boolean {
  return a.street && b.street && a.length > 0 && b.length > 0 && a.streetName === b.streetName && sameSetback(a.setback, b.setback) && turnBetween(a, b) <= tolerance('frontageTurn')
}

/** The plot's street frontages of two edges or more, in the order their first edges come. */
export function streetFrontages(edges: readonly FrontageEdge[]): Frontage[] {
  const n = edges.length
  if (n < 2) return []
  const links = edges.map((edge, i) => joined(edge, edges[(i + 1) % n]!))
  // Every edge joined to the next: one frontage all the way round, from edge 1.
  const start = links.every(Boolean) ? 0 : (links.findIndex((link, i) => !link && edges[(i + 1) % n]!.street) + 1) % n
  const runs: number[][] = []
  let run: number[] = []
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n
    if (!edges[i]!.street) continue
    run.push(i)
    if (!links[i] || k === n - 1) {
      runs.push(run)
      run = []
    }
  }
  return runs
    .filter((r) => r.length > 1)
    .map((r) => ({ edges: r.map((i) => edges[i]!.edge), length: r.reduce((sum, i) => sum + edges[i]!.length, 0) }))
    .sort((a, b) => a.edges[0]! - b.edges[0]!)
}

/**
 * A frontage's nearest edge, as the building stands from it: the edge it reaches furthest past,
 * else the one it comes nearest. Undefined when no edge of it was measured.
 */
export function frontageNearest(frontage: Frontage, distances: readonly EdgeDistance[]): EdgeDistance | undefined {
  const own = distances.filter((d) => frontage.edges.includes(d.edge.edge))
  return own.sort((a, b) => b.past - a.past || a.distance - b.distance)[0]
}

/** How a line names a frontage: `the street frontage, edges 1 to 12`. */
export function frontageSaid(frontage: Frontage): Said {
  return said('check.boundary.frontage', { first: frontage.edges[0]!, last: frontage.edges.at(-1)! })
}

/** Each edge's frontage, by edge number. */
export function frontageOfEdge(frontages: readonly Frontage[]): Map<number, Frontage> {
  return new Map(frontages.flatMap((f) => f.edges.map((edge) => [edge, f] as const)))
}
