/**
 * Drawing proxies by detail level: how finely a drawing draws the plan's items and trees, and
 * the plan's line scene made for one drawing.
 */
export { DETAIL_LEVELS, LEVEL_RULE, detailLevel, formAt } from './level'
export type { DetailLevel, Forms, LevelAsk } from './level'
export { FORMS_ERROR, bodyForms, boxOf } from './forms'
export type { Block, Body, Box, View } from './forms'
export { drawingOf, levelOf, lineSceneAt } from './drawing'
export type { Drawing } from './drawing'
