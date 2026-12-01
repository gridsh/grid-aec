/**
 * SHT-33: `grid_view kind=facade`'s dimension chains: what it asks for (`dimensions`, `marks`), and
 * the chains drawn, in words and as data, as a section's are (VEW-89).
 */
import type { FacadeChain, FacadeChainOptions } from '@ongrid/floorplan/geometry'
import { ToolRefusal, m } from './toolkit'

/** The chains a facade is drawn with: none for `dimensions=false`, the doors' and windows' for `marks=["openings"]`. */
export function facadeChainsArg(args: Record<string, unknown>): FacadeChainOptions | undefined {
  const marks = args['marks'] as readonly string[] | undefined
  const other = (marks ?? []).filter((word) => word !== 'openings')
  if (other.length > 0) throw new ToolRefusal(`kind=facade takes marks=["openings"] only, to add each door's and window's sides, sill and head to its dimension chains; ${other.join(', ')} ${other.length === 1 ? 'is a mark' : 'are marks'} for kind=plan.`)
  if (marks !== undefined && args['dimensions'] === false) throw new ToolRefusal('marks=["openings"] adds to the dimension chains that dimensions=false leaves off: give one of them.')
  if (args['dimensions'] === false) return undefined
  return marks === undefined ? {} : { openings: true }
}

/** The chains in one line each: kind, figures in order with their sum, and what each point is at. */
export function facadeChainLines(chains: readonly FacadeChain[]): string[] {
  if (chains.length === 0) return []
  const line = (c: FacadeChain): string => {
    const total = c.dimensions.reduce((sum, d) => sum + d.value, 0)
    const points = [c.dimensions[0]!.ends[0], ...c.dimensions.map((d) => d.ends[1])].map((e) => (e.id === '' ? e.kind : `${e.kind} ${e.id}`))
    return `  ${c.axis} ${c.kind}: ${c.dimensions.map((d) => m(d.value)).join(' + ')}${c.dimensions.length > 1 ? ` = ${m(total)}` : ''} m (${points.join(', ')})`
  }
  return ['Dimension chains, in metres, up the left side from the bottom and under the ground line from the left:', ...chains.map(line)]
}

/** The chains as data: each figure from and to (a level up the side, a place across the facade) with what each end is at. */
export function facadeChainData(chains: readonly FacadeChain[]): unknown[] {
  return chains.map((c) => ({ kind: c.kind, axis: c.axis, figures: c.dimensions.map((d) => (c.axis === 'vertical' ? { value: d.value, from: d.from.y, to: d.to.y, ends: d.ends } : { value: d.value, from: d.from.x, to: d.to.x, ends: d.ends })) }))
}
