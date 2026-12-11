/**
 * Scale figures in drawings (LIN-3): what a drawing asks for and what it gets back.
 *
 * A scale figure belongs to the drawing alone: it is made when the drawing is made, from a recipe
 * and a seed, and never stored. It never reaches the plan file, a 3D model, a measure or a check.
 * These types say what the drawing hands in (its `figures` settings and an agent's wish) and what
 * comes out: outlines in the drawing's own coordinates, on their own layer, and what was left
 * out, counted, with why.
 */

import type { FigurePose, FigureWish, LineAsk } from '../picture/contracts/scene'

/**
 * What a figure is doing, as a drawing's ask names it. A wish names one; the figures Grid places
 * take one from where they stand.
 *
 * A wish is "two people talking in the foyer": a room or place by its id or name (or `entrance`,
 * `stair`, `garden`, or a floor's id or name), what they do, how many, and what they face (null:
 * Grid chooses). A count of 0 keeps a place empty: "nobody upstairs".
 */
export type { FigurePose, FigureWish }

/** Every pose a drawing's ask may name. */
export const FIGURE_POSES = ['stand', 'walk', 'sit', 'lean', 'reach', 'talk', 'climb', 'push', 'wheelchair'] as const satisfies readonly FigurePose[]

/** A drawing's figures: how they are drawn, the seed they are drawn from, how many of those the rooms suggest (0 to 1), and the wishes that steer them. */
export type FigureSettings = NonNullable<LineAsk['figures']>

/** How figures are drawn: filled with the paper (hiding the lines behind), a light grey silhouette, or an outline only. */
export type FigureTreatment = FigureSettings['treatment']
export const FIGURE_TREATMENTS = ['white', 'tone', 'line'] as const satisfies readonly FigureTreatment[]

/**
 * Which way a figure is seen. A figure turned toward the viewer is seen from the `front`; at
 * 45 degrees, `three-quarter`; across, from the `side`; turned away, at 135 degrees,
 * `back-three-quarter`, and from the `back`. A plan sees it from the `top`.
 */
export type FigureView = 'front' | 'three-quarter' | 'side' | 'back-three-quarter' | 'back' | 'top'

/** A point of a drawing, in metres: across and up for a section or an elevation, the plan's x and y for a plan. */
export type Point = readonly [number, number]

/** A box round something on the drawing, in the drawing's metres: [left, bottom, right, top]. */
export type Box = readonly [number, number, number, number]

/** One figure as a drawing draws it. */
export interface DrawnFigure {
  /** `figure/<slot>`: the figure's part in the drawing, unique in it. */
  readonly part: string
  /** Where it stands, named by what the plan knows there: `room/kitchen#run-1`, `door/front#outside`. */
  readonly slot: string
  /** The recipe it was made from (`figure/standing`) and the pose it took. */
  readonly recipe: string
  readonly pose: FigurePose
  readonly view: FigureView
  /** Its outline in the drawing's metres: closed rings, each outer ring counter-clockwise followed by its holes clockwise. */
  readonly rings: readonly (readonly Point[])[]
  /** Where its feet stand on the drawing; for a plan, the middle of where it stands. */
  readonly feet: Point
  /** The level its feet stand on, metres from the ground floor's floor level; for a plan, its floor's. */
  readonly level: number
  /** How tall each person in it stands, in metres, as drawn: a seated person's stature, not its seated height. */
  readonly statures: readonly number[]
  readonly box: Box
  readonly room: string | null
  readonly floor: string
  /** Drawn from this height up only, the rest hidden: behind a solid parapet. */
  readonly from?: number
  /**
   * Across a drawing, the height its people's lowest sole stands at, on the micrometre grid: the
   * line its feet stand on. Null seen from above, or where none of its people has a foot down (a
   * wheelchair user, a cyclist), when it stands on its wheels.
   */
  readonly soles: number | null
}

/** Why figures were left out of a drawing. */
export type LeftOutWhy =
  /** No place in the drawing holds one, or a wish asked for more than fit. */
  | 'no-room'
  /** The drawing is at 1:500 or smaller: a figure would be too small to read as anyone. */
  | 'too-small'
  /** Every place left would touch a label, a dimension or another annotation. */
  | 'annotation'
  /** Every place left would cover too much of a window or a door, or the main entrance's leaf. */
  | 'opening'
  /** Every place left is too near a cut wall, or under too low a ceiling. */
  | 'cut-wall'
  /** The stair is too steep to climb drawn. */
  | 'stair-too-steep'
  /** A tower's floors between the ground floor and the floors the drawing cuts. */
  | 'tower-floor'
  /** Every figure that could stand there would look like one already drawn. */
  | 'alike'
  /** A wish names a place the plan does not have. */
  | 'unknown-place'
  /** A wish names a place the plan has but this drawing does not show: a room the section does not cut, another floor. */
  | 'not-shown'

/** What a drawing says of its figures: by code and values, the words being the message files'. */
export type FigureSaid =
  /** Figures are for scale, 1.50 to 1.92 m tall; they are not how many the space may hold. */
  | { readonly code: 'lines/figure-note'; readonly least: number; readonly most: number }
  /** Figures left out: how many, and why. */
  | { readonly code: 'lines/figure-left-out'; readonly count: number; readonly why: LeftOutWhy; readonly place?: string }
  /** A seated figure was wished where there is no seat at the right height: drawn standing instead. */
  | { readonly code: 'lines/figure-standing-instead'; readonly count: number; readonly place: string }

/** A drawing's figures, sorted by part, and what it says of them. */
export interface DrawingFigures {
  readonly figures: readonly DrawnFigure[]
  readonly said: readonly FigureSaid[]
}
