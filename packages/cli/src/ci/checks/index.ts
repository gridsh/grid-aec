/**
 * QAR-22: the checks `grid ci` runs, in the order its answer gives their findings. Each is one
 * module of this folder; a new check is one more line here.
 */
import type { CiCheck } from '../context'
import { areasCheck } from './areas'
import { briefRoomsCheck } from './briefRooms'
import { chainsCheck } from './chains'
import { closedCheck } from './closed'
import { drawingsAgreeCheck, pagesDrawingsAgreeCheck } from './drawingsAgree'
import { eavesCheck } from './eaves'
import { glassJointsCheck } from './glassJoints'
import { groundReachCheck } from './groundReach'
import { itemsCheck } from './items'
import { junctionsCheck } from './junctions'
import { lockCheck } from './lock'
import { openingsFitCheck } from './openingsFit'
import { pagesFiguresCheck } from './pagesFigures'
import { pagesFillCheck } from './pagesFill'
import { pagesKeyFiguresCheck, pagesWordsCheck } from './pagesKeyFigures'
import { pagesMarksCheck } from './pagesMarks'
import { pagesPartsCheck } from './pagesParts'
import { pagesSinceCheck } from './pagesSince'
import { pagesTagMeaningCheck } from './pagesTagMeaning'
import { pagesTagsCheck } from './pagesTags'
import { pagesTextCheck } from './pagesText'
import { pagesClippedCheck } from './pagesClipped'
import { pagesWholeCheck } from './pagesWhole'
import { reachCheck } from './reach'
import { roomsInUseCheck } from './roomsInUse'
import { schedulesCheck } from './schedules'
import { setbacksCheck } from './setbacks'
import { sheetBuiltCheck } from './sheetCommon'
import { sheetListCheck } from './sheetList'
import { sheetSinceCheck } from './sheetSince'
import { sheetSparseCheck } from './sheetSparse'
import { sheetTagMeaningCheck } from './sheetTagMeaning'
import { sheetTagsCheck } from './sheetTags'
import { sheetTextCheck } from './sheetText'
import { sheetClippedCheck } from './sheetClipped'
import { sheetRowsCheck } from './sheetRows'
import { sheetTracesCheck } from './sheetTraces'
import { sheetUnitsCheck } from './sheetUnits'
import { takeoffCheck } from './takeoff'

export const CI_CHECKS: readonly CiCheck[] = [
  closedCheck,
  areasCheck,
  schedulesCheck,
  takeoffCheck,
  openingsFitCheck,
  itemsCheck,
  briefRoomsCheck,
  sheetListCheck,
  // QAR-23: the geometry that contradicts itself, and the design the plan may accept (C48).
  setbacksCheck,
  chainsCheck,
  junctionsCheck,
  reachCheck,
  // QAR-26: glass that meets a solid wall on a mitre or runs into it.
  glassJointsCheck,
  // SHT-95: raised doors reach the ground, open edges are guarded, raised decks have a way down.
  groundReachCheck,
  // SHT-96: doors and windows clear of the roof's edge, and room for a lintel under the roof.
  eavesCheck,
  // SHT-97: ways past the fixtures, the floor at each fixture, and rooms with the fixtures their use needs.
  roomsInUseCheck,
  // QAR-24: the construction set's sheets, when grid ci builds it.
  sheetBuiltCheck,
  sheetTagsCheck,
  // SHT-91: each tag on the sheets naming one part, in letters no mark uses.
  sheetTagMeaningCheck,
  sheetUnitsCheck,
  sheetTracesCheck,
  sheetTextCheck,
  // SHT-99: no text cut short by its drawing's frame or the sheet's edge, and every total counting its rows.
  sheetClippedCheck,
  sheetRowsCheck,
  // SHT-88: the drawing sheets full, on no larger a paper than their drawings need.
  sheetSparseCheck,
  // SHT-94: Grid's own elevations, sections, structure plans and roof plan against the plan and each other.
  drawingsAgreeCheck,
  // SHT-98: Grid's own set against the same set at the version since names: sheets kept, at their scales.
  sheetSinceCheck,
  // QAR-25: everything outside the parts named kept its place and size, with a lock.
  lockCheck,
  // SHT-83: a set composed with grid compose, its pages against the plan, with --composed.
  pagesPartsCheck,
  pagesMarksCheck,
  pagesTextCheck,
  // SHT-99: no text of the composed set cut short by its part's frame or the page's edge.
  pagesClippedCheck,
  // SHT-84: the composed set's tags against its tables, and its areas, levels and counts against the plan.
  pagesTagsCheck,
  // SHT-91: each wall tag of the composed set naming one wall, in letters no mark of its tables uses.
  pagesTagMeaningCheck,
  pagesFiguresCheck,
  // SHT-89: the composed set whole: every kind of drawing, its drawing list, its section marks; its pages filled and its floors registered.
  pagesWholeCheck,
  pagesFillCheck,
  // SHT-90: the figures in the composed set's own words against the key figures and the schedule, its units and its traces.
  pagesKeyFiguresCheck,
  pagesWordsCheck,
  // SHT-94: the composed set's elevations, sections, structure plans and roof plan against the plan and each other.
  pagesDrawingsAgreeCheck,
  // SHT-98: the composed set against the set before the change: pages kept, at their scales, each change with its revision.
  pagesSinceCheck,
]
