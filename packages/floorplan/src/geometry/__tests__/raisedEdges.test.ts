import { describe, expect, it } from 'vitest'
import { groundReach, groundReachIssues } from '../raisedEdges'
import { cabinWithLanding, edit, lakesideCabin, loftOverLiving, raisedCabin, upperDoor } from '../../test-support/plans'
import type { FloorPlan } from '../plan'

/**
 * SHT-95: a door whose floor stands more than a step over the ground has a way down drawn in
 * front of it; an edge open to a drop has a guard; a raised deck has a way down of its own.
 */

const codes = (plan: FloorPlan): string[] => groundReachIssues(plan).map((i) => i.code)

describe('a door above the ground with nothing in front of it', () => {
  it('names the cabin door 0.45 m over flat ground, to the south, at the door', () => {
    const found = groundReach(raisedCabin())
    expect(found.doors).toHaveLength(1)
    const [door] = found.doors
    expect(door).toMatchObject({ opening: 'front', room: 'cabin', wall: 's2', faces: 'south' })
    expect(door!.height).toBeCloseTo(0.45, 6)
    expect(door!.at.x).toBeCloseTo(3, 6)
    expect(door!.at.y).toBeCloseTo(0, 6)
    const [issue] = groundReachIssues(raisedCabin())
    expect(issue!.message).toBe('Door "front" opens 0.45 m above the ground outside it, to the south, with no steps, ramp, deck or landing drawn in front of it.')
    expect(found.edges).toEqual([])
    expect(found.decks).toEqual([])
  })

  it('puts the ring a drawing draws round the finding within 0.5 m of the door\'s centre', () => {
    // The door: wall s2 from (2, 0) to (4, 0), offset 0.55, 0.9 wide: its centre at (3.00, 0.00).
    const plan = raisedCabin()
    const door = plan.openings.find((o) => o.id === 'front')!
    const centre = { x: 2 + door.offset + door.width / 2, y: 0 }
    const ring = groundReach(plan).doors[0]!.at
    expect(Math.hypot(ring.x - centre.x, ring.y - centre.y)).toBeLessThanOrEqual(0.5)
  })

  it('names nothing with three steps drawn in front of the door, from its floor down to the ground', () => {
    const plan = edit(raisedCabin(), (copy) => {
      copy.site = { ...copy.site, things: [{ id: 'st', kind: 'steps', points: [[3, -0.1], [3, -0.94]], width: 1, levels: [0, -0.45], risers: 3 }] }
    })
    expect(codes(plan)).toEqual([])
  })

  it('names nothing with a small deck at the door with its steps on its front', () => {
    const plan = edit(raisedCabin(), (copy) => {
      copy.items = [{ id: 'step-deck', kind: 'deck', at: [3, -0.7], size: [1.6, 1.2], height: 0.45, deck: { steps: { side: 'front' } } }]
    })
    expect(codes(plan)).toEqual([])
  })

  it('names nothing on a 0.15 m plinth: one step', () => {
    expect(codes(raisedCabin(0.15))).toEqual([])
  })

  it('names the steps drawn 2 m along the wall, not in front of the door', () => {
    const plan = edit(raisedCabin(), (copy) => {
      copy.site = { ...copy.site, things: [{ id: 'st', kind: 'steps', points: [[5, -0.1], [5, -0.94]], width: 1, levels: [0, -0.45] }] }
    })
    expect(codes(plan)).toEqual(['opening/door-no-steps'])
  })

  it('reads the ground the door states it opens onto before the site\'s', () => {
    const plan = edit(raisedCabin(0.1), (copy) => {
      copy.openings[0] = { ...copy.openings[0]!, ontoGround: -0.6 }
    })
    expect(groundReach(plan).doors[0]!.height).toBeCloseTo(0.6, 6)
  })

  it('leaves a door on a floor 3.00 m above the ground to opening/door-out-above-ground', () => {
    expect(groundReach(upperDoor(false)).doors).toEqual([])
  })
})

describe('a landing in front of the door, guarded on its three sides, with no steps', () => {
  it('names the landing, 0.40 m up, as reached only from inside, and not the door', () => {
    const found = groundReach(cabinWithLanding())
    expect(found.doors).toEqual([])
    expect(found.edges).toEqual([])
    expect(found.decks).toHaveLength(1)
    expect(found.decks[0]).toMatchObject({ kind: 'room', id: 'landing' })
    expect(found.decks[0]!.height).toBeCloseTo(0.4, 6)
    expect(groundReachIssues(cabinWithLanding()).map((i) => i.message)).toEqual([
      'Terrace "landing" stands 0.40 m above the ground, walled or guarded on every side, with no steps, ramp or door down from it: it is reached only from inside.'
    ])
  })

  it('names nothing with the site\'s steps down from the landing\'s far side', () => {
    const plan = edit(cabinWithLanding(), (copy) => {
      copy.site = { ...copy.site, things: [{ id: 'st', kind: 'steps', points: [[3, -1.55], [3, -2.4]], width: 1, levels: [-0.05, -0.45] }] }
    })
    expect(codes(plan)).toEqual([])
  })

  it('names nothing with a gate in the landing\'s front railing', () => {
    const plan = edit(cabinWithLanding(), (copy) => {
      copy.openings.push({ id: 'gate', wall: 'l2', type: 'opening', offset: 0.5, width: 1, sill: 0, height: 1 })
    })
    expect(codes(plan)).toEqual([])
  })
})

describe('a lakeside deck 0.42 m up along the long side, its steps only at its far end', () => {
  it('names nothing: the deck is in front of the door and has its own way down, about 10 m away', () => {
    expect(groundReach(lakesideCabin())).toEqual({ doors: [], edges: [], decks: [] })
  })

  it('names the deck as reached only from inside when railings close its three open sides and it has no steps', () => {
    const plan = edit(lakesideCabin(), (copy) => {
      copy.items = [{ ...copy.items![0]!, deck: {} }]
      const rail = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.05, height: 1, kind: 'exterior' as const, railing: true })
      copy.walls.push(rail('r1', [0, -0.1], [0, -2.6]), rail('r2', [0, -2.6], [12, -2.6]), rail('r3', [12, -2.6], [12, -0.1]))
    })
    const found = groundReach(plan)
    expect(found.decks.map((d) => [d.kind, d.id])).toEqual([['item', 'deck']])
    expect(found.decks[0]!.height).toBeCloseTo(0.42, 6)
    expect(found.doors).toEqual([])
  })
})

describe('an open edge over a drop', () => {
  it('names the loft\'s edge to the double-height living room: the 3.0 m line open between the walls\' faces, a drop of 2.66 m', () => {
    const found = groundReach(loftOverLiving())
    expect(found.edges).toHaveLength(1)
    const [edge] = found.edges
    expect(edge).toMatchObject({ floor: 'loft', kind: 'room', id: 'loft', wall: 'edge' })
    // 3.0 m less half of each 0.2 m outside wall it runs between: 2.80 m open.
    expect(edge!.length).toBeCloseTo(2.8, 6)
    expect(edge!.drop).toBeCloseTo(2.66, 6)
    expect([edge!.from.x, edge!.from.y, edge!.to.x, edge!.to.y].map((v) => Number(v.toFixed(6)))).toEqual([3, 0.1, 3, 2.9])
    expect(groundReachIssues(loftOverLiving())[0]!.message).toBe(
      'The edge of room "loft" from (3.00, 0.10) to (3.00, 2.90), 2.80 m long, is open over a drop of 2.66 m, with no wall, railing or glass along it.'
    )
  })

  it('names nothing with a railing as the loft\'s edge', () => {
    expect(codes(loftOverLiving(true))).toEqual([])
  })

  it('names nothing with a railing drawn along the open edge', () => {
    const plan = edit(loftOverLiving(), (copy) => {
      copy.walls.push({ id: 'rail', start: [3, 0], end: [3, 3], thickness: 0.05, height: 1, kind: 'interior', railing: true, floor: 'loft' })
    })
    expect(groundReach(plan).edges).toEqual([])
  })

  it('names what a railing along half the edge leaves open: from 1.55 (the railing\'s end and 0.05 m) to 2.90', () => {
    const plan = edit(loftOverLiving(), (copy) => {
      copy.walls.push({ id: 'rail', start: [3, 0], end: [3, 1.5], thickness: 0.05, height: 1, kind: 'interior', railing: true, floor: 'loft' })
    })
    const edges = groundReach(plan).edges
    expect(edges).toHaveLength(1)
    expect(edges[0]!.from.y).toBeCloseTo(1.55, 6)
    expect(edges[0]!.length).toBeCloseTo(1.35, 6)
  })

  it('names nothing on a balcony at +3.00 m with a guard on its three open sides', () => {
    expect(groundReach(upperDoor(true))).toEqual({ doors: [], edges: [], decks: [] })
  })

  it('names the balcony\'s open front, 1.95 m between its side railings, over a drop of 3.00 m, when its front railing is a dividing line', () => {
    const plan = edit(upperDoor(true), (copy) => {
      copy.walls = copy.walls.map((w) => (w.id === 'b2' ? { ...w, railing: undefined, virtual: true, thickness: 0 } : w))
    })
    const edges = groundReach(plan).edges
    expect(edges.map((e) => [e.id, e.wall])).toEqual([['balcony', 'b2']])
    // 2.0 m less half of each 0.05 m side railing.
    expect(edges[0]!.length).toBeCloseTo(1.95, 6)
    expect(edges[0]!.drop).toBeCloseTo(3, 6)
  })
})
