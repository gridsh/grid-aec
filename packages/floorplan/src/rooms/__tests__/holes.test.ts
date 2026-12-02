/**
 * WRT-114: a room that goes round others (`around <room>`): a floor plate round its core is one
 * room with a hole, a wall round the core, and the overlap refusal for a core written inside a
 * plate says how to write that hole.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'

function written(text: string): ReturnType<typeof compileRoomsText> {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result
}

const messages = (result: ReturnType<typeof compileRoomsText>): string => result.problems.map((p) => p.message).join('\n')

describe('a room round another', () => {
  it('makes a floor plate round its core: one room with one hole, the core keeping its walls', () => {
    const result = written([
      'room plate "Floor plate" office 30 x 20 at 0,0 around core',
      'room core "Core" - 6 x 8 at 12,6 walls 0.3',
    ].join('\n'))
    const plate = result.plan!.rooms.find((r) => r.id === 'plate')!
    const core = result.plan!.rooms.find((r) => r.id === 'core')!
    expect(plate.holes).toHaveLength(1)
    // The hole is the core's walls: the plate and the core share every wall round the core.
    expect(new Set(plate.holes![0])).toEqual(new Set(core.boundary))
    const area = result.rooms.find((r) => r.id === 'plate')!.area
    // The plate less the core grown by the wall between them.
    const wall = result.plan!.walls.find((w) => w.id === core.boundary[0])!.thickness
    expect(area).toBeCloseTo(600 - (6 + 2 * wall) * (8 + 2 * wall), 1)
    expect(result.guesses.join('\n')).toContain("goes round 'core'")
  })

  it('goes round two rooms, each a hole, and a polygon plate', () => {
    const result = written([
      'room plate "Floor plate" office polygon 0,0 40,0 40,20 0,20 around lifts stairs',
      'room lifts "Lifts" - 4 x 6 at 8,7',
      'room stairs "Stairs" - 4 x 6 at 28,7',
    ].join('\n'))
    expect(result.plan!.rooms.find((r) => r.id === 'plate')!.holes).toHaveLength(2)
  })

  it('refuses a room not on the floor, itself, rest beside it, and pieces', () => {
    expect(messages(compileRoomsText('room plate "Plate" office 30 x 20 at 0,0 around cor\nroom core "Core" - 6 x 8 at 12,6'))).toContain("Did you mean 'core'?")
    expect(messages(compileRoomsText('room plate "Plate" office 30 x 20 at 0,0 around plate'))).toContain('cannot go round itself')
    expect(messages(compileRoomsText('room plate "Plate" office 30 x 20 at 0,0 rest around core\nroom core "Core" - 6 x 8 at 12,6'))).toContain("cannot go with 'rest'")
    expect(messages(compileRoomsText('room plate "Plate" office 30 x 20 at 0,0 around strip\nroom strip "Strip" - 4 x 30 at 13,-5'))).toContain('2 pieces')
  })

  it("says how to write the hole when a core is written inside a plate with no 'around'", () => {
    const result = compileRoomsText(['room plate "Floor plate" office 30 x 20 at 0,0', 'room core "Core" - 6 x 8 at 12,6'].join('\n'))
    expect(result.problems.map((p) => p.code)).toContain('rooms/overlap')
    expect(messages(result)).toContain("write 'around core' at the end of the line of 'plate'")
    // The corner is still offered beside it.
    expect(messages(result)).toContain("write 'inside plate corner <ne|nw|se|sw>'")
  })
})
