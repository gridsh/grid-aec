/**
 * CMD-113: `grid_measure what=corridors` (and `what=narrow use=corridor`): each room used as a
 * corridor, its narrowest width from end to end against one figure, in one short answer. The
 * measuring is `what=access`'s (`corridorNarrowestOf`), so the two never disagree; this answer
 * leaves out the doors, the turning space and the ways in.
 */
import type { Vec2 } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry'
import type { FigureWish } from '../brief/brief'
import { corridorNarrowestOf, YOUR_FIGURE } from '../quantities/access'
import { roomCalledById, type Survey } from '../quantities/survey'
import { ToolRefusal, type Answer, type ArgSpecs } from './toolkit'

/** The argument `what=narrow` takes to list corridors instead of doors and rooms. */
export const CORRIDORS_ARGS: ArgSpecs = {
  use: { type: 'string', enum: ['corridor'], description: 'For narrow: corridor.', examples: ['corridor'] },
}

/** Whether this call is the corridors measure; refuses `use` on any other. */
export function corridorsAsked(what: string, args: Readonly<Record<string, unknown>>): boolean {
  if (what === 'corridors') return true
  if (args['use'] === undefined) return false
  if (what !== 'narrow') throw new ToolRefusal(`what=${what} does not take use: it is for what=narrow.`)
  return true
}

export interface CorridorLine {
  readonly room: string
  readonly name: string
  readonly floor: string
  readonly narrowest: number | null
  readonly at: Vec2 | null
  readonly widest: number
  /** The figure it is set against, or null. */
  readonly figure: number | null
  readonly short: boolean | null
}

export const CORRIDORS_RULE = 'Measured on the plan between wall faces, clear of fixtures and columns, to within a few centimetres; a number set against your own figure, never a finding about the plan.'

/** The figure for a corridor: the call's own, else the brief's, as the access answer scopes it by room. */
function figureFor(under: number | null, wishes: readonly FigureWish[], id: string, name: string): number | null {
  if (under !== null) return under
  const same = (n: string): boolean => n === id || n.trim().toLowerCase() === name.trim().toLowerCase()
  const wish = wishes.find((w) => w.figure === 'corridor_width' && (w.rooms.length === 0 || w.rooms.some(same)))
  return wish === undefined ? null : wish.value
}

export function corridorsAnswer(survey: Survey, under: number | null, wishes: readonly FigureWish[], L: (v: number) => string, brief: string | null): Answer {
  const corridors: CorridorLine[] = survey.rooms
    .filter((r) => r.facts.use === 'corridor' && r.polygon.length >= 3)
    .map((r) => {
      const found = corridorNarrowestOf(survey, r)
      const name = roomCalledById(survey, r.facts.id)
      const figure = figureFor(under, wishes, r.facts.id, name)
      const width = found.narrowest ?? found.widest
      return { room: r.facts.id, name, floor: r.facts.floor, ...found, figure, short: figure === null ? null : width + tolerance('joint') < figure }
    })
    .sort((a, b) => (a.narrowest ?? a.widest) - (b.narrowest ?? b.widest))
  const who = under !== null ? 'the figure you gave' : YOUR_FIGURE
  const lines = corridors.map((c) => {
    const width = c.narrowest === null ? `no two ends found, widest circle ${L(c.widest)}` : `${L(c.narrowest)} at (${c.at!.x.toFixed(2)}, ${c.at!.y.toFixed(2)})`
    const against = c.figure === null ? '' : `; ${c.short ? 'under' : 'at least'} ${who} of ${L(c.figure)}`
    return `${JSON.stringify(c.name)}: ${width}${against}.`
  })
  const given = corridors.some((c) => c.figure !== null)
  const head = corridors.length === 0
    ? 'No room is used as a corridor.'
    : `Corridors (${corridors.length}), narrowest first, each at its narrowest from end to end${given ? ` (${corridors.filter((c) => c.short === true).length} under)` : ', set against no figure: give under, or write corridor_width in the brief'}:`
  return {
    text: [head, ...lines, CORRIDORS_RULE].join('\n'),
    data: { what: 'corridors', answer: { under, brief, corridors }, rule: CORRIDORS_RULE },
  }
}
