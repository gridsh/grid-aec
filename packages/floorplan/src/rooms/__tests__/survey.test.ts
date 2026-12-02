/**
 * WRT-115: a room placed from its survey: the sides read round it, its diagonals and angles,
 * fitted, the room drawn where they put it, and the answer saying where they fail to close.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { parseFloorPlan } from '../../types/floorplan'
import { indexPlan } from '../../geometry/plan'
import { roomOutline } from '../../geometry/room'
import { tapedLengths } from '../../geometry/taped'
import { readRoomsText } from '../read'

type Result = ReturnType<typeof compileRoomsText>

const WALLS = 'walls outside 0.3 inside 0.1 height 2.5'

function written(lines: readonly string[]): Result {
  const result = compileRoomsText([WALLS, ...lines].join('\n'))
  expect(result.problems).toEqual([])
  return result
}

/** The room's inside corners, rounded to the millimetre. */
function corners(result: Result, id: string): Array<[number, number]> {
  const plan = parseFloorPlan(result.plan!)
  const room = plan.rooms.find((r) => r.id === id)!
  return roomOutline(room, indexPlan(plan)).polygon.map((v) => [Math.round(v.x * 1000) / 1000 + 0, Math.round(v.y * 1000) / 1000 + 0])
}

const has = (pts: ReadonlyArray<readonly [number, number]>, p: readonly [number, number]): boolean => pts.some((q) => Math.abs(q[0] - p[0]) < 1e-3 && Math.abs(q[1] - p[1]) < 1e-3)

describe('a survey block', () => {
  it('places a rectangle from its sides and a diagonal at its point', () => {
    const result = written(['survey kitchen "Kitchen" kitchen at 2,1', '  sides 4 3 4 3', '  A-C 5', 'end'])
    const pts = corners(result, 'kitchen')
    for (const p of [[2, 1], [6, 1], [6, 4], [2, 4]] as const) expect(has(pts, p)).toBe(true)
    const said = result.guesses.join('\n')
    expect(said).toContain("survey 'kitchen': 4 corners placed from 5 readings, 0 more than place them")
    expect(said).toContain('no reading is spare')
  })

  it('turns it by its heading and letters it clockwise when asked', () => {
    const turned = written(['survey kitchen "Kitchen" kitchen at 0,0 heading 90', '  sides 4 3 4 3', '  A-C 5', 'end'])
    for (const p of [[0, 0], [0, 4], [-3, 4], [-3, 0]] as const) expect(has(corners(turned, 'kitchen'), p)).toBe(true)
    const mirrored = written(['survey kitchen "Kitchen" kitchen at 0,0 clockwise', '  sides 4 3 4 3', '  A-C 5', 'end'])
    for (const p of [[0, 0], [4, 0], [4, -3], [0, -3]] as const) expect(has(corners(mirrored, 'kitchen'), p)).toBe(true)
  })

  it('draws a room off square as its readings make it', () => {
    // A quadrilateral with corners 0,0 5,0 5.4,3.8 -0.2,3.5: its sides and one diagonal.
    const pts: Array<[number, number]> = [[0, 0], [5, 0], [5.4, 3.8], [-0.2, 3.5]]
    const d = (a: number, b: number): string => Math.hypot(pts[b]![0] - pts[a]![0], pts[b]![1] - pts[a]![1]).toFixed(4)
    const result = written(['survey bed "Bedroom" bedroom at 0,0', `  sides ${d(0, 1)} ${d(1, 2)} ${d(2, 3)} ${d(3, 0)}`, `  A-C ${d(0, 2)}`, 'end'])
    const drawn = corners(result, 'bed')
    for (const p of pts) expect(has(drawn, p)).toBe(true)
  })

  it('says a reading that fails to close with both figures, and warns', () => {
    const result = written(['survey kitchen "Kitchen" kitchen at 0,0', '  sides 4 3 4 3', '  A-C 5', '  B-D 5.05', 'end'])
    const warned = result.warnings.filter((w) => w.code === 'rooms/survey').map((w) => w.message).join('\n')
    expect(warned).toContain("survey 'kitchen': B-D read 5.050 m, fits")
    expect(warned).toContain('The readings fail to close there')
    expect(result.guesses.join('\n')).toContain('1 more than place them')
  })

  it('walks round a room read by every side and angle, and adds up its angles', () => {
    const result = written(['survey hall "Hall" corridor at 0,0', '  sides 4.2 3.1 4.21 3.09', '  angle A 90', '  angle B 90.5', '  angle C 89.6', '  angle D 90.2', 'end'])
    const said = result.guesses.join('\n')
    expect(said).toMatch(/walked round by its sides and angles from corner A ends 0\.0\d\d m from where it started/)
    expect(said).toContain("angles add up to 360.3 degrees, 0.3 off the 360 of a closed room with 4 corners")
    expect(said).toContain("readings close within what a taped reading agrees within")
  })

  it('refuses too few readings with how many more, and takes square corners when asked', () => {
    const few = compileRoomsText([WALLS, 'survey study "Study" study at 0,0', '  sides 3 3 3 3', 'end'].join('\n'))
    expect(few.plan).toBeNull()
    expect(few.problems[0]!.code).toBe('rooms/survey')
    expect(few.problems[0]!.message).toContain('which 5 readings place, and it gives 4. Add 1 more')
    const square = written(['survey study "Study" study at 0,0 square', '  sides 3 3 3 3', 'end'])
    for (const p of [[0, 0], [3, 0], [3, 3], [0, 3]] as const) expect(has(corners(square, 'study'), p)).toBe(true)
    expect(square.guesses.join('\n')).toContain('with 4 corners taken as square (A, B, C, D)')
  })

  it('refuses a corner past the room, a side with no length and a block with no end', () => {
    const past = compileRoomsText([WALLS, 'survey s "S" study at 0,0', '  sides 3 3 3 3', '  A-E 4', 'end'].join('\n'))
    expect(past.problems[0]!.message).toContain("has 4 corners by its sides, A to D; 'E' is not one of them")
    const side = compileRoomsText([WALLS, 'survey s "S" study at 0,0', '  A-B 3', '  B-C 3', '  C-D 3', '  A-C 4.24', '  B-D 4.24', 'end'].join('\n'))
    expect(side.problems[0]!.message).toContain('reads no length for its side D-A')
    const open = compileRoomsText([WALLS, 'survey s "S" study at 0,0', '  sides 3 3 3 3'].join('\n'))
    expect(open.problems[0]!.message).toContain("survey 's' has no closing 'end' line")
  })

  it('keeps the readings as taped lengths, which the check sets against the drawing', () => {
    const result = written(['survey kitchen "Kitchen" kitchen at 0,0 height 2.6', '  sides 4 3 4 3', '  A-C 5', '  angle B 90', 'end', 'room hall "Hall" corridor 1.2 x 3 east of kitchen'])
    const plan = parseFloorPlan(result.plan!)
    expect(plan.taped!.map((t) => t.id)).toEqual(['kitchen-ab', 'kitchen-bc', 'kitchen-cd', 'kitchen-da', 'kitchen-ac', 'kitchen-angle-b'])
    const rows = tapedLengths(plan)
    expect(rows).toHaveLength(6)
    expect(rows.every((r) => r.state === 'agrees')).toBe(true)
    // The room line's own words after the survey's are the room's.
    expect(plan.rooms.find((r) => r.id === 'kitchen')!.height).toBe(2.6)
    // Read back, the room is the shape its fit drew and its readings the taped lines they are.
    const back = readRoomsText(plan).text
    expect(back).toContain('room kitchen "Kitchen" kitchen 4 x 3 at 0,0 height 2.6')
    expect(back).toContain('taped kitchen west/south to east/north 5 id kitchen-ac')
    expect(back).toContain('taped kitchen angle se 90 id kitchen-angle-b')
  })

  it('is refused inside a unit', () => {
    const result = compileRoomsText([WALLS, 'unit flat', 'survey s "S" study at 0,0', 'sides 3 3 3 3', 'end', 'end', 'place flat as A at 0,0'].join('\n'))
    expect(result.plan).toBeNull()
  })
})
