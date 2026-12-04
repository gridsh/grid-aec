/**
 * CNT-77: the answer of grid_measure what=deck: each deck of the plan counted as drawn
 * (`deckTakeoff`): its board area and boards, its joists, its posts, each edge against the
 * building or open, the open edges for a fascia and a railing, and its steps. Items the checks
 * hold back are left out, as every count of the items does. Grid's own count, citing no document.
 *
 * Pure: a survey in, plain data out.
 */
import { deckTakeoff, indexPlan, validatePlan, type DeckEdge, type DeckTakeoff } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Survey } from './survey'
import { areaText, lengthText } from './units'

/** The rule every answer of the count states. */
export const DECK_RULE = english(said('deck.rule'))

export interface DeckAnswer {
  readonly lines: string[]
  readonly data: Record<string, unknown>
}

/** The most decks listed in the answer's text; the data holds them all. */
const DECKS_LISTED = 40

/** The plan's decks, counted, in the plan's order. */
export function planDecks(survey: Survey): DeckTakeoff[] {
  const plan = survey.plan
  const decks = (plan.items ?? []).filter((item) => item.kind === 'deck')
  if (decks.length === 0) return []
  const { broken } = validatePlan(plan, indexPlan(plan))
  return decks.filter((item) => !broken.has(item.id)).map((item) => deckTakeoff(item, plan))
}

/** Each deck's lines and figures. */
export function deckAnswer(survey: Survey, display: Display): DeckAnswer {
  const decks = planDecks(survey)
  if (decks.length === 0) return { lines: [english(said('deck.none'))], data: { decks: [] } }
  const L = (m: number): string => lengthText(m, display)
  const own = (stated: boolean): Said | string => (stated ? '' : said('deck.own'))
  const edgeSaid = (edge: DeckEdge): Said => {
    const values = { side: said(`deck.side.${edge.side}`), length: L(edge.length) }
    if (edge.against <= 0) return said('deck.edge.open', values)
    if (edge.open <= 0) return said('deck.edge.against', values)
    return said('deck.edge.part', { ...values, against: L(edge.against) })
  }
  const lines: string[] = []
  for (const deck of decks.slice(0, DECKS_LISTED)) {
    const { layout } = deck
    lines.push(english(said('deck.item', { item: name(deck.id), floor: name(deck.floor), width: L(layout.width), depth: L(layout.depth), height: L(layout.height) })))
    lines.push(english(said('deck.boards', { area: areaText(layout.area, display), rows: layout.boards.rows, board: L(layout.boards.width), run: L(layout.boards.run) })))
    lines.push(english(said('deck.joists', { count: layout.joists.at.length, spacing: L(layout.joists.spacing), own: own(layout.joists.stated), length: L(layout.depth), run: L(layout.joists.run) })))
    lines.push(english(said('deck.posts', { count: layout.posts.count, rows: layout.posts.rows.length, along: layout.posts.along.length, span: L(layout.posts.span), own: own(layout.posts.stated), size: L(layout.posts.size) })))
    lines.push(english(said('deck.edges', { edges: joined(deck.edges.map(edgeSaid), 'join.semicolon') })))
    const steps = layout.steps
    lines.push(english(steps === null || deck.railing === deck.fascia ? said('deck.open', { fascia: L(deck.fascia) }) : said('deck.open.steps', { fascia: L(deck.fascia), railing: L(deck.railing) })))
    if (steps === null) lines.push(english(said('deck.steps.none', { height: L(layout.height) })))
    else {
      const going = L(steps.going)
      const treads = steps.treads === 0 ? said('deck.treads.none') : steps.treads === 1 ? said('deck.treads.one', { going }) : said('deck.treads.many', { count: steps.treads, going })
      lines.push(english(said('deck.steps', { side: said(`deck.side.${steps.side}`), width: L(steps.width), own: own(steps.widthStated), risers: steps.risers, rise: L(steps.rise), treads, reach: L(steps.reach) })))
    }
  }
  return {
    lines,
    data: {
      decks: decks.map((deck) => ({
        id: deck.id,
        floor: deck.floor,
        width: deck.layout.width,
        depth: deck.layout.depth,
        height: deck.layout.height,
        area: deck.layout.area,
        boards: deck.layout.boards,
        joists: { count: deck.layout.joists.at.length, spacing: deck.layout.joists.spacing, stated: deck.layout.joists.stated, run: deck.layout.joists.run },
        posts: { count: deck.layout.posts.count, rows: deck.layout.posts.rows.length, perRow: deck.layout.posts.along.length, span: deck.layout.posts.span, stated: deck.layout.posts.stated, size: deck.layout.posts.size },
        edges: deck.edges,
        fascia: deck.fascia,
        railing: deck.railing,
        steps: deck.layout.steps,
      })),
    },
  }
}
