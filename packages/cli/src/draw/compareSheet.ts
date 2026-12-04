/**
 * CMD-92: what grid_compare's side-by-side sheet says about the options: the rooms that moved,
 * the rooms that serve another use than in the first option, the rooms one option lacks, each
 * marked on its drawing and named in a caption under its column, and one line over the sheet
 * saying what is compared. The places are the core's (`comparePlans`' moved rooms, the surveys'
 * outlines); nothing is measured here.
 */
import { poleOfInaccessibility, pointInPolygon, type Vec2 } from '@ongrid/floorplan/geometry'
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import { ROOM_MARK_COLORS, type RoomMark } from '@ongrid/viewer/src/picture'
import type { Comparison } from '../quantities/compare'
import type { Survey } from '../quantities/survey'
import type { SheetEntry, SheetHeading } from './views'

/** A mark on the drawing of one floor. */
export type SheetMark = RoomMark & { readonly floor: string }

/** The height of the sheet's heading rows (what is compared, and the key), in pixels. */
export const HEADING_PX = 64

/** Room names a caption lists before it counts the rest. */
const NAMES_SHOWN = 4

type Kind = RoomMark['kind']
type SurveyRoom = Survey['rooms'][number]

function drawn(room: SurveyRoom): boolean {
  return room.polygon.length >= 3 && room.facts.zoneOf === undefined && room.facts.void !== true
}

function label(room: SurveyRoom): string {
  return room.facts.name === '' ? room.facts.id : room.facts.name
}

function markOf(room: SurveyRoom, kind: Kind, text: string): SheetMark {
  return { kind, floor: room.facts.floor, polygon: room.polygon, at: poleOfInaccessibility(room.polygon, undefined, room.holes).point, text }
}

/** The room of the first option that holds this point, on the same floor. */
function holding(base: Survey, floor: string, at: Vec2): SurveyRoom | undefined {
  return base.rooms.find((room) => drawn(room) && room.facts.floor === floor && pointInPolygon(at, room.polygon, room.holes))
}

/** Rooms and names of each option against the first, as marks and their captions. */
export function compareSheet(
  surveys: readonly Survey[],
  labels: readonly string[],
  comparisons: readonly Comparison[],
  entries: readonly SheetEntry[],
  language: Language = 'en'
): { readonly entries: SheetEntry[]; readonly heading: SheetHeading } {
  const text = (key: MessageKey, values: Record<string, string> = {}): string => say(language, key, values)
  const base = surveys[0]!
  const baseLabel = labels[0]!
  const marks: SheetMark[][] = surveys.map(() => [])
  const caption: string[][] = surveys.map(() => [])
  const list = (rooms: readonly string[]): string => {
    const names = [...new Set(rooms)]
    return names.length > NAMES_SHOWN ? `${names.slice(0, NAMES_SHOWN).join(', ')}, +${names.length - NAMES_SHOWN}` : names.join(', ')
  }
  const lacks: Map<string, string[]> = new Map()
  surveys.slice(1).forEach((survey, k) => {
    const i = k + 1
    // A plan mirrored, turned or moved stands elsewhere, so no room of it is held against a room of the first.
    const elsewhere = comparisons[k]!.likeness !== null && comparisons[k]!.likeness !== 'same'
    const baseNames = new Set(base.rooms.filter(drawn).map(label))
    const names = new Set(survey.rooms.filter(drawn).map(label))
    const movedNames = new Set(comparisons[k]!.roomsMoved.map((move) => move.name))
    const moved: string[] = []
    const another: string[] = []
    const missing: string[] = []
    if (!elsewhere) {
      for (const room of survey.rooms.filter(drawn)) {
        const at = poleOfInaccessibility(room.polygon, undefined, room.holes).point
        const was = holding(base, room.facts.floor, at)
        if (movedNames.has(label(room)) && baseNames.has(label(room))) {
          marks[i]!.push(markOf(room, 'moved', text('compare.sheet.mark.moved', { room: label(room) })))
          moved.push(label(room))
        } else if (was !== undefined && was.facts.use !== room.facts.use && label(was) !== label(room)) {
          marks[i]!.push(markOf(room, 'use', text('compare.sheet.mark.use', { room: label(room), was: label(was), base: baseLabel })))
          another.push(label(room))
        } else if (!baseNames.has(label(room))) {
          marks[i]!.push(markOf(room, 'missing', text('compare.sheet.mark.missing', { room: label(room), other: baseLabel })))
          missing.push(label(room))
        }
      }
      for (const room of base.rooms.filter(drawn)) {
        if (!names.has(label(room))) lacks.set(label(room), [...(lacks.get(label(room)) ?? []), labels[i]!])
      }
    }
    if (moved.length > 0) caption[i]!.push(text('compare.sheet.caption.moved', { rooms: list(moved) }))
    if (another.length > 0) caption[i]!.push(text('compare.sheet.caption.use', { base: baseLabel, rooms: list(another) }))
    if (missing.length > 0) caption[i]!.push(text('compare.sheet.caption.missing', { other: baseLabel, rooms: list(missing) }))
    if (caption[i]!.length === 0) caption[i]!.push(text('compare.sheet.caption.same', { base: baseLabel }))
  })
  // The first option: the rooms it has that another lacks, marked in it.
  const seen = new Set<string>()
  for (const room of base.rooms.filter(drawn)) {
    const others = lacks.get(label(room))
    if (others === undefined || seen.has(label(room))) continue
    seen.add(label(room))
    marks[0]!.push(markOf(room, 'missing', text('compare.sheet.mark.missing', { room: label(room), other: others.join(', ') })))
  }
  caption[0]!.push(text('compare.sheet.caption.base'))
  for (const [name, others] of lacks) caption[0]!.push(text('compare.sheet.caption.missing', { other: [...new Set(others)].join(', '), rooms: name }))
  const key = (kind: Kind, words: MessageKey): { text: string; colour: string } => ({ text: text(words), colour: ROOM_MARK_COLORS[kind].line })
  return {
    entries: entries.map((entry, i) => ({ ...entry, marks: marks[i]!, caption: caption[i]! })),
    heading: {
      title: text('compare.sheet.title', { base: baseLabel, others: labels.slice(1).join(', ') }),
      key: [key('moved', 'compare.sheet.key.moved'), key('use', 'compare.sheet.key.use'), key('missing', 'compare.sheet.key.missing')]
    }
  }
}

/** The font size a title takes to fit a column, at most 28 px. */
export function fitTitle(title: string, columnWidth: number): number {
  return Math.max(12, Math.min(28, Math.floor(columnWidth / Math.max(1, title.length * 0.6))))
}

/** A caption line broken to the words that fit a column at 16 px. */
export function captionLines(line: string, columnWidth: number): string[] {
  const perLine = Math.max(12, Math.floor(columnWidth / (16 * 0.56)))
  const out: string[] = []
  let current = ''
  for (const word of line.split(' ')) {
    if (current !== '' && current.length + 1 + word.length > perLine) {
      out.push(current)
      current = word
    } else current = current === '' ? word : `${current} ${word}`
  }
  if (current !== '') out.push(current)
  return out
}
