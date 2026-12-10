/**
 * How figures are drawn (LIN-3): the `figure` part of a look, and a drawing's figures as marks
 * on their own layer.
 *
 * A figure is drawn with the finest pen, always: it gives scale and life, never weight. White
 * fills it with the paper, so it hides the lines behind it; Tone fills it with a light grey and
 * hides them too; Line draws its outline only, and the lines behind show through.
 */
import type { DrawingFigures, FigureTreatment, Point } from './types'

/** The `figure` part of a look: its pen, its layer, and each treatment's fill. */
export const FIGURE_LOOK = {
  pen: 'finest',
  layer: 'figures',
  fills: {
    white: { fill: 'paper', hides: true },
    tone: { fill: 'tone', hides: true },
    line: { fill: null, hides: false },
  },
  /** The grey of the Tone treatment, as a share of black: light, so a figure never reads as cut. */
  tone: 0.12,
} as const

/** One outline of a figure, drawn with the finest pen. */
export interface FigureLine {
  readonly part: string
  readonly kind: 'figure'
  readonly pen: 'finest'
  readonly ring: readonly Point[]
}

/** One fill of a figure, drawn under its outline and over what is behind it. */
export interface FigureFill {
  readonly part: string
  readonly kind: 'figure'
  readonly fill: 'paper' | 'tone'
  /** Its outer ring followed by its holes. */
  readonly rings: readonly (readonly Point[])[]
}

/** A drawing's figures as marks: their outlines, and their fills unless they are drawn as lines. */
export function figureMarks(drawing: DrawingFigures, treatment: FigureTreatment): { readonly lines: readonly FigureLine[]; readonly fills: readonly FigureFill[] } {
  const lines: FigureLine[] = []
  const fills: FigureFill[] = []
  const fill = FIGURE_LOOK.fills[treatment].fill
  for (const figure of drawing.figures) {
    for (const ring of figure.rings) lines.push({ part: figure.part, kind: 'figure', pen: FIGURE_LOOK.pen, ring })
    if (fill === null) continue
    // Each outer ring (counter-clockwise) with the holes (clockwise) after it.
    let current: Point[][] | null = null
    for (const ring of figure.rings) {
      if (signedArea(ring) > 0) {
        if (current) fills.push({ part: figure.part, kind: 'figure', fill, rings: current })
        current = [[...ring]]
      } else if (current) current.push([...ring])
    }
    if (current) fills.push({ part: figure.part, kind: 'figure', fill, rings: current })
  }
  return { lines, fills }
}

function signedArea(ring: readonly Point[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s
}
