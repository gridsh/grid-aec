/**
 * Scale figures in drawings (LIN-3).
 *
 * People drawn for scale in elevations, sections, interior elevations, presentation plans and
 * paraline or perspective views, made from recipes when the drawing is made and never stored:
 * they belong to the drawing alone, and never reach the plan file, a 3D model, a measure or a check.
 * The same plan, drawing and seed give the same figures, to the byte; a change to the plan draws
 * again only the figures where it changed.
 */
export type { Box, DrawingFigures, DrawnFigure, FigurePose, FigureSaid, FigureSettings, FigureTreatment, FigureView, FigureWish, LeftOutWhy, Point } from './types'
export { FIGURE_POSES, FIGURE_TREATMENTS } from './types'
export { FIGURE_LIMITS } from './limits'
export { FIGURE_SIZES } from './sizes'
export { FIGURE_PARTS, FIGURE_ACTS } from './parts'
export { FIGURE_RECIPES, FIGURE_RECIPE_IDS, figureRecipe, readFigureRecipe } from './library'
export { buildFigure, figurePeople, across, fromAbove, type FigureAsk, type FigureShape, type Person } from './build'
export { newFigureSheet, type FigureDrawingAsk, type FigureSheet } from './place'
export { sectionFigures, facadeFigures, interiorFigures, planFigures, figureCards, type PlanFigureAsk, type CardAsk } from './drawings'
export { FIGURE_LOOK, figureMarks, type FigureLine, type FigureFill } from './look'
