/**
 * The tools of `grid serve` that read the plan and change nothing in it, in the order of the
 * requests they answer most often (lab entry Y-2): comparing options, areas, the builder's
 * take-off and schedule, measuring, the named views, reading the plan in room terms, and the
 * check.
 *
 * Every answer is short text in Grid's own words, with the same facts as data under the tool's
 * output schema. Names and ids that come from the plan file are quoted.
 */
import { firmPlaceLine } from '../firm/pointer'
import { FACADE_SIDES, MEASURES, headroomMeasure, SITE_THING_WORDS, porchWalls, shadowPlan, openingGlazed, floorsWithNoStair, servingRooms, planFlats, planFloors, planHasFinishes, planHasTypes, cameraInsideWall, compassPoint, drawingBearing, findView, floorOf, idsInPhase, phaseCounts, planHasPhases, itemFootprint, itemKindWord, kindWords, limit, oneInText, planOrientation, pointInPolygon, planStoreys, buildingHeights, groundLevel, levelText, facadeGroundLine, facadeLeftOut, type HeightFrom, metresText, slopeText, soundBays, tolerance, traceFloor, viewSetting, wrapDegrees, type Bounds, type CameraRecord, type FacadeSide, type FloorPlan, type HeadroomBand, type PlanFix, type PlanState, type PlanSun } from '@ongrid/floorplan/geometry'
import { CAMERA_FITS, CameraRefused, framedCamera, lensProblem, settingOfCamera, type CameraAsk, type CameraFit } from '../draw/cameraAsk'
import { PATH_MAX, PathRefused, quoted } from '../fs/projectFiles'
import { PictureOutRefused, pictureExtension, pngSize, pngToPdf, writePicture } from '../draw/pictureFiles'
import type { PictureSize, WorldBounds } from '../draw/views'
import { PAPER_SCALE_WORDS, checkPaperFits, paperOf, paperScaleOf } from './paperScale'
import { PAPER_NAMES } from '../sheet/drawingPapers'
import { MINIMAP_LOOK_NAMES, isMinimapLook } from '@ongrid/viewer/src/picture/minimap'
import type { PixelTransform } from '../draw/pictureTransform'
import { version } from '../../package.json'
import { GENERAL_GUIDANCE_LABEL, confirmedFigure, figureUsedSaid, holdsOnFloor, inspectPlan, isFirmLine, type ResultLine } from '@ongrid/rules'
import { causeText, checkPlan, checkTitle, countsText, coverageSummary, firmHeadingText, firmNoNoteText, firmSectionTitle, firmStandardsText, kindWord, limitsText, nothingCheckedText, partsText, placeText, type PlaceWords, problemsText, readForText, restText, ruleText, seenBeforeText, seenByText, seenCount, thingText, usedFigures, withSeen, type CheckResult } from '../command/check'
import { keptFor } from '@ongrid/floorplan/geometry/kept'
import { askedLanguage, languageFor, spokenPlan } from '../command/language'
import { inLanguage, t, tv } from '../command/words'
import { ENGLISH_SPEAKER, FILE_LANGUAGES, english, joined, labelOfUse, marked, name, num, placeOf, said, say, speakerFor, type Language, type MessageKey, type Said, type Speaker } from '@ongrid/floorplan/messages'
import { toolLanguage } from './answerLanguage'
import { readSeen, type SeenState } from '../seen/marks'
import { firmForCheck } from '../firm/measure'
import { briefMissedText, briefOpenOf, briefOpenText } from '../brief/answer'
import { describePlan, describeRooms, describeWalk, walkOf, type DescribeOptions } from '../command/describe'
import { buildingReading } from '../edit/buildingEdits'
import { EditRefused } from '../edit/refused'
import { walkPictures } from '../describe/walkPictures'
import { WALK_EYE_HEIGHT, WALK_PICTURES_MAX } from '../describe/walk'
import { drawShowOf } from '../command/drawShow'
import { LABELLED, labelledOf } from '../command/labelsArg'
import { UsageError } from '../command/options'
import { faultText, loadPlan, loadPlanText, type LoadedPlan } from '../command/plan'
import { nothingToDraw } from '../command/planFile'
import { cropFrame, partBounds, siteThingBounds, type PartBounds } from '../draw/partBoxes'
import { DESCRIBE_AUDIENCES, DESCRIBE_LENGTHS } from '../describe/card'
import { LOOKS, SIDES, drawingLook, pictureLook, type LookName, type Side } from '../draw/viewNames'
import { MARK_WORDS, marksAsked, readMarks, sectionLineOf, towardOf } from '../command/section'
import { CUTS_ARG, cutsOf } from './sectionSetArg'
import { withAccessMarks } from '../quantities/accessMarks'
import type { DrawingMarksAsked } from '@ongrid/floorplan/geometry/drawingMarks'
import { AREA_RULES, notCounted, planAreas, type AreasRequest, type AreaSureness, type NotCounted, type RoomArea, type RoomNotCounted } from '../quantities/areas'
import { OUTDOOR_RULES_ARG, type OutdoorRules } from './outdoorRulesArg'
import { LETTABLE_TENURES_ARG, LETTABLE_USES_ARG, PEOPLE_ARG, type PeopleFigures } from './lettableArgs'
import { AS_WRITTEN_RULE, asWrittenAreas, asWrittenText, lettableAnswer, lettableFloorText, lettableLines, netToGrossNote, peopleLines, withAsWritten } from './lettableAnswer'
import { lettableRules } from '../quantities/lettable'
import { FRONTAGE_BANDS, FRONTAGE_BANDS_MAX, FRONTAGE_DEPTH, frontageSide, frontageZones } from '../quantities/frontage'
import { CORRIDORS_ARGS, corridorsAnswer, corridorsAsked } from './corridorsAnswer'
import { CAPACITY_MEASURE_ARGS, CAPACITY_MEASURE_TEXT, capacityMeasure } from './capacityMeasure'
import { PHASES, plainId, type OpeningKind, type RoomTenure, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { stateText } from '../quantities/state'
import { loadedFor, stateArg, stateLine, viewLoadedFor, VIEW_STATE_ARG, withStateLine } from './stateArg'
import { staged } from './stageArg'
import { phaseAreasAnswer } from './phaseAreasAnswer'
import { kindCounts } from '../quantities/compareParts'
import { comparePlans, holdsHomes, optionRow, type Comparison, type OptionRow } from '../quantities/compare'
import { SHARED_BRIEF_ARG, SHARED_BRIEF_RULE, sharedBriefAnswer } from './sharedBriefAnswer'
import { mixChange, mixLine, type MixChange } from '../quantities/compareMix'
import {
  distanceBetween,
  wallsCrossed,
  EMPTY_ROOM_RULE,
  FACES_RULE,
  fitInRoom,
  HEIGHT_RULE,
  itemThing,
  bayThing,
  measureRoom,
  type RoomMeasure,
  openingThing,
  pointThing,
  siteThingThing,
  roomHeight,
  roomThing,
  floorsNotChecked,
  COMMON_PARTS,
  OUTSIDE,
  routeBetween,
  wallLengths,
  wallThing,
  wayGraph,
  type RoomHeight,
  type Thing,
} from '../quantities/measure'
import { onlyThroughStairs } from '../quantities/stairOnly'
import { boundaryEdgeThing, EdgeTargetError, isEdgeTarget } from '../quantities/boundaryEdge'
import { WALKED_RULE, type WalkGap } from '../quantities/walked'
import { liftScheduleAnswer } from './liftAnswer'
import { moduleScheduleAnswer } from './moduleAnswer'
import { HOMES_SCHEDULE_OUTPUT, homesScheduleAnswer } from './homesAnswer'
import { routeThrough, viaRouteAnswer } from '../quantities/viaRoute'
import { VIA_ARG, viaRoomIds } from './viaArg'
import { FARTHEST_RULE, farthestOnFloor, farthestPoint, roomAtPoint, type Farthest } from '../quantities/farthest'
import { areasByType, TYPES_SCHEDULE_OUTPUT, typesSchedule } from './repeatsAnswer'
import { factsText, flatSchedule, flatScheduleCsv, openingSchedule, openingScheduleCsv, openingTypeSchedule, openingTypeScheduleCsv, planSchedule, roomSchedule, roomScheduleCsv, scheduleMarkLabels, shownNumber } from '../quantities/schedule'
import { keysShown, planKeys } from '../quantities/keys'
import { fixtureCountText, fixturesLeftOut, fixturesLeftOutLine, FIXTURE_RULES, planFixtures } from '../quantities/fixtures'
import { backsOntoById, setOutTable } from '../quantities/setOut'
import { unitSchedule, worktopSchedule } from '../quantities/kitchenRuns'
import { FACING_RULE, facingAnswer, northWords } from '../quantities/facing'
import { SUN_RULE, sunAnswer } from '../quantities/sun'
import { SUN_PATH_RULE, dayText, sceneSunOf, shadowPlanLines, sunPathAnswer, sunSentence, timeText } from '../quantities/sunPath'
import { SHADE_COLOUR } from '@ongrid/viewer/src/picture/scene'
import { COLOURS_ARG, colourMapNote, valueKey } from './colourMap'
import { paletteOf } from '../edit/palettes'
import { SUN_MEASURE_ARGS, SUN_VIEW_ARG, sunArg, sunOfArg, sunPathAsk } from './sunArgs'
import { ROUTE_AROUND_ARGS, routeAround, routeAroundAsked } from './routeAround'
import { SITE_ROUTE_ARGS, siteRouteAsked, siteRouteCall } from './siteRouteAnswer'
import { SEATING_RULE, seatingAnswer } from '../quantities/seats'
import { SHELVING_RULE, shelvingAnswer } from '../quantities/shelving'
import { aislesData, aislesLines, aislesRule, planAisles } from '../quantities/aisles'
import { DECK_RULE, deckAnswer } from '../quantities/deck'
import { SITE_RULE, siteAnswer } from '../quantities/site'
import { EXITS_RULE, exitsAnswer } from '../quantities/exits'
import { LANES_RULE, LaneNotFound, lanesAnswer } from '../quantities/lanes'
import { RoomWithoutVolume, VOLUME_RULE, volumeAnswer } from '../quantities/volume'
import { WALKABLE_RULE, walkableAnswer } from '../quantities/walkable'
import { sightToolAnswer } from './sightAnswer'
import { CARRY_RULE, carryAnswer, DEADENDS_RULE, deadEndsAnswer, LOOP_RULE, loopAnswer } from './circulationAnswer'
import { WORK_RULE, workAnswer } from '../quantities/work'
import { SEPARATION_RULE, SeparationRefusal, separationAnswer } from '../quantities/separation'
import { SIGHTLINE_RULE, SightlineRefused, sightlineAnswer } from '../quantities/sightline'
import { DEPTH_RULE, depthAnswer } from '../quantities/depth'
import { localAreaData, localAreaLines, localAreas } from '../quantities/localAreas'
import { chinaAreaData, chinaAreaLines, chinaAreas, statedCoefficient } from '../quantities/chinaAreas'
import { areaTableData, areaTableLines, areaTableOf } from '../quantities/useGroups'
import { frenchAreaData, frenchAreaLines, frenchAreasOf, type FrenchFigures } from '../quantities/frenchAreas'
import { FRENCH_FIGURES_ARG } from './frenchFiguresArg'
import { AREAS_BY_ARG, areasByAnswer, areasByLines } from './areasByAnswer'
import { AREAS_BY, type AreasBy } from '../quantities/areasBy'
import { LIMITS_RULE, massingLines, siteLimits, storeysText } from '../quantities/limits'
import { heightLimitLines, heightLimitRows, limitDrawnText, type HeightLimitLine } from '../quantities/heightLimits'
import { fitExtras } from '../quantities/fitMargins'
import { figureOf, roomIndicators, indicatorRuleOf, wideRoute, wideRouteLines } from '../quantities/use'
import { ACCESS_RULE, accessAnswer } from '../quantities/access'
// CMD-101: the figure packs beside the plan, set against it.
import { FIGURES_RULE, packFigures, SAMPLE_PACK_NAMES } from '../figurePacks'
import { planShortfalls, shortfallsText } from '../quantities/shortfalls'
import { BRIEF_RULE } from '../brief/lines'
import { activityLines, activityZones, zoneData, zoneFindings } from '../quantities/activity'
import { bedClearances, bedData, bedLines } from '../quantities/bedClear'
import { roomSideData, roomSideLines, roomSides } from '../quantities/roomSides'
import { bedFigures } from '../brief/lines'
import { PER_KIND_ARG } from './activityArg'
import { FIGURES_HEADING, readBrief } from '../brief/brief'
import { whyNoRoute } from '../quantities/routeWhy'
import { roomCalled, roomCalledById, surveyPlan, sideNames, type Survey, type SurveyRoom } from '../quantities/survey'
import { FREE_WALK_ARGS, freeWalkAnswer, isFreeWalkCall, ROUTE_VIEW_ARG, routeOnPlan } from './freeWalkAnswer'
import { doorsLeftOut, doorsLeftOutLines } from '../quantities/doorStates'
import { planEstimate, WHOLE_BUILDING_KEY, type Estimate, type EstimateLine, type QuantityUnit } from '../quantities/estimate'
import { CHANGE_RATES_ARG, ESTIMATE_CHANGE_PROPERTIES, ESTIMATE_CHANGE_SCHEMA, estimateChangeAnswer, ratesForTool } from './estimateChangeAnswer'
import { GitUnread } from '../versions/git'
import { MARKER_NAME, MarkerRefused } from '../versions/markers'
import { namedVersion, VersionRefused } from '../versions/named'
import { comparedOpenings, openingChangeAnswer } from './openingChangeAnswer'
import { OPENING_CHANGE_STATUSES } from '../quantities/openingChanges'
import { estimateCsv, priceEstimate, rateCard, RATE_UNITS, RATES_FILE, type PricedLine, type Pricing } from '../quantities/rates'
import { columnRule, earthRule, hollowRule, parkingRule, planTakeoff, takeoffCounts, TAKEOFF_RULES, wallTakeoff, type BayCount, type ColumnRun, type EarthTakeoff, type HollowFigures, type RampFigures, type RampProfileFigures, type WallSegmentTotal, type WallTakeoff } from '../quantities/takeoff'
import { buildUpLines, buildUpRows, buildUpRule, buildUpRuns } from '../quantities/buildUps'
import { PANEL_CORNERS, panelCsv, panelLines, planPanels, type PanelCorner } from '../quantities/panels'
import { FINISH_RULE, FINISH_SURFACES, FINISH_UNITS, WALL_TYPE_RULE, planFinishes, wallTypeRuns, type FinishSurface } from '../quantities/finishes'
import {
  askPlan,
  doorsAcross,
  type DoorAcross,
  checkCondition,
  checkSums,
  factInfos,
  fieldName,
  fieldOf,
  GRID_FIELDS,
  isCoordinates,
  fieldType,
  groupParts,
  meets,
  readCondition,
  roomGroupValues,
  FACT_PART_KINDS,
  PART_KINDS,
  QUERY_RULE,
  QueryRefused,
  select,
  shown,
  unitOf,
  valueWords,
  type Asked,
  type Field,
  type Part,
  type PartKind,
  type Value,
} from '../quantities/query'
import { checkRouteTableArgs, ROUTE_TABLE_ARG_SPECS, routeTableAnswer, routeTableAsked } from './routeTableAnswer'
import { ratiosOf, splitGroups, textInSums } from '../quantities/pivot'
import { readHeadcounts } from '../occupancy/headcount'
import { paintByField } from '../quantities/colourBy'
import { unitMix, unitMixCsv } from '../quantities/unitMix'
import { areaText, csv, csvLengths, csvLengthUnit, DISPLAY_UNITS, displayFor, lengthText, ownLengthText, sqFt } from '../quantities/units'
import { LengthRefused, readLength, shownAreaUnit, type Display } from '@ongrid/floorplan/types/units'
import { PLACE_TEXT_MAX } from '@ongrid/floorplan/types/places'
import { HIGHLIGHT_COLOUR } from '@ongrid/viewer/src/picture/look'
import { TILE_PX_PER_METRE, buildingPictureFrame, pictureFrame, pictureTiles } from '@ongrid/viewer/src/picture/planSvg'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { TAPED_OUTPUT, tapedTable } from '../taped/table'
// CNT-20: the library grid_measure lists and fits by name.
import { libraryAnswer, libraryBox, LIBRARY_RULE } from '../library/answer'
import { libraryFor } from '../library/office'
import { libraryBeforePlan } from '../library/noPlan'
// HND-10: the plan's trace image, read for grid_draw's plan.
import { readTrace } from '../trace/traceImage'
import {
  asRefusal,
  BOOLEAN,
  FLOOR_ARG,
  floorArg,
  ID_MAX,
  listSchema,
  m,
  NULLABLE_NUMBER,
  NULLABLE_STRING,
  NUMBER,
  objectSchema,
  PLAN_ARG,
  projectOf,
  readPlan,
  roomArg,
  STRING,
  thingArg,
  ToolRefusal,
  wallArg,
  type Answer,
  type ArgSpec,
  type GridTool,
  type AnswerImage,
  type ToolContext,
  nearestList,
} from './toolkit'
import { houseReader } from './houseReader'
// WRT-110: a floor or a room of the rooms text, and the floors it holds.
import { roomsIndex, roomsIndexLine, roomsPart } from './patchRooms'
import { ANSWER_BUDGET_BYTES } from './budget'

const q = (text: string): string => JSON.stringify(text)

/** CMD-49: a room's size in grid_measure: across by up, or by the shape a person names. */
function roomSizeText(r: RoomMeasure, L: (v: number) => string): string {
  const form = r.form
  if (r.rectangle || form === null || form.kind === 'curved') return r.rectangle ? `${L(r.across)} × ${L(r.up)}` : `${L(r.across)} across by ${L(r.up)} up the drawing at most`
  if (form.kind === 'round') return english(said('measure.size.round', { across: L(form.across) }))
  if (form.kind === 'band') return english(said('measure.size.band', { long: L(form.long), wide: L(form.wide) }))
  if (form.kind === 'turned') return english(said('measure.size.turned', { across: L(form.across), up: L(form.up), degrees: num(degreesText(form.degrees)) }))
  return english(said('measure.size.four', { sides: joined(form.sides.map((side) => L(side)), 'join.comma', 'join.and') }))
}

/** A turn in degrees, to a tenth, with no tenth when it is whole. */
function degreesText(degrees: number): string {
  return String(Math.round(degrees * 10) / 10)
}

/** CMD-23: the roofs the plan states over the given floors, in words ('' when it states none). */
function statedRoofWords(plan: FloorPlan, floorIds: readonly string[]): string {
  return (plan.floors ?? [])
    .filter((f) => f.roof !== undefined && floorIds.includes(f.id))
    .map((f) => {
      const r = f.roof!
      const slope = r.pitch !== undefined ? `, pitched ${r.pitch}°` : r.ridge !== undefined ? `, its ridge ${r.ridge} m up` : ''
      const run = r.ridgeRuns !== undefined ? `, ridge running ${r.ridgeRuns}` : ''
      const high = r.highSide !== undefined ? `, rising to the ${r.highSide}` : ''
      return `a ${r.shape} roof over ${q(f.name || f.id)}${slope}${run}${high}`
    })
    .join('; ')
}

/** CNT-12: what `fit` keeps clear of in a room with fixtures. */
const FIT_CLEAR_RULE = 'What is fitted keeps clear of the room\'s fixtures: each takes the floor its footprint covers.'

export const UNITS_ARG: ArgSpec = {
  type: 'string',
  enum: DISPLAY_UNITS,
  description: 'How figures are written: m (metres), cm, mm, ft-in (feet and inches, square feet beside square metres; ft is the same), shaku or ken (areas in tsubo), or tsubo or jo for areas alone (jo by the plan\'s mat, grid_set_plan). The plan\'s own display, or m, when left out. Grid measures in metres either way.',
  examples: ['m', 'ft-in', 'mm'],
}

export const DECIMAL_ARG: ArgSpec = {
  type: 'string',
  enum: ['point', 'comma'],
  description: 'The decimal mark figures are written with: point (2.40) or comma (2,40). The plan\'s own display, or point, when left out.',
  examples: ['comma'],
}

/** CMD-22: the structured data whole, or compact: totals first, what is empty left out. */
const DATA_ARG: ArgSpec = {
  type: 'string',
  enum: ['full', 'compact'],
  description: 'compact for the structured data with the label, single figures and totals first and empty values left out, shorter to read; full when left out. The words of the answer do not change.',
  examples: ['compact'],
}

const FORMAT_ARG: ArgSpec = {
  type: 'string',
  enum: ['text', 'csv'],
  description: 'text for the answer in words, csv for the table as comma-separated values to paste into a spreadsheet, its header on line 1 and the label last, also in the data as csv; grid_export writes it as a file. text when left out.',
  examples: ['text', 'csv'],
}

/** CMD-108: the argument for a list of floors, each by id, name or level as `floor` takes one. */
const FLOORS_ARG: ArgSpec = {
  type: 'array',
  description: 'Several floors at once, each as floor takes one (an id, a name, a level): only those floors. Use it to read the typical floors of a tall building together. Every floor when left out; not with floor.',
  examples: [['l04', 'l05'], ['ground', 'first']],
  items: { maxLength: 80 },
  minItems: 1,
  maxItems: 100,
}

/** CMD-108: the floors a call asked for, as the plan's ids in the plan's order; undefined when it asked for none. */
function floorsAsked(plan: FloorPlan, floor: unknown, floors: unknown): string[] | undefined {
  if (floor !== undefined && floors !== undefined) throw new ToolRefusal('Give floor or floors, not both.')
  if (floors === undefined) {
    const one = floorArg(plan, floor)
    return one === undefined ? undefined : [one]
  }
  const ids = new Set((floors as unknown[]).map((entry) => floorArg(plan, entry)!))
  return planFloors(plan).map((f) => f.id).filter((id) => ids.has(id))
}

function load(context: ToolContext, plan: unknown, floor?: unknown, state?: unknown): { survey: Survey; floor: string | undefined; file: string; stated: FloorPlan; asRead: FloorPlan } {
  const { loaded: read, file } = readPlan(context, plan)
  // ARE-75: before or after the work, the plan as it stands then.
  const loaded = loadedFor(read, state)
  return { survey: surveyPlan(loaded.plan), floor: floorArg(loaded.plan, floor), file, stated: loaded.plan, asRead: read.plan }
}

/** ARE-68: the people the brief beside the plan says the building is for; none when it gives none or cannot be read. */
function briefPeopleOf(context: ToolContext, file: string): { brief?: PeopleFigures } {
  try {
    const people = readBrief(projectOf(context), file).brief?.people
    return people === undefined ? {} : { brief: people }
  } catch {
    return {}
  }
}

/** CMD-130: the shared-area coefficient the brief beside the plan states with its gross area; none when it states none or cannot be read. */
function briefCoefficientOf(context: ToolContext, file: string): number | null {
  try {
    return readBrief(projectOf(context), file).brief?.figures.find((w) => w.figure === 'gross_area')?.sharedCoefficient ?? null
  } catch {
    return null
  }
}

/** WRT-6 (lab AE-4, AE-13): where an area's walls came from and how sure it is, after the figure. */
function surenessText(sure: AreaSureness | undefined, units: Display, s: Speaker = ENGLISH_SPEAKER): string {
  if (sure === undefined) return ''
  const word = s.say(`tool.areas.source.${sure.source}`)
  // CMD-97: what the range rests on, when a room or a thickness is marked give or take.
  const reasons = sure.reasons === undefined || sure.reasons.length === 0 ? '' : s.say('tool.areas.sureness.why', { reasons: sure.reasons.map((r) => s.say(`tool.areas.sureness.why.${r.kind}`, { count: r.count })).join(s.say('join.comma')) })
  if (sure.plusMinus === null || sure.percent === null) return s.say('tool.areas.sureness.notStated', { source: word }) + reasons
  return s.say('tool.areas.sureness', { source: word, percent: num(sure.percent.toFixed(1)), area: areaText(sure.plusMinus, units) }) + reasons
}

/** A share as a percentage; MSG-34: in the speaker's language and decimal mark. */
function percent(share: number | null, s: Speaker = ENGLISH_SPEAKER): string {
  return share === null ? s.say('tool.areas.notKnown') : s.figure(`${(share * 100).toFixed(1)}%`)
}

// ---------------------------------------------------------------------------------------------
// grid_compare

function optionLine(row: OptionRow, units: Display): string {
  const uses = Object.entries(row.byUse).sort((a, b) => b[1] - a[1]).map(([use, value]) => `${use} ${value.toFixed(2)}`).join(', ')
  const gross = row.grossInternal === null ? 'gross not known' : `gross internal ${areaText(row.grossInternal, units)}, gross external ${areaText(row.grossExternal!, units)}`
  // ARE-60: a US option leads with its living area under air and its total under roof.
  const unknown = english(said('sheet.notKnown'))
  const air = row.underAirFirst ? `${english(said('areas.compare.underAir', { conditioned: row.conditioned === null ? unknown : areaText(row.conditioned, units), underRoof: row.underRoof === null ? unknown : areaText(row.underRoof, units) }))}; ` : ''
  // ARE-68: the lettable area and efficiency beside net to gross, and the area per person where a figure is given.
  const letting = english(said('compare.lettable', { area: areaText(row.lettable, units), efficiency: percent(row.efficiency), core: row.core > 0 ? said('compare.core', { core: areaText(row.core, units), coreShare: percent(row.coreShare) }) : '' }))
  const people = (row.people ?? []).map((ratio) => ` ${peopleLines([ratio], units)[0]}`).join('')
  return `${row.label}: ${air}net ${areaText(row.net, units)}, ${gross}; circulation ${row.circulation.toFixed(2)} m² (${percent(row.circulationShare)} of gross internal); net to gross ${percent(row.netToGross)}; ${letting}; ${row.rooms} rooms${(row.bedrooms ?? 0) + row.beds === 0 ? '' : `${row.homes && row.bedrooms !== undefined ? `, ${row.bedrooms} bedrooms` : ''}${row.homes || row.beds > 0 ? `, ${row.beds} beds` : ''}`}; ${optionPartsText(row)}. By use, m²: ${uses || 'no uses said'}.${groupLine('room type', row.byRoomType)}${groupLine('tenure', row.byTenure)}${people}`
}

/** CMD-126: an option's openings by kind and by side, its bays and its columns. */
function optionPartsText(row: OptionRow): string {
  const sides = Object.entries(row.openings.bySide).map(([side, kinds]) => `${side}: ${kindCounts(kinds)}`).join('; ')
  const openings = row.openings.total === 0 ? 'no openings' : `${row.openings.total} openings (${kindCounts(row.openings.byKind)}) by side: ${sides}`
  return `${openings}; ${row.bays} parking bays; ${row.columns} columns`
}

/** ARE-61: an option's net floor by the firm's room type or by tenure, largest first; nothing when the plan states none. */
function groupLine(title: string, groups: Readonly<Record<string, number>> | undefined): string {
  if (groups === undefined) return ''
  return ` By ${title}, m²: ${Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([group, value]) => `${group} ${value.toFixed(2)}`).join(', ')}.`
}

/** At most `max` items, then how many more there are in the data. */
function some<T>(items: readonly T[], show: (item: T) => string, max = 6): string {
  const shown = items.slice(0, max).map(show).join('; ')
  return items.length > max ? `${shown}; and ${items.length - max} more in the data` : shown
}

function comparisonLines(c: Comparison & { readonly mixChange?: MixChange }, area: (m2: number) => string): string[] {
  const lines = [c.verdict]
  if (c.likeness !== null) return lines
  // CMD-89: the change in the mix of the lettable rooms by type, and in the lettable area.
  const mix = c.mixChange === undefined ? null : mixLine(c.mixChange, area)
  if (mix !== null) lines.push(`  ${mix}`)
  const changed = c.rooms.filter((r) => r.before === null || r.after === null || Math.abs(r.before - r.after) >= 0.01)
  // CMD-89: a name that is two rooms, the one taken out and the new one, is said once as such.
  const rooms = changed.flatMap((r, i) => {
    const prior = changed[i - 1]
    if (r.notSameRoom && prior?.notSameRoom && prior.name === r.name && prior.after === null && r.before === null) return []
    const next = changed[i + 1]
    return r.notSameRoom && next?.notSameRoom && next.name === r.name && r.after === null ? [{ ...r, after: next.after, swapped: true }] : [{ ...r, swapped: false }]
  })
  if (rooms.length > 0) {
    lines.push(`  Rooms by name, net m²: ${some(rooms, (r) => (r.swapped ? english(said('compare.room.swapped', { room: q(r.name), before: r.before!.toFixed(2), after: r.after!.toFixed(2) })) : `${q(r.name)} ${r.before === null ? 'none' : r.before.toFixed(2)} → ${r.after === null ? 'none' : r.after.toFixed(2)}`), 10)}.`)
  }
  // WRT-32: a room that moved as it was is said so, never counted as keeping its name and size in silence.
  if (c.roomsMoved.length > 0) lines.push(`  ${some(c.roomsMoved, (r) => r.text)}.`)
  const unchanged = c.rooms.length - changed.length - c.rooms.filter((r) => r.moved !== null).length
  if (unchanged > 0) lines.push(`  ${unchanged} room${unchanged === 1 ? '' : 's'} keep their name and size.`)
  for (const [label, walls] of [['Walls out', c.wallsOut], ['Walls new', c.wallsNew]] as const) {
    if (walls.length === 0) continue
    lines.push(`  ${label}: ${some(walls, (w) => `${q(w.id)} ${w.kind} ${m(w.length)} m long, ${m(w.height)} m high (${m(w.faceArea / 2)} m² a side)${w.between.length > 1 ? ` between ${w.between.map(q).join(' and ')}` : w.between.length === 1 ? ` beside ${q(w.between[0]!)}` : ''}`)}.`)
  }
  if (c.wallsChanged.length > 0) {
    lines.push(`  Walls moved or another length: ${some(c.wallsChanged, (w) => `${q(w.id)} ${m(w.lengthBefore)} → ${m(w.lengthAfter)} m long${w.moved >= 0.005 ? `, moved ${m(w.moved)} m` : ''}`)}.`)
  }
  for (const [label, openings] of [['Openings out', c.openingsOut], ['Openings new', c.openingsNew]] as const) {
    if (openings.length === 0) continue
    lines.push(`  ${label}: ${some(openings, (o) => `${o.type} ${q(o.id)} ${m(o.width)} × ${m(o.height)} m, ${q(o.between[0])} ↔ ${q(o.between[1])}`)}.`)
  }
  if (c.openingsChanged.length > 0) lines.push(`  Openings changed: ${some(c.openingsChanged, (o) => `${o.type} ${q(o.id)}: ${o.changes.join(', ')}`)}.`)
  return lines
}

/** MSG-11: the language Grid writes its words in; the codes and values are the same in every language. */
export const LANGUAGE_ARG: ArgSpec = {
  type: 'string',
  maxLength: 35,
  description: `The language Grid writes its own words in, as a language tag: ${FILE_LANGUAGES.join(' or ')}, which Grid ships (some as drafts in part), or any other (it, pt-BR), written in the words the plan keeps for it (grid_words), else in English; pass the person's own language and never another in its place (not es for fr); a region is its language (es-MX is es). The label, each line's message, found, needed and fix, and the report. The plan's own display.language when left out, else en. Codes and values are the same in every language; room names stay as written.`,
  examples: ['es', 'es-MX', 'de']
}

const compareTool: GridTool = {
  name: 'grid_compare',
  title: 'Compare plans or options',
  hint: 'read',
  description:
    'Use this when the person asks how two or more plans differ, which option is bigger, to see options side by side, or what a change did: "compare A, B and C", "what differs between A and B", "how much bigger than now", "what comes out and what is new". '
    + 'It gives one table of the options (net, gross internal and gross external areas, the living area under air and the total under roof, which lead a US plan\'s row, circulation, net to gross, the lettable area, the core and efficiency, area by use, the openings by kind and by side, parking bays and columns, bedrooms for a home only, and with people or each plan\'s brief the area per pupil, key or cover) and, for each later plan against the first, what differs by room name (a room of one name that changed in size by more than a quarter and stands elsewhere is listed as taken out and new, notSameRoom), the change in the mix of the lettable rooms by type and in the lettable area (mixChange), walls out and new with their lengths and face areas, and openings out, new or changed. '
    + say('en', 'tool.estimateChange.compareTool') + ' '
    + 'With brief, or when two or more options keep a brief (the first one\'s is used), it holds every option to that one brief: each wish met or missed per option, each option\'s count, and an option whose own brief has drifted from it named with the wishes it lacks and adds. '
    + 'A plan that is the first one moved, mirrored or turned is said to be so, not listed as moved walls. With picture true it also returns one sheet of the plans side by side at the same scale. '
    + 'Do not use for the areas of one plan (grid_areas) or a picture of one plan (grid_view). Units are metres.',
  args: {
    plans: {
      type: 'array',
      required: true,
      description: 'The plan files to compare, 2 to 6 paths inside the project folder; the first is what the others are compared with.',
      examples: [['option-a.json', 'option-b.json', 'option-c.json'], ['now.json', 'plan.json']],
      items: { maxLength: 4096 },
      minItems: 2,
      maxItems: 6,
    },
    labels: {
      type: 'array',
      description: 'A short name for each plan, in the same order, as the person calls them. A, B, C… when left out.',
      examples: [['Option A', 'Option B', 'Option C'], ['Now', 'Extended']],
      items: { maxLength: 40 },
      minItems: 2,
      maxItems: 6,
    },
    floor: { ...FLOOR_ARG, description: 'For the picture only: the floor to draw from each plan. Each plan\'s ground floor when left out.' },
    picture: { type: 'boolean', description: 'true to return one sheet with the plans side by side at one scale. false when left out.', examples: [true, false] },
    rates: CHANGE_RATES_ARG,
    // ARE-68: as grid_areas takes them, for every option.
    lettable_uses: LETTABLE_USES_ARG,
    lettable_tenures: LETTABLE_TENURES_ARG,
    people: { ...PEOPLE_ARG, description: `${PEOPLE_ARG.description} The same for every option; left out, each plan's own brief.` },
    // CMD-80: one brief for every option.
    brief: SHARED_BRIEF_ARG,
  },
  outputSchema: objectSchema({
    options: listSchema(objectSchema({ label: STRING, net: NUMBER, grossInternal: NULLABLE_NUMBER, grossExternal: NULLABLE_NUMBER, conditioned: NULLABLE_NUMBER, underRoof: NULLABLE_NUMBER, underAirFirst: { type: 'boolean' }, circulation: NUMBER, circulationShare: NULLABLE_NUMBER, netToGross: NULLABLE_NUMBER, rooms: NUMBER, bedrooms: NUMBER, homes: BOOLEAN, openings: { type: 'object' }, bays: NUMBER, columns: NUMBER, beds: NUMBER, byUse: { type: 'object' }, byRoomType: { type: 'object' }, byTenure: { type: 'object' }, lettable: NUMBER, core: NUMBER, efficiency: NULLABLE_NUMBER, coreShare: NULLABLE_NUMBER, people: { type: 'array' } }, ['label', 'net', 'grossInternal', 'grossExternal', 'conditioned', 'underRoof', 'underAirFirst', 'circulation', 'circulationShare', 'netToGross', 'rooms', 'openings', 'bays', 'columns', 'beds', 'byUse'])),
    comparisons: listSchema(objectSchema({ before: STRING, after: STRING, likeness: { type: ['string', 'null'] }, verdict: STRING, rooms: { type: 'array' }, wallsOut: { type: 'array' }, wallsNew: { type: 'array' }, wallsChanged: { type: 'array' }, openingsOut: { type: 'array' }, openingsNew: { type: 'array' }, openingsChanged: { type: 'array' }, massing: { type: 'object' }, mixChange: { type: 'object' }, estimateChange: ESTIMATE_CHANGE_SCHEMA }, ['before', 'after', 'likeness', 'verdict', 'rooms', 'wallsOut', 'wallsNew', 'wallsChanged', 'openingsOut', 'openingsNew', 'openingsChanged', 'massing'])),
    rules: listSchema(STRING),
    brief: { type: 'object' },
  }, ['options', 'comparisons', 'rules']),
  async run(args, context) {
    const files = args['plans'] as string[]
    const labels = (args['labels'] as string[] | undefined) ?? files.map((_, i) => String.fromCharCode(65 + i))
    if (labels.length !== files.length) throw new ToolRefusal(`labels needs one name for each of the ${files.length} plans.`)
    const loaded = files.map((file) => load(context, file))
    const surveys = loaded.map((one) => one.survey)
    const choice = { ...(args['lettable_uses'] === undefined ? {} : { uses: args['lettable_uses'] as string[] }), ...(args['lettable_tenures'] === undefined ? {} : { tenures: args['lettable_tenures'] as RoomTenure[] }) }
    const options = surveys.map((survey, i) => optionRow(labels[i]!, survey, { choice, ...(args['people'] === undefined ? {} : { people: args['people'] as PeopleFigures }), ...briefPeopleOf(context, loaded[i]!.file) }))
    const comparisons = surveys.slice(1).map((survey, i) => ({ before: labels[0]!, after: labels[i + 1]!, ...comparePlans(surveys[0]!, survey, [labels[0]!, labels[i + 1]!]), mixChange: mixChange(surveys[0]!, survey, choice) }))
    const letRules = lettableRules(Object.keys(choice).length === 0 ? null : choice)
    const lettingRules = [letRules.lettable, letRules.core, letRules.efficiency]
    // ARE-60: the area under air's rules, where an option leads with it.
    const rules = [...Object.values(AREA_RULES), ...(options.some((row) => row.underAirFirst) ? [MEASURES.conditioned.measures, MEASURES.underRoof.measures] : []), ...lettingRules, ...(options.some((row) => row.people !== undefined) ? [english(said('people.rule'))] : [])]
    // ARE-68: the lettable rules are in the data, so the table stays short.
    const lines = ['Options:', ...options.map((row) => `  ${optionLine(row, displayFor(undefined, undefined, surveys[0]!.plan))}`), '', ...comparisons.flatMap((c) => comparisonLines(c, (m2) => areaText(m2, displayFor(undefined, undefined, surveys[0]!.plan)))), '', ...rules.filter((rule) => !lettingRules.includes(rule))]
    // CMD-80: every option held to one brief, after the comparisons.
    const shared = sharedBriefAnswer(projectOf(context), loaded.map((one, i) => ({ label: labels[i]!, file: one.file, plan: one.survey.plan })), args['brief'] as string | undefined)
    if (shared !== null) {
      lines.push('', ...shared.text)
      rules.push(SHARED_BRIEF_RULE)
    }
    const rates = args['rates'] === undefined ? null : ratesForTool(projectOf(context), loaded[0]!.file, args['rates'])
    const units = displayFor(undefined, undefined, surveys[0]!.plan, toolLanguage(context, surveys[0]!.plan))
    const priced = rates === null ? [] : surveys.slice(1).map((survey, i) => estimateChangeAnswer(surveys[0]!, survey, labels[0]!, labels[i + 1]!, rates, units))
    if (priced.length > 0) lines.push('', GENERAL_GUIDANCE_LABEL, ...priced.map((one) => one.text))
    let image
    if (args['picture'] === true) {
      // LVL-25: each plan's own floor of that id, name or level.
      const floors = surveys.map((survey) => floorArg(survey.plan, args['floor']))
      const { sheetView } = await import('../draw/views')
      // MSG-34: the sheet's words and label in the call's language, else each plan's own.
      // CMD-92: what differs marked on each option, captioned, with one line saying what is compared.
      const { compareSheet } = await import('../draw/compareSheet')
      const marked = compareSheet(surveys, labels, comparisons, surveys.map((survey, i) => ({ plan: survey.plan, title: labels[i]!, ...(floors[i] ? { floor: floors[i] } : {}) })), context.language)
      const sheet = await sheetView(marked.entries, 'working', context.language, marked.heading)
      image = { data: sheet.png, mimeType: 'image/png' as const }
      lines.push(`The sheet: ${labels.join(', ')} side by side, all at 1 m = ${sheet.pxPerMetre.toFixed(1)} px. Look at it before you describe it.`)
    }
    return {
      text: lines.join('\n'),
      data: { options, comparisons: comparisons.map((one, i) => priced[i] === undefined ? one : { ...one, estimateChange: priced[i].data }), rules, ...(shared === null ? {} : { brief: shared.data }) },
      ...(image ? { image } : {}),
    }
  },
}

/** CMD-63: the line saying what grid_takeoff counts on the plan. None with a state asked: the take-off has none. */
function takeoffPointer(plan: FloorPlan, floor: string | undefined, state: unknown, s: Speaker = ENGLISH_SPEAKER): string[] {
  const key = state === undefined ? takeoffCounts(plan, floor) : null
  return key === null ? [] : [s.say(key)]
}

// ---------------------------------------------------------------------------------------------
// grid_areas

/** CNT-4: an output schema with keys that only some plans' answers hold. */
const withOptional = (schema: Record<string, unknown>, only: readonly string[]): Record<string, unknown> => ({
  ...schema,
  required: (schema['required'] as string[]).filter((key) => !only.includes(key)),
})

/** ARE-97: the least and most a headroom band's height may be, in metres, and how many bands a call may ask for. */
const HEADROOM_LEAST = 0.5
const HEADROOM_MOST = 6
const HEADROOM_COUNT_MOST = 4

const areasTool: GridTool = {
  name: 'grid_areas',
  title: 'Floor areas',
  hint: 'read',
  description:
    'Use this when the person asks how big the plan or a room is, for the total floor area, a gross internal or gross external area, square feet, circulation or net to gross, or an area table for a spreadsheet (parking bays and columns: grid_takeoff). '
    + 'It lists every room with its inside size and net area, the totals by floor and by use, the area of each flat the plan lists (and of the rooms in no flat), and the gross areas, each with a sentence saying what it measures, what it does not take off and what the plan cannot say. '
    + 'The plan\'s own site.country is read as grid_check reads it; pass country to override it for the gross measure the reader there usually means (the inside face of the outer walls in the UK and most of Europe, the outside face for US homes), or gross to ask for one or both. '
    + 'For a plan built in Germany, Austria or Switzerland it gives the outside face first and leads with the area table there: gross, construction, net room floor and its usable, technical and circulation parts by room use (areaTable). '
    + 'It gives the living area under air (conditioned: the rooms heated or cooled, to the outside face of their walls, a garage out) and the total under roof (underRoof: the gross external area, garage in, plus roofed outdoor space) on every floor and in all; for a US plan they lead the answer. Mark a room heated or not with grid_rename_room conditioned. For a plan built in Spain it also gives the useful area and the built area without and with the shared parts, per flat; for a US plan, the area under air above the ground, a heated basement out; for China each flat\'s unit floor area and building area (local). '
    + 'In France, the habitable, lot (carrez) and floor areas per flat, level and building, by the person\'s french_figures (frenchAreas); never quote one as another. '
    + 'It gives the lettable area (the net of the rooms a tenant or buyer has the use of: by a room\'s stated tenure, else every use but stair, lift, plant, corridor and parking, or the uses and tenures you choose), the core (stair, lift and plant rooms) with its share of each floor plate, and efficiency, lettable over gross internal, per floor, per floor type and in all: quote it, not net to gross, which holds the core and corridors. With people (pupils, covers, keys, beds, capacity), or the brief\'s, it gives the area per one: gross internal per pupil, net per key, per cover. as_written gives each room\'s area to its walls\' centre lines beside its net, for stands and modules sold by nominal size. by=type adds the net by the types of room and block that repeat (module types, studios by size), as grid_schedule of=types finds them. '
    + 'On a plan that lists flats it gives each flat\'s area to the middle of its party walls too, and where fixtures stand the free floor beside the floor area, per room, zone, flat, floor and in all. Outdoor space is left out of every total unless outdoor_rules states a rule that counts part of it, and the answer says which. '
    + 'For a building of mixed use, by=kind (each floor\'s stated kind: shop, hotel, flats) or by=zone (each room\'s zone fact) gives net by use, gross internal and gross external per group, the shared core and plant apart as its own group, and each group with its share of the core by the stated rule. '
    + 'Rooms named in outside_rooms (a balcony, a terrace, a garage) are the outside, as outdoor space is: the walls round them face outside, they are listed apart and are in no net, gross internal or gross external figure; a room Grid could not draw is named and left out of every figure. Do not use for wall lengths, plaster or skirting (grid_takeoff), or to compare plans (grid_compare). Figures are in the units argument, else the plan\'s display (how its person reads lengths), else metres.',
  args: {
    plan: PLAN_ARG,
    floor: FLOOR_ARG,
    floors: FLOORS_ARG,
    outside_rooms: {
      type: 'array',
      description: 'Room ids to list apart and leave out of the net and gross internal areas, such as a balcony.',
      examples: [['balcony'], ['terrace', 'porch']],
      items: { id: true },
      minItems: 1,
      maxItems: 50,
    },
    country: { type: 'string', maxLength: 2, description: 'Where it will be built, as a two-letter country code, in place of the plan\'s site.country: the gross measure usual there is given first. Both when neither is given or when Grid has none for that place.', examples: ['GB', 'US'] },
    gross: { type: 'string', enum: ['internal', 'external', 'both'], description: 'The gross measure to give: internal (to the inside face of the outer walls), external (to the outside face) or both. The usual one for country when left out.', examples: ['both', 'external'] },
    outdoor_rules: OUTDOOR_RULES_ARG,
    // CMD-130: the person's coefficient for a flat's share of the common parts, in China.
    shared_coefficient: { type: 'number', minimum: 0, maximum: 1, description: 'China: your shared-area coefficient, a flat\'s share of the common parts over its unit floor area. Left out, the brief\'s, else as drawn.', examples: [0.25] },
    // CMD-132: the person's figures for France's habitable, lot and floor areas.
    french_figures: FRENCH_FIGURES_ARG,
    // ARE-97: the bands under a sloped ceiling, as the person counts them.
    headroom: {
      type: 'object',
      description: 'Under a roof the floor states, the heights in metres of the bands to give the floor by: each is the floor of a room with at least that height over it, such as [1.8] for an area that leaves out floor under 1.80 m. Grid\'s own two (1.5 and 2.2) when left out; the answer names the heights it used.',
      examples: [[1.8], [1.5, 2.2]],
      schema: { type: 'array', items: { type: 'number', minimum: HEADROOM_LEAST, maximum: HEADROOM_MOST }, minItems: 1, maxItems: HEADROOM_COUNT_MOST },
      read: (value) => {
        const ok = Array.isArray(value) && value.length >= 1 && value.length <= HEADROOM_COUNT_MOST && value.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= HEADROOM_LEAST && v <= HEADROOM_MOST)
        if (!ok) throw new ToolRefusal(`headroom takes 1 to ${HEADROOM_COUNT_MOST} heights in metres, each from ${HEADROOM_LEAST} to ${HEADROOM_MOST}, such as [1.8]: got ${JSON.stringify(value)}.`)
        return [...new Set(value as number[])].sort((x, y) => x - y)
      },
    },
    // ARE-20: one building measured apart from another built against it on the same floors.
    apart_rooms: {
      type: 'array',
      description: 'Room ids to measure apart, such as the rooms of one building built against another: their net area, and their area to the middle of each wall they share with the rest of the plan.',
      examples: [['nave', 'aisle', 'crossing']],
      items: { id: true },
      minItems: 1,
      maxItems: 500,
    },
    // ARE-68: the lettable area as the person counts it, who the building is for, and the area as written.
    lettable_uses: LETTABLE_USES_ARG,
    lettable_tenures: LETTABLE_TENURES_ARG,
    people: PEOPLE_ARG,
    as_written: { type: 'boolean', description: 'true to give each room\'s area as written, to the middle of every wall it lies on, beside its net: the nominal size of a stand or a module. false when left out.', examples: [true] },
    // CMD-76: the net by the types Grid finds (grid_schedule of=types); ARE-120: or the areas per kind of building or zone, the core apart.
    by: { type: 'string', enum: [...AREAS_BY, 'type'], examples: ['kind', 'zone', 'type'], description: `${AREAS_BY_ARG.description} type to add the net by type: the rooms and blocks (flats, units) that repeat, grouped as grid_schedule of=types groups them, each with its count, its net each and in all. Left out, no such table.` },
    state: stateArg('gives the area table of the work: each room, use, floor and the net and gross totals before the work (existing), after it (proposed) and the change, with the figures after the work in the data and the table in work', 'the building after the work'),
    units: UNITS_ARG,
    decimal: DECIMAL_ARG,
    format: FORMAT_ARG,
    data: DATA_ARG,
  },
  outputSchema: withOptional(objectSchema({
    floors: listSchema(objectSchema({ floor: STRING, net: NUMBER, grossInternal: NULLABLE_NUMBER, grossExternal: NULLABLE_NUMBER, conditioned: NULLABLE_NUMBER, underRoof: NULLABLE_NUMBER, circulation: NUMBER, rooms: { type: 'array' }, leftOut: { type: 'array' }, byUse: { type: 'object' }, byRoomType: { type: 'object' }, byTenure: { type: 'object' } }, ['floor', 'net', 'rooms', 'leftOut'])),
    net: NUMBER,
    grossInternal: NULLABLE_NUMBER,
    grossExternal: NULLABLE_NUMBER,
    // ARE-60: the living area under air and the total under roof, and the rooms not under air.
    conditioned: NULLABLE_NUMBER,
    underRoof: NULLABLE_NUMBER,
    notUnderAir: objectSchema({ rooms: listSchema(objectSchema({ floor: STRING, id: STRING, name: STRING, why: STRING, area: NUMBER })), area: NUMBER }),
    // ARE-42: a gross total the whole building lacks, from the floors that have it, with the floors left out named; only then.
    partial: { type: 'object' },
    byUse: { type: 'object' },
    // ARE-61: the net floor by the firm's room type and by tenure; only on a plan where a room states one.
    byRoomType: { type: 'object' },
    byTenure: { type: 'object' },
    circulationShare: NULLABLE_NUMBER,
    netToGross: NULLABLE_NUMBER,
    leftOut: { type: 'array' },
    gross: objectSchema({ measures: listSchema(STRING), chosen: STRING, why: STRING }, ['measures', 'chosen', 'why']),
    // LVL-6: the floor by headroom band over the floors that state their roof, else null.
    headroom: { type: ['array', 'null'] },
    // ARE-97: the heights the bands were given at.
    headroomHeights: { type: 'array' },
    measures: listSchema(objectSchema({ measure: STRING, name: STRING, measures: STRING, notTakenOff: STRING, cannotSay: STRING })),
    rules: listSchema(STRING),
    notes: listSchema(STRING),
    // MSG-2: each total's state (proven, not-proven, not-looked-at) and the rooms it left out.
    states: { type: 'object' },
    // WRT-6: where the marked walls came from and the net total's give or take; null with no wall marks.
    sureness: { type: ['object', 'null'], properties: { source: STRING, plusMinus: NULLABLE_NUMBER, percent: NULLABLE_NUMBER, reasons: { type: 'array' } } },
    // CMD-97: the gross totals' ranges from the thickness marked on the outside walls; only when one is.
    grossSureness: { type: ['object', 'null'] },
    // BRF-4: the storeys at or above the ground floor and below it.
    storeys: objectSchema({ above: NUMBER, below: NUMBER, storeys: { type: 'array' }, empty: { type: 'array' } }, ['above', 'below']),
    // CNT-4, only on a plan that lists flats: each flat's net area from the list, and the rooms in no flat.
    // ARE-14: toPartyWalls is each flat's area to the middle of its party walls, to each face of the outer walls.
    flats: listSchema(objectSchema({ id: STRING, name: STRING, type: { type: ['string', 'null'] }, net: NUMBER, floors: listSchema(STRING), rooms: listSchema(STRING), toPartyWalls: { type: ['object', 'null'], properties: { grossInternal: NUMBER, grossExternal: NUMBER } }, free: NUMBER, fixtures: NUMBER, furniture: NUMBER, outdoor: { type: 'object' } }, ['id', 'name', 'net', 'toPartyWalls'])),
    notInFlats: NULLABLE_NUMBER,
    notInFlatsToPartyWalls: { type: ['object', 'null'], properties: { grossInternal: NUMBER, grossExternal: NUMBER } },
    // LVL-44, only on a plan that lists flats and has a stair: each stair room and stated stair, who it is in and where the net counts it.
    stairs: { type: 'array', description: 'Each stair room and each stair the plan states, on a plan that lists flats: kind (room or flight), id, name, floor, room (a stated stair\'s room it leaves from), flat (its id, null for the common parts), area in square metres (a stated stair\'s footprint) and countedIn (the floor, room and flat the net counts it in, null when no net figure holds it).' },
    toPartyWalls: { type: ['object', 'null'], properties: { grossInternal: NUMBER, grossExternal: NUMBER } },
    // ARE-14 (lab S-6), only on a plan with fixtures: the floor they take from the rooms the net counts, and the net less it.
    fixtures: NUMBER,
    free: NUMBER,
    // CMD-96, only on a plan with furniture: the floor it stands on beyond the fixtures', and what was taken off by kind.
    furniture: NUMBER,
    takenOff: { type: 'object' },
    // CNT-7, only on a plan with outdoor space: listed apart; weighted by the rules outdoor_rules states.
    outdoor: { type: 'object' },
    // CNT-6, only on a plan that names buildings: each building's own floors' figures and its height.
    // LVL-23: its ground (its pad, the site's ground or its ground floor's level, `from`), which its height is measured from, and its own storeys.
    buildings: listSchema(objectSchema({ id: STRING, name: STRING, floors: listSchema(STRING), net: NUMBER, grossInternal: NULLABLE_NUMBER, grossExternal: NULLABLE_NUMBER, height: NULLABLE_NUMBER, ground: NUMBER, from: { type: 'string', enum: ['pad', 'site', 'floor', 'under'] }, storeys: { type: 'object', properties: { above: NUMBER, below: NUMBER, split: NUMBER } } }, ['id', 'name', 'floors', 'net'])),
    // ARE-20, only when apart_rooms is given: those rooms' net and their area to the middle of the walls they share.
    apart: objectSchema({ rooms: listSchema(STRING), net: NUMBER, byFloor: { type: 'object' }, toPartyWalls: { type: ['object', 'null'], properties: { grossInternal: NUMBER, grossExternal: NUMBER } }, notCounted: listSchema(STRING), state: { type: 'object' } }, ['rooms', 'net', 'toPartyWalls']),
    // ARE-68: the lettable area, the core and efficiency, per floor, floor type and in all; the area per person, only with a figure.
    lettable: objectSchema({ lettable: NUMBER, core: NUMBER, grossInternal: NULLABLE_NUMBER, efficiency: NULLABLE_NUMBER, coreShare: NULLABLE_NUMBER, floors: { type: 'array' }, floorTypes: { type: 'array' }, lettableByUse: { type: 'object' }, notLettable: { type: 'object' }, chosen: { type: ['object', 'null'] }, states: { type: 'object' }, rules: { type: 'object' } }, ['lettable', 'core', 'efficiency', 'coreShare', 'floors', 'floorTypes', 'rules']),
    people: listSchema(objectSchema({ kind: STRING, count: NUMBER, from: STRING, rooms: listSchema(STRING), per: { type: 'object' } })),
    // ARE-75: the state asked, and with both the area table of the work.
    state: STRING,
    work: objectSchema({ rooms: { type: 'array' }, byUse: { type: 'object' }, floors: { type: 'array' }, net: { type: 'object' }, grossInternal: { type: 'object' }, grossExternal: { type: 'object' }, rule: STRING }),
    // ARE-79: the figures quoted where the plan will be built (ES, US; CMD-130 CN); only there.
    local: { type: 'object' },
    // ARE-120, only with by: the groups, the shared core and plant, and the share rule.
    grouped: objectSchema({ by: STRING, groups: { type: 'array' }, core: { type: 'object' }, rule: STRING }),
    // ARE-116: the area table by use group quoted in DE, AT and CH; only there.
    areaTable: { type: 'object' },
    // CMD-132: France's habitable, lot and floor areas; only there.
    frenchAreas: { type: 'object' },
    // CMD-76: only with by=type.
    byType: { type: 'array' },
    byTypeRule: STRING,
  }), ['grouped', 'flats', 'notInFlats', 'notInFlatsToPartyWalls', 'toPartyWalls', 'stairs', 'buildings', 'fixtures', 'free', 'furniture', 'takenOff', 'outdoor', 'apart', 'partial', 'byRoomType', 'byTenure', 'people', 'state', 'work', 'local', 'areaTable', 'frenchAreas', 'byType', 'byTypeRule']),
  run(args, context) {
    const { survey, floor, file, stated, asRead } = load(context, args['plan'], args['floor'], args['state'])
    // CMD-108: a list of floors, or the one floor; both together are refused.
    const floorList = floorsAsked(survey.plan, args['floor'], args['floors'])
    if (floorList !== undefined && floorList.length > 1 && args['by'] === 'type') throw new ToolRefusal('by=type reads one floor at a time: give one floor, or leave floors out.')
    const outside = (args['outside_rooms'] as string[] | undefined) ?? []
    for (const id of outside) roomArg(survey.plan, id, 'outside_rooms item')
    const apart = (args['apart_rooms'] as string[] | undefined) ?? []
    for (const id of apart) roomArg(survey.plan, id, 'apart_rooms item')
    // MSG-34: the call's language, else the plan's; its decimal mark unless the display states one.
    const language = toolLanguage(context, survey.plan)
    const units = displayFor(args['units'], args['decimal'], survey.plan, language)
    const country = args['country'] as string | undefined
    if (country !== undefined && !/^[A-Za-z]{2}$/.test(country)) throw new ToolRefusal(`country takes a two-letter country code, such as GB or US: got ${q(country)}.`)
    const asked = args['gross'] as 'internal' | 'external' | 'both' | undefined
    const gross = asked === undefined ? undefined : asked === 'both' ? 'both' : asked === 'internal' ? 'grossInternal' : 'grossExternal'
    const headroomHeights = args['headroom'] as number[] | undefined
    const storeys = planStoreys(survey.plan)
    const heights = new Map(buildingHeights(survey.plan, storeys).map((b) => [b.id, b] as const))
    const grounds = groundLevel(survey.plan).buildings
    const outdoorRules = args['outdoor_rules'] as OutdoorRules | undefined
    const request: AreasRequest = {
      outside: new Set(outside),
      ...(floorList === undefined ? {} : { floors: floorList }),
      ...(country === undefined ? {} : { country }),
      ...(gross === undefined ? {} : { gross }),
      ...(outdoorRules === undefined ? {} : { outdoorWeights: outdoorRules }),
      ...(apart.length === 0 ? {} : { apart: new Set(apart) }),
      ...(headroomHeights === undefined ? {} : { headroom: headroomHeights }),
    }
    const areas = planAreas(survey, request)
    // ARE-68: the lettable area, the core, efficiency and the area per person; the brief's people when the call gives none.
    const letting = lettableAnswer(survey, areas, {
      choice: { ...(args['lettable_uses'] === undefined ? {} : { uses: args['lettable_uses'] as string[] }), ...(args['lettable_tenures'] === undefined ? {} : { tenures: args['lettable_tenures'] as RoomTenure[] }) },
      ...(args['people'] === undefined ? {} : { people: args['people'] as PeopleFigures }),
      ...briefPeopleOf(context, file),
    })
    const written = args['as_written'] === true ? asWrittenAreas(survey) : null
    // CMD-76: the net by the types Grid finds.
    const byType = args['by'] === 'type' ? areasByType(survey, stated, floor, units, speakerFor(language, units.decimal)) : null
    // ARE-79: the figures quoted where the plan will be built.
    const local = localAreas(survey.plan, areas)
    // CMD-130: the figures quoted for a flat in China, the person's coefficient from the call or the brief.
    const china = chinaAreas(areas, statedCoefficient(args['shared_coefficient'], briefCoefficientOf(context, file)))
    // ARE-116: the area table by use group, where the outside face comes first.
    const table = areaTableOf(areas)
    // CMD-132: France's habitable, lot and floor areas, each by its own measure.
    const french = frenchAreasOf(survey.plan, areas, args['french_figures'] as FrenchFigures | undefined)
    // ARE-120: by kind of building or zone, in the call's language.
    const grouped = args['by'] === undefined || args['by'] === 'type' ? null : areasByAnswer(survey.plan, areas, args['by'] as AreasBy, speakerFor(language, units.decimal))
    // LVL-23: each building measured from its own ground, with its own storeys; ARE-76: the ground its height is measured from, and its split levels.
    const buildings = areas.buildings.map((b) => {
      const own = heights.get(b.id)
      const measured = own?.height ?? null
      const ground: { level: number; from: HeightFrom } = measured === null ? (grounds.get(b.id) ?? { level: 0, from: 'floor' }) : { level: measured.ground, from: measured.from }
      return { ...b, height: measured?.height ?? null, ground: ground.level, from: ground.from, storeys: own?.storeys ?? { above: 0, below: 0, split: 0 } }
    })
    const data = {
      floors: written === null ? areas.floors : withAsWritten(areas.floors, written),
      net: areas.net,
      grossInternal: areas.grossInternal,
      grossExternal: areas.grossExternal,
      conditioned: areas.conditioned,
      underRoof: areas.underRoof,
      notUnderAir: areas.notUnderAir,
      ...(areas.partial === undefined ? {} : { partial: areas.partial }),
      byUse: areas.byUse,
      ...(areas.byRoomType === undefined ? {} : { byRoomType: areas.byRoomType }),
      ...(areas.byTenure === undefined ? {} : { byTenure: areas.byTenure }),
      circulationShare: areas.circulationShare,
      netToGross: areas.netToGross,
      leftOut: areas.leftOut,
      gross: { measures: areas.reader.gross, chosen: areas.reader.chosen, why: areas.reader.why },
      headroom: areas.headroom,
      headroomHeights: areas.headroomHeights,
      measures: areas.measures,
      rules: areas.rules,
      notes: areas.notes,
      states: areas.states,
      sureness: areas.sureness ?? null,
      grossSureness: areas.grossSureness ?? null,
      // BRF-4 (lab FD-1): the storeys, counted by level from the floors that hold an outline or
      // walls that close one: massing counts before any wall.
      storeys: { above: storeys.above, below: storeys.below, storeys: storeys.storeys, empty: storeys.empty },
      // CNT-4: only on a plan that lists flats, so every other answer is as it was.
      ...(areas.notInFlats === null ? {} : { flats: areas.flats, notInFlats: areas.notInFlats, notInFlatsToPartyWalls: areas.notInFlatsToPartyWalls }),
      // LVL-44: each piece of a stair and who it is in, only on a plan that lists flats and has a stair.
      ...(areas.stairs.length === 0 ? {} : { stairs: areas.stairs }),
      // ARE-126: a plan with no flats list that is one flat: all its rooms to the party walls.
      ...(areas.toPartyWalls === null ? {} : { toPartyWalls: areas.toPartyWalls }),
      // ARE-14 and CNT-7: only on a plan with fixtures, or with outdoor space.
      ...(areas.free === undefined ? {} : { fixtures: areas.fixtures, ...(areas.furniture === undefined ? {} : { furniture: areas.furniture }), free: areas.free, takenOff: areas.takenOff }),
      ...(areas.outdoor === undefined ? {} : { outdoor: areas.outdoor }),
      // CNT-6: only on a plan that names buildings, so every other answer is as it was.
      ...(buildings.length === 0 ? {} : { buildings }),
      ...(areas.apart === undefined ? {} : { apart: areas.apart }),
      lettable: letting.lettable,
      ...(letting.people.length === 0 ? {} : { people: letting.people }),
      ...(args['state'] === undefined ? {} : { state: args['state'] as string }),
      ...(local === null ? {} : { local: localAreaData(local) }),
      ...(china === null ? {} : { local: chinaAreaData(china) }),
      ...(byType === null ? {} : byType.data),
      ...(table === null ? {} : { areaTable: areaTableData(table) }),
      ...(french === null ? {} : { frenchAreas: frenchAreaData(french) }),
      ...(grouped === null ? {} : { grouped }),
    }
    // ARE-75: both, the area table of the work, with the figures after it in the data.
    if (args['state'] === 'both') {
      const work = phaseAreasAnswer(stated, request, units, args['format'] === 'csv', speakerFor(language, units.decimal))
      return { text: work.text, data: { ...data, work: work.data } }
    }
    if (args['format'] === 'csv') {
      // MSG-34: lengths in the display's unit, named in the head; areas in both m2 and sq ft, as before.
      const rows = areas.floors.flatMap((f) => f.rooms.map((r) => [f.floor, r.id, r.name, r.use, ...csvLengths(units, [r.size?.[0] ?? null, r.size?.[1] ?? null]), r.net, r.net === null ? null : sqFt(r.net), countedWord(r), r.state]))
      // CNT-4: each flat, then the rooms in no flat, after the rooms and before the totals.
      for (const flat of areas.flats) rows.push([flat.floors.join(' '), flat.id, flat.name, flat.typeName ?? flat.type ?? '', null, null, flat.net, sqFt(flat.net), 'flat', flat.state.state])
      if (areas.notInFlats !== null) rows.push(['all', '', 'In no flat', '', null, null, areas.notInFlats, sqFt(areas.notInFlats), 'not in a flat', areas.states.net.state])
      // CMD-76: each type's net in all, after the flats.
      for (const t of byType?.data.byType ?? []) rows.push(['all', '', t.name, t.of, null, null, t.total, sqFt(t.total), `type of ${t.count}`, ''])
      rows.push(['all', '', 'Net total', '', null, null, areas.net, sqFt(areas.net), '', areas.states.net.state])
      if (areas.grossInternal !== null) rows.push(['all', '', 'Gross internal', '', null, null, areas.grossInternal, sqFt(areas.grossInternal), '', areas.states.grossInternal.state])
      if (areas.grossExternal !== null) rows.push(['all', '', 'Gross external', '', null, null, areas.grossExternal, sqFt(areas.grossExternal), '', areas.states.grossExternal.state])
      // ARE-60: where they are said, first for a US plan.
      if (areas.underAir.shown) {
        const air = ([['conditioned', areas.conditioned], ['underRoof', areas.underRoof]] as const).flatMap(([m, value]) => (value === null ? [] : [['all', '', MEASURES[m].name, '', null, null, value, sqFt(value), '', areas.states[m].state]]))
        if (areas.underAir.first) rows.splice(rows.length - [areas.grossInternal, areas.grossExternal].filter((v) => v !== null).length - 1, 0, ...air)
        else rows.push(...air)
      }
      return { text: csv(['floor', 'room id', 'name', 'use', `across ${csvLengthUnit(units)}`, `up ${csvLengthUnit(units)}`, 'net m2', 'net sq ft', 'counted', 'state'], rows), data }
    }
    // MSG-34: every line in the call's language, every figure with the display's decimal mark.
    const s = speakerFor(language, units.decimal)
    const wordOfUse = (use: string): string => (language === 'en' ? use : labelOfUse(language, use as RoomUse))
    const grossWord = (m: 'grossInternal' | 'grossExternal', value: string): string => s.say(m === 'grossInternal' ? 'tool.areas.grossInternal.figure' : 'tool.areas.grossExternal.figure', { area: value })
    const notKnown = s.say('tool.areas.notKnown')
    const opening = stateLine(asRead, args['state'], s)
    const lines: string[] = opening === null ? [] : [opening]
    const several = survey.facts.floors.length > 1
    for (const f of areas.floors) {
      if (several) lines.push(s.say('tool.areas.floor.heading', { floor: name(f.floor) }))
      for (const r of f.rooms) {
        const size = r.size ? s.say('tool.areas.room.size', { across: lengthText(r.size[0], units), up: lengthText(r.size[1], units) }) : ''
        // MSG-2: a room that could not be measured has no area, and one in doubt says so.
        const free = roomFreeText(r, units, s)
        const measured = r.net === null ? s.say('tool.areas.room.notMeasured') : `${size}${areaText(r.net, units)}${free}${r.state === 'not-proven' ? s.say('tool.areas.room.notProven', { doubts: r.doubts.join(', ') }) : ''}`
        // CNT-8: a zone's floor is in its room's, so it is not counted again.
        const zone = r.zoneOf === undefined ? '' : s.say('tool.areas.room.zone', { room: name(f.rooms.find((room) => room.id === r.zoneOf)?.name ?? r.zoneOf) })
        // SHT-11: a stair room over the stair below is counted once, with it.
        const below = r.countedWith ? s.say(r.use === 'lift' ? 'tool.areas.room.countedWith.lift' : 'tool.areas.room.countedWith.stair', { room: name(r.countedWith.room), floor: name(r.countedWith.floor) }) : ''
        // CNT-27: a void has no floor, so it is in no figure.
        const open = r.void === true ? s.say('tool.areas.room.void') : ''
        // ARE-60: a room not heated or cooled, where the area under air is said.
        const air = r.unconditioned === true && areas.underAir.shown && notCounted(r) === null ? s.say('areas.room.unconditioned') : ''
        // LVL-6: under a roof the floor states, the room's floor by headroom band.
        const headroom = r.headroom === undefined ? '' : s.say('tool.areas.room.headroom', { bands: bandsText(r.headroom.bands, units, s), lowest: lengthText(r.headroom.lowest, units), highest: lengthText(r.headroom.highest, units) })
        // CNT-7: an outdoor space is listed apart, with its kind and whether a roof covers it.
        const outdoor = r.outdoor === undefined ? '' : s.value(said('areas.room.outdoor', { kind: said(`outdoor.kind.${r.outdoor.kind}`), roofed: said(r.outdoor.roofed ? 'outdoor.roofed' : 'outdoor.open') }))
        const asWritten = written === null || r.net === null ? '' : asWrittenText(written.get(`${f.floor}\u0000${r.id}`), units, s)
        lines.push(`  ${q(r.name)}${r.use ? ` (${wordOfUse(r.use)})` : ''}: ${measured}${asWritten}${r.net === null ? '' : surenessText(r.sureness, units, s)}${r.outside ? s.say('tool.areas.room.outside') : ''}${outdoor}${zone}${below}${open}${air}${headroom}`)
      }
    }
    if (several) {
      for (const f of areas.floors) {
        const gross = areas.reader.gross.map((m) => grossWord(m, f[m] === null ? notKnown : `${areaText(f[m]!, units)}${surenessText(f.grossSureness?.[m], units, s)}`))
        const free = f.free === undefined ? '' : s.say('areas.free.floor', { area: areaText(f.free, units) })
        // ARE-60: the area under air and the total under roof, first where they lead.
        const air = !areas.underAir.shown ? [] : ([['conditioned', f.conditioned], ['underRoof', f.underRoof]] as const).map(([m, value]) => `${measureName(m, s).toLocaleLowerCase(language)} ${value === null ? notKnown : areaText(value, units)}`)
        const figures = areas.underAir.first ? [...air, ...gross] : [...gross, ...air]
        lines.push(s.say('tool.areas.floor.line', { floor: name(f.floor), net: `${areaText(f.net, units)}${surenessText(f.sureness, units, s)}${free}`, figures: figures.join(', '), lettable: lettableFloorText(letting, f.floor, units, s) }))
      }
    }
    // CNT-4: each flat the plan lists, from the list and never from the rooms' names (lab EL-1).
    if (areas.notInFlats !== null) {
      lines.push(s.say('tool.areas.flats.heading'))
      for (const flat of areas.flats) {
        const type = flat.type === null ? '' : `${flat.typeName ?? flat.type}${flat.mirrored ? s.say('tool.areas.flat.mirrored') : ''}; `
        const floors = flat.floors.length > 1 ? s.say('tool.areas.flat.floors', { count: flat.floors.length, floors: flat.floors.map((id) => `${q(id)} ${areaText(flat.byFloor[id] ?? 0, units)}`).join(', ') }) : ''
        const doubt = flat.state.state === 'proven' ? '' : s.say(flat.state.state === 'not-proven' ? 'tool.areas.flat.notProven' : 'tool.areas.flat.notMeasured')
        const rooms = s.say(flat.rooms.length === 1 ? 'tool.areas.flat.rooms.one' : 'tool.areas.flat.rooms', { count: flat.rooms.length })
        lines.push(`  ${q(flat.name)} (${type}${rooms}): ${areaText(flat.net, units)}${floors}${doubt}${flatExtras(flat, areas.reader.gross, units, s)}`)
      }
      lines.push(`  ${s.say('tool.areas.notInFlats', { area: `${areaText(areas.notInFlats, units)}${toPartyWallsText(areas.notInFlatsToPartyWalls, areas.reader.gross, units, s)}` })}`)
      // LVL-44: each piece of a stair, the flat or the common parts it is in, and where the net counts it.
      if (areas.stairs.length > 0) {
        lines.push(s.say('tool.areas.stairs.heading'))
        const flatNames = new Map(areas.flats.map((flat) => [flat.id, flat.name] as const))
        const roomNames = new Map(areas.floors.flatMap((f) => f.rooms.map((r) => [`${f.floor}\u0000${r.id}`, r.name] as const)))
        const owner = (flat: string | null): Said => (flat === null ? said('areas.owner.common') : said('areas.owner.flat', { flat: name(flatNames.get(flat) ?? flat) }))
        for (const piece of areas.stairs) {
          const at = piece.countedIn
          const own = piece.kind === 'room' ? { floor: piece.floor, room: piece.id } : piece.room === null || piece.room === undefined ? null : { floor: piece.floor, room: piece.room }
          const counted = at === null
            ? said('tool.areas.stair.notCounted')
            : own !== null && at.floor === own.floor && at.room === own.room
              ? said('tool.areas.stair.countedOn', { floor: name(at.floor) })
              : said('tool.areas.stair.countedWith', { room: name(roomNames.get(`${at.floor}\u0000${at.room}`) ?? at.room), floor: name(at.floor), owner: owner(at.flat) })
          lines.push(`  ${s.say(piece.kind === 'room' ? 'tool.areas.stair.room' : 'tool.areas.stair.flight', { stair: name(piece.name), floor: name(piece.floor), owner: owner(piece.flat), area: areaText(piece.area, units), counted })}`)
        }
      }
      lines.push(`${s.say('areas.measure.partyWall.name')}: ${s.say('areas.measure.partyWall.measures')}`)
    } else if (areas.toPartyWalls !== null) {
      // ARE-126: no flats list, one building: the whole plan is one flat.
      const whole = areas.toPartyWalls
      lines.push(s.value(said('tool.areas.wholeToPartyWalls', { areas: joined(areas.reader.gross.map((m) => said(m === 'grossInternal' ? 'areas.toPartyWalls.grossInternal' : 'areas.toPartyWalls.grossExternal', { area: areaText(whole[m], units) })), 'join.comma') })))
    }
    // CNT-6: each building the plan names, from its own floors.
    if (buildings.length > 0) {
      lines.push(s.say('areas.buildings.heading'))
      for (const b of buildings) {
        const gross = areas.reader.gross.map((m) => grossWord(m, b[m] === null ? notKnown : areaText(b[m]!, units)))
        const storeys = b.storeys.above + b.storeys.below
        const whole = said(storeys === 1 ? 'areas.building.storeys.one' : 'areas.building.storeys', { count: storeys })
        // ARE-76: half levels counted as split levels of the storeys they stand in.
        const counted = b.storeys.split === 0 ? whole : said(b.storeys.split === 1 ? 'areas.building.splitLevels.one' : 'areas.building.splitLevels', { storeys: whole, count: b.storeys.split })
        const from = said(`areas.building.from.${b.from}` as MessageKey, { level: levelText(b.ground, units) })
        const high = b.height === null ? '' : s.say('tool.areas.building.high', { height: lengthText(b.height, units), from: s.value(from) })
        lines.push(`  ${s.say(b.floors.length === 1 ? 'tool.areas.building.one' : 'tool.areas.building', { building: name(b.name), count: b.floors.length, storeys: s.value(counted), net: areaText(b.net, units), gross: gross.join(', '), high })}`)
      }
    }
    // ARE-20: the rooms measured apart, as one building from the one built against it.
    if (areas.apart !== undefined) {
      const parts = areas.apart.toPartyWalls === null ? [] : areas.reader.gross.map((m) => said(m === 'grossInternal' ? 'areas.toPartyWalls.grossInternal' : 'areas.toPartyWalls.grossExternal', { area: areaText(areas.apart!.toPartyWalls![m], units) }))
      lines.push(s.value(said(areas.apart.rooms.length === 1 ? 'areas.apart.one' : 'areas.apart', { count: areas.apart.rooms.length, net: `${areaText(areas.apart.net, units)}${stateText(areas.apart.state, several, s)}`, toPartyWalls: parts.length === 0 ? '' : said('areas.apart.toPartyWalls', { areas: joined(parts, 'join.comma') }) })))
      if (areas.apart.notCounted.length > 0) lines.push(s.value(said('areas.apart.notCounted', { ids: joined(areas.apart.notCounted.map((id) => name(id)), 'join.comma') })))
    }
    const uses = Object.entries(areas.byUse)
    if (uses.length > 1) lines.push(s.say('tool.areas.byUse', { uses: uses.map(([use, area]) => `${wordOfUse(use)} ${areaText(area, units)}`).join(', ') }))
    // ARE-61: by the firm's room type and by tenure, on a plan where a room states one.
    for (const [key, groups] of [['tool.areas.byRoomType', areas.byRoomType], ['tool.areas.byTenure', areas.byTenure]] as const) {
      if (groups !== undefined) lines.push(s.say(key, { groups: Object.entries(groups).map(([group, area]) => `${group} ${areaText(area, units)}`).join(', ') }))
    }
    if (byType !== null) lines.push(...byType.lines)
    if (grouped !== null) lines.push(...areasByLines(grouped, areas.reader.gross, units, s))
    // ARE-60: the living area under air and the total under roof, each with its rule; first for a US plan.
    const airLines = !areas.underAir.shown ? [] : (['conditioned', 'underRoof'] as const).map((m) => {
      const value = areas[m]
      return `${measureName(m, s)}: ${value === null ? s.say('tool.areas.notKnownWhy', { why: s.text(areas.underAirWhy[m] ?? '') }) : `${areaText(value, units)}${stateText(areas.states[m], several, s)}.`} ${s.text(MEASURES[m].measures)}`
    })
    if (local !== null) lines.push(...localAreaLines(local, units, s))
    if (china !== null) lines.push(...chinaAreaLines(china, units, s))
    if (table !== null) lines.push(...areaTableLines(table, units, s))
    if (french !== null) lines.push(...frenchAreaLines(french, units, s))
    if (areas.underAir.first) lines.push(...airLines)
    // Each figure with the rule it follows, in Grid's words: never a bare number (AR-16).
    lines.push(s.say('tool.areas.net', { area: `${areaText(areas.net, units)}${surenessText(areas.sureness, units, s)}${stateText(areas.states.net, several, s)}`, rule: s.text(AREA_RULES.net) }))
    for (const m of areas.reader.gross) {
      const value = m === 'grossInternal' ? areas.grossInternal : areas.grossExternal
      const state = value === null ? '' : stateText(areas.states[m], several, s)
      const part = areas.partial?.[m]
      const unknown = part === undefined ? notKnown : s.value(said(part.floors.length === 1 ? 'areas.partial.line.one' : 'areas.partial.line.many', { count: part.floors.length, area: areaText(part.area, units), left: joined(part.unmeasured.map((u) => said('tool.areas.partial.floor', { floor: name(u.floor), why: s.text(u.why) })), 'join.comma') }))
      lines.push(s.say(m === 'grossInternal' ? 'tool.areas.grossInternal' : 'tool.areas.grossExternal', { area: `${value === null ? unknown : areaText(value, units)}${value === null ? '' : surenessText(areas.grossSureness?.[m], units, s)}${state}`, rule: s.text(AREA_RULES[m]) }))
    }
    if (!areas.underAir.first) lines.push(...airLines)
    if (areas.headroom !== null) lines.push(s.say('tool.areas.headroom', { bands: bandsText(areas.headroom, units, s), rule: headroomRule(areas.headroomHeights, headroomHeights !== undefined, units, s) }))
    // ARE-14 (lab S-6): the free floor beside the floor area, each with its label.
    // CMD-96: with the furniture's floor taken off too, and what was taken off counted by kind.
    if (areas.free !== undefined) {
      const taken = areas.fixtures! + (areas.furniture ?? 0)
      lines.push(s.say('areas.free.total', { free: areaText(areas.free, units), taken: areaText(taken, units), items: fixtureCountText(areas.takenOff ?? {}, s), rule: s.say('areas.measure.freeFloor.measures') }))
      if (areas.furniture !== undefined) lines.push(s.say('areas.free.furniture', { furniture: areaText(areas.furniture, units), withFurniture: areaText(areas.free + areas.furniture, units) }))
    }
    if (areas.floors.some((f) => f.massing)) lines.push(storeysText(storeys, s))
    lines.push(s.say('tool.areas.assumed', { why: readerWhy(areas.reader, s) }))
    if (areas.grossInternal !== null && areas.reader.gross.includes('grossInternal')) {
      lines.push(s.say('tool.areas.circulation', { area: num(areas.circulation.toFixed(2)), share: percent(areas.circulationShare, s), netToGross: percent(areas.netToGross, s), note: netToGrossNote(letting, s) }))
    }
    lines.push(...lettableLines(letting, units, several, s))
    if (written !== null) lines.push(AS_WRITTEN_RULE(s))
    const outsideArea = areas.floors.reduce((sum, f) => sum + f.outsideRooms, 0)
    if (outsideArea > 0) lines.push(s.say('tool.areas.outside', { area: areaText(outsideArea, units) }))
    // CNT-7 (C26): the outdoor spaces, listed apart from every total, by kind.
    if (areas.outdoor !== undefined) {
      const kinds = Object.entries(areas.outdoor.byKind).map(([kind, area]) => said('areas.outdoor.kind', { kind: said(`outdoor.kind.${kind}` as MessageKey), area: areaText(area ?? 0, units) }))
      lines.push(s.value(said('areas.outdoor', { area: areaText(areas.outdoor.area, units), kinds: joined(kinds, 'join.comma'), roofed: areaText(areas.outdoor.roofed, units), open: areaText(areas.outdoor.open, units), rule: s.text(areas.outdoor.rule.measures) })))
      // ARE-14: left out of every total, or counted by the rule the person stated: the answer says which.
      lines.push(...outdoorCountedLines(areas.outdoor, units, s))
    }
    for (const rule of areas.measures) {
      const gross = rule.measure === 'grossInternal' || rule.measure === 'grossExternal'
      if (!gross || areas.reader.gross.includes(rule.measure)) lines.push(`${measureName(rule.measure, s)}: ${s.text(rule.notTakenOff)} ${s.text(rule.cannotSay)}`)
    }
    // Any rule beyond the measures' (ARE-14: free floor is one of them now, said with its figure).
    const measureRules: readonly string[] = [...Object.values(AREA_RULES), MEASURES.headroom.measures, headroomMeasure(headroomHeights).measures, MEASURES.freeFloor.measures, MEASURES.conditioned.measures, MEASURES.underRoof.measures]
    lines.push(...[...areas.rules.filter((rule) => !measureRules.includes(rule)), ...areas.notes].map((line) => s.text(line)))
    lines.push(...takeoffPointer(survey.plan, floor, args['state'], s))
    return { text: lines.join('\n'), data }
  },
}

/** MSG-34: a measure's name in the speaker's language: its key when it has one, else as `MEASURES` names it. */
function measureName(measure: keyof typeof MEASURES, s: Speaker): string {
  return s.text(MEASURES[measure].name)
}

/** MSG-34: why the answer gives the gross measures it gives, as `planAreas` decided, in the speaker's language. */
function readerWhy(reader: ReturnType<typeof planAreas>['reader'], s: Speaker): string {
  const country = reader.country ?? ''
  if (reader.chosen === 'asked') return reader.gross.length > 1 ? s.say('tool.areas.why.both') : s.say('tool.areas.why.asked', { measure: measureName(reader.gross[0]!, s) })
  // ARE-116: both, the outside face first, where every building is quoted to it.
  if (reader.chosen === 'country' && reader.gross.length > 1) return s.say('areas.why.outsideFirst', { country })
  if (reader.chosen === 'country') return s.say(reader.gross[0] === 'grossInternal' ? 'tool.areas.why.inside' : 'tool.areas.why.outside', { country })
  return reader.country === null ? s.say('tool.areas.why.none') : s.say('tool.areas.why.unknown', { country })
}

/** MSG-34: the headroom measure's rule, with its heights (ARE-97: the call's when it gave them), in the speaker's language. */
function headroomRule(heights: readonly number[], asked: boolean, units: Display, s: Speaker): string {
  if (asked) return s.say('areas.measure.headroom.asked', { heights: heights.map((h) => lengthText(h, units)).join(', ') })
  return s.say('areas.measure.headroom.measures', { low: num(String(tolerance('headroomLow'))), full: num(String(tolerance('headroomFull'))) })
}

/** ARE-14: an area to the party walls, in the gross measures the reader asked for, after a flat's net. */
function toPartyWallsText(area: { readonly grossInternal: number; readonly grossExternal: number } | null, gross: readonly ('grossInternal' | 'grossExternal')[], units: Display, s: Speaker = ENGLISH_SPEAKER): string {
  if (area === null) return ''
  const parts = gross.map((m) => said(m === 'grossInternal' ? 'areas.toPartyWalls.grossInternal' : 'areas.toPartyWalls.grossExternal', { area: areaText(area[m], units) }))
  return s.value(said('areas.flat.toPartyWalls', { areas: joined(parts, 'join.comma') }))
}

/** CMD-96: a room's free floor, with the floor its fixtures and its furniture stand on, apart. */
function roomFreeText(r: RoomArea, units: Display, s: Speaker = ENGLISH_SPEAKER): string {
  if (r.free === undefined) return ''
  const free = areaText(r.free, units)
  if (r.furniture === undefined) return s.say('tool.areas.room.free', { free, taken: areaText(r.fixtures!, units) })
  const furniture = areaText(r.furniture, units)
  return r.fixtures === 0 ? s.say('tool.areas.room.free.furnitureOnly', { free, furniture }) : s.say('tool.areas.room.free.furniture', { free, taken: areaText(r.fixtures!, units), furniture })
}

/** CNT-27: the CSV's `counted` cell for a room of grid_areas: `inside`, or why it is in no total. */
function countedWord(room: RoomArea): string {
  const why = notCounted(room)
  if (why === null) return 'inside'
  return why === 'shaft' ? `with the ${room.use === 'lift' ? 'lift' : 'stair'} below` : why
}

/** CNT-27: why a room is in no count or total, in a few words, for grid_count and grid_schedule. */
const NOT_COUNTED_WORDS: Readonly<Record<NotCounted, readonly [string, string]>> = {
  zone: ['zone of a room, counted with the room', 'zones of a room, counted with the room'],
  outside: ['room named outside', 'rooms named outside'],
  outdoor: ['outdoor space', 'outdoor spaces'],
  void: ['void, with no floor', 'voids, with no floor'],
  shaft: ['stair or lift room counted once, with the lowest room of its shaft', 'stair or lift rooms counted once, with the lowest room of their shaft'],
}

/** ARE-14: a flat's area to the party walls, its free floor and its outdoor space, after its net. */
function flatExtras(flat: ReturnType<typeof planAreas>['flats'][number], gross: readonly ('grossInternal' | 'grossExternal')[], units: Display, s: Speaker = ENGLISH_SPEAKER): string {
  const free = flat.free === undefined ? '' : s.say('areas.flat.free', { area: areaText(flat.free, units) })
  const outdoor = flat.outdoor === undefined
    ? ''
    : flat.outdoor.weighted === null
      ? s.say('areas.flat.outdoor', { area: areaText(flat.outdoor.area, units) })
      : s.say('areas.flat.outdoorCounted', { area: areaText(flat.outdoor.area, units), counted: areaText(flat.outdoor.weighted, units), withIt: areaText(flat.net + flat.outdoor.weighted, units) })
  return `${toPartyWallsText(flat.toPartyWalls, gross, units, s)}${free}${outdoor}`
}

/** ARE-14: whether the outdoor space is left out of every total or counted by the rules stated, kind by kind. */
function outdoorCountedLines(outdoor: NonNullable<ReturnType<typeof planAreas>['outdoor']>, units: Display, s: Speaker = ENGLISH_SPEAKER): string[] {
  const kindSaid = (kind: string) => said(`outdoor.kind.${kind}` as MessageKey)
  if (outdoor.weighted === null) return [s.say('areas.outdoor.leftOut')]
  const share = (k: { share: number }) => num(String(Number((k.share * 100).toFixed(2))))
  const counted = outdoor.weighted.kinds.flatMap((k) => [
    s.value(said(k.measuredTo === 'outline' ? 'areas.outdoor.countedOutline' : 'areas.outdoor.counted', { kind: kindSaid(k.kind), share: share(k), rule: k.rule, area: areaText(k.counted, units) })),
    ...(k.into === 'net' ? [] : [s.say(k.into === 'gross' ? 'areas.outdoor.intoGross' : 'areas.outdoor.intoBoth', { kind: kindSaid(k.kind) })]),
  ])
  const left = Object.keys(outdoor.byKind).filter((kind) => !outdoor.weighted!.kinds.some((k) => k.kind === kind))
  const gross = outdoor.weighted.withGross
  return [
    ...counted,
    ...(left.length === 0 ? [] : [s.value(said('areas.outdoor.notCounted', { kinds: joined(left.map(kindSaid), 'join.comma') }))]),
    ...(outdoor.weighted.kinds.some((k) => k.into !== 'gross') ? [s.say('areas.outdoor.withNet', { area: areaText(outdoor.weighted.withNet, units) })] : []),
    ...(gross === null || gross.internal === null ? [] : [s.say('areas.outdoor.withGrossInternal', { area: areaText(gross.internal, units) })]),
    ...(gross === null || gross.external === null ? [] : [s.say('areas.outdoor.withGrossExternal', { area: areaText(gross.external, units) })]),
  ]
}

/** LVL-6: a stated roof's shape, pitch, area on its slope and rooflights, after its area on plan. */
function sloped(roof: { readonly shape: string | null; readonly pitch: number; readonly slopeArea: number; readonly rooflights: number }, units: Display): string {
  if (roof.shape === null) return ''
  const slope = roof.pitch > 0 ? `, pitched ${marked(roof.pitch.toFixed(1), units.decimal)}°, ${areaText(roof.slopeArea, units)} on its slope` : ''
  const lights = roof.rooflights === 0 ? '' : `, ${roof.rooflights === 1 ? 'one rooflight' : `${roof.rooflights} rooflights`}`
  return `, on plan; a ${roof.shape} roof${slope}${lights}`
}

/** LVL-6: floor by headroom band, as `at least 1.50 m 18.42 m², at least 2.20 m 12.28 m²`. */
function bandsText(bands: readonly HeadroomBand[], units: Display, s: Speaker = ENGLISH_SPEAKER): string {
  return bands.map((b) => s.say('tool.areas.band', { height: lengthText(b.height, units), area: areaText(b.area, units) })).join(', ')
}

// ---------------------------------------------------------------------------------------------
// grid_takeoff

/** ARE-13: a quantity as the bill writes it. */
function quantityText(quantity: number, unit: QuantityUnit, units: Display): string {
  if (unit === 'nr') return `${Math.round(quantity)} nr`
  // ARE-77: the excavation, in cubic metres whatever the display.
  if (unit === 'm3') return `${marked(quantity.toFixed(2), units.decimal)} m³`
  return unit === 'm2' ? areaText(quantity, units) : lengthText(quantity, units)
}

/** A sum of money, its thousands grouped; MSG-34: with the display's decimal mark (1.234,56 with a comma). */
const money = (amount: number, currency: string, decimal: 'point' | 'comma' = 'point'): string => {
  const shown = amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${decimal === 'comma' ? shown.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.')) : shown} ${currency}`
}

const UNIT_SHOWN: Readonly<Record<QuantityUnit, string>> = { m2: 'm²', m: 'm', nr: 'nr', m3: 'm³' }

/** ARE-13: the bill of quantities, priced from the person's rates or as a rate card. */
function estimateAnswer(estimate: Estimate, pricing: Pricing | null, units: Display, asCsv: boolean, change = false, currency: string | null = null): Answer {
  const rules = [...new Set(estimate.lines.map((line) => line.rule))]
  const data: Record<string, unknown> = {
    label: GENERAL_GUIDANCE_LABEL,
    lines: pricing?.lines ?? estimate.lines,
    notes: estimate.notes,
    rules,
    ...(pricing === null
      ? { rateCard: rateCard(estimate, currency) }
      : {
          cost: {
            file: pricing.file,
            label: pricing.label,
            currency: pricing.currency,
            total: pricing.total,
            complete: pricing.complete,
            missing: pricing.missing,
            wrongUnit: pricing.wrongUnit,
            unused: pricing.unused,
            wholeBuilding: pricing.wholeBuilding,
          },
          orders: pricing.orders,
          orderProblems: pricing.orderProblems,
        }),
  }
  if (asCsv) return { text: estimateCsv(estimate, pricing), data }
  const lines: string[] = [
    change
      ? `The plan's work as three lists, demolish, make good and new, from the drawing only. ${GENERAL_GUIDANCE_LABEL}.`
      : `Quantities for a first estimate, from the drawing only. ${GENERAL_GUIDANCE_LABEL}.`,
    pricing === null
      ? 'Rate card: no rates given, so no cost. Each line with its key and unit, ready to fill:'
      : `Priced from ${q(pricing.file)}${pricing.label ? ` (${q(pricing.label)})` : ''}, in ${q(pricing.currency)}: the person's rates, not a price list.`,
  ]
  const shown: readonly (EstimateLine & Partial<PricedLine>)[] = pricing?.lines ?? estimate.lines
  shown.forEach((line, i) => {
    // CNT-10: a change's lines under their list's name.
    const list = (line as { list?: string }).list
    if (list !== undefined && (shown[i - 1] as { list?: string } | undefined)?.list !== list) lines.push(`${list.charAt(0).toUpperCase()}${list.slice(1)}:`)
    let cost = ''
    if (pricing !== null) {
      if (line.state === 'priced' || line.state === 'alternative') {
        const waste = line.given!.waste === 0 ? '' : ` + ${marked(String(+(line.given!.waste * 100).toFixed(2)), units.decimal)}% waste`
        cost = `${waste} × ${money(line.rate!, pricing.currency, units.decimal)}/${UNIT_SHOWN[line.unit]} = ${money(line.amount!, pricing.currency, units.decimal)}${line.state === 'alternative' ? ', an alternative to the total' : ''}`
      } else if (line.state === 'wrong unit') {
        cost = `, not priced: the rate ${q(line.rateKey!)} is per ${line.given!.unit}`
      } else {
        cost = line.key === WHOLE_BUILDING_KEY ? '' : line.rateKey === null || line.rateKey === undefined ? ', no rate' : `, no rate: ${q(line.rateKey)} is not filled in`
      }
    }
    const assumed = line.assumed ? ', assumed' : ''
    lines.push(`  ${line.key}: ${line.what}, ${quantityText(line.quantity, line.unit, units)}${pricing === null ? `${assumed}; rate per ${line.unit}` : `${cost}${assumed}`}`)
    // Each line's rule follows it, once for a run of lines that share one (AC-14).
    if (shown[i + 1]?.rule !== line.rule) lines.push(`    Rule: ${line.rule}`)
  })
  if (pricing === null) {
    lines.push(
      `To price it, save the rate card as ${RATES_FILE} beside the plan, or pass the file as rates: {"currency": "${currency ?? '<three-letter code>'}", "label": "where the rates come from", "rates": {"<key>": {"rate": 40, "unit": "m2"}}}. `
        + 'A shorter key covers longer ones: "wall:exterior" prices every outside wall, "door" every door, "floor" every floor finish. '
        + `Units: ${RATE_UNITS.join(', ')}; a rate per ft2 or ft is turned into one per m² or m. The data's rateCard is the file, ready to fill.`,
    )
  } else {
    const gaps: string[] = []
    if (pricing.missing.length > 0) gaps.push(`${pricing.missing.length} ${pricing.missing.length === 1 ? 'line has' : 'lines have'} no rate (${pricing.missing.join(', ')})`)
    if (pricing.wrongUnit.length > 0) {
      gaps.push(`${pricing.wrongUnit.length} ${pricing.wrongUnit.length === 1 ? 'line has its rate' : 'lines have their rate'} in the wrong unit (${pricing.wrongUnit.map((w) => `${w.key}: ${q(w.rateKey)} is per ${w.rateUnit}, the line is in ${w.unit}`).join('; ')})`)
    }
    lines.push(`Total of the priced lines: ${money(pricing.total, pricing.currency, units.decimal)}.${gaps.length === 0 ? ' Every line is priced.' : ` Not the whole cost: ${gaps.join(', and ')}.`}`)
    if (pricing.wholeBuilding !== null) lines.push(`The whole building at the ${WHOLE_BUILDING_KEY} rate: ${money(pricing.wholeBuilding, pricing.currency, units.decimal)}, an alternative to the total, never added to it.`)
    if (pricing.unused.length > 0) lines.push(`Rates that price no line of this plan: ${pricing.unused.map(q).join(', ')}.`)
    if (pricing.orders.length > 0) {
      lines.push('Orders, from the rates file:')
      for (const order of pricing.orders) {
        // MSG-34: what an order needs, in the display's units.
        lines.push(`  ${q(order.name)}: ${order.packs} ${order.pack} (${quantityText(order.needed, order.unit, units)} needed)${order.assumed ? ', assumed: it rests on an assumed line' : ''}`)
        lines.push(`    Rule: ${order.rule}`)
      }
    }
    lines.push(...pricing.orderProblems)
  }
  lines.push(...estimate.notes)
  return { text: lines.join('\n'), data }
}

/** ARE-77: the take-off's earth: retaining walls by the height they hold, buried and ground-bearing slabs, the dig. */
function earthLines(earth: EarthTakeoff, units: Display): string[] {
  const volume = (v: number): ReturnType<typeof num> => num(marked(v.toFixed(2), units.decimal))
  return [
    english(said('takeoff.earth.heading')),
    ...earth.retaining.map((r) => english(said('takeoff.earth.retaining', { height: num(lengthText(r.retained, units, 'height')), area: num(areaText(r.area, units)), length: num(lengthText(r.length, units)), count: r.count, floors: r.floors.map(q).join(', ') }))),
    ...earth.buried.map((b) => english(said('takeoff.earth.buried', { floor: name(b.floorName), area: num(areaText(b.area, units)), cover: num(lengthText(b.cover, units, 'height')) }))),
    ...earth.bearing.filter((b) => !b.base).map((b) => english(said('takeoff.earth.bearing', { floor: name(b.floorName), area: num(areaText(b.area, units)) }))),
    ...earth.dig.map((d) => english(said('takeoff.earth.dig', { floor: name(d.floorName), area: num(areaText(d.area, units)), depth: num(lengthText(d.depth, units, 'height')), volume: volume(d.volume) }))),
    ...(earth.dig.length === 0 ? [] : [english(said('takeoff.earth.excavation', { volume: volume(earth.excavation) }))]),
  ]
}

/** ARE-77: the earth as rows of the take-off's spreadsheet, each assumed. */
function earthRows(earth: EarthTakeoff): (string | number | null)[][] {
  return [
    ...earth.retaining.map((r) => ['retaining wall', `holding ${r.retained.toFixed(2)} m (${r.count})`, null, null, null, r.area, r.length, null, 'assumed']),
    ...earth.buried.map((b) => ['buried slab', `over ${b.floorName}, under ${b.cover.toFixed(2)} m of soil`, b.area, null, null, null, null, null, 'assumed']),
    ...earth.bearing.filter((b) => !b.base).map((b) => ['ground-bearing slab', b.floorName, b.area, null, null, null, null, null, 'assumed']),
    ...earth.dig.map((d) => ['excavation', `under ${d.floorName}, ${d.depth.toFixed(2)} m deep: ${d.volume.toFixed(2)} m3`, d.area, null, null, null, null, null, 'assumed']),
  ]
}

/** CNT-69: the take-off's pools, tanks and pits, in a line: each one's water area, depth and volume, or dry. */
function hollowsLine(hollows: readonly HollowFigures[], units: Display): string {
  const parts = hollows.map((h) =>
    said(h.water > 0 ? 'takeoff.hollows.one' : 'takeoff.hollows.dry', {
      name: name(h.name),
      area: num(areaText(h.area, units)),
      water: num(lengthText(h.water, units)),
      volume: num(h.volume.toFixed(2)),
      depth: num(lengthText(h.depth, units)),
    })
  )
  return english(said('takeoff.hollows', { list: joined(parts, 'join.semicolon') }))
}

/** CNT-16: the take-off's columns, in a line, by shape and size. */
function columnsLine(runs: readonly ColumnRun[], units: Display): string {
  const parts = runs.map((run) =>
    said(run.depth === null ? 'takeoff.columns.round' : 'takeoff.columns.square', {
      count: run.count,
      width: num(lengthText(run.width, units)),
      depth: num(run.depth === null ? '' : lengthText(run.depth, units)),
      length: num(lengthText(run.length, units)),
      volume: num(run.volume.toFixed(2)),
    })
  )
  return english(said('takeoff.columns', { runs: joined(parts, 'join.semicolon') }))
}

/** LVL-45: a profiled ramp's stretches from its lower end, in one line under the ramp's own. */
function profileLine(profile: RampProfileFigures, lower: string, units: Display): string {
  const stretches = profile.stretches.map((s) => {
    const length = num(lengthText(s.length, units))
    if (s.oneIn === null) return said('takeoff.ramp.stretch.level', { length })
    return said(s.worked ? 'takeoff.ramp.stretch.worked' : 'takeoff.ramp.stretch', { length, slope: num(slopeText(s.slope)), oneIn: num(oneInText(s.oneIn)) })
  })
  return english(said('takeoff.ramp.profile', { lower: name(lower), stretches: joined(stretches, 'join.semicolon'), length: num(lengthText(profile.length, units)) }))
}

/** LVL-45: the output schema of a ramp's profile in the take-off, null when the plan states none. */
const RAMP_PROFILE = {
  type: ['object', 'null'],
  properties: {
    length: NUMBER,
    climbs: NUMBER,
    stretches: listSchema(objectSchema({ along: NUMBER, length: NUMBER, slope: NUMBER, oneIn: NULLABLE_NUMBER, rise: NUMBER, worked: BOOLEAN })),
  },
  required: ['length', 'climbs', 'stretches'],
}

/** CNT-19: the take-off's parking bays per floor, in a line, and one line per ramp with its levels and slope. */
function parkingLines(bays: readonly BayCount[], ramps: readonly RampFigures[], units: Display, names: ReadonlyMap<string, string>): string[] {
  return [
    ...(bays.length === 0 ? [] : [english(said('takeoff.bays', { floors: joined(bays.map((b) => (b.kinds === undefined
      ? said('takeoff.bays.floor', { count: b.count, floor: name(b.floorName) })
      : said('takeoff.bays.floor.kinds', { count: b.count, floor: name(b.floorName), kinds: joined(b.kinds.map((k) => said('bay.kind.count', { count: k.count, kind: said(`bay.kind.${k.kind}` as MessageKey) })), 'join.comma') }))), 'join.semicolon') }))]),
    // CMD-128: each floor's gross area per bay.
    ...(bays.some((b) => b.grossPerBay !== undefined) ? [english(said('takeoff.bays.area', { floors: joined(bays.flatMap((b) => (b.grossPerBay === undefined ? [] : [said('takeoff.bays.area.floor', { area: areaText(b.grossPerBay, units), floor: name(b.floorName) })])), 'join.semicolon') }))] : []),
    ...ramps.flatMap((r) => {
      const values = {
        ramp: name(r.name),
        lower: name(names.get(r.lower.floor) ?? r.lower.floor),
        lowerLevel: num(lengthText(r.lower.level, units)),
        upper: name(names.get(r.upper.floor) ?? r.upper.floor),
        upperLevel: num(lengthText(r.upper.level, units)),
        rise: num(lengthText(r.rise, units)),
        length: num(lengthText(r.length, units)),
        slope: num(slopeText(r.slope)),
        oneIn: num(oneInText(r.oneIn)),
      }
      const line = english(r.statedSlope === null ? said('takeoff.ramp', values) : said('takeoff.ramp.stated', { ...values, stated: num(slopeText(r.statedSlope)) }))
      const profile = r.profile === null ? [] : [profileLine(r.profile, names.get(r.lower.floor) ?? r.lower.floor, units)]
      if (r.edges === null) return [line, ...profile]
      const edges = english(said('takeoff.ramp.edges', { ramp: name(r.name), innerLength: num(lengthText(r.edges.inner.length, units)), innerSlope: num(slopeText(r.edges.inner.slope)), outerLength: num(lengthText(r.edges.outer.length, units)), outerSlope: num(slopeText(r.edges.outer.slope)) }))
      return [line, ...profile, edges]
    }).flat(),
  ]
}

/** CNT-15: one line per surface with each finish's quantity, a finish not stated last. MSG-34: in the speaker's language. */
function finishLines(totals: readonly { readonly surface: FinishSurface; readonly finish: string | null; readonly quantity: number; readonly rooms: readonly string[] }[], units: Display, s: Speaker = ENGLISH_SPEAKER): string[] {
  const amount = (surface: FinishSurface, quantity: number): string => (FINISH_UNITS[surface] === 'm' ? lengthText(quantity, units) : areaText(quantity, units))
  const rooms = (n: number): string => s.say(n === 1 ? 'tool.schedule.count.room.one' : 'tool.schedule.count.room', { count: n })
  return [
    s.say('tool.finishes.heading'),
    ...FINISH_SURFACES.flatMap((surface) => {
      const of = totals.filter((total) => total.surface === surface)
      return of.length === 0 ? [] : [`  ${s.say(`tool.finishes.total.${surface}`)}: ${of.map((total) => `${total.finish === null ? s.say('tool.schedule.notStated') : q(total.finish)} ${amount(surface, total.quantity)} (${rooms(total.rooms.length)})`).join('; ')}.`]
    }),
  ]
}

/** SHT-68: the take-off by wall in lines: each floor's segments by their tags, then the totals by kind and by named type. */
function wallTakeoffLines(t: WallTakeoff, survey: Survey, units: Display): string[] {
  const roomName = (id: string): string => survey.byId.get(id)?.facts.name || id
  const several = new Set(t.segments.map((row) => row.floor)).size > 1
  const lines: string[] = [english(said('takeoff.byWall.heading'))]
  t.segments.forEach((row, i) => {
    if (several && t.segments[i - 1]?.floor !== row.floor) lines.push(english(said('takeoff.byWall.floor', { floor: name(row.floorName) })))
    const faces = row.faces.map((face) => said('takeoff.byWall.face', {
      faces: face.rooms.length > 0 ? face.rooms.map((room) => q(roomName(room))).join(', ') : said(face.outside ? 'takeoff.byWall.outside' : 'takeoff.byWall.noRoom'),
      length: num(lengthText(face.length, units)),
      net: num(areaText(face.net, units)),
    }))
    const openings = row.openings.length === 0 ? '' : said('takeoff.byWall.openings', { list: joined(row.openings.map((o) => said('takeoff.byWall.opening', { mark: o.mark, area: num(areaText(o.area, units)) })), 'join.comma') })
    lines.push(english(said('takeoff.byWall.segment', {
      tag: row.tag ?? said('takeoff.byWall.noTag'),
      type: row.typeName === null ? row.kind : name(row.typeName),
      thickness: num(lengthText(row.thickness, units)),
      height: num(lengthText(row.height, units, 'height')),
      length: num(lengthText(row.length, units)),
      netLength: num(lengthText(row.netLength, units)),
      gross: num(areaText(row.gross, units)),
      openings,
      faces: joined(faces, 'join.semicolon'),
    })))
  })
  const total = (what: string | Said | ReturnType<typeof name>, sum: WallSegmentTotal): Said => said('takeoff.byWall.total', {
    what,
    length: num(lengthText(sum.length, units)),
    netLength: num(lengthText(sum.netLength, units)),
    count: sum.count,
    segments: sum.segments,
    faceGross: num(areaText(sum.faceGross, units)),
    faceNet: num(areaText(sum.faceNet, units)),
  })
  if (t.byKind.length > 0) lines.push(english(said('takeoff.byWall.kinds', { list: joined(t.byKind.map((k) => total(k.kind, k)), 'join.semicolon') })))
  if (t.byType.length > 0) lines.push(english(said('takeoff.byWall.types', { list: joined(t.byType.map((k) => total(name(k.name), k)), 'join.semicolon') })))
  return [...lines, ...t.rules]
}

/** SHT-68: the take-off by wall as a spreadsheet: a row a segment, then a row a kind and a row a named type. */
function wallTakeoffCsv(t: WallTakeoff): string {
  const totalRow = (row: string, what: string, sum: WallSegmentTotal): (string | number | null)[] => [row, null, null, null, what, null, null, null, sum.length, sum.netLength, sum.gross, sum.net, null, null, sum.faceNet, null, null, null, `${sum.count} / ${sum.segments}`]
  return csv(['row', 'floor', 'tag', 'wall', 'kind', 'type', 'thickness m', 'height m', 'length m', 'netLength m', 'gross m2', 'net m2', 'left rooms', 'left m', 'leftNet m2', 'right rooms', 'right m', 'rightNet m2', 'openings'], [
    ...t.segments.map((row) => ['segment', row.floor, row.tag, row.wall, row.kind, row.type, row.thickness, row.height, row.length, row.netLength, row.gross, row.net, row.faces[0].rooms.join(' ') || (row.faces[0].outside ? 'outside' : null), row.faces[0].length, row.faces[0].net, row.faces[1].rooms.join(' ') || (row.faces[1].outside ? 'outside' : null), row.faces[1].length, row.faces[1].net, row.openings.map((o) => o.mark).join(' ')]),
    ...t.byKind.map((k) => totalRow('kind', k.kind, k)),
    ...t.byType.map((k) => totalRow('type', k.type, k)),
  ])
}

/** SHT-68: the output schema of a total of the take-off by wall. */
const WALL_SEGMENT_TOTAL = {
  count: NUMBER,
  segments: { type: 'number', description: say('en', 'tool.takeoff.field.segmentCount') },
  length: NUMBER,
  netLength: NUMBER,
  gross: { type: 'number', description: say('en', 'tool.takeoff.field.wallGross') },
  net: { type: 'number', description: say('en', 'tool.takeoff.field.wallNet') },
  faceGross: NUMBER,
  faceNet: NUMBER,
}

function takeoffBaseline(project: ReturnType<typeof projectOf>, file: string, since: string): LoadedPlan {
  try {
    if (MARKER_NAME.test(since)) {
      try {
        return loadPlanText(project, file, namedVersion(project, file, since).text, file)
      } catch (error) {
        if (!(error instanceof VersionRefused) || (!/\.json$/i.test(since) && !project.exists(since))) throw error
      }
    }
    return loadPlan(project, since)
  } catch (error) {
    if (error instanceof MarkerRefused || error instanceof GitUnread) throw new ToolRefusal(error.message)
    throw asRefusal(error)
  }
}

const takeoffTool: GridTool = {
  name: 'grid_takeoff',
  title: 'Quantities for pricing',
  hint: 'read',
  description:
    'Use this when a builder or the person asks for quantities to price work, or how many parking bays or columns there are: wall metres by kind, plaster or paint area per room less openings, ceiling, skirting, free wall (wall face clear of openings), slab and roof areas, or these as a spreadsheet. '
    + 'With for=estimate, or when the person asks what the plan will cost, how much flooring, paint or plasterboard it takes, or for a bill of quantities, it gives the figures a first estimate needs instead: floor finishes and wall faces by room use, ceilings, skirting, reveals, walls by kind and thickness, the outside face, doors and windows by size, the slab, upper floors and the roof (assumed: the plan holds none), and the gross internal area, each line with a key, its rule and an assumed mark. '
    + 'With for=change, for a refurbishment whose plan marks parts existing, demolished or new, it gives the work as three lists instead: demolish (walls by kind and thickness, doors and windows), make good (floor where walls stood, wall faces where they met, openings filled in, reveals of new openings in old walls) and new (walls, doors and windows, the new rooms\' floors), so taking a wall out is work to price, never a saving. '
    + say('en', 'tool.estimateChange.takeoffTool') + ' '
    + `A cost comes only from the person's own rates file (rates, or ${RATES_FILE} beside the plan), which must name its currency; with none, the answer is a rate card to fill in and holds no money. Lines with no rate and rates in the wrong unit are listed apart. Grid has no prices. `
    + 'Every figure is worked out from the plan\'s walls and openings by a rule stated in the answer. '
    + 'It also gives each floor\'s slab and the roof over every part with nothing above, worked out from the outlines and marked assumed. '
    + 'On a plan that names wall types or room finishes (types and finishes in the plan), it also gives the walls of each named type (length and face, with its material) and each finish\'s quantity (floor, walls and ceiling by area, skirting by length), a zone\'s finish taking its part of its room, and each band (a splashback behind a kitchen run, tiles to a height) and wall face finished apart (grid_set_finishes) with its own area, taken off its room\'s walls finish; a room with no skirting has none. The estimate then prices them by type and by finish. '
    + 'With for=panels and a module (the panel width), for a timber-frame or panelised kit, it splits every solid straight wall run at its corners by the corner rule (corner=long, short or centre) into whole panels and one cut panel, each marked with its width, height and openings, names the runs off the module, and with format=csv gives the panel schedule. '
    + 'On a plan with parking bays or ramps (bays and ramps in the plan), it also counts the bays on each floor, with their numbers, and gives each ramp\'s two levels in metres, its rise, its length and its slope in percent, as numbers. '
    + say('en', 'tool.takeoffPointer.takeoffTool') + ' '
    + say('en', 'tool.takeoff.byWallTool') + ' '
    + 'Do not use for floor areas alone (grid_areas) or a list of doors and windows (grid_schedule). Figures are in the units argument, else the plan\'s display (how its person reads lengths), else metres.',
  args: {
    plan: PLAN_ARG,
    floor: FLOOR_ARG,
    since: { type: 'string', maxLength: PATH_MAX, description: say('en', 'tool.estimateChange.sinceArg'), examples: ['start', 'options/earlier.json'] },
    plans: { type: 'array', items: { maxLength: PATH_MAX }, minItems: 2, maxItems: 2, description: say('en', 'tool.estimateChange.plansArg'), examples: [['earlier.json', 'plan.json']] },
    rooms: { type: 'array', description: 'Only these rooms, by id. Every room when left out. Not with for=estimate.', examples: [['kitchen', 'bath']], items: { id: true }, minItems: 1, maxItems: 200 },
    margin: { type: 'number', length: true, minimum: 0, maximum: 5, description: 'Metres to keep clear at each opening and each corner when measuring a room\'s free wall (its wall faces with no door, window or opening). 0 when left out. Only in the take-off by room.', examples: [0.3] },
    for: { type: 'string', enum: ['estimate', 'change', 'panels'], description: 'estimate for the bill of quantities of a first estimate; change for a plan with existing, demolished and new parts, its work as three lists (demolish, make good, new). Each priced from the person\'s rates or as a rate card. panels for the wall panels of a kit at a module. The take-off by room when left out.', examples: ['estimate', 'change', 'panels'] },
    module: { type: 'number', length: true, minimum: 0.1, maximum: 20, description: 'The panel width of a kit, in metres, with for=panels: every wall run is laid in whole panels of it and one cut panel.', examples: [1.2] },
    corner: { type: 'string', enum: PANEL_CORNERS, description: 'With for=panels, how a run is measured at a corner: long (the default) runs the longer wall on to the other\'s far face, short the shorter, centre every run to the crossing of the centre lines.', examples: ['long', 'centre'] },
    rates: {
      type: 'string',
      maxLength: PATH_MAX,
      description: `The person's rates file, as a path inside the project folder: JSON with a currency and a rate per line key. ${RATES_FILE} beside the plan when left out, if there is one. Only with for=estimate or for=change.`,
      examples: [RATES_FILE, 'costs/rates-2027.json'],
    },
    units: UNITS_ARG,
    decimal: DECIMAL_ARG,
    format: FORMAT_ARG,
    data: DATA_ARG,
    // SHT-68: the take-off by wall segment.
    by: { type: 'string', enum: ['room', 'wall'], description: say('en', 'takeoff.byWall.byArg'), examples: ['wall'] },
  },
  outputSchema: objectSchema({
    walls: listSchema(objectSchema({ kind: STRING, count: NUMBER, gross: NUMBER, net: NUMBER })),
    // SHT-68: with by=wall, every wall segment by its tag, and the totals by kind and by named type.
    segments: listSchema(objectSchema({
      tag: NULLABLE_STRING,
      wall: STRING,
      floor: STRING,
      floorName: STRING,
      kind: STRING,
      type: { type: ['string', 'null'], description: say('en', 'tool.takeoff.field.wallType') },
      typeName: { type: ['string', 'null'], description: say('en', 'tool.takeoff.field.wallTypeName') },
      thickness: NUMBER,
      height: NUMBER,
      length: NUMBER,
      netLength: NUMBER,
      gross: { type: 'number', description: say('en', 'tool.takeoff.field.wallGross') },
      net: { type: 'number', description: say('en', 'tool.takeoff.field.wallNet') },
      faces: { ...listSchema(objectSchema({
        side: STRING,
        outside: { type: 'boolean', description: say('en', 'tool.takeoff.field.faceOutside') },
        rooms: { ...listSchema(STRING), description: say('en', 'tool.takeoff.field.faceRooms') },
        length: NUMBER,
        gross: { type: 'number', description: say('en', 'tool.takeoff.field.wallGross') },
        net: { type: 'number', description: say('en', 'tool.takeoff.field.wallNet') },
      })), description: say('en', 'tool.takeoff.field.faces') },
      openings: { ...listSchema(objectSchema({
        mark: { type: 'string', description: say('en', 'tool.takeoff.field.openingMark') },
        opening: { type: 'string', description: say('en', 'tool.takeoff.field.openingId') },
        type: { type: 'string', description: say('en', 'tool.takeoff.field.openingType') },
        width: NUMBER,
        height: NUMBER,
        area: NUMBER,
      })), description: say('en', 'tool.takeoff.field.segmentOpenings') },
    })),
    byKind: { ...listSchema(objectSchema({ kind: STRING, ...WALL_SEGMENT_TOTAL })), description: say('en', 'tool.takeoff.field.byKind') },
    byType: { ...listSchema(objectSchema({ type: { type: 'string', description: say('en', 'tool.takeoff.field.wallType') }, name: STRING, ...WALL_SEGMENT_TOTAL })), description: say('en', 'tool.takeoff.field.byType') },
    // CNT-16: the columns by shape and size, on a plan that states any.
    columns: listSchema(objectSchema({ shape: STRING, width: NUMBER, depth: NULLABLE_NUMBER, count: NUMBER, length: NUMBER, volume: NUMBER })),
    // CNT-69: the pools, tanks and pits set into the floors, on a plan that states any.
    hollows: listSchema(objectSchema({ id: STRING, kind: STRING, name: STRING, floor: STRING, room: NULLABLE_STRING, area: NUMBER, perimeter: NUMBER, depth: NUMBER, water: { type: 'number', description: 'The depth of water over its bottom, 0 when dry. In metres.' }, coping: NUMBER, volume: NUMBER, lining: NUMBER })),
    // CNT-19: the parking bays per floor and the ramps, on a plan that states any.
    bays: listSchema(objectSchema({ floor: STRING, floorName: STRING, count: NUMBER, numbers: listSchema(STRING), unnumbered: NUMBER, kinds: listSchema(objectSchema({ kind: STRING, count: NUMBER })), grossPerBay: NUMBER })),
    ramps: listSchema(objectSchema({ id: STRING, name: STRING, from: STRING, to: STRING, lower: objectSchema({ floor: STRING, level: NUMBER }), upper: objectSchema({ floor: STRING, level: NUMBER }), width: NUMBER, rise: NUMBER, length: NUMBER, slope: NUMBER, oneIn: NUMBER, statedSlope: NULLABLE_NUMBER, edges: { ...objectSchema({ inner: objectSchema({ length: NUMBER, slope: NUMBER }), outer: objectSchema({ length: NUMBER, slope: NUMBER }) }), type: ['object', 'null'] }, profile: RAMP_PROFILE })),
    // CNT-15, on a plan that names wall types or finishes: the walls of each named type, and each finish's total.
    wallTypes: listSchema(objectSchema({ type: STRING, name: STRING, kind: NULLABLE_STRING, material: NULLABLE_STRING, glazed: BOOLEAN, count: NUMBER, gross: NUMBER, net: NUMBER, face: NUMBER, gable: NUMBER })),
    finishes: listSchema(objectSchema({ surface: STRING, finish: NULLABLE_STRING, unit: STRING, quantity: NUMBER, rooms: listSchema(STRING) })),
    // CNT-51: each band and wall face finished apart, on a plan that states any.
    bands: listSchema(objectSchema({ room: STRING, roomName: STRING, finish: STRING, wall: NULLABLE_STRING, behind: NULLABLE_STRING, from: NUMBER, to: NUMBER, length: NUMBER, area: NUMBER })),
    faces: listSchema(objectSchema({ room: STRING, roomName: STRING, wall: STRING, finish: STRING, area: NUMBER })),
    // SHT-65 (C35): each build-up the plan states, over the parts that take it, on a plan that states any.
    buildUps: listSchema(objectSchema({ buildUp: STRING, name: STRING, total: NUMBER, walls: listSchema(STRING), slabFloors: listSchema(STRING), roofFloors: listSchema(STRING), area: NUMBER, layers: listSchema(objectSchema({ material: STRING, kind: STRING, thickness: NUMBER, volume: NUMBER })) })),
    rooms: listSchema(withOptional(objectSchema({ id: STRING, name: STRING, floor: STRING, floorArea: NUMBER, ceiling: NUMBER, perimeter: NUMBER, skirting: NUMBER, freeWall: NUMBER, wallFace: NUMBER, openingsOff: NUMBER, height: NULLABLE_NUMBER, ceilingHeight: NULLABLE_NUMBER, lowered: listSchema(objectSchema({ name: STRING, height: NUMBER, area: NUMBER })), void: BOOLEAN, guard: NUMBER }), ['void', 'guard'])),
    totals: withOptional(objectSchema({ floorArea: NUMBER, ceiling: NUMBER, skirting: NUMBER, wallFace: NUMBER, guard: NUMBER }), ['guard']),
    envelope: objectSchema({
      floors: listSchema(objectSchema({
        floor: STRING,
        floorName: STRING,
        outline: NULLABLE_NUMBER,
        slab: { type: ['object', 'null'] },
        roof: { type: ['object', 'null'] },
        state: STRING,
        assumed: listSchema(STRING),
        why: NULLABLE_STRING,
      })),
      slabs: NULLABLE_NUMBER,
      roof: NULLABLE_NUMBER,
      state: STRING,
    }),
    rules: listSchema(STRING),
    ...ESTIMATE_CHANGE_PROPERTIES,
    label: STRING,
    lines: { anyOf: [
      ESTIMATE_CHANGE_PROPERTIES.lines,
      listSchema(objectSchema({ key: STRING, what: STRING, quantity: NUMBER, unit: STRING, rule: STRING, assumed: BOOLEAN, list: STRING }, ['key', 'what', 'quantity', 'unit', 'rule', 'assumed'])),
    ] },
    notes: { anyOf: [ESTIMATE_CHANGE_PROPERTIES.notes, listSchema(STRING)] },
    cost: { anyOf: [
      ESTIMATE_CHANGE_PROPERTIES.cost,
      objectSchema({ file: STRING, label: NULLABLE_STRING, currency: STRING, total: NUMBER, complete: BOOLEAN, missing: listSchema(STRING), wrongUnit: { type: 'array' }, unused: listSchema(STRING), wholeBuilding: NULLABLE_NUMBER }),
    ] },
    orders: { type: 'array' },
    orderProblems: listSchema(STRING),
    // ARE-124: the wall panels at a module, with for=panels.
    panels: objectSchema({ module: NUMBER, corner: STRING, runs: { type: 'array' }, panels: { type: 'array' }, sizes: { type: 'array' }, totals: { type: 'object' }, offModule: listSchema(STRING), leftOut: { type: 'array' }, rule: STRING }),
  }, ['rules']),
  run(args, context) {
    const since = args['since'] as string | undefined
    const plans = args['plans'] as [string, string] | undefined
    if ((since !== undefined && args['for'] !== 'estimate') || (plans !== undefined && args['for'] !== 'change')) {
      throw new ToolRefusal(english(said('tool.estimateChange.needsMode')))
    }
    if (plans !== undefined && args['plan'] !== undefined) throw new ToolRefusal(english(said('tool.estimateChange.needsPairOnly')))
    // SHT-68: the take-off by wall segment stands apart from the estimate, the change and the panels.
    if (args['by'] === 'wall' && (args['for'] !== undefined || args['rooms'] !== undefined || args['margin'] !== undefined)) throw new ToolRefusal(english(said('takeoff.byWall.refused')))
    // ARE-124: the wall panels of a kit at a module.
    if (args['for'] !== 'panels' && (args['module'] !== undefined || args['corner'] !== undefined)) throw new ToolRefusal(english(said('takeoff.panels.needsPanels')))
    if (args['for'] === 'panels') {
      if (args['rooms'] !== undefined || args['margin'] !== undefined || args['rates'] !== undefined) throw new ToolRefusal(english(said('takeoff.panels.noRooms')))
      if (args['module'] === undefined) throw new ToolRefusal(english(said('takeoff.panels.needsModule')))
      const { survey, floor } = load(context, args['plan'], args['floor'])
      const panels = planPanels(survey, args['module'] as number, (args['corner'] as PanelCorner | undefined) ?? 'long', floor === undefined ? undefined : [floor])
      const data = { panels, rules: [panels.rule] }
      if (args['format'] === 'csv') return { text: panelCsv(panels), data }
      return { text: panelLines(panels, displayFor(args['units'], args['decimal'], survey.plan, toolLanguage(context, survey.plan)), false).join('\n'), data }
    }
    if (args['for'] === 'estimate' || args['for'] === 'change') {
      const change = args['for'] === 'change'
      if (args['rooms'] !== undefined) throw new ToolRefusal(`for=${change ? 'change' : 'estimate'} takes no rooms: its walls, outside face, slab and roof belong to no one room. Pass floor for one floor.`)
      const { project, file, loaded } = readPlan(context, plans?.[1] ?? args['plan'])
      const rates = ratesForTool(project, file, args['rates'])
      const units = displayFor(args['units'], args['decimal'], loaded.plan, toolLanguage(context, loaded.plan))
      const asCsv = args['format'] === 'csv'
      const answer = (estimate: Estimate): Answer => estimateAnswer(estimate, rates === null ? null : priceEstimate(estimate, rates), units, asCsv, change, placeOf(loaded.plan).currency)
      if (change) {
        return import('../quantities/change').then(({ planChange, planForChange }) => {
          let work = loaded.plan
          if (plans !== undefined) {
            try {
              work = planForChange(loadPlan(project, plans[0]).plan, work)
            } catch (error) {
              if (error instanceof EditRefused) throw new ToolRefusal(error.message, { cause: error })
              throw asRefusal(error)
            }
          }
          const floor = floorArg(work, args['floor'])
          return answer(planChange(work, floor === undefined ? {} : { floors: [floor] }))
        })
      }
      const survey = surveyPlan(loaded.plan)
      const floor = floorArg(loaded.plan, args['floor'])
      if (since !== undefined) {
        const before = takeoffBaseline(project, file, since)
        return estimateChangeAnswer(surveyPlan(before.plan), survey, since, file, rates, units, floor, asCsv)
      }
      return answer(planEstimate(survey, floor === undefined ? {} : { floors: [floor] }))
    }
    if (args['margin'] !== undefined && args['for'] !== undefined) throw new ToolRefusal('margin goes with the take-off by room: for=estimate and for=change hold no free wall.')
    if (args['rates'] !== undefined) throw new ToolRefusal('rates goes with for=estimate or for=change: the take-off by room holds no cost.')
    const { survey, floor } = load(context, args['plan'], args['floor'])
    // SHT-68: every wall segment by the tag the plans give it.
    if (args['by'] === 'wall') {
      const byWall = wallTakeoff(survey, floor === undefined ? undefined : [floor])
      const data = { segments: byWall.segments, byKind: byWall.byKind, byType: byWall.byType, rules: byWall.rules }
      if (args['format'] === 'csv') return { text: wallTakeoffCsv(byWall), data }
      return { text: wallTakeoffLines(byWall, survey, displayFor(args['units'], args['decimal'], survey.plan, toolLanguage(context, survey.plan))).join('\n'), data }
    }
    const rooms = args['rooms'] as string[] | undefined
    for (const id of rooms ?? []) roomArg(survey.plan, id, 'rooms item')
    // MSG-34: the decimal mark of the call's language, else the plan's, on every figure.
    const units = displayFor(args['units'], args['decimal'], survey.plan, toolLanguage(context, survey.plan))
    const t = planTakeoff(survey, floor === undefined ? undefined : [floor], rooms, args['margin'] as number | undefined)
    // CNT-15 (C24): the named wall types' walls and the finishes, on a plan that names any.
    const wallTypes = planHasTypes(survey.plan) ? wallTypeRuns(survey, floor === undefined ? undefined : [floor]) : []
    const finished = rooms === undefined && planHasFinishes(survey.plan) ? planFinishes(survey, floor === undefined ? undefined : [floor]) : null
    // SHT-65 (C35): the build-ups the plan states, each over the parts that take it.
    const buildUps = rooms === undefined ? buildUpRuns(survey, t.envelope, floor === undefined ? undefined : [floor]) : []
    const finishes = finished === null ? null : finished.totals
    // CNT-51: each band and finished wall face, measured on its own, room by room.
    const bands = (finished?.rows ?? []).flatMap((r) => r.bands.map((b) => ({ room: r.id, roomName: r.name, ...b })))
    const faces = (finished?.rows ?? []).flatMap((r) => r.faces.map((f) => ({ room: r.id, roomName: r.name, ...f })))
    const data = {
      walls: t.walls,
      ...(t.columns === undefined ? {} : { columns: t.columns }),
      ...(t.hollows === undefined ? {} : { hollows: t.hollows }),
      ...(t.bays === undefined ? {} : { bays: t.bays }),
      ...(t.ramps === undefined ? {} : { ramps: t.ramps }),
      ...(wallTypes.length === 0 ? {} : { wallTypes }),
      ...(finishes === null ? {} : { finishes }),
      ...(bands.length === 0 ? {} : { bands }),
      ...(faces.length === 0 ? {} : { faces }),
      rooms: t.rooms,
      totals: t.totals,
      envelope: t.envelope,
      ...(t.earth === undefined ? {} : { earth: t.earth }),
      ...(buildUps.length === 0 ? {} : { buildUps }),
      rules: [...t.rules, ...(wallTypes.length === 0 ? [] : [WALL_TYPE_RULE]), ...(finishes === null ? [] : [FINISH_RULE]), ...(buildUps.length === 0 ? [] : [buildUpRule()])],
    }
    const several = survey.facts.floors.length > 1
    if (args['format'] === 'csv') {
      const rows = [
        ...t.walls.map((w) => ['wall', `${w.kind} walls (${w.count})`, null, null, null, null, w.gross, w.net, null]),
        // CNT-16: the columns, their metres as the length.
        ...(t.columns ?? []).map((c) => ['column', `${c.shape} ${c.depth === null ? c.width : `${c.width} x ${c.depth}`} (${c.count})`, null, null, null, null, c.length, null, null]),
        // CNT-69: each pool, tank or pit: its water's area, its edge's length, its volume in the what.
        ...(t.hollows ?? []).map((h) => ['hollow', `${h.name} (${h.volume.toFixed(2)} m3)`, h.area, null, null, null, h.perimeter, null, null]),
        // CNT-19: the bays per floor, their count in the what; each ramp, its length and its slope in the what.
        ...(t.bays ?? []).map((b) => ['bays', `parking bays, ${b.floorName} (${b.count})`, null, null, null, null, null, null, null]),
        ...(t.ramps ?? []).map((r) => ['ramp', `${r.name}: ${r.lower.floor} to ${r.upper.floor}, ${slopeText(r.slope)} %`, null, null, null, null, r.length, null, null]),
        ...t.rooms.map((r) => ['room', r.name, r.floorArea, r.ceiling, r.skirting, r.wallFace, r.perimeter, null, null]),
        ...t.rooms.flatMap((r) => r.guard === undefined ? [] : [['guard', r.name, null, null, null, null, r.guard, null, null]]),
        ['total', 'all rooms', t.totals.floorArea, t.totals.ceiling, t.totals.skirting, t.totals.wallFace, null, null, null],
        // LVL-4: worked out from the outlines, never stated by the plan (AC-6).
        ...t.envelope.floors.flatMap((f) => [
          ...(f.slab ? [['slab', `${f.slab.kind === 'base' ? 'lowest floor slab' : 'floor slab'}, ${f.floorName}`, f.slab.area, null, null, null, null, null, 'assumed']] : []),
          ...(f.roof ? [['roof', `roof over ${f.floorName}, where nothing is above`, f.roof.area, null, null, null, null, null, 'assumed']] : []),
        ]),
        ...(t.envelope.roof === null ? [] : [['total', 'roof, all floors', t.envelope.roof, null, null, null, null, null, 'assumed']]),
        // ARE-77: the earth: retaining walls (outer face below the ground in the wall face column), buried and ground-bearing slabs, the dig (m³ in the what).
        ...(t.earth === undefined ? [] : earthRows(t.earth)),
        // CNT-15: the named wall types (gross and net length, face in the wall face column) and the finishes.
        ...wallTypes.map((w) => ['wall type', `${w.name} (${w.count})`, null, null, null, w.face, w.gross, w.net, null]),
        ...(finishes ?? []).map((f) => ['finish', `${f.surface}: ${f.finish ?? 'not stated'}`, f.surface === 'floor' ? f.quantity : null, f.surface === 'ceiling' ? f.quantity : null, f.surface === 'skirting' ? f.quantity : null, f.surface === 'walls' ? f.quantity : null, null, null, null]),
        // CNT-51: each band and finished face, its area in the wall face column and a band's length.
        ...bands.map((b) => ['band', `${b.roomName}: ${b.finish}, ${b.from.toFixed(2)} to ${b.to.toFixed(2)} m${b.behind === null ? '' : ` behind ${b.behind}`}${b.wall === null ? '' : ` on ${b.wall}`}`, null, null, null, b.area, b.length, null, null]),
        ...faces.map((f) => ['face', `${f.roomName}: ${f.finish} on ${f.wall}`, null, null, null, f.area, null, null, null]),
        ...buildUpRows(buildUps),
      ]
      return { text: csv(['row', 'what', 'floor m2', 'ceiling m2', 'skirting m', 'wall face m2', 'length or perimeter m', 'net length m', 'state'], rows), data }
    }
    const envelopeLines = t.envelope.floors.flatMap((f) => {
      const on = several ? ` (${q(f.floorName)})` : ''
      if (f.slab === null && f.roof === null) return [`  ${q(f.floorName)}: no slab or roof: ${f.why ?? 'none'}.`]
      const openings = f.slab === null || f.slab.openings.length === 0 ? '' : `, open over ${f.slab.openings.map((o) => `${o.kind === 'void' ? 'a void' : o.kind === 'lift' ? 'a lift shaft' : o.kind === 'ramp' ? 'a ramp' : o.kind === 'hollow' ? english(said('takeoff.slab.hollow')) : 'a stair'} (${areaText(o.area, units)})`).join(', ')}`
      return [
        ...(f.slab ? [`  ${f.slab.kind === 'base' ? 'Lowest floor slab' : 'Floor slab'}${on}: ${areaText(f.slab.area, units)}${openings}; assumed.`] : []),
        ...(f.roof ? [`  Roof over${on || ' the floor'}, where nothing is above: ${areaText(f.roof.area, units)}${f.roof.parapet === null ? '' : `, parapet ${lengthText(f.roof.parapet, units)} high`}${sloped(f.roof, units)}; assumed.`] : []),
      ]
    })
    const assumed = [...new Set(t.envelope.floors.flatMap((f) => f.assumed))].map((line) => marked(line, units.decimal))
    // MSG-44: the skirting by the plan's place's word for it (a baseboard in the United States).
    const skirtingWord = placeOf(survey.plan).words.skirting
    const lines = [
      `Walls: ${t.walls.map((w) => `${w.kind} ${lengthText(w.gross, units)} (${w.count} wall${w.count === 1 ? '' : 's'}; ${lengthText(w.net, units)} less openings)`).join('; ')}.`,
      ...(t.columns === undefined ? [] : [columnsLine(t.columns, units)]),
      ...(t.hollows === undefined ? [] : [hollowsLine(t.hollows, units)]),
      ...(t.bays === undefined && t.ramps === undefined ? [] : parkingLines(t.bays ?? [], t.ramps ?? [], units, new Map(planFloors(survey.plan).map((f) => [f.id, f.name ?? f.id])))),
      `By room: floor and ceiling, ${skirtingWord}, wall face to plaster.`,
      ...t.rooms.map((r) => `  ${q(r.name)}: floor ${areaText(r.floorArea, units)}, ceiling ${areaText(r.ceiling, units)}, ${skirtingWord} ${lengthText(r.skirting, units)}, free wall ${lengthText(r.freeWall, units)}, wall face ${areaText(r.wallFace, units)} (${areaText(r.openingsOff, units)} of openings off, walls ${r.height === null ? 'none' : lengthText(r.height, units)} high)${r.earthFace === undefined ? '' : english(said('takeoff.room.earthFace', { face: num(areaText(r.earthFace, units)) }))}${r.void === true ? `; a void: no floor, ceiling or skirting, guard ${lengthText(r.guard ?? 0, units)} along its open edge` : ''}`),
      `Totals: floor ${areaText(t.totals.floorArea, units)}, ceiling ${areaText(t.totals.ceiling, units)}, ${skirtingWord} ${lengthText(t.totals.skirting, units)}, wall face ${areaText(t.totals.wallFace, units)}${t.totals.guard === undefined ? '' : `, guard ${lengthText(t.totals.guard, units)} round voids`}.`,
      'Slabs and roof, worked out from the outlines (assumed: the plan states no slab or roof):',
      ...envelopeLines,
      ...(t.envelope.roof === null ? [] : [`Roof in all: ${areaText(t.envelope.roof, units)}, assumed.`]),
      ...(assumed.length === 0 ? [] : [`Assumed: ${assumed.join('; ')}.`]),
      ...(t.earth === undefined ? [] : earthLines(t.earth, units)),
      ...(wallTypes.length === 0
        ? []
        : [`Walls by type: ${wallTypes.map((w) => `${q(w.name)} ${lengthText(w.gross, units)} (${w.count} wall${w.count === 1 ? '' : 's'}; face ${areaText(w.face, units)}${w.gable > 0 ? `, of it ${areaText(w.gable, units)} gable` : ''}${w.material === null ? ', material not stated' : `, ${w.material}`}${w.glazed ? ', glazed' : ''})`).join('; ')}.`]),
      ...(finishes === null ? [] : finishLines(finishes, units)),
      ...buildUpLines(buildUps, units),
      ...(bands.length === 0 && faces.length === 0
        ? []
        : [
            'Bands and wall faces finished apart, each taken off its room\'s walls finish:',
            ...bands.map((b) => `  ${q(b.roomName)}: ${q(b.finish)} ${b.behind !== null ? `behind ${q(b.behind)}` : b.wall !== null ? `on wall ${q(b.wall)}` : 'all round'}, ${lengthText(b.from, units, 'height')} to ${lengthText(b.to, units, 'height')}, ${lengthText(b.length, units)} long: ${areaText(b.area, units)}`),
            ...faces.map((f) => `  ${q(f.roomName)}: face of wall ${q(f.wall)} ${q(f.finish)}: ${areaText(f.area, units)}`),
          ]),
      ...Object.values(TAKEOFF_RULES),
      ...(wallTypes.length === 0 ? [] : [WALL_TYPE_RULE]),
      ...(finishes === null ? [] : [FINISH_RULE]),
      ...(t.columns === undefined ? [] : [columnRule()]),
      ...(t.hollows === undefined ? [] : [hollowRule()]),
      ...(t.bays === undefined && t.ramps === undefined ? [] : [parkingRule()]),
      ...(t.earth === undefined ? [] : [earthRule()]),
      ...(buildUps.length === 0 ? [] : [buildUpRule()]),
      'For a first estimate (finishes, reveals, walls by thickness, doors and windows by size, slab, roof) and a cost from the person\'s rates, ask with for=estimate.',
    ]
    return { text: lines.join('\n'), data }
  },
}

// ---------------------------------------------------------------------------------------------
// grid_schedule

/** What grid_schedule's `of` names. */
type ScheduleOf = 'rooms' | 'openings' | 'flats' | 'mix' | 'doors' | 'windows' | 'finishes'

/** MSG-34: a door's or window's kind in words, in the speaker's language (`kindWords` in English). */
function kindIn(s: Speaker, type: 'door' | 'window' | 'opening', kind: OpeningKind | null): string {
  if (s.language === 'en') return type === 'opening' ? type : kindWords(type, kind)
  const word = s.say(`tool.schedule.type.${type}`)
  if (type === 'opening' || kind === null) return word
  return s.say(`tool.schedule.kinded.${type}`, { kind: s.say(kind === 'single' && type === 'door' ? 'tool.schedule.kind.singleLeaf' : `tool.schedule.kind.${kind}`) })
}

/** ARE-12: the room schedule or the opening schedule, from one set of rows, as text or CSV. MSG-34: in the speaker's language. */
function listSchedule(survey: Survey, stated: FloorPlan, of: ScheduleOf, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker = ENGLISH_SPEAKER, frontage = false, across?: { readonly field: string; readonly doors: ReadonlyMap<string, DoorAcross> }): Answer {
  const floors = floor === undefined ? undefined : [floor]
  const several = survey.facts.floors.length > 1
  const wordOfUse = (use: string): string => (s.language === 'en' ? use : labelOfUse(s.language, use as RoomUse))
  if (of === 'finishes') {
    // CNT-15 (C24): the finishes room by room, a zone with its own after its room, and each finish's total.
    const f = planFinishes(survey, floors)
    const data = { rows: f.rows, totals: f.totals, rule: f.rule }
    const amount = (surface: FinishSurface, quantity: number): string => (FINISH_UNITS[surface] === 'm' ? lengthText(quantity, units) : areaText(quantity, units))
    if (asCsv) {
      // CNT-51: no skirting is none; the bands and finished faces, each its finish and area, in one cell.
      const cells = f.rows.map((r) => [r.id, r.name, r.floor, r.zoneOf, ...FINISH_SURFACES.flatMap((surface) => [surface === 'skirting' && r.noSkirting ? 'none' : r.surfaces[surface].finish, r.surfaces[surface].quantity]), [...r.bands.map((b) => `${b.finish} ${b.area.toFixed(2)}`), ...r.faces.map((face) => `${face.finish} ${face.area.toFixed(2)}`)].join('; ')])
      return { text: csv(['id', 'name', 'floor', 'zone of', 'floor finish', 'floor m2', 'wall finish', 'wall face m2', 'ceiling finish', 'ceiling m2', 'skirting finish', 'skirting m', 'bands and faces m2'], cells), data }
    }
    const floorName = new Map(survey.facts.floors.map((x) => [x.id, x.name] as const))
    const lines = [planHasFinishes(survey.plan) ? s.say('tool.schedule.finishes.heading') : s.say('tool.schedule.finishes.none')]
    for (const r of f.rows) {
      const shown = FINISH_SURFACES.filter((surface) => r.zoneOf === null || r.surfaces[surface].finish !== null || (surface === 'skirting' && r.noSkirting))
      const parts = shown.map((surface) => (surface === 'skirting' && r.noSkirting && r.surfaces[surface].finish === null ? s.say('tool.schedule.finishes.noSkirting') : s.say('tool.schedule.finishes.surface', { surface: s.say(`tool.schedule.surface.${surface}`), finish: r.surfaces[surface].finish === null ? s.say('tool.schedule.notStated') : q(r.surfaces[surface].finish!), amount: amount(surface, r.surfaces[surface].quantity) })))
      const indent = r.zoneOf === null ? '' : '  '
      lines.push(`${indent}${q(r.name)}${r.zoneOf === null ? '' : s.say('tool.schedule.finishes.zoneOf', { room: name(r.zoneOf) })}${several ? `, ${q(floorName.get(r.floor) ?? r.floor)}` : ''}: ${parts.join(', ')}`)
      // CNT-51: each band and finished face on its own line, taken off the walls above.
      for (const b of r.bands) {
        const where = b.behind !== null ? s.say('tool.schedule.band.behind', { item: name(b.behind) }) : b.wall !== null ? s.say('tool.schedule.band.onWall', { wall: name(b.wall) }) : s.say('tool.schedule.band.allRound')
        lines.push(`${indent}  ${s.say('tool.schedule.band', { finish: name(b.finish), where, from: lengthText(b.from, units, 'height'), to: lengthText(b.to, units, 'height'), length: lengthText(b.length, units), area: areaText(b.area, units) })}`)
      }
      for (const face of r.faces) lines.push(`${indent}  ${s.say('tool.schedule.face', { wall: name(face.wall), finish: name(face.finish), area: areaText(face.area, units) })}`)
    }
    lines.push(...finishLines(f.totals, units, s), s.text(f.rule))
    return { text: lines.join('\n'), data }
  }
  if (of === 'doors' || of === 'windows') {
    // ARE-15: the door or window schedule by type (kind and size), each type with its openings' marks.
    const type = of === 'doors' ? 'door' : 'window'
    const t = openingTypeSchedule(survey, type, { ...(floors === undefined ? {} : { floors }), stated })
    // CMD-74: each door of a type gains the room field or fact across it.
    const typeRows = across === undefined ? t.rows : t.rows.map((r) => ({ ...r, items: r.items.map((item) => ({ ...item, across: across.doors.get(item.id) ?? null })) }))
    const data = { rows: typeRows, count: t.count, rule: t.rule }
    if (asCsv) return { text: openingTypeScheduleCsv(t, units), data }
    const size = (w: number, h: number): string => s.say('tool.schedule.size', { width: lengthText(w, units), height: lengthText(h, units) })
    // CNT-53: the types still standing are counted; the openings to be removed are listed after them.
    const activeRows = t.rows.filter((r) => r.phase !== 'demolished')
    const types = new Set(activeRows.map((r) => r.key)).size
    const lines = [s.say(type === 'door' ? 'tool.schedule.byType.door' : 'tool.schedule.byType.window', { openings: s.say(t.count === 1 ? `tool.schedule.count.${type}.one` : `tool.schedule.count.${type}`, { count: t.count }), types: s.say(types === 1 ? 'tool.schedule.count.type.one' : 'tool.schedule.count.type', { count: types }) })]
    for (const [index, r] of t.rows.entries()) {
      if (index === activeRows.length) lines.push(s.say('schedule.openings.removals'))
      const sills = type === 'window' ? s.say('tool.schedule.sill', { sill: r.sills.map((sill) => lengthText(sill, units, 'height')).join(s.say('join.or')) }) : ''
      const part = r.opens === null ? '' : s.say('tool.schedule.opens', { width: lengthText(r.opens.width, units), height: lengthText(r.opens.height, units) })
      // CNT-15: a type the plan names is said by its name, with its material.
      const named = r.basis === 'named' ? `${q(r.name!)}, ` : ''
      const material = r.basis === 'named' ? `, ${r.material === null ? s.say('tool.schedule.materialNotStated') : r.material}${r.glazed === true ? s.say('tool.schedule.glazed') : ''}` : ''
      lines.push(`${r.number}. ${r.count} × ${named}${kindIn(s, type, r.kind)} ${size(r.width, r.height)}${part}${sills}${material} ${s.say('tool.schedule.typeKey', { key: r.key })}: ${r.marks.join(', ')} (${r.phase})`)
    }
    if (t.rows.length === 0) lines.push(s.say(floor === undefined ? `tool.schedule.none.${of}` : `tool.schedule.none.${of}.floor`))
    const acrossDoors = across === undefined ? [] : t.rows.flatMap((r) => r.items.flatMap((item) => (across.doors.has(item.id) ? [{ mark: item.mark, door: across.doors.get(item.id)! }] : [])))
    if (acrossDoors.length > 0) {
      lines.push(s.say('tool.schedule.across.heading', { field: q(across!.field) }))
      for (const { mark, door } of acrossDoors) lines.push(`  ${mark}: ${acrossText(s, survey, units, door)}`)
    }
    lines.push(s.text(t.rule))
    return { text: lines.join('\n'), data }
  }
  if (of === 'flats') {
    // CNT-4: the plan's flats list, each flat once, then the mix by type (lab EL-1, AR-7).
    const f = flatSchedule(survey, floors === undefined ? {} : { floors })
    // ARE-108: the keys, in all and per type, said on a hotel or where a type states its keys.
    const k = planKeys(survey, floors === undefined ? {} : { floors })
    const showKeys = keysShown(survey.plan)
    const rules = showKeys ? [...f.rules, english(said('keys.rule'))] : f.rules
    const data = { rows: f.rows, mix: f.mix, products: f.products, total: f.total, keys: k, notInFlats: f.notInFlats, rules }
    if (asCsv) return { text: flatScheduleCsv(f), data }
    if ((survey.plan.flats ?? []).length === 0) {
      return { text: [s.say('tool.schedule.flats.none'), ...f.rules.map((rule) => s.text(rule))].join('\n'), data }
    }
    const count = (n: number, one: 'room' | 'bedroom' | 'bed' | 'flat'): string => s.say(n === 1 ? `tool.schedule.count.${one}.one` : `tool.schedule.count.${one}`, { count: n })
    // ARE-125: a building that is not homes says no bedrooms, and points to the mix in its own words.
    const homes = holdsHomes(survey)
    const lines = f.rows.map((r) => `${r.number}. ${q(r.name)}${r.typeName === null ? '' : ` (${r.typeName}${r.mirrored ? s.say('tool.areas.flat.mirrored') : ''})`}, ${r.floors.map(q).join(s.say('join.and')) || s.say('tool.schedule.flats.noFloor')}: ${count(r.rooms, 'room')}${homes ? `, ${count(r.bedrooms, 'bedroom')}` : ''}${f.total.beds === 0 ? '' : `, ${count(r.beds, 'bed')}`}, ${areaText(r.area, units)}${r.state === 'proven' ? '' : s.say('tool.areas.flat.notProven')}${r.outdoor.length === 0 ? '' : s.say('tool.schedule.flats.outdoor', { outdoor: r.outdoor.map((o) => s.say('tool.schedule.flats.outdoorOne', { kind: o.kind, roofed: s.say(o.roofed ? 'tool.schedule.flats.roofed' : 'tool.schedule.flats.open'), area: areaText(o.area, units) })).join(s.say('join.comma')) })}`)
    if (f.rows.length === 0) lines.push(s.say('tool.schedule.flats.noneOnFloors'))
    // ARE-83: the beds of all flats and the area per bed, and each type's in the mix, where any bed is counted.
    const bedsText = (beds: number, perBed: number | null): string => (perBed === null ? '' : s.say('tool.schedule.flats.beds', { beds: count(beds, 'bed'), area: areaText(perBed, units) }))
    lines.push(s.say('tool.schedule.flats.all', { flats: count(f.total.flats, 'flat'), area: `${areaText(f.total.area, units)}${stateText(f.total.state, several, s)}`, beds: bedsText(f.total.beds, f.total.perBed), notInFlats: areaText(f.notInFlats, units) }))
    lines.push(s.say('tool.schedule.flats.mix'))
    for (const m of f.mix) lines.push(`  ${s.say('tool.schedule.flats.mixLine', { type: m.variant === null ? name(m.name) : s.say('tool.schedule.flats.variantOf', { type: name(m.name), variant: m.variant }), flats: count(m.flats, 'flat'), mirrored: m.mirrored === 0 ? '' : s.say('tool.schedule.flats.mirrored', { count: m.mirrored }), bedrooms: m.bedrooms === null || !homes ? '' : s.say('tool.schedule.flats.bedroomsEach', { bedrooms: count(m.bedrooms, 'bedroom') }), share: percent(m.share, s), area: areaText(m.area, units), each: m.each === null ? '' : s.say('tool.schedule.flats.each', { area: areaText(m.each, units) }), beds: bedsText(m.beds, m.perBed) })}`)
    // WRT-110: a product with variants, counted with its variants together.
    if (f.products.length > 0) lines.push(s.say('tool.schedule.flats.products'))
    for (const p of f.products) lines.push(`  ${s.say('tool.schedule.flats.productLine', { product: name(p.name), flats: count(p.flats, 'flat'), variants: p.variants.length, each: p.variants.map((v) => s.say('tool.schedule.flats.variantCount', { variant: v.variant, flats: v.flats })).join(s.say('join.comma')) })}`)
    if (!homes) lines.push(s.say('tool.schedule.flats.notHomes'))
    if (showKeys) {
      const keysOf = (n: number): string => s.say(n === 1 ? 'tool.schedule.count.key.one' : 'tool.schedule.count.key', { count: n })
      lines.push(s.say('tool.schedule.flats.keys', { keys: keysOf(k.total), flats: count(k.flats, 'flat') }))
      for (const t of k.byType) if (t.flats > 0) lines.push(`  ${s.say('tool.schedule.flats.keysLine', { type: name(t.name), keys: keysOf(t.keys), flats: count(t.flats, 'flat'), each: keysOf(t.each), net: areaText(t.net, units), outdoor: areaText(t.outdoor, units) })}`)
    }
    if (k.staffBedrooms.length > 0) {
      const called = new Map(survey.plan.rooms.map((room) => [room.id, room.name] as const))
      lines.push(s.say('tool.schedule.flats.staff', { rooms: k.staffBedrooms.map((id) => q(called.get(id) ?? id)).join(s.say('join.comma')) }))
    }
    lines.push(...rules.map((rule) => s.text(rule)))
    return { text: lines.join('\n'), data }
  }
  if (of === 'mix') {
    // ARE-125: the units by type, in the building's own words: units, suites, keys, stands or flats.
    const mix = unitMix(survey, floors === undefined ? {} : { floors })
    const data = { source: mix.source, word: mix.word, rows: mix.rows, total: mix.total, rules: mix.rules }
    if (asCsv) return { text: unitMixCsv(mix), data }
    if (mix.source === 'none') return { text: s.say('tool.schedule.mix.none'), data }
    const counted = (n: number): string => s.say(n === 1 ? `mix.count.${mix.word}.one` : `mix.count.${mix.word}`, { count: n })
    const bedrooms = (n: number): string => s.say(n === 1 ? 'tool.schedule.count.bedroom.one' : 'tool.schedule.count.bedroom', { count: n })
    const byFloor = (list: readonly { readonly floorName: string; readonly count: number }[]): string => {
      const on = list.filter((f) => f.count > 0)
      return mix.total.floors.length < 2 || on.length === 0 ? '' : s.say('tool.schedule.mix.floors', { floors: on.map((f) => s.say('tool.schedule.mix.onFloor', { floor: q(f.floorName), count: f.count })).join(', ') })
    }
    const each = (a: number | null): string => (a === null ? '' : s.say('tool.schedule.flats.each', { area: areaText(a, units) }))
    const lines = [s.say(mix.source === 'flats' ? 'tool.schedule.mix.heading.flats' : 'tool.schedule.mix.heading.rooms')]
    for (const r of mix.rows) {
      lines.push(`  ${s.say('tool.schedule.mix.line', {
        type: name(r.name),
        count: counted(r.count),
        mirrored: r.mirrored === undefined || r.mirrored === 0 ? '' : s.say('tool.schedule.flats.mirrored', { count: r.mirrored }),
        bedrooms: r.bedrooms === undefined || r.bedrooms === null ? '' : s.say('tool.schedule.flats.bedroomsEach', { bedrooms: bedrooms(r.bedrooms) }),
        share: percent(r.share, s),
        word: s.say(`mix.word.${mix.word}`),
        area: areaText(r.area, units),
        each: each(r.each),
        floors: byFloor(r.floors),
      })}`)
    }
    lines.push(s.say('tool.schedule.mix.total', { word: s.say(`mix.word.${mix.word}`), count: counted(mix.total.count), area: `${areaText(mix.total.area, units)}${stateText(mix.total.state, several, s)}`, each: each(mix.total.each), floors: byFloor(mix.total.floors) }))
    lines.push(...mix.rules.map((rule) => s.text(rule)))
    return { text: lines.join('\n'), data }
  }
  if (of === 'rooms') {
    const r0 = roomSchedule(survey, { ...(floors === undefined ? {} : { floors }), ...(frontage ? { frontage } : {}) })
    const data = { rows: r0.rows, floors: r0.floors, total: r0.total, rules: r0.rules }
    if (asCsv) return { text: roomScheduleCsv(r0, units), data }
    // CNT-9: a stated room number wins over Grid's, and the room's own facts follow its figures.
    const own = (properties: Readonly<Record<string, string | number | boolean>>): string => (Object.keys(properties).length === 0 ? '' : `; ${factsText(properties)}`)
    // CNT-4: on a plan that lists flats, the flat each room is in.
    const flatNames = new Map((survey.plan.flats ?? []).map((f) => [f.id, f.name ?? f.id] as const))
    const inFlat = (flat: string | null | undefined): string => (flat === undefined ? '' : flat === null ? s.say('tool.schedule.room.noFlat') : s.say('tool.schedule.room.flat', { flat: name(flatNames.get(flat) ?? flat) }))
    // CNT-57: its room type and tenure, on a plan where a room states one.
    const grouped = (r: (typeof r0.rows)[number]): string =>
      `${r.roomType == null ? '' : s.say('tool.schedule.room.type', { type: q(r.roomType) })}${r.tenure == null ? '' : s.say('tool.schedule.room.tenure', { tenure: r.tenure })}`
    // CNT-27: a row in no total says why, so the rows that count add up to the totals.
    const floorNames = new Map(survey.facts.floors.map((f) => [f.id, f.name ?? f.id] as const))
    const rowNames = new Map(r0.rows.map((r) => [`${r.floor}\u0000${r.id}`, r.name] as const))
    const left = (r: (typeof r0.rows)[number]): string => {
      const c = r.notCounted
      if (c === undefined) return ''
      if (c.with !== undefined) return s.say('tool.schedule.room.countedWith', { room: name(rowNames.get(`${c.with.floor}\u0000${c.with.room}`) ?? c.with.room), floor: name(floorNames.get(c.with.floor) ?? c.with.floor) })
      return s.say('tool.schedule.room.inNoTotal', { why: s.say(`tool.schedule.notCounted.${c.why}`) })
    }
    // ARE-111: where asked, the length against each neighbour and the outside.
    const frontageText = (f: (typeof r0.rows)[number]['frontage']): string => (f === undefined ? '' : s.say('tool.schedule.room.frontage', { parts: f.length === 0 ? s.say('tool.schedule.room.frontage.none') : f.map((x) => `${x.to === null ? s.say('tool.schedule.outside') : q(x.name)} ${lengthText(x.length, units)}`).join(', ') }))
    const roomsWord = (n: number): string => s.say(n === 1 ? 'tool.schedule.count.room.one' : 'tool.schedule.count.room', { count: n })
    const lines = r0.rows.map((r) => `${r.roomNumber === null ? r.number : q(shownNumber(r))}. ${q(roomCalled(r))}${r.use ? ` (${wordOfUse(r.use)})` : ''}, ${q(r.floorName)}: ${r.area === null ? s.say('tool.areas.room.notMeasured') : areaText(r.area, units)}, ${r.height === null ? s.say('tool.schedule.room.heightNotKnown') : s.say('tool.schedule.room.high', { height: lengthText(r.height, units) })}${r.state === 'not-proven' ? s.say('tool.areas.flat.notProven') : ''}${inFlat(r.flat)}${grouped(r)}${own(r.properties)}${left(r)}${frontageText(r.frontage)}`)
    for (const t of r0.floors) lines.push(s.say('tool.schedule.room.floorTotal', { floor: name(t.floorName!), rooms: roomsWord(t.rooms), area: `${areaText(t.area, units)}${stateText(t.state, several, s)}` }))
    lines.push(s.say('tool.schedule.room.allFloors', { rooms: roomsWord(r0.total.rooms), area: `${areaText(r0.total.area, units)}${stateText(r0.total.state, several, s)}` }), ...r0.rules.map((rule) => s.text(rule)))
    return { text: lines.join('\n'), data }
  }
  const o = openingSchedule(survey, { ...(floors === undefined ? {} : { floors }), stated })
  // CMD-74: each door's row gains the room field or fact across it; every other row null.
  const rowsAcross = across === undefined ? o.rows : o.rows.map((r) => ({ ...r, across: r.type === 'door' ? across.doors.get(r.id) ?? null : null }))
  const data = { rows: rowsAcross, counts: o.counts, rule: o.rule }
  if (asCsv) return { text: openingScheduleCsv(o, units, across), data }
  // CNT-14: its kind, the part that opens and its handing, where the plan states them.
  const partOf = (r: (typeof o.rows)[number]): string =>
    `${r.opens === null ? '' : s.say('tool.schedule.opens', { width: lengthText(r.opens.width, units), height: lengthText(r.opens.height, units) })}${r.handing === null ? '' : `, ${r.handingSaid !== null && s.language !== 'en' ? s.value(r.handingSaid) : r.handing}`}`
  // ARE-15: each opening's mark, as the drawing shows it (grid_view marks schedule).
  const line = (r: (typeof o.rows)[number]): string => `${r.number}. ${r.mark} ${kindIn(s, r.type, r.kind)} ${q(r.id)}, ${q(r.floorName)}: ${s.say('tool.schedule.size', { width: lengthText(r.width, units), height: lengthText(r.height, units) })}${r.type === 'window' ? s.say('tool.schedule.sill', { sill: lengthText(r.sill, units, 'height') }) : ''}${partOf(r)}, ${sideIn(s, r.between[0])} ↔ ${sideIn(s, r.between[1])} (${r.phase})${Object.keys(r.properties).length === 0 ? '' : `; ${factsText(r.properties)}`}${r.type === 'door' && across?.doors.has(r.id) === true ? `; ${acrossText(s, survey, units, across.doors.get(r.id)!)}` : ''}`
  // CNT-53: the openings to be removed after the rest, under their own heading.
  const lines = o.rows.filter((r) => r.phase !== 'demolished').map(line)
  const removals = o.rows.filter((r) => r.phase === 'demolished')
  if (o.rows.length === 0) lines.push(s.say('tool.schedule.none.openings'))
  lines.push(s.say('tool.schedule.counts.once', { counts: countsIn(s, o.counts) }))
  if (removals.length > 0) lines.push(s.say('schedule.openings.removals'), ...removals.map(line))
  lines.push(s.text(o.rule))
  return { text: lines.join('\n'), data }
}

/** CMD-74: a door's two sides by its direction, a room field or fact on each and the difference into less from. */
function acrossText(s: Speaker, survey: Survey, units: Display, door: DoorAcross): string {
  const field = q(door.field)
  if (door.from === null || door.into === null) return s.say('tool.schedule.across.noWay', { field })
  // A room by its name with its value; past a face with no room, what lies there, with none.
  const room = (side: { readonly room: string; readonly value: Value }): string => (survey.facts.rooms.has(side.room) ? `${q(roomCalled(survey.facts.rooms.get(side.room)!))} ${said(side.value)}` : sideIn(s, side.room))
  const amount = (value: number): string => (door.unit === 'm' ? lengthText(value, units) : door.unit === 'm²' ? areaText(value, units) : String(value))
  const said = (value: Value): string => (value === null || (Array.isArray(value) && value.length === 0) ? s.say('tool.schedule.across.notStated') : typeof value === 'number' ? amount(value) : typeof value === 'string' ? q(value) : valueWords(value))
  const difference = door.difference === null ? '' : s.say('tool.schedule.across.difference', { difference: `${door.difference > 0 ? '+' : ''}${amount(door.difference)}` })
  return s.say('tool.schedule.across', { field, from: room(door.from), into: room(door.into), difference })
}

/** MSG-34: an opening's side in the speaker's language: a room's name as written, the outside in its word. */
function sideIn(s: Speaker, side: string): string {
  return side === 'outside' && s.language !== 'en' ? s.say('tool.schedule.outside') : side
}

/** MSG-34: "2 doors, 3 windows, 0 doorless openings", in the speaker's language. */
function countsIn(s: Speaker, counts: Readonly<Record<'door' | 'window' | 'opening', number>>): string {
  return s.say('tool.schedule.counts', { doors: counts.door, windows: counts.window, openings: counts.opening })
}

/** CNT-52: grid_schedule of=items: every item, points too, numbered in plan order, with its place and facts. */
function itemSchedule(survey: Survey, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker = ENGLISH_SPEAKER): Answer {
  const f = planFixtures(survey.plan, floor === undefined ? undefined : [floor])
  const rows = f.rows.map((r, i) => ({ number: i + 1, id: r.id, kind: r.kind, group: r.group, label: r.label, floor: r.floor, room: r.room, at: r.at, size: r.size, height: r.height, turn: r.turn, properties: r.properties }))
  const counts = Object.fromEntries(Object.entries(f.counts).filter(([, n]) => n > 0))
  const data = { rows, counts, leftOut: f.leftOut, rule: FIXTURE_RULES.count }
  const roomName = (id: string): string => (survey.facts.rooms.has(id) ? q(roomCalled(survey.facts.rooms.get(id)!)) : q(id))
  if (asCsv) {
    const cells = rows.map((r) => [r.number, r.id, r.kind, r.group, r.label, r.floor, r.room ?? '', ...csvLengths(units, [r.at[0], r.at[1], r.size[0], r.size[1], r.height]), r.turn, factsText(r.properties)])
    const unit = csvLengthUnit(units)
    return { text: csv(['number', 'id', 'kind', 'group', 'label', 'floor', 'room', `x ${unit}`, `y ${unit}`, `width ${unit}`, `depth ${unit}`, `height ${unit}`, 'turn', 'facts'], cells), data }
  }
  const several = survey.facts.floors.length > 1
  const lines = [rows.length === 0 ? s.say(floor === undefined ? 'tool.schedule.items.none' : 'tool.schedule.items.none.floor') : s.say('tool.schedule.items', { counts: fixtureCountText(f.counts, s) })]
  for (const r of rows) {
    const facts = Object.keys(r.properties).length === 0 ? '' : `; ${factsText(r.properties)}`
    const where = r.room === null ? s.say('tool.schedule.item.noRoom') : s.say('tool.schedule.item.inRoom', { room: roomName(r.room) })
    lines.push(`${r.number}. ${r.label} ${q(r.id)} (${r.kind}), ${where}${several ? s.say('tool.schedule.item.floor', { floor: name(r.floor) }) : ''}, ${s.say('tool.schedule.item.at', { x: lengthText(r.at[0], units), y: lengthText(r.at[1], units) })}${facts}`)
  }
  if (f.leftOut.length > 0) lines.push(s.say('tool.schedule.leftOut', { ids: f.leftOut.map(q).join(', ') }))
  lines.push(s.text(FIXTURE_RULES.count))
  return { text: lines.join('\n'), data }
}

/**
 * CNT-67: grid_schedule of=setout: each room's fixtures set out from the wall faces, their centre
 * line from the face at their side, their front from the face behind, and their outlet when Grid
 * knows one.
 */
function setOutSchedule(survey: Survey, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker = ENGLISH_SPEAKER): Answer {
  const table = setOutTable(survey.plan, floor)
  const rule = s.say('tool.schedule.setout.rule', { gap: lengthText(table.backsOntoWithin, units) })
  const data = { rows: table.rows, rooms: table.rooms, leftOut: table.leftOut, rule }
  const roomName = (id: string): string => (survey.facts.rooms.has(id) ? q(roomCalled(survey.facts.rooms.get(id)!)) : q(id))
  if (asCsv) {
    const unit = csvLengthUnit(units)
    const L = (value: number | null | undefined): string => (value === null || value === undefined ? '' : String(csvLengths(units, [value])[0]))
    const cells = table.rows.map((r) => [r.number, r.id, r.kind, r.label, r.floor, r.room ?? '', L(r.at[0]), L(r.at[1]), r.turn, r.centre?.wall ?? '', r.centre?.toward ?? '', L(r.centre?.distance), r.front?.wall ?? '', L(r.front?.distance), L(r.front?.gap), r.backsOnto ?? '', L(r.outlet?.at[0]), L(r.outlet?.at[1]), L(r.outlet?.fromSide), L(r.outlet?.fromBack)])
    return { text: csv(['number', 'id', 'kind', 'label', 'floor', 'room', `x ${unit}`, `y ${unit}`, 'turn', 'side wall', 'side', `centre line from side ${unit}`, 'back wall', `front from back ${unit}`, `back gap ${unit}`, 'backs onto', `outlet x ${unit}`, `outlet y ${unit}`, `outlet from side ${unit}`, `outlet from back ${unit}`], cells), data }
  }
  const several = survey.facts.floors.length > 1
  const lines: string[] = [table.rows.length === 0
    ? s.say(floor === undefined ? 'tool.schedule.setout.none' : 'tool.schedule.setout.none.floor')
    : table.rows.length === 1 ? s.say('tool.schedule.setout.one') : s.say('tool.schedule.setout', { count: table.rows.length })]
  const byId = new Map(table.rows.map((r) => [r.id, r] as const))
  for (const group of table.rooms) {
    lines.push(group.room === null ? s.say('tool.schedule.setout.noRoom') : s.say('tool.schedule.setout.room', { room: roomName(group.room) }))
    for (const id of group.items) {
      const r = byId.get(id)!
      const L = (value: number): string => lengthText(value, units)
      const parts = [
        r.centre === null ? s.say('tool.schedule.setout.noSide') : s.say(r.centre.toward === 'left' ? 'tool.schedule.setout.centre.left' : 'tool.schedule.setout.centre.right', { distance: L(r.centre.distance), wall: q(r.centre.wall) }),
        r.front === null ? s.say('tool.schedule.setout.noBack') : r.backsOnto !== null ? s.say('tool.schedule.setout.front.backs', { distance: L(r.front.distance), wall: q(r.front.wall) }) : s.say('tool.schedule.setout.front.free', { distance: L(r.front.distance), wall: q(r.front.wall), gap: L(r.front.gap) }),
        ...(r.outlet === null ? [] : [r.outlet.fromSide !== null && r.outlet.fromBack !== null
          ? s.say('tool.schedule.setout.outlet', { side: L(r.outlet.fromSide), back: L(r.outlet.fromBack), x: L(r.outlet.at[0]), y: L(r.outlet.at[1]) })
          : s.say('tool.schedule.setout.outlet.at', { x: L(r.outlet.at[0]), y: L(r.outlet.at[1]) })]),
      ]
      const place = s.say('tool.schedule.fixture.place', { x: L(r.at[0]), y: L(r.at[1]), turn: num(String(Math.round(r.turn * 100) / 100)) })
      lines.push(`  ${r.number}. ${r.label} ${q(r.id)} (${r.kind})${several ? s.say('tool.schedule.item.floor', { floor: name(r.floor) }) : ''}${place}: ${parts.join('; ')}`)
    }
  }
  if (table.leftOut.length > 0) lines.push(s.say('tool.schedule.leftOut', { ids: table.leftOut.map(q).join(', ') }))
  lines.push(rule)
  return { text: lines.join('\n'), data }
}

/**
 * CMD-17: what grid_schedule answers, one schema for each `of` and one for the grouped default,
 * because the rows of each are a different thing (a room, an opening, a flat, a type, a room's
 * finishes). A host that checks the answer against one schema for all of them refuses most.
 */
const FACTS_OUTPUT = { type: 'object' } as const
const STATE_OUTPUT = { type: ['string', 'object'] } as const
const roomTotal = objectSchema({ floor: NULLABLE_STRING, floorName: NULLABLE_STRING, rooms: NUMBER, area: NUMBER, state: STATE_OUTPUT }, ['floor', 'floorName', 'rooms', 'area'])
const OPENING_PHASE_OUTPUT = { type: 'string', enum: PHASES } as const
const OPENING_CHANGE_TOTAL = objectSchema({ key: STRING, name: STRING, openings: NUMBER, before: NUMBER, after: NUMBER, change: NUMBER })
// CMD-74: a door's two sides by its direction, with a room field or fact on each, when the call names one in across.
const ACROSS_OUTPUT = { type: ['object', 'null'] } as const
const typeItem = objectSchema({ mark: STRING, id: STRING, floor: STRING, floorName: STRING, sill: NUMBER, handing: NULLABLE_STRING, between: listSchema(STRING), across: ACROSS_OUTPUT }, ['mark', 'id', 'floor', 'floorName', 'sill', 'handing', 'between'])
const SCHEDULE_OUTPUT: Record<string, unknown> = {
  type: 'object',
  // The one key every variant has, for a host that reads the root's properties.
  properties: { rows: { type: 'array' } },
  required: ['rows'],
  anyOf: [
    // of=types (CMD-76): the rooms and blocks that repeat, as types.
    TYPES_SCHEDULE_OUTPUT,
    // of=homes (CMD-129): every home by kind, layout, type and building.
    HOMES_SCHEDULE_OUTPUT,
    // No `of`: the openings grouped by kind and size, and the fixtures.
    objectSchema({
      rows: listSchema(objectSchema({ type: STRING, kind: NULLABLE_STRING, width: NUMBER, height: NUMBER, sill: NUMBER, count: NUMBER, items: { type: 'array' } }, ['type', 'width', 'height', 'sill', 'count', 'items'])),
      counts: objectSchema({ door: NUMBER, window: NUMBER, opening: NUMBER }),
      rule: STRING,
      // CNT-12: the fixtures by kind, with the room each stands in.
      fixtures: listSchema(objectSchema({ id: STRING, kind: STRING, label: STRING, floor: STRING, room: NULLABLE_STRING, size: { type: 'array' }, height: NUMBER, at: { type: 'array' }, turn: NUMBER, backsOnto: NULLABLE_STRING })),
      fixtureCounts: { type: 'object' },
    }, ['rows', 'counts', 'rule']),
    // of=items (CNT-52): every item with its place and facts, and the count of each kind.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, id: STRING, kind: STRING, group: STRING, label: STRING, floor: STRING, room: NULLABLE_STRING, at: { type: 'array' }, size: { type: 'array' }, height: NUMBER, turn: NUMBER, properties: FACTS_OUTPUT }, ['number', 'id', 'kind', 'group', 'label', 'floor', 'room', 'at', 'size', 'height', 'turn', 'properties'])),
      counts: { type: 'object' },
      leftOut: listSchema(STRING),
      rule: STRING,
    }, ['rows', 'counts', 'leftOut', 'rule']),
    // of=setout (CNT-67): each fixture set out from the wall faces, by room.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, id: STRING, kind: STRING, label: STRING, floor: STRING, room: NULLABLE_STRING, at: { type: 'array' }, turn: NUMBER, centre: { type: ['object', 'null'] }, front: { type: ['object', 'null'] }, backsOnto: NULLABLE_STRING, outlet: { type: ['object', 'null'] } }, ['number', 'id', 'kind', 'label', 'floor', 'room', 'at', 'turn', 'centre', 'front', 'backsOnto', 'outlet'])),
      rooms: listSchema(objectSchema({ room: NULLABLE_STRING, items: listSchema(STRING) })),
      leftOut: listSchema(STRING),
      rule: STRING,
    }, ['rows', 'rooms', 'leftOut', 'rule']),
    // of=rooms (ARE-12): the room schedule and its totals.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, roomNumber: NULLABLE_STRING, mark: STRING, id: STRING, name: STRING, use: NULLABLE_STRING, floor: STRING, floorName: STRING, area: NULLABLE_NUMBER, state: STATE_OUTPUT, height: NULLABLE_NUMBER, frontage: listSchema(objectSchema({ to: NULLABLE_STRING, name: STRING, length: NUMBER })), properties: FACTS_OUTPUT, flat: NULLABLE_STRING, zones: { type: 'array' }, notCounted: { type: 'object' } }, ['number', 'roomNumber', 'mark', 'id', 'name', 'use', 'floor', 'floorName', 'area', 'height', 'properties'])),
      floors: listSchema(roomTotal),
      total: roomTotal,
      rules: listSchema(STRING),
    }, ['rows', 'floors', 'total', 'rules']),
    // of=openings (ARE-12): one row for each door, window and doorless opening.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, mark: STRING, typeKey: NULLABLE_STRING, phase: OPENING_PHASE_OUTPUT, id: STRING, type: STRING, floor: STRING, floorName: STRING, width: NUMBER, height: NUMBER, sill: NUMBER, kind: NULLABLE_STRING, opens: { type: ['object', 'null'] }, handing: NULLABLE_STRING, handingSaid: { type: ['object', 'null'] }, between: listSchema(STRING), properties: FACTS_OUTPUT, across: ACROSS_OUTPUT }, ['number', 'mark', 'id', 'type', 'phase', 'floor', 'floorName', 'width', 'height', 'sill', 'between', 'properties'])),
      counts: objectSchema({ door: NUMBER, window: NUMBER, opening: NUMBER }),
      rule: STRING,
    }, ['rows', 'counts', 'rule']),
    // of=openings with compare (CMD-78): each opening existing against proposed, and the totals.
    objectSchema({
      compare: { type: 'object' },
      rows: listSchema(objectSchema({ number: NUMBER, id: STRING, mark: STRING, type: STRING, floor: STRING, floorName: STRING, face: STRING, between: listSchema(STRING), rooms: { type: 'array' }, existing: { type: ['object', 'null'] }, proposed: { type: ['object', 'null'] }, change: NUMBER, status: { type: 'string', enum: OPENING_CHANGE_STATUSES } }, ['number', 'id', 'mark', 'type', 'floor', 'face', 'between', 'existing', 'proposed', 'change', 'status'])),
      faces: listSchema(OPENING_CHANGE_TOTAL),
      rooms: listSchema(OPENING_CHANGE_TOTAL),
      total: OPENING_CHANGE_TOTAL,
      counts: { type: 'object' },
      rule: STRING,
    }, ['compare', 'rows', 'faces', 'rooms', 'total', 'counts', 'rule']),
    // of=doors and of=windows (ARE-15): the types, each with the marks of its openings.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, basis: STRING, key: STRING, phase: OPENING_PHASE_OUTPUT, typeId: NULLABLE_STRING, name: NULLABLE_STRING, material: NULLABLE_STRING, glazed: { type: ['boolean', 'null'] }, type: STRING, kind: NULLABLE_STRING, width: NUMBER, height: NUMBER, opens: { type: ['object', 'null'] }, sills: listSchema(NUMBER), count: NUMBER, marks: listSchema(STRING), items: listSchema(typeItem) }, ['number', 'basis', 'key', 'type', 'phase', 'width', 'height', 'sills', 'count', 'marks', 'items'])),
      count: NUMBER,
      rule: STRING,
    }, ['rows', 'count', 'rule']),
    // of=flats (CNT-4): the flats and the mix by type.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, id: STRING, name: STRING, type: NULLABLE_STRING, typeName: NULLABLE_STRING, mirrored: BOOLEAN, floors: listSchema(STRING), rooms: NUMBER, bedrooms: NUMBER, beds: NUMBER, area: NUMBER, state: STATE_OUTPUT }, ['number', 'id', 'name', 'type', 'typeName', 'mirrored', 'floors', 'rooms', 'bedrooms', 'beds', 'area'])),
      mix: listSchema(objectSchema({ type: NULLABLE_STRING, name: STRING, flats: NUMBER, mirrored: NUMBER, bedrooms: NULLABLE_NUMBER, beds: NUMBER, share: NUMBER, area: NUMBER, each: NULLABLE_NUMBER, perBed: NULLABLE_NUMBER, product: { type: ['string', 'null'], description: 'The product the type is a variant of, by id; null for a type of no product.' }, variant: { type: ['string', 'null'], description: 'The type\'s name as a variant of its product; null for a type of no product.' } })),
      // WRT-110: the products whose types are variants, each with its variants' flats.
      products: { ...listSchema(objectSchema({ product: { type: 'string', description: 'The product\'s id, which each of its variants names.' }, name: STRING, flats: NUMBER, share: NUMBER, area: NUMBER, variants: { ...listSchema(objectSchema({ type: STRING, variant: { type: 'string', description: 'The variant\'s name.' }, flats: NUMBER, area: NUMBER })), description: 'The product\'s variants, each a flat type, with its flats and their area.' } })), description: 'The products whose flat types are variants of one house type, each counted with its variants.' },
      total: objectSchema({ flats: NUMBER, area: NUMBER, beds: NUMBER, perBed: NULLABLE_NUMBER, state: STATE_OUTPUT }, ['flats', 'area', 'beds']),
      // ARE-108: the keys, in all and per type, and the bedrooms left out as staff rooms.
      keys: objectSchema({
        total: NUMBER,
        flats: NUMBER,
        byType: { ...listSchema(objectSchema({ type: NULLABLE_STRING, name: STRING, flats: NUMBER, each: NUMBER, stated: BOOLEAN, keys: { type: 'number', description: 'The keys of the type\'s flats. A count.' }, net: NUMBER, outdoor: { type: 'number', description: 'The floor of the outdoor spaces the type\'s flats hold. In square metres.' } })), description: 'The keys per flat type, each with its flats\' net and outdoor area.' },
        stated: BOOLEAN,
        staffBedrooms: { ...listSchema(STRING), description: 'The rooms used as bedrooms that are staff or back-of-house rooms, by id: in no count of bedrooms.' },
      }),
      notInFlats: NUMBER,
      rules: listSchema(STRING),
    }, ['rows', 'mix', 'total', 'notInFlats', 'rules']),
    // of=units and of=worktops (CNT-73): each run's units, or its worktop's cut list.
    objectSchema({
      rows: listSchema(objectSchema({ id: STRING, label: STRING, floor: STRING, room: NULLABLE_STRING, fill: NUMBER, filled: NUMBER, left: NUMBER, units: { type: 'array' }, depth: NUMBER, thickness: NULLABLE_NUMBER, overhang: NUMBER, stock: NULLABLE_NUMBER, pieces: { type: 'array' }, joints: { type: 'array' }, cutouts: { type: 'array' }, frontEdge: NUMBER, plinth: { type: 'object' }, cornice: NULLABLE_NUMBER }, ['id', 'label', 'floor', 'room'])),
      rule: STRING,
    }, ['rows', 'rule']),
    // of=mix (ARE-125): the units by type in the building's own words, with each type's count on each floor.
    objectSchema({
      source: { type: 'string', enum: ['flats', 'rooms', 'none'] },
      word: { type: 'string', enum: ['units', 'suites', 'keys', 'stands', 'flats'] },
      rows: listSchema(objectSchema({ type: NULLABLE_STRING, name: STRING, count: NUMBER, share: NUMBER, area: NUMBER, each: NULLABLE_NUMBER, mirrored: NUMBER, bedrooms: NULLABLE_NUMBER, floors: { type: 'array' } }, ['type', 'name', 'count', 'share', 'area', 'each', 'floors'])),
      total: objectSchema({ count: NUMBER, area: NUMBER, each: NULLABLE_NUMBER, floors: { type: 'array' }, state: STATE_OUTPUT }, ['count', 'area', 'each', 'floors']),
      rules: listSchema(STRING),
    }, ['source', 'word', 'rows', 'total', 'rules']),
    // of=finishes (CNT-15): each room's and zone's finishes by surface, and each finish's total.
    objectSchema({
      rows: listSchema(objectSchema({ id: STRING, name: STRING, floor: STRING, zoneOf: NULLABLE_STRING, surfaces: { type: 'object' }, bands: listSchema({ type: 'object' }), faces: listSchema({ type: 'object' }), noSkirting: { type: 'boolean' } }, ['id', 'name', 'floor', 'zoneOf', 'surfaces'])),
      totals: listSchema(objectSchema({ surface: STRING, finish: NULLABLE_STRING, unit: STRING, quantity: NUMBER, rooms: listSchema(STRING) })),
      rule: STRING,
    }, ['rows', 'totals', 'rule']),
    // of=modules (LVL-33): the module types with their counts and areas, the floors and the totals.
    objectSchema({
      rows: listSchema(objectSchema({ number: NUMBER, type: STRING, name: STRING, width: NUMBER, length: NUMBER, height: NUMBER, wallThickness: NUMBER, floorThickness: NUMBER, ceilingThickness: NUMBER, joint: NULLABLE_NUMBER, count: NUMBER, grossEach: NUMBER, netEach: NUMBER, gross: NUMBER, net: NUMBER, floors: listSchema(objectSchema({ floor: STRING, floorName: STRING, count: NUMBER, modules: listSchema(STRING) })) }, ['number', 'type', 'name', 'width', 'length', 'height', 'count', 'grossEach', 'netEach', 'gross', 'net', 'floors'])),
      floors: listSchema(objectSchema({ floor: STRING, floorName: STRING, count: NUMBER, gross: NUMBER, net: NUMBER })),
      total: objectSchema({ count: NUMBER, gross: NUMBER, net: NUMBER }),
      leftOut: listSchema(STRING),
      rule: STRING,
    }, ['rows', 'floors', 'total', 'leftOut', 'rule']),
    // of=lifts (LVL-55): the lifts' zoning table. Its fields' words are its own.
    objectSchema({
      cars: { ...listSchema(objectSchema({
        number: NUMBER, id: STRING, name: STRING,
        bank: { type: 'number', description: 'The number of the car\'s bank. A count, from 1.' },
        passenger: { type: 'boolean', description: 'True when the car is read as a passenger lift.' },
        passengerFrom: { type: 'string', description: 'name when a room\'s name says it is no passenger lift, else assumed.' },
        stops: { ...listSchema({ type: 'object' }), description: 'The floors the car stops at, lowest first: each floor, its name, the car\'s room there, the landing rooms and the openings it opens by.' },
        passes: { ...listSchema({ type: 'object' }), description: 'The floors the car\'s shaft is drawn on with no way in, lowest first: each floor, its name and the room.' },
        lowest: { type: ['string', 'null'], description: 'The floor of the car\'s lowest stop, null when it stops nowhere.' },
        highest: { type: ['string', 'null'], description: 'The floor of the car\'s highest stop, null when it stops nowhere.' },
        travel: { type: ['number', 'null'], description: 'From the lowest stop\'s floor level to the highest\'s. In metres; null when it stops nowhere.' },
      }, ['number', 'id', 'name', 'bank', 'passenger', 'stops', 'passes', 'travel'])), description: 'The lift cars, each a shaft of rooms used as a lift, floor over floor.' },
      banks: { ...listSchema({ type: 'object' }), description: 'The banks, cars opening onto one landing room: each its number, cars, stops, passes, landings and whether every car is a passenger lift.' },
      floors: listSchema(objectSchema({
        floor: STRING, floorName: STRING,
        stops: { ...listSchema(STRING), description: 'The cars that stop on the floor, by id.' },
        passes: { ...listSchema(STRING), description: 'The cars that pass the floor without stopping, by id.' },
        reached: { type: 'boolean', description: 'True when a passenger lift stops on the floor.' },
      })),
      notReached: { ...listSchema(STRING), description: 'The floors with rooms that no passenger lift stops at, by id.' },
      rule: STRING,
    }, ['cars', 'banks', 'floors', 'notReached', 'rule']),
  ],
}

const scheduleTool: GridTool = {
  name: 'grid_schedule',
  title: 'Door and window schedule',
  hint: 'read',
  description:
    'Use this when the person asks for the doors and windows by size, how many of each, a door schedule or window schedule, which doors are narrower than a width, how many toilets, basins, showers, baths or kitchen runs there are and where, fixture positions as dimensions from the walls for setting out, a list of the extinguishers, cameras or other points with their facts, a kitchen\'s units or worktop cut list, or for the flats, the area of each flat or the unit mix. '
    + 'It groups every door, window and doorless opening by type, kind (sliding, double, fixed… when the plan states one) and size, each listed once with the two rooms it joins. Sizes are the hole in the wall: the plan holds no frame, so a clear width is not known. '
    + 'With of=rooms it gives the room schedule instead: every room numbered in one order whatever the file\'s order, with its name, use, net area, height, floor and, on a plan that lists flats, its flat, and the totals for each floor and for all floors, a room in no total (a stair or lift over the lowest room of its shaft, a void, outdoor space) marked with why; with frontage=true each room also gives its frontage, the length of its outline against each neighbouring room and against the outside, so a unit schedule\'s frontage is never measured by hand; with of=openings, every door, window and doorless opening once, numbered, with its size, its kind, the part that opens and its handing where the plan states them, and the rooms on its two sides, and with compare (phase, a marker or version, or the survey\'s plan file) each opening existing against proposed, paired by where it stands, with its hole area before and after, the change and its status (kept, widened, narrowed, altered, new, reopened, blocked, removed) and the totals by face and room; with of=flats, every flat the plan lists with its type, rooms, bedrooms, beds and net area, and the unit mix by type (how many of each, how many mirrored, their bedrooms, beds, area and area per bed), and on a hotel the keys by type with their net and outdoor area; with of=mix, the mix of any building\'s units by type in its own words (keys in a hotel, suites in an office, stands in a hall, units in self-storage or a shop, flats in homes): each type\'s count, share, area, average and count on each floor, from the plan\'s flats list, else from the rooms\' types, with no bedrooms but for homes; with across (of=openings or of=doors), a room field or fact on each door\'s two sides by the way it opens and the difference into less from, a pressure cascade; with of=doors or of=windows, the door or window schedule a supplier needs: the doors, or the windows, grouped into types (the plan\'s own named types first, with their names and materials, then by kind and size and the part that opens), each type with its count and the marks of its openings; with of=finishes, the finishes plan: each room\'s floor, wall, ceiling and skirting finish with its quantity, a zone with its own finish as its part of its room, and each finish\'s total; with of=units, each kitchen run\'s units in order (cupboards, drawers, sink, hob, corner units, appliance slots) with their widths, the length they fill and what is left; with of=worktops, the worktop cut list: each piece with its length and depth, which piece runs through each corner and which butts into it, the straight joints of a piece longer than its stock, each sink and hob cut-out\'s place and size, and the plinth and cornice lengths; with of=items, every fixture, piece of furniture and point (an extinguisher, an AED, a camera, an exit) numbered, with its kind, room, place on the plan and facts of the person\'s own, and how many of each kind; with of=fixtures, every fixture and piece of furniture with its room, size, place on the plan, turn and the wall it backs onto; with of=setout, the set-out a plumber or fitter marks on site, room by room: each fixture\'s centre line from the nearer wall face at its side, its front from the wall face behind it, the wall it backs onto and, for a shower or a bath, the outlet where Grid\'s symbol draws it, from the same faces (grid_view kind=plan with marks setout draws them as dimensions); with of=modules, the module count and the module schedule a modular supplier needs: each module type with its size, its wall, floor and ceiling thickness, its joint, how many there are on each floor, and its gross area (the outside footprint) and net area (inside its own walls) each and in all, never counting a joint as area; with of=lifts, the lifts\' zoning table: each lift car (a shaft drawn as a room used as a lift, floor over floor) with the floors it stops at (a door into it) and passes (none), its travel and whether it is a passenger lift, the banks (cars opening onto one landing) with their stops, floor by floor the cars that stop and pass, and the floors no passenger lift stops at, so the zoning table is never rebuilt from door lookups; with of=types, the rooms and blocks of rooms (flats, units placed by place or repeat lines) that repeat, grouped into types the same in size, use, openings and finishes, each named by Grid (never make module types up), with its count on each floor, where each one is and its net area: ask it for module types, the studios by size per floor or how many of each room there are; with of=homes, every home counted once, the flats listed and the houses, villas and townhouse floors no flat holds, each with its kind (flat, townhouse, house, from the drawing), layout (bedrooms), type, building, net and living area, grouped by kind, layout, type and building: ask it how many homes or 2-bed homes there are, never count rooms by name. Every room and opening has a mark (the room\'s number; D1, W1, O1 for openings) that grid_view kind=plan with marks schedule draws on the plan, one mark for each row, with phases and a removal section for the opening, door and window schedules. All as text or CSV. '
    + 'Do not use for wall or plaster quantities (grid_takeoff). Figures are in the units argument, else the plan\'s display (how its person reads lengths), else metres.',
  args: {
    plan: PLAN_ARG,
    floor: FLOOR_ARG,
    of: { type: 'string', enum: ['rooms', 'openings', 'flats', 'homes', 'mix', 'doors', 'windows', 'finishes', 'fixtures', 'items', 'modules', 'lifts', 'types', 'setout', 'units', 'worktops'], description: 'homes for every home counted once (flats, townhouses, houses) by kind, layout, type and building with net and living area, lifts for the lifts\' zoning table: each car\'s stops, the floors it passes, its travel, the banks and the floors no passenger lift stops at, types for the rooms and blocks that repeat, as types with their count per floor and where each is, modules for the volumetric modules: the module count and the schedule by type, each type with its size, count, gross and net area and its modules by floor, units for each kitchen run\'s units in order with their widths and what they fill, worktops for the worktop cut list: each piece, its corner and straight joints, its sink and hob cut-outs, and the plinth and cornice lengths, fixtures for every fixture and piece of furniture with its kind, room, size, place, turn and the wall it backs onto (as types=fixture), setout for each room\'s fixtures set out from the wall faces (centre line from the side, front from the back, the outlet when known), items for every item, points too (an extinguisher, a camera, an exit), numbered, with its kind, room, place on the plan and facts, and the count of each kind, rooms for the room schedule, openings for one row per door, window and opening, flats for the flats and the unit mix by type, mix for any building\'s units by type in its own words (units, suites, keys, stands), doors or windows for the door or window schedule by type with each type\'s marks, finishes for each room\'s floor, wall, ceiling and skirting finishes with their quantities and each finish\'s total. Grouped by type and size when left out.', examples: ['rooms', 'openings', 'flats', 'doors', 'finishes', 'setout'] },
    types: { type: 'array', description: 'Only these kinds: door, window, opening, or fixture for the toilets, basins, showers, baths and kitchen runs. All of them when left out.', examples: [['door'], ['door', 'opening'], ['fixture']], items: { enum: ['door', 'window', 'opening', 'fixture'] }, minItems: 1, maxItems: 4 },
    frontage: { type: 'boolean', description: 'With of=rooms: also each room\'s frontage, the length of its outline against each neighbouring room and against the outside, longest first (a unit schedule\'s frontage). false when left out.', examples: [true] },
    narrower_than: { type: 'number', length: true, description: 'Only openings narrower than this many metres, for example 0.8.', examples: [0.8, 0.9], minimum: 0.1, maximum: 10 },
    across: { type: 'string', maxLength: 120, description: 'With of=openings or of=doors: a room field or fact of the person\'s own, by name as grid_fields lists it, given for each door on the side it opens from and the side it opens into, by the swing the plan states, with the difference into less from: a pressure cascade (pressure), a cleanliness grade.', examples: ['pressure', 'cleanliness class'] },
    state: stateArg('is the building after the work, with the openings to be demolished listed apart as removals', 'as both'),
    // CMD-78: the openings existing against proposed.
    compare: { type: 'string', maxLength: PATH_MAX, description: say('en', 'tool.schedule.change.compareArg'), examples: ['phase', 'survey', 'survey.json'] },
    units: UNITS_ARG,
    decimal: DECIMAL_ARG,
    format: FORMAT_ARG,
    data: DATA_ARG,
  },
  outputSchema: SCHEDULE_OUTPUT,
  run(args, context) {
    const { loaded: read } = readPlan(context, args['plan'])
    // ARE-75: before or after the work, the plan as it stands then.
    const loaded = loadedFor(read, args['state'])
    const floor = floorArg(loaded.plan, args['floor'])
    const survey = surveyPlan(loaded.plan)
    // MSG-34: the call's language, else the plan's, with the display's decimal mark throughout.
    const language = toolLanguage(context, survey.plan)
    const units = displayFor(args['units'], args['decimal'], survey.plan, language)
    const s = speakerFor(language, units.decimal)
    const told = <A extends Answer>(answer: A): A => withStateLine(answer, stateLine(read.plan, args['state'], s), args['state'], args['format'] === 'csv')
    const of = args['of'] as ScheduleOf | 'fixtures' | 'items' | 'modules' | 'lifts' | 'types' | 'setout' | 'homes' | 'units' | 'worktops' | undefined
    // CMD-74: a room field or fact across each door, for the schedules that list each door.
    if (args['across'] !== undefined && of !== 'openings' && of !== 'doors') throw new ToolRefusal('across goes with of=openings or of=doors, the schedules that list each door.')
    const across = args['across'] === undefined ? undefined : asked(() => doorsAcross(askPlan(survey), args['across'] as string, 'across'))
    // CMD-78: the openings, existing against proposed.
    if (args['compare'] !== undefined) {
      if (of !== 'openings') throw new ToolRefusal(say('en', 'tool.schedule.change.onlyOpenings'))
      if (args['state'] !== undefined) throw new ToolRefusal(say('en', 'tool.schedule.change.noState'))
    }
    if (of !== undefined) {
      const stray = ['types', 'narrower_than'].filter((name) => args[name] !== undefined)
      if (stray.length > 0) throw new ToolRefusal(`of=${of} takes no ${stray.join(' or ')}.`)
      if (args['frontage'] === true && of !== 'rooms') throw new ToolRefusal('frontage goes with of=rooms: it is a column of the room schedule.')
      if (args['compare'] !== undefined) {
        const compared = comparedOpenings(context, args['plan'], read.plan, args['compare'] as string, floor === undefined ? undefined : [floor])
        return openingChangeAnswer(compared.changes, compared.with, compared.file, floor, units, args['format'] === 'csv', s)
      }
      if (of === 'items') return told(itemSchedule(survey, floor, units, args['format'] === 'csv', s))
      if (of === 'setout') return told(setOutSchedule(survey, floor, units, args['format'] === 'csv', s))
      // LVL-33: the volumetric modules, counted and scheduled by type.
      if (of === 'modules') return told(moduleScheduleAnswer(survey.plan, floor, units, args['format'] === 'csv', s))
      // LVL-55: the lifts' stops, the floors they pass and the floors no passenger lift reaches.
      if (of === 'lifts') return told(liftScheduleAnswer(survey.plan, floor, units, args['format'] === 'csv', s))
      // CMD-76: the rooms and blocks that repeat, as types.
      if (of === 'types') return told(typesSchedule(survey, read.plan, floor, units, args['format'] === 'csv', s))
      // CMD-129: every home, by kind, layout, type and building.
      if (of === 'homes') return told(homesScheduleAnswer(survey, units, args['format'] === 'csv', s))
      // CNT-73: a run's units, and its worktop's cut list.
      if (of === 'units' || of === 'worktops') {
        const roomName = (id: string): string => (survey.facts.rooms.has(id) ? q(roomCalled(survey.facts.rooms.get(id)!)) : q(id))
        return told((of === 'units' ? unitSchedule : worktopSchedule)(survey.plan, floor, roomName, units, args['format'] === 'csv', s))
      }
      if (of !== 'fixtures') return told(listSchedule(survey, loaded.plan, of, floor, units, args['format'] === 'csv', s, args['frontage'] === true, across))
    }
    // CNT-45: of=fixtures is the fixtures and furniture alone.
    const types = of === 'fixtures' ? ['fixture' as const] : (args['types'] as ('door' | 'window' | 'opening' | 'fixture')[] | undefined)
    const openingTypes = types?.filter((t): t is 'door' | 'window' | 'opening' => t !== 'fixture')
    const sched = planSchedule(survey, {
      ...(floor === undefined ? {} : { floors: [floor] }),
      ...(openingTypes === undefined ? {} : { types: openingTypes }),
      ...(args['narrower_than'] === undefined ? {} : { narrowerThan: args['narrower_than'] as number }),
    })
    // CNT-12: the fixtures by kind, with the room each stands in. A width says nothing of them.
    const withFixtures = (types === undefined || types.includes('fixture')) && args['narrower_than'] === undefined
    const f = withFixtures ? planFixtures(survey.plan, floor === undefined ? undefined : [floor]) : null
    const roomName = (id: string): string => (survey.facts.rooms.has(id) ? q(roomCalled(survey.facts.rooms.get(id)!)) : id)
    // CNT-67: of=fixtures gives each one's place, turn and the wall it backs onto too.
    const backs = of === 'fixtures' && f !== null && f.rows.length > 0 ? backsOntoById(survey.plan, floor) : null
    const placed = (r: { readonly id: string; readonly at: readonly [number, number]; readonly turn: number }): Record<string, unknown> => (backs === null ? {} : { at: r.at, turn: r.turn, backsOnto: backs.get(r.id) ?? null })
    const fixtureData = f === null || f.rows.length === 0 ? {} : { fixtures: f.rows.map((r) => ({ id: r.id, kind: r.kind, label: r.label, floor: r.floor, room: r.room, size: r.size, height: r.height, ...placed(r) })), fixtureCounts: f.counts }
    const data = { rows: sched.rows, counts: sched.counts, rule: sched.rule, ...fixtureData }
    if (args['format'] === 'csv' && of === 'fixtures') {
      const unit = csvLengthUnit(units)
      const rows = (f?.rows ?? []).map((r) => [r.kind, r.id, r.label, r.floor, r.room === null ? 'no room' : roomName(r.room).replace(/"/g, ''), ...csvLengths(units, [r.at[0], r.at[1]]), r.turn, ...csvLengths(units, [r.size[0], r.size[1], r.height]), backs?.get(r.id) ?? ''])
      return told({ text: csv(['type', 'id', 'label', 'floor', 'room', `x ${unit}`, `y ${unit}`, 'turn', `width ${unit}`, `depth ${unit}`, `height ${unit}`, 'backs onto'], rows), data })
    }
    if (args['format'] === 'csv') {
      // CNT-14: a kind column only when some opening states its kind, so a plan with none is as before.
      const kinds = sched.rows.some((row) => row.kind !== null)
      const rows = sched.rows.flatMap((row) => row.items.map((item) => [row.type, ...(kinds ? [row.kind ?? ''] : []), item.id, ...csvLengths(units, [row.width, row.height, row.sill]), item.floor, roomName(item.between[0]).replace(/"/g, ''), roomName(item.between[1]).replace(/"/g, '')]))
      for (const r of f?.rows ?? []) rows.push([r.kind, ...(kinds ? [''] : []), r.id, ...csvLengths(units, [r.size[0], r.height]), '', r.floor, r.room === null ? 'no room' : roomName(r.room).replace(/"/g, ''), ''])
      const unit = csvLengthUnit(units)
      return told({ text: csv(['type', ...(kinds ? ['kind'] : []), 'id', `width ${unit}`, `height ${unit}`, `sill ${unit}`, 'floor', 'side 1', 'side 2'], rows), data })
    }
    const lines = types?.length === 1 && types[0] === 'fixture' ? [] : sched.rows.map((row) => `${row.count} × ${kindIn(s, row.type, row.kind)} ${s.say('tool.schedule.size', { width: lengthText(row.width, units), height: lengthText(row.height, units) })}${row.type === 'window' ? s.say('tool.schedule.sill', { sill: lengthText(row.sill, units, 'height') }) : ''}: ${row.items.map((item) => `${q(item.id)} (${sideIn(s, roomName(item.between[0]))} ↔ ${sideIn(s, roomName(item.between[1]))})`).join(', ')}`)
    const onlyFixtures = types !== undefined && types.every((t) => t === 'fixture')
    if (lines.length === 0 && !onlyFixtures) lines.push(args['narrower_than'] !== undefined ? s.say('tool.schedule.noneNarrower', { width: num(m(args['narrower_than'] as number)) }) : s.say('tool.schedule.noneOfKind'))
    if (!onlyFixtures) lines.push(s.say('tool.schedule.counts.all', { counts: countsIn(s, sched.counts) }), s.text(sched.rule))
    if (f !== null && (f.rows.length > 0 || onlyFixtures)) {
      lines.push(s.say('tool.schedule.fixtures', { counts: fixtureCountText(f.counts, s) }))
      for (const r of f.rows) {
        const where = r.room === null ? s.say('tool.schedule.item.noRoom') : s.say('tool.schedule.item.inRoom', { room: roomName(r.room) })
        const at = backs === null ? '' : `${s.say('tool.schedule.fixture.place', { x: lengthText(r.at[0], units), y: lengthText(r.at[1], units), turn: num(String(Math.round(r.turn * 100) / 100)) })}${backs.get(r.id) == null ? s.say('tool.schedule.fixture.free') : s.say('tool.schedule.fixture.backsOnto', { wall: q(backs.get(r.id)!) })}`
        lines.push(`  ${r.label} ${q(r.id)} (${r.kind}), ${where}: ${s.say('tool.schedule.fixture.size', { width: lengthText(r.size[0], units), depth: lengthText(r.size[1], units), height: lengthText(r.height, units) })}${at}`)
      }
      if (f.leftOut.length > 0) lines.push(s.say('tool.schedule.leftOut', { ids: f.leftOut.map(q).join(', ') }))
      lines.push(s.text(FIXTURE_RULES.count))
    }
    return told({ text: lines.join('\n'), data })
  },
}

// ---------------------------------------------------------------------------------------------
// CNT-9: grid_fields, grid_find and grid_count, asking across the parts by any field

/** A question's own refusal, as a tool's. */
function asked<T>(run: () => T): T {
  try {
    return run()
  } catch (error) {
    if (error instanceof QueryRefused) throw new ToolRefusal(error.message)
    throw error
  }
}

/** WRT-74: grid_set_facts picks parts by the same arguments, of the kinds that carry facts. */
export const KIND_ARG: ArgSpec = {
  type: 'array',
  description: 'Only these kinds of part: wall, door, window, opening (doorless), room, floor. Every kind when left out.',
  examples: [['door'], ['room'], ['door', 'window']],
  items: { enum: FACT_PART_KINDS },
  minItems: 1,
  maxItems: FACT_PART_KINDS.length,
}

/** CNT-45: grid_fields, grid_find and grid_count ask of the fixtures and furniture too; CMD-53: and the columns. */
const QUERY_KIND_ARG: ArgSpec = {
  ...KIND_ARG,
  description: 'Only these kinds of part: wall, door, window, opening (doorless), room, floor, fixture (a toilet, a bath, a kitchen run), furniture (a bed, a sofa, a table), point (an extinguisher, a camera, an exit), column or bay (a parking bay), or item for every fixture, piece of furniture and point. Every kind when left out.',
  examples: [['door'], ['room'], ['fixture', 'furniture'], ['item'], ['column'], ['bay']],
  items: { enum: [...PART_KINDS, 'item'] },
  maxItems: PART_KINDS.length + 1,
}

export const WHERE_ARG: ArgSpec = {
  type: 'array',
  description: 'Conditions every part must meet, one each: a field or fact, then a test. Tests: "is missing", "is set", = and != (text in any capitals, yes or no), <, <=, > and >= (numbers; a length may give its unit, as 900 mm), and "contains". A part with no value meets only "is missing". Every part when left out.',
  examples: [['fire rating is missing'], ['department = Sales', 'area >= 20'], ['width < 900 mm']],
  items: { maxLength: 200 },
  minItems: 1,
  maxItems: 20,
}

/** VEW-91: two levels, "low high", each in metres or with its unit; refused naming the argument. */
function levelsArg(text: string): [number, number] {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal('levels takes two levels, "low high", from the ground floor\'s floor level, in metres or with a unit: "-2 -0.5".')
  if (parts.length !== 2) throw refused
  const read = (part: string): number => {
    try {
      const value = /^[-+]?(\d+\.?\d*|\.\d+)$/.test(part) ? Number(part) : readLength(part)
      if (!Number.isFinite(value)) throw refused
      return value
    } catch (error) {
      if (error instanceof LengthRefused) throw refused
      throw error
    }
  }
  return [read(parts[0]!), read(parts[1]!)]
}

export const ROOM_IN_ARG: ArgSpec = {
  type: 'string',
  id: true,
  description: 'Only what belongs to this room, by id: the room itself, the walls beside it, the doors, windows and openings into it and the items and columns standing in it.',
  examples: ['kitchen', 'office-2'],
}

/** The kinds a call asked for, or every kind. */
const kindsOf = (args: Record<string, unknown>): readonly PartKind[] | undefined => {
  const kinds = args['kind'] as Array<PartKind | 'item'> | undefined
  // ARE-67: item is every fixture and piece of furniture.
  return kinds === undefined ? undefined : [...new Set(kinds.flatMap((kind): PartKind[] => (kind === 'item' ? ['fixture', 'furniture', 'point'] : [kind])))]
}

function partsWord(kinds: readonly PartKind[] | undefined, n: number): string {
  const plural: Record<PartKind, string> = { wall: 'walls', door: 'doors', window: 'windows', opening: 'doorless openings', room: 'rooms', floor: 'floors', fixture: 'fixtures', furniture: 'pieces of furniture', point: 'points', column: 'columns', site: 'site things', bay: 'bays', lot: 'lots' }
  const one: Record<PartKind, string> = { wall: 'wall', door: 'door', window: 'window', opening: 'doorless opening', room: 'room', floor: 'floor', fixture: 'fixture', furniture: 'piece of furniture', point: 'point', column: 'column', site: 'site thing', bay: 'bay', lot: 'lot' }
  if (kinds !== undefined && kinds.length === 1) return `${n} ${n === 1 ? one[kinds[0]!] : plural[kinds[0]!]}`
  return `${n} part${n === 1 ? '' : 's'}`
}

/** A value in an answer's words: text quoted, a measure with its unit. */
function valueText(field: Field, value: Value, units?: Display): string {
  if (value === null || (Array.isArray(value) && value.length === 0)) return 'not stated'
  if (typeof value === 'string') return q(value)
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  // VEW-80: coordinates as the data gives them.
  if (isCoordinates(value)) return JSON.stringify(value)
  if (typeof value !== 'number') return (value as readonly string[]).map(q).join(', ')
  const unit = unitOf(field)
  // CNT-57: an area in the plan's area unit, as grid_areas prints it.
  if (unit === 'm²' && units !== undefined && shownAreaUnit(units) !== 'm2') return areaText(value, units)
  return unit === 'm' ? `${value.toFixed(3)} m` : unit === 'm²' ? `${value.toFixed(2)} m²` : String(shown(value))
}

/** What grid_view takes to show these parts, picked out, on the floor that holds most of them. */
function viewOf(asked: Asked, ids: readonly string[], extra: Record<string, unknown> = {}): { view: Record<string, unknown>; floors: string[] } {
  const floorOf = new Map(asked.parts.map((p) => [p.id, p.floor] as const))
  const count = new Map<string, number>()
  for (const id of ids) count.set(floorOf.get(id) ?? 'ground', (count.get(floorOf.get(id) ?? 'ground') ?? 0) + 1)
  const floors = [...count.keys()]
  const most = floors.sort((a, b) => count.get(b)! - count.get(a)!)[0]
  return { view: { kind: 'plan', ...(most === undefined ? {} : { floor: most }), ...extra }, floors: [...count.keys()] }
}

/** WRT-74: how a fact is set, so the agent finds the tool from the question it asks first. */
const SET_FACTS_LINE = 'Set facts and a room\'s number with grid_set_facts (set, unset, number), on parts by id or picked as grid_find picks them; or on a room\'s line in rooms text: number "2.03", dept "ED", facts department=Sales capacity=4.'

const fieldsTool: GridTool = {
  name: 'grid_fields',
  title: 'What can be asked of the plan',
  hint: 'read',
  description:
    'Use this when you are about to find, count or sum parts of the plan and need the names to ask by: which fields Grid works out for each kind of part (area, width, height, the rooms beside a wall), with their units, and which facts of the person\'s own the parts carry (a fire rating, a department, a head count), with how many parts carry each and their values. '
    + 'Call it once before grid_find or grid_count on a plan you have not asked of yet. To record a fact or a room number the person gives, use grid_set_facts. Do not use for the answer itself (grid_find, grid_count), for areas (grid_areas) or for a door schedule (grid_schedule). Units are metres and square metres.',
  args: {
    plan: PLAN_ARG,
    kind: QUERY_KIND_ARG,
  },
  outputSchema: objectSchema({
    kinds: listSchema(objectSchema({ kind: STRING, count: NUMBER })),
    fields: listSchema(objectSchema({ name: STRING, type: STRING, unit: { type: ['string', 'null'] }, kinds: listSchema(STRING), from: STRING, about: STRING, count: NUMBER, values: listSchema(STRING) }, ['name', 'type', 'unit', 'kinds', 'from', 'about'])),
    facts: listSchema(objectSchema({ name: STRING, type: STRING, unit: { type: ['string', 'null'] }, kinds: listSchema(STRING), from: STRING, count: NUMBER, values: listSchema(STRING), shadowed: { type: 'boolean' } }, ['name', 'type', 'kinds', 'count', 'values'])),
    rule: STRING,
    setBy: STRING,
  }),
  run(args, context) {
    const { survey, file } = load(context, args['plan'])
    const ask = askPlan(survey, { items: true, columns: true, site: true, bays: true, houses: houseReader(context), occupants: readHeadcounts(projectOf(context), file, survey.plan) })
    const kinds = kindsOf(args)
    const counts = PART_KINDS.filter((k) => kinds === undefined || kinds.includes(k)).map((kind) => ({ kind, count: ask.parts.filter((p) => p.kind === kind).length }))
    // CNT-57: the groups the rooms state (room type, tenure, flat type), each with its values.
    const groupValues = roomGroupValues(ask)
    const fields = GRID_FIELDS.filter((f) => kinds === undefined || f.kinds.some((k) => kinds.includes(k))).map((f) => {
      const stated = groupValues.get(f.name)
      return stated === undefined ? f : { ...f, count: stated.count, values: stated.values }
    })
    const facts = factInfos(ask, kinds)
    const lines = [
      `Parts: ${counts.map((c) => `${c.count} ${c.kind}${c.count === 1 ? '' : 's'}`).join(', ')}.`,
      `Fields Grid states or works out: ${fields.map((f) => `${f.name}${f.unit === null ? '' : ` (${f.unit})`} for ${f.kinds.length === PART_KINDS.length ? 'every part' : f.kinds.join(', ')}${'values' in f ? ` (on ${f.count} room${f.count === 1 ? '' : 's'}: ${f.values.map(q).join(', ')})` : ''}`).join('; ')}.`,
      facts.length === 0
        ? 'No part carries a fact of the person\'s own.'
        : `Facts of the person's own: ${facts.map((f) => `${q(f.name)} (${f.type}, on ${f.count} ${f.kinds.join(' and ')} part${f.count === 1 ? '' : 's'}${f.values.length > 0 ? `; ${f.values.map(q).join(', ')}` : ''}${f.shadowed ? `; ask it as ${q(`properties.${f.name}`)}` : ''})`).join('; ')}.`,
      'Ask with grid_find (which parts, with only the fields you name) or grid_count (how many, and sums, by a field), naming fields and facts as listed here.',
      SET_FACTS_LINE,
      QUERY_RULE,
    ]
    return { text: lines.join('\n'), data: { kinds: counts, fields, facts, rule: QUERY_RULE, setBy: SET_FACTS_LINE } }
  },
}

const findTool: GridTool = {
  name: 'grid_find',
  title: 'Find parts by their fields and facts',
  hint: 'read',
  description:
    'Use this when the person asks which parts of the plan have, lack or match something (parking bays and column totals: grid_takeoff): "which doors have no fire rating", "rooms of the Sales department", "windows lower than 900 mm", "walls rated EI 60 on the first floor". '
    + 'It returns the ids of the walls, doors, windows, openings, rooms, floors, fixtures, furniture or columns (kind=fixture, kind=furniture: "the beds in the plan", "every WC on the first floor"; kind=column, where room use = meeting: "the columns in the meeting rooms"; kind=bay, where bay kind = ev: "the EV bays") that meet every condition, with only the fields you name, and a view argument to pass to grid_view so they are shown picked out. Facts of the person\'s own are as the plan gives them: Grid checks nothing against them. '
    + 'A door reads the rooms on its two sides by its swing: from room, into room, and any room field or fact through it as from.<name>, into.<name> and across.<name> (into less from): "doors where across.pressure < 10". '
    + 'Call grid_fields first for the names. Do not use for how many or how much by group (grid_count), for areas (grid_areas) or for a door schedule (grid_schedule). Lengths are metres, areas square metres.',
  args: {
    plan: PLAN_ARG,
    kind: QUERY_KIND_ARG,
    floor: FLOOR_ARG,
    room: ROOM_IN_ARG,
    where: WHERE_ARG,
    fields: { type: 'array', description: 'The fields and facts to give for each part found, by name, as grid_fields lists them. Only the ids when left out.', examples: [['fire rating'], ['name', 'area', 'department']], items: { maxLength: 120 }, minItems: 1, maxItems: 30 },
    limit: { type: 'number', description: 'The most parts to list; count still counts them all. 500 when left out.', examples: [100, 500], minimum: 1, maximum: 5000 },
    state: stateArg('finds among every part of both, each with its phase, as a question about the phase field does', 'among the parts after the work, unless the question is about the phase'),
  },
  outputSchema: objectSchema({
    count: NUMBER,
    ids: listSchema(STRING),
    rows: listSchema({ type: 'object' }),
    fields: listSchema(STRING),
    more: NUMBER,
    floors: listSchema(STRING),
    view: { type: 'object' },
    rule: STRING,
  }),
  run(args, context) {
    const { survey, stated, floor, asRead, file } = load(context, args['plan'], args['floor'], args['state'])
    const room = args['room'] === undefined ? undefined : roomArg(stated, args['room'])
    // ARE-75: read in a state, it says so, and its view draws that state.
    const state = args['state'] as string | undefined
    return withStateLine(asked(() => {
      const ask = askPlan(survey, { items: true, columns: true, site: true, bays: true, stated, houses: houseReader(context), occupants: readHeadcounts(projectOf(context), file, stated) })
      const kinds = kindsOf(args)
      const fields = ((args['fields'] as string[] | undefined) ?? []).map((name, i) => fieldOf(ask, name, `fields item ${i + 1}`))
      const found = select(ask, {
        fields,
        ...(kinds === undefined ? {} : { kinds }),
        ...(floor === undefined ? {} : { floor }),
        ...(room === undefined ? {} : { room }),
        ...(args['where'] === undefined ? {} : { where: args['where'] as string[] }),
        ...(state === 'both' ? { bothStates: true } : {}),
      })
      const limit = Math.floor((args['limit'] as number | undefined) ?? 500)
      const listed = found.slice(0, limit)
      const rows = listed.map((part) => ({ id: part.id, ...Object.fromEntries(fields.map((field) => [fieldName(field), shown(ask.value(part, field))])) }))
      const ids = listed.map((p) => p.id)
      const { view, floors } = viewOf(ask, ids, { highlight: ids.slice(0, 2000) })
      const shownLines = listed.slice(0, 30).map((part) => `  ${part.kind} ${q(part.id)}${fields.length === 0 ? '' : `: ${fields.map((field) => `${q(fieldName(field))} ${valueText(field, ask.value(part, field))}`).join(', ')}`}`)
      const lines = [
        found.length === 0 ? `No part meets ${args['where'] === undefined ? 'the question' : 'every condition'}.` : `Found ${partsWord(kinds, found.length)}${found.length > limit ? `, the first ${limit} listed` : ''}:`,
        ...shownLines,
        ...(listed.length > 30 ? [`  … and ${listed.length - 30} more in the data.`] : []),
        ...(found.length === 0 ? [] : [`To see them picked out, pass view to grid_view${floors.length > 1 ? `: they are on ${floors.length} floors, so draw each floor in turn` : ''}.`]),
        ...takeoffPointer(survey.plan, floor, state),
        QUERY_RULE,
      ]
      return { text: lines.join('\n'), data: { count: found.length, ids, rows, fields: fields.map(fieldName), more: Math.max(0, found.length - limit), floors, view: state === undefined ? view : { ...view, state }, rule: QUERY_RULE } }
    }), stateLine(asRead, state, ENGLISH_SPEAKER), state)
  },
}

const countTool: GridTool = {
  name: 'grid_count',
  title: 'Count and sum parts by group',
  hint: 'read',
  description:
    'Use this when the person asks how many or how much, grouped by a field or a fact of their own (parking bays per floor, and column sizes: grid_takeoff): "area per department", "how many doors of each fire rating", "head count by floor", "total window width on each floor", "how many beds in each room" (kind=furniture, by item kind or room), "how many extinguishers on each floor" (kind=point, where item kind = extinguisher, by floor), "how many basins in each toilet" (kind=fixture, where item kind = basin, by room), "columns by room" (kind=column, by room), "bays of each kind" (kind=bay, by bay kind). '
    + 'It groups the parts that meet every condition by the field named in by, and gives each group its count, the sum of each field named in sum, and its ids, with a view argument to pass to grid_view so each group is shown in its own colour. Facts of the person\'s own are as the plan gives them: Grid checks nothing against them. '
    + 'A door groups by a room field or fact through it, as grid_find names it: by across.pressure. '
    + 'then_by splits each group again, so "area per department per floor" is by=department then_by=floor sum=[area]; per divides each sum by the group\'s total of another field, so "m² per seat" is sum=[area] per=seats and "m² per person" sum=[area] per=occupants (the people the occupancy file seats in each room, counted, never named). A sum names the text values it could not add. A date written 2026-05-01 is compared as a date in where. '
    + 'Rooms are counted as grid_areas counts them, so an area sum is its net: a zone with its room, a stair or lift drawn on floor after floor once, on the floor it rises from (stairs=per floor counts it on each floor), and no void or outdoor space; the answer lists each room left out, with why. '
    + 'Call grid_fields first for the names. Do not use for the list of parts itself (grid_find), for the plan\'s areas by use (grid_areas) or for a door schedule (grid_schedule). Areas are square metres, lengths metres.',
  args: {
    plan: PLAN_ARG,
    kind: QUERY_KIND_ARG,
    floor: FLOOR_ARG,
    room: ROOM_IN_ARG,
    where: WHERE_ARG,
    by: { type: 'string', maxLength: 120, description: 'The field or fact to group by, by name, as grid_fields lists it: one group per value, and one for the parts that state none. Rooms group by room type (type; on a plan whose rooms state none, type is the repeat type), the repeat type Grid finds for rooms and blocks that repeat (repeat type, as grid_schedule of=types names them), tenure, flat or flat type, or by a fact of the person\'s own such as a household, department or zone (set with grid_set_facts). An area groups as it prints. One group of all of them when left out.', examples: ['department', 'type', 'repeat type', 'household', 'fire rating', 'phase'] },
    sum: { type: 'array', description: 'Fields or facts of numbers to add up in each group, by name: area, width, head count.', examples: [['area'], ['area', 'head count']], items: { maxLength: 120 }, minItems: 1, maxItems: 10 },
    then_by: { type: 'string', maxLength: 120, description: 'A second field or fact to split each group of by into, named as by is: a two-way table, each cell counted and summed as a group is. Only with by.', examples: ['floor', 'use'] },
    per: { type: 'string', maxLength: 120, description: 'A field or fact of numbers to divide each sum by, per group and in all: seats, desks, occupants, head count. Only with sum.', examples: ['seats', 'occupants'] },
    stairs: { type: 'string', enum: ['once', 'per floor'], description: 'once counts a stair or lift drawn as a room on floor after floor once, on the floor it rises from, as grid_areas does; per floor counts its room on every floor, with its area. once when left out.', examples: ['once', 'per floor'] },
  },
  outputSchema: objectSchema({
    by: { type: ['string', 'null'] },
    groups: listSchema(objectSchema({ value: {}, count: NUMBER, sums: { type: 'object' }, missing: { type: 'object' }, ids: listSchema(STRING), ratios: { type: 'object' }, split: listSchema(objectSchema({ value: {}, count: NUMBER, sums: { type: 'object' }, missing: { type: 'object' }, ids: listSchema(STRING), ratios: { type: 'object' } }, ['value', 'count'])) }, ['value', 'count', 'sums', 'missing', 'ids'])),
    total: objectSchema({ count: NUMBER, sums: { type: 'object' }, missing: { type: 'object' }, ratios: { type: 'object' } }, ['count', 'sums', 'missing']),
    thenBy: { type: ['string', 'null'] },
    per: { type: ['string', 'null'] },
    notNumbers: { type: 'object' },
    notCounted: listSchema(objectSchema({ id: STRING, floor: STRING, why: STRING, with: objectSchema({ floor: STRING, room: STRING }) }, ['id', 'floor', 'why'])),
    stairs: STRING,
    units: { type: 'object' },
    view: { type: 'object' },
    rule: STRING,
  }),
  run(args, context) {
    const { survey, stated, floor, file } = load(context, args['plan'], args['floor'])
    const room = args['room'] === undefined ? undefined : roomArg(stated, args['room'])
    return asked(() => {
      const ask = askPlan(survey, { items: true, columns: true, site: true, bays: true, stated, houses: houseReader(context), occupants: readHeadcounts(projectOf(context), file, stated) })
      const kinds = kindsOf(args)
      const by = args['by'] === undefined ? null : fieldOf(ask, args['by'] as string, 'by')
      const sums = ((args['sum'] as string[] | undefined) ?? []).map((name, i) => fieldOf(ask, name, `sum item ${i + 1}`))
      checkSums(ask, sums)
      // CMD-94: a second field to split each group by, and a field to divide each sum by.
      if (args['then_by'] !== undefined && by === null) throw new ToolRefusal('then_by splits each group of by: name by too, as by=department then_by=floor.')
      if (args['per'] !== undefined && sums.length === 0) throw new ToolRefusal('per divides each sum: name sum too, as sum=["area"] per=seats.')
      const thenBy = args['then_by'] === undefined ? null : fieldOf(ask, args['then_by'] as string, 'then_by')
      const per = args['per'] === undefined ? null : fieldOf(ask, args['per'] as string, 'per')
      if (per !== null && !['number', 'mixed'].includes(fieldType(ask, per))) throw new ToolRefusal(`per names ${q(fieldName(per))}, which holds no numbers: name a field or fact of numbers, such as seats or occupants.`)
      const picked = select(ask, {
        fields: [...(by === null ? [] : [by]), ...(thenBy === null ? [] : [thenBy])],
        ...(kinds === undefined ? {} : { kinds }),
        ...(floor === undefined ? {} : { floor }),
        ...(room === undefined ? {} : { room }),
        ...(args['where'] === undefined ? {} : { where: args['where'] as string[] }),
      })
      // CNT-8: a zone's floor and facts are its room's to count, so a zone is counted in no group.
      // CNT-27: nor is any room grid_areas' net counts in no figure: a stair or lift room over the
      // lowest of its shaft (unless stairs=per floor), a void, outdoor space.
      const perFloor = args['stairs'] === 'per floor'
      const leftOut = (part: Part): RoomNotCounted | null => {
        if (part.zoneOf !== undefined) return { why: 'zone' }
        const c = ask.counting(part)
        return c === null || (perFloor && c.why === 'shaft') ? null : c
      }
      const found = picked.filter((part) => leftOut(part) === null)
      const zones = picked.filter((part) => part.zoneOf !== undefined)
      const notCountedParts = picked.flatMap((part) => {
        const c = leftOut(part)
        return c === null ? [] : [{ id: part.id, floor: part.floor, ...c }]
      })
      const others = notCountedParts.filter((p) => p.why !== 'zone')
      const shafts = perFloor ? found.filter((part) => ask.counting(part)?.why === 'shaft') : []
      // CNT-57: an area groups and prints in the plan's area unit, to the figure it prints.
      const display = displayFor(undefined, undefined, survey.plan)
      const ratioed = <G extends { ids: readonly string[]; sums: Readonly<Record<string, number>> }>(group: G): G & { ratios?: Record<string, number | null> } =>
        per === null ? group : { ...group, ratios: ratiosOf(ask, found, group.ids, group.sums, per) }
      const plain = groupParts(ask, found, by, sums, display.area)
      const split = thenBy === null ? null : splitGroups(ask, found, plain, thenBy, sums, display.area)
      const groups = plain.map((g, i) => ({ ...ratioed(g), ...(split === null ? {} : { split: split[i]!.split.map(ratioed) }) }))
      const [counted] = groupParts(ask, found, null, sums)
      const total = counted === undefined ? undefined : ratioed(counted)
      const notNumbers = textInSums(ask, found, sums)
      const units = Object.fromEntries(sums.map((field) => [fieldName(field), unitOf(field)]))
      const sumText = (group: { sums: Readonly<Record<string, number>>; missing: Readonly<Record<string, number>>; ratios?: Readonly<Record<string, number | null>> }): string =>
        sums.map((field) => {
          const name = fieldName(field)
          const missing = group.missing[name] ?? 0
          const ratio = per === null ? undefined : group.ratios?.[name]
          return `${q(name)} ${valueText(field, group.sums[name] ?? 0, display)}${missing > 0 ? ` (${missing} with none)` : ''}${per === null ? '' : `, ${ratio === null || ratio === undefined ? 'none' : valueText(field, ratio, display)} per ${q(fieldName(per))}`}`
        }).join(', ')
      const groupLine = (field: Field, g: { value: Value; count: number; sums: Readonly<Record<string, number>>; missing: Readonly<Record<string, number>>; ratios?: Readonly<Record<string, number | null>> }, indent: string): string =>
        `${indent}${g.value === null ? 'not stated' : valueText(field, g.value, display)}: ${partsWord(kinds, g.count)}${sums.length === 0 ? '' : `, ${sumText(g)}`}`
      const lines = by === null
        ? []
        : [`By ${q(fieldName(by))}${thenBy === null ? '' : `, then by ${q(fieldName(thenBy))}`}:`, ...groups.slice(0, 40).flatMap((g) => [groupLine(by, g, '  '), ...(thenBy === null || g.split === undefined ? [] : g.split.slice(0, 20).map((cell) => groupLine(thenBy, cell, '    ')))]), ...(groups.length > 40 ? [`  … and ${groups.length - 40} more groups in the data.`] : [])]
      lines.push(`In all: ${partsWord(kinds, found.length)}${sums.length === 0 || total === undefined ? '' : `, ${sumText(total)}`}.`)
      for (const [name, values] of Object.entries(notNumbers)) lines.push(`Not added to ${q(name)}, as text: ${values.slice(0, 12).map((v) => `${q(v.value)} (${v.count})`).join(', ')}${values.length > 12 ? ', …' : ''}.`)
      if (zones.length > 0) lines.push(`Not counted: ${zones.length === 1 ? 'a zone' : `${zones.length} zones`} of a room, counted with the room: ${zones.slice(0, 20).map((p) => q(p.id)).join(', ')}${zones.length > 20 ? ', …' : ''}. grid_find lists ${zones.length === 1 ? 'it' : 'them'}.`)
      if (others.length > 0) {
        const kinds = (['shaft', 'void', 'outdoor', 'outside'] as const).flatMap((why) => {
          const these = others.filter((p) => p.why === why)
          if (these.length === 0) return []
          const [one, many] = NOT_COUNTED_WORDS[why]
          return [`${these.length} ${these.length === 1 ? one : many} (${these.slice(0, 20).map((p) => q(p.id)).join(', ')}${these.length > 20 ? ', …' : ''})`]
        })
        lines.push(`Not counted, as grid_areas counts them: ${kinds.join('; ')}.${others.some((p) => p.why === 'shaft') ? ' stairs=per floor counts each floor\'s stair and lift rooms.' : ''}`)
      }
      if (shafts.length > 0) lines.push(`Stairs and lifts are counted on every floor they are drawn on (stairs=per floor): an area sum holds ${shafts.length} stair or lift room${shafts.length === 1 ? '' : 's'} that grid_areas' net counts once, with the lowest room of ${shafts.length === 1 ? 'its' : 'their'} shaft.`)
      const colour = by?.from === 'yours' && (args['by'] as string).trim().toLowerCase().startsWith('properties.')
        ? `properties.${by.name}`
        : by === null ? undefined : fieldName(by)
      const { view, floors } = viewOf(ask, found.map((p) => p.id), colour === undefined ? { highlight: found.slice(0, 2000).map((p) => p.id) } : { colour })
      if (found.length > 0) lines.push(`To see ${by === null ? 'them picked out' : 'each group in its own colour'}, pass view to grid_view${floors.length > 1 ? `: they are on ${floors.length} floors, so draw each floor in turn` : ''}.`)
      lines.push(...takeoffPointer(survey.plan, floor, undefined), QUERY_RULE)
      return {
        text: lines.join('\n'),
        data: {
          by: by === null ? null : fieldName(by),
          groups,
          total: total === undefined ? { count: 0, sums: Object.fromEntries(sums.map((f) => [fieldName(f), 0])), missing: {} } : { count: total.count, sums: total.sums, missing: total.missing, ...(total.ratios === undefined ? {} : { ratios: total.ratios }) },
          thenBy: thenBy === null ? null : fieldName(thenBy),
          per: per === null ? null : fieldName(per),
          notNumbers,
          units,
          notCounted: notCountedParts,
          stairs: perFloor ? 'per floor' : 'once',
          view,
          rule: QUERY_RULE,
        },
      }
    })
  },
}

// ---------------------------------------------------------------------------------------------
// grid_measure

/** A room's height in words (ARE-10), with where it comes from. */
function heightText(height: RoomHeight, L: (v: number) => string): string {
  const { value, walls } = height
  if (height.from === 'ceiling' && height.ceiling !== undefined) return english(said('measure.height.ceiling', { lowest: L(height.ceiling.lowest), highest: L(height.ceiling.highest) }))
  if (height.from === 'roof' && height.roof !== undefined) return `Height ${L(height.roof.lowest)} to ${L(height.roof.highest)}, under the roof its floor states; the plan states none for the room.`
  if (value === null || walls === null) {
    return value === null ? 'Height not known: the plan states none for the room and no solid wall bounds it.' : `Height ${L(value)}, as the plan states for the room. No solid wall bounds it.`
  }
  const span = walls.high - walls.low < tolerance('joint') ? L(walls.low) : `${L(walls.low)} to ${L(walls.high)}`
  if (height.from === 'room') return `Height ${L(value)}, as the plan states for the room. Its walls stand ${span}.`
  if (height.from === 'walls') return `Height ${L(value)}, the height of its walls; the plan states none for the room.`
  return `Height ${L(value)}, the lowest of its walls: ${walls.lowest.map(q).join(', ')}, the others up to ${L(walls.high)}. The plan states none for the room.`
}

/** A thing named in a measure between two, made ready to measure, with how to name it in the answer. */
function thingOf(survey: Survey, named: ReturnType<typeof thingArg>): { thing: Thing; label: string } {
  const { plan } = survey
  if (named.kind === 'room') {
    const room = survey.byId.get(named.id)
    if (!room || room.polygon.length < 3) throw new ToolRefusal(`Room ${q(named.id)} has no outline Grid can measure; grid_check says why.`)
    return { thing: roomThing(room), label: `room ${q(roomCalled(room.facts))}` }
  }
  if (named.kind === 'wall') return { thing: wallThing(plan.walls.find((w) => w.id === named.id)!), label: `wall ${q(named.id)}` }
  // WRT-90: one of the site's things, on the ground floor's plan it is drawn on.
  if (named.kind === 'site') {
    const site = (plan.site?.things ?? []).find((t) => t.id === named.id)!
    const ground = (planFloors(plan).find((f) => f.level === 0) ?? planFloors(plan)[0])?.id ?? 'ground'
    const thing = siteThingThing(site, ground)
    if (thing === null) throw new ToolRefusal(`Site thing ${q(site.id)} holds a number Grid cannot draw, so it cannot be measured.`)
    return { thing, label: `${SITE_THING_WORDS[site.kind][0]} ${q(site.id)}` }
  }
  // ARE-118: a parking bay, by its footprint, named by its number when it states one.
  if (named.kind === 'bay') {
    const bay = (plan.bays ?? []).find((b) => b.id === named.id)!
    if (!soundBays(plan).includes(bay)) throw new ToolRefusal(`Bay ${q(bay.id)} is left out of the drawing, so Grid cannot measure it; grid_check says why.`)
    return { thing: bayThing(bay), label: bay.number === undefined ? `bay ${q(bay.id)}` : `bay ${q(bay.number)} (${q(bay.id)})` }
  }
  if (named.kind === 'item') {
    const item = (plan.items ?? []).find((i) => i.id === named.id)!
    const fixture = planFixtures(plan).rows.find((row) => row.id === item.id)
    if (!fixture) throw new ToolRefusal(`Item ${q(item.id)} is left out of the drawing, so Grid cannot measure it; grid_check says why.`)
    return { thing: itemThing(item), label: `${fixture.label} ${q(item.id)}` }
  }
  const opening = plan.openings.find((o) => o.id === named.id)!
  const wall = plan.walls.find((w) => w.id === opening.wall)
  if (!wall) throw new ToolRefusal(`The wall of ${opening.type} ${q(opening.id)} is not in the plan; grid_check says so.`)
  return { thing: openingThing(opening, wall), label: `${opening.type} ${q(opening.id)}` }
}

/** CMD-51: the measures that need a room, refused without one before the plan is read. */
const MEASURES_OF_A_ROOM: ReadonlySet<string> = new Set(['room', 'use', 'frontage', 'fit', 'route', 'capacity', 'sides'])

function needsRoom(what: string): ToolRefusal {
  return new ToolRefusal(`what=${what} needs room: a room id.`)
}

const measureTool: GridTool = {
  name: 'grid_measure',
  title: 'Measure rooms, walls, distances and ways through',
  hint: 'read',
  description:
    'Use this when the person asks about wheelchair, step-free or accessible access: what=access gives every door\'s clear width, each corridor\'s narrowest point, each room\'s turning space and the steps on the way in, in one call, so never piece it together from route, use and fit (grid_sheet layout=access prints it, grid_view marks access draws it). Also when the person asks will something fit, how wide, long or high a room is, how long a wall is, how far a door is from a corner or one wall from another, can a wheelchair turn, is the way wide enough, which doors or rooms are narrower than their own figure, or how to get from one room to another. '
    + 'For how many ways out an assembly building or a large hall has, and the longest walk to them, call grid_measure with {"what":"exits"}: every floor stated as an assembly building and every hall of Grid\'s own size, or one room with room. '
    + 'For travel distance or walking distance to the nearest exit on an escape or evacuation route, call grid_measure with {"what":"route","room":"bed1","to":"outside"}; from a point, with x and y and no room; from the farthest point of a room, or of every room on a floor (no room, floor), with start "farthest point", never a straight line worked out by hand; through rooms in a set order (a gallery visit), with via, the rooms in order: one call gives the whole walk, each leg and any room a leg goes through before its turn. '
    + 'what=room gives a room\'s inside sizes, side by side, its height and the widest circle it holds; what=between gives the clear distance from one wall, door, window, opening, fixture, room, site thing (a fence, a pool, the beach) or parking bay (from) to another (to) or to a point (x, y), between their faces as a tape measures it, so a door\'s distance from the inside corner is between the door and the wall at the corner, and the gap between two fixtures is between their edges; what=wall gives a wall\'s length on its centre line and the length of its face in each room; what=fit says whether a box (width × depth) or a circle (diameter) fits and where; what=route gives the way from room to room, on one floor or up and down the plan\'s stairs to another (by a lift only when no stair joins them), or to "outside", with every door on it and the narrowest one, how far it is walked and each room\'s share, and always whether a body or a trolley gets through (width, such as 0.7 for a wheelchair; Grid\'s own 0.9 m indicator, said so, when left out), measuring each doorway\'s clear width and the way through each room clear of its fixtures, and another way when the shortest is too narrow; with avoid or keep_to, the way that keeps out of rooms, uses or groups (a consulting room, every room of a zone), beside the way it would have taken; with compare, other routes beside it and the rooms two or more of them pass, so "do these routes cross" is one call; with to a site thing (a pool), another building or a door out, the walk out, along the site\'s paths and in again, with a walking time (speed); what=use gives a room\'s use indicators: the turning circle its free floor holds, each doorway\'s clear width, the way through between its doorways, the floor in front of and beside each fixture, and any window a fixture stands in front of, each set against the person\'s figure (width, diameter, clearance) or Grid\'s own indicator, and said to be one; what=narrow lists the doors and openings narrower than under, and the rooms whose widest circle is less than under (use corridor: corridors); what=corridors gives each corridor\'s narrowest width against under or the brief; what=facing says which way each room, outside wall and window faces by the north the plan states, so "which rooms face east" or "is the kitchen south-facing" (a plan that states no north is answered with north as the top of the drawing, and says so); what=sun gives "which rooms get the sun" as a table per room, of geometry and not a daylight result: each window wall\'s way and bearing, the window area against the floor area, and the room\'s depth from each window wall, square to it; with date (YYYY-MM-DD) and the site\'s latitude and longitude it works the sun out (CNT-58): at time, or over hours (and from date to until), its compass bearing and height, sunrise, solar noon and sunset, which faces of each building (from the floors\' outlines, a courtyard\'s sides too) it is on and for how long, how much of each face\'s foot is in another\'s shadow, and the share of each open outdoor space, paving, pool and any patch named in areas (a planting bed) in sun, so the noon sun on a courtyard is never worked out by hand; grid_view with sun draws the shadow plan; what=site gives the plot: how far the building\'s outside face stands from each edge of the site\'s boundary against the set-back the person asked for ("1.00 m from the east boundary; you asked for 3.00 m"), how far each face is from the edge in front of it, and the plot coverage, the share of the plot the building covers, and each pond or lake (grid_change_site kind=water): its area, shoreline, shelf band, area inside the top of its bank and its volumes, with levels the volume between two levels; what=access gives the accessibility measurements, as numbers: for the rooms and routes the plan marks as needing to be accessible (accessible), or every room, each door\'s hole and clear width, each corridor at its narrowest, each room\'s turning space, and the way in from the entrance with every step on it and its height, set only against the person\'s own figures from the brief (grid_write_brief), each said as theirs, and what it did not look at; what=figures sets the figure packs in figure-packs/ beside the plan (a document\'s door, corridor, turning, step, ceiling and exit door figures with their clauses) against the plan, each said as not yet checked until a named person has checked it, a pack only in its places and where adopted, and with name sample-access or sample-small-home Grid\'s invented samples; what=access against=brief gives only what falls short of the brief, one list, each with its part, floor, measured, target, short by and place, read from the brief\'s own lines so it never disagrees with them; what=library lists the library grid_place_item places from (CNT-20): each fixture\'s, piece of furniture\'s and typical room\'s name, size, height and the clear floor it keeps, from Grid\'s own sizes, the office\'s files in the library folder beside the plan and the plan\'s own, and with name one entry; what=fit with name instead of width and depth fits that entry, an item with the clear floor it keeps in front or a typical room, the same size every time; what=seats counts the seats, desks and covers the furniture gives, for the plan, each floor, each room and each zone (with room, one room or zone and its pieces), and each raked room\'s rows (a room\'s rake, set with grid_set: each row\'s level, depth and width, the seats on it and the seats its width has room for), so "how many seats", "desks per zone" or "how many covers" is never counted by hand; what=shelving gives the shelf metres the shelving gives (CNT-68), each run\'s length times its shelves times its sides (2 for double-sided), for the plan, each floor, each room and each zone (with room, one room or zone and its runs), and names a run that states no shelves; what=deck counts each deck (grid_add_item name=deck) as drawn: its board area and boards, its joists, its posts, each edge\'s length against the building or open, the open edges for a fascia and for a railing, and its steps\' risers, treads and reach, so a deck\'s takeoff is never worked out by hand; what=frontage gives a shop\'s floor (room) in bands of depth from its frontage, A, B, C and the rest, in m² and sq ft: the frontage on the wall named, else on the wall it opens through most, at depth (Grid\'s own 6.1 m, 20 ft, when left out) in bands bands (3), measured and never weighted; what=activity gives the activity zone in front of each fixture (ARE-73), a box on its centre line as deep as front and as wide as width, per kind (per_kind, such as a WC\'s 0.7 m front and 0.8 m width) or for every kind (clearance, width), else the item\'s own clearance, its library entry or Grid\'s own indicator: the clear depth, the clear width to each side of the centre line by compass, what stands in it, the doors that swing into it and the zones it overlaps, a run of units side by side as one zone, in one room (room) or every room, only the zones short or with something in them unless all; what=beds gives every side of every bed (head, left, right and foot) in every bay (room or zone), on every floor, in one call (CNT-66): the clear floor square out from each side over its whole length to the nearest wall face, room edge, column or item standing on the floor, what bounds it and its way, set against the person\'s own figure from the brief (bed_side_clear, bed_foot_clear) else the clear floor the bed keeps (a clinical bed\'s from the library), and whether it is short, so a bed clearance table is never worked out by hand; what=work gives the measures of the work on a plan whose parts carry phases (grid_start_works, grid_set_phase), as measures with no rule applied: how far the new parts reach past the building\'s old outline on each side, by compass, and how wide they are, the tops of the new walls and the highest point under the roof or ceilings over them above the ground, the floor and footprint added, the volume of the new rooms, the plot left unbuilt before and after, and the least distance from the new parts to each edge of the boundary, so "how deep is the extension", "how high are its eaves" or "how much garden is left" is never worked out by hand; what=route with walk "free floor" walks one floor door to door on the floor that is free, round fixtures, racks, columns and walls standing in a room, from or to a door, opening, room or point (to_x, to_y), the nearest way out by the walk, with the line walked and every step on it (step_limit leaves out doorways with a higher step); with along_walls and a room it walks the room along its walls at that offset; what=graph gives every room and the doors, openings, open sides, stairs and lifts between them in one call, for a map of the ways; what=ground gives each floor below the ground (a basement, a car park under a building, a floor cut into a slope) against the ground round it: how deep its floor is, from the lowest to the highest ground, its formation level (the underside of its slab on the ground) and how deep that is, the retained height on each side by compass, its area below the ground and the earth dug out under it, and the excavation in all, so a depth table or a dig volume is never worked out by hand; what=sightline gives the straight line through a door, window or opening (from), square to its wall, each way: the rooms, openings and fixtures it passes and the wall it ends on, and the openings its band (as wide as the hole) reaches with how much of each overlaps and is seen straight through, and with to another opening its overlap, distance and offset, so "does the front door line up with the balcony door" is never worked out from coordinates or the picture; it judges no line; what=separation says whether zone from (each room\'s fact zone, set by facts zone=dirty in rooms text or grid_set_facts) is kept apart from zone to except through the room or rooms through: every door between them and every way round, a door with the fact one way (the room it leads into) passed in its direction only; what=lanes gives each vehicle lane on the site (grid_change_site kind=lane: a centre line, a width, one-way or two-way) with its length along its centre line and how many vehicles of vehicle length (the lane\'s own, else Grid\'s own 5 m, said so) it holds nose to tail with gap between them (Grid\'s own 1 m when left out), the lane metres and vehicles in all and each marking\'s length, and with from and to the way driven from one lane to another along the lanes keeping to the one-way lanes, so cars per lane or a marshalling yard\'s queueing space is never counted by hand; what=sight gives what a room, zone, item (from) or point (x, y) sees of many rooms, zones or items on its floor (targets: their ids, or an item kind such as bed for every bed; every other room when left out): each one\'s share seen, whether it is seen whole from one point and from how much of the place, and the wall, door, window or column that hides the rest, counted seen whole, in part and not at all, with a picture that shades the floor seen, so "does the staff base see every bed" is never worked out by hand: walls block, glazing does not, a door only when its type is glazed; what=walkable gives the walkable floor of each floor (floor, one floor only) as polygons in plan metres, for a walk-through, a robot\'s map or a game level: the rooms joined through every door, doorless opening and dividing line a person passes, less the solid walls and the footprints of the fixtures, furniture and columns standing on the floor, in connected pieces, each with its outline, holes, area and the rooms it reaches, and what was taken off, so never build it by hand from room and item sizes (grid_export format=glb walkable=true writes it into the model as a mesh); what=volume gives the volume of each room, each floor and the building: each room\'s floor times the clear height over it, from its own floor, raised or sunk, up to its ceiling or the underside of a flat or sloped roof, less what a lowered ceiling takes, each floor\'s rooms together with the solid under a raised floor (a stage) taken off, one room with room or one floor with floor, with its rule, so a hall\'s or a building\'s volume is never worked out by hand from areas and heights; what=aisles gives every aisle between parallel rows of items (racks, shelving, benches) in one call (CMD-115): its narrowest point and what narrows it, its kind from the items\' facing (fronts, backs, or front to back; between racks a cold or a hot aisle) and the clear floor at each end of each row, set against the person\'s own aisle width (width) and row-end clearance (clearance), so hot and cold aisles are never measured one rack pair at a time; what=sides gives each wall side of a room (room) by the way it faces: its openings, its solid stretches and the room and use behind it, or the outside, and for each bed in it whether its head stands on a solid stretch and what is behind it, and the doors its foot faces, so "which bedroom walls are solid or back onto the bathroom" is one call; '
    + 'what=loop gives how long one lap is: with room, the shortest ring walked out of it and back by another doorway round a core or a courtyard, its rooms, doorways and length; with no room, every ring of floor or of every floor; a ring-shaped room along the middle of its floor. '
    + 'what=deadends gives each room\'s walk from its farthest point to its nearest and its second way out and its dead end, how far a person walks before a second way out opens, longest first (room or floor for fewer). '
    + 'what=carry says whether a body length long and width wide (a 2.3 x 1.0 bed, a stretcher, a coffin) is carried from room to to (a room or outside), turned through each door: each doorway\'s clear width, the clear floor in front of it and the longest body that turns through, and another way out when the first fails. '
    + CAPACITY_MEASURE_TEXT
    + 'For many routes at once, such as every bedroom to the lounge and the staff base, each studio to its nearest kitchen or every room of a floor to the nearest way out, call it once with from_rooms or from_use and to_rooms, to_use or to, and nearest for each start\'s nearest target: one table of from, to, walked length, narrowest door and via, each row the route a single call gives, as csv with format csv, drawn as arrows with their lengths with picture, and set against the person\'s own longest walk with at_most, said as their figure; never one call per room or a route engine of your own. '
    + 'It measures the room between wall faces: what=fit, what=use and what=route\'s way for a body keep clear of the fixtures and furniture placed in the plan (a rug aside), the other measures take none off, the plan holds no door leaves, and the answer says so. It checks no rule: a figure the person gives is their own. Do not use for floor areas (grid_areas), for what a building code asks (grid_check), or to say a plan is accessible: what=access measures, it never says so. Figures are in the units argument, else the plan\'s display (how its person reads lengths), else metres.',
  args: {
    plan: PLAN_ARG,
    what: { type: 'string', required: true, enum: ['room', 'between', 'wall', 'fit', 'route', 'narrow', 'corridors', 'facing', 'sun', 'site', 'use', 'access', 'figures', 'library', 'seats', 'shelving', 'deck', 'frontage', 'activity', 'beds', 'work', 'ground', 'lanes', 'graph', 'separation', 'capacity', 'sightline', 'exits', 'volume', 'walkable', 'sight', 'sides', 'aisles', 'loop', 'deadends', 'carry'], description: 'What to measure: room, between, wall, fit, route, narrow, corridors, facing, sun, site, use, access, figures, library, seats, shelving, deck, frontage, activity, beds, work, ground, lanes, graph, separation, capacity, sightline, exits, volume, walkable, sight, sides, aisles, loop, deadends or carry.', examples: ['between', 'fit', 'route', 'use', 'access', 'library', 'seats', 'frontage'] },
    // CNT-20: a library entry, for fit and library.
    name: { type: 'string', id: true, description: 'For fit, instead of width and depth: a library item or typical room by name (double-bed, bathroom). For library: one entry only. For figures: a sample pack, sample-access or sample-small-home.', examples: ['double-bed', 'double-bedroom'] },
    room: { type: 'string', id: true, description: 'For room, fit, use, frontage, sides, route and volume: the room id, where the route starts. For facing, sun and activity: one room only, every room when left out. For sight: as from. For exits: one room, whatever its use or size; every assembly building floor and large hall when left out. For beds: one bay (a room or zone) only, every bay when left out. For aisles: the rows standing in one room or zone, and their aisles.', examples: ['kitchen', 'hall'] },
    // ARE-94: not an id: between also takes an edge of the site's boundary (edge:south), so each is read in plain letters in run().
    from: { type: 'string', maxLength: ID_MAX, description: 'For between: the id of a wall, door, window, opening, fixture, room, site thing (a fence, a pool, the beach) or bay to measure from, or an edge of the site\'s boundary: edge:south (the way it faces) or edge:2 (its number). For route: the room it starts in, as room. For sightline: the door, window or opening it runs through. For separation: the zone the ways start in. For lanes, with to: the lane a way along the lanes starts at. For sight: the room, zone or item looked from.', examples: ['front-door', 'w-west', 'edge:south'] },
    to: { type: 'string', maxLength: ID_MAX, description: 'For between: the id of the wall, door, window, opening, fixture, room, site thing (a fence, a pool, the beach) or bay to measure to, or an edge of the site\'s boundary: edge:south (the way it faces) or edge:2 (its number; asked for when several face the same way). For route: the room id where it ends, or "outside" for the nearest way out. For sightline: another door, window or opening to set against the line. For separation: the zone kept apart. For lanes: the lane a way along the lanes ends at.', examples: ['w-west', 'bed1', 'outside', 'edge:east'] },
    // ARE-103: the room or rooms every way between two zones must pass.
    through: { type: 'array', description: 'For separation: the room or rooms, by id, every way from zone from to zone to must pass, such as a decontamination lobby.', examples: [['decon']], items: { id: true }, minItems: 1, maxItems: 20 },
    x: { type: 'number', length: true, description: 'For between, instead of to: a point\'s x on the drawing in metres, such as an inside corner. The plan names no points. For route: the point it starts from; with no room, the room the point stands in is found (on floor, when rooms on more than one floor are under it). For sight: the point looked from.', examples: [0.15], minimum: -limit('largest'), maximum: limit('largest') },
    y: { type: 'number', length: true, description: 'For between, with x: the point\'s y on the drawing in metres.', examples: [0.15], minimum: -limit('largest'), maximum: limit('largest') },
    wall: { type: 'string', id: true, description: 'For wall: the wall id. For facing: one wall only, inside or outside, its bearing in degrees. For frontage: the wall the shop front stands on; the wall the room opens through most when left out.', examples: ['w-south'] },
    width: { type: 'number', length: true, description: 'For fit: the box\'s width in metres; a table of 1.8 × 0.9 m with 0.75 m round it for chairs is 3.3. For route and use: the width of the body or trolley that must get through, such as 0.7 for a wheelchair; for use, Grid\'s own indicator when left out. For activity: the zone\'s width on each fixture\'s centre line, for every kind per_kind names none for; the fixture\'s own width when left out. For aisles: the person\'s aisle width, each aisle\'s narrowest point set against it; none when left out.', examples: [3.3, 0.7], minimum: 0.05, maximum: 100 },
    depth: { type: 'number', length: true, description: 'For fit: the box\'s depth in metres. It is tried both ways round. For frontage: each band\'s depth from the frontage, in metres; Grid\'s own 6.1 m (20 ft) when left out.', examples: [2.4, 0.6], minimum: 0.05, maximum: 100 },
    bands: { type: 'number', description: 'For frontage: how many bands of depth before the rest; 3 (A, B and C) when left out.', examples: [3, 2], minimum: 1, maximum: FRONTAGE_BANDS_MAX },
    diameter: { type: 'number', length: true, description: 'For fit: a circle instead of a box, such as 1.5 for a wheelchair turning circle. For use: the turning circle to set the room against; Grid\'s own indicator when left out.', examples: [1.5], minimum: 0.05, maximum: 100 },
    clearance: { type: 'number', length: true, description: 'For use: the clear floor wanted in front of and beside each fixture, in metres, such as 0.7 beside a bath; Grid\'s own indicator when left out. For activity: the zone\'s depth in front, for every kind per_kind names none for. For aisles: the clear floor wanted at each end of a row; none when left out.', examples: [0.7], minimum: 0.05, maximum: 100 },
    per_kind: PER_KIND_ARG,
    all: { type: 'boolean', description: 'For activity: list every zone, not only those short of their figure, with something in them or overlapping another.', examples: [true] },
    under: { type: 'number', length: true, description: 'For narrow: the person\'s figure in metres, such as 0.8 for a door or 1.5 for a turning circle; width does the same.', examples: [0.8, 1.5], minimum: 0.05, maximum: 100 },
    start: { type: 'string', enum: ['middle', 'door', 'farthest corner', 'farthest point'], description: 'For route: where it starts in its room: the middle of the widest circle (the default), the door it leaves by, the room\'s corner farthest from that door, or the farthest point: the point of the room\'s outline whose walk by its nearest way (to outside, the nearest way out) is the longest. With farthest point and no room, every room of floor (or of the only floor) is measured, longest first. A point of your own: x and y instead.', examples: ['door', 'farthest corner'] },
    floor: { ...FLOOR_ARG, description: 'For route with no room: the floor the point x, y is on, or whose rooms the farthest point is sought in. For sight: the floor of the point x, y. Left out, the floor under the point, or the only floor. For walkable: that floor only; every floor when left out. For volume and aisles: one floor only, every floor when left out.' },
    // ARE-98: a table of routes, many starts to many targets (routeTableAnswer.ts).
    ...ROUTE_TABLE_ARG_SPECS,
    via: VIA_ARG,
    end: { type: 'string', enum: ['middle', 'door'], description: 'For route: where it ends in its last room: the middle, or the doorway into it. Left out, a stair or lift room is ended at its door and any other room at its middle; to outside it always ends at the outside face of the door out.', examples: ['door', 'middle'] },
    // ARE-99: the free-floor route and the walk along the walls (freeWalkAnswer.ts).
    ...FREE_WALK_ARGS,
    // CMD-113: each corridor's narrowest width against one figure (corridorsAnswer.ts).
    ...CORRIDORS_ARGS,
    // VEW-91: the volume of each pond or lake between two levels.
    levels: { type: 'string', maxLength: 60, description: 'For site: two levels, "low high", from the ground floor\'s floor level, metres or with a unit: each pond\'s or lake\'s volume between them, as well as below its water and up to its bank.', examples: ['-2 -0.5'] },
    // ARE-89: the vehicle a lane's capacity is counted by, and the gap between two.
    vehicle: { type: 'number', length: true, description: 'For lanes: the length of the vehicle each lane is counted by, in metres, such as 4.5 for a car or 16.5 for an articulated lorry; the lane\'s own, else Grid\'s own 5 m, when left out.', examples: [4.5, 16.5], minimum: 0.5, maximum: 100 },
    // ARE-121: what a place sees.
    targets: { type: 'array', description: 'For sight: the rooms, zones and items looked at, by id, or an item kind (bed) for every item of it on the floor; every other room and zone of the floor when left out.', examples: [['bed'], ['bay-1', 'bay-2', 'nurse-station']], items: { id: true }, minItems: 1, maxItems: 100 },
    gap: { type: 'number', length: true, description: 'For lanes: the gap between one queued vehicle and the next, in metres; Grid\'s own 1 m when left out.', examples: [0.5], minimum: 0, maximum: 100 },
    // ARE-123: one list of what falls short of the brief.
    against: { type: 'string', enum: ['brief'], description: 'For access: brief gives only the shortfalls against the brief beside the plan, one list, each with its part, floor, measured, target, short by and place.', examples: ['brief'] },
    // ARE-127: the body carried, its width in width.
    length: { type: 'number', length: true, description: 'For carry: the length of the body carried, in metres, such as 2.3 for a hospital bed; its width in width.', examples: [2.3], minimum: 0.05, maximum: 100 },
    // CNT-58: the sun's path and shadows, with a date.
    ...SUN_MEASURE_ARGS,
    // ARE-105: the module and the bearing places are counted by.
    ...CAPACITY_MEASURE_ARGS,
    // ARE-107: a route kept out of rooms, and other routes beside it.
    ...ROUTE_AROUND_ARGS,
    // ARE-132: the walking speed of a route across the site.
    ...SITE_ROUTE_ARGS,
    units: UNITS_ARG,
    decimal: DECIMAL_ARG,
  },
  outputSchema: objectSchema({ what: STRING, answer: { type: 'object' }, rule: STRING }),
  run(args, context) {
    // CMD-51: the arguments are checked before the plan is read and surveyed.
    const what = args['what'] as 'room' | 'between' | 'wall' | 'fit' | 'route' | 'narrow' | 'corridors' | 'facing' | 'sun' | 'site' | 'use' | 'access' | 'figures' | 'library' | 'seats' | 'shelving' | 'deck' | 'frontage' | 'activity' | 'beds' | 'work' | 'ground' | 'sightline' | 'capacity' | 'separation' | 'lanes' | 'graph' | 'exits' | 'volume' | 'walkable' | 'aisles' | 'sight' | 'sides' | 'loop' | 'deadends' | 'carry'
    // ARE-98: many starts or many targets make a table of routes, answered in its own module.
    checkRouteTableArgs(what, args)
    const manyRoutes = routeTableAsked(args).length > 0
    // ARE-94: from and to are read in plain letters like any id, unless they name a boundary edge.
    for (const key of ['from', 'to'] as const) {
      const text = args[key]
      if (typeof text === 'string' && !isEdgeTarget(text)) args = { ...args, [key]: plainId(text) }
    }
    // ARE-99: the free-floor route, the walk along the walls and the map of the ways.
    if (isFreeWalkCall(what, args)) return freeWalkAnswer(what, args, load(context, args['plan']).survey)
    // ARE-132: a route across the site, to a site thing, another building or a door out.
    const acrossSite = manyRoutes ? null : siteRouteAsked(what, args, () => load(context, args['plan']).survey)
    if (acrossSite !== null) return siteRouteCall(args, load(context, args['plan']).survey, acrossSite)
    // CMD-29: the same thing goes by the same name in every mode: a route goes from a room, and
    // a narrow measure takes the width the way route and use do.
    if (what === 'route' && args['from'] !== undefined) {
      if (args['room'] !== undefined && args['room'] !== args['from']) throw new ToolRefusal('what=route takes from or room, the room it starts in, not two different ones.')
      args = { ...args, room: args['from'], from: undefined }
    }
    if ((what === 'narrow' || what === 'corridors') && args['width'] !== undefined) {
      if (args['under'] !== undefined && args['under'] !== args['width']) throw new ToolRefusal(`what=${what} takes under or width, the figure to be narrower than, not two different ones.`)
      args = { ...args, under: args['width'], width: undefined }
    }
    // ARE-107: avoid, keep_to and compare, answered in their own module round the plain route.
    if (routeAroundAsked(what, args)) return routeAround(args, load(context, args['plan']).survey, (plain) => measureTool.run(plain, context))
    const allowed: Record<string, readonly string[]> = {
      room: ['room'],
      between: ['from', 'to', 'x', 'y'],
      wall: ['wall'],
      fit: ['room', 'width', 'depth', 'diameter', 'name'],
      route: ['room', 'from', 'to', 'width', 'x', 'y', 'start', 'end', 'floor', 'via'],
      narrow: ['under', 'width', 'use'],
      corridors: ['under', 'width'],
      facing: ['room', 'wall'],
      sun: ['room', 'date', 'until', 'time', 'hours', 'utc_offset', 'areas'],
      site: [],
      use: ['room', 'width', 'diameter', 'clearance'],
      access: ['against'],
      figures: ['name'],
      library: ['name'],
      seats: ['room'],
      shelving: ['room'],
      deck: [],
      frontage: ['room', 'wall', 'depth', 'bands'],
      activity: ['room', 'clearance', 'width', 'per_kind', 'all'],
      beds: ['room'],
      work: [],
      ground: [],
      separation: ['from', 'to', 'through'],
      lanes: ['from', 'to', 'vehicle', 'gap'],
      capacity: ['room', 'module', 'width', 'depth', 'wall', 'bearing'],
      sightline: ['from', 'to'],
      exits: ['room'],
      volume: ['room', 'floor'],
      walkable: ['floor'],
      sight: ['room', 'from', 'x', 'y', 'floor', 'targets'],
      sides: ['room'],
      aisles: ['room', 'floor', 'width', 'clearance'],
      loop: ['room', 'floor'],
      deadends: ['room', 'floor'],
      carry: ['room', 'from', 'to', 'width', 'length'],
    }
    const stray = ['room', 'from', 'to', 'x', 'y', 'wall', 'width', 'depth', 'diameter', 'under', 'use', 'clearance', 'name', 'start', 'end', 'floor', 'via', 'bands', 'per_kind', 'all', 'date', 'until', 'time', 'hours', 'utc_offset', 'areas', 'module', 'bearing', 'through', 'vehicle', 'gap', 'length', 'against', 'targets'].filter((key) => args[key] !== undefined && !allowed[what]!.includes(key))
    if (stray.length > 0) throw new ToolRefusal(`what=${what} takes ${allowed[what]!.length === 0 ? 'no other argument' : allowed[what]!.join(', ')}, not ${stray.join(', ')}.`)
    // ARE-81: a route may start from a point, or from a floor's farthest point, with no room named.
    const roomless = what === 'route' && (args['x'] !== undefined || args['y'] !== undefined || args['start'] === 'farthest point' || manyRoutes)
    if (MEASURES_OF_A_ROOM.has(what) && args['room'] === undefined && !roomless) throw needsRoom(what)
    if (what === 'route' && args['floor'] !== undefined && args['room'] !== undefined) throw new ToolRefusal('what=route takes floor only with no room: the room names its floor.')
    if (what === 'separation' && (args['from'] === undefined || args['to'] === undefined || args['through'] === undefined)) throw new ToolRefusal(english(said('separation.needs')))
    // MSG-47: the library needs no plan.
    const noPlan = libraryBeforePlan(context, what, args)
    if (noPlan !== null) return noPlan
    const { survey, file, stated } = load(context, args['plan'])
    const units = displayFor(args['units'], args['decimal'], survey.plan)
    const L = (v: number, own?: boolean): string => (own === true ? ownLengthText(v, units) : lengthText(v, units))
    if (manyRoutes) return routeTableAnswer({ args, survey, units, L: (v) => L(v) })
    if (corridorsAsked(what, args)) {
      // CMD-113: each corridor's narrowest width against one figure, the brief's unless under is given.
      let read: ReturnType<typeof readBrief>
      try {
        read = readBrief(projectOf(context), file)
      } catch (error) {
        throw asRefusal(error)
      }
      const answer = corridorsAnswer(survey, (args['under'] as number | undefined) ?? null, read.brief?.figures ?? [], (v) => L(v), read.brief === null ? null : read.file)
      return read.problem === null ? answer : { ...answer, text: [answer.text.split('\n')[0]!, briefUnread(read.problem), ...answer.text.split('\n').slice(1)].join('\n') }
    }
    if (what === 'access') {
      // CNT-17: the accessibility measurements, set only against the person's own figures (the
      // brief beside the plan) and a code's once a named person has confirmed it.
      let read: ReturnType<typeof readBrief>
      try {
        read = readBrief(projectOf(context), file)
      } catch (error) {
        throw asRefusal(error)
      }
      if (args['against'] === 'brief') {
        // ARE-123: the shortfalls alone, read from the brief's own lines.
        if (read.problem !== null) throw new ToolRefusal(say('en', 'report.brief.notRead', { problem: read.problem }))
        const file = read.brief === null ? null : read.file
        const shortfalls = read.brief === null ? [] : planShortfalls(survey.plan, read.brief, { survey })
        return { text: shortfallsText(shortfalls, file).join('\n'), data: { what, answer: { against: 'brief', brief: file, shortfalls }, rule: BRIEF_RULE } }
      }
      const where = { ...(survey.plan.site?.country === undefined ? {} : { country: survey.plan.site.country }), ...(survey.plan.building === undefined ? {} : { building: survey.plan.building }) }
      const found = accessAnswer(survey, { yours: read.brief?.figures ?? [], code: (key) => confirmedFigure(key, where) }, L, read.brief === null ? null : read.file)
      const said = read.problem === null ? [] : [briefUnread(read.problem)]
      return { text: [...found.lines.slice(0, 1), ...said, ...found.lines.slice(1), ACCESS_RULE].join('\n'), data: { what, answer: { ...found.data, brief: read.brief === null ? null : read.file }, rule: ACCESS_RULE } }
    }
    if (what === 'figures') {
      // CMD-101: the figure packs beside the plan, each figure said as not yet checked until a named person checks it.
      const sample = args['name'] === undefined ? null : (args['name'] as string)
      let found: ReturnType<typeof packFigures>
      try {
        found = packFigures(projectOf(context), file, survey, sample, (v) => L(v))
      } catch (error) {
        throw asRefusal(error)
      }
      if (found === null) throw new ToolRefusal(`what=figures takes name ${SAMPLE_PACK_NAMES.join(' or ')}, one of Grid's sample packs, or no name for the packs beside the plan.`)
      return { text: [...found.lines, FIGURES_RULE].join('\n'), data: { what, answer: found.data, rule: FIGURES_RULE } }
    }
    if (what === 'beds') {
      // CNT-66: every side of every bed in every bay, against the person's figures from the brief.
      let read: ReturnType<typeof readBrief>
      try {
        read = readBrief(projectOf(context), file)
      } catch (error) {
        throw asRefusal(error)
      }
      const bay = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const found = bedClearances(survey, bedFigures(survey, read.brief?.figures ?? []), bay === undefined ? {} : { room: bay })
      const rule = english(said('bedClear.rule'))
      const unread = read.problem === null ? [] : [briefUnread(read.problem)]
      return { text: [...bedLines(survey, found, L), ...unread, rule].join('\n'), data: { what, answer: { ...bedData(found), brief: read.brief === null ? null : read.file }, rule } }
    }
    const roomOf = (): ReturnType<Survey['byId']['get']> & object => {
      if (args['room'] === undefined) throw needsRoom(what)
      const id = roomArg(survey.plan, args['room'])
      const room = survey.byId.get(id)
      if (!room || room.polygon.length < 3) throw new ToolRefusal('That room has no outline Grid can measure; grid_check says why.')
      return room
    }
    if (what === 'sides') {
      // CMD-123: each wall side of a room, its solid stretches and what lies behind, and its beds' heads.
      const found = roomSides(survey, roomOf())
      const rule = english(said('roomSides.rule'))
      return { text: [...roomSideLines(survey, found, L), rule].join('\n'), data: { what, answer: roomSideData(found), rule } }
    }
    // CNT-8: a zone is part of its room, and the room is the place: the use indicators and the
    // ways through the plan measure the room as a whole, and say so.
    const wholeOf = (room: SurveyRoom): { room: SurveyRoom; said: string | null } => {
      const of = room.facts.zoneOf === undefined ? undefined : survey.byId.get(room.facts.zoneOf)
      if (of === undefined || of.polygon.length < 3) return { room, said: null }
      return { room: of, said: `${q(roomCalled(room.facts))} is a zone of ${q(roomCalled(of.facts))}: measured as part of it, the room as a whole.` }
    }
    if (what === 'room') {
      const room = roomOf()
      const r = measureRoom(room)
      // CMD-49: a curve is one side, and a room is sized by the shape a person names.
      const size = roomSizeText(r, L)
      const sides = r.sides.map((s) => s.curve === null ? `${s.facing} ${L(s.length)}` : english(said(Math.abs(s.curve.sweep) >= 360 - (tolerance('curveSweep') * 180) / Math.PI ? 'measure.side.round' : 'measure.side.curve', { facing: s.facing, radius: L(s.curve.radius), length: L(s.length) }))).join(', ')
      const height = roomHeight(survey.plan, r.id)
      return {
        text: `${q(r.name)}: ${size}, ${areaText(r.area, units)}, perimeter ${L(r.perimeter)}. Sides, going round: ${sides}. The widest circle it holds is ${L(r.widestCircle)} across.\n${heightText(height, L)}\n${EMPTY_ROOM_RULE}\n${HEIGHT_RULE}`,
        data: { what, answer: { ...r, height }, rule: `${EMPTY_ROOM_RULE} ${HEIGHT_RULE}` },
      }
    }
    if (what === 'use') {
      // CNT-13: the room's use indicators, each set against the person's figure or Grid's own.
      const asked = roomOf()
      const { room, said } = wholeOf(asked)
      const found = roomIndicators(survey, room, { width: args['width'], diameter: args['diameter'], clearance: args['clearance'] }, L, fixturesLeftOut(survey.plan, readPlan(context, args['plan']).loaded.faults ?? []).length)
      return {
        text: [...(said === null ? [] : [said]), ...found.lines, indicatorRuleOf(survey)].join('\n'),
        data: { what, answer: { room: room.facts.id, ...(said === null ? {} : { zone: asked.facts.id }), indicators: found.indicators }, rule: indicatorRuleOf(survey) },
      }
    }
    if (what === 'facing') {
      // CNT-3: which way the rooms, their outside walls and their windows face.
      const id = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const wallId = args['wall'] === undefined ? undefined : args['wall'] as string
      if (wallId !== undefined && !survey.plan.walls.some((w) => w.id === wallId)) throw new ToolRefusal(`There is no wall ${q(wallId)} in the plan.`)
      const facing = facingAnswer(survey.plan, id, wallId)
      return { text: [...facing.lines, FACING_RULE].join('\n'), data: { what, answer: facing.data, rule: FACING_RULE } }
    }
    if (what === 'frontage') {
      // ARE-68: a shop's floor in bands of depth from its frontage, measured, never weighted.
      const room = roomOf()
      const bands = args['bands'] === undefined ? FRONTAGE_BANDS : args['bands'] as number
      if (!Number.isInteger(bands)) throw new ToolRefusal(`bands takes a whole number from 1 to ${FRONTAGE_BANDS_MAX}.`)
      const wall = args['wall'] === undefined ? undefined : args['wall'] as string
      const side = frontageSide(room, wall)
      if (side === null) throw new ToolRefusal(wall === undefined ? 'That room has no side Grid can measure from; grid_check says why.' : `Room ${q(room.facts.id)} has no side on wall ${q(wall)}: name a wall its outline lies on.`)
      const zones = frontageZones(room, side, args['depth'] === undefined ? FRONTAGE_DEPTH : args['depth'] as number, bands)
      const text = english(said('frontage.line', {
        room: { name: roomCalled(room.facts) },
        width: L(zones.width),
        wall: zones.wall === null ? said('frontage.noWall') : { name: zones.wall },
        found: said(`frontage.found.${zones.found}` as MessageKey),
        depth: L(zones.depth),
        bands: joined(zones.bands.map((band) => said('frontage.band', { name: band.name, area: areaText(band.area, units), sqFt: num(band.sqFt.toFixed(0)) })), 'join.comma'),
        area: areaText(zones.area, units),
      }))
      return { text: [text, zones.rule].join('\n'), data: { what, answer: zones, rule: zones.rule } }
    }
    if (what === 'activity') {
      // ARE-73: the activity zone in front of each fixture, per kind; only the zones with findings unless all.
      const id = args['room'] === undefined ? undefined : wholeOf(roomOf()).room.facts.id
      const all = args['all'] === true
      const found = activityZones(survey, {
        ...(id === undefined ? {} : { room: id }),
        ...(typeof args['clearance'] === 'number' ? { clearance: args['clearance'] } : {}),
        ...(typeof args['width'] === 'number' ? { width: args['width'] } : {}),
        ...(args['per_kind'] === undefined ? {} : { perKind: args['per_kind'] as Record<string, { front?: number; width?: number }> }),
      })
      const listed = all ? found.zones : found.zones.filter(zoneFindings)
      const rule = english(said('activity.rule'))
      return {
        text: [...activityLines(survey, found, all, L), rule].join('\n'),
        data: { what, answer: { zones: listed.map(zoneData), measured: found.zones.length, listed: listed.length, northStated: found.northStated, leftOut: { noRoom: found.noRoom, noSwing: found.noSwing } }, rule },
      }
    }
    if (what === 'capacity') {
      // ARE-105: how many places fit a room's floor by a module, facing a wall or a bearing.
      const found = capacityMeasure(survey, roomOf(), args, units)
      return { text: found.text, data: { what, answer: found.data, rule: found.rule } }
    }
    if (what === 'seats') {
      // ARE-67: the seats, desks and covers counted from the furniture, once.
      const id = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const found = seatingAnswer(survey, id)
      return { text: [...found.lines, SEATING_RULE].join('\n'), data: { what, answer: found.data, rule: SEATING_RULE } }
    }
    if (what === 'shelving') {
      // CNT-68: the shelf metres counted from the items that state their shelves, once.
      const id = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const found = shelvingAnswer(survey, units, id)
      return { text: [...found.lines, SHELVING_RULE].join('\n'), data: { what, answer: found.data, rule: SHELVING_RULE } }
    }
    if (what === 'deck') {
      // CNT-77: each deck's boards, joists, posts, edges and steps, counted as drawn.
      const found = deckAnswer(survey, units)
      return { text: [...found.lines, DECK_RULE].join('\n'), data: { what, answer: found.data, rule: DECK_RULE } }
    }
    if (what === 'sun') {
      // CNT-58: with a date, where the sun is, the faces it is on and each open space's share in sun.
      const path = sunPathAsk(args)
      if (path !== null) {
        const found = sunArg(() => sunPathAnswer(survey.plan, units, path))
        return { text: [...found.lines, SUN_PATH_RULE].join('\n'), data: { what, answer: found.data, rule: SUN_PATH_RULE } }
      }
      // BRF-5: which rooms get the sun, as a table of geometry: window walls, window area, depth.
      const id = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const sun = sunAnswer(survey.plan, units, id)
      if (sun.missing) throw new ToolRefusal('That room has no outline Grid can measure; grid_check says why.')
      return { text: [...sun.lines, SUN_RULE].join('\n'), data: { what, answer: sun.data, rule: SUN_RULE } }
    }
    if (what === 'exits') {
      // ARE-113: the ways out of an assembly building's floors and of the large halls, and the walks to them.
      const id = args['room'] === undefined ? undefined : roomArg(survey.plan, args['room'])
      const found = exitsAnswer(survey, units, id)
      return { text: [...found.lines, EXITS_RULE].join('\n'), data: { what, answer: found.data, rule: EXITS_RULE } }
    }
    // ARE-127: a lap, the dead ends and a long body carried (`circulationAnswer.ts`).
    if (what === 'loop' || what === 'deadends' || what === 'carry') return circulationMeasure(survey, what, args, units)
    if (what === 'lanes') {
      // ARE-89: the site's vehicle lanes, how many vehicles each holds, and a way from one to another.
      if ((args['from'] === undefined) !== (args['to'] === undefined)) throw new ToolRefusal('what=lanes takes from and to together: the lane the way starts at and the lane it ends at.')
      let found: ReturnType<typeof lanesAnswer>
      try {
        found = lanesAnswer(stated, units, {
          ...(args['vehicle'] === undefined ? {} : { vehicle: args['vehicle'] as number }),
          ...(args['gap'] === undefined ? {} : { gap: args['gap'] as number }),
          ...(args['from'] === undefined ? {} : { from: args['from'] as string, to: args['to'] as string }),
        })
      } catch (error) {
        if (error instanceof LaneNotFound) throw new ToolRefusal(error.message)
        throw error
      }
      return { text: [...found.lines, LANES_RULE].join('\n'), data: { what, answer: found.data, rule: LANES_RULE } }
    }
    if (what === 'volume') {
      // ARE-114: the air inside each room and floor, up to its ceiling or the roof's underside.
      const ask = {
        ...(args['room'] === undefined ? {} : { room: roomArg(survey.plan, args['room']) }),
        ...(args['floor'] === undefined ? {} : { floor: floorArg(survey.plan, args['floor'])! }),
      }
      let found: ReturnType<typeof volumeAnswer>
      try {
        found = volumeAnswer(survey.plan, units, ask)
      } catch (error) {
        if (error instanceof RoomWithoutVolume) throw new ToolRefusal(error.message)
        throw error
      }
      return { text: [...found.lines, VOLUME_RULE].join('\n'), data: { what, answer: found.data, rule: VOLUME_RULE } }
    }
    if (what === 'aisles') {
      // CMD-115: every aisle between rows of items and each row's ends, against the person's figures in the call.
      const found = planAisles(survey, {
        ...(args['room'] === undefined ? {} : { room: roomArg(survey.plan, args['room']) }),
        ...(args['floor'] === undefined ? {} : { floor: floorArg(survey.plan, args['floor'])! }),
        ...(args['width'] === undefined ? {} : { width: args['width'] as number }),
        ...(args['clearance'] === undefined ? {} : { clearance: args['clearance'] as number }),
      })
      const rule = aislesRule((v) => L(v))
      return { text: [...aislesLines(survey, found, (v) => L(v)), rule].join('\n'), data: { what, answer: aislesData(found), rule } }
    }
    if (what === 'walkable') {
      // ARE-117: the walkable floor of each floor, or of the one named, as polygons in plan metres.
      const found = walkableAnswer(survey.plan, units, args['floor'] === undefined ? undefined : floorArg(survey.plan, args['floor']))
      return { text: [...found.lines, WALKABLE_RULE].join('\n'), data: { what, answer: found.data, rule: WALKABLE_RULE } }
    }
    // ARE-121: what a place sees of many rooms, zones or items on its floor.
    if (what === 'sight') return sightToolAnswer(survey, args, units)
    if (what === 'ground') {
      // ARE-82: each floor below the ground, its depth, formation level, retained height and dig.
      const found = depthAnswer(stated, units)
      return { text: [...found.lines, DEPTH_RULE].join('\n'), data: { what, answer: found.data, rule: DEPTH_RULE } }
    }
    if (what === 'separation') {
      // ARE-103: two zones kept apart except through the rooms named, and every way round.
      const through = ((args['through'] as string[] | undefined) ?? []).map((room) => roomArg(survey.plan, room, 'through'))
      let found: ReturnType<typeof separationAnswer>
      try {
        found = separationAnswer(survey, args['from'] as string, args['to'] as string, through)
      } catch (error) {
        if (error instanceof SeparationRefusal) throw new ToolRefusal(error.message)
        throw error
      }
      return { text: [...found.lines, SEPARATION_RULE].join('\n'), data: { what, answer: found.data, rule: SEPARATION_RULE } }
    }
    if (what === 'work') {
      // ARE-79: the measures of the work, from the plan as stated, its phases in it.
      const found = workAnswer(stated, units)
      return { text: [...found.lines, WORK_RULE].join('\n'), data: { what, answer: found.data, rule: WORK_RULE } }
    }
    if (what === 'site') {
      // BRF-3 (lab EL-16): the building against its plot, and the plot coverage. BRF-4 (lab FD-1):
      // the storeys and the gross area per floor, massing or walls, and the person's own site
      // limits from the brief beside the plan, each used, allowed, and met or not.
      let read: ReturnType<typeof readBrief>
      try {
        read = readBrief(projectOf(context), file)
      } catch (error) {
        throw asRefusal(error)
      }
      const site = siteAnswer(survey.plan, units, args['levels'] === undefined ? {} : { levels: levelsArg(args['levels'] as string) })
      const storeys = planStoreys(survey.plan)
      const limits = siteLimits(survey.plan, read.brief?.figures ?? [], units)
      const said = read.problem === null ? [] : [`The brief beside the plan was not read, so none of your own site limits is used: ${read.problem}.`]
      const limitLines = limits.length === 0 ? ['Site limits: none given. The person\'s own coverage, floor area ratio, height and parking per home go in the brief\'s figures (grid_write_brief), the set-backs in site.setbacks.'] : ['Site limits, ' + FIGURES_HEADING.charAt(0).toLowerCase() + FIGURES_HEADING.slice(1), ...limits.map((l) => `  ${l.text}`)]
      const text = [...site.lines, ...massingLines(survey.plan, units), ...said, ...limitLines, SITE_RULE, LIMITS_RULE]
      return {
        text: text.join('\n'),
        data: {
          what,
          answer: {
            ...site.data,
            storeys: { above: storeys.above, below: storeys.below, storeys: storeys.storeys, empty: storeys.empty },
            limits: limits.map((limit) => Object.fromEntries(Object.entries(limit).filter(([key]) => key !== 'text'))),
            brief: read.brief === null ? null : read.file,
          },
          rule: `${SITE_RULE} ${LIMITS_RULE}`,
        },
      }
    }
    if (what === 'sightline') {
      // ARE-106: the straight line through an opening, what it passes and ends on, and the overlaps.
      if (args['from'] === undefined) throw new ToolRefusal('what=sightline needs from: the id of a door, window or opening.')
      let found: ReturnType<typeof sightlineAnswer>
      try {
        found = sightlineAnswer(survey, args['from'] as string, args['to'] === undefined ? null : args['to'] as string, units)
      } catch (error) {
        if (error instanceof SightlineRefused) throw new ToolRefusal(error.message)
        throw error
      }
      return { text: [...found.lines, SIGHTLINE_RULE].join('\n'), data: { what, answer: found.data, rule: SIGHTLINE_RULE } }
    }
    if (what === 'between') {
      if (args['from'] === undefined) throw new ToolRefusal('what=between needs from: the id of a wall, door, window, opening, fixture, room, site thing or bay, or edge:south for an edge of the site boundary.')
      const hasPoint = args['x'] !== undefined || args['y'] !== undefined
      if (hasPoint === (args['to'] !== undefined)) throw new ToolRefusal('what=between takes to, or x and y for a point, after from.')
      if (hasPoint && (args['x'] === undefined || args['y'] === undefined)) throw new ToolRefusal('A point needs both x and y.')
      // ARE-94: each end is a thing of the plan or an edge of the site's boundary (edge:south, edge:2).
      const named = (argument: 'from' | 'to'): { named: ReturnType<typeof thingArg> | null; thing: Thing; label: string } => {
        const text = args[argument]
        if (isEdgeTarget(text)) {
          try {
            return { named: null, ...boundaryEdgeThing(survey.plan, text) }
          } catch (error) {
            if (error instanceof EdgeTargetError) throw new ToolRefusal(`${argument}: ${error.message}`)
            throw error
          }
        }
        const found = thingArg(survey.plan, text, argument)
        return { named: found, ...thingOf(survey, found) }
      }
      const first = named('from')
      const second = hasPoint
        ? { named: null, thing: pointThing({ x: args['x'] as number, y: args['y'] as number }), label: `the point (${m(args['x'] as number)}, ${m(args['y'] as number)})` }
        : named('to')
      // The site's things and boundary edges lie on the ground, whatever floor the other end is on.
      const onGround = (t: Thing): boolean => t.kind === 'site' || t.kind === 'edge'
      const [a, b] = [first.thing, second.thing]
      if (!onGround(a) && !onGround(b) && b.floor !== null && a.floor !== b.floor) {
        throw new ToolRefusal('Both things of a measure must be on the same floor: the plan says nothing of the height between floors.')
      }
      const floor = (!onGround(a) ? a.floor : null) ?? (!onGround(b) ? b.floor : null) ?? a.floor ?? b.floor ?? (planFloors(survey.plan).find((f) => f.level === 0) ?? planFloors(survey.plan)[0])?.id ?? null
      const found = distanceBetween(a, b)
      // ARE-53: the walls the line passes through, other than the things' own.
      const leave = new Set<string>()
      for (const end of [first, second]) {
        if (end.named?.kind === 'wall') leave.add(end.named.id)
        if (end.named?.kind === 'opening') leave.add(survey.plan.openings.find((o) => o.id === end.named!.id)?.wall ?? '')
      }
      const through = found.distance === 0 ? [] : wallsCrossed(survey.plan, floor, found.at[0], found.at[1], leave)
      const where = `from (${m(found.at[0].x)}, ${m(found.at[0].y)}) to (${m(found.at[1].x)}, ${m(found.at[1].y)})`
      const said = found.distance === 0
        ? `${first.label} and ${second.label} touch or overlap: 0 m between them.`
        : through.length > 0
          ? `From ${first.label} to ${second.label}: ${L(found.distance)} overall, ${found.toward} on the drawing, ${where}, through ${through.length === 1 ? 'wall' : 'walls'} ${through.map(q).join(', ')}: it is not a clear stretch.`
          : `From ${first.label} to ${second.label}: ${L(found.distance)} clear, ${found.toward} on the drawing, ${where}.`
      return {
        text: `${said.charAt(0).toUpperCase()}${said.slice(1)}\n${FACES_RULE}\n${EMPTY_ROOM_RULE}`,
        data: {
          what,
          answer: {
            from: { kind: first.thing.kind, id: first.thing.id },
            to: { kind: second.thing.kind, id: second.thing.id },
            floor,
            distance: found.distance,
            at: found.at,
            toward: found.toward,
            clear: through.length === 0,
            through,
          },
          rule: `${FACES_RULE} ${EMPTY_ROOM_RULE}`,
        },
      }
    }
    if (what === 'wall') {
      if (args['wall'] === undefined) throw new ToolRefusal('what=wall needs wall: a wall id.')
      const wall = survey.plan.walls.find((w) => w.id === wallArg(survey.plan, args['wall']))!
      const w = wallLengths(survey, wall)
      const kind = w.virtual ? 'dividing line' : `${L(w.thickness)} thick, ${L(w.height)} high`
      const faces = w.faces.length === 0 ? 'No room\'s outline runs along it.' : `Along its face in each room: ${w.faces.map((f) => `${q(f.name)} ${L(f.length)}`).join(', ')}.`
      // LVL-20: under a roof its floor states, the wall's height along its length.
      const points = joined((w.top ?? []).map((p) => said('measure.wall.top.point', { height: num(metresText(p.height)), at: num(metresText(p.at)) })), 'join.comma')
      const values = { height: num(metresText(w.height)), low: num(metresText(w.low)), high: num(metresText(w.high)), points }
      const top = w.cut === null ? '' : ` ${english(said(w.cut === 'raised' ? 'measure.wall.top.raised' : 'measure.wall.top.cut', values))}`
      return {
        text: `Wall ${q(w.id)}: ${L(w.length)} on its centre line, ${kind}.${top} ${faces}\n${FACES_RULE}`,
        data: { what, answer: w, rule: FACES_RULE },
      }
    }
    if (what === 'library') {
      // CNT-20: the library grid_place_item places from.
      const { library, problems } = libraryFor(projectOf(context), file, survey.plan)
      const found = libraryAnswer(library, problems, args['name'] as string | undefined)
      return { text: [...found.lines, LIBRARY_RULE].join('\n'), data: { what, answer: found.data, rule: LIBRARY_RULE } }
    }
    if (what === 'fit') {
      const room = roomOf()
      // CNT-20: a library entry by name is a box of its own size, the same every time.
      const named = args['name'] === undefined ? null : libraryBox(libraryFor(projectOf(context), file, survey.plan).library, args['name'] as string)
      if (named !== null && (args['width'] !== undefined || args['depth'] !== undefined || args['diameter'] !== undefined)) throw new ToolRefusal('what=fit takes name, or width and depth, or diameter: one of them.')
      if (named !== null) args = { ...args, width: named.width, depth: named.depth }
      const hasBox = args['width'] !== undefined || args['depth'] !== undefined
      if (hasBox === (args['diameter'] !== undefined)) throw new ToolRefusal('what=fit takes width and depth for a box, or diameter for a circle.')
      if (hasBox && (args['width'] === undefined || args['depth'] === undefined)) throw new ToolRefusal('A box needs both width and depth.')
      // CNT-12: the room's fixtures take their floor, so what is fitted keeps clear of them.
      const fixtures = planFixtures(survey.plan).rows.filter((row) => row.room === room.facts.id)
      const footprints = fixtures.map((row) => itemFootprint({ id: row.id, kind: row.kind, at: [row.at[0], row.at[1]], size: [row.size[0], row.size[1]], height: row.height, turn: row.turn }))
      const fit = fitInRoom(room, hasBox ? { width: args['width'] as number, depth: args['depth'] as number } : { diameter: args['diameter'] as number }, footprints)
      const where = fit.at ? `, for example centred at (${m(fit.at.x)}, ${m(fit.at.y)})${fit.turned ? ', turned a quarter' : ''}` : ''
      const clear = fixtures.length === 0 ? '' : `, clear of its ${fixtures.length === 1 ? 'fixture' : `${fixtures.length} fixtures`} (${fixtures.map((f) => `${f.label} ${q(f.id)}`).join(', ')})`
      const rule = fixtures.length === 0 ? EMPTY_ROOM_RULE : `${FIT_CLEAR_RULE} ${EMPTY_ROOM_RULE}`
      const entry = named === null ? '' : `${named.said} `
      // CMD-104: the margins when centred, the largest shape of the same proportions, and the doors on the way out.
      const shape = hasBox ? { width: args['width'] as number, depth: args['depth'] as number } : { diameter: args['diameter'] as number }
      const extra = fitExtras(survey, room, shape, fit, footprints, L)
      return {
        text: `${entry}${fit.what} ${fit.fits ? 'fits' : 'does not fit'} in ${q(roomCalled(room.facts))}${clear}${where}. The widest circle ${fixtures.length === 0 ? 'the room holds' : 'its free floor holds'} is ${L(fit.widestCircle)} across.\n${extra.lines.join('\n')}\n${rule}`,
        data: { what, answer: { room: room.facts.id, ...fit, ...extra.data, ...(fixtures.length === 0 ? {} : { clearOf: fixtures.map((f) => f.id) }), ...(named === null ? {} : { library: named.name }) }, rule },
      }
    }
    if (what === 'route') {
      if (args['to'] === undefined) throw new ToolRefusal('what=route needs to: a room id, or "outside".')
      if (args['via'] !== undefined) {
        const whole = (id: string): string => wholeOf(survey.byId.get(id)!).room.facts.id
        const ids = viaRoomIds(survey.plan, args)
        const target = args['to'] === 'outside' ? 'outside' : whole(roomArg(survey.plan, args['to'], 'to'))
        const walk = routeThrough(survey, whole(roomOf().facts.id), ids.map(whole), target)
        const said = viaRouteAnswer(survey, walk, L)
        return { text: [...said.lines, WALKED_RULE].join('\n'), data: { what, answer: said.answer, rule: WALKED_RULE } }
      }
      if ((args['x'] === undefined) !== (args['y'] === undefined)) throw new ToolRefusal('what=route takes x and y together: the point the route starts from.')
      if (args['x'] !== undefined && args['start'] !== undefined) throw new ToolRefusal('what=route starts at start or at the point x, y, not both.')
      // LVL-46: a place no room is drawn as, that a lift or stair says it serves, is reached at the one that serves it.
      let servedPlace: { readonly place: string; readonly kind: 'stair' | 'lift'; readonly by: string; readonly name: string } | null = null
      let askedTo: string
      if (args['to'] === 'outside') askedTo = 'outside'
      else {
        try {
          askedTo = roomArg(survey.plan, args['to'], 'to')
        } catch (refusal) {
          const serving = typeof args['to'] === 'string' ? servingRooms(survey.plan, args['to']) : []
          if (serving.length === 0) throw refusal
          const startRoom = args['room'] !== undefined ? survey.plan.rooms.find((r) => r.id === args['room']) : undefined
          const startFloor = startRoom !== undefined ? floorOf(startRoom) : floorArg(survey.plan, args['floor'])
          const chosen = serving.find((s) => s.floor === startFloor) ?? serving[0]!
          askedTo = chosen.room
          servedPlace = { place: args['to'] as string, kind: chosen.served.kind, by: chosen.served.id, name: chosen.served.name }
        }
      }
      const onFloor = floorArg(survey.plan, args['floor'])
      // ARE-81: with no room, the point's room, or every room of the floor measured for its farthest point.
      let floorFarthest: { floor: string; found: ReturnType<typeof farthestOnFloor> } | null = null
      let asked: SurveyRoom
      if (args['room'] !== undefined) asked = roomOf()
      else if (args['x'] !== undefined) {
        const point = { x: args['x'] as number, y: args['y'] as number }
        const at = roomAtPoint(survey, point, onFloor)
        if ('floors' in at) throw new ToolRefusal(`Rooms on more than one floor are under the point ${L(point.x)}, ${L(point.y)}: name its floor (floor), one of ${at.floors.map((f) => floorNameOf(survey, f)).join(', ')}.`)
        if ('none' in at) throw new ToolRefusal(`The point ${L(point.x)}, ${L(point.y)} is on no room's floor${onFloor === undefined ? '' : ` on ${floorNameOf(survey, onFloor)}`}: a route starts from a point on a room's floor.`)
        asked = at.room
      } else {
        const floors = planFloors(survey.plan)
        if (onFloor === undefined && floors.length > 1) throw new ToolRefusal(`start=farthest point with no room measures every room of one floor: name it (floor), one of ${floors.map((f) => floorNameOf(survey, f.id)).join(', ')}.`)
        const floor = onFloor ?? floors[0]!.id
        const goalRoom = askedTo === 'outside' ? undefined : survey.byId.get(askedTo)
        const whole = goalRoom === undefined ? askedTo : (goalRoom.facts.zoneOf ?? askedTo)
        const found = farthestOnFloor(survey, floor, whole)
        if (found.rooms.length === 0) {
          const text = [say('en', 'route.farthest.unreached', { rooms: found.unreached.length === 0 ? floorNameOf(survey, floor) : joined(found.unreached.map((id) => ({ name: roomCalledById(survey, id) })), 'join.and') }), FARTHEST_RULE].join('\n')
          return { text, data: { what, answer: { found: false, floor, farthest: [], unreached: found.unreached }, rule: FARTHEST_RULE } }
        }
        floorFarthest = { floor, found }
        asked = survey.byId.get(found.rooms[0]!.room)!
      }
      // CNT-8: a zone is no place of its own: the way starts or ends in its room.
      const start = wholeOf(asked)
      const goal = askedTo === 'outside' ? undefined : survey.byId.get(askedTo)
      const end = goal === undefined ? null : wholeOf(goal)
      const room = start.room
      const to = askedTo === 'outside' ? 'outside' : (end?.room.facts.id ?? askedTo)
      const said = [start.said, end === null ? null : end.said].filter((line): line is string => line !== null)
      const zones = { ...(start.said === null ? {} : { fromZone: asked.facts.id }), ...(end === null || end.said === null ? {} : { toZone: askedTo }) }
      const given = args['x'] === undefined ? null : { x: args['x'] as number, y: args['y'] as number }
      if (given !== null && !pointInPolygon(given, room.polygon, room.holes)) throw new ToolRefusal(`The point ${L(given.x)}, ${L(given.y)} is not on the floor of ${q(roomCalled(room.facts))}: a route starts from a point on its first room's floor.`)
      // ARE-81: the farthest point of the room (or the floor's farthest room) by its nearest way.
      const farthest: Farthest | null = floorFarthest !== null ? floorFarthest.found.rooms[0]! : args['start'] === 'farthest point' && room.facts.id !== to ? farthestPoint(survey, room.facts.id, to) : null
      const plainStart = args['start'] === undefined || args['start'] === 'farthest point' ? {} : { start: args['start'] as 'middle' | 'door' | 'farthest corner' }
      const route = farthest !== null && args['end'] === undefined ? farthest.route : routeBetween(survey, room.facts.id, to, true, { ...(farthest !== null ? { start: { ...farthest.point, as: 'farthest point' as const } } : given !== null ? { start: given } : plainStart), ...(args['end'] === undefined ? {} : { end: args['end'] as 'middle' | 'door' }) })
      if (route === null) {
        // ARE-28: from a floor above the ground that nothing joins to the ground floor, the answer says why.
        const noStair = to === 'outside' ? floorsWithNoStair(survey.plan).find((f) => f.floor === room.facts.floor) : undefined
        const floorName = planFloors(survey.plan).find((f) => f.id === noStair?.floor)?.name ?? noStair?.floor ?? ''
        const why = noStair === undefined ? [] : [english({ key: 'check.noStair.route', values: { floor: { name: floorName }, room: { name: roomCalled(room.facts) } } })]
        // ARE-46: a doorway an item leaves no clear width in is closed; the answer names it and the item.
        const shut = wayGraph(survey, room.facts.floor).blocked.map((b) => ({ via: b.opening, between: b.rooms, by: b.by }))
        const shutLines = shut.map((b) => say('en', 'route.blockedDoorway', { kind: survey.plan.openings.find((o) => o.id === b.via)?.type === 'door' ? 'door' : 'opening', via: { name: b.via }, rooms: joined(b.between.map((id) => ({ name: roomCalledById(survey, id) })), 'join.and'), items: joined(b.by.map((id) => ({ name: id })), 'join.comma') }))
        // ARE-63: from a floor the way-out check does not follow (no stair to the ground floor), the answer says so too.
        const notChecked = to === 'outside' && noStair === undefined ? notCheckedOf(survey, room.facts.floor) : null
        const unchecked = notChecked === null ? [] : [say('en', 'route.notChecked.none', { floor: { name: floorNameOf(survey, notChecked.floor) } })]
        const upLines = to === 'outside' ? doorsOutAboveGround(survey, room.facts.floor) : []
        // ARE-128: between two rooms, the answer says why no way was found, and the way out and back in.
        const notFoundBecause = to === 'outside' ? null : whyNoRoute(survey, room.facts.id, to)
        // ARE-104: the doors left out for their state, on every floor.
        const stated = doorsLeftOut(survey, planFloors(survey.plan).map((f) => f.id), to === 'outside')
        return { text: [...said, `There is no way from ${q(roomCalled(room.facts))} to ${to === 'outside' ? 'the outside' : q(roomCalledById(survey, to))} through the plan's doors and openings.`, ...shutLines, ...doorsLeftOutLines(survey, stated), ...why, ...(notFoundBecause?.lines ?? []), ...upLines, ...unchecked, EMPTY_ROOM_RULE].join('\n'), data: { what, answer: { found: false, ...(notFoundBecause === null ? {} : { why: notFoundBecause.reason, whyDetail: { out: notFoundBecause.out, in: notFoundBecause.in, ...(notFoundBecause.buildings === undefined ? {} : { buildings: notFoundBecause.buildings }) } }), ...(noStair === undefined ? {} : { noStair }), ...(notChecked === null ? {} : { notChecked }), ...(shut.length === 0 ? {} : { blocked: shut }), ...(stated.length === 0 ? {} : { doorStates: stated }), ...zones }, rule: EMPTY_ROOM_RULE } }
      }
      const name = (id: string): string => (id === 'outside' ? 'outside' : id === COMMON_PARTS ? say('en', 'route.commonParts') : q(roomCalledById(survey, id)))
      // ARE-63: a way out from a floor the way-out check does not follow is said as such.
      const notChecked = to === 'outside' ? notCheckedOf(survey, room.facts.floor) : null
      const steps = route.steps.map((s) => `${s.type} ${q(s.via)}${s.width === null ? '' : ` ${L(s.width)}`}${s.slope === undefined ? '' : ` at ${Math.round(s.slope * 10) / 10} %`} into ${name(s.into)}`).join(', then ')
      const widths = route.rooms.map((id) => {
        const r = survey.byId.get(id)!
        return `${name(id)} ${L(measureRoom(r).widestCircle)}`
      }).join(', ')
      const at = (f: Farthest): string => `${L(f.point.x)}, ${L(f.point.y)}`
      const farthestLines = farthest === null
        ? []
        : floorFarthest !== null
          ? [
              say('en', 'route.farthest.floor', { floor: floorNameOf(survey, floorFarthest.floor), to: name(to), rooms: floorFarthest.found.rooms.map((f) => `${name(f.room)} ${L(f.route.length!)} at ${at(f)}`).join(', ') }),
              ...(floorFarthest.found.unreached.length === 0 ? [] : [say('en', 'route.farthest.unreached', { rooms: joined(floorFarthest.found.unreached.map((id) => ({ name: roomCalledById(survey, id) })), 'join.and') })]),
              FARTHEST_RULE,
            ]
          : [say('en', 'route.farthest.room', { room: name(room.facts.id), to: name(to), x: L(farthest.point.x), y: L(farthest.point.y), length: L(farthest.route.length!) }), FARTHEST_RULE]
      const farthestData = farthest === null
        ? {}
        : floorFarthest !== null
          ? { floor: floorFarthest.floor, farthest: floorFarthest.found.rooms.map((f) => ({ room: f.room, point: f.point, length: f.route.length })), ...(floorFarthest.found.unreached.length === 0 ? {} : { unreached: floorFarthest.found.unreached }) }
          : { farthest: [{ room: farthest.room, point: farthest.point, length: farthest.route.length }] }
      const stated = doorsLeftOut(survey, route.floors, to === 'outside')
      const onlyStairs = onlyThroughStairs(survey, route)
      const lines = [
        ...said,
        ...farthestLines,
        `From ${name(route.from)} to ${name(route.to)}: ${steps}.`,
        ...(servedPlace === null ? [] : [say('en', servedPlace.kind === 'stair' ? 'route.servedBy.stair' : 'route.servedBy.lift', { place: { name: servedPlace.place }, lift: { name: servedPlace.name } })]),
        // ARE-21: to outside, the nearest way out by walked length, and the ones passed over.
        ...(route.exit === undefined
          ? []
          : [`Nearest way out: ${route.steps.at(-1)!.type} ${q(route.exit)}, the shortest walked of ${(route.otherExits?.length ?? 0) + 1}.${route.otherExits && route.otherExits.length > 0 ? ` Others: ${route.otherExits.map((e) => `${e.type} ${q(e.via)} ${e.length === null ? 'not measured' : L(e.length)}`).join(', ')}.` : ''}`]),
        // ARE-70: a way out onto the common parts, a flat's front door onto its landing, ends there.
        ...(route.onto === COMMON_PARTS ? [say('en', 'route.commonParts.onward')] : []),
        // ARE-78: between rooms on different floors, the other stairs or lifts off its floor, and a way by a lift.
        ...(route.otherWays === undefined || route.otherWays.length === 0 ? [] : [say('en', 'route.otherWays', { ways: route.otherWays.map((w) => `${w.type} ${q(w.via)} ${w.length === null ? 'not measured' : L(w.length)}`).join(', ') })]),
        ...(route.steps.some((s) => s.type === 'lift') ? [say('en', 'route.byLift')] : []),
        // CMD-111: the only way to the end of a stretch is through a stair or lift room.
        ...onlyStairs.map((o) => say('en', 'route.onlyThroughStair', { from: name(o.from), to: name(o.to), room: name(o.room) })),
        // ARE-104: the doors on its floors it left out for their state.
        ...doorsLeftOutLines(survey, stated),
        ...(notChecked === null ? [] : [say('en', 'route.notChecked.found', { floor: { name: floorNameOf(survey, notChecked.floor) } })]),
        ...(route.startPoint === null || route.endPoint === null ? [] : [`Walked from ${L(route.startPoint.point.x)}, ${L(route.startPoint.point.y)} (${route.startPoint.at}) to ${L(route.endPoint.point.x)}, ${L(route.endPoint.point.y)} (${route.endPoint.at}).`]),
        // ARE-78: a way that is only a stair or a lift passes no door and no open side.
        ...(route.narrowestPassage ? [`Narrowest door or opening on the way: ${q(route.narrowestPassage.via)}, ${L(route.narrowestPassage.width)}.`] : route.steps.every((s) => s.type === 'stair' || s.type === 'lift' || s.type === 'ramp') ? [] : ['No door or opening on the way, only open sides.']),
        `Widest circle in each room on the way: ${widths}.`,
        // VEW-9: the length, and each room's share of it.
        ...(route.length === null
          ? [walkGapLine(route.gap, name)]
          : [`Walked, ${L(route.length)}: ${route.legs.map((leg) => `${name(leg.room)} ${L(leg.length)}`).join(', ')}, ${route.onStairs === null || route.onStairs === 0 ? 'and ' : ''}${L(route.length - route.legs.reduce((sum, leg) => sum + leg.length, 0) - (route.onStairs ?? 0))} through the walls${route.onStairs === null || route.onStairs === 0 ? '' : ` and ${L(route.onStairs)} along the stairs`}.`, WALKED_RULE]),
      ]
      // ARE-45: the same fields with or without a width: a body or trolley of the width given, or
      // Grid's own indicator, is set against the way (CNT-13), clear of the fixtures. A way up or
      // down stairs is not measured for a body: its widths are not worked out here.
      const figure = figureOf(args['width'], 'usePassageWidth')
      const onStairs = new Set(route.floors).size > 1
      const wide = onStairs ? null : wideRoute(survey, room.facts.id, to, figure.value, route.onto)
      const body = wide === null
        ? { code: 'use/passage-width', figure, width: figure.value, through: null, way: null, shortest: null, narrower: [] }
        : { code: 'use/passage-width', figure, ...wide }
      const bodyLines = wide === null ? [`A body or trolley ${L(figure.value)} wide (${figure.from === 'person' ? 'the width you gave' : 'Grid\'s own indicator'}) is not set against this way: it goes up or down ${route.steps.some((s) => s.type === 'lift') ? 'by a lift, and its width is' : 'stairs, and their widths are'} not measured here.`] : [...wideRouteLines(survey, wide, figure, L), indicatorRuleOf(survey)]
      // CMD-96: the walked length and the circles are the empty room's; the way for a body keeps clear of what stands, and its rule names it.
      const routeRule = wide === null ? EMPTY_ROOM_RULE : say('en', 'route.rule.emptyAndClear')
      return { text: [...lines, routeRule, ...bodyLines].join('\n'), data: { what, answer: { found: true, ...route, ...farthestData, ...(notChecked === null ? {} : { notChecked }), ...(stated.length === 0 ? {} : { doorStates: stated }), ...(onlyStairs.length === 0 ? {} : { onlyThroughStair: onlyStairs }), ...body, ...zones, ...(servedPlace === null ? {} : { servedPlace }) }, rule: routeRule } }
    }
    if (args['under'] === undefined) throw new ToolRefusal('what=narrow needs under: the person\'s figure in metres.')
    const under = args['under'] as number
    const schedule = planSchedule(survey, { types: ['door', 'opening'], narrowerThan: under })
    const name = (id: string): string => (survey.facts.rooms.has(id) ? q(roomCalled(survey.facts.rooms.get(id)!)) : id)
    const doors = schedule.rows.flatMap((row) => row.items.map((item) => ({ id: item.id, type: row.type, width: row.width, between: item.between })))
    const rooms = survey.rooms.filter((r) => r.polygon.length >= 3).map((r) => measureRoom(r)).filter((r) => r.widestCircle < under - tolerance('noLength'))
    const lines = [
      doors.length === 0 ? `No door or opening is narrower than ${L(under)}.` : `Narrower than ${L(under)}: ${doors.map((d) => `${d.type} ${q(d.id)} ${L(d.width)} (${name(d.between[0])} ↔ ${name(d.between[1])})`).join('; ')}.`,
      rooms.length === 0 ? `Every room holds a circle ${L(under)} across.` : `Rooms whose widest circle is under ${L(under)}: ${rooms.map((r) => `${q(r.name)} ${L(r.widestCircle)}`).join(', ')}.`,
      'These are the person\'s own figures, not a rule from any code or standard. Door sizes are the hole in the wall; the clear width past a door leaf is less.',
      EMPTY_ROOM_RULE,
    ]
    return { text: lines.join('\n'), data: { what, answer: { under, openings: doors, rooms: rooms.map((r) => ({ id: r.id, name: r.name, widestCircle: r.widestCircle })) }, rule: EMPTY_ROOM_RULE } }
  },
}

/**
 * ARE-18: why a route's walked length is not given, with the room it stops at: no outline Grid
 * can draw (which grid_check names), a doorway not found on its side, or no line across its floor.
 */
/**
 * ARE-70: the doors out of a floor above the ground, each said with how to mark it when it is the
 * front door onto the common landing: a door the plan does not mark is read as one to the outside.
 */
function doorsOutAboveGround(survey: Survey, floor: string): string[] {
  const site = groundLevel(survey.plan)
  if (!site.aboveGround(floor)) return []
  const { next, openings } = wayGraph(survey, floor)
  const height = num(metresText(site.above.get(floor) ?? 0))
  const lines: string[] = []
  for (const [room, ways] of [...next].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    for (const w of ways) {
      const opening = openings.get(w.via)
      // ARE-93: a door that opens onto the ground at its floor is a way out, not a door in mid-air.
      if (w.room !== OUTSIDE || opening === undefined || opening.type !== 'door' || site.wayOutBy(floor, opening)) continue
      lines.push(say('en', 'route.doorOutAboveGround', { kind: 'door', via: name(opening.id), room: name(roomCalledById(survey, room)), height, wall: name(opening.wall) }))
    }
  }
  return lines
}

/** ARE-63: the way-out check's note on a floor whose way out it does not follow, or null. */
function notCheckedOf(survey: Survey, floor: string): { reason: 'no_stairs'; floor: string } | null {
  return floorsNotChecked(survey).has(floor) ? { reason: 'no_stairs', floor } : null
}

/** ARE-127: grid_measure what=loop, what=deadends and what=carry, their arguments checked against the plan. */
function circulationMeasure(survey: Survey, what: 'loop' | 'deadends' | 'carry', args: Record<string, unknown>, units: Display): Answer {
  if (args['room'] !== undefined && args['from'] !== undefined && args['room'] !== args['from']) throw new ToolRefusal('what=carry takes from or room, the room it starts in, not two different ones.')
  const asked = args['room'] ?? args['from']
  const id = asked === undefined ? undefined : roomArg(survey.plan, asked)
  const room = id === undefined ? undefined : survey.byId.get(id)
  if (room !== undefined && room.polygon.length < 3) throw new ToolRefusal('That room has no outline Grid can measure; grid_check says why.')
  const whole = room === undefined ? undefined : (room.facts.zoneOf ?? room.facts.id)
  if (what === 'carry') {
    if (whole === undefined) throw needsRoom(what)
    if (args['to'] === undefined) throw new ToolRefusal('what=carry needs to: a room id, or "outside".')
    if (args['length'] === undefined || args['width'] === undefined) throw new ToolRefusal('what=carry needs length and width: the body carried, such as 2.3 and 1.0 for a bed.')
    const to = args['to'] === 'outside' ? 'outside' : roomArg(survey.plan, args['to'], 'to')
    const found = carryAnswer(survey, units, { room: whole, to, length: args['length'] as number, width: args['width'] as number })
    return { text: [...found.lines, CARRY_RULE].join('\n'), data: { what, answer: found.data, rule: CARRY_RULE } }
  }
  if (whole !== undefined && args['floor'] !== undefined) throw new ToolRefusal(`what=${what} takes room or floor, not both: the room names its floor.`)
  const floor = floorArg(survey.plan, args['floor'])
  const ask = { ...(whole === undefined ? {} : { room: whole }), ...(floor === undefined ? {} : { floor }) }
  if (what === 'loop') {
    const found = loopAnswer(survey, units, ask)
    const rule = LOOP_RULE(units)
    return { text: [...found.lines, rule].join('\n'), data: { what, answer: found.data, rule } }
  }
  const found = deadEndsAnswer(survey, units, ask)
  return { text: [...found.lines, DEADENDS_RULE].join('\n'), data: { what, answer: found.data, rule: DEADENDS_RULE } }
}

function floorNameOf(survey: Survey, floor: string): string {
  return planFloors(survey.plan).find((f) => f.id === floor)?.name || floor
}

function walkGapLine(gap: WalkGap | null, name: (id: string) => string): string {
  if (gap === null || gap.reason === 'no outline') return `The walked length is not given: ${gap === null ? 'a room on the way' : name(gap.room)} has no outline Grid can draw, so its floor is not measured either; grid_check names what stops it.`
  if (gap.reason === 'doorway') return `The walked length is not given: the doorway ${q(gap.via ?? '')} is not found on the side of ${name(gap.room)}, so the way cannot be walked through it.`
  return `The walked length is not given: no line from doorway to doorway keeps to the floor of ${name(gap.room)}.`
}

// ---------------------------------------------------------------------------------------------
// grid_view

/** VEW-3: the camera record's shape, as `grid_view` and `grid_save_view` give it. */
const POINT3 = { type: 'array', items: NUMBER, minItems: 3, maxItems: 3 }
export const CAMERA_SCHEMA = {
  type: 'object',
  properties: {
    target: objectSchema({ room: NULLABLE_STRING, point: POINT3 }),
    bearing: NUMBER,
    bearingFrom: { type: 'string', enum: ['north', 'plan up'] },
    north: NULLABLE_NUMBER,
    tilt: NUMBER,
    distance: NUMBER,
    eyeHeight: NUMBER,
    floor: STRING,
    lens: objectSchema({ focalLength: NUMBER, sensor: objectSchema({ width: NUMBER, height: NUMBER }) }),
    cut: NULLABLE_STRING,
    floors: listSchema(STRING),
    standingIn: objectSchema({ room: NULLABLE_STRING, name: NULLABLE_STRING, floor: NULLABLE_STRING, words: STRING }),
    position: POINT3,
    direction: POINT3,
    up: POINT3,
    fieldOfView: NUMBER,
    aspectRatio: NUMBER,
  },
  required: ['target', 'bearing', 'bearingFrom', 'north', 'tilt', 'distance', 'eyeHeight', 'floor', 'lens', 'cut', 'floors', 'standingIn', 'position', 'direction', 'up', 'fieldOfView', 'aspectRatio'],
} as const

/** VEW-3: the camera argument: a record grid_view returned, read field by field. */
export const CAMERA_ARG: ArgSpec = {
  type: 'object',
  description: 'A camera record exactly as grid_view returned it in camera, to start from: the view is taken again from its target, bearing, tilt, distance, lens and cut, with any of them changed here or by the other arguments. Its other fields are worked out again.',
  examples: [{ target: { room: 'living', point: [3.2, 2.5, 1.35] }, bearing: 135, north: null, tilt: 30, distance: 24, lens: { focalLength: 28.970563 }, cut: null }],
  schema: {
    type: 'object',
    properties: {
      target: { type: 'object', properties: { room: NULLABLE_STRING, point: POINT3 } },
      bearing: NUMBER,
      north: NULLABLE_NUMBER,
      tilt: NUMBER,
      distance: NUMBER,
      lens: { type: 'object', properties: { focalLength: NUMBER } },
      cut: NULLABLE_STRING,
    },
    required: ['target', 'bearing', 'tilt', 'distance', 'lens'],
  },
  read(value) {
    try {
      return settingOfCamera(value as Record<string, unknown>)
    } catch (error) {
      if (error instanceof CameraRefused) throw new ToolRefusal(error.message)
      throw error
    }
  },
}

const deg1 = (value: number): string => `${Number(value.toFixed(1))}°`

/** What bearing 0 is, in the record's words. */
function bearingFromText(camera: CameraRecord): string {
  return camera.bearingFrom === 'north' ? `clockwise from the north the plan states (${northWords(camera.north!)})` : 'clockwise from the top of the drawing, as the plan states no north'
}

/** VEW-59: the line that says a camera stands inside a wall, which draws as one flat field, and where it would clear it. */
function insideWallLines(plan: FloorPlan, camera: CameraRecord): string[] {
  const inside = cameraInsideWall(plan, camera)
  if (inside === null) return []
  const way = inside.clearDistance === null
    ? 'Point it from outside the wall, or from a room.'
    : `A distance of ${m(inside.clearDistance)} m from what it is pointed at (${m(inside.clearDistance - camera.distance)} m further out along its bearing) stands it clear of the walls.`
  return [`The camera stands inside wall ${q(inside.wall)}, so the picture is the wall's inside, a flat field with nothing in it. ${way}`]
}

/**
 * VEW-3: the camera in a few lines: what it is pointed at, from where, how high, its lens, where
 * it stands (S-16), and how to move it in one call.
 */
export function cameraLines(plan: FloorPlan, camera: CameraRecord): string[] {
  const room = camera.target.room === null ? null : plan.rooms.find((r) => r.id === camera.target.room) ?? null
  const side = compassPoint(drawingBearing(camera.bearing, planOrientation(plan)))
  const [x, y, z] = camera.target.point
  const at = `(${m(x)}, ${m(y)}, ${m(z)})${room === null ? '' : ` for ${q(room.name)} (${q(room.id)})`}`
  const looking = camera.tilt === 0 ? 'looking level' : camera.tilt > 0 ? `looking ${deg1(camera.tilt)} down` : `looking ${deg1(-camera.tilt)} up`
  return [
    `Camera: pointed at ${at}, from bearing ${deg1(camera.bearing)} (${bearingFromText(camera)}), on the ${side} side of the drawing; ${looking}, ${m(camera.distance)} m away; the eye ${m(camera.eyeHeight)} m above floor ${q(camera.floor)}; lens ${Number(camera.lens.focalLength.toFixed(2))} mm on a ${camera.lens.sensor.width} × ${camera.lens.sensor.height} mm sensor (${deg1(camera.fieldOfView)} tall). ${camera.cut === null ? 'The whole building is shown.' : `Floor ${q(camera.cut)} is cut away: nothing above it is drawn.`}`,
    `It stands ${camera.standingIn.words}.`,
    ...insideWallLines(plan, camera),
    'The record is in camera. For another view, send it back to grid_view kind=3d as camera with the numbers changed, or with turn (degrees round the target, above 0 to the camera\'s left) and tilt_by (degrees, below 0 lower); grid_save_view saves it by name.',
  ]
}

/**
 * VEW-26: the pieces a long floor is drawn in (`pictureTiles`), the frame of the one asked for,
 * and the lines that say so. Refused, with why, for a piece the floor does not have.
 */
function tilesOf(plan: FloorPlan, floor: string, dimensions: boolean, cropped: boolean, asked: number | undefined): { tiles: Bounds[]; frame: Bounds | undefined; piece: number | null; lines: string[] } {
  if (asked !== undefined && cropped) throw new ToolRefusal('Pass crop or tile, not both: each frames part of the floor.')
  if (asked !== undefined && !Number.isInteger(asked)) throw new ToolRefusal('tile takes a whole number: the piece to draw, from 1.')
  const tiles = cropped ? [] : pictureTiles(plan, { floor, showDimensions: dimensions })
  if (asked !== undefined && tiles.length === 0) throw new ToolRefusal(`Floor ${q(floor)} is drawn whole large enough to read, not in pieces: leave tile out.`)
  if (asked !== undefined && asked > tiles.length) throw new ToolRefusal(`Floor ${q(floor)} is drawn in ${tiles.length} pieces: tile takes 1 to ${tiles.length}.`)
  if (tiles.length === 0) return { tiles, frame: undefined, piece: null, lines: [] }
  if (asked !== undefined) {
    const next = asked < tiles.length ? ` tile=${asked + 1} draws the next.` : ' It is the last.'
    return { tiles, frame: tiles[asked - 1], piece: asked, lines: [`Piece ${asked} of ${tiles.length} of floor ${q(floor)}, which is far longer than it is wide; each piece overlaps the next a little.${next}`] }
  }
  const whole = pictureFrame(plan, { floor, showDimensions: dimensions })
  const [long, short] = [Math.max(whole.width, whole.height), Math.min(whole.width, whole.height)]
  return {
    tiles,
    frame: undefined,
    piece: null,
    lines: [`Floor ${q(floor)} is about ${Math.round(long)} m long and ${Math.round(short)} m across: drawn whole its labels are too small to read and crowd. tile=1 to tile=${tiles.length} draw it in ${tiles.length} pieces along its length, each overlapping the next, at ${TILE_PX_PER_METRE} px a metre or more.`],
  }
}

/** VEW-26: what a 3D picture was framed to, and how, when Grid framed it. */
function fitLines(framed: { camera: CameraRecord; fit: CameraFit | null; level: boolean }): string[] {
  if (framed.fit === null) return []
  const frame = framed.camera.aspectRatio < 1 ? 'a portrait frame' : 'a landscape frame'
  const what = framed.fit === 'room' ? 'the room' : 'the building'
  const level = framed.level ? ' It looks level from the eye height asked for, so upright lines stay upright.' : ''
  return [`Framed to ${what} (fit=${framed.fit}), in ${frame}: the camera stands as far as it needs to see all of it.${level}`]
}

/** The views the plan has saved, for the answer: so an agent knows it can call them up. */
function savedViewsLine(plan: FloorPlan): string[] {
  const views = plan.views ?? []
  if (views.length === 0) return []
  const names = views.slice(0, 10).map((v) => q(v.name))
  return [`Views saved with the plan, by name (view): ${names.join(', ')}${views.length > 10 ? ` and ${views.length - 10} more` : ''}.`]
}

/**
 * WRT-43: why a room is in no view, from the plan as read: the reader left it out (MSG-6), or it
 * cannot be drawn (its check line). Null when it is drawn, or the file holds no room by that id.
 */
function roomLeftOutWhy(loaded: LoadedPlan, id: string): string | null {
  const read = loaded.faults?.find((f) => (f.kind === 'part-left-out' || f.kind === 'id-clash') && f.part.list === 'rooms' && f.part.id === id)
  if (read !== undefined) return `room ${q(id)}, which was left out when the plan was read: ${faultText(read)}`
  if (!loaded.broken.has(id) || !loaded.plan.rooms.some((r) => r.id === id)) return null
  const issue = loaded.issues.find((i) => i.entity === 'room' && i.id === id && i.severity === 'error') ?? loaded.issues.find((i) => i.entity === 'room' && i.id === id)
  return `room ${q(id)}, which cannot be drawn${issue === undefined ? '' : `: ${issue.message.replace(/\.$/, '')} (${issue.code})`}`
}

/** WRT-43: refuses a view of a room that is in no view, saying why it is left out. */
function refuseLeftOutRoom(loaded: LoadedPlan, room: unknown, argument: string): void {
  if (typeof room !== 'string') return
  const why = roomLeftOutWhy(loaded, room)
  if (why !== null) throw new ToolRefusal(`${argument} names ${why}. It is in no view or measure until that is corrected; grid_check says how.`)
}

/** VEW-74: the space a crop keeps round its parts when no margin is named, in metres. */
const CROP_MARGIN = 0.5

/** VEW-74: what a crop framed: the floor drawn, the parts and the words that say so. */
interface CropFound {
  readonly floor: string
  readonly parts: readonly PartBounds[]
  readonly words: string
}

/**
 * VEW-74: the parts a crop names, on the first of `floors` that holds them all; refused with what
 * the first floor tried says. One term (an id, a room's name, a flat, a condition) is read whole
 * first, so a name with a comma in it still crops; else each term between commas.
 */
function cropParts(plan: FloorPlan, survey: Survey, floors: readonly string[], crop: string, loaded: LoadedPlan): CropFound {
  let first: unknown
  for (const floor of floors) {
    try {
      return { floor, ...cropOnFloor(plan, survey, floor, crop, loaded) }
    } catch (error) {
      if (!(error instanceof ToolRefusal)) throw error
      first ??= error
    }
  }
  throw first
}

function cropOnFloor(plan: FloorPlan, survey: Survey, floor: string, crop: string, loaded: LoadedPlan): { parts: readonly PartBounds[]; words: string } {
  // WRT-90: and the site's things, on the floor they are drawn on.
  const parts = [...partBounds(plan, floor), ...siteThingBounds(plan, floor)]
  const whole = cropTerm(plan, survey, floor, crop, parts, loaded, null)
  if (whole !== null) return whole
  const terms = crop.split(',').map((term) => term.trim()).filter((term) => term !== '')
  if (terms.length <= 1) return cropTerm(plan, survey, floor, terms[0] ?? crop, parts, loaded, 'crop')!
  const found = terms.map((term, i) => cropTerm(plan, survey, floor, term, parts, loaded, `crop's item ${i + 1}`)!)
  const byId = new Map(found.flatMap((one) => one.parts).map((part) => [part.id, part]))
  return { parts: [...byId.values()], words: `${terms.length} parts together: ${found.map((one) => one.words).join(', ')}` }
}

const CONDITION = /(!=|>=|<=|=|>|<)|\s+is\s+(missing|not set|set)$|\s+contains\s+/i

/**
 * One term of a crop on the floor: a part's id, a room's name (any case), a flat's id or name, or
 * the rooms meeting a condition. With `place` null, null when it names nothing; else refused,
 * naming the floor's rooms, by `place`.
 */
function cropTerm(plan: FloorPlan, survey: Survey, floor: string, term: string, parts: readonly PartBounds[], loaded: LoadedPlan, place: string | null): { parts: readonly PartBounds[]; words: string } | null {
  const byId = parts.find((p) => p.id === term)
  if (byId) return { parts: [byId], words: `${byId.kind} ${q(byId.id)}` }
  const wanted = term.trim().toLowerCase()
  // CMD-77: a room by the number the plan states for it, before its name.
  const numbered = plan.rooms.filter((r) => floorOf(r) === floor && r.number !== undefined && r.number.trim().toLowerCase() === wanted)
  const named = numbered.length > 0 ? numbered : plan.rooms.filter((r) => floorOf(r) === floor && r.name.trim().toLowerCase() === wanted)
  if (named.length > 1) throw new ToolRefusal(`${named.length} rooms on that floor answer to that: crop by id, one of ${named.map((r) => q(r.id)).join(', ')}.`)
  const room = named[0] && parts.find((p) => p.id === named[0]!.id)
  if (room) return { parts: [room], words: `${room.kind} ${q(room.id)}` }
  // A flat, by its id or its name: its rooms on this floor.
  const flat = planFlats(plan).find((f) => f.id === term.trim() || f.name.trim().toLowerCase() === wanted)
  if (flat !== undefined) {
    const rooms = flat.rooms.filter((r) => r.floor === floor).map((r) => parts.find((p) => p.id === r.id)).filter((p): p is PartBounds => p !== undefined)
    if (rooms.length > 0) return { parts: rooms, words: `flat ${q(flat.id)} (${rooms.length === 1 ? 'one room' : `${rooms.length} rooms`} on this floor)` }
    throw new ToolRefusal(`Flat ${q(flat.id)} has no room drawn on floor ${q(floor)}: its floors are ${flat.floors.map(q).join(', ') || 'none'}.`)
  }
  // The rooms that meet a condition on a field or fact, as grid_find reads one.
  if (CONDITION.test(term)) {
    const asked = askPlan(survey)
    let condition
    try {
      condition = readCondition(asked, term, place ?? 'crop')
      checkCondition(condition, place ?? 'crop')
    } catch (error) {
      if (!(error instanceof QueryRefused)) throw error
      if (place === null) return null
      throw new ToolRefusal(error.message)
    }
    const met = asked.parts.filter((part) => part.kind === 'room' && part.floor === floor && meets(asked, part, condition)).map((part) => parts.find((p) => p.id === part.id)).filter((p): p is PartBounds => p !== undefined)
    if (met.length > 0) return { parts: met, words: `the ${met.length === 1 ? 'one room' : `${met.length} rooms`} where ${fieldName(condition.field)} ${condition.test}${condition.value === null ? '' : ` ${condition.value}`}` }
    if (place === null) return null
    throw new ToolRefusal(`No room drawn on floor ${q(floor)} meets ${place}'s condition: grid_find with where finds the rooms that do, on every floor.`)
  }
  if (place === null) return null
  refuseLeftOutRoom(loaded, named[0]?.id ?? term, place)
  const onFloor = plan.rooms.filter((r) => floorOf(r) === floor)
  const rooms = nearestList(term, onFloor.map((r) => ({ id: r.id, note: r.name.trim() === '' ? ' (no name)' : ` (${q(r.name)})` })))
  throw new ToolRefusal(`${place} names no room, door, window, wall or item drawn on floor ${q(floor)}, nor a room's or a flat's name. Its nearest rooms: ${onFloor.length === 0 ? 'none' : rooms}.`)
}

/** VEW-74: a box of the plan to frame, its corners in order. */
interface CropBox {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function cropBoxArg(value: unknown): CropBox {
  const given = value as Record<string, unknown>
  const extra = Object.keys(given).filter((key) => key !== 'from' && key !== 'to')
  if (extra.length > 0) throw new ToolRefusal(`crop_box takes from and to, not ${extra.length > 3 ? 'others' : extra.map((key) => (key.length <= 64 && /^[A-Za-z0-9._-]+$/.test(key) ? q(key) : 'others')).join(', ')}.`)
  const point = (name: 'from' | 'to'): [number, number] => {
    const p = given[name]
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new ToolRefusal(`crop_box.${name} takes a corner as [x, y] in metres, for example [0, 0].`)
    return [p[0] as number, p[1] as number]
  }
  const [a, b] = [point('from'), point('to')]
  const box = { minX: Math.min(a[0], b[0]), minY: Math.min(a[1], b[1]), maxX: Math.max(a[0], b[0]), maxY: Math.max(a[1], b[1]) }
  if (!(box.maxX - box.minX > 0) || !(box.maxY - box.minY > 0)) throw new ToolRefusal('crop_box has no size: from and to must differ in both x and y.')
  return box
}

/** The frame for a box, with `margin` metres round it. */
function cropBoxFrame(box: CropBox, margin: number): Bounds {
  const min = { x: box.minX - margin, y: box.minY - margin }
  const max = { x: box.maxX + margin, y: box.maxY + margin }
  return { min, max, width: max.x - min.x, height: max.y - min.y }
}

/** A length in metres for the answer, to the centimetre, with no trailing zeros. */
function metres(value: number): string {
  return String(Number(value.toFixed(2)))
}

/**
 * VEW-74: every floor of the plan side by side, the lowest on the left, at one scale, each under
 * its name and framed to the same part of the plan: the sheet that puts plans side by side.
 */
async function allFloorsAnswer(plan: FloorPlan, asked: LookName, look: string, dimensions: boolean, language: Language): Promise<ViewAnswer> {
  const floors = planFloors(plan)
  const frame = buildingPictureFrame(plan, { look: pictureLook(asked), showDimensions: dimensions })
  const named = (f: (typeof floors)[number]): string => (f.name.trim() === '' ? f.id : f.name)
  const { sheetView } = await import('../draw/views')
  const sheet = await sheetView(floors.map((f) => ({ plan, title: named(f), floor: f.id, frame, showDimensions: dimensions })), asked, language)
  const pxPerMetre = 1 / sheet.panels[0]!.pixelToMetres.coefficients[0]
  const list = floors.map((f) => (named(f) === f.id ? q(f.id) : `${q(named(f))} (${q(f.id)})`)).join(', ')
  const lines = [
    `Every floor of the plan side by side, the lowest on the left, ${floors.length === 1 ? 'one floor' : `${floors.length} floors`}, each under its name: ${list}. Drawn in the ${look} look${peopleLook(pictureLook(asked)) ?? (dimensions ? ', with inside sizes' : ', without sizes')}: ${sheet.width} × ${sheet.height} px, all at one scale, 1 m = ${pxPerMetre.toFixed(1)} px.`,
    `Each floor is framed to the same part of the plan, x ${frame.min.x.toFixed(2)} to ${frame.max.x.toFixed(2)} and y ${frame.min.y.toFixed(2)} to ${frame.max.y.toFixed(2)} m, so a part above another stands over it. North is the top of each drawing.`,
    'For one floor drawn large, with each part\'s box, its problems marked, crop or tile, name its id in floor. Look at the picture before you describe it.',
  ]
  return {
    text: lines.join('\n'),
    data: { kind: 'plan', floor: null, floors: floors.map((f) => f.id), camera: null, view: null, pxPerMetre, sills: [], ids: [], boxes: [] },
    image: { data: sheet.png, mimeType: 'image/png' },
    picture: { bounds: null, panels: sheet.panels },
  }
}

/** The rooms, doors and windows of one floor, by id, as the check view draws them. */
function idsOnFloor(plan: FloorPlan, floor: string): string[] {
  const walls = new Map(plan.walls.map((w) => [w.id, floorOf(w)]))
  return [
    ...plan.rooms.filter((r) => floorOf(r) === floor).map((r) => r.id),
    ...plan.openings.filter((o) => walls.get(o.wall) === floor).map((o) => o.id),
  ]
}

/**
 * What comes with the check view (VEW-2): the rooms with their areas and what each opening
 * joins, by id (the agent's description), then the counts on the floor and the drawing's
 * problems. Ids are those drawn on the picture.
 */
function checkViewText(loaded: LoadedPlan, floor: string): string[] {
  const { plan } = loaded
  const walls = new Map(plan.walls.map((w) => [w.id, floorOf(w)]))
  const openings = plan.openings.filter((o) => walls.get(o.wall) === floor)
  const rooms = plan.rooms.filter((r) => floorOf(r) === floor).length
  const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`
  const doors = openings.filter((o) => o.type === 'door').length
  const windows = openings.filter((o) => o.type === 'window').length
  const lines = [
    'On the picture every room carries its id in brackets after its name, and every door, window and opening its id beside it.',
    `On floor ${q(floor)}: ${count(rooms, 'room')}, ${count(doors, 'door')}, ${count(windows, 'window')} and ${count(openings.length - doors - windows, 'doorless opening')}.`,
    describePlan(loaded, 'rooms', 'agent').trimEnd(),
  ]
  const issues = loaded.issues
  lines.push(`Problems in the drawing, on every floor: ${issues.length === 0 ? 'none found' : issues.length}.`)
  for (const issue of issues.slice(0, 8)) lines.push(`  ${issue.severity === 'error' ? 'left out' : 'worth a look'}, ${issue.entity} ${q(issue.id)}: ${issue.message}`)
  if (issues.length > 8) lines.push(`  … ${issues.length - 8} more: grid_check lists them all.`)
  return lines
}

/**
 * CNT-9: what a plan picture picks out: the parts `highlight` names, in one colour, and the parts
 * of the floor coloured by a field or a fact (`colour`), one colour per value. Ids not on the floor
 * drawn are counted, never drawn; an id the plan does not have is refused with the nearest one.
 */
function paintOf(survey: Survey, floor: string, by: string | undefined, highlight: readonly string[] | undefined, stated: FloorPlan = survey.plan, chosen?: ReadonlyMap<string, string>): {
  paint: Map<string, string>
  key: { colour: string; words: string }[]
  groups: { colour: string; value: Value; words: string; ids: string[] }[]
  lines: string[]
} | null {
  if (by === undefined && highlight === undefined) return null
  return asked(() => {
    const ask = askPlan(survey, { stated })
    const paint = new Map<string, string>()
    const key: { colour: string; words: string }[] = []
    const groups: { colour: string; value: Value; words: string; ids: string[] }[] = []
    const lines: string[] = []
    if (by !== undefined) {
      // CMD-94: shared with grid draw --colour; a field of numbers on an ordered ramp, unless the person chose the colours.
      const field = fieldOf(ask, by, 'colour')
      // VEW-139 (C38): with no colours on the call, the plan's own palette for the field, if it keeps one.
      const kept = chosen === undefined ? (paletteOf(stated, fieldName(field)) ?? paletteOf(survey.plan, fieldName(field))) : null
      const map = chosen ?? (kept === null ? undefined : new Map(Object.entries(kept.colours).map(([value, colour]) => [valueKey(value), colour.toLowerCase()] as const)))
      const painted = paintByField(ask, floor, field, map === undefined ? undefined : (words) => map.get(valueKey(words)))
      for (const [id, colour] of painted.paint) paint.set(id, colour)
      key.push(...painted.key)
      groups.push(...painted.groups)
      if (map !== undefined) lines.push(colourMapNote(map, groups, kept === null ? undefined : kept.field))
      lines.push(...painted.lines)
    }
    if (highlight !== undefined) {
      const known = new Map(ask.parts.filter((p) => p.kind !== 'floor').map((p) => [p.id, p] as const))
      const missing = highlight.filter((id) => !known.has(id))
      if (missing.length > 0) {
        const near = likelyId(missing[0]!, [...known.keys()])
        throw new ToolRefusal(`highlight names ${missing.length === 1 ? 'an id' : `${missing.length} ids`} the plan has no room, wall, door, window or opening for.${near === null ? '' : ` The nearest known id is ${q(near)}.`}`)
      }
      const here = highlight.filter((id) => known.get(id)!.floor === floor)
      for (const id of here) paint.set(id, HIGHLIGHT_COLOUR)
      key.push({ colour: HIGHLIGHT_COLOUR, words: 'Picked out' })
      groups.push({ colour: HIGHLIGHT_COLOUR, value: null, words: 'picked out', ids: here })
      const elsewhere = new Map<string, number>()
      for (const id of highlight) if (known.get(id)!.floor !== floor) elsewhere.set(known.get(id)!.floor, (elsewhere.get(known.get(id)!.floor) ?? 0) + 1)
      lines.push(`Picked out ${here.length} of the ${highlight.length} asked for on this floor${elsewhere.size === 0 ? '' : `; the others are on ${[...elsewhere].map(([f, n]) => `floor ${q(f)} (${n})`).join(', ')}`}.`)
    }
    return { paint, key, groups, lines }
  })
}

/**
 * VEW-70: on a plan of several floors, which of the parts to be demolished are on the floor drawn,
 * by id, and how many are on each other floor: a wall and a room by their own floor, an opening by
 * its wall's. `grid_check`'s count is for the whole plan.
 */
function demolishedHere(plan: FloorPlan, floor: string): string {
  const gone = idsInPhase(plan, 'demolished')
  const wallFloor = new Map(plan.walls.map((w) => [w.id, floorOf(w)] as const))
  const floors = new Map<string, string[]>()
  const put = (id: string, on: string): void => {
    if (!gone.has(id)) return
    gone.delete(id)
    floors.set(on, [...(floors.get(on) ?? []), id])
  }
  for (const wall of plan.walls) put(wall.id, floorOf(wall))
  for (const opening of plan.openings) put(opening.id, wallFloor.get(opening.wall) ?? 'ground')
  for (const room of plan.rooms) put(room.id, floorOf(room))
  const ids = floors.get(floor) ?? []
  const total = [...floors.values()].reduce((sum, list) => sum + list.length, 0)
  const shown = ids.slice(0, 12).map((id) => name(id))
  const parts = joined(ids.length > 12 ? [...shown, said('issue.part.more', { n: num(String(ids.length - 12)) })] : shown, 'join.comma')
  const elsewhere = joined([...floors].filter(([on]) => on !== floor).map(([on, list]) => said('view.phases.elsewhere', { floor: name(on), count: num(String(list.length)) })), 'join.comma')
  const counts = { total: num(String(total)), here: num(String(ids.length)), parts, elsewhere }
  return english(said(ids.length === total ? 'view.phases.here.all' : ids.length === 0 ? 'view.phases.here.none' : 'view.phases.here.some', counts))
}

/** LVL-9: a cut line as grid_view takes it: two points of the plan. */
interface CutArg {
  readonly from: [number, number]
  readonly to: [number, number]
}

/** LVL-9: reads cut, refusing a shape it does not take by name. */
function cutArg(value: unknown): CutArg {
  const given = value as Record<string, unknown>
  const extra = Object.keys(given).filter((key) => key !== 'from' && key !== 'to')
  if (extra.length > 0) throw new ToolRefusal(`cut takes from and to, not ${extra.length > 3 ? 'others' : extra.map((key) => (key.length <= 64 && /^[A-Za-z0-9._-]+$/.test(key) ? q(key) : 'others')).join(', ')}.`)
  const point = (name: 'from' | 'to'): [number, number] => {
    const p = given[name]
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new ToolRefusal(`cut.${name} takes a point as [x, y] in metres, for example [4.9, -2].`)
    return [p[0] as number, p[1] as number]
  }
  return { from: point('from'), to: point('to') }
}

/** VEW-30: the point kind=eye stands on, as [x, y]; VEW-75: or looks at (`look_at`). */
function pointArg(value: unknown, argument: 'stand_at' | 'look_at'): [number, number] {
  const given = value as Record<string, unknown>
  const extra = Object.keys(given).filter((key) => key !== 'x' && key !== 'y')
  if (extra.length > 0) throw new ToolRefusal(`${argument} takes x and y, not ${extra.length > 3 ? 'others' : extra.map((key) => (key.length <= 64 && /^[A-Za-z0-9._-]+$/.test(key) ? q(key) : 'others')).join(', ')}.`)
  const { x, y } = given
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) throw new ToolRefusal(`${argument} takes x and y as numbers in metres, for example { x: 3.2, y: 4.1 }.`)
  return [x, y]
}

/** A refusal a command option gives, as the tool's own, its option names as the tool's arguments. */
function asToolArg<T>(read: () => T): T {
  try {
    return read()
  } catch (error) {
    if (error instanceof UsageError) throw new ToolRefusal(error.message.replace(/--(marks|toward|section)\b/g, '$1'))
    throw error
  }
}

/** LVL-9: what the marks on a plan say, in a line. */
function marksText(marks: DrawingMarksAsked): string {
  const said: string[] = []
  if (marks.section != null) said.push(`the section's cut line from (${m(marks.section.from.x)}, ${m(marks.section.from.y)}) to (${m(marks.section.to.x)}, ${m(marks.section.to.y)}) as a chain line named A, its arrows looking to the ${marks.section.toward}`)
  // SHT-34: a set of sections, each line under its own letter.
  if ((marks.sections ?? []).length > 0) said.push(say('en', 'view.sections.marked', { lines: (marks.sections ?? []).map((s) => say('en', 'view.sections.markedLine', { label: s.label, from: `(${m(s.line.from.x)}, ${m(s.line.from.y)})`, to: `(${m(s.line.to.x)}, ${m(s.line.to.y)})`, toward: s.line.toward })).join('; ') }))
  if (marks.elevations === true) said.push('an elevation mark outside each main side of the building, its arrow at the side it shows, named by the way that side faces; kind=facade draws each, with side the side of the drawing it is seen from (north at the top)')
  if (marks.levels === true) said.push('each room\'s floor level under its name, in metres from the ground floor\'s floor level')
  if (marks.schedule != null) said.push('each room\'s and opening\'s mark in the schedules, in a box: a room\'s number over its name, as grid_schedule of=rooms numbers it, and each door\'s, window\'s and doorless opening\'s D1, W1 or O1 beside it, as of=openings, of=doors and of=windows list it')
  if (marks.access != null) said.push(`what grid_measure what=access measures, as tags: ${marks.access.routes.length} ${marks.access.routes.length === 1 ? 'way' : 'ways'} in and routes marked, dashed with an arrow at the end; each room\'s turning circle, dashed at its size; each door\'s clear width and sill; each step on a way with its height; ${[...marks.access.doors, ...marks.access.turning, ...marks.access.steps].filter((x) => x.short).length} short of the person\'s own figures, in heavy tags that name the figure`)
  if (marks.setOut === true) said.push('each fixture\'s set-out: its centre line as a chain line, a dimension from the nearer wall face at its side to that line and one from the wall face behind it to its front, as grid_schedule of=setout lists them')
  return `Marked on the plan: ${said.join('; ')}.`
}

/**
 * LVL-8: grid_view's facade: one side of the drawing in elevation, with what it shows in words and
 * as data (the side, the walls and openings seen, each floor's level, the ground).
 */
function facadeRoofLine(plan: FloorPlan): string {
  const stated = statedRoofWords(plan, (plan.floors ?? []).map((f) => f.id))
  return stated === '' ? 'The plan states no roof: the top of each part with nothing above is drawn flat.' : `The roof the plan states is drawn as it is: ${stated}.`
}

/**
 * VEW-76: what a look for people shows, for the plan answer's first line; null for any other look.
 */
function peopleLook(look: ReturnType<typeof pictureLook>): string | null {
  if (look === 'simple') return ' (rooms coloured by use, each room\'s name, width × depth and area in two units, the overall sizes along each side, the title and the floor\'s total area with its rule under the drawing, the north arrow when the plan states north, and none of grid_check\'s notes)'
  if (look === 'large') return ' (large print: rooms coloured by use, each room\'s name drawn large where it fits with its area in two units, no dimensions, the title and the floor\'s total area under the drawing, and none of grid_check\'s notes)'
  return null
}

async function facadeAnswer(plan: FloorPlan, args: Record<string, unknown>, language: Language = 'en', display?: Display, size?: PictureSize, limits: readonly HeightLimitLine[] = [], state?: PlanState): Promise<ViewAnswer> {
  if (args['side'] === undefined) throw new ToolRefusal(`kind=facade needs side: the side of the drawing to draw, one of ${FACADE_SIDES.join(', ')} (north is the top of the drawing).`)
  const side = args['side'] as FacadeSide
  const asked = (args['look'] as LookName | undefined) ?? 'working'
  const look = asked === drawingLook(asked) ? asked : `${drawingLook(asked)} (asked as ${asked})`
  const { facadeView, facadePaperPixels } = await import('../draw/views')
  // SHT-33: its dimension chains, the doors' and windows' with marks=["openings"], none with dimensions=false.
  const { facadeChainsArg, facadeChainLines, facadeChainData } = await import('./facadeChainAnswer')
  const dimensions = facadeChainsArg(args)
  const { elevationTitle } = await import('@ongrid/viewer/src/picture/sideTitle')
  const { ENGLISH_WORDS } = await import('@ongrid/viewer/src/picture/words')
  // VEW-92: refused before it is drawn when it would be too large at the paper scale asked.
  if (size?.paperScale !== undefined) checkPaperFits(size.paperScale, (scale) => facadePaperPixels(plan, side, scale, limits, state, dimensions), size.scale)
  // ARE-100: the person's height limit from the brief, drawn dashed over the buildings it is for.
  const view = await facadeView(plan, { side, look: asked, language, ...(display ? { display } : {}), ...(size === undefined ? {} : { size }), limits, ...(args['colour'] === 'use' ? { colourBy: 'use' as const } : {}), ...(state === undefined ? {} : { state }), ...(dimensions === undefined ? {} : { dimensions }) })
  const { facade } = view
  const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`
  const units = display ?? displayFor(undefined, undefined, plan, language)
  const levels = facade.levels.map((l) => `${q(l.name)} at ${levelText(l.level, units)}`).join(', ')
  const facing = facade.compass === null ? 'The plan states no north, so this is the side of the drawing only.' : `By the north the plan states, this side faces ${facade.compass.faces} (bearing ${Math.round(facade.compass.bearing)}°).`
  // CNT-49: on a slope, the ground line follows the ground along the face.
  const fall = facade.ground.fall
  const ends = facade.extent === null || fall === undefined ? null : [fall.at + fall.perMetre * facade.extent.u0, fall.at + fall.perMetre * facade.extent.u1]
  // VEW-86: through spot levels, the ground's profile along the face.
  const profile = facade.extent === null ? undefined : facade.ground.profile
  const along = profile === undefined || facade.extent === null ? null : facadeGroundLine(facade, facade.extent.u0, facade.extent.u1).map(([, z]) => z)
  const ground = along !== null
    ? `The ground follows the levels the site states (its spot levels, breaklines and pads) along this face, from ${levelText(along[0]!, units)} at its left to ${levelText(along.at(-1)!, units)} at its right, lowest ${levelText(Math.min(...along), units)}, highest ${levelText(Math.max(...along), units)}.`
    : ends !== null
    ? `The ground falls along this face, from ${levelText(ends[0]!, units)} at its left to ${levelText(ends[1]!, units)} at its right, the slope the site states.`
    : facade.ground.stated ? `The ground line is at ${levelText(facade.ground.level, units)}, the level the site states.` : "The site states no ground level: the ground line is drawn at the ground floor's floor level. " + english(said('site.ground.how'))
  const leftOut = facade.extent === null ? [] : facadeLeftOut(plan, facade)
  // SHT-57: each opening seen, with its box, size, sill, head and phase.
  const { facadeOpeningFigures, facadeOpeningBoxes } = await import('./facadeOpenings')
  const figures = facadeOpeningFigures(plan, facade, view.pixelToMetres)
  const lines = facade.extent === null
    ? [`Nothing of the plan faces ${side}: no outside face of any floor turns that way. ${facing}`]
    : [
        `Facade of the ${side} side of the drawing (north is its top), ${look}: ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px. ${facing}`,
        // VEW-92: its planner's title, and at a paper scale what that scale gives.
        size?.paperScale === undefined
          ? say('en', 'view.paperScale.title', { title: elevationTitle(plan, facade, ENGLISH_WORDS) })
          : say('en', 'view.paperScale.drawn', { scale: `1:${size.paperScale}`, px: view.pxPerMetre.toFixed(1), title: elevationTitle(plan, facade, ENGLISH_WORDS, size.paperScale) }),
        `It shows ${count(facade.walls.length, 'wall')} and ${count(facade.openings.length, 'opening')} (doors and windows), and ${count(facade.levels.length, 'floor')}: ${levels}. ${ground}`,
        ...(figures.length === 0 ? [] : ['Each opening seen is in boxes (id, kind and x, y, width, height in pixels from the picture\'s top-left corner) and, with its width and height, its sill and head above the ground at its middle and its phase, in facade.openingFigures.']),
        facadeRoofLine(plan),
        // VEW-95: what the plan states and this drawing leaves out, so the picture is not called complete.
        ...leftOut.map((entry) => entry.words),
        ...limitDrawnText(limits, units),
        ...facadeChainLines(view.chains),
        'The ground is the heaviest line, the outline against the sky the next; faces set back from the front are drawn lighter. Look at the picture before you describe it.',
        // SHT-45: its faces by use, when asked.
        ...(args['colour'] === 'use' ? ['Each face is tinted by the use of the room behind its wall, with the uses in the key under the drawing; a face with no room behind it keeps the wall\'s tone.'] : []),
      ]
  const data = {
    kind: 'facade',
    floor: null,
    camera: null,
    view: null,
    pxPerMetre: view.pxPerMetre,
    sills: [],
    ids: [...facade.openings],
    boxes: facadeOpeningBoxes(figures),
    facade: {
      side,
      compass: facade.compass,
      ground: facade.ground,
      levels: facade.levels,
      walls: facade.walls,
      openings: facade.openings,
      openingFigures: figures,
      // VEW-90: the columns seen, standing clear of the walls.
      columns: facade.columns,
      extent: facade.extent,
      // VEW-95: the stated parts it does not draw.
      leftOut: leftOut.map((entry) => ({ kind: entry.kind, ids: entry.ids, words: entry.words })),
      // ARE-100: the person's height limit lines drawn, each its level, words and the floors it is over.
      heightLimits: limits,
      // SHT-33: the chains drawn.
      dimensions: facadeChainData(view.chains),
    },
  }
  return { text: lines.join('\n'), data, image: { data: view.png, mimeType: 'image/png' }, picture: { svg: view.svg, bounds: null, pixelToMetres: view.pixelToMetres } }
}

/** ARE-100: the person's height limit in the brief beside the plan, as the lines an elevation or a section draws; none without one, or when the brief cannot be read. */
function briefHeightLimitLines(project: Parameters<typeof readBrief>[0], planFile: string, plan: FloorPlan, display: Display): HeightLimitLine[] {
  let wish
  try {
    wish = readBrief(project, planFile).brief?.figures.find((f) => f.figure === 'building_height')
  } catch {
    return []
  }
  return wish === undefined ? [] : heightLimitLines(heightLimitRows(plan, wish, display), display)
}

/** VEW-62: what a view hands back besides the answer: its SVG, made when asked for, and the plan's metres the picture covers. */
interface ViewAnswer extends Answer {
  readonly image: AnswerImage
  readonly picture?: {
    readonly svg?: () => string
    readonly bounds: WorldBounds | null
    readonly pixelToMetres?: PixelTransform
    readonly panels?: readonly { readonly floor: string | null; readonly pixelToMetres: PixelTransform }[]
  }
}

const PIXEL_TRANSFORM = objectSchema({
  space: { enum: ['plan', 'facade', 'section'] },
  coefficients: { type: 'array', items: NUMBER, minItems: 6, maxItems: 6 },
  area: objectSchema({ x: NUMBER, y: NUMBER, width: NUMBER, height: NUMBER }),
})

/** VEW-87: the shapes a view is drawn in, width to height. */
const ASPECTS: Readonly<Record<string, number>> = { '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '3:2': 3 / 2 }
const VIEW_ASPECTS = Object.keys(ASPECTS)

/** VEW-87: the size a view is asked at, checked before anything is drawn. */
function viewSizeOf(args: Record<string, unknown>, ext: string | null): PictureSize | undefined {
  const width = args['width'] as number | undefined
  const scale = args['scale'] as number | undefined
  const aspect = args['aspect'] === undefined ? undefined : ASPECTS[args['aspect'] as string]!
  if (width !== undefined && !Number.isInteger(width)) throw new ToolRefusal('width takes a whole number of pixels.')
  if (width !== undefined && scale !== undefined) throw new ToolRefusal('Pass width or scale, not both: width lays the picture out at that many pixels, scale draws the same picture with more.')
  if (scale !== undefined && (args['format'] === 'svg' || ext === '.svg')) throw new ToolRefusal('scale draws more pixels, and an svg has none: pass width for an svg, or leave scale out.')
  const most = limit('pictureLongestSide')
  const across = (width ?? DEFAULT_VIEW_WIDTH) * (scale ?? 1)
  if (across > most || (aspect !== undefined && across / aspect > most)) throw new ToolRefusal(`That picture would be ${Math.round(across)} × ${aspect === undefined ? 'more' : Math.round(across / aspect)} px; no side may pass ${most} px: ask a smaller width or scale.`)
  // VEW-92: an elevation or a section at a paper scale, for a set drawn alike.
  const paperScale = paperScaleOf(args)
  // VEW-105: a floor plan on a paper.
  const paper = paperOf(args)
  if (width === undefined && scale === undefined && aspect === undefined && paperScale === undefined && paper === undefined) return undefined
  return { ...(width === undefined ? {} : { width }), ...(scale === undefined ? {} : { scale }), ...(aspect === undefined ? {} : { aspect }), ...(paperScale === undefined ? {} : { paperScale }), ...(paper === undefined ? {} : { paper }) }
}

/** VEW-93: what the presentation look drew, for the answer. */
function presentationLine(plan: FloorPlan, camera: CameraRecord): string {
  if (camera.standingIn.room !== null) return 'In the presentation look, seen from inside: its colours and the sky behind the glass; the shadow and the posts are for a view from outside.'
  const posts = porchWalls(plan).size
  return `In the presentation look: light walls or their type's material, a tinted roof, a sky, a soft shadow on the ground from the light${posts === 0 ? '' : `, and each roofed outdoor space on posts (${posts} of its own edges drawn as posts)`}. The site is drawn as it is stated: a plot, paving, a pool or a lake shows only when the plan holds it (grid_change_site).`
}

/** The width a view is drawn at when none is asked. */
const DEFAULT_VIEW_WIDTH = 1200

const viewTool: GridTool = {
  name: 'grid_view',
  title: 'Draw a view of the plan',
  hint: 'write-file',
  description:
    'Use this when the person asks to see the plan: "can I see it", a floor plan, a 3D view from the garden side or from above, the front of the house as an elevation, the kitchen\'s east wall as an interior elevation, a section through the stair, "the living room from the south-west, from higher up", "a bit lower and more from the left", a view saved by name, "stand me in the kitchen looking at the garden", "can I see out sitting down", or a black and white drawing. '
    + 'To show the plan to a person (a buyer, a client, a family, a listing or a brochure), draw kind=plan with look=simple, and look=large for someone who reads small print badly; keep working for checking the drawing. '
    + 'kind=plan draws one floor from above with its sizes; kind=facade draws one side of the drawing (side: north, east, south or west; north is the top of the drawing) in elevation, every floor at its level, its doors and windows, the ground line heaviest and faces set back lighter; kind=3d draws the model through a camera: from a side or corner of the drawing (from), or a compass bearing from the plan\'s stated north (bearing), with tilt, distance, eye_height, lens, a room to point at and a floor cut away; kind=eye stands in a room, on its middle line (in a small room, in its doorway), at a door, an item or a corner of the room (at) or at a point (stand_at), with the eye eye_height above that room\'s own floor, never inside a fixture, and looks toward an opening, an item or a direction (toward) or a point (look_at), through lens and with tilt, in a one-point or two-point perspective if asked, and lists the window sills against that eye height; kind=section cuts every floor along a line (cut) and looks to one side of it (toward), with the levels, the room heights, and what Grid takes that the plan does not state dashed and listed; kind=site draws the site plan, for a site plan, a lot map or the plot with its buildings: the plot boundary, every building of the plan in solid fill with its name, storeys and height, the site\'s things with their labels, the set-back lines, the street edges, a scale bar and the north arrow, framed to the whole site; kind=stack draws the stacking diagram, for a developer\'s stack or a tower\'s uses floor by floor: every floor a band at its own level and floor-to-floor height, coloured by colour (kind, the kind of building each floor is, the default; zone, the zone fact on its rooms or floor; use, the uses of its rooms), labelled with its name, level, area and keys (a hotel floor) or units, with the lift banks beside it and one stack for each building; never draw one as text. kind=roof draws every roof from above: its eaves, verges, ridges, hips, valleys and parapets, its rooflights and an arrow down each sloped plane with its pitch. kind=plan with with_site draws the site faint under any floor, as for an upper floor\'s evacuation map that shows the assembly point outside. kind=elevation draws one wall of a room seen square on from inside (room, and wall: the way it looks out, east, or a wall id), the interior elevation drawn for every kitchen and bathroom: the face floor to ceiling, its doors and windows, the fixtures and furniture against it, its finish and finish bands, and dimension chains, in elevation. '
    + 'Every 3d and eye picture comes back with its camera record (camera: target, bearing, tilt, distance, eye height, lens in mm on a 36 × 24 mm sensor, cut, floors, where it stands, and position, direction, up and field of view as the BCF format writes them). To change the view, send camera back with turn, tilt_by or changed numbers; view calls up one saved with grid_save_view. '
    + 'With sun, a moment (CNT-58), kind=plan draws the shadow plan, the shadows the plan casts then shaded on the ground or on the floor\'s open spaces, and 3d and eye are lit from the sun then; both need the site\'s latitude and longitude. '
    + say('en', 'view.transform.help') + ' '
    + 'It returns the picture with the numbers that made it; look at the picture before you describe it. It changes nothing in the plan. It writes no file unless you pass out: a .png, .svg or .pdf name, written inside the project (a bare name goes into the exports folder beside the plan), with the path in the answer and, beside it, a .view.json with the picture\'s size, its pixels per metre and, for a plan, the plan\'s metres it covers; svg is not made for 3d or eye. Do not use for a file to hand on to another program (grid_export), to move the person\'s live preview (grid_preview) or to save a view (grid_save_view). The 3d model and the facade draw the roof each floor of the plan states (flat, mono-pitch, gable or hip, with its pitch), so a pitched roof the plan holds is drawn pitched; only where the plan states no roof is a flat one taken over the part with nothing above. The 3d model shows its roof from outside, or when a floor states one; a floor cut away is drawn open, and roof shows or hides it. Fixtures and furniture stand as plain blocks, in the 3d and eye pictures and cut in a section; it has no glass or door leaves. The drawing\'s figures are in the units argument, else the plan\'s display (how its person reads lengths), else metres.',
  args: {
    units: UNITS_ARG,
    decimal: DECIMAL_ARG,
    plan: PLAN_ARG,
    out: { type: 'string', maxLength: PATH_MAX, description: 'A .png, .svg or .pdf file to write the picture to, inside the project folder: a bare name goes into the exports folder beside the plan. A .view.json is written beside it with its size, pixels per metre and, for a plan, the plan\'s metres it covers. svg is not made for 3d or eye. Nothing is written when left out.', examples: ['plan-ground.png', 'exports/south.svg'] },
    kind: { type: 'string', required: true, enum: ['plan', 'facade', '3d', 'eye', 'section', 'site', 'elevation', 'stack', 'roof'], description: 'plan, facade, 3d, eye, section, site, elevation (one wall of a room from inside), stack or roof.', examples: ['plan', 'facade', 'stack'] },
    // VEW-87: what the answer carries, and the picture's size and shape.
    format: { type: 'string', enum: ['png', 'svg'], description: 'What the answer carries: png, the picture (the default), or svg, the drawing as the viewer\'s SVG text, each part with its data-id, as an embedded image/svg+xml resource and no picture, for a page or program to pick parts in. svg is made for plan, facade, section and site, not for 3d or eye. Not with scale.', examples: ['svg', 'png'] },
    width: { type: 'number', description: `The picture's width in pixels, ${limit('pictureNarrowest')} to ${limit('pictureLongestSide')}: the drawing is laid out again at that width, its labels keeping their size. 1200 when left out. Not with scale.`, examples: [1080, 2400], minimum: limit('pictureNarrowest'), maximum: limit('pictureLongestSide') },
    scale: { type: 'number', description: `For a png: pixels per picture pixel, 1 to ${limit('pictureScaleMost')}: the same drawing, sharper and larger. No side may pass ${limit('pictureLongestSide')} px. 1 when left out. Not with width or format=svg.`, examples: [2, 3] , minimum: 1, maximum: limit('pictureScaleMost') },
    aspect: { type: 'string', enum: VIEW_ASPECTS, description: 'The whole picture\'s shape, width to height, its key and label band included: 1:1 (square), 4:5 (portrait), 16:9 or 3:2 (landscape). The drawing is framed to fill it; a 3d camera is framed for it. Each picture\'s own shape when left out.', examples: ['1:1', '4:5'] },
    paper_scale: { type: 'string', enum: PAPER_SCALE_WORDS, description: 'For plan, facade and section: draw it at this paper scale, 1:50, 1:100 or 1:200, as a sheet does, with that scale\'s pen set and its title (such as "Ground floor plan 1:100" or "North (front) elevation 1:100") and a scale bar under it, a plan with its north point beside the bar. Every plan, elevation and section drawn at one paper_scale has the same pixels per metre, so a set can be laid side by side, printed and measured; pass the same one to each. Not with width or aspect.', examples: ['1:100', '1:50'] },
    paper: { type: 'string', enum: PAPER_NAMES, description: 'For plan: the paper to print it on, A4 to A0. With paper_scale, the floor must fit it at that scale (either way round, inside a 10 mm margin) or is refused naming what fits; without, it is drawn at the largest of 1:50, 1:100 and 1:200 that fits. The answer says the pixels to the inch it prints at to measure true. Not with width or aspect.', examples: ['A3', 'A4'] },
    side: { type: 'string', enum: FACADE_SIDES, description: 'For facade: the side of the drawing whose facade to draw: north (its top), east, south or west. Required for facade.', examples: ['south', 'east'] },
    floor: { ...FLOOR_ARG, description: 'For plan: the floor to draw, the lowest when left out; all draws every floor side by side, the lowest on the left, at one scale, each named and framed to the same part of the plan (with look and dimensions only). For 3d: that floor cut away, the whole building when left out (with room, on a plan of several floors, that room\'s floor).' },
    frame: { type: 'string', enum: ['building', 'floor'], description: say('en', 'view.frame.argument'), examples: ['building', 'floor'] },
    from: { type: 'string', enum: SIDES, description: 'For 3d: the side or corner of the drawing the camera stands on, or above (north is the top of the drawing here). south-east when left out. Not with bearing.', examples: ['south', 'above'] },
    bearing: { type: 'number', description: 'For 3d: the compass bearing from what the camera is pointed at to the camera, in degrees clockwise from the north the plan states, or from the top of the drawing when it states none (the record says which). Not with from.', examples: [135, 200], minimum: 0, maximum: 360 },
    tilt: { type: 'number', description: 'For 3d: degrees the camera looks down at what it is pointed at; below 0 it looks up. 30 when left out (80 from above). For eye: degrees the eye looks down, below 0 up, standing where it stands; level when left out. Not with perspective.', examples: [30, 10], minimum: -limit('cameraTilt'), maximum: limit('cameraTilt') },
    distance: { type: 'number', length: true, description: 'For 3d: metres from the camera to what it is pointed at. Left out (and with no camera sent back), the camera stands as far as fit needs. Not with fit.', examples: [12, 30], minimum: limit('cameraClosest'), maximum: 100000 },
    lens: { type: 'number', description: `For 3d and eye: the focal length in millimetres on a 36 × 24 mm sensor: 18 is wide, 50 normal, 85 long. For 3d 28.97 when left out (45° tall, as the app opens); for eye 18 (90° across).`, examples: [24, 50], minimum: limit('lensShortest'), maximum: limit('lensLongest') },
    fit: { type: 'string', enum: CAMERA_FITS, description: 'For 3d: what fills the frame: building (every floor drawn, up to the floor cut away) or room (the room pointed at). The camera is pointed at its middle and stands as far as its bearing, tilt and lens need; a tall building is taken in a portrait frame. room when room is named, else building, when no camera is sent back and no distance is named. With camera or view it frames that camera again. Not with distance.', examples: ['building', 'room'] },
    camera: CAMERA_ARG,
    view: { type: 'string', maxLength: 120, description: 'For 3d: a view saved with the plan (grid_save_view), by name, to call up. Its camera comes back the same, digit for digit, while the plan keeps what it was taken of.', examples: ['Garden corner'] },
    turn: { type: 'number', description: 'For 3d: degrees to walk the camera round what it is pointed at, from camera, view or the default: above 0 to the camera\'s left, below 0 to its right.', examples: [20, -15], minimum: -360, maximum: 360 },
    roof: { type: 'string', enum: ['show', 'hide'], description: 'For 3d: show or hide the roof. Left out, it is shown from outside or when a floor states its roof, and hidden with a floor cut away.', examples: ['hide', 'show'] },
    tilt_by: { type: 'number', description: 'For 3d: degrees to add to the tilt: below 0 the camera comes lower and looks less steeply down, above 0 higher.', examples: [-10, 15], minimum: -178, maximum: 178 },
    room: { type: 'string', id: true, description: 'For eye: the room to stand in. For 3d: the room to point the camera at, the middle of its floor half way up its storey. For elevation: the room whose wall is drawn.', examples: ['kitchen', 'living'] },
    // VEW-113: the wall of the room an interior elevation draws.
    wall: { type: 'string', maxLength: 64, description: 'For elevation: the room\'s wall to draw, by the compass way it looks out (east; by the plan\'s north, else the drawing\'s top) or its wall id.', examples: ['east', 'w3'] },
    toward: { type: 'string', maxLength: 64, description: 'For eye: an opening or item id to look at, or a compass direction (north, north-east, east, south-east, south, south-west, west, north-west), by the north the plan states, or with north the top of the drawing when it states none. The room\'s first window when left out; standing in a doorway or a corner, the far corner of the room, diagonally across; in front of an item, the way it faces. Not with look_at. For section, and for plan with marks section: left or right, the side of the cut the section looks toward, walking from its from point to its to point; left when left out.', examples: ['back-door', 'north', 'left'] },
    eye_height: { type: 'number', length: true, description: 'For eye: metres above the room\'s own floor (its storey and its floor offset), 0.3 to 3; 1.6 standing when left out; about 1.2 seated. For 3d: metres from the floor of the room pointed at (or the floor cut away, or the ground floor) up to the camera: with a tilt the camera stands back until it is that high; level, or with a distance, the point it looks at moves to meet it.', examples: [1.6, 1.2], minimum: 0, maximum: 10000 },
    look: { type: 'string', enum: [...LOOKS, 'presentation', ...MINIMAP_LOOK_NAMES], description: 'For 3d: presentation, a picture to show a person (a hero shot, a listing): light walls or their wall type\'s material, a tinted roof, a sky, a soft shadow, the site\'s plot, paving and water, and a roofed porch or carport on posts; 15° down unless tilt is asked. For plan, facade and section: working (the default for a plan and a facade: clear labels and strong contrast, for checking the drawing), simple for a picture to show a person (rooms coloured by use, each room\'s width × depth and area in two units, the overall sizes only, the title and the floor\'s total, none of grid_check\'s notes), large for large print (big names, no dimensions), technical for black on white as on a sheet, with lines in millimetres at the scale and doors with no stated swing marked "?" (the default for a section, as for a drawing file). A picture is always on light paper, so dark, the app\'s screen theme, draws working; a facade and a section draw simple and large as working. light and mono are older names for working and technical.' + ' ' + say('en', 'view.minimap.look'), examples: ['simple', 'working', 'technical'] },
    // VEW-109: a map for a program, at a set scale, with rooms kept secret.
    px_per_metre: { type: 'number', description: say('en', 'view.minimap.pxArgument', { px: String(limit('minimapPxPerMetre')), margin: String(limit('minimapMargin')) }), examples: [20, 50], minimum: 0.1, maximum: limit('pictureLongestSide') },
    leave_out: { type: 'array', description: say('en', 'view.minimap.leaveOutArgument'), examples: [['secret-room']], items: { id: true }, minItems: 1, maxItems: 200 },
    dimensions: { type: 'boolean', description: 'For plan: false to leave the sizes off, for a clean drawing. For section and facade: false to leave its dimension chains off. true when left out.', examples: [true, false] },
    tile: { type: 'number', description: 'For plan: on a floor far longer than it is wide, which the answer says is drawn in pieces, the piece to draw, from 1 at its left (or top) end; each overlaps the next and is drawn large enough to read. The whole floor when left out. Not with crop.', examples: [1, 2], minimum: 1, maximum: 1000 },
    crop: { type: 'string', maxLength: 600, description: 'For plan: frame just these parts: a room, door, window, wall, item or site thing id, a room\'s name, a flat by its id or name, or the rooms that meet a condition on a field or fact as grid_find writes one (household = Rose); several of these joined by commas are framed together. A zone is a room, by its id. With no floor named, the first floor that holds them all is drawn. The whole floor when left out. Not with crop_box or tile.', examples: ['kitchen', 'kitchen, lounge', 'flat-2', 'household = Rose'] },
    crop_box: {
      type: 'object',
      description: 'For plan: frame this box of the floor, from one corner to the other, x and y in metres. Not with crop or tile.',
      examples: [{ from: [0, 0], to: [8, 6] }],
      schema: objectSchema({ from: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 }, to: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 } }),
      read: (value) => cropBoxArg(value),
    },
    margin: { type: 'number', length: true, description: 'For plan, with crop or crop_box: metres of the plan kept round what is framed, on every side. 0.5 round a crop and none round a box when left out.', examples: [0.5, 2], minimum: 0, maximum: 100 },
    labels: { type: 'string', enum: [...LABELLED], description: 'For plan: which rooms get a label: every room, each unit once, or none.', examples: ['units'] },
    ids: { type: 'boolean', description: 'For plan: true to draw the id of every room, door and window on the picture, as the plan file holds them, and to list them in the text with the areas, what each door joins, the counts and the drawing\'s problems. false when left out.', examples: [true] },
    hide: { type: 'string', maxLength: 120, description: 'For plan: parts to leave off, joined by commas: title, key, notes, sketch, dimensions, areas, swings, warnings, above (the dashed outline of the floor above). Everything is drawn when left out.', examples: ['areas,swings', 'sketch'] },
    colours: COLOURS_ARG,
    colour: { type: 'string', maxLength: 120, description: 'For plan: use fills each room by its use and finish by its floor finish, with them in the key; any other field or fact, by name as grid_fields lists it (department, fire rating), colours each room, wall, door and window by its value, with a key: grid_count\'s view passes it. A field of numbers (area, occupants, a head count) is coloured on a ramp, lightest for the lowest, its key in value order. One fill for every room when left out. For section: use fills each room cut by its use; for facade, use tints each face by the use of the room behind it. For stack: kind (the default), zone or use.', examples: ['use', 'department', 'finish', 'area', 'zone'] },
    highlight: { type: 'array', description: 'For plan: rooms, walls, doors, windows or openings to pick out, by id, in one colour with a key: grid_find\'s view passes its ids here. Nothing picked out when left out.', examples: [['d1', 'd4'], ['office-2']], items: { id: true }, minItems: 1, maxItems: 2000 },
    // ARE-99: a route walked on the free floor, drawn.
    route: ROUTE_VIEW_ARG,
    key: { type: 'boolean', description: 'For plan: true to add a key under the drawing, even where the plan asks for none.', examples: [true] },
    language: LANGUAGE_ARG,
    stand_at: {
      type: 'object',
      description: 'For eye: the point to stand on, x and y in metres on the plan; it must be on the room\'s clear floor, not in a fixture. On the room\'s middle line, back from the middle away from what is looked at, when left out (in a room under 9 m², in its doorway). Not with at.',
      examples: [{ x: 3.2, y: 4.1 }],
      schema: objectSchema({ x: { type: 'number' }, y: { type: 'number' } }),
      read: (value) => pointArg(value, 'stand_at'),
    },
    at: { type: 'string', maxLength: 64, description: 'For eye: where to stand: a door or opening of the room by id (in its doorway, just inside the room), an item by id (in front of it, looking the way it faces) or a corner of the room (north-east, south-east, south-west, north-west; north is the top of the drawing). A place Grid picks inside a fixture is moved to the nearest clear floor. Not with stand_at.', examples: ['door-bath', 'sofa-1', 'south-west'] },
    look_at: {
      type: 'object',
      description: 'For eye: the point to look at, x and y in metres on the plan. Not with toward.',
      examples: [{ x: 6.5, y: 2 }],
      schema: objectSchema({ x: { type: 'number' }, y: { type: 'number' } }),
      read: (value) => pointArg(value, 'look_at'),
    },
    perspective: { type: 'string', enum: ['one-point', 'two-point'], description: 'For eye: two-point looks level across a corner of the room, at least 25° off square to its walls, so they run away to both sides and upright lines stay upright: with no toward it looks at the far corner, with one it turns just enough. one-point looks level and square on the wall it faces. Not with tilt. As asked when left out.', examples: ['two-point', 'one-point'] },
    cut: {
      type: 'object',
      description: 'For section, and for plan with marks section: the line to cut along, from one point of the plan to another, in metres. Every floor is cut along it.',
      examples: [{ from: [4.9, -2], to: [4.9, 13] }, { from: [0, 2.5], to: [9, 2.5] }],
      schema: objectSchema({ from: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 }, to: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 } }),
      read: (value) => cutArg(value),
    },
    // SHT-34: several sections at once, each with its own letter and title.
    cuts: CUTS_ARG,
    // CNT-58: the sun at a moment: the shadow plan, or the model lit from it.
    sun: SUN_VIEW_ARG,
    state: VIEW_STATE_ARG,
    // VEW-85: the site faint under a floor's plan.
    with_site: { type: 'boolean', description: 'For plan: true to draw the site faint under the floor, framed with it: the plot, its things and their labels, the set-back lines, the street edges and every building\'s footprint, as kind=site draws them. false when left out.', examples: [true] },
    marks: { type: 'array', description: 'For plan: marks for the plan\'s other drawings: levels (each room\'s floor level), elevations (where each side of the building is seen from), section (the line of cut and the way toward looks), schedule (each room\'s and opening\'s mark in the schedules, tied to its row in grid_schedule), access, for what grid_measure what=access measures, drawn (each way in and route marked, each room\'s turning circle, each door\'s clear width and sill, each step, a number short of the person\'s own figure saying so), setout (each fixture\'s centre line and its dimensions from the wall faces, as grid_schedule of=setout gives them). None when left out. For facade: openings, each door\'s and window\'s sides, sill and head added to its dimension chains.', examples: [['levels', 'elevations'], ['section'], ['schedule'], ['access'], ['setout'], ['openings']], items: { enum: [...MARK_WORDS, 'openings'] }, minItems: 1, maxItems: MARK_WORDS.length + 1 },
  },
  outputSchema: objectSchema({ kind: STRING, floor: { type: ['string', 'null'] }, floors: listSchema(STRING), camera: { ...CAMERA_SCHEMA, type: ['object', 'null'] }, view: NULLABLE_STRING, pxPerMetre: NULLABLE_NUMBER, sills: { type: 'array' }, ids: listSchema(STRING), boxes: { type: 'array' }, painted: { type: 'array' }, facade: { type: 'object' }, section: { type: 'object' }, sections: { type: 'array' }, site: { type: 'object' }, elevation: { type: 'object' }, stack: { type: 'object' }, roof: { type: 'object' }, written: NULLABLE_STRING, record: NULLABLE_STRING, worldFile: NULLABLE_STRING, pixelToMetres: { ...PIXEL_TRANSFORM, type: ['object', 'null'] }, panels: listSchema(objectSchema({ floor: NULLABLE_STRING, pixelToMetres: PIXEL_TRANSFORM })) }, ['kind', 'floor', 'camera', 'view', 'pxPerMetre', 'sills', 'ids', 'boxes', 'pixelToMetres']),
  async run(args, context) {
    const out = args['out'] as string | undefined
    // VEW-62: the name is checked before anything is drawn.
    const ext = out === undefined ? null : asToolArg(() => pictureExtension(out))
    if (ext === '.svg' && (args['kind'] === '3d' || args['kind'] === 'eye')) throw new ToolRefusal(`kind=${args['kind'] as string} is a picture of pixels, so it is not made as an svg: name a .png or .pdf file.`)
    // VEW-87: the format and size asked, checked before anything is drawn too.
    const svgAsked = args['format'] === 'svg'
    if (svgAsked && (args['kind'] === '3d' || args['kind'] === 'eye')) throw new ToolRefusal(`kind=${args['kind'] as string} is a picture of pixels, so it is not made as an svg: leave format out for its png.`)
    const size = viewSizeOf(args, ext)
    // ARE-75: a drawing of one state, or the demolition or proposed plan, says which first.
    const { picture, ...drawn } = withStateLine(await drawView(args, context, size), stateLine(readPlan(context, args['plan']).loaded.plan, args['state'], ENGLISH_SPEAKER), args['state'])
    const made = pngSize(drawn.image.data)
    if (Math.max(made.width, made.height) > limit('pictureLongestSide')) throw new ToolRefusal(`That picture would be ${made.width} × ${made.height} px; no side may pass ${limit('pictureLongestSide')} px: ask a smaller width or scale, or an aspect.`)
    const svgText = svgAsked ? picture?.svg?.() : undefined
    if (svgAsked && svgText === undefined) throw new ToolRefusal('That picture is not made as an svg: leave format out for its png.')
    const { image, ...rest } = drawn
    // VEW-87: with format=svg the answer carries the SVG, not the picture.
    const answer = svgText === undefined
      ? drawn
      : { ...rest, text: `${rest.text}\nThe answer carries this drawing as SVG text (image/svg+xml, ${svgText.length} characters), each part with its data-id, and no picture: call again without format to look at it.`, resource: { uri: `grid://view/${rest.data['kind'] as string}.svg`, mimeType: 'image/svg+xml', text: svgText } }
    const pixelToMetres = picture?.pixelToMetres ?? null
    const panels = picture?.panels
    const data: Record<string, unknown> = { ...answer.data, pixelToMetres, ...(panels === undefined ? {} : { panels }) }
    if (out === undefined || ext === null) return { ...answer, data }
    const { project, file } = readPlan(context, args['plan'])
    const px = (data['pxPerMetre'] as number | null) ?? null
    const bounds = picture?.bounds ?? null
    const body = ext === '.png' ? image.data : ext === '.pdf' ? await pngToPdf(image.data, out) : svgText ?? picture?.svg?.()
    if (body === undefined) throw new ToolRefusal('That picture is not made as an svg: name a .png or .pdf file.')
    let done
    try {
      done = writePicture(project, file, out, body, { kind: data['kind'] as string, floor: (data['floor'] as string | null) ?? null, pxPerMetre: px, bounds, pixelToMetres, ...(panels === undefined ? {} : { panels }), ...made }, version)
    } catch (error) {
      if (error instanceof PictureOutRefused || error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
      throw asRefusal(error)
    }
    const where = bounds === null ? '' : ` It covers x ${bounds.minX.toFixed(2)} to ${bounds.maxX.toFixed(2)} and y ${bounds.minY.toFixed(2)} to ${bounds.maxY.toFixed(2)} m of the plan.`
    const world = done.worldFile === null ? '' : ` ${say('en', 'view.worldFile', { file: name(quoted(done.worldFile)) })}`
    return { ...answer, text: `${answer.text}\nWrote ${quoted(done.picture)} (${made.width} × ${made.height} px) and ${quoted(done.record)} in the project folder.${where}${world}`, data: { ...data, written: done.picture, record: done.record, worldFile: done.worldFile } }
  },
}

async function drawView(args: Record<string, unknown>, context: ToolContext, size?: PictureSize): Promise<ViewAnswer> {
  {
    const { project, loaded: asRead, file: planFile } = readPlan(context, args['plan'])
    // ARE-75: the building in the state asked, or the demolition or proposed plan, and the state its measures read.
    const { drawn: read, measured } = viewLoadedFor(asRead, args['state'])
    // MSG-11: the drawing's own words in the language asked for, else the plan's own. MSG-22: the
    // floor the plan names in no list, named in it.
    const language = await languageFor(askedLanguage(args['language']), read.plan)
    const loaded = spokenPlan(read, language)
    const survey = surveyPlan(measured === read ? loaded.plan : spokenPlan(measured, language).plan)
    // VEW-74: floor=all is every floor, unless a floor of the plan has that id.
    const allFloors = args['floor'] === 'all' && !planFloors(loaded.plan).some((f) => f.id === 'all')
    const floor = allFloors ? undefined : floorArg(loaded.plan, args['floor'])
    const kind = args['kind'] as 'plan' | 'facade' | '3d' | 'eye' | 'section' | 'site' | 'elevation' | 'stack' | 'roof'
    const allowed: Record<string, readonly string[]> = {
      plan: ['floor', 'frame', 'look', 'dimensions', 'ids', 'labels', 'crop', 'crop_box', 'margin', 'tile', 'hide', 'colour', 'colours', 'key', 'highlight', 'route', 'marks', 'cut', 'cuts', 'toward', 'sun', 'with_site', 'px_per_metre', 'leave_out'],
      facade: ['side', 'look', 'colour', 'dimensions', 'marks'],
      '3d': ['floor', 'from', 'bearing', 'tilt', 'distance', 'eye_height', 'lens', 'room', 'camera', 'view', 'turn', 'tilt_by', 'roof', 'fit', 'sun', 'look'],
      eye: ['room', 'toward', 'eye_height', 'stand_at', 'at', 'look_at', 'lens', 'tilt', 'perspective', 'sun'],
      section: ['cut', 'cuts', 'toward', 'look', 'dimensions', 'colour'],
      site: ['look'],
      elevation: ['room', 'wall', 'look', 'dimensions'],
      // SHT-45: the stacking diagram.
      stack: ['look', 'colour'],
      roof: ['look'],
    }
    const stray = ['floor', 'frame', 'from', 'side', 'bearing', 'tilt', 'distance', 'lens', 'camera', 'view', 'turn', 'tilt_by', 'roof', 'room', 'toward', 'eye_height', 'stand_at', 'at', 'look_at', 'perspective', 'look', 'dimensions', 'ids', 'labels', 'crop', 'crop_box', 'margin', 'hide', 'colour', 'colours', 'key', 'highlight', 'route', 'marks', 'cut', 'cuts', 'fit', 'tile', 'sun', 'with_site', 'px_per_metre', 'leave_out', 'wall'].filter((key) => args[key] !== undefined && !allowed[kind]!.includes(key))
    if (kind === 'eye' && args['from'] !== undefined) throw new ToolRefusal('For kind=eye, at says where to stand (a door or opening of the room, an item, or a corner such as south-west) and stand_at a point; from is for kind=3d.')
    if (stray.length > 0) throw new ToolRefusal(`kind=${kind} takes ${allowed[kind]!.join(', ')}, not ${stray.join(', ')}.`)
    // VEW-93: a 3d view's one look is presentation, and no other kind has it.
    if (kind === '3d' && args['look'] !== undefined && args['look'] !== 'presentation') throw new ToolRefusal(`kind=3d takes look=presentation, or no look for the working model; ${args['look'] as string} is a look for plan, facade, section and site.`)
    if (kind !== '3d' && args['look'] === 'presentation') throw new ToolRefusal(`look=presentation is for kind=3d; kind=${kind} takes working, simple, large or technical.`)
    // VEW-109: a minimap or a bare map of one floor, for a program to read.
    if (isMinimapLook(args['look'])) {
      if (kind !== 'plan') throw new ToolRefusal(say('en', 'view.minimap.kind', { look: args['look'] }))
      const { minimapAnswer } = await import('./minimapAnswer')
      return minimapAnswer(loaded.plan, args['look'], args, floor, allFloors, size, language)
    }
    if (args['px_per_metre'] !== undefined || args['leave_out'] !== undefined) throw new ToolRefusal(say('en', 'view.minimap.lookOnly'))
    // VEW-74: every floor side by side, for a plan only, with its look and sizes.
    if (allFloors && kind !== 'plan') throw new ToolRefusal(`floor=all draws every floor's plan side by side: it is for kind=plan. kind=${kind} takes one floor's id.`)
    const besideAll = allFloors ? ['frame', 'ids', 'labels', 'crop', 'crop_box', 'margin', 'tile', 'hide', 'colour', 'colours', 'key', 'highlight', 'route', 'marks', 'cut', 'cuts', 'toward', 'sun', 'with_site', 'format', 'width', 'scale', 'aspect', 'paper_scale', 'paper'].filter((key) => args[key] !== undefined) : []
    if (besideAll.length > 0) throw new ToolRefusal(`floor=all takes look and dimensions, not ${besideAll.join(', ')}: name one floor for those.`)
    const plan = survey.plan
    // MSG-34: always the language worked out, so English asked on a plan in another language is English.
    const inTongue = { language }
    // VEW-20: a section or a facade writes its levels in the units asked for, else the plan's display.
    const levelDisplay = args['units'] === undefined && args['decimal'] === undefined ? undefined : displayFor(args['units'], args['decimal'], plan, language)
    // ARE-100: an elevation or a section draws the person's height limit from the brief beside the plan.
    const limits = kind === 'facade' || kind === 'section' ? briefHeightLimitLines(project, planFile, plan, levelDisplay ?? displayFor(undefined, undefined, plan, language)) : []
    // SHT-45: a section and a facade are coloured by use only.
    if ((kind === 'facade' || kind === 'section') && args['colour'] !== undefined && args['colour'] !== 'use') throw new ToolRefusal(`kind=${kind} takes colour use, to fill each room by its use; ${JSON.stringify(args['colour'])} is for kind=plan.`)
    // SHT-40: a facade or a section of the demolition or proposed plan is drawn in its state, its work marked and keyed.
    const sideState: PlanState | undefined = args['state'] === 'demolition' ? 'before' : args['state'] === 'proposed' ? 'after' : undefined
    const sidePlan = sideState === undefined ? plan : loaded.plan
    if (kind === 'facade') return facadeAnswer(sidePlan, args, language, levelDisplay, size, limits, sideState)
    // SHT-45: the stacking diagram. Loaded only for a stack.
    if (kind === 'stack') {
      const { stackAnswer } = await import('./stackAnswer')
      return stackAnswer(plan, (args['look'] as LookName | undefined) ?? 'working', args['colour'], language, levelDisplay, size)
    }
    // VEW-85: the site plan: the plot and every building on it. Loaded only for a site plan.
    if (kind === 'site') {
      const { siteAnswer } = await import('./siteAnswer')
      return siteAnswer(plan, (args['look'] as LookName | undefined) ?? 'working', language, levelDisplay, size)
    }
    // SHT-34: a set of sections, each with its own letter and title, instead of one cut and its toward.
    const cuts = args['cuts'] === undefined ? null : asToolArg(() => cutsOf(args['cuts']))
    if (cuts !== null && args['cut'] !== undefined) throw new ToolRefusal(say('en', 'view.sections.both'))
    if (cuts !== null && args['toward'] !== undefined) throw new ToolRefusal(say('en', 'view.sections.toward'))
    if (kind === 'section' && cuts !== null) {
      if (cuts.length > 1 && (args['out'] !== undefined || args['format'] === 'svg')) throw new ToolRefusal(say('en', 'view.sections.oneFile'))
      const { sectionSetAnswer } = await import('./sectionSetAnswer')
      return sectionSetAnswer(plan, cuts, (args['look'] as LookName | undefined) ?? 'technical', language, levelDisplay, size, args['dimensions'] !== false, limits)
    }
    // VEW-118: the roof plan: every roof from above. Loaded only for a roof plan.
    if (kind === 'roof') return (await import('./roofAnswer')).roofAnswer(plan, (args['look'] as LookName | undefined) ?? 'working', language, levelDisplay, size)
    if (kind === 'section') {
      const cut = args['cut'] as CutArg | undefined
      if (cut === undefined) throw new ToolRefusal('kind=section needs cut: the line to cut along, as {"from": [x, y], "to": [x, y]} in metres.')
      const line = asToolArg(() => sectionLineOf(cut.from, cut.to, towardOf(args['toward'] as string | undefined, 'toward'), 'cut'))
      // Loaded only for a section: the drawing and the words that go with it.
      const { sectionAnswer } = await import('./sectionAnswer')
      return sectionAnswer(sidePlan, line, (args['look'] as LookName | undefined) ?? 'technical', language, levelDisplay, size, args['dimensions'] !== false, limits, args['colour'] === 'use' ? 'use' : undefined, undefined, sideState)
    }
    // VEW-113: one wall of a room from inside. Loaded only for an interior elevation.
    if (kind === 'elevation') {
      if (args['room'] === undefined || args['wall'] === undefined) throw new ToolRefusal('kind=elevation needs room and wall: the room, and the way its wall looks out of it (east) or the wall\'s id.')
      const { interiorAnswer } = await import('./interiorAnswer')
      return interiorAnswer(plan, roomArg(plan, args['room']), args['wall'] as string, (args['look'] as LookName | undefined) ?? 'technical', language, levelDisplay, size, args['dimensions'] !== false)
    }
    // LVL-9: the marks for the plan's other drawings; cut and toward only for a section's line on it.
    const markWords = args['marks'] === undefined ? null : asToolArg(() => readMarks(args['marks'] as string[], 'marks'))
    if (kind === 'plan') {
      if (!markWords?.has('section') && (args['cut'] !== undefined || args['toward'] !== undefined)) throw new ToolRefusal('kind=plan takes cut and toward only with marks section, to draw a section\'s line on the plan; kind=section draws the section itself.')
      if (!markWords?.has('section') && cuts !== null) throw new ToolRefusal(say('en', 'view.sections.marks'))
      if (markWords?.has('section') && args['cut'] === undefined && cuts === null) throw new ToolRefusal('marks section draws the line of a section on the plan: pass cut with the line.')
    }
    const marksAsk = markWords === null
      ? undefined
      : cuts !== null ? { ...marksAsked(markWords, null), sections: cuts } : marksAsked(markWords, args['cut'] === undefined ? null : asToolArg(() => sectionLineOf((args['cut'] as CutArg).from, (args['cut'] as CutArg).to, towardOf(args['toward'] as string | undefined, 'toward'), 'cut')))
    // ARE-15: the schedules' marks, by id, from the same rows as grid_schedule.
    const scheduled = marksAsk !== undefined && markWords?.has('schedule') === true ? { ...marksAsk, schedule: scheduleMarkLabels(survey) } : marksAsk
    // SHT-27: the access measurements, as what=access gives them against the brief beside the plan.
    const marksOnPlan = scheduled !== undefined && markWords?.has('access') === true ? withAccessMarks(scheduled, project, asRead.file, survey.plan, language) : scheduled
    if (kind === 'plan') {
      const asked = (args['look'] as LookName | undefined) ?? 'working'
      const look = asked === pictureLook(asked) ? asked : `${pictureLook(asked)} (asked as ${asked})`
      const { planView } = await import('../draw/views')
      const { planPaperPixels, PaperDoesNotFit } = await import('../draw/planPaper')
      const withIds = args['ids'] === true
      const labelled = labelledOf(args['labels'] as string | undefined)
      // ARE-99: a route walked on the free floor, drawn on its floor as a route line.
      const routed = args['route'] === undefined ? null : routeOnPlan(loaded.plan, survey, args['route'] as string[])
      const lowest = floor ?? routed?.floor ?? survey.facts.floors[0]?.id ?? 'ground'
      // VEW-14: drawn as stated, as grid draw draws it: parts to be demolished are in the picture.
      const stated = routed?.plan ?? loaded.plan
      // VEW-74: a crop of several parts, a flat or a condition; with no floor named, the first floor holding them.
      const box = args['crop_box'] as CropBox | undefined
      if (box !== undefined && args['crop'] !== undefined) throw new ToolRefusal('Pass crop or crop_box, not both: each frames part of the floor.')
      if (box !== undefined && args['tile'] !== undefined) throw new ToolRefusal('Pass crop_box or tile, not both: each frames part of the floor.')
      if (args['margin'] !== undefined && args['crop'] === undefined && box === undefined) throw new ToolRefusal('margin is the space kept round a crop: pass it with crop or crop_box.')
      const floorsToTry = floor !== undefined ? [floor] : [lowest, ...planFloors(stated).map((f) => f.id).filter((id) => id !== lowest)]
      const crop = args['crop'] === undefined ? null : cropParts(stated, survey, floorsToTry, args['crop'] as string, loaded)
      const shown = crop?.floor ?? lowest
      // What went wrong, numbered as grid_check numbers it, marked on the drawing (MSG-8).
      // VEW-15: from the file's text and its base, as grid_check reads them, so the fields the reading adds are no notes.
      // CMD-51: kept with the plan version, in English; another language listens for its words each time.
      const inspect = (): readonly ResultLine[] => inspectPlan(loaded.text ?? plan, { ...inTongue, ...(plan.display?.decimal ? { decimal: plan.display.decimal } : {}), ...(loaded.base === undefined ? {} : { base: loaded.base.plan }) }).lines
      const faults = language === 'en' ? keptFor(loaded, `view faults ${plan.display?.decimal ?? ''}`, inspect) : inspect()
      // CMD-45: a plan with nothing in it is refused, not drawn as a blank page.
      if (nothingToDraw(stated, faults)) throw new ToolRefusal(say('en', 'plan.notAPlan.nothingToDraw', { file: project.relative(read.file) }))
      if (allFloors) return allFloorsAnswer(stated, asked, look, args['dimensions'] !== false, language)
      const display = args['units'] === undefined && args['decimal'] === undefined ? undefined : displayFor(args['units'], args['decimal'], plan, language)
      // SHT-7: what the picture shows, read as grid draw reads --hide, --colour and --key.
      let shownParts
      const colour = args['colour'] as string | undefined
      if (args['colours'] !== undefined && (colour === undefined || colour === 'use' || colour === 'finish')) throw new ToolRefusal('colours goes with colour set to a fact or field (department, status): name it there, and the colours say how each of its values is drawn.')
      try {
        shownParts = drawShowOf({ hide: args['hide'] as string | undefined, colour: colour === 'use' || colour === 'finish' ? colour : undefined, key: args['key'] === true })
      } catch (error) {
        if (error instanceof UsageError) throw new ToolRefusal(error.message.replace(/--(hide|colour|key)\b/g, '$1'))
        throw error
      }
      // CNT-9: parts picked out by id, or coloured by a field or fact, from grid_find's and grid_count's view.
      const picked = routed === null || routed.doorways.length === 0 ? (args['highlight'] as string[] | undefined) : [...new Set([...((args['highlight'] as string[] | undefined) ?? []), ...routed.doorways])]
      const painted = paintOf(survey, shown, colour === 'use' || colour === 'finish' ? undefined : colour, picked, stated, args['colours'] as ReadonlyMap<string, string> | undefined)
      if (painted !== null) shownParts = { ...shownParts, show: { ...shownParts.show, paint: painted.paint, paintKey: painted.key } }
      // CNT-58: the shadow plan: the shadows at that moment, shaded, with their key.
      const sun = sunOfArg(plan, args['sun'])
      const shadows = sun === null ? null : shadowPlan(plan, sun, shown)
      if (sun !== null && shadows !== null) {
        const words = sun.up ? `Shadow at ${timeText(sun.moment.minutes)} on ${dayText(sun.moment.day)}, the sun from the ${sun.compass}` : `The sun down at ${timeText(sun.moment.minutes)} on ${dayText(sun.moment.day)}`
        shownParts = { ...shownParts, show: { ...shownParts.show, shade: shadows.shade, paintKey: [...(shownParts.show.paintKey ?? []), { colour: SHADE_COLOUR, words }] } }
      }
      const dimensions = args['dimensions'] !== false && shownParts.showDimensions
      // HND-10: the plan's trace image under the floor drawn, read from the project folder.
      const trace = readTrace(project, stated, shown, language)
      // VEW-26: a floor far longer than it is wide is drawn in pieces, one at a time.
      const tiling = tilesOf(stated, shown, dimensions, crop !== null || box !== undefined, args['tile'] as number | undefined)
      const margin = args['margin'] as number | undefined
      const cropped = crop !== null || box !== undefined || tiling.frame !== undefined
      // VEW-85: the site faint under the floor; a crop frames its own part, so the site is drawn only where it falls.
      const withSite = args['with_site'] === true
      if (cropped && args['frame'] !== undefined) throw new ToolRefusal(say('en', 'view.frame.crop'))
      const shared = !cropped && args['frame'] !== 'floor' && planFloors(stated).length > 1
      const traceOn = traceFloor(stated).floor
      const sharedTrace = shared && traceOn !== shown ? readTrace(project, stated, traceOn, language).picture : trace.picture
      const buildingFrame = shared
        ? buildingPictureFrame(stated, { look: pictureLook(asked), showDimensions: dimensions, ...(marksOnPlan === undefined ? {} : { marks: marksOnPlan }), ...(sharedTrace === null ? {} : { trace: sharedTrace }), ...(withSite ? { site: true } : {}) })
        : undefined
      const frame = crop ? cropFrame(crop.parts, 2, margin ?? CROP_MARGIN) : box ? cropBoxFrame(box, margin ?? 0) : tiling.frame ?? buildingFrame
      const framedWords = crop ? `, cropped to ${crop.words}` : box ? `, cropped to x ${box.minX.toFixed(2)} to ${box.maxX.toFixed(2)} and y ${box.minY.toFixed(2)} to ${box.maxY.toFixed(2)} m` : ''
      const marginWords = crop || box ? (margin ?? (crop ? CROP_MARGIN : 0)) > 0 ? ` with ${metres(margin ?? CROP_MARGIN)} m round it` : '' : ''
      const viewAsked = { floor: shown, look: asked, dimensions, ids: withIds, ...(labelled ? { labelled } : {}), faults, show: shownParts.show, ...inTongue, ...(display ? { display } : {}), ...(frame ? { frame } : {}), ...(marksOnPlan ? { marks: marksOnPlan } : {}), ...(trace.picture ? { trace: trace.picture } : {}), ...(withSite ? { site: true } : {}), ...(size === undefined ? {} : { size }) }
      // VEW-105: at a paper scale, a floor too large for a picture is refused before it is drawn; one too large for its paper names what fits.
      if (size?.paperScale !== undefined) checkPaperFits(size.paperScale, (paperScale) => planPaperPixels(stated, { floor: shown, look: pictureLook(asked), showDimensions: dimensions, ...(frame ? { frame } : {}), ...(marksOnPlan ? { marks: marksOnPlan } : {}) }, paperScale, size.paper), size.scale)
      const view = await planView(stated, viewAsked).catch((error: unknown) => { throw error instanceof PaperDoesNotFit ? new ToolRefusal(error.message) : error })
      const work = planHasPhases(stated) ? phaseCounts(stated) : null
      // VEW-76: a look for people says what it shows instead of the working drawing's sizes.
      const people = peopleLook(pictureLook(asked))
      const sizeWords = people !== null ? people : args['dimensions'] === false ? ', without sizes' : ', with inside sizes'
      const lines = [`Plan of floor ${q(shown)}${framedWords}${marginWords}${tiling.piece === null ? '' : `, piece ${tiling.piece} of ${tiling.tiles.length} along its length`}, ${look}${sizeWords}: ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px.${view.paperLines !== undefined ? '' : ` ${plan.north === undefined ? 'North is the top of the drawing; the plan holds no real north.' : `The north arrow in its top-right corner points to the north the plan states, ${northWords(wrapDegrees(plan.north))}; the sides named in other answers are the drawing's, north at the top.`}`} Look at the picture before you describe it.`]
      if (view.paperLines !== undefined) lines.push(...view.paperLines)
      if (shared) lines.push(say(language, 'view.frame.shared'))
      if (withSite) lines.push((await import('./siteAnswer')).withSiteLine(stated))
      // VEW-105: a floor at a paper scale is drawn at it, never in pieces to read.
      if (view.paperLines === undefined || tiling.piece !== null) lines.push(...tiling.lines)
      const ids = withIds ? idsOnFloor(stated, shown) : []
      const undecided = view.undecidedDoors ?? []
      if (undecided.length > 0) {
        lines.push(`Drawn with a dashed line and "?" as undecided, ${undecided.length === 1 ? 'a door' : `${undecided.length} doors`} with no stated swing: ${undecided.map(q).join(', ')}. Ask the person which side each is hinged on and which way it opens, then set its hinge and swing.`)
      }
      lines.push('Each part\'s box on the picture, in pixels from its top-left corner, is in boxes: id, kind and x, y, width, height.')
      // CNT-45: the fixtures and furniture drawn on the floor, named, so none is taken for gone.
      const onFloor = (stated.items ?? []).filter((item) => floorOf(item) === shown)
      if (onFloor.length > 0) lines.push(`Fixtures and furniture drawn: ${onFloor.length} (${onFloor.slice(0, 12).map((item) => `${itemKindWord(item.kind)} ${q(item.id)}`).join(', ')}${onFloor.length > 12 ? ` and ${onFloor.length - 12} more` : ''}); their boxes are in boxes, kind fixture or furniture. grid_find kind=fixture or kind=furniture lists them with their rooms.`)
      if (trace.line !== null) lines.push(trace.line)
      if (work !== null) {
        const gone = work.demolished
        const total = gone.walls + gone.openings + gone.rooms
        lines.push(english(said('view.phases.work', { total: num(String(total)), walls: num(String(gone.walls)), openings: num(String(gone.openings)), rooms: num(String(gone.rooms)), new: num(String(work.new.walls + work.new.openings + work.new.rooms)) })))
        const here = total > 0 && planFloors(stated).length > 1 ? demolishedHere(stated, shown) : null
        if (here !== null) lines.push(here)
      }
      const marked = faults.filter((line) => holdsOnFloor(line, shown)).length
      if (marked > 0 && people !== null) lines.push(`${marked} of grid_check's lines are about this floor; this look leaves them off the picture, so check them with grid_check before you show it.`)
      else if (marked > 0) lines.push(`${marked} of grid_check's lines are about this floor: each has its grid_check number on the part it is about, and all are listed under the drawing. A room that cannot be drawn is the dashed box round its walls.`)
      if (withIds) lines.push(...checkViewText(loaded, shown))
      if (painted !== null) lines.push(...painted.lines)
      if (routed !== null) lines.push(routed.line)
      if (marksOnPlan !== undefined) lines.push(marksText(marksOnPlan))
      if (sun !== null && shadows !== null) lines.push(...shadowPlanLines(sun, shadows, display ?? displayFor(undefined, undefined, plan, language)))
      return {
        text: lines.join('\n'),
        data: { kind, floor: shown, camera: null, view: null, pxPerMetre: view.pxPerMetre, sills: [], ids, boxes: view.boxes ?? [], ...(painted === null ? {} : { painted: painted.groups }) },
        image: { data: view.png, mimeType: 'image/png' },
        picture: { ...(view.svg === undefined ? {} : { svg: view.svg }), bounds: view.bounds ?? null, pixelToMetres: view.pixelToMetres },
      }
    }
    if (kind === '3d') {
      refuseLeftOutRoom(loaded, args['room'], 'room')
      if (args['camera'] !== undefined && args['view'] !== undefined) throw new ToolRefusal('Pass camera or view, not both: each is a camera to start from.')
      const lens = args['lens'] as number | undefined
      if (lens !== undefined && lensProblem(lens) !== null) throw new ToolRefusal(`lens ${lensProblem(lens)}.`)
      let viewName: string | null = null
      const presentation = args['look'] === 'presentation'
      let start = args['camera'] as CameraAsk['start'] | undefined
      if (args['view'] !== undefined) {
        const saved = findView(plan.views, args['view'] as string)
        if (saved === null) {
          const names = (plan.views ?? []).slice(0, 20).map((v) => q(v.name))
          throw new ToolRefusal(`The plan has no view saved under that name. ${names.length === 0 ? 'It has no saved views: grid_save_view saves one.' : `Its views: ${names.join(', ')}.`}`)
        }
        viewName = saved.name
        start = viewSetting(saved)
      }
      if (start !== undefined && start.target.room !== null && !plan.rooms.some((r) => r.id === start!.target.room)) start = { ...start, target: { ...start.target, room: null } }
      const ask: CameraAsk = {
        ...(start !== undefined ? { start } : {}),
        ...(args['room'] !== undefined ? { room: roomArg(plan, args['room']) } : {}),
        ...(args['from'] !== undefined ? { from: args['from'] as Side } : {}),
        ...(args['bearing'] !== undefined ? { bearing: args['bearing'] as number } : {}),
        ...(args['tilt'] !== undefined ? { tilt: args['tilt'] as number } : {}),
        ...(args['distance'] !== undefined ? { distance: args['distance'] as number } : {}),
        ...(args['eye_height'] !== undefined ? { eyeHeight: args['eye_height'] as number } : {}),
        ...(lens !== undefined ? { lens } : {}),
        ...(floor !== undefined ? { cut: floor } : {}),
        ...(args['turn'] !== undefined ? { turn: args['turn'] as number } : {}),
        ...(args['tilt_by'] !== undefined ? { tiltBy: args['tilt_by'] as number } : {}),
        ...(args['fit'] !== undefined ? { fit: args['fit'] as CameraFit } : {}),
        // VEW-93: a presentation still looks lower, so the sky shows, unless a tilt or a camera is given.
        ...(presentation && start === undefined && args['tilt'] === undefined && args['tilt_by'] === undefined && args['from'] !== 'above' ? { tilt: limit('presentationTilt') } : {}),
        // VEW-87: framed for the shape asked.
        ...(size?.aspect !== undefined ? { aspect: size.aspect } : {}),
      }
      let camera: CameraRecord
      let framed: ReturnType<typeof framedCamera>
      try {
        framed = framedCamera(plan, survey, ask)
        camera = framed.camera
      } catch (error) {
        if (error instanceof CameraRefused) throw new ToolRefusal(error.message)
        throw error
      }
      const { cameraView } = await import('../draw/views')
      // VEW-19: the roof is drawn from outside or when a floor states one, and not with a floor cut
      // away, unless roof says otherwise; the GLB and the section have it whatever the camera.
      const asked = args['roof'] as 'show' | 'hide' | undefined
      // CNT-58: lit from the sun at the moment asked.
      const sun = sunOfArg(plan, args['sun'])
      const view = await cameraView(plan, camera, language, asked === undefined ? undefined : asked === 'show', sun === null ? undefined : sceneSunOf(sun), size, presentation ? 'presentation' : 'light')
      const stated = statedRoofWords(plan, camera.floors)
      const roof = !view.roof
        ? stated === ''
          ? `The model is drawn open, without its roof (roof=show draws it); its fixtures and furniture stand as plain blocks, with no glass or door leaves.`
          : `The model is drawn open, without its roof (roof=show draws the roof the plan states, ${stated}); its fixtures and furniture stand as plain blocks, with no glass or door leaves.`
        : stated !== ''
          ? `It is drawn with the roof the plan states, ${stated}, and a flat roof over every other part with nothing above; its fixtures and furniture stand as plain blocks, with no glass or door leaves.`
          : 'Grid takes a flat roof over every part with nothing above it, as the plan states none; its fixtures and furniture stand as plain blocks, with no glass or door leaves.'
      const what = viewName !== null ? `The view ${q(viewName)} saved with the plan` : 'The model'
      return {
        text: [
          `${what}${camera.cut ? `, floor ${q(camera.cut)} cut away` : ''}. ${roof} Look at the picture before you describe it.`,
          ...cameraLines(plan, camera),
          ...(sun === null ? [] : [litLine(sun, plan)]),
          ...(presentation ? [presentationLine(plan, camera)] : []),
          ...fitLines(framed),
          ...savedViewsLine(plan),
        ].join('\n'),
        data: { kind, floor: camera.cut, camera, view: viewName, pxPerMetre: null, sills: [], ids: [], boxes: [] },
        image: { data: view.png, mimeType: 'image/png' },
      }
    }
    if (args['room'] === undefined) throw new ToolRefusal('kind=eye needs room: the room to stand in.')
    refuseLeftOutRoom(loaded, args['room'], 'room')
    const id = roomArg(plan, args['room'])
    const room = survey.byId.get(id)
    if (!room || room.polygon.length < 3) throw new ToolRefusal('That room has no outline Grid can draw; grid_check says why.')
    const height = (args['eye_height'] as number | undefined) ?? 1.6
    if (height < 0.3 || height > 3) throw new ToolRefusal('For kind=eye, eye_height takes 0.3 to 3 m above the floor; for a camera higher up, use kind=3d with room and eye_height.')
    // VEW-78: a glazed door is glazing too: it is listed with the windows and looked toward first.
    const glazedIn = (o: { id: string }): boolean => { const stated = plan.openings.find((p) => p.id === o.id); return stated !== undefined && openingGlazed(plan, stated) }
    const windows = room.openings.filter((o) => (o.type === 'window' || o.type === 'door') && glazedIn(o))
    const { cameraView } = await import('../draw/views')
    // VEW-30, VEW-75: where it stands and looks, its lens and tilt.
    const { eyeShot } = await import('./eyeAnswer')
    const { camera: stood, sentence } = eyeShot(plan, survey, room, {
      height,
      ...(args['at'] !== undefined ? { at: args['at'] as string } : {}),
      ...(args['stand_at'] !== undefined ? { standAt: args['stand_at'] as [number, number] } : {}),
      ...(args['toward'] !== undefined ? { toward: args['toward'] as string } : {}),
      ...(args['look_at'] !== undefined ? { lookAt: args['look_at'] as [number, number] } : {}),
      ...(args['lens'] !== undefined ? { lens: args['lens'] as number } : {}),
      ...(args['tilt'] !== undefined ? { tilt: args['tilt'] as number } : {}),
      ...(args['perspective'] !== undefined ? { perspective: args['perspective'] as 'one-point' | 'two-point' } : {}),
    })
    // CNT-58: lit from the sun at the moment asked.
    const sun = sunOfArg(plan, args['sun'])
    // VEW-87: the record carries the shape asked; the lens keeps its height of view.
    const camera = size?.aspect === undefined ? stood : { ...stood, aspectRatio: size.aspect }
    const view = await cameraView(plan, camera, language, undefined, sun === null ? undefined : sceneSunOf(sun), size)
    const sills = windows.map((w) => ({ id: w.id, type: w.type, sill: w.sill, top: w.sill + w.height, seenOver: w.sill < height }))
    const plainDoors = room.openings.some((o) => o.type === 'door' && !glazedIn(o))
    const sillText = sills.length === 0
      ? (plainDoors ? 'The room has no windows and no glazed door: its doors are drawn solid, as no door type marks them glazed (grid_change_type with glazed true makes a door type glass).' : 'The room has no windows.')
      : `Windows and glazed doors in the room, sill and top against the eye at ${m(height)} m: ${sills.map((s) => `${s.type === 'door' ? 'glazed door ' : ''}${q(s.id)} sill ${m(s.sill)}, top ${m(s.top)} (${s.sill < height ? 'the eye is above the sill' : 'the sill is at or above the eye'})`).join('; ')}.`
    return {
      text: [
        `${sentence} ${sillText}${sun === null ? '' : ` ${litLine(sun, plan)}`} The plan's fixtures and furniture stand in it as plain blocks; its rooms have their ceilings, their floors and walls are tinted by their finishes where a finish's name gives a colour, glass is see-through, and outside it is a plain sky over plain ground. Look at the picture before you describe it.`,
        ...cameraLines(plan, camera),
      ].join('\n'),
      data: { kind, floor: room.facts.floor, camera, view: null, pxPerMetre: null, sills, ids: [], boxes: [] },
      image: { data: view.png, mimeType: 'image/png' },
    }
  }
}

/** CNT-58: how a 3d or eye picture is lit by the sun asked for. */
function litLine(sun: PlanSun, plan: FloorPlan): string {
  const said = sunSentence(sun, displayFor(undefined, undefined, plan))
  return sun.position.elevation > 0
    ? `${said} The model is lit from the sun then, warmer when it is low; it casts no shadows in this picture (grid_view kind=plan with sun draws them).`
    : `${said} The model is lit by the sky alone.`
}

// ---------------------------------------------------------------------------------------------
// grid_describe

/** WRT-110: a rooms text longer than one answer, with its floors on a comment line after the label, so a floor can be asked for. */
function roomsWithIndex(text: string, language: DescribeOptions['language']): string {
  if (new TextEncoder().encode(text).length <= ANSWER_BUDGET_BYTES) return text
  const [label, ...rest] = text.split('\n')
  return [label, roomsIndexLine(text, language ?? 'en'), ...rest].join('\n')
}

/** CMD-47: one building of the plan read back as rooms text of its own, based on that building's fingerprint. */
function describeBuilding(loaded: LoadedPlan, id: string, language: DescribeOptions['language']): string {
  if (loaded.base !== undefined) throw new ToolRefusal('A fit-out is read back whole: leave building out.')
  try {
    const alone = buildingReading(loaded.stated ?? loaded.plan, id).plan
    return describeRooms({ ...loaded, plan: alone, stated: alone }, { language })
  } catch (error) {
    if (error instanceof EditRefused) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

const describeTool: GridTool = {
  name: 'grid_describe',
  title: 'Read the plan in room terms',
  hint: 'read',
  description:
    'Use this when the person asks what is in the plan, what the rooms are and how they connect, which side a door or window is on, or when you need to read the plan before changing it (to total parking bays or columns, grid_takeoff). '
    + 'It gives the plan in rooms: each room with its inside size and area, the rooms next to it, and each door and window with the side it is on, its distance from the corners and the two rooms it joins. '
    + 'length=line is one line, rooms (the default) each room, walls also every wall. for=person never shows an id; for=agent is terse and gives the ids to edit with. '
    + 'With a brief beside the plan (plan.brief.json), the reading ends with what the brief still leaves open and the lines assumed, for the person to confirm, so "what is unsure" is answered here too. '
    + 'length=walk is the long form, for "walk me through it" or "what do I see when I come in": the plan walked room by room from its way in, standing in the doorway of each room, with what is ahead, on the left, on the right and in the wall you stand in, and how far; floor walks one floor, and pictures=true adds a picture at eye height from each doorway, looking ahead (at most ' + String(WALK_PICTURES_MAX) + '). '
    + 'length=front is for a person who knows the home from its front door and reads no drawing (an older person, someone told it over the phone): each room by where it is, at the front or the back, on the left or the right as you stand at the front door facing in, its size from left to right and front to back, how you reach it and what is in each of its walls, with no compass point and no coordinate; always in a person\'s words, whatever for says. '
    + 'as=rooms reads the plan back as rooms text instead (building=<id>: one building of a plan of many, which grid_write_building writes back), the way plans are written: change it and pass it to grid_write_rooms, which writes it back losing nothing, lengths taped on site (taped lines) and walls placed by their face (face on a wall line) included. '
    + 'On a large plan, as=rooms floor=<id> reads one floor and as=rooms room=<id> one room and the lines that name it: change a line and pass the lines back to grid_write_rooms with mode=patch, which keeps every other line. The text is the answer\'s text, line by line; its data gives the floors with their rooms and lines. Do not use for an area table (grid_areas) or a picture (grid_view). Units are metres.',
  args: {
    plan: PLAN_ARG,
    length: { type: 'string', enum: DESCRIBE_LENGTHS, description: 'line, rooms, walls, walk or front. rooms when left out.', examples: ['rooms', 'line', 'walk', 'front'] },
    for: { type: 'string', enum: DESCRIBE_AUDIENCES, description: 'person (names only, no ids) or agent (terse, with ids). agent when left out.', examples: ['agent', 'person'] },
    as: { type: 'string', enum: ['rooms'], description: 'rooms: the plan as rooms text, to change and write again with grid_write_rooms. Takes no length or for.', examples: ['rooms'] },
    // CMD-47: one building of a plan of many, as rooms text of its own.
    building: { type: 'string', id: true, description: 'With as=rooms: one building of the plan, by id: its floors and parts only, as rooms text to change and write again with grid_write_building. The whole plan when left out.', examples: ['villa-3'] },
    floor: { ...FLOOR_ARG, description: 'Only this floor, with every length: line, rooms and walls describe it alone, walk walks it. Every floor when left out, a floor laid out like an earlier one said once. With as=rooms: that floor\'s rooms text only, after the lines before the first floor.' },
    floors: FLOORS_ARG,
    // WRT-110: one room's lines of the rooms text, to change and give back with mode=patch.
    room: { type: 'string', id: true, description: 'With as=rooms: the lines of the rooms text that name this room (its room line, the doors and windows in it, the walls between), with its floor line, to change and give back to grid_write_rooms with mode=patch.', examples: ['kitchen'] },
    pictures: { type: 'boolean', description: 'For length=walk: true to add a picture at eye height from each doorway, looking ahead, in the order of the walk. false when left out.', examples: [true, false] },
    language: LANGUAGE_ARG,
    state: stateArg('describes the building before the work and then after it, each headed; with as=rooms or length=walk, as left out', 'the building after the work, with its work counted (as=rooms writes every part with its phase)'),
  },
  // WRT-110: as=rooms gives its text as the answer's text only, and the floors it holds as data.
  outputSchema: objectSchema({ length: { type: ['string', 'null'] }, for: { type: ['string', 'null'] }, as: { type: ['string', 'null'] }, text: STRING, pictures: { type: 'array' }, brief: { type: 'object' }, floors: listSchema(objectSchema({ floor: NULLABLE_STRING, rooms: NUMBER, lines: NUMBER })), lines: NUMBER }, ['length', 'for', 'as']),
  async run(args, context) {
    // CMD-108: floor goes with as=rooms (WRT-110), a list of floors does not.
    if (args['as'] !== undefined && (args['length'] !== undefined || args['for'] !== undefined || args['floors'] !== undefined || args['pictures'] !== undefined)) {
      throw new ToolRefusal('as=rooms reads the plan back as rooms text, which has no length, for or floors: leave them out.')
    }
    if (args['room'] !== undefined && args['as'] !== 'rooms') throw new ToolRefusal('room goes with as=rooms: it reads the lines of the rooms text that name one room.')
    const { loaded: asRead, project: briefProject, file: briefPlanFile } = readPlan(context, args['plan'])
    // ARE-75: before or after the work, the plan as it stands then.
    const read = loadedFor(asRead, args['state'])
    // MSG-11: the description in the language asked for, else the plan's own.
    const language = await languageFor(askedLanguage(args['language']), read.plan)
    // MSG-22: the floor the plan names in no list, named in that language.
    const loaded = spokenPlan(read, language)
    const s = speakerFor(language, read.plan.display?.decimal ?? 'point')
    const told = <A extends Answer>(answer: A): A => withStateLine(answer, stateLine(asRead.plan, args['state'], s), args['state'])
    const briefOpenData = briefOpenOf(briefProject, briefPlanFile, read.plan)
    const briefField = briefOpenData === null ? {} : { brief: briefOpenData }
    if (args['building'] !== undefined && args['as'] !== 'rooms') throw new ToolRefusal('building goes with as=rooms: it reads one building back as rooms text.')
    if (args['as'] === 'rooms') {
      const whole = args['building'] === undefined ? describeRooms(loaded, { language }) : describeBuilding(loaded, args['building'] as string, language)
      // WRT-110: one floor or one room of it; the text once, as the answer's text, never repeated as one escaped string in the data.
      const part = args['floor'] === undefined && args['room'] === undefined ? null : { ...(args['floor'] === undefined ? {} : { floor: args['floor'] as string }), ...(args['room'] === undefined ? {} : { room: args['room'] as string }) }
      const text = part === null ? roomsWithIndex(whole, language) : roomsPart(whole, part, language)
      // A text that fits one answer twice over is in the data too, as it always was; a longer one only as the answer's text.
      const fits = new TextEncoder().encode(text).length * 2 <= ANSWER_BUDGET_BYTES
      return told({ text, data: { length: null, for: null, as: 'rooms', ...(fits ? { text } : {}), floors: roomsIndex(whole), lines: text.split('\n').length } })
    }
    const length = (args['length'] as (typeof DESCRIBE_LENGTHS)[number] | undefined) ?? 'rooms'
    const audience = (args['for'] as (typeof DESCRIBE_AUDIENCES)[number] | undefined) ?? 'agent'
    // A floor that is not there is refused first, naming the plan's floors (MS-19).
    const floorList = floorsAsked(loaded.plan, args['floor'], args['floors'])
    if (args['pictures'] !== undefined && length !== 'walk') {
      throw new ToolRefusal(`pictures goes with length=walk only: length=${length} describes the plan in words and draws nothing.`)
    }
    // A walk takes the one floor; a list of floors is words only.
    if (length === 'walk' && floorList !== undefined && floorList.length > 1) throw new ToolRefusal('length=walk walks one floor at a time: give one floor, or leave floors out.')
    const floor = floorList?.[0]
    if (length === 'walk') {
      // VEW-9: the walk, and a picture from each doorway when asked, at most WALK_PICTURES_MAX.
      // MSG-11: in the language asked for; a picture is named in it too.
      const { survey, walk } = walkOf(loaded, floor)
      // MSG-34: each picture's label in the description's language.
      const shots = args['pictures'] === true ? await walkPictures(survey, walk, WALK_PICTURES_MAX, language) : []
      const names = new Map(shots.map((shot, i) => [shot.stop, say(language, 'describe.walk.pictureName', { n: i + 1 })]))
      const stops = walk.floors.reduce((sum, floor) => sum + floor.stops.length, 0)
      const more = args['pictures'] === true && stops > shots.length ? `\nPictures of the first ${shots.length} doorways of ${stops}: pass floor to walk one floor at a time.` : ''
      const text = `${describeWalk(survey, walk, audience, names, { language }).trimEnd()}${more}`
      const pictures = shots.map((shot, i) => ({ picture: i + 1, room: shot.stop.room, floor: shot.stop.floor, eyeHeight: WALK_EYE_HEIGHT, heading: shot.stop.heading }))
      return told({
        text,
        data: { length, for: audience, as: null, text, pictures },
        ...(shots.length === 0 ? {} : { images: shots.map((shot) => ({ data: shot.png, mimeType: 'image/png' as const })) }),
      })
    }
    // ARE-75: both, on a plan with phases, the building before the work and then after it.
    if (args['state'] === 'both' && planHasPhases(asRead.plan)) {
      const each = (['before', 'after'] as const).map((state) => `${stateLine(asRead.plan, state, s)!}\n${describePlan(spokenPlan(loadedFor(asRead, state), language), length, audience, { language, floors: floorList }).trimEnd()}`)
      const text = [...each, ...briefOpenText(briefProject, briefPlanFile, read.plan)].join('\n\n')
      return { text, data: { length, for: audience, as: null, text, state: 'both', ...briefField } }
    }
    const described = describePlan(loaded, length, audience, { language, floors: floorList })
    // CMD-63: an agent's reading by room or by wall ends with what the take-off counts; a person's names no tool.
    const pointer = audience === 'agent' && length !== 'line' && length !== 'front' ? takeoffPointer(read.plan, undefined, args['state'], s) : []
    // ARE-110: the brief kept beside the plan, what it leaves open and the lines assumed.
    const open = briefOpenText(briefProject, briefPlanFile, read.plan)
    const withPointer = pointer.length === 0 ? described : `${described.trimEnd()}\n${pointer.join('\n')}\n`
    const text = open.length === 0 ? withPointer : `${withPointer.trimEnd()}\n${open.join('\n')}\n`
    return told({ text, data: { length, for: audience, as: null, text, ...briefField } })
  },
}

// ---------------------------------------------------------------------------------------------
// grid_check

/** The country argument of grid_check and grid_mark_seen: the numbers follow the record it makes. */
export const COUNTRY_ARG: ArgSpec = {
  type: 'string',
  maxLength: PLACE_TEXT_MAX,
  description: 'Where it will be built, for this check, in place of the plan\'s site.country: a country\'s name or its two- or three-letter code (US, USA, United States, Spain). Figures are applied only where they hold; with no place stated, none is.',
  examples: ['US', 'United States', 'ES'],
}

/** COD-3: how grid_check's first line names the place it was given. */
const TOOL_PLACE: PlaceWords = 'tool'


/** MSG-10: a line's seen state as data: the mark, and with `back` the parts that changed since. */
function seenData(state: SeenState | undefined): Record<string, unknown> | undefined {
  if (state === undefined || state.state === 'new') return undefined
  const { reason, by, at } = state.mark
  return state.state === 'seen'
    ? { state: 'seen', reason, by, at }
    : { state: 'back', reason, by, at, changed: state.changed.map((p) => ({ kind: p.kind, id: p.id })) }
}

/** One line of grid_check's list. COD-2: a line that used a figure says what it needed, which names the kind of building the figure was read for. */
function toolLine(result: CheckResult, index: number): string {
  const line = result.result.lines[index]!
  const needed = usedFigures(line) ? t('tool.check.needed', { needed: line.needed }) : ''
  // MSG-5: a line that follows from another is set under it, and says so.
  const words = { kind: kindWord(line.kind), thing: thingText(line), message: line.message, needed, code: line.code }
  return `  ${line.causedBy ? '  ' : ''}${result.numbers[index]}. ${line.causedBy ? t('tool.check.line.follows', { ...words, cause: causeText(line.causedBy) }) : t('tool.check.line', { ...words, fix: line.fix })}`
}

const checkTool: GridTool = {
  name: 'grid_check',
  title: 'Check the plan',
  hint: 'read',
  description:
    'Use this when you have changed the plan, or when the person asks whether the plan is drawn right or what Grid\'s checks find: problems in the drawing itself, and notes from the general checks it runs (room sizes, ways out, door swings). '
    + 'Every answer carries the label "General guidance, not your local rules". It never says a plan complies or is allowed: "is it allowed" is for the person\'s local authority, and the answer says what was not checked. '
    + 'The answer is short and about this plan: the notes, the figures they used, what each check looked at, and the notes the person set aside as seen (grid_mark_seen), each still listed under Seen; full=true adds the checks run, every figure and what these checks never look at. '
    + 'With a firm\'s standards file beside the plan (firm-standards.json), the firm\'s own figures are set against the plan too, and their notes (firm/…) come under their own heading, apart from the code figures. '
    + 'With a brief beside the plan (plan.brief.json), the person\'s own figures the drawing misses are listed after the notes, measured as grid_write_brief measures them, theirs and not a code\'s, then what the brief still leaves open and the lines assumed, for the person to confirm. '
    + 'Lengths the plan keeps as taped on site (taped lines in rooms text, grid_record_taped) follow, each taped against drawn and whether it agrees. Do not use to measure (grid_measure) or for areas (grid_areas).',
  args: {
    plan: PLAN_ARG,
    floor: { ...FLOOR_ARG, description: 'Only what was found on this floor. Every floor when left out.' },
    country: COUNTRY_ARG,
    full: { type: 'boolean', description: 'true for the whole report: the checks run, every figure with its basis and status, each check\'s coverage and what these checks never look at. Short when left out.', examples: [true] },
    language: LANGUAGE_ARG,
  },
  outputSchema: objectSchema({
    label: STRING,
    // MSG-11: the language the words are in; MSG-24: any language.
    language: STRING,
    // MSG-1: the one list and the one count, as docs/result-contract.md sets them out.
    count: { type: 'number' },
    // MSG-5: the lines that follow from no other: the problems to act on.
    problems: { type: 'number' },
    lines: listSchema(objectSchema({
      code: STRING,
      kind: STRING,
      thing: objectSchema({ kind: STRING, id: STRING }),
      floor: { type: ['string', 'null'] },
      also: listSchema(STRING),
      message: STRING,
      found: STRING,
      needed: STRING,
      fix: STRING,
      // On a finding that applied a figure: each figure with its source and status.
      figures: { type: 'array' },
      // MSG-7: the change that would clear the line, as data, and the same as a call to retry.
      fixes: { type: 'array' },
      // MSG-11: the figures, names and places the line's words were made with, as data.
      values: { type: 'object' },
      calls: listSchema(objectSchema({ tool: STRING, arguments: { type: 'object' } }, ['tool', 'arguments'])),
      // MSG-5: the line this one follows from; the parts a line for several stands for; the notes held back.
      causedBy: objectSchema({ code: STRING, id: STRING }),
      each: listSchema(objectSchema({ kind: STRING, id: STRING })),
      held: listSchema(objectSchema({
        code: STRING,
        thing: objectSchema({ kind: STRING, id: STRING }),
        floor: STRING,
        also: listSchema(STRING),
        waitsFor: listSchema(STRING),
      })),
      // MSG-10: the person's seen mark, when the line has one: seen, or back (new again, its parts changed since).
      seen: objectSchema({ state: STRING, reason: STRING, by: STRING, at: STRING, changed: listSchema(objectSchema({ kind: STRING, id: STRING })) }, ['state', 'reason', 'by', 'at']),
      // COD-8: on a firm/ line, the firm's own figure it was set against, from the file beside the plan.
      firm: objectSchema({ standard: { type: 'number' }, measure: STRING, value: { type: 'number' }, unit: STRING, name: { type: ['string', 'null'] }, note: { type: ['string', 'null'] }, file: STRING }, ['standard', 'measure', 'value', 'unit', 'name', 'note', 'file']),
    }, ['code', 'kind', 'thing', 'floor', 'also', 'message', 'found', 'needed', 'fix'])),
    // MSG-10: how many lines are seen, the marks file beside the plan, and why it could not be read.
    seenCount: { type: 'number' },
    marksFile: STRING,
    marksProblem: { type: ['string', 'null'] },
    // The rooms a finding is about, by id and name, apart from the message: text from the plan file.
    findings: listSchema(objectSchema({ floor: STRING, message: STRING, rooms: listSchema(objectSchema({ id: STRING, name: STRING })) })),
    notChecked: listSchema(objectSchema({ floor: STRING, message: STRING })),
    drawing: listSchema(objectSchema({ severity: STRING, entity: STRING, id: STRING, message: STRING })),
    // MSG-2: what each check looked at and skipped, with the reason and a count (docs/result-contract.md).
    coverage: listSchema(objectSchema({
      ruleId: STRING,
      title: STRING,
      looksAt: STRING,
      lookedAt: listSchema(objectSchema({ floor: STRING, ids: listSchema(STRING) })),
      lookedAtCount: { type: 'number' },
      skipped: listSchema(objectSchema({ floor: STRING, ids: listSchema(STRING), reason: STRING, why: STRING })),
      skippedCount: { type: 'number' },
      findings: { type: 'number' },
    }, ['ruleId', 'title', 'looksAt', 'lookedAt', 'lookedAtCount', 'skipped', 'skippedCount', 'findings'])),
    // COD-4: what these checks never look at, whatever the plan (ceiling height, which walls carry load).
    limits: listSchema(STRING),
    // COD-3: the place the figure checks were for, from Grid's list, or null when none is stated (then no figure was applied).
    place: { type: ['object', 'null'], properties: { country: STRING, name: STRING, from: STRING } },
    // COD-3: with no place, how many lines the US figures would have given; left out when a place is stated (CMD-17).
    withoutPlace: objectSchema({ usLines: { type: 'number' } }, ['usLines']),
    // HND-11: each length taped on site against the drawing; empty for a plan that keeps none.
    taped: TAPED_OUTPUT,
    // COD-8: only with a firm's standards file beside the plan: each standard, what it looked at and its notes.
    firm: objectSchema({
      heading: STRING,
      file: STRING,
      read: { type: 'boolean' },
      standards: listSchema(objectSchema({
        measure: STRING,
        value: { type: 'number' },
        unit: STRING,
        name: { type: ['string', 'null'] },
        note: { type: ['string', 'null'] },
        uses: listSchema(STRING),
        kinds: listSchema(STRING),
        lookedAt: { type: 'number' },
        notes: { type: 'number' },
      }, ['measure', 'value', 'unit', 'name', 'note', 'uses', 'kinds', 'lookedAt', 'notes'])),
    }, ['heading', 'file', 'read', 'standards']),
  }, ['label', 'language', 'count', 'problems', 'lines', 'seenCount', 'marksFile', 'marksProblem', 'findings', 'notChecked', 'drawing', 'coverage', 'limits', 'place', 'taped']),
  async run(args, context) {
    const { loaded, project, file } = readPlan(context, args['plan'])
    const floor = floorArg(loaded.plan, args['floor'])
    const full = args['full'] === true
    let result
    try {
      // COD-8: the firm's own standards beside the plan, when it has a file of them.
      const firm = firmForCheck(project, file, loaded.plan)
      // MSG-11: the language asked for, else the plan's own, with its messages loaded.
      const language = await languageFor(askedLanguage(args['language']), loaded.plan)
      const request = { ...(floor ? { floor } : {}), ...(args['country'] ? { country: args['country'] as string } : {}), ...(firm ? { firm } : {}), language }
      // CMD-51: kept with the plan version for the same request; in another language the words
      // Grid has none for are listened for as it is worked out, so it is worked out each time.
      const work = (): CheckResult => checkPlan(loaded, request, 'country')
      result = language === 'en' ? keptFor(loaded, `check ${JSON.stringify(request)}`, work) : work()
      result = withSeen(result, loaded, readSeen(project, file))
    } catch (error) {
      throw asRefusal(error)
    }
    const briefMissed = briefMissedText(project, file, loaded.plan)
    // ARE-110: the brief kept beside the plan, with what it leaves open and the lines assumed.
    const briefOpen = briefOpenText(project, file, loaded.plan)
    const briefData = briefOpenOf(project, file, loaded.plan)
    const roomName = new Map(loaded.plan.rooms.map((r) => [r.id, r.name]))
    const findings = result.report.findings.map((f) => ({
      floor: f.floor,
      message: f.message,
      rooms: f.rooms.map((id) => ({ id, name: roomName.get(id) ?? '' })),
    }))
    const notChecked = result.report.notChecked.map((n) => ({ floor: n.floor, message: n.message }))
    // MSG-34: the drawing's own problems in the language of the check, from each one's key.
    const spokenIssue = (i: (typeof result.issues)[number]): string => ((result.language ?? 'en') === 'en' || i.said === undefined ? i.message : inLanguage(result.language, result.decimal, () => tv(i.said)))
    const drawing = result.issues.map((i) => ({ severity: i.severity, entity: i.entity, id: i.id, message: spokenIssue(i) }))
    return inLanguage(result.language, result.decimal, () => {
      const record = result.result
      const states = result.seen?.states ?? []
      const seen = seenCount(result)
      // COD-3: right after the label, the place and the figures applied, or that none was.
      const lines: string[] = [result.label, placeText(result.report, TOOL_PLACE)]
      const firmLine = firmPlaceLine(result.report)
      if (firmLine !== null) lines.push(firmLine)
      if (result.seen?.problem) lines.push(t('report.seenUnread', { problem: result.seen.problem }))
      const seenWords = seen > 0 ? t('tool.check.ofThemSeen', { count: seen }) : ''
      const checksRun = result.report.rules.length === 0 ? t('report.checksRun.none') : t('report.checksRun', { count: result.report.rules.length })
      // NOTHING_FOUND: an empty list only means these checks found nothing.
      lines.push(`${record.count === 0 ? t('report.toLook.none') : t('tool.check.toLook', { count: record.count, counts: countsText(record), seen: seenWords })}${record.count === 0 ? '' : problemsText(record)} ${checksRun}`)
      if (full) for (const rule of result.report.rules) lines.push(`  - ${ruleText(rule)}`)
      // A seen line is listed under Seen, never left out (MSG-10).
      const open = record.lines.map((_, index) => index).filter((index) => states[index]?.state !== 'seen')
      // COD-8: the firm's own standards under their own heading, apart from the code figures.
      const firmOpen = open.filter((index) => isFirmLine(record.lines[index]!)).length
      let firmHeading = false
      for (const index of open.slice(0, 12)) {
        if (isFirmLine(record.lines[index]!) && !firmHeading && record.firm !== undefined) {
          firmHeading = true
          lines.push(firmHeadingText(record.firm, firmOpen))
        }
        lines.push(toolLine(result, index))
        const state = states[index]
        if (state?.state === 'back') lines.push(`${record.lines[index]!.causedBy ? '  ' : ''}      ${seenBeforeText(state)}.`)
      }
      if (open.length > 12) lines.push(`  ${t('tool.check.more', { count: open.length - 12 })}`)
      // COD-8: firm lines past the first 12 still have their heading, so none is read as a code's.
      if (!firmHeading && firmOpen > 0 && record.firm !== undefined) lines.push(t('tool.check.firm.more', { heading: firmHeadingText(record.firm, firmOpen) }))
      // WRT-6 (lab WR-15): what was assumed, for the person to confirm, named even past the first 12.
      // A seen one is under Seen with the others (MSG-10).
      const toConfirm = open.map((index) => record.lines[index]!).filter((line) => line.kind === 'to-confirm')
      if (toConfirm.length > 0) {
        const more = toConfirm.length > 8 ? t('tool.check.confirmMore', { count: toConfirm.length - 8 }) : ''
        lines.push(t('tool.check.toConfirm', { count: toConfirm.length, list: toConfirm.slice(0, 8).map((line) => line.message).join('; '), more }))
      }
      if (seen > 0) {
        lines.push(t('report.seenHeading', { count: seen }))
        record.lines.forEach((line, index) => {
          const state = states[index]
          if (state?.state === 'seen') lines.push(`  ${result.numbers[index]}. ${t('tool.check.seenLine', { kind: kindWord(line.kind), thing: thingText(line), message: line.message, by: seenByText(state.mark), code: line.code })}`)
        })
      }
      // MSG-7: each line one call would clear carries that call, ready to send.
      const withCalls = record.lines.map((line, index) => {
        const withFix = withFixCalls(line, args['plan'])
        const mark = seenData(states[index])
        return mark === undefined ? withFix : { ...withFix, seen: mark }
      })
      const callable = withCalls.filter((line) => line.calls !== undefined).length
      if (callable > 0) lines.push(callable === 1 ? t('tool.check.calls.one') : t('tool.check.calls.many', { count: callable }))
      if (record.counts.finding === 0 && record.count > 0) lines.push(t('tool.check.noFindings'))
      else if (record.count > 0 && record.lines.every((line) => line.kind !== 'finding' || isFirmLine(line))) lines.push(t('tool.check.firm.noCodeFindings'))
      // COD-8: a firm's file whose standards gave no note still says it was read.
      const firmNone = firmNoNoteText(record)
      if (firmNone !== null) lines.push(firmNone)
      // HND-11 (lab WR-14): each length taped on site against the drawing, after every run.
      lines.push(...tapedTable(record.taped ?? []))
      // ARE-27: the person's own figures from the brief beside the plan that the drawing misses.
      lines.push(...briefMissed, ...briefOpen)
      if (full) {
        // MSG-2: what each check looked at, beside the count, so an empty list cannot read as a pass.
        const rooms = result.rooms
        lines.push(t('report.lookedAtByOne', { summary: rooms.rooms === 0 ? t('tool.check.rooms.none') : t('tool.check.rooms', { lookedAt: rooms.lookedAt, rooms: partsText(rooms.rooms, 'room') }) }))
        for (const check of record.coverage) {
          const skipped = check.skippedCount === 0 ? '' : t('report.gap', { count: check.skippedCount, whys: [...new Set(check.skipped.map((s) => (s.said === undefined ? s.why : tv(s.said))))].join('; ') })
          const readFor = readForText(check)
          lines.push(check.lookedAtCount === 0 ? `  ${nothingCheckedText(checkTitle(check), check.looksAt)}${skipped}${readFor}.` : `  ${t('tool.check.coverage', { title: checkTitle(check), parts: partsText(check.lookedAtCount, check.looksAt), skipped, readFor })}`)
        }
        // MSG-3: each figure as the figure used here, with its basis and status.
        if (record.figures.length > 0) lines.push(t('report.section', { title: t('report.figuresUsed'), count: record.figures.length }), ...record.figures.map((figure) => `  ${tv(figureUsedSaid(figure))}`))
        // COD-8: the firm's own standards, apart from the code figures.
        if (record.firm !== undefined && record.firm.read) lines.push(t('report.section', { title: firmSectionTitle(record.firm), count: record.firm.standards.length }), ...firmStandardsText(record.firm).map((text) => `  ${text}.`))
        // COD-4: the same lines `grid check` prints, so nothing on this list can read as checked.
        lines.push(t('tool.check.never', { count: record.limits.length }), ...limitsText(record.limits).map((limit) => `  ${limit}.`))
      } else {
        // MSG-10: the counts, the gaps with their reasons, and where the rest is.
        lines.push(...coverageSummary(result).filter((line) => line !== '').map((line) => line.replace(/^ {2}- /, '  ')), restText(result.report, 'full=true'))
      }
      return {
        text: lines.join('\n'),
        data: {
          label: result.label,
          language: result.language ?? 'en',
          count: record.count,
          problems: record.problems,
          lines: withCalls,
          seenCount: seen,
          marksFile: result.seen?.file ?? '',
          marksProblem: result.seen?.problem ?? null,
          findings,
          notChecked,
          drawing,
          coverage: record.coverage,
          limits: record.limits,
          place: record.place,
          ...(record.withoutPlace ? { withoutPlace: record.withoutPlace } : {}),
          taped: record.taped ?? [],
          ...(briefData === null ? {} : { brief: briefData }),
          ...(record.firm ? { firm: record.firm } : {}),
        },
      }
    })
  },
}

/** A call to a tool of this server, ready to send. */
export interface FixCall {
  readonly tool: string
  readonly arguments: Readonly<Record<string, unknown>>
}

/**
 * MSG-7: the calls that make a line's fixes, each the edit tool with the corrected argument: a
 * width keeping the opening's start, an offset as its distance from the wall's start, a height
 * or a sill. A change the tool would refuse (a width under its 0.3 m, a height under 0.2 m) is
 * not offered. The plan argument is the one this call was given.
 */
export function fixCalls(fixes: readonly PlanFix[], plan: unknown): FixCall[] {
  const base = (id: string): Record<string, unknown> => ({ ...(typeof plan === 'string' ? { plan } : {}), opening: id })
  return fixes.flatMap((fix): FixCall[] => {
    const tool = 'grid_change_opening'
    if (fix.width !== undefined) return fix.width >= 0.3 ? [{ tool, arguments: { ...base(fix.id), width: fix.width, keep: 'start' } }] : []
    if (fix.offset !== undefined) return [{ tool, arguments: { ...base(fix.id), from: 'start', distance: fix.offset } }]
    if (fix.height !== undefined) return fix.height >= 0.2 ? [{ tool, arguments: { ...base(fix.id), height: fix.height } }] : []
    if (fix.sill !== undefined) return [{ tool, arguments: { ...base(fix.id), sill: fix.sill } }]
    // A wall id meant (`fix.wall`) has no tool that sets it: it stays data beside the message.
    return []
  })
}

function withFixCalls(line: ResultLine, plan: unknown): ResultLine & { readonly calls?: readonly FixCall[] } {
  const calls = line.fixes ? fixCalls(line.fixes, plan) : []
  return calls.length > 0 ? { ...line, calls } : line
}

/**
 * ARE-26: a measure that depends on fixtures names the ones it left out and why, in its text and
 * in its data (`fixturesLeftOut`), so a room is never read as holding none because its toilet
 * was set aside. Only the answers that take fixtures into account are noted.
 */
function noting(tool: GridTool, applies: (args: Record<string, unknown>) => boolean): GridTool {
  const run = tool.run
  return {
    ...tool,
    run(args, context) {
      const note = (answer: Answer): Answer => {
        const { loaded } = readPlan(context, args['plan'])
        const left = fixturesLeftOut(loaded.plan, loaded.faults ?? [])
        const line = fixturesLeftOutLine(left)
        if (line === null) return answer
        const data = { ...answer.data, fixturesLeftOut: left.map((one) => ({ id: one.id, field: one.field, found: one.found })) }
        const where = typeof answer.data['rule'] === 'string' && answer.text.endsWith(answer.data['rule']) ? answer.text.length - answer.data['rule'].length : answer.text.length
        const text = where === answer.text.length ? `${answer.text}\n${line}` : `${answer.text.slice(0, where)}${line}\n${answer.text.slice(where)}`
        return { ...answer, text, data }
      }
      if (!applies(args)) return run.call(tool, args, context)
      const answer = run.call(tool, args, context)
      return answer instanceof Promise ? answer.then(note) : note(answer)
    },
  }
}

/**
 * VEW-83: a table asked for as CSV is in the data too, as `csv`, so a host that shows the agent
 * only the structured answer still hands it the table.
 */
function csvInData(tool: GridTool): GridTool {
  const run = tool.run
  return {
    ...tool,
    run(args, context) {
      if (args['format'] !== 'csv') return run.call(tool, args, context)
      const withCsv = (answer: Answer): Answer => ({ ...answer, data: { ...answer.data, csv: answer.text } })
      const made = run.call(tool, args, context)
      return made instanceof Promise ? made.then(withCsv) : withCsv(made)
    },
  }
}

/** CNT-17, CNT-66: what a measure against the brief says when the brief beside the plan could not be read. */
function briefUnread(problem: string): string {
  return `The brief beside the plan was not read, so none of your own figures is used: ${problem}.`
}

export const READ_TOOLS: readonly GridTool[] = [compareTool, csvInData(noting(staged(areasTool), (args) => args['format'] !== 'csv')), csvInData(takeoffTool), csvInData(staged(scheduleTool)), fieldsTool, staged(findTool), countTool, noting(measureTool, (args) => ['use', 'fit', 'access', 'route'].includes(args['what'] as string)), staged(viewTool), staged(describeTool), checkTool]
// CMD-82: the tools that read a state read it at a stage of the work too (`staged`).

/** What the sides of an opening are called in an answer. Exported for the edit tools. */
export function openingBetween(survey: Survey, id: string): string {
  const facts = survey.facts.openings.get(id)
  if (!facts) return ''
  const [a, b] = sideNames(facts)
  const name = (side: string): string => (survey.facts.rooms.has(side) ? q(roomCalled(survey.facts.rooms.get(side)!)) : side)
  return `${name(a)} ↔ ${name(b)}`
}

