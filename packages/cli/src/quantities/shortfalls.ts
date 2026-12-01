/**
 * ARE-123: one list of what the drawing falls short of in the person's own brief: each shortfall
 * with its part, floor, what was measured, the target, how far short and where on the drawing.
 *
 * The list is a reader over the brief's lines (`briefLines`, BRF-1): every missed line a wish of
 * the brief gave is one shortfall, measured as that line measured it, so the brief, the access
 * measure (`access.ts`) and `grid check` never give two verdicts on one door or corridor, and a
 * figure the brief learns to measure shows up here with no change. A door is measured by ARE-27's
 * one clear-width rule (`doorWidth.ts`), which the brief's lines use.
 *
 * The target and the measured figure are read from the line's own `asked` and `drawn`; a line
 * with no single figure (an inside size "3 x 4", rooms that must touch) is listed in its own words.
 *
 * Pure: a plan and a brief in, shortfalls out.
 */
import { openingPoint, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { FIGURES, type Brief } from '../brief/brief'
import { briefLines, BRIEF_RULE, MET_IS_NOT_ALLOWED, type BriefLine } from '../brief/lines'
import { corridorNarrowestOf } from './access'
import { DOOR_MEASURE_NAMES } from './doorWidth'
import { measureRoom } from './measure'
import { roomCalled, surveyPlan, type Survey } from './survey'
import { smallMetres } from './units'

/** How a target is asked: at least, at most, about, exactly, or between two figures. */
export type ShortfallLimit = 'least' | 'most' | 'about' | 'exactly' | 'range'

/** Where a part is placed on the drawing: a door's middle, a corridor's narrowest point, a room's widest circle. */
export type ShortfallPlace = 'middle' | 'narrowest' | 'circle'

export interface ShortfallPart {
  readonly kind: 'room' | 'opening'
  readonly id: string
  /** The room's name, or the opening's kind and id with the rooms it joins. */
  readonly name: string
  readonly floor: string | null
  readonly floorName: string | null
  readonly at: Vec2 | null
  readonly place: ShortfallPlace | null
}

export interface Shortfall {
  /** The wish the brief line is about: a figure's name, `room`, `rooms`, `footprint` or `touch`. */
  readonly wish: string
  /** The wish's place in the brief, as `grid_write_brief` updates it. */
  readonly where: string | null
  readonly level: BriefLine['level']
  readonly source: BriefLine['source']
  readonly quote: string | null
  /** What was measured, in a few words: "clear width", "corridor width", "area". */
  readonly what: string
  readonly parts: readonly ShortfallPart[]
  /** The floor every part is on; null when they are on more than one, or none. */
  readonly floor: string | null
  /** The figure measured and the target, in the line's unit; null when the line gives no single figure. */
  readonly measured: number | null
  readonly target: number | null
  readonly limit: ShortfallLimit | null
  /** How far the measured figure is past the target, always 0 or more; null without both. */
  readonly shortBy: number | null
  /** True when the measured figure is under the target; false when over it (a step, a most). */
  readonly under: boolean | null
  readonly asked: string | null
  readonly drawn: string | null
  readonly unit: string | null
  /** The brief line's own words. */
  readonly text: string
}

const NUMBER = '(-?\\d+(?:\\.\\d+)?)'
const single = (text: string | null): number | null => {
  if (text === null) return null
  const m = new RegExp(`^${NUMBER}$`).exec(text.trim())
  return m === null ? null : Number(m[1])
}

/** The target a line's `asked` states, and how. */
function targetOf(asked: string | null, measured: number | null, counted: boolean): { target: number; limit: ShortfallLimit } | null {
  if (asked === null) return null
  const text = asked.trim()
  for (const [word, limit] of [['at least', 'least'], ['at most', 'most'], ['exactly', 'exactly']] as const) {
    const m = new RegExp(`^${word} ${NUMBER}$`).exec(text)
    if (m !== null) return { target: Number(m[1]), limit }
  }
  const range = new RegExp(`^${NUMBER} to ${NUMBER}$`).exec(text)
  if (range !== null) {
    const [low, high] = [Number(range[1]), Number(range[2])]
    return { target: measured !== null && measured > high ? high : low, limit: 'range' }
  }
  const value = single(text)
  return value === null ? null : { target: value, limit: counted ? 'exactly' : 'about' }
}

const q = (text: string): string => JSON.stringify(text)

function floorNameOf(survey: Survey, floor: string): string {
  return survey.facts.floors.find((f) => f.id === floor)?.name ?? floor
}

function partOf(survey: Survey, part: BriefLine['parts'][number], wish: string): ShortfallPart {
  if (part.kind === 'opening') {
    const facts = survey.facts.openings.get(part.id)
    const opening = survey.plan.openings.find((o) => o.id === part.id)
    const between = (facts?.sides ?? []).map((s) => (typeof s === 'object' ? q(roomCalled(survey.byId.get(s.room)?.facts ?? { id: s.room, name: s.room })) : s))
    const name = say('en', between.length === 2 ? 'shortfall.part.opening' : 'shortfall.part.openingAlone', { type: facts?.type ?? 'door', id: q(part.id), from: between[0] ?? '', to: between[1] ?? '' })
    let at: Vec2 | null = null
    try {
      at = opening === undefined ? null : openingPoint(survey.plan, opening)
    } catch {
      at = null
    }
    const floor = facts?.floor ?? null
    return { kind: 'opening', id: part.id, name, floor, floorName: floor === null ? null : floorNameOf(survey, floor), at, place: at === null ? null : 'middle' }
  }
  const room = survey.byId.get(part.id)
  if (room === undefined) {
    const named = survey.plan.rooms.find((r) => r.id === part.id)
    return { kind: 'room', id: part.id, name: q(named === undefined ? part.id : roomCalled(named)), floor: null, floorName: null, at: null, place: null }
  }
  const floor = room.facts.floor
  const base = { kind: 'room' as const, id: part.id, name: q(roomCalled(room.facts)), floor, floorName: floorNameOf(survey, floor) }
  if (room.polygon.length < 3) return { ...base, at: null, place: null }
  if (wish === 'corridor_width') {
    const found = corridorNarrowestOf(survey, room)
    if (found.at !== null) return { ...base, at: found.at, place: 'narrowest' }
  }
  return { ...base, at: measureRoom(room).circleAt, place: 'circle' }
}

/** What a line measured, in a few words. */
function whatOf(line: BriefLine, brief: Brief): string {
  if (line.wish === 'door_width') return DOOR_MEASURE_NAMES[brief.figures.find((f) => f.figure === 'door_width')?.door ?? 'clear']
  if (line.wish in FIGURES) return FIGURES[line.wish as keyof typeof FIGURES].what
  if (line.unit === 'm²') return say('en', 'shortfall.what.area')
  if (line.unit === 'rooms') return say('en', 'shortfall.what.rooms')
  if (line.unit === 'm') return say('en', 'shortfall.what.size')
  return line.unit ?? line.wish
}

/** Every shortfall of the plan against the brief: each missed line a wish of the brief gave, in the brief's order. */
export function planShortfalls(plan: FloorPlan, brief: Brief, options: { readonly survey?: Survey } = {}): Shortfall[] {
  const lines = briefLines(plan, brief).filter((l) => l.state === 'missed' && l.where !== null)
  if (lines.length === 0) return []
  const survey = options.survey ?? surveyPlan(plan)
  return lines.map((line) => {
    const parts = line.parts.map((p) => partOf(survey, p, line.wish))
    const floors = [...new Set(parts.map((p) => p.floorName).filter((f): f is string => f !== null))]
    const measured = single(line.drawn)
    const target = targetOf(line.asked, measured, line.unit === 'rooms' || line.wish === 'rooms')
    const shortBy = measured === null || target === null ? null : Math.abs(measured - target.target)
    return {
      wish: line.wish,
      where: line.where,
      level: line.level,
      source: line.source,
      quote: line.quote,
      what: whatOf(line, brief),
      parts,
      floor: floors.length === 1 ? floors[0]! : null,
      measured,
      target: target?.target ?? null,
      limit: target?.limit ?? null,
      shortBy: shortBy === null ? null : Number(shortBy.toFixed(6)),
      under: measured === null || target === null ? null : measured < target.target,
      asked: line.asked,
      drawn: line.drawn,
      unit: line.unit,
      text: line.text,
    }
  })
}

/** The shortfalls of the person's figures alone (door widths, corridors, steps…), as the access measure reads them. */
export function figureShortfalls(plan: FloorPlan, figures: Brief['figures'], survey?: Survey): Shortfall[] {
  if (figures.length === 0) return []
  const brief: Brief = { version: '1', rooms: [], footprint: null, touch: [], figures, open: [] }
  return planShortfalls(plan, brief, survey === undefined ? {} : { survey })
}

/** Whether the list holds `part` short of the figure named. */
export function isShort(list: readonly Shortfall[], figure: string, part: string): boolean {
  return list.some((s) => s.wish === figure && s.parts.some((p) => p.id === part))
}

/** The parts of one shortfall in words: at most three, then how many more. */
function partsSaid(parts: readonly ShortfallPart[]): string {
  const shown = parts.slice(0, 3).map((p) => p.name).join(', ')
  return parts.length > 3 ? `${shown}${say('en', 'shortfall.parts.more', { count: parts.length - 3 })}` : shown
}

const n2 = (value: number): string => smallMetres(value)

/** One shortfall in a line. */
export function shortfallText(s: Shortfall): string {
  const head = `${partsSaid(s.parts)}${s.floor === null ? '' : say('en', 'shortfall.floor', { floor: q(s.floor) })}`
  if (s.measured === null || s.target === null || s.shortBy === null) return say('en', head === '' ? 'shortfall.wordsAlone' : 'shortfall.words', { part: head, text: s.text })
  const unit = s.unit === null || s.unit === '' ? '' : ` ${s.unit}`
  const one = s.parts.length === 1 ? s.parts[0]! : null
  const place = one === null || one.at === null || one.place === null ? '' : say('en', `shortfall.place.${one.place}`, { x: one.at.x.toFixed(2), y: one.at.y.toFixed(2) })
  return say('en', s.under === true ? 'shortfall.line.under' : 'shortfall.line.over', {
    part: head === '' ? say('en', 'shortfall.part.plan') : head,
    what: s.what,
    drawn: `${s.drawn ?? n2(s.measured)}${unit}`,
    asked: `${s.asked ?? n2(s.target)}${unit}`,
    by: `${n2(s.shortBy)}${unit}`,
    place,
  })
}

/** The most shortfalls the text lists; the data holds every one. */
export const SHORTFALL_LINES_MAX = 40

/** The list as text: a heading, a line each, and what a line met says. `file` is the brief's, or null when there is none. */
export function shortfallsText(list: readonly Shortfall[], file: string | null): string[] {
  if (file === null) return [say('en', 'shortfall.noBrief')]
  if (list.length === 0) return [say('en', 'shortfall.none', { file: q(file) }), MET_IS_NOT_ALLOWED]
  const out = [say('en', 'shortfall.heading', { count: list.length, file: q(file), rule: BRIEF_RULE })]
  out.push(...list.slice(0, SHORTFALL_LINES_MAX).map((s) => `  ${shortfallText(s)}`))
  if (list.length > SHORTFALL_LINES_MAX) out.push(`  ${say('en', 'shortfall.more', { count: list.length - SHORTFALL_LINES_MAX })}`)
  out.push(MET_IS_NOT_ALLOWED)
  return out
}
