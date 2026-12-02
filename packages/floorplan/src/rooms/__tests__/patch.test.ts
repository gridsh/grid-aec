/** WRT-110: rooms text added to or changed a line at a time, and read a floor or a room at a time. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { patchRoomsText, roomsTextFloors, roomsTextPart, statementKey } from '../patch'
import { RoomsStop } from '../words'

const HOUSE = [
  'based on 0123456789abcdef',
  'walls outside 0.3 inside 0.1 height 2.7',
  '',
  'floor ground "Ground floor" level 0',
  'room living "Living" living 4 x 4 at 0,0',
  'room kitchen "Kitchen" kitchen 3 x 4 east of living',
  'door d1 between living and kitchen, centred, 0.8 wide',
  'door front in living south, centred, 0.9 wide',
  '',
  'floor first "First floor" level 1',
  'room bed "Bedroom" bedroom 4 x 4 at 0,0',
  'room bath "Bathroom" bathroom 3 x 4 east of bed',
  'door d2 between bed and bath, centred, 0.8 wide',
  '',
].join('\n')

const refusal = (run: () => unknown): string => {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(RoomsStop)
    return (error as Error).message
  }
  throw new Error('not refused')
}

describe('a patch of rooms text', () => {
  it('changes a room from its one line and keeps every other line where it stands', () => {
    const done = patchRoomsText(HOUSE, 'room kitchen "Kitchen" kitchen 3.5 x 4 east of living', 'patch')
    expect(done.replaced).toEqual([{ line: 'room kitchen "Kitchen" kitchen 3.5 x 4 east of living', key: 'room kitchen', floor: 'ground' }])
    expect(done.added).toEqual([])
    expect(done.text).toBe(HOUSE.replace('kitchen 3 x 4', 'kitchen 3.5 x 4'))
    expect(compileRoomsText(done.text.replace(/^based on .*\n/, '')).problems).toEqual([])
  })

  it('adds a new room at the end of the floor whose rooms it names, and a door after it', () => {
    const done = patchRoomsText(HOUSE, 'room foyer "Foyer" corridor 2 x 1.5 south of living\ndoor d3 between foyer and living, centred, 0.9 wide', 'append')
    expect(done.added.map((s) => s.floor)).toEqual(['ground', 'ground'])
    const lines = done.text.split('\n')
    expect(lines.indexOf('room foyer "Foyer" corridor 2 x 1.5 south of living')).toBe(lines.indexOf('door front in living south, centred, 0.9 wide') + 1)
    expect(lines.indexOf('door d3 between foyer and living, centred, 0.9 wide')).toBe(lines.indexOf('room foyer "Foyer" corridor 2 x 1.5 south of living') + 1)
    expect(done.at).toEqual([lines.indexOf('room foyer "Foyer" corridor 2 x 1.5 south of living') + 1, lines.indexOf('door d3 between foyer and living, centred, 0.9 wide') + 1])
  })

  it('takes the floor from a floor line given before the lines, and adds a floor the text has not', () => {
    const done = patchRoomsText(HOUSE, 'floor first\nroom store "Store" storage 2 x 4 east of bath\nfloor roof "Roof" level 2\nroom plant "Plant" other 3 x 3 at 0,0', 'append')
    expect(done.added.map((s) => [s.key, s.floor])).toEqual([['room store', 'first'], ['floor roof', 'roof'], ['room plant', 'roof']])
    expect(done.text.trimEnd().split('\n').slice(-3)).toEqual(['', 'floor roof "Roof" level 2', 'room plant "Plant" other 3 x 3 at 0,0'])
  })

  it('refuses in append a line that names a part already there, and a new line with no floor to go on', () => {
    expect(refusal(() => patchRoomsText(HOUSE, 'room bath "Bath" bathroom 2 x 4 east of bed', 'append'))).toContain("append only adds")
    expect(refusal(() => patchRoomsText(HOUSE, 'room shed "Shed" storage 2 x 2 at 20,20', 'patch'))).toContain("('floor ground' or 'floor first')")
    expect(refusal(() => patchRoomsText(HOUSE, '# nothing\n\n', 'patch'))).toContain('No line')
  })

  it('reads a given line the same as the text, word for word, as the same, and a based on line in place of the text\'s', () => {
    const done = patchRoomsText(HOUSE, 'based on fedcba9876543210\nfloor ground\nroom living "Living" living 4 x 4 at 0,0', 'patch')
    expect(done.same).toBe(1)
    expect(done.replaced).toEqual([])
    expect(done.text.split('\n')[0]).toBe('based on fedcba9876543210')
  })

  it('patches a text with no floor lines, and an empty one', () => {
    const one = 'walls outside 0.3 inside 0.1\nroom a "A" living 3 x 3 at 0,0\n'
    expect(patchRoomsText(one, 'room b "B" bedroom 3 x 3 east of a', 'patch').text).toBe('walls outside 0.3 inside 0.1\nroom a "A" living 3 x 3 at 0,0\nroom b "B" bedroom 3 x 3 east of a\n')
    expect(patchRoomsText('', 'room a "A" living 3 x 3 at 0,0', 'append').text).toBe('room a "A" living 3 x 3 at 0,0\n')
  })

  it('keys a unit as one statement, and openings, places and walls by what they name', () => {
    const text = 'unit u flat "One bed"\n  room a "A" living 3 x 3\nend\nplace u as A1 at 0,0\n'
    const done = patchRoomsText(text, 'unit u flat "One bed"\n  room a "A" living 4 x 3\nend', 'patch')
    expect(done.replaced.map((s) => s.key)).toEqual(['unit u'])
    expect(done.text).toBe('unit u flat "One bed"\n  room a "A" living 4 x 3\nend\nplace u as A1 at 0,0\n')
    expect(statementKey(['window', 'w1', 'in', 'a', 'south'])).toBe('opening w1')
    expect(statementKey(['repeat', 'u', '4', 'east', 'as', 'A1', 'at', '0,0'])).toBe('place A1')
    expect(statementKey(['wall', 'between', 'b', 'and', 'a', '0.2'])).toBe('wall between a b')
    expect(statementKey(['note', '"x"', 'at', '1,1'])).toBeNull()
  })

  it('keys a survey as the one room it writes, from its line to its end (WRT-115)', () => {
    const survey = 'survey kitchen "Kitchen" kitchen at 4.1,0\n  sides 3 4 3 4\n  A-C 5\nend'
    const done = patchRoomsText(HOUSE, survey, 'patch')
    expect(done.replaced.map((s) => s.key)).toEqual(['room kitchen'])
    expect(done.text).toBe(HOUSE.replace('room kitchen "Kitchen" kitchen 3 x 4 east of living', survey))
    expect(compileRoomsText(done.text.replace(/^based on .*\n/, '')).problems).toEqual([])
  })
})

describe('part of a plan\'s rooms text', () => {
  it('gives one floor after the lines before the first floor', () => {
    expect(roomsTextPart(HOUSE, { floor: 'first' })).toBe([
      'based on 0123456789abcdef',
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor first "First floor" level 1',
      'room bed "Bedroom" bedroom 4 x 4 at 0,0',
      'room bath "Bathroom" bathroom 3 x 4 east of bed',
      'door d2 between bed and bath, centred, 0.8 wide',
      '',
    ].join('\n'))
  })

  it('gives one room: its floor line and every line that names it, which a patch takes back as they were', () => {
    const part = roomsTextPart(HOUSE, { room: 'kitchen' })
    expect(part).toBe([
      'based on 0123456789abcdef',
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor ground "Ground floor" level 0',
      'room kitchen "Kitchen" kitchen 3 x 4 east of living',
      'door d1 between living and kitchen, centred, 0.8 wide',
      '',
    ].join('\n'))
    const back = patchRoomsText(HOUSE, part, 'patch')
    expect(back.text).toBe(HOUSE)
    expect(back.replaced).toEqual([])
  })

  it('refuses a floor or a room the text has not, naming the ones it has', () => {
    expect(refusal(() => roomsTextPart(HOUSE, { floor: 'attic' }))).toContain("'ground' and 'first'")
    expect(refusal(() => roomsTextPart(HOUSE, { room: 'den' }))).toContain("'living'")
  })

  it('indexes the floors with their rooms and lines', () => {
    expect(roomsTextFloors(HOUSE)).toEqual([
      { floor: null, rooms: 0, lines: 3 },
      { floor: 'ground', rooms: 2, lines: 6 },
      { floor: 'first', rooms: 2, lines: 5 },
    ])
  })
})
