/**
 * The one wording of every notice the full check adds to the core's (MSG-1, AU4-1), by its key in
 * the message files (MSG-11). Plain words: these lines are shown to the user as they are, so no
 * data-model words, and never anything that reads as "this plan complies".
 *
 * Each wording is written once, as parts (`wordings`): the report's `message` quotes the names
 * (`messages`, MSG-9), and the notes a person reads set them apart. Neither words a notice its
 * own way.
 */

import { type WordingPart } from '@ongrid/floorplan/geometry'
import { english, said, sayParts, type Said } from '@ongrid/floorplan/messages'

/** A sentence as its runs in English, names set apart: the notes a person reads. */
const parts = (sentence: Said): WordingPart[] => sayParts('en', sentence.key, sentence.values)

/** MSG-11: each wording by its key (`check.*` in the message files) and values. */
export const saids = {
  /** MSG-2 (lab CH-1): a plan with walls and no rooms. */
  noRooms: (): Said => said('check.noRooms'),
  /** ARE-129: a plan of floor outlines and no rooms: massing. */
  noRoomsMassing: (): Said => said('check.noRooms.massing')
}

export const wordings = {
  noRooms: (): WordingPart[] => parts(saids.noRooms()),
  noRoomsMassing: (): WordingPart[] => parts(saids.noRoomsMassing())
}

/** The same wordings as report lines, in English. */
export const messages = {
  noRooms: (): string => english(saids.noRooms()),
  noRoomsMassing: (): string => english(saids.noRoomsMassing())
}
