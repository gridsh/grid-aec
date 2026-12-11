/**
 * The figures' own limits (LIN-3): how close a figure may come to what else is drawn, when a
 * drawing is too small for one, and how alike two may be. Each is Grid's own choice for drawing,
 * not a size a building must have.
 *
 * They are kept here until they are moved into the one table of tolerances
 * (`geometry/tolerances.ts`), read there through `limit()`. Lengths on paper are millimetres;
 * the rest metres, degrees, shares or counts.
 */
export const FIGURE_LIMITS = {
  /** Millimetres on paper an outline may be moved by when its points are thinned out. */
  paperTolerance: 0.05,
  /** Millimetres on paper kept clear between a figure's box and any annotation. */
  annotationClear: 1,
  /** Millimetres on paper a figure's feet may stand off its floor or ground line. */
  feetOnLine: 0.1,
  /** Metres kept between a figure and a wall the section cuts. */
  cutWallClear: 0.2,
  /** The share of their area two figures, scaled to one height, may share before they count as alike. */
  likeness: 0.85,
  /** How many times a figure is drawn again to be unlike the figures already in the drawing. */
  likenessTries: 6,
  /** The share of a window's or a door's area in an elevation a filled figure may cover. */
  openingCover: 0.25,
  /** Millimetres on paper a 1.70 m figure must stand above to be drawn: at 1:500 it is 3.4 mm, too small to read as a person. */
  smallest: 3.4,
  /** Figures on one facade, at the most; a facade's share of them is this times the density. */
  facadeMost: 4,
  /** Metres a seat's top may stand at for a seated figure: a real seat at the right height. */
  seatLow: 0.38,
  seatHigh: 0.5,
  /** Degrees past which a stair is too steep to draw a figure climbing it. */
  climbSteepest: 42,
  /** Floors above the ground past which a building is a tower: its figures stand on the ground floor and the floors cut. */
  towerFloors: 6,
  /** Metres a figure at a fitting stands from its front, and one leaning stands from its guard. */
  standOff: 0.3,
  /** Metres beyond a section's cut a figure may stand and still count as in the cut room. */
  sectionDepth: 4,
  /** Square metres of a public room's floor for each figure a plan suggests in it, and the most one room is given. */
  planAreaEach: 12,
  planMost: 6,
  /** Metres kept between two figures' boxes in an elevation or a section, so they stand apart. */
  spread: 0.25,
  /** Metres an elevation's figures on the ground keep from its entrance's middle, the one arriving there apart. */
  entranceClear: 2.2,
  /** Metres the odd one of a talking wish stands from the last pair it joins. */
  beside: 0.9,
  /** Metres kept between two figures' feet in a plan. */
  planSpacing: 1.2,
  /** Metres a door's foot may stand over the ground at its middle and still be an entrance at the ground. */
  entranceStep: 0.35,
  /** Metres a balcony's guard or parapet must run along a facade to be stood at. */
  leastGuard: 1,
  /** Metres a parapet stands over its balcony's floor, at the least and the most, to be leant on. */
  parapetLow: 0.3,
  parapetHigh: 1.6,
  /** Metres past each end of a facade its ground figures may stand. */
  facadeMargin: 2,
  /** Metres the first figure arriving at an entrance stands off the door's side, and each next one further. */
  arrivingOff: 0.45,
  arrivingNext: 0.8,
  /** Metres a figure may be moved along its line to stand clear: one on the ground or free in a room, one in a section's cut room, and one reaching at a fitting. */
  slideGround: 1.5,
  slideCut: 1.2,
  slideFitting: 0.6,
  /** Metres a figure leaning on a balcony keeps from the balcony's ends. */
  balconyEnd: 0.4,
} as const
