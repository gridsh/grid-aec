/**
 * Writing a plan rooms first, and reading any plan back as rooms text (WRT-2). The plan file is
 * the source of truth; the rooms text is a way of writing and reading it.
 */
export { compileRoomsText, REPEAT_MAX, SIZE_BASES, type CompileOptions, type DerivedWallFacts, type RoomFacts, type RoomRowFigures, type RoomsFix, type RoomsProblem, type RoomsResult, type SizeBasis } from './compile'
export { layOut, LAYOUT_SHAPES, LayoutRefused, slug, type Layout, type LayoutRequest, type LayoutRoom, type LayoutShape, type LayoutTouch, type PlacedRoom } from './layout'
export { hallNameIn, mainSpace, namedAccessible, narrowestOf, spareNameIn } from './layoutMain'
export { readRoomsText, type ReadOptions, type RoomsReading } from './read'
export { problemLines, roomsAnswer } from './answer'
export { everyProblem, EVERY_PROBLEM_ROUNDS } from './everyProblem'
export { boundariesEdited, boundaryPrint, keptDerived, planRevision, stampFor, type WrittenStamp } from './stamp'
export { carryFacts, type FactsCarried } from './facts'
export { languageOfText, type LanguageWords } from './language'
export { plainIdsFor, withPlainIds } from './ids'
export { DRAWING_SIDES, edgeSides, edgesFacing, northOfWords, northWordsOf, NORTH_WAYS, plotCorners, setbackOfWords, siteEdges, siteLines, streetsOfWords, thingOfWords, turnOf, writtenSite, type SetbackWords } from './site'
export { layStair, stairLine, stairLines, stairOfWords, stairSummary, stairWordsOf, StairLines, StairRefused, STAIR_SHAPES, STAIR_WAYS, type StairMade, type StairShape, type StairWay, type StairWords } from './stairs'
export { buildingLine, buildingLines, buildingOfWords, isKindLine, BuildingLines, type BuildingMade, type BuildingWords } from './buildings'
export { ITEM_CORNERS, ITEM_LINE_WORDS, ITEM_SIDES, itemClearWarnings, itemLine, itemLines, ItemLines, itemOfWords, ItemRefused, itemsFollowWalls, itemWordsAgainst, placeItem, RAW_ITEM_KINDS, type ClearSides, type ItemCorner, type ItemMade, type ItemSide, type ItemWords } from './items'
export { ROOM_ROW_LINE_WORDS, roomRowId, roomRowOpeningId, roomRowOfWords, type RoomRowWords } from './roomRows'
export { respacedLines, respaceRoomRow, RESPACE_KEEPS, RowRefused, type RespaceDone, type RespaceKeep, type RowRespaced } from './respace'
export { itemAndRowLines, layRow, rowItemId, itemRowLine, rowOfWords, ROW_LINE_WORDS, type RowWords } from './rows'
export { BAY_AISLE, BAY_KINDS, BAY_ROWS, BAY_SIZES, BAYS_MOST, baysOfWords, baysSummary, bayOfWords, helixRun, layBay, layBays, layRamp, numberAfter, numbersSaid, parkingLines, ParkingLines, ParkingRefused, PARKING_WAYS, rampLine, rampOfWords, rampSummary, rampWordsOf, rowBays, rowLine, type BayKind, type BayRows, type BaysMade, type BaysWords, type BayWords, type ParkingWay, type RampMade, type RampWords, type RowSpec } from './parking'
export { givenIds, isAnnotation, noteLines, NoteLines, noteOfLine, noteOfWords, notePart, notePlaceOf, notePlaceText, NoteRefused, notesSummary, noteWhat, NOTE_KINDS, NOTE_LINE_WORDS, placedLine, ROUTE_CATEGORY, routeHead, routeShaft, type NoteKind, type NotePlace, type NoteWords } from './notes'
export { rawTapedOf, tapedEntry, tapedLines, TapedLines, tapedOfLine, tapedOfWords, tapedPlaceOf, TapedRefused, tapedWhat, TAPED_LINE_WORDS, type TapedPlace, type TapedWords } from './taped'
export { groundLineOfWords, slopeLines, type GroundWords } from './ground'
export { baseNamedIn, fitOutReading, ownParts, restOnBase, BASE_LINE_WORDS, type BasePlan } from './base'
export { isRoofPartLine, isRooflightLine, ROOF_LINE_WORDS, roofHasLines, RoofLines, roofLines, roofOfWords, rooflightOfWords, roofPartLine, roofPartOfWords, type RooflightWords } from './roofs'
export { columnLine, columnLines, ColumnLines, COLUMN_LINE_WORDS, COLUMNS_MOST, type ColumnNote } from './columns'
export { GLAZED_WALL_TYPE, keptTypes } from './glazedWalls'
export { ROOMS_TEXT_KEYS, type RoomsTextKey } from './writtenKeys'
export { flatOfLine, FLAT_LINE_FORM, FLAT_LINE_WORDS, GROUP_FLAT_TOOL, type FlatWords } from './flatLines'
export { markedIds, markLines, MarkLines, markOfLine, markOfWords, markRecords, MARK_LINE_FORM, MARK_LINE_WORDS, takeMarkWords, type MarkLineWords, type MarkWords } from './marks'
export { buildUpLines, buildUpOfLine, BuildUpLines, BUILD_UP_LINE_FORM, BUILD_UP_LINE_WORDS, keptBuildUps, type BuildUpLine } from './buildUps'
export { paletteLines, paletteOfLine, PaletteLines, PALETTE_LINE_FORM, PALETTE_LINE_WORDS } from './palettes'
export { stageLines, stageOfLine, StageLines, STAGE_LINE_FORM, STAGE_LINE_WORDS } from './stages'
export { keptReplaces, replaceLines, replaceOfLine, ReplaceLines, REPLACE_LINE_FORM, REPLACE_LINE_WORDS, type ReplaceLine } from './replaces'
export { accessibleLines, AccessibleLines, accessibleOfLine, accessibleOfWords, ACCESSIBLE_LINE_FORM, ACCESSIBLE_ROUTE_FORM, isAccessibleLine, takeAccessibleWord, type AccessibleWords } from './accessible'
// WRT-109: opening patterns on a room's side, for rooms text and grid_add_opening.
export { patternOnStretch, patternPlaced, type SideStretch, type StretchPattern } from './sidePatterns'
// WRT-110: rooms text added to or changed a line at a time, and read a floor or a room at a time.
export { patchRoomsText, PATCH_MODES, roomsTextFloors, roomsTextPart, statementKey, type PatchedText, type PatchMode, type PatchStep, type RoomsTextFloor, type RoomsTextPart } from './patch'
export { RoomsStop } from './words'
// WRT-110: a typical home started from its kind and size, as rooms text.
export { GARAGE_PLACES, HOME_KINDS, STARTER_MOST, starterRoomsText, StarterRefused, type GaragePlace, type HomeKind, type HomeStarter, type StarterMade } from './starters'
// WRT-112: a unit repeated along a line or curve, cut to an outline.
export { ALONG_PATHS, repeatsAnswer, type AlongPath, type AlongPlacement, type AlongRepeat } from './repeatAlong'
// WRT-112: a first layout from the brief inside a stated outline, on a planning module or none.
export { areaLine, hallModules, layOutInOutline, OUTLINE_ARRANGEMENTS, OUTLINE_MEASURES, outlineLayoutLines, plotOutline, readOutline, type OutlineArea, type OutlineArrangement, type OutlineAsked, type OutlineLayout, type OutlineMeasure, type OutlineRequest, type OutlineRuns, type PlotOutlineFault } from './outlineLayout'
