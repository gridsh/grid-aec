/**
 * The human sizes scale figures are drawn to (LIN-3), as measured. Where the sources disagree the
 * range is given. A figure's height is a scale bar, so a drawing's figures average about 1.70 m.
 *
 * Sources:
 * - Adult height: NCD Risk Factor Collaboration, "A century of trends in adult human height",
 *   eLife 5 (2016): the range of the national averages.
 * - Heights of the eye, shoulder, hip and knee as shares of stature: R. Drillis and R. Contini,
 *   "Body Segment Parameters", New York University report 1166-03 (1966); C. C. Gordon et al.,
 *   "2012 Anthropometric Survey of U.S. Army Personnel" (ANSUR II, 2014). The two disagree on the hip.
 * - Seated sizes: J. Panero and M. Zelnik, "Human Dimension and Interior Space" (1979); ANSUR II.
 * - Children: the CDC growth charts (R. J. Kuczmarski et al., 2002, from the 2000 data) and the
 *   WHO growth reference (M. de Onis et al., 2007).
 * - Spacing: E. T. Hall, "The Hidden Dimension" (1966), personal distance; J. J. Fruin,
 *   "Pedestrian Planning and Design" (1971), queues and the body in plan, as Panero and Zelnik give them.
 *
 * These are facts about people for drawing them, not sizes a building must have.
 */
export const FIGURE_SIZES = {
  /** Adult stature, metres: the national averages' range, and the mean a drawing's figures keep to. */
  adult: { least: 1.5, most: 1.92, mean: 1.7 },
  /** Shares of stature. */
  eye: [0.93, 0.94],
  shoulder: [0.815, 0.825],
  hip: [0.51, 0.53],
  knee: [0.28, 0.29],
  /** Shoulder width seen from the front; narrower from the side. */
  breadth: [0.28, 0.29],
  /** Seated, metres: the seat's top, the top of the head and the eye. */
  seat: [0.43, 0.45],
  seatedHead: [1.28, 1.37],
  seatedEye: [1.14, 1.31],
  /** A wheelchair user: in plan, metres across and long; the eye, about 1.15 m, the sources running from 0.96 to 1.30. */
  wheelchair: { width: 0.7, length: 1.2, eye: 1.15, eyeLeast: 0.96, eyeMost: 1.3 },
  /** Children's stature, metres, by age in years. */
  child: [
    [4, 1.0],
    [7, 1.2],
    [10.5, 1.4],
  ],
  /** Metres apart: two people talking; a packed queue, and one without contact. */
  talking: [0.46, 1.22],
  queue: { packed: 0.6, apart: 0.9 },
  /** A body in plan, metres: deep and wide. */
  body: { depth: 0.46, width: 0.61 },
} as const

/**
 * Lengths of the body's segments as shares of stature, after Drillis and Contini (1966): the
 * upper arm, the forearm, the hand, the foot and the head.
 */
export const SEGMENTS = {
  upperArm: 0.186,
  forearm: 0.146,
  hand: 0.108,
  foot: 0.152,
  head: 0.13,
  ankle: 0.039,
} as const
