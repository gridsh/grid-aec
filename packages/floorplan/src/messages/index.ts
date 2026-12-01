/** MSG-11: Grid's own words in each language. See `docs/languages.md`. */
export * from './languages'
export * from './say'
export * from './uses'
export * from './speaker'
export { WORD_MAX } from '../types/planText'
export { groundFloorName, isMessageKey, listenForKeys, planWord, readPlanWords, setPlanWords, wordProblem, type HeardKeys, type PlanWords, type WordLeftOut, type WordProblem } from './words'
export { en } from './en'
export { METRIC_SIZES, US_SIZES, capitalised, placeFloorName, placeOf, type Place, type PlaceConvention, type PlaceFields, type PlaceReadFrom, type PlaceSizes, type PlaceWords } from './place'
