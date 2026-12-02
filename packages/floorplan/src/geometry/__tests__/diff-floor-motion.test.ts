/**
 * CMD-116: a floor turned or moved whole is one change. Found when a tower written again at
 * another twist was answered with every floor plate's area "as it was" and every wall's turn,
 * a hundred lines in which the one change was lost.
 *
 * The tower is written rooms first, two flats on a typical floor repeated nine times, each
 * floor turned once more than the one below.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../../rooms/compile'
import { stampFor } from '../../rooms/stamp'
import { compareBuildings, floorMotions, floorMotionLines } from '../diff'
import { english } from '../../messages/say'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  const plan = parseFloorPlan(result.plan)
  return { ...plan, written: stampFor(plan) }
}

const tower = (repeat: string, typical = 'room east "East flat" living 12 x 16 at 0,0'): FloorPlan =>
  written(`plan "Tower"
walls outside 0.3 inside 0.1 height 2.8
floor f00 "Typical floor" level 0 elevation 0 slab 0.2
${typical}
room west "West flat" living 12 x 16 east of east
door d1 between east and west, centred, 0.9 wide
window w1 in east south, centred, 1.8 wide
${repeat}
`)

/** The same plan without its record of being written rooms first: compared wall by wall. */
function wallsOnly(plan: FloorPlan): FloorPlan {
  const rest = { ...plan }
  delete rest.written
  return rest
}

/** A plan with one floor's walls, and its outline, turned about a point. */
function turnFloor(plan: FloorPlan, floor: string, degrees: number, about: readonly [number, number], move: readonly [number, number] = [0, 0]): FloorPlan {
  const a = (degrees * Math.PI) / 180
  const p = (q: readonly [number, number]): [number, number] => {
    const x = q[0] - about[0]
    const y = q[1] - about[1]
    return [Math.cos(a) * x - Math.sin(a) * y + about[0] + move[0], Math.sin(a) * x + Math.cos(a) * y + about[1] + move[1]]
  }
  return {
    ...plan,
    walls: plan.walls.map((w) => ((w.floor ?? 'ground') === floor ? { ...w, start: p(w.start), end: p(w.end) } : w)),
    floors: plan.floors?.map((f) => (f.id === floor && f.outline !== undefined ? { ...f, outline: f.outline.map(p) } : f))
  }
}

describe('a tower written again at another twist (lab: every plate as it was, every wall turned)', () => {
  const before = tower('repeat floors 9 from f00 with openings turn 3 rise 3')
  const after = tower('repeat floors 9 from f00 with openings turn 4 rise 3')
  const compared = compareBuildings(before, after)

  it('says the turned floors in one line, how far each turned and that no area changed', () => {
    expect(compared.changes.map((c) => c.text)).toEqual(['Floors "f01" to "f09" turned 1° to 9° counter-clockwise, 1° more each floor up, areas unchanged'])
    expect(compared.changes[0]!.entities).toEqual(['f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'f07', 'f08', 'f09'].map((id) => ({ type: 'floor', id })))
  })

  it('keeps each floor\'s turn as data', () => {
    expect(compared.floorMotions.map((m) => m.floor)).toEqual(['f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'f07', 'f08', 'f09'])
    compared.floorMotions.forEach((m, i) => {
      expect(m.degrees).toBeCloseTo(i + 1, 2)
      expect(Math.hypot(m.by[0], m.by[1])).toBeLessThan(0.01)
    })
  })

  it('says each room went with its floor, and the verdict lists none of them', () => {
    const turned = compared.rooms.filter((r) => r.withFloor !== undefined)
    expect(turned).toHaveLength(18)
    expect(turned.every((r) => r.status === 'moved' && r.by === null)).toBe(true)
    expect(turned.find((r) => r.withFloor === 'f03')?.text).toBe('"East flat" turned with floor "f03", as it was (192.00 m²)')
    expect(compared.verdict).toBe('1 change, room by room: Floors "f01" to "f09" turned 1° to 9° counter-clockwise, 1° more each floor up, areas unchanged; 2 rooms as they were.')
    expect(compared.verdict).not.toContain('192.00 m² → 192.00 m²')
    expect(compared.movedWith).toEqual([])
  })

  it('is the same in a plan compared wall by wall', () => {
    const plain = compareBuildings(wallsOnly(before), wallsOnly(after))
    expect(plain.changes.map((c) => c.text)).toEqual(['Floors "f01" to "f09" turned 1° to 9° counter-clockwise, 1° more each floor up, areas unchanged'])
  })

  it('says one turn once when every floor turned the same', () => {
    const base = tower('repeat floors 3 from f00 with openings rise 3')
    let turned = base
    for (const floor of ['f01', 'f02', 'f03']) turned = turnFloor(turned, floor, -5, [12, 8])
    expect(compareBuildings(base, turned).changes.map((c) => c.text)).toEqual(['Floors "f01" to "f03" turned 5° clockwise, areas unchanged'])
  })

  it('says a turned floor that moved too, and one moved alone', () => {
    const base = tower('repeat floors 2 from f00 with openings rise 3')
    const turned = turnFloor(base, 'f02', 10, [12, 8], [3, 0])
    expect(compareBuildings(base, turned).changes.map((c) => c.text)).toEqual(['Floor "f02" turned 10° counter-clockwise and moved 3.00 m east, areas unchanged'])
    const moved = turnFloor(base, 'f02', 0, [0, 0], [0, -2])
    expect(compareBuildings(base, moved).changes.map((c) => c.text)).toEqual(['Floor "f02" moved 2.00 m south, areas unchanged'])
  })

  it('compares part by part a floor that changed anything of its own besides', () => {
    const wider = tower('repeat floors 9 from f00 with openings turn 4 rise 3', 'room east "East flat" living 13 x 16 at 0,0')
    const c = compareBuildings(before, wider)
    expect(c.floorMotions).toEqual([])
    expect(c.changes.some((l) => l.text.includes('→'))).toBe(true)
  })
})

describe('the floors, by themselves', () => {
  it('finds no motion where nothing moved', () => {
    const plan = tower('repeat floors 2 from f00 with openings turn 3 rise 3')
    expect(compareBuildings(plan, plan).floorMotions).toEqual([])
  })

  it('splits floors turned the other way into lines of their own', () => {
    const base = tower('repeat floors 3 from f00 with openings rise 3')
    const turned = turnFloor(turnFloor(turnFloor(base, 'f01', 2, [12, 8]), 'f02', 2, [12, 8]), 'f03', -2, [12, 8])
    const c = compareBuildings(base, turned)
    const lines = floorMotionLines(floorMotions(c.aligned, turned, c.diff), turned).map((g) => english(g.said))
    expect(lines).toEqual(['Floors "f01" to "f02" turned 2° counter-clockwise, areas unchanged', 'Floor "f03" turned 2° clockwise, areas unchanged'])
  })
})
