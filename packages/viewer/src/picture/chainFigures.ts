/**
 * The figures of a dimension chain, printed so that they add up.
 *
 * A chain's parts add up to its overall in the plan, but each part rounded to the display on its
 * own may not: two 3.275 m parts print 3.28 and 3.28 beside an overall of 6.55. So the parts of
 * every chain of one line and the line's overall are printed together, with the fewest digits at
 * which each chain's printed parts add up to the printed overall, by Grid's one rule for a sum
 * (`sumText`, ARE-7): 3.275, 3.275 and 6.550. Each length goes to the millimetre first; only a
 * plan whose lengths are finer than that (a building turned off the page's axes) gets figures
 * finer than a millimetre, as many digits as its parts take to add up. In feet and inches the inch
 * is split finer instead, to a thirty-second at most: a chain whose parts do not add up even there
 * is printed as before, each figure on its own, and `grid ci` names it.
 *
 * - On a plan, a line is a side of the building (or a facade of a wing of its own), with its
 *   openings, walls and set-back walls chains and its overall size (`outsideDimensions`).
 * - On a section or an elevation, a line is the chains up one side or along the bottom that span
 *   the same stretch: a facade's openings and levels chains and its height, a section's detail and
 *   levels chains, which add up to the same height.
 *
 * Pure: no DOM.
 */
import type { Dimension } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry'
import { metresText, rounded, sumText } from '@ongrid/floorplan/geometry/rounding'
import { plainMetres, readLength, showLength, type Display } from '@ongrid/floorplan/types/units'

/** The figures of one line: each chain's parts, and the overall, as printed. */
export interface LineFigures {
  readonly parts: readonly (readonly string[])[]
  readonly overall: string
  /** True when every chain's printed parts add up to the printed overall. */
  readonly adds: boolean
}

/** Decimals of a length to the millimetre, in metres. */
const MILLIMETRE = 3
/** The most decimals `sumText` prints a sum's parts with. */
const SUM_DECIMALS = 9
/** The finest an inch is split, as a power of two: thirty-seconds, the finest `showLength` writes. */
const FINEST_INCH = 5

/** A dimension with the figure it is printed with, when its chain sets one. */
export type Figured<T extends Dimension = Dimension> = T & { readonly figure?: string }

const decimalsOf = (text: string): number => {
  const mark = text.search(/[.,]/)
  return mark < 0 ? 0 : text.length - mark - 1
}

/** Each figure printed on its own, as a drawing printed it before: the display's own rounding. */
function alone(values: readonly number[], display: Display | null): string[] {
  return values.map((value) => (display === null || plainMetres(display) ? metresText(value) : showLength(value, display, { unit: false })))
}

/**
 * In metres (or another metric unit), the fewest decimals from the display's own at which every
 * chain adds up: each length taken to the millimetre first, as every figure of a drawing is
 * (ARE-7), up to the millimetre; past it, a plan whose lengths are finer than a millimetre (a
 * building turned off the page's axes, a plan in feet written as metres) as they are.
 */
function metricFigures(chains: readonly (readonly number[])[], overall: number, display: Display | null): LineFigures | null {
  const plain = display === null || plainMetres(display)
  // A unit's length in metres, and the decimals the display prints it with.
  const unit = plain ? 1 : readLength(`1 ${display.length}`)
  const own = plain ? 2 : decimalsOf(showLength(1, display, { unit: false }))
  const millimetre = Math.max(own, Math.ceil(Math.log10(unit) + MILLIMETRE - tolerance('lengthEqual')))
  const mark = (text: string): string => (display?.decimal === 'comma' ? text.replace('.', ',') : text)
  const tried = (inUnit: (metres: number) => number, from: number, to: number): LineFigures | null => {
    for (let d = from; d <= to; d++) {
      const shown = chains.map((parts) => sumText(parts.map(inUnit), inUnit(overall), d))
      if (shown.every((s) => decimalsOf(s.total) === d && s.total === shown[0]!.total)) {
        return { parts: shown.map((s) => s.parts.map(mark)), overall: mark(shown[0]!.total), adds: true }
      }
    }
    return null
  }
  return tried((metres) => rounded(metres, MILLIMETRE) / unit, own, millimetre) ?? tried((metres) => metres / unit, millimetre + 1, SUM_DECIMALS)
}

/** In feet and inches, the inch split from the display's own parts down to thirty-seconds. */
function inchFigures(chains: readonly (readonly number[])[], overall: number, display: Display): LineFigures | null {
  const inch = readLength('1"')
  for (let p = display.precision ?? 0; p <= FINEST_INCH; p++) {
    // As `showLength` rounds: a half away from zero, past the float noise of the metres behind it.
    const steps = (metres: number): number => Math.round(((Math.abs(metres) + tolerance('lengthEqual')) / inch) * 2 ** p)
    if (chains.every((parts) => parts.reduce((sum, part) => sum + steps(part), 0) === steps(overall))) {
      const at: Display = { ...display, precision: p }
      const text = (metres: number): string => showLength(metres, at, { unit: false })
      return { parts: chains.map((parts) => parts.map(text)), overall: text(overall), adds: true }
    }
  }
  return null
}

/**
 * The figures of one line's chains and its overall, in `display` (null: metres): the fewest digits
 * at which every chain adds up to the overall, else each figure as the display prints it alone.
 */
export function lineFigures(chains: readonly (readonly number[])[], overall: number, display: Display | null): LineFigures {
  const found = display !== null && display.length === 'ft-in' ? inchFigures(chains, overall, display) : metricFigures(chains, overall, display)
  return found ?? { parts: chains.map((parts) => alone(parts, display)), overall: alone([overall], display)[0]!, adds: false }
}

/** One line of a plan's chains outside it: the chains of a side, or of a wing's facade, and its overall. */
export interface PlanChainLine<T extends Dimension = Dimension> {
  readonly line: string
  readonly chains: readonly (readonly T[])[]
  readonly overall: T
}

/**
 * A plan's chains outside it by line, each with its overall: the openings, walls and set-back
 * walls chains of a side (or of a wing's facade), as `outsideDimensions` makes them. A line that
 * draws no overall is left out.
 */
export function planChainLines<T extends Dimension>(dims: readonly T[]): PlanChainLine<T>[] {
  const overalls = new Map<string, T>()
  const chains = new Map<string, Map<string, T[]>>()
  for (const dim of dims) {
    if (dim.side === undefined) continue
    const line = dim.chain ?? dim.side
    if (dim.kind === 'overall') overalls.set(line, dim)
    else if (dim.kind === 'opening' || dim.kind === 'wall') {
      const key = `${dim.kind}|${dim.id.includes('-jog-')}`
      const own = chains.get(line) ?? new Map<string, T[]>()
      chains.set(line, own)
      own.set(key, [...(own.get(key) ?? []), dim])
    }
  }
  return [...overalls].map(([line, overall]) => ({ line, overall, chains: [...(chains.get(line)?.values() ?? [])] }))
}

/** The dimensions with the figures their line prints, in `display`: each chain part and overall outside a plan. */
export function withPlanFigures<T extends Dimension>(dims: readonly T[], display: Display | null): Figured<T>[] {
  const figures = new Map<T, string>()
  for (const line of planChainLines(dims)) {
    if (line.chains.length === 0) continue
    const shown = lineFigures(line.chains.map((chain) => chain.map((d) => d.value)), line.overall.value, display)
    line.chains.forEach((chain, i) => chain.forEach((dim, j) => figures.set(dim, shown.parts[i]![j]!)))
    figures.set(line.overall, shown.overall)
  }
  return dims.map((dim) => {
    const figure = figures.get(dim)
    return figure === undefined ? dim : { ...dim, figure }
  })
}

/** A chain of a section, an elevation or an interior elevation: which way it runs, and its parts in order. */
export interface SpanChain<T extends Dimension = Dimension> {
  readonly axis: 'vertical' | 'horizontal'
  readonly dimensions: readonly T[]
}

/** Where a chain starts and ends along its axis. */
function spanOf(chain: SpanChain): { from: number; to: number } | null {
  const first = chain.dimensions[0]
  const last = chain.dimensions[chain.dimensions.length - 1]
  if (first === undefined || last === undefined) return null
  const along = (p: { x: number; y: number }): number => (chain.axis === 'vertical' ? p.y : p.x)
  return { from: Math.min(along(first.from), along(first.to)), to: Math.max(along(last.from), along(last.to)) }
}

/**
 * The chains of a section or an elevation by line: those of one axis that span the same stretch.
 * A line's overall is its chain of one part, else the stretch itself, which no figure prints; a
 * line of fewer than two chains, or of one chain and no overall, has nothing to add up to.
 */
export function spanChainLines<C extends SpanChain>(chains: readonly C[]): { readonly chains: readonly C[]; readonly overall: C | null; readonly span: number }[] {
  const near = tolerance('chainPoint')
  const lines: { chains: C[]; from: number; to: number }[] = []
  for (const chain of chains) {
    const span = spanOf(chain)
    if (span === null) continue
    const line = lines.find((l) => l.chains[0]!.axis === chain.axis && Math.abs(l.from - span.from) <= near && Math.abs(l.to - span.to) <= near)
    if (line) line.chains.push(chain)
    else lines.push({ chains: [chain], ...span })
  }
  return lines.flatMap((line) => {
    const overall = line.chains.find((c) => c.dimensions.length === 1) ?? null
    const parts = line.chains.filter((c) => c !== overall)
    if (parts.length === 0 || (overall === null && parts.length < 2)) return []
    return [{ chains: parts, overall, span: overall === null ? line.to - line.from : overall.dimensions[0]!.value }]
  })
}

/** The chains with the figures their line prints, in `display`. */
export function withSpanFigures<C extends SpanChain>(chains: readonly C[], display: Display | null): (Omit<C, 'dimensions'> & { readonly dimensions: readonly Figured<C['dimensions'][number]>[] })[] {
  const figures = new Map<Dimension, string>()
  for (const line of spanChainLines(chains)) {
    const shown = lineFigures(line.chains.map((chain) => chain.dimensions.map((d) => d.value)), line.span, display)
    line.chains.forEach((chain, i) => chain.dimensions.forEach((dim, j) => figures.set(dim, shown.parts[i]![j]!)))
    if (line.overall !== null) figures.set(line.overall.dimensions[0]!, shown.overall)
  }
  return chains.map((chain) => ({
    ...chain,
    dimensions: chain.dimensions.map((dim) => {
      const figure = figures.get(dim)
      return figure === undefined ? dim : { ...dim, figure }
    }),
  }))
}
