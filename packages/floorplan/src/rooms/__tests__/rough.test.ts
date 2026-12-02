/**
 * WRT-115: rough sizes, from a viewing or a quick tape: gaps and overlaps taken into the rooms,
 * a hall stretched to the rooms off it, a space no room fills written as an unknown area, each
 * change said; and the words rooms are placed by in a listing: front, back, between and off.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { parseFloorPlan } from '../../types/floorplan'
import { indexPlan } from '../../geometry/plan'
import { roomOutline } from '../../geometry/room'

type Result = ReturnType<typeof compileRoomsText>

const WALLS = 'walls outside 0.3 inside 0.1 height 2.5'

function written(lines: readonly string[]): Result {
  const result = compileRoomsText([WALLS, ...lines].join('\n'))
  expect(result.problems).toEqual([])
  return result
}

/** A room's box, west, south, east, north, to the millimetre. */
function boxOf(result: Result, id: string): [number, number, number, number] {
  const plan = parseFloorPlan(result.plan!)
  const room = plan.rooms.find((r) => r.id === id)!
  const pts = roomOutline(room, indexPlan(plan)).polygon
  const r = (v: number): number => Math.round(v * 1000) / 1000 + 0
  return [r(Math.min(...pts.map((p) => p.x))), r(Math.min(...pts.map((p) => p.y))), r(Math.max(...pts.map((p) => p.x))), r(Math.max(...pts.map((p) => p.y)))]
}

/** A flat as an estate agent's listing gives it: the hall 5.5 m, the rooms off it 7.4 m along it. */
const LISTING = [
  'room hall "Hall" corridor 1.2 x 5.5 at 0,0',
  'room living "Living" living 4 x 4.2 east of hall align south',
  'room kitchen "Kitchen" kitchen 4 x 3.1 north of living align west',
  'room bed "Bedroom" bedroom 3.5 x 3.6 west of hall align south',
  'room bath "Bathroom" bathroom 3.3 x 3.6 north of bed align west',
]

describe('rough sizes', () => {
  it('stretches a hall to reach the rooms off it, and says it against the size written', () => {
    const result = written(['rough', ...LISTING])
    expect(boxOf(result, 'hall')).toEqual([0, 0, 1.2, 7.4])
    const said = result.guesses.join('\n')
    expect(said).toContain("'hall' drawn 7.40 m north-south, you said 5.50 m: stretched 1.90 m to reach 'kitchen', the furthest room off it.")
    // The bathroom written 0.2 m short of the hall meets it on its wall, and lines up with its new end.
    expect(boxOf(result, 'bath')).toEqual([-3.6, 3.7, -0.1, 7.4])
    expect(said).toContain("'bath' drawn 3.50 m east-west, you said 3.30 m: the 0.20 m gap to 'hall' taken into it.")
    expect(result.warnings.filter((w) => w.code === 'rooms/out-of-line')).toEqual([])
  })

  it('leaves the same text as it was with no rough line', () => {
    const result = written(LISTING)
    expect(boxOf(result, 'hall')).toEqual([0, 0, 1.2, 5.5])
    expect(result.guesses.join('\n')).not.toContain('you said')
  })

  it('takes an overlap off the later room, up to within', () => {
    const lines = ['room a "Living" living 4 x 4 at 0,0', 'room b "Kitchen" kitchen 3 x 4 at 3.95,0']
    const result = written(['rough', ...lines])
    expect(boxOf(result, 'b')).toEqual([4.1, 0, 6.95, 4])
    expect(result.guesses.join('\n')).toContain("'b' drawn 2.85 m east-west, you said 3.00 m: its 0.15 m overlap with 'a' taken off.")
    expect(compileRoomsText([WALLS, ...lines].join('\n')).problems.map((p) => p.code)).toContain('rooms/overlap')
    // Past within, it is refused as before.
    const far = compileRoomsText([WALLS, 'rough within 0.1', ...lines].join('\n'))
    expect(far.problems.map((p) => p.code)).toContain('rooms/overlap')
  })

  it('writes a space no room fills as an unknown area with its name', () => {
    const result = written([
      'rough unknown "Cupboards"',
      'room a "Living" living 4 x 4 at 0,0',
      'room b "Kitchen" kitchen 3 x 4 east of a align south',
      'room c "Bed" bedroom 3 x 3 north of a align west',
      'room d "Bath" bathroom 2 x 3 north of b align east',
    ])
    const unknown = result.plan!.rooms.find((r) => r.id === 'unknown')!
    expect(unknown.name).toBe('Cupboards')
    expect(unknown.use).toBeUndefined()
    expect(boxOf(result, 'unknown')).toEqual([3.1, 4.1, 5, 7.1])
    expect(result.guesses.join('\n')).toContain("is written as 'unknown' (\"Cupboards\"), an unknown area with no use")
    // With no rough line the space stays outside, with no room made in it.
    const plain = compileRoomsText([WALLS, 'room a "Living" living 4 x 4 at 0,0', 'room b "Kitchen" kitchen 3 x 4 east of a align south', 'room c "Bed" bedroom 3 x 3 north of a align west', 'room d "Bath" bathroom 2 x 3 north of b align east'].join('\n'))
    expect(plain.plan!.rooms.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is written once and refuses words it does not take', () => {
    expect(compileRoomsText([WALLS, 'rough', 'rough', 'room a "A" living 4 x 4 at 0,0'].join('\n')).problems[0]!.code).toBe('rooms/rough')
    expect(compileRoomsText([WALLS, 'rough loosely', 'room a "A" living 4 x 4 at 0,0'].join('\n')).problems[0]!.message).toContain("write 'rough [within <m>]")
  })
})

describe('front, back, between and off', () => {
  it('reads front and back by the way the front faces, and says it when not written', () => {
    const result = written(['room living "Living" living 4 x 4 at 0,0', 'room porch "Porch" - 2 x 1.5 front of living', 'room bed "Bed" bedroom 4 x 3 back of living'])
    expect(boxOf(result, 'porch')[3]).toBeCloseTo(-0.1, 6)
    expect(boxOf(result, 'bed')[1]).toBeCloseTo(4.1, 6)
    expect(result.guesses.join('\n')).toContain("'front of living' read as south of it, the front taken to face south")
    const east = written(['rough front east', 'room living "Living" living 4 x 4 at 0,0', 'room porch "Porch" - 2 x 1.5 front of living'])
    expect(boxOf(east, 'porch')[0]).toBeCloseTo(4.1, 6)
    expect(east.guesses.join('\n')).not.toContain('the front taken to face')
  })

  it('places a room in the space between two others', () => {
    const result = written(['room a "Bed 1" bedroom 3 x 3 at 0,0', 'room b "Bed 2" bedroom 3 x 3 at 5,0', 'room wc "WC" toilet * x 1.5 between a and b'])
    expect(boxOf(result, 'wc')).toEqual([3.1, 0, 4.9, 1.5])
    expect(result.guesses.join('\n')).toContain("room 'wc' fills the 1.80 m between 'a' and 'b' east-west")
    const near = compileRoomsText([WALLS, 'room a "Bed 1" bedroom 3 x 3 at 0,0', 'room b "Bed 2" bedroom 3 x 3 at 5,0', 'room wc "WC" toilet 1.6 x 1.5 between a and b'].join('\n'))
    expect(near.problems[0]!.message).toContain("is written 1.60 m east-west, and the space between them, less their walls, is 1.80 m")
    const rough = written(['rough', 'room a "Bed 1" bedroom 3 x 3 at 0,0', 'room b "Bed 2" bedroom 3 x 3 at 5,0', 'room wc "WC" toilet 1.6 x 1.5 between a and b'])
    expect(rough.guesses.join('\n')).toContain("'wc' drawn 1.80 m east-west, you said 1.60 m: the space between 'a' and 'b', less their walls.")
    const apart = compileRoomsText([WALLS, 'room a "Bed 1" bedroom 3 x 3 at 0,0', 'room b "Bed 2" bedroom 3 x 3 at 5,5', 'room wc "WC" toilet * x 1.5 between a and b'].join('\n'))
    expect(apart.problems[0]!.message).toContain('which do not stand apart facing each other')
  })

  it('places rooms off a hall in the first place free along its long sides', () => {
    const result = written([
      'room hall "Hall" corridor 6 x 1.2 at 0,0',
      'room b1 "Bed 1" bedroom 3 x 3 off hall',
      'room b2 "Bed 2" bedroom 2.8 x 3 off hall',
      'room b3 "Bed 3" bedroom 3 x 3 off hall',
    ])
    expect(boxOf(result, 'b1')).toEqual([0, 1.3, 3, 4.3])
    expect(boxOf(result, 'b2')).toEqual([3.1, 1.3, 5.9, 4.3])
    expect(boxOf(result, 'b3')).toEqual([0, -3.1, 3, -0.1])
    expect(result.guesses.join('\n')).toContain("room 'b2' placed north of 'hall', 3.10 m from its west end.")
  })

  it('refuses a room off a hall with no place free along it, unless rough lets the hall stretch', () => {
    const lines = ['room hall "Hall" corridor 4 x 1.2 at 0,0', 'room b1 "Bed 1" bedroom 3 x 3 off hall', 'room b2 "Bed 2" bedroom 3 x 3 off hall', 'room b3 "Bed 3" bedroom 3 x 3 off hall']
    const refused = compileRoomsText([WALLS, ...lines].join('\n'))
    expect(refused.problems[0]!.message).toContain("finds no free place along the long sides of 'hall' within its length")
    const rough = written(['rough', ...lines])
    expect(boxOf(rough, 'hall')).toEqual([0, 0, 6.1, 1.2])
    expect(rough.guesses.join('\n')).toContain("'hall' drawn 6.10 m east-west, you said 4.00 m: stretched 2.10 m to reach 'b2', the furthest room off it.")
  })
})
