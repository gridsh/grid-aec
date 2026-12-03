/** WRT-116: an opening's set in its wall's depth (VEW-119), written and read back in rooms text. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const ROOMS = `plan "Set in"
walls outside 0.3 inside 0.1 height 2.7
room living "Living" living 5 x 4 at 0,0
room kitchen "Kitchen" kitchen 3 x 4 east of living
door d1 between living and kitchen, 1 from south, 0.9 wide
`

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const opening = (plan: FloorPlan, id: string) => plan.openings.find((o) => o.id === id)!

describe("an opening's set on its rooms text line", () => {
  it('takes inside, middle, outside or a depth, with or without in', () => {
    for (const [words, set] of [
      ['set inside', 'inside'],
      ['set middle', 'middle'],
      ['set outside', 'outside'],
      ['set 0.1', 0.1],
      ['set in 0.1', 0.1],
      ['set 10cm', 0.1],
    ] as const) {
      const plan = written(`${ROOMS}window w1 in living south, centred, 1.2 wide, ${words}\n`)
      expect(opening(plan, 'w1').set, words).toBe(set)
    }
  })

  it('is left out when the line does not say it', () => {
    const plan = written(`${ROOMS}window w1 in living south, centred, 1.2 wide\n`)
    expect(opening(plan, 'w1').set).toBeUndefined()
  })

  it('is refused with the ways to write it when no place follows, or the depth is below 0', () => {
    for (const words of ['set', 'set sideways', 'set -0.1']) {
      const result = compileRoomsText(`${ROOMS}window w1 in living south, centred, 1.2 wide, ${words}\n`)
      expect(result.plan, words).toBeNull()
      expect(result.problems[0]!.code).toBe('rooms/syntax')
      expect(result.problems[0]!.message).toContain("'w1'")
      expect(result.problems[0]!.line).toBe(6)
    }
  })

  it('is set on a door between two rooms and on a window of a raw room', () => {
    const plan = written(`${ROOMS.replace('0.9 wide', '0.9 wide, set middle')}`)
    expect(opening(plan, 'd1').set).toBe('middle')
    const raw = written(`walls outside 0.3 inside 0.1
raw wall {"id": "s", "start": [0, 0], "end": [4, 0], "thickness": 0.3, "height": 3, "kind": "exterior"}
raw wall {"id": "e", "start": [4, 0], "end": [4, 3], "thickness": 0.3, "height": 3, "kind": "exterior"}
raw wall {"id": "n", "start": [4, 3], "end": [0, 3], "thickness": 0.3, "height": 3, "kind": "exterior"}
raw wall {"id": "w", "start": [0, 3], "end": [0, 0], "thickness": 0.3, "height": 3, "kind": "exterior"}
raw room {"id": "shed", "name": "Shed", "boundary": ["s", "e", "n", "w"]}
window w2 in shed south, centred, 1 wide, set 0.05
`)
    expect(opening(raw, 'w2').set).toBe(0.05)
  })

  it('is read back on the opening line, so describe as rooms writes no opening raw', () => {
    const plan = written(`${ROOMS}window w1 in living south, centred, 1.2 wide, set inside\nwindow w2 in kitchen east, centred, 1 wide, set 0.12\n`)
    const reading = readRoomsText({ ...plan, written: undefined })
    expect(reading.rawFloors).toEqual([])
    expect(reading.rawOpenings).toEqual([])
    expect(reading.text).toMatch(/^window w1 .*, set inside$/m)
    expect(reading.text).toMatch(/^window w2 .*, set 0\.12$/m)
    const again = written(reading.text)
    expect(opening(again, 'w1').set).toBe('inside')
    expect(opening(again, 'w2').set).toBe(0.12)
  })
})
