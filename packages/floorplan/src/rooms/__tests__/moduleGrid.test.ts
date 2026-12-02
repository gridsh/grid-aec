/**
 * WRT-111: a planning module grid in rooms text. Rooms are sized in modules and placed on the
 * grid's crossings by their centre lines or their outer envelope, their inside sizes worked out
 * from the walls; the write counts the modules each room and each floor takes, and says a side off
 * the grid.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, type RoomsResult } from '../compile'
import { roomsAnswer } from '../answer'
import { readModuleLine } from '../moduleGrid'
import { PLAIN_METRES } from '../words'

const walls = 'walls outside 0.3 inside 0.15 height 3'

function written(lines: readonly string[]): RoomsResult {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.problems).toEqual([])
  return result
}

function refused(lines: readonly string[]): string {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.plan).toBeNull()
  return result.problems.map((p) => `${p.code}: ${p.message}`).join('\n')
}

const size = (result: RoomsResult, id: string): [number, number] => {
  const room = result.rooms.find((r) => r.id === id)!
  return [Number(room.width.toFixed(3)), Number(room.depth.toFixed(3))]
}

const offNotes = (result: RoomsResult): string[] => result.warnings.filter((w) => w.code === 'rooms/off-module').map((w) => w.message)

describe('the module line (WRT-111)', () => {
  const read = (line: string): ReturnType<typeof readModuleLine> => readModuleLine(line.split(' '), 1, PLAIN_METRES)

  it('keeps a module of one length as the length 5mod is five of, with no grid', () => {
    expect(read('module 1.2')).toEqual({ module: 1.2, grid: null })
  })

  it('declares a grid by its sizes, origin, turn and basis', () => {
    expect(read('module 3.6 x 12')).toEqual({ sizes: [3.6, 12], grid: { line: 1, width: 3.6, depth: 12, origin: [0, 0], turn: 0, basis: 'centre' } })
    expect(read('module 3.6x12 at 1,2 turn 15 clockwise outside').grid).toEqual({ line: 1, width: 3.6, depth: 12, origin: [1, 2], turn: -15, basis: 'outside' })
    expect(read('module 1.2 at 0,0')).toEqual({ module: 1.2, grid: { line: 1, width: 1.2, depth: 1.2, origin: [0, 0], turn: 0, basis: 'centre' } })
  })

  it('refuses a word it does not know, and a basis written twice', () => {
    expect(() => read('module 3.6 x 12 inside')).toThrow(/module <width> x <depth> \[at x,y\]/)
    expect(() => read('module 3.6 x 12 centre outside')).toThrow(/not 'basis'/)
  })
})

describe('rooms sized and placed on the grid (WRT-111)', () => {
  it('measures a room on the grid to the centre lines and works out its inside from the walls', () => {
    const result = written([walls, 'module 3.6 x 12', 'room a "Class 1" classroom 2 x 1 modules at module 0,0', 'room b "Class 2" classroom 2 x 1 modules at module 2,0'])
    // An outside wall takes half its 0.3 m off, the wall between half its 0.15 m.
    expect(size(result, 'a')).toEqual([6.975, 11.7])
    expect(size(result, 'b')).toEqual([6.975, 11.7])
    expect(offNotes(result)).toEqual([])
    const wall = result.plan!.walls.find((w) => w.id === 'w-a-b')!
    expect(wall.start[0]).toBeCloseTo(7.2, 6)
  })

  it('measures a room to the outer envelope: the outside walls by their outside faces, the walls between by their centre lines', () => {
    const result = written([walls, 'module 3.6 x 12 at 1,1 outside', 'room a "Class 1" classroom 2 x 1 modules at module 0,0', 'room b "Class 2" classroom 2 x 1 modules east of a'])
    expect(size(result, 'a')).toEqual([6.825, 11.4])
    expect(offNotes(result)).toEqual([])
    const west = result.plan!.walls.find((w) => w.id === 'ext-west')!
    expect(west.start[0]).toBeCloseTo(1.15, 6)
    expect(result.moduleGrid!.floors[0]).toMatchObject({ used: 4, empty: 0, columns: 4, rows: 1 })
  })

  it('keeps a basis the room line states', () => {
    const result = written([walls, 'module 3.6 x 12', 'room a "Class 1" classroom 2 x 1 modules inside at module 0,0'])
    expect(size(result, 'a')).toEqual([7.2, 12])
    expect(offNotes(result)).toHaveLength(1)
  })

  it('counts the modules of each room and each floor, used and empty, in the box the rooms take', () => {
    const result = written([
      walls,
      'module 3.6 x 12',
      'floor ground',
      'room c1 "Class 1" classroom 2 x 1 modules at module 0,0',
      'room c2 "Class 2" classroom 2 x 1 modules at module 2,0',
      'room c3 "Class 3" classroom 2 x 1 modules at module 6,0',
      'room hall "Hall" assembly 4 x 2 modules at module 0,1',
      'floor first level 1',
      'room c4 "Class 4" classroom 2 x 1 modules at module 0,0',
    ])
    const figures = result.moduleGrid!
    expect(figures.floors.map((f) => [f.floor, f.used, f.empty, f.columns, f.rows])).toEqual([
      ['ground', 14, 10, 8, 3],
      ['first', 2, 0, 2, 1],
    ])
    expect(figures.floors[0]!.rooms).toEqual([
      { room: 'c1', modules: 2 },
      { room: 'c2', modules: 2 },
      { room: 'c3', modules: 2 },
      { room: 'hall', modules: 8 },
    ])
    const answer = roomsAnswer(result, false).join('\n')
    expect(answer).toContain("Planning module 3.60 x 12.00 m from (0, 0), rooms measured to the walls' centre lines; drawn as grid 'module'.")
    expect(answer).toContain('ground: 14 modules used and 10 empty in the 8 by 3 modules its rooms take; by room c1 2, c2 2, c3 2, hall 8.')
  })

  it('says a side off the grid with how far off it is, and counts the room in parts of a module', () => {
    const result = written([walls, 'module 3.6 x 12', 'room a "Class 1" classroom 2 x 1 modules at module 0,0', 'room c "Corridor" corridor 2 x 0.25 modules at module 0,1'])
    expect(offNotes(result)).toEqual(["Room c has sides off the planning module's lines, so its modules are not whole: north side 3.00 m off."])
    expect(result.warnings.find((w) => w.code === 'rooms/off-module')!.line).toBe(4)
    expect(result.moduleGrid!.floors[0]!.rooms).toContainEqual({ room: 'c', modules: 0.5 })
  })

  it('draws the grid as the structural grid module, its lines over the rooms, x numbered and y lettered by module', () => {
    const result = written([walls, 'module 3.6 x 12 at 2,3', 'room a "A" classroom 2 x 1 modules at module 1,0'])
    expect(result.plan!.grids).toEqual([{ id: 'module', name: 'Planning module', origin: [5.6, 3], x: { spacing: [3.6, 3.6], names: ['1', '2', '3'] }, y: { spacing: [12], names: ['A', 'B'] } }])
  })

  it('places a unit on a turned grid by the corner its rooms measure to, turned with the grid', () => {
    const result = written([
      walls,
      'module 3.6 x 12 at 10,5 turn 30',
      'unit wing',
      'room a "Class 1" classroom 2 x 1 modules at module 0,0',
      'room b "Class 2" classroom 2 x 1 modules east of a',
      'end',
      'place wing as W at module 1,0',
    ])
    expect(offNotes(result)).toEqual([])
    expect(result.moduleGrid!.floors[0]).toMatchObject({ used: 4, empty: 0, columns: 4, rows: 1 })
    expect(result.plan!.grids![0]).toMatchObject({ id: 'module', turn: 30 })
  })

  it('places a row of units on the grid', () => {
    const result = written([walls, 'module 3.6 x 12', 'unit wing', 'room a "A" classroom 2 x 1 modules at module 0,0', 'room b "B" classroom 2 x 1 modules at module 2,0', 'end', 'repeat wing 2 east as W at module 0,0'])
    expect(offNotes(result)).toEqual([])
    expect(result.moduleGrid!.floors[0]).toMatchObject({ used: 8, empty: 0 })
  })
})

describe('what the grid refuses (WRT-111)', () => {
  it('refuses 5mod under a module of two sizes, and keeps it under one', () => {
    expect(refused(['module 1.2 x 2.4', 'room a "A" - 5mod x 3mod at 0,0'])).toContain("'5mod' is a length in modules, and the planning module is 1.20 by 2.40")
    expect(size(written(['module 1.2', 'room a "A" - 5mod x 3mod at 0,0']), 'a')).toEqual([6, 3.6])
    expect(size(written(['module 1.2 x 1.2', 'room a "A" - 5mod x 3mod at 0,0']), 'a')).toEqual([6, 3.6])
  })

  it('refuses a size in modules with no module, and a place on a grid the text does not declare', () => {
    expect(refused(['room a "A" - 2 x 1 modules at 0,0'])).toContain("'2 x 1 modules' is a size in modules, and the text sets no module")
    expect(refused(['module 1.2', 'room a "A" - 2 x 1 at module 0,0'])).toContain("'at module 0,0' places a room on the planning module's grid, and the text declares none")
  })

  it("refuses a room line's place on a turned grid, with the unit that does it", () => {
    expect(refused(['module 3.6 x 12 turn 30', 'room a "A" - 2 x 1 modules at module 0,0'])).toContain("place the unit with 'place <unit> as <label> at module <i>,<j>'")
  })

  it('refuses a count that is no number, and a grid of its own named module', () => {
    expect(refused(['module 3.6 x 12', 'room a "A" - two x 1 modules at 0,0'])).toContain("'two' is no number of modules")
    expect(refused(['module 3.6 x 12', 'room a "A" - 2 x 1 modules at module 0,0', 'grid module x 3 y 3'])).toContain("Line 3: grid 'module' is the planning module's grid")
  })
})
