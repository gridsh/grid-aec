/**
 * The plan keys a rooms text states and the plan file keeps as the text gives them: a text that
 * writes one replaces the file's, a text that writes none leaves the file's alone. `grid_write_rooms`
 * and the library's `compileRooms` both write the plan file from this one list, so a key the rooms
 * compiler learns to write is kept by both. The keys with a rule of their own (the walls, rooms,
 * openings, types, site, items, flats, display, `base` and the name) are not in it.
 */
export const ROOMS_TEXT_KEYS = [
  'floors',
  'building',
  'north',
  'stairs',
  'columns',
  'grids',
  'buildings',
  'bays',
  'ramps',
  'annotations',
  'sketch',
  'buildUps',
  'palettes',
  'stages',
  'taped',
  'marks',
  'accessible',
  'patterns',
] as const

export type RoomsTextKey = (typeof ROOMS_TEXT_KEYS)[number]
