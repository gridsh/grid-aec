/**
 * WRT-112: a unit repeated along a line or a curve (`repeat <unit> <n> along line|curve ...`), and
 * cut to an outline (`cut to ...`): cabins along a corridor where a hull tapers, each keeping its
 * rooms, doors, window and flat, its area listed, its outside wall's face on the outline.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { roomsAnswer } from '../answer'
import { chordAlong, cutRoom, cutSide, insetRing, pathLength, pointOnPath, tracePath } from '../repeatAlong'
import { planFlats } from '../../geometry/flats'
import { indexPlan } from '../../geometry/plan'
import { roomPolygon } from '../../geometry/room'
import type { FloorPlan } from '../../types/floorplan'

const CABIN = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'unit cabin flat "Cabin" "Cabin {n}"',
  '  room bath "Bath {n}" bathroom 1.4 x 1.6 at 0,0',
  '  room lobby "Lobby {n}" corridor 1.5 x 1.6 east of bath',
  '  room sleep "Cabin {n}" bedroom 3 x 3.5 north of bath align west',
  '  door d-in in lobby south, centred, 0.8 wide',
  '  door d-bath between lobby and bath, centred, 0.7 wide',
  '  door d-sleep between lobby and sleep, centred, 0.8 wide',
  '  window w in sleep north, centred, 1.2 wide',
  'end',
]
/** The cabin's inside area: bath, lobby and the cabin itself. */
const CABIN_AREA = 1.4 * 1.6 + 1.5 * 1.6 + 3 * 3.5

const write = (...lines: string[]): ReturnType<typeof compileRoomsText> => compileRoomsText([...CABIN, ...lines].join('\n'))
function written(...lines: string[]): { result: ReturnType<typeof compileRoomsText>; plan: FloorPlan } {
  const result = write(...lines)
  expect(result.problems.map((p) => `${p.code}: ${p.message}`)).toEqual([])
  return { result, plan: result.plan! as unknown as FloorPlan }
}
const refused = (...lines: string[]): { code: string; message: string } => {
  const result = write(...lines)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}
const poly = (plan: FloorPlan, id: string): Array<[number, number]> => {
  const room = plan.rooms.find((r) => r.id === id)
  expect(room, id).toBeDefined()
  return roomPolygon(room!, indexPlan(plan)).map((p) => [p.x, p.y])
}
const between = (result: ReturnType<typeof compileRoomsText>, a: string, b: string): number | null =>
  result.walls.find((w) => w.rooms.includes(a) && w.rooms.includes(b))?.thickness ?? null

describe('the path a unit is repeated along', () => {
  it('runs a line through its two points and a curve smooth through every point', () => {
    const line = tracePath('line', [[0, 0], [10, 0]])
    expect(pathLength(line)).toBeCloseTo(10, 9)
    expect(pointOnPath(line, 4).at).toEqual([4, 0])
    const curve = tracePath('curve', [[0, 0], [10, 2], [20, 0]])
    expect(curve[0]).toEqual([0, 0])
    expect(curve[curve.length - 1]).toEqual([20, 0])
    expect(curve.some((p) => Math.abs(p[0] - 10) < 1e-9 && Math.abs(p[1] - 2) < 1e-9)).toBe(true)
    expect(pathLength(curve)).toBeGreaterThan(20)
    // On a line, the point a chord on is as far along it as the chord is long.
    expect(chordAlong(line, 2, 3.1)).toBeCloseTo(5.1, 9)
    expect(chordAlong(line, 8, 3.1)).toBeNull()
  })

  it('moves an outline in, and cuts a room to it', () => {
    const ring = insetRing([[0, 0], [10, 0], [10, 10], [0, 10]], 0.3)!
    expect(ring).toEqual([[0.3, 0.3], [9.7, 0.3], [9.7, 9.7], [0.3, 9.7]])
    expect(insetRing([[0, 0], [10, 10], [10, 0], [0, 10]], 0.3)).toBeNull()
    expect(insetRing([[0, 0], [0.5, 0], [0.5, 5], [0, 5]], 0.3)).toBeNull()
    expect(cutRoom([[1, 1], [2, 1], [2, 2], [1, 2]], ring)).toEqual({ kind: 'whole' })
    expect(cutRoom([[20, 1], [22, 1], [22, 2], [20, 2]], ring)).toEqual({ kind: 'away' })
    const cut = cutRoom([[9, 1], [11, 1], [11, 2], [9, 2]], ring)
    expect(cut.kind).toBe('cut')
    // The east side cut shorter keeps its word; a side cut away goes to the side the cut made facing its way.
    expect(cutSide([[9, 1], [11, 1], [11, 2], [9, 2]], (cut as { poly: Array<[number, number]> }).poly, 'east')).toBe('east')
  })
})

describe('a unit repeated along a line or a curve', () => {
  it('places cabins along a straight corridor, sharing walls, each a flat with its rooms, doors and window', () => {
    const { result, plan } = written('repeat cabin 4 along line 0,0 20,0 as 1')
    for (const k of [1, 2, 3, 4]) {
      const xs = poly(plan, `sleep-${k}`).map((p) => p[0])
      expect(Math.min(...xs)).toBeCloseTo(3.1 * (k - 1), 6)
    }
    expect(between(result, 'sleep-1', 'sleep-2')).toBeCloseTo(0.1, 9)
    expect(planFlats(plan)).toHaveLength(4)
    expect(plan.openings.map((o) => o.id)).toEqual(expect.arrayContaining(['d-in-1', 'w-4', 'd-sleep-3']))
    expect(result.repeats).toHaveLength(1)
    const placements = result.repeats![0]!.placements
    expect(placements.map((p) => p.label)).toEqual(['1', '2', '3', '4'])
    for (const p of placements) {
      expect(p.flat).toBe(true)
      expect(p.cut).toBe(false)
      expect(p.area).toBeCloseTo(CABIN_AREA, 2)
    }
    const answer = roomsAnswer(result).join('\n')
    expect(answer).toContain("Repeated along a line (line 11), floor 'ground': 4 placements of unit 'cabin'")
    expect(answer).toContain("'3' (a flat): 3 rooms, 15.14 m², whole.")
  })

  it('turns the cabins with a line that does not run east-west, still sharing walls', () => {
    const { plan, result } = written('repeat cabin 3 along line 0,0 10,10 as 1')
    expect(between(result, 'sleep-1', 'sleep-2')).toBeCloseTo(0.1, 6)
    // The cabin's south side runs along the line, at 45 degrees.
    const bath = poly(plan, 'bath-1')
    const south = bath.slice().sort((a, b) => a[1] - a[0] - (b[1] - b[0]))
    expect(Math.abs(south[0]![1] - south[0]![0])).toBeLessThan(1e-3)
    expect(result.guesses.join('\n')).toContain("3 units 'cabin', '1' to '3', placed along the line from (0.00, 0.00), 3.10 m apart")
  })

  it('places cabins round a curve, each turned with it, each in its own walls', () => {
    const { plan, result } = written('repeat cabin 4 along curve 0,0 10,2 20,0 as 1')
    // How far a cabin is turned: the way its 3 m sides (south and north) run, east-ish.
    const turnOf = (id: string): number => {
      const p = poly(plan, id)
      const side = p.map((a, i) => [a, p[(i + 1) % p.length]!] as const).find(([a, b]) => Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 3) < 1e-3)!
      const [dx, dy] = [side[1][0] - side[0][0], side[1][1] - side[0][1]]
      return Math.atan2(dx < 0 ? -dy : dy, Math.abs(dx))
    }
    expect(turnOf('sleep-1')).toBeGreaterThan(0.05)
    expect(turnOf('sleep-4')).toBeLessThan(-0.05)
    expect(between(result, 'sleep-1', 'sleep-2')).toBeNull()
    expect(result.repeats![0]!.placements.every((p) => Math.abs(p.area - CABIN_AREA) < 0.01)).toBe(true)
  })

  it('cuts the cabins where a hull tapers, each outside wall\'s face on the hull, each keeping its window and flat', () => {
    // The hull runs from (-1, 7) to (20, 4.5): the cabins east of about x = 11.6 are too deep for it.
    const { result, plan } = written('repeat cabin 6 along line 0,0 20,0 as 1 cut to -1,-2 20,-2 20,4.5 -1,7')
    const placements = result.repeats![0]!.placements
    expect(placements.map((p) => p.cut)).toEqual([false, false, false, true, true, true])
    expect(placements[5]!.area).toBeLessThan(CABIN_AREA - 1)
    expect(placements[0]!.area).toBeCloseTo(CABIN_AREA, 2)
    // The cut side stands the outside wall (0.3 m) in from the hull.
    const hull = { a: [-1, 7], b: [20, 4.5] }
    const L = Math.hypot(hull.b[0]! - hull.a[0]!, hull.b[1]! - hull.a[1]!)
    const from = (p: [number, number]): number => ((hull.b[0]! - hull.a[0]!) * (hull.a[1]! - p[1]) - (hull.a[0]! - p[0]) * (hull.b[1]! - hull.a[1]!)) / L
    const cutCorners = poly(plan, 'sleep-6').filter((p) => p[1] > 4)
    expect(cutCorners.length).toBe(2)
    for (const p of cutCorners) expect(Math.abs(from(p))).toBeCloseTo(0.3, 3)
    // The window on the cabin's north side, cut away, stands on the side the cut made.
    expect(plan.openings.find((o) => o.id === 'w-6')).toBeDefined()
    expect(planFlats(plan)).toHaveLength(6)
    expect(result.guesses.join('\n')).toContain('3 of 6 placements cut (4, 5, 6)')
    expect(roomsAnswer(result).join('\n')).toMatch(/'6' \(a flat\): 3 rooms, [\d.]+ m², cut to the outline\./)
  })

  it('refuses a path too short, a room cut away, a side with an opening cut away, and a line with three points', () => {
    expect(refused('repeat cabin 7 along line 0,0 20,0 as 1').message).toContain("7 units 'cabin' along the line need 21.60 m of it, and it is 20.00 m long")
    expect(refused('repeat cabin 3 along line 0,0 20,0 as 1 cut to -1,-2 5,-2 5,8 -1,8').message).toContain("leaves nothing of room 'bath-3' of '3'")
    // A cut steeper than half a right angle across the cabin's whole north side, where its window is.
    const gone = refused('repeat cabin 1 along line 0,0 20,0 as 1 cut to -5,-5 5.2354,-5 -2.2646,10 -5,10')
    expect(gone.code).toBe('rooms/no-side')
    expect(gone.message).toContain("cuts away the north side of room 'sleep-1' of '1', where 'w-1' stands")
    expect(refused('repeat cabin 2 along line 0,0 10,0 20,0 as 1').code).toBe('rooms/syntax')
    expect(refused('repeat cabin 2 along line 0,0 20,0 as 1 cut to 0,0 1,1 1,0 0,1').message).toContain("is no ring Grid can cut to")
  })

  it('says when no placement reaches the outline', () => {
    const { result } = written('repeat cabin 2 along line 0,0 20,0 as 1 cut to -1,-2 21,-2 21,10 -1,10')
    expect(result.repeats![0]!.placements.every((p) => !p.cut)).toBe(true)
    expect(result.guesses.join('\n')).toContain('no placement reaches the outline')
  })
})
