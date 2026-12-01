/**
 * SHT-44: a section through a terrace house over a basement dig, its side walls party walls, cut
 * across both neighbours: each neighbour a mass from its base to its height with a stated footing
 * dashed under it, the underpinning under a party wall as a part of its own, and each party wall
 * drawn as shared. An elevation of a side that is wholly party wall says so.
 */
import { describe, expect, it } from 'vitest'
import { exterior, flat, room } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { planSection, type SectionLine } from '../section'
import { facadePartyWalls, sectionContextLines } from '../sectionContext'
import { planFacade } from '../facade'
import { facadeLeftOut } from '../facadeLeftOut'

/** The flat as a terrace house, 10 × 8, its east and west walls party walls, a neighbour each side. */
function terrace(): FloorPlan {
  const house = flat()
  const party = new Set(['w1', 'w2', 'e1', 'e2'])
  return {
    ...house,
    site: { ground: 0 },
    walls: house.walls.map((w) => (party.has(w.id) ? { ...w, kind: 'separating' as const, beyond: 'neighbour' as const } : w)),
    context: [
      { id: 'no-10', name: 'No. 10', points: [[-6, 0], [0, 0], [0, 8], [-6, 8]], height: 9, base: 2.5, footing: 3.2 },
      { id: 'no-14', name: 'No. 14', points: [[10, 0], [16, 0], [16, 8], [10, 8]], height: 7 },
      { id: 'shed', points: [[-6, 20], [-2, 20], [-2, 24], [-6, 24]] },
    ],
  }
}

/** Along y = 2 from x −8 to x 18, looking north: x across is the plan's x + 8. */
const ACROSS: SectionLine = { from: { x: -8, y: 2 }, to: { x: 18, y: 2 }, toward: 'left' }

describe('a section across a terrace and both its neighbours', () => {
  const section = planSection(terrace(), ACROSS)
  const context = section.context!

  it('cuts each neighbour the line crosses as a mass, from its base to its height', () => {
    expect(context.neighbours.map((n) => [n.id, n.from, n.to, n.bottom, n.top])).toEqual([
      ['no-10', 2, 8, -2.5, 9],
      ['no-14', 18, 24, 0, 7],
    ])
  })

  it('draws a stated footing under its base, down to its depth below the ground', () => {
    const west = context.neighbours.find((n) => n.id === 'no-10')!
    expect(west.footing?.level).toBe(-3.2)
    expect(Math.min(...west.footing!.ring.map((p) => p.y))).toBe(-3.2)
    expect(Math.max(...west.footing!.ring.map((p) => p.y))).toBe(-2.5)
    expect(context.neighbours.find((n) => n.id === 'no-14')!.footing).toBeNull()
  })

  it('takes them into the bounds, footing and all', () => {
    expect(section.bounds.min.y).toBeLessThanOrEqual(-3.2)
    expect(section.bounds.min.x).toBeLessThanOrEqual(2)
    expect(section.bounds.max.x).toBeGreaterThanOrEqual(24)
    expect(section.bounds.max.y).toBeGreaterThanOrEqual(9)
  })

  it('draws each party wall it cuts as shared, a line up the middle of its cut', () => {
    const lines = context.shared.map((s) => [s.wall, s.x] as const).sort((a, b) => a[1] - b[1])
    expect(lines).toEqual([['w1', 8], ['e1', 18]])
    for (const s of context.shared) expect(s.top).toBeGreaterThan(s.bottom)
  })

  it('says what it cut, what it did not and what it drew below the ground', () => {
    const words = context.notes.map((n) => n.words)
    expect(words).toContain('"No. 10" is cut where the line crosses it, from −2.500 up to +9.000.')
    expect(words).toContain('The footing of "No. 10" is 3.20 m below the ground, as the plan states: drawn dashed down to −3.200.')
    expect(words).toContain('"No. 14" states no footing: nothing of it is drawn below ±0.000.')
    expect(words.some((w) => w.startsWith('2 party walls are cut'))).toBe(true)
    // The shed is off the line: not a word about it.
    expect(context.notes.some((n) => n.ids.includes('shed'))).toBe(false)
    expect(sectionContextLines(section)[0]).toBe('Round the building and under it, as the plan states:')
  })

  it('lists a neighbour with no height and does not cut it', () => {
    const plan = terrace()
    const low: FloorPlan = { ...plan, context: plan.context!.map((c) => (c.id === 'no-14' ? { id: c.id, points: c.points } : c)) }
    const cut = planSection(low, ACROSS).context!
    expect(cut.neighbours.map((n) => n.id)).toEqual(['no-10'])
    expect(cut.notes.map((n) => n.words)).toContain('"no-14" states no height: it is not cut, only listed here.')
  })

  it('draws no footing no deeper than the base, and says so', () => {
    const plan = terrace()
    const shallow: FloorPlan = { ...plan, context: plan.context!.map((c) => (c.id === 'no-10' ? { ...c, footing: 2 } : c)) }
    const cut = planSection(shallow, ACROSS).context!
    expect(cut.neighbours.find((n) => n.id === 'no-10')!.footing).toBeNull()
    expect(cut.notes.map((n) => n.words)).toContain('The footing of "No. 10", 2.00 m below the ground, is no deeper than its base: no footing is drawn.')
  })

  it('stands a neighbour on an upper floor at that floor', () => {
    const plan = terrace()
    const up: FloorPlan = {
      ...plan,
      floors: [{ id: 'ground', name: 'Ground floor', level: 0 }, { id: 'first', name: 'First floor', level: 3 }],
      walls: [...plan.walls, exterior('f-s', [0, 0], [10, 0], { floor: 'first' }), exterior('f-e', [10, 0], [10, 8], { floor: 'first' }), exterior('f-n', [10, 8], [0, 8], { floor: 'first' }), exterior('f-w', [0, 8], [0, 0], { floor: 'first' })],
      rooms: [...plan.rooms, room('study', 'Study', ['f-s', 'f-e', 'f-n', 'f-w'], 'first')],
      context: [{ id: 'deck', points: [[10, 0], [16, 0], [16, 8], [10, 8]], height: 1, floor: 'first' }],
    }
    const section = planSection(up, ACROSS)
    const first = section.levels.find((l) => l.floor === 'first')!.level
    expect(first).toBeGreaterThan(2)
    const deck = section.context!.neighbours[0]!
    expect([deck.bottom, deck.top]).toEqual([first, first + 1])
  })
})

describe('underpinning under a party wall', () => {
  it('is a part of its own, as wide as the wall, from its foot down by its depth', () => {
    const plan = terrace()
    const dug: FloorPlan = { ...plan, walls: plan.walls.map((w) => (w.id === 'w1' ? { ...w, underpinning: 3 } : w)) }
    const section = planSection(dug, ACROSS)
    const [under] = section.context!.underpinning
    const wall = section.parts.find((p) => p.kind === 'wall' && p.id === 'w1')!
    const xs = wall.rings.flat().map((p) => p.x)
    expect(under).toMatchObject({ wall: 'w1', top: 0, bottom: -3 })
    expect(Math.min(...under!.ring.map((p) => p.x))).toBe(Math.min(...xs))
    expect(Math.max(...under!.ring.map((p) => p.x))).toBe(Math.max(...xs))
    // Never joined into the wall's cut: the cut stops at the wall's foot.
    expect(Math.min(...section.cut.flatMap((p) => p.outline.map((q) => q.y)))).toBeGreaterThan(-3)
    expect(section.context!.notes.map((n) => n.words)).toContain('The wall "w1" is underpinned 3.00 m below its foot, down to −3.000: drawn as a part of its own under it.')
    expect(section.bounds.min.y).toBeLessThanOrEqual(-3)
  })
})

describe('a plan with no neighbour, no party wall and no underpinning', () => {
  it('gives a section no context', () => {
    const section = planSection(flat(), ACROSS)
    expect(section.context).toBeUndefined()
    expect(sectionContextLines(section)).toEqual([])
  })
})

describe('an elevation of a side that is party wall', () => {
  it('says so when every wall it shows is one', () => {
    const plan = terrace()
    const east = planFacade(plan, 'east')
    const party = facadePartyWalls(plan, east)!
    expect(party.whole).toBe(true)
    expect(party.walls).toEqual(['e1', 'e2'])
    expect(facadeLeftOut(plan, east).find((e) => e.kind === 'party-wall')?.words).toBe('Every wall on this side is a party wall ("e1" and "e2"): the side is shared with what lies beyond it, so no face of it is seen from outside.')
  })

  it('names the party walls among others, and says nothing of a side with none', () => {
    const plan = terrace()
    const one: FloorPlan = { ...plan, walls: plan.walls.map((w) => (w.id === 'e2' ? { ...w, kind: 'exterior' as const, beyond: undefined } : w)) }
    const party = facadePartyWalls(one, planFacade(one, 'east'))!
    expect(party.whole).toBe(false)
    expect(party.words).toBe('Some walls on this side are party walls ("e1"): they are shared with what lies beyond them and not seen from outside.')
    expect(facadePartyWalls(plan, planFacade(plan, 'south'))).toBeNull()
  })
})
