/**
 * SHT-60: the guards along open edges over a drop, stated or taken, and how a section and a
 * facade draw them.
 */
import { describe, expect, it } from 'vitest'
import { edit, exterior, room, twoFloorHouse, wall } from '../../test-support/plans'
import type { FloorPlan, Room, Wall } from '../plan'
import { planGuards } from '../guards'
import { planSection } from '../section'
import { planFacade } from '../facade'
import { parseFloorPlan } from '../../types/floorplan'

/** A 10 x 8 room on the ground floor; over it a void from x 0 to 6 and a gallery past it, open between. */
function galleryHouse(): FloorPlan {
  const walls: Wall[] = [
    exterior('g-s', [0, 0], [10, 0]),
    exterior('g-e', [10, 0], [10, 8]),
    exterior('g-n', [10, 8], [0, 8]),
    exterior('g-w', [0, 8], [0, 0]),
    exterior('f-s1', [0, 0], [6, 0], { floor: 'first' }),
    exterior('f-s2', [6, 0], [10, 0], { floor: 'first' }),
    exterior('f-e', [10, 0], [10, 8], { floor: 'first' }),
    exterior('f-n1', [10, 8], [6, 8], { floor: 'first' }),
    exterior('f-n2', [6, 8], [0, 8], { floor: 'first' }),
    exterior('f-w', [0, 8], [0, 0], { floor: 'first' }),
    wall('f-edge', [6, 0], [6, 8], { floor: 'first', virtual: true, thickness: 0 })
  ]
  const rooms: Room[] = [
    room('living', 'Living room', ['g-s', 'g-e', 'g-n', 'g-w']),
    { ...room('void', 'Void', ['f-s1', 'f-edge', 'f-n2', 'f-w'], 'first'), void: true },
    room('gallery', 'Gallery', ['f-s2', 'f-e', 'f-n1', 'f-edge'], 'first')
  ]
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1 }
    ],
    walls,
    rooms,
    openings: []
  }
}

/** A 10 x 8 house, and on the floor `on` a balcony 10 x 2 off its north side, its three far sides open. */
function balconyHouse(on: 'ground' | 'first', far: Partial<Wall> = {}): FloorPlan {
  const ground: Wall[] = [exterior('g-s', [0, 0], [10, 0]), exterior('g-e', [10, 0], [10, 8]), exterior('g-n', [10, 8], [0, 8]), exterior('g-w', [0, 8], [0, 0])]
  const first: Wall[] = [
    exterior('f-s', [0, 0], [10, 0], { floor: 'first' }),
    exterior('f-e', [10, 0], [10, 8], { floor: 'first' }),
    exterior('f-n', [10, 8], [0, 8], { floor: 'first' }),
    exterior('f-w', [0, 8], [0, 0], { floor: 'first' })
  ]
  const floor = on === 'first' ? { floor: 'first' } : {}
  const h = on === 'first' ? 'f' : 'g'
  const open = { virtual: true, thickness: 0, ...floor }
  const balcony: Wall[] = [wall('b-e', [10, 8], [10, 10], open), wall('b-n', [10, 10], [0, 10], { ...open, ...far }), wall('b-w', [0, 10], [0, 8], open)]
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      ...(on === 'first' ? [{ id: 'first', name: 'First floor', level: 1 }] : [])
    ],
    walls: [...ground, ...(on === 'first' ? first : []), ...balcony],
    rooms: [
      room('living', 'Living room', ['g-s', 'g-e', 'g-n', 'g-w']),
      ...(on === 'first' ? [room('bedroom', 'Bedroom', ['f-s', 'f-e', 'f-n', 'f-w'], 'first')] : []),
      { ...room('balcony', 'Balcony', [`${h}-n`, 'b-e', 'b-n', 'b-w'].reverse(), on === 'first' ? 'first' : undefined), outdoor: 'balcony' }
    ],
    openings: []
  }
}

/** The two-floor house with a straight stair from the hall up into the landing, arriving at its north end. */
const stairHouse = (): FloorPlan =>
  edit(twoFloorHouse(), (p) => {
    p.stairs = [{ id: 'st', from: 'ground', to: 'first', width: 0.9, run: [[2, 1], [2, 6]] }]
    p.openings = p.openings.filter((o) => o.id !== 'd_up')
  })

describe('guards along open edges (SHT-60)', () => {
  it('takes a rail along a gallery open to a void, on the gallery floor', () => {
    const guards = planGuards(galleryHouse())
    expect(guards.map(({ id, kind, stated, source, floor }) => ({ id, kind, stated, source, floor }))).toEqual([{ id: 'f-edge', kind: 'rail', stated: false, source: 'void', floor: 'first' }])
    expect(guards[0]!.height).toBe(1)
    expect(guards[0]!.level).toBeCloseTo(2.95, 6)
  })

  it('takes none along an open edge between two rooms', () => {
    const open = edit(galleryHouse(), (p) => {
      p.rooms = p.rooms.map((r) => (r.id === 'void' ? { ...r, void: undefined } : r))
    })
    expect(planGuards(open)).toEqual([])
  })

  it("takes rails along a balcony's open sides on an upper floor, and none on the ground", () => {
    expect(planGuards(parseFloorPlan(balconyHouse('first'))).map((g) => `${g.id}:${g.source}`).sort()).toEqual(['b-e:edge', 'b-n:edge', 'b-w:edge'])
    expect(planGuards(parseFloorPlan(balconyHouse('ground')))).toEqual([])
  })

  it('keeps a stated railing with its own height and kind', () => {
    const glass = parseFloorPlan(balconyHouse('first', { virtual: undefined, railing: true, guard: 'glass', height: 1.1, thickness: 0.05 }))
    const front = planGuards(glass).find((g) => g.id === 'b-n')!
    expect(front).toMatchObject({ kind: 'glass', stated: true, source: 'railing', height: 1.1, thickness: 0.05 })
    // A railing stating no kind is a rail; on the ground too.
    const plain = parseFloorPlan(balconyHouse('ground', { virtual: undefined, railing: true, height: 0.9, thickness: 0.05 }))
    expect(planGuards(plain).map(({ id, kind, stated }) => ({ id, kind, stated }))).toEqual([{ id: 'b-n', kind: 'rail', stated: true }])
  })

  it("takes rails round a stair's opening, but not over the edge it arrives at", () => {
    const guards = planGuards(stairHouse()).filter((g) => g.source === 'stair')
    expect(guards.length).toBe(3)
    for (const g of guards) {
      expect(g.floor).toBe('first')
      // None runs across the top of the flight, at y 6.
      expect(Math.abs(g.from.y - 6) < 0.01 && Math.abs(g.to.y - 6) < 0.01).toBe(false)
    }
  })
})

describe('guards in a section (SHT-60)', () => {
  it("cuts the gallery's guard at its edge and lists it as taken", () => {
    const section = planSection(galleryHouse(), { from: { x: -2, y: 4 }, to: { x: 12, y: 4 }, toward: 'left' })
    const cut = section.guards.filter((g) => g.cut)
    expect(cut.map(({ id, kind, stated }) => ({ id, kind, stated }))).toEqual([{ id: 'f-edge', kind: 'rail', stated: false }])
    expect((cut[0]!.from + cut[0]!.to) / 2).toBeCloseTo(8, 2)
    expect(cut[0]!.bottom).toBeCloseTo(2.95, 6)
    expect(cut[0]!.top).toBeCloseTo(3.95, 6)
    const note = section.assumed.find((a) => a.kind === 'guard')!
    expect(note.ids).toEqual(['f-edge'])
    expect(note.hatched).toBe(false)
    expect(note.words).toBe('A guard 1.00 m high is drawn along an open edge over a drop here: the plan states no railing there ("f-edge").')
  })

  it('draws a stated railing as its guard, not as a wall', () => {
    const glass = parseFloorPlan(balconyHouse('first', { virtual: undefined, railing: true, guard: 'glass', height: 1.1, thickness: 0.05 }))
    const section = planSection(glass, { from: { x: 5, y: -2 }, to: { x: 5, y: 12 }, toward: 'left' })
    expect(section.parts.some((p) => p.id === 'b-n')).toBe(false)
    const front = section.guards.find((g) => g.id === 'b-n' && g.cut)!
    expect(front).toMatchObject({ kind: 'glass', stated: true })
    expect(front.top - front.bottom).toBeCloseTo(1.1, 6)
    // The open sides beyond the cut are seen, facing the person looking.
    expect(section.guards.some((g) => g.id === 'b-w' && !g.cut)).toBe(true)
  })
})

describe('guards in a facade (SHT-60)', () => {
  it("shows a balcony's guards on the sides they face, and none on the others", () => {
    const plan = parseFloorPlan(balconyHouse('first', { virtual: undefined, railing: true, guard: 'solid', height: 1, thickness: 0.2 }))
    const north = planFacade(plan, 'north')
    expect(north.guards.map(({ id, kind, stated }) => ({ id, kind, stated }))).toEqual([{ id: 'b-n', kind: 'solid', stated: true }])
    expect(north.guards[0]!.u1 - north.guards[0]!.u0).toBeCloseTo(10, 6)
    expect(north.walls).not.toContain('b-n')
    expect(planFacade(plan, 'east').guards.map((g) => g.id)).toEqual(['b-e'])
    expect(planFacade(plan, 'south').guards).toEqual([])
  })
})
