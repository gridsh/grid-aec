/**
 * WRT-124: an item placed against a wall or in a corner sits on the wall's inside face, with a gap
 * when one is given, and keeps the clear floor in front of it or says how much room it is short of.
 * Every figure below is worked out by hand from the room's inside faces, not read off the answer.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../../geometry/validate'
import { compileRoomsText } from '../compile'
import { itemOfWords } from '../items'
import { readRoomsText } from '../read'

const compile = (...lines: string[]): { plan: FloorPlan; warnings: readonly { code: string; message: string }[]; guesses: readonly string[]; problems: readonly { message: string }[] } => {
  const result = compileRoomsText(lines.join('\n'))
  return { plan: result.problems.length > 0 ? ({} as FloorPlan) : parseFloorPlan(result.plan), warnings: result.warnings, guesses: result.guesses, problems: result.problems }
}
const itemOf = (plan: FloorPlan, id: string) => plan.items!.find((i) => i.id === id)!
const intoWall = (plan: FloorPlan) => validatePlan(plan).issues.filter((i) => i.code === 'item/into-wall')

describe('an item against a wall sits on its inside face (WRT-124)', () => {
  it('puts a 0.38 x 0.70 WC against the north side with its back at y = 3.00 and its middle at y = 2.65', () => {
    // A 3 x 3 m room: its inside faces run from 0,0 to 3,3.
    const { plan, problems } = compile('walls outside 0.3 inside 0.1 height 2.6', 'room w "WC" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w against north')
    expect(problems).toEqual([])
    const wc = itemOf(plan, 'wc1')
    expect(wc.at[1] + wc.size[1] / 2).toBeCloseTo(3.0, 9)
    expect(wc.at[1]).toBeCloseTo(2.65, 9)
    expect(wc.at[0]).toBeCloseTo(1.5, 9)
    expect(intoWall(plan)).toEqual([])
  })

  it('on a 0.30 m wall, the back sits 0.15 m from the wall\'s centre line, not on it', () => {
    const { plan } = compile('walls outside 0.3 inside 0.3 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w against north')
    const north = plan.walls.find((wall) => wall.start[1] > 1 && wall.end[1] > 1 && wall.start[1] === wall.end[1])!
    expect(north.thickness).toBeCloseTo(0.3, 9)
    const wc = itemOf(plan, 'wc1')
    const back = wc.at[1] + wc.size[1] / 2
    expect(north.start[1] - back).toBeCloseTo(0.15, 9)
    expect(intoWall(plan)).toEqual([])
  })

  it('leaves the gap said between the face and the back, 0 when none is said', () => {
    const { plan } = compile('walls outside 0.3 inside 0.1 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item a wc 0.38 x 0.70 in w against north', 'item b wc 0.38 x 0.70 in w against south gap 0.02')
    expect(itemOf(plan, 'a').at[1]).toBeCloseTo(2.65, 9)
    // Against south the back faces -y: its middle is 0.35 + 0.02 above the face at y = 0.
    expect(itemOf(plan, 'b').at[1]).toBeCloseTo(0.37, 9)
  })
})

describe('an item in a corner (WRT-124)', () => {
  it('stands a 0.38 x 0.70 WC in the north-east corner: back on the north face, side on the east face', () => {
    const { plan, guesses } = compile('walls outside 0.3 inside 0.1 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner north-east')
    const wc = itemOf(plan, 'wc1')
    expect(wc.at[0]).toBeCloseTo(3 - 0.19, 9)
    expect(wc.at[1]).toBeCloseTo(3 - 0.35, 9)
    expect(wc.turn).toBe(180)
    expect(guesses.join(' ')).toContain('in the north-east corner its back is against the north side and its side against the east side')
    expect(intoWall(plan)).toEqual([])
  })

  it('puts the back against the side `against` names, and a gap at both walls', () => {
    const { plan } = compile('walls outside 0.3 inside 0.1 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner north-east against east gap 0.05')
    const wc = itemOf(plan, 'wc1')
    // Back on the east face (x = 3) less the 0.05 gap, so its middle is 0.35 + 0.05 inside; its side 0.05 off the north face.
    expect(wc.turn).toBe(90)
    expect(wc.at[0]).toBeCloseTo(3 - 0.05 - 0.35, 9)
    expect(wc.at[1]).toBeCloseTo(3 - 0.05 - 0.19, 9)
  })

  it('refuses a side the corner does not have', () => {
    const { problems } = compile('walls outside 0.3 inside 0.1 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner north-east against south')
    expect(problems[0]!.message).toContain('where the north and east sides meet')
  })

  it('reads the corner words in either order and says the item as it was', () => {
    const words = itemOfWords(['item', 'wc1', 'wc', 'in', 'w', 'corner', 'east-north'], [], 0)
    expect(words.corner).toBe('north-east')
    expect(() => itemOfWords(['item', 'wc1', 'wc', 'in', 'w', 'corner', 'north-north'], [], 0)).toThrow(/north-east, north-west, south-east or south-west/)
  })

  it('writes back as the same place', () => {
    const text = ['walls outside 0.3 inside 0.1 height 2.6', 'room w "W" toilet 3 x 3 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner south-west gap 0.02'].join('\n')
    const first = compileRoomsText(text)
    expect(first.problems).toEqual([])
    const back = readRoomsText(parseFloorPlan(first.plan)).text
    const second = compileRoomsText(back)
    expect(second.problems).toEqual([])
    const a = itemOf(parseFloorPlan(first.plan), 'wc1')
    const b = itemOf(parseFloorPlan(second.plan), 'wc1')
    expect(b.at[0]).toBeCloseTo(a.at[0], 9)
    expect(b.at[1]).toBeCloseTo(a.at[1], 9)
    expect(b.turn ?? 0).toBe(a.turn ?? 0)
  })
})

describe('the clear floor in front of an item placed against a wall (WRT-124)', () => {
  const WALLS = 'walls outside 0.3 inside 0.1 height 2.6'

  it('says nothing when all 0.60 m in front of the WC is clear: 1.40 - 0.70 = 0.70 m of floor', () => {
    const { warnings } = compile(WALLS, 'room w "W" toilet 1.6 x 1.4 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner north-east')
    expect(warnings.filter((w) => w.code === 'rooms/item')).toEqual([])
  })

  it('warns, placed all the same, with 0.10 m short when the room is 1.20 m: 1.20 - 0.70 = 0.50 m clear of 0.60', () => {
    const { plan, warnings } = compile(WALLS, 'room w "W" toilet 1.6 x 1.2 at 0,0', 'item wc1 wc 0.38 x 0.70 in w corner north-east')
    const found = warnings.filter((w) => w.code === 'rooms/item')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain('Line 3:')
    expect(found[0]!.message).toContain('keeps 0.6 m clear floor in front of it, and only 0.5 m of that is clear, short by 0.1 m')
    expect(found[0]!.message).toContain('It needs 1.3 m from its back to the far edge of that floor (0.7 m deep and 0.6 m clear), and there is 1.2 m')
    expect(found[0]!.message).toContain('wall ')
    expect(itemOf(plan, 'wc1').at[1]).toBeCloseTo(1.2 - 0.35, 9)
  })

  it('warns that the door\'s swing covers the clear floor: a 0.80 m door in the east wall of a 1.60 x 1.40 m room, 0.60 m short', () => {
    // The door spans y 0.2 to 1.0 on the east face, hinged at its north end, opening in: its leaf sweeps
    // every point within 0.8 m of (1.6, 1.0) south of y = 1.0. The WC's front, y = 0.70, is inside it,
    // so none of the 0.60 m in front of it is clear.
    const { warnings } = compile(WALLS, 'room w "W" toilet 1.6 x 1.4 at 0,0', 'door d1 in w east, 0.2 from south, 0.8 wide, opens in, hinged north', 'item wc1 wc 0.38 x 0.70 in w corner north-east')
    const found = warnings.filter((w) => w.code === 'rooms/item')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain('only 0 m of that is clear, short by 0.6 m')
    expect(found[0]!.message).toContain('the swing of door d1')
    expect(found[0]!.message).toContain('It needs 1.3 m')
  })

  it('measures the free floor to the swing\'s edge: a door\'s leaf reaching y = 0.85 leaves 1.30 - 0.85 = 0.45 m of 0.60 m, 0.15 m short', () => {
    // A 1.60 x 2.00 m room: the WC fills y 1.30 to 2.00, its front at y = 1.30. The door spans y 0.05 to
    // 0.85 on the east face, hinged at its south end: its closed leaf reaches y = 0.85 at x = 1.6, where the
    // clear floor first meets it.
    const { warnings } = compile(WALLS, 'room w "W" toilet 1.6 x 2 at 0,0', 'door d1 in w east, 0.05 from south, 0.8 wide, opens in, hinged south', 'item wc1 wc 0.38 x 0.70 in w corner north-east')
    const found = warnings.filter((w) => w.code === 'rooms/item')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain('only 0.45 m of that is clear, short by 0.15 m')
  })

  it('names another item standing in the clear floor, and an item placed at a point is not measured', () => {
    const { warnings } = compile(WALLS, 'room w "W" toilet 1.6 x 2 at 0,0', 'item bin storage 0.3 x 0.3 0.5 high at 1.4,0.9', 'item wc1 wc 0.38 x 0.70 in w corner north-east', 'item wc2 wc 0.38 x 0.70 at 0.5,1.65 turn 180')
    const found = warnings.filter((w) => w.code === 'rooms/item')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain('item bin')
    // The bin's top edge is at y = 1.05; the WC's front at y = 1.30: 0.25 m clear of 0.60 m.
    expect(found[0]!.message).toContain('only 0.25 m of that is clear, short by 0.35 m')
  })
})
