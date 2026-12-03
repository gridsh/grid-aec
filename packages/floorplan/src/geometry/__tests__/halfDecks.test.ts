/**
 * LVL-42: split half-decks, drawn as half floors, each half set against the same half below: its
 * stair rooms and lift shafts line up with those under it, and a core that rises `through` floors
 * stands on the halves it serves, never floating beside the other half.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { compileRoomsText } from '../../rooms'
import { validatePlan } from '../validate'
import { checkPlanSanity } from '../rules'
import { floorJoins } from '../floorJoins'
import { wallFloorIds } from '../through'
import { floorsUnder, standsOverFloor } from '../halves'
import { stairRoomHouse } from '../../test-support/plans'

/** The halves of each level: west on the ground, east a half level (1.45 m) up, 2.9 m floor to floor. */
const LEVELS = [0, 1, 2] as const

/**
 * A car park of split half-decks in rooms text: a west deck and an east deck on each level, the
 * east 1.45 m up, each half with a stair and a lift at its outer side. The floors of each half are
 * written together, so each core rises `through` its own half.
 */
function carParkText(): string {
  const half = (side: 'w' | 'e'): string[] =>
    LEVELS.flatMap((n) => {
      const id = `l${n}${side}`
      const lines = [
        `floor ${id} "Level ${n} ${side === 'w' ? 'west' : 'east'}" level ${side === 'w' ? n : n + 0.5} elevation ${(2.9 * n + (side === 'w' ? 0 : 1.45)).toFixed(2)} height 2.6`,
        `room deck${n}${side} "Deck ${n}${side}" parking 23.85 x 32.2 at ${side === 'w' ? '0' : '24.15'},0`
      ]
      if (n === 0) {
        lines.push(
          side === 'w'
            ? 'room stairw "Stair W" stair 3.0 x 6.0 west of deck0w align south through l2w'
            : 'room staire "Stair E" stair 3.0 x 6.0 east of deck0e align south through l2e',
          side === 'w' ? 'room liftw "Lift W" lift 3.0 x 2.5 north of stairw through l2w' : 'room lifte "Lift E" lift 3.0 x 2.5 north of staire through l2e'
        )
        if (side === 'w') lines.push('door entry in deck0w south, 8.0 from west, 6.0 wide, garage')
      }
      lines.push(`opening o-${id} between deck${n}${side} and stair${side}, 1.0 from south, 1.5 wide`)
      lines.push(`door d-${id} between deck${n}${side} and lift${side}, centred, 1.1 wide, sliding`)
      return lines
    })
  return ['building parking', 'walls outside 0.3 inside 0.2 height 2.6', ...half('w'), ...half('e')].join('\n')
}

function carPark(): FloorPlan {
  const result = compileRoomsText(carParkText())
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

describe('stair rooms and lift shafts of split half-decks (LVL-42)', () => {
  it('sets each half against the same half below, skipping the other half', () => {
    const plan = carPark()
    expect(floorsUnder(plan, 'l0w')).toEqual([])
    expect(floorsUnder(plan, 'l0e')).toEqual([])
    expect(floorsUnder(plan, 'l1w')).toEqual(['l0w'])
    expect(floorsUnder(plan, 'l1e')).toEqual(['l0e'])
    expect(floorsUnder(plan, 'l2e')).toEqual(['l1e'])
    expect(standsOverFloor(plan, 'l2w', 'l0w')).toBe(true)
    expect(standsOverFloor(plan, 'l2e', 'l0w')).toBe(false)
  })

  it('names no core out of line, and joins each deck to the deck under it', () => {
    const plan = carPark()
    const joins = floorJoins(plan)
    expect(joins.outOfLine).toEqual([])
    const pairs = joins.joins.map((j) => `${j.kind} ${j.lower.floor}>${j.upper.floor}`)
    expect(pairs).toEqual(
      expect.arrayContaining(['stair-room l0w>l1w', 'stair-room l1w>l2w', 'stair-room l0e>l1e', 'stair-room l1e>l2e', 'lift l0w>l1w', 'lift l0e>l1e'])
    )
    expect(pairs.some((p) => /l\dw>l\de|l\de>l\dw/.test(p))).toBe(false)
    const report = checkPlanSanity(plan)
    expect(report.findings.map((f) => f.code).filter((c) => c.endsWith('_out_of_line'))).toEqual([])
    // The west decks reach the ground down their own stair; the east decks start a half level up.
    expect(report.notChecked.map((n) => n.floor).filter((f) => f.endsWith('w'))).toEqual([])
  })

  it('says the split level once, and no floor out of line', () => {
    const codes = validatePlan(carPark()).issues.map((i) => i.code)
    expect(codes.filter((c) => c === 'floor/split-level')).toHaveLength(1)
    expect(codes.filter((c) => c === 'floor/out-of-line' || c === 'floor/set-back')).toEqual([])
  })

  it('still names a shaft moved off the one under it on the same half', () => {
    const plan = carPark()
    // The east lift's own walls on level 1 moved 10 m north, off the shaft under it and over it.
    const moved = parseFloorPlan({
      ...plan,
      walls: plan.walls.map((w) => (w.floor === 'l1e' && w.id.includes('lifte') ? { ...w, start: [w.start[0], w.start[1] + 10], end: [w.end[0], w.end[1] + 10] } : w))
    })
    const out = floorJoins(moved).outOfLine.map((o) => `${o.kind} ${o.lower.map((r) => r.floor).join(',')}>${o.upper.map((r) => r.floor).join(',')}`)
    expect(out).toEqual(['lift l0e>l1e', 'lift l1e>l2e'])
  })

  it('reads a house with a stair room on each floor as before', () => {
    expect(floorJoins(stairRoomHouse()).outOfLine).toEqual([])
    expect(floorJoins(stairRoomHouse({ shifted: true })).outOfLine.map((o) => [o.lower[0]!.floor, o.upper[0]!.floor])).toEqual([
      ['ground', 'first'],
      ['first', 'second']
    ])
  })
})

/** A deck drawn as one room in a box of four 0.3 m walls, from (x0, y0) to (x1, y1) on their centre lines. */
function boxWalls(id: string, floor: string, [x0, y0, x1, y1]: readonly [number, number, number, number], through?: string) {
  const wall = (side: string, start: number[], end: number[]) => ({
    id: `${id}-${side}`,
    start,
    end,
    thickness: 0.3,
    kind: 'exterior',
    height: 2.6,
    floor,
    ...(through === undefined ? {} : { through })
  })
  return [wall('s', [x0, y0], [x1, y0]), wall('e', [x1, y0], [x1, y1]), wall('n', [x1, y1], [x0, y1]), wall('w', [x0, y1], [x0, y0])]
}

/**
 * The car park as a plan file: a west and an east deck on each level, the east 1.45 m up, and a
 * shaft of four walls at the west deck's side rising `through` the top west deck, with a column
 * beside it rising as far.
 */
function throughCarPark(): FloorPlan {
  const floors = LEVELS.flatMap((n) => [
    { id: `l${n}w`, name: `Level ${n} west`, level: n, elevation: 2.9 * n, height: 2.6 },
    { id: `l${n}e`, name: `Level ${n} east`, level: n + 0.5, elevation: 2.9 * n + 1.45, height: 2.6 }
  ])
  const decks = floors.map((f) => ({ id: f.id, box: f.id.endsWith('w') ? ([0, 0, 24, 32.5] as const) : ([24, 0, 48, 32.5] as const) }))
  return parseFloorPlan({
    building: 'parking',
    floors,
    walls: [...decks.flatMap((d) => boxWalls(d.id, d.id, d.box)), ...boxWalls('shaft', 'l0w', [-3.3, 0, -0.3, 6], 'l2w')],
    rooms: decks.map((d) => ({ id: `${d.id}-deck`, name: `Deck ${d.id}`, floor: d.id, use: 'parking', boundary: ['s', 'e', 'n', 'w'].map((s) => `${d.id}-${s}`) })),
    openings: [{ id: 'entry', wall: 'l0w-s', type: 'door', offset: 8, width: 6, height: 2.1 }],
    columns: [{ id: 'c1', shape: 'square', at: [-1.8, 8], width: 0.4, floor: 'l0w', through: 'l2w' }]
  })
}

describe('a core that rises through split half-decks (LVL-42)', () => {
  it('stands on the halves it serves, not the other half beside them', () => {
    const plan = throughCarPark()
    const shaft = plan.walls.find((w) => w.id === 'shaft-s')!
    expect(wallFloorIds(plan, shaft)).toEqual(['l0w', 'l1w', 'l2w'])
    expect(wallFloorIds(plan, plan.columns![0]!)).toEqual(['l0w', 'l1w', 'l2w'])
  })

  it('leaves the east decks clear of it: one split level, no floor out of line', () => {
    const codes = validatePlan(throughCarPark()).issues.map((i) => i.code)
    expect(codes.filter((c) => c === 'floor/split-level')).toHaveLength(1)
    expect(codes.filter((c) => c === 'floor/out-of-line' || c === 'floor/set-back' || c === 'floor/walls-past-floor')).toEqual([])
  })

  it('still stands a wall through every floor of a plain stack', () => {
    const floors = [0, 1, 2].map((n) => ({ id: `f${n}`, name: `Floor ${n}`, level: n }))
    const plan = parseFloorPlan({
      floors,
      walls: [...floors.flatMap((f) => boxWalls(f.id, f.id, [0, 0, 10, 8])), ...boxWalls('core', 'f0', [2, 2, 4, 4], 'f2')],
      rooms: floors.map((f) => ({ id: `${f.id}-r`, name: 'Room', floor: f.id, use: 'living', boundary: ['s', 'e', 'n', 'w'].map((s) => `${f.id}-${s}`) })),
      openings: [{ id: 'door', wall: 'f0-s', type: 'door', offset: 5, width: 0.9, height: 2.1 }]
    })
    expect(wallFloorIds(plan, plan.walls.find((w) => w.id === 'core-s')!)).toEqual(['f0', 'f1', 'f2'])
  })
})
