/**
 * The level rule: how finely a drawing draws an object.
 *
 * An object made of many parts is drawn in one of three forms of the same shape, so what a
 * drawing at a small scale shows of a sofa is its outline and not its cushions' seams:
 *
 * - **coarse**: the object as one solid, or in a plan its footprint;
 * - **medium**: its parts as they are, less whatever is too small to show;
 * - **fine**: the full shape.
 *
 * Coarse serves scales of 1:100 and smaller, medium 1:75 to 1:50, and fine every closer scale
 * (1:25, 1:20 and on) and a perspective's nearest objects.
 *
 * A drawing with a scale takes the level from the scale; an object too small on paper to show
 * its parts is coarse at any scale. A perspective has no scale, so it takes the level from how
 * far the object stands from the eye. An object a section or a plan cut passes through is fine
 * wherever it stands, so the cut shows its true outline and its poché is true; the view beyond
 * the cut keeps the level.
 *
 * The figures are starting ones, to be tuned against the line counts of furnished drawings.
 */
import type { LineFace, LineKind } from '../../picture/contracts/scene'

export const DETAIL_LEVELS = ['coarse', 'medium', 'fine'] as const
export type DetailLevel = (typeof DETAIL_LEVELS)[number]

/** The figures the rule uses. The scale is the denominator: 100 is 1:100. */
export const LEVEL_RULE = {
  /** A drawing at this scale or a smaller one (a larger number) draws every object coarse. */
  coarseFromScale: 100,
  /** From the coarse scale down to this one an object is medium; at a closer scale it is fine. */
  mediumFromScale: 50,
  /** An object whose longest side is under this many millimetres on paper is coarse at any scale. */
  smallOnPaper: 3,
  /** In a perspective, an object within this many metres of the eye is fine. */
  fineWithin: 4,
  /** In a perspective, an object farther than the fine distance but within this many metres is medium; farther off it is coarse. */
  mediumWithin: 20,
} as const

/** The kinds of drawing that have no scale on paper: they take the level from the distance to the eye. */
const FROM_THE_EYE: ReadonlySet<LineKind> = new Set<LineKind>(['perspective', 'section-perspective'])

/** What the rule asks about one object in one drawing. */
export interface LevelAsk {
  readonly kind: LineKind
  /** The drawing's scale as a denominator (100 for 1:100); null for a perspective, or when it is not known. */
  readonly scale: number | null
  /** The object's longest side, in metres. */
  readonly size: number
  /** Metres from the eye to the nearest point of the object; a perspective only. */
  readonly distance?: number
  /** Whether a section or a plan cut passes through the object. */
  readonly cut?: boolean
}

/** The level an object is drawn at. Where it cannot tell, it gives the finest, so nothing is left out. */
export function detailLevel(ask: LevelAsk): DetailLevel {
  if (ask.cut === true) return 'fine'
  if (FROM_THE_EYE.has(ask.kind)) {
    if (ask.distance === undefined) return 'fine'
    if (ask.distance <= LEVEL_RULE.fineWithin) return 'fine'
    return ask.distance <= LEVEL_RULE.mediumWithin ? 'medium' : 'coarse'
  }
  if (ask.scale === null || !(ask.scale > 0)) return 'fine'
  if (ask.scale >= LEVEL_RULE.coarseFromScale) return 'coarse'
  // Too small on paper to show its parts: its outline says all there is to see.
  if ((ask.size * 1000) / ask.scale < LEVEL_RULE.smallOnPaper) return 'coarse'
  return ask.scale >= LEVEL_RULE.mediumFromScale ? 'medium' : 'fine'
}

/**
 * An object's three forms, each as faces of the line scene. A form a maker does not give is
 * `null`; the level rule never asks for more than the maker has.
 */
export interface Forms {
  readonly coarse: readonly LineFace[]
  readonly medium: readonly LineFace[] | null
  readonly fine: readonly LineFace[]
}

/** The form at a level; where there is no medium form, the coarse one. */
export function formAt(forms: Forms, level: DetailLevel): readonly LineFace[] {
  if (level === 'fine') return forms.fine
  if (level === 'medium') return forms.medium ?? forms.coarse
  return forms.coarse
}
