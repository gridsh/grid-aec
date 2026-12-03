/**
 * WRT-116: ellipse, smooth-curve and polyline walls (ARE-133, C37) written in rooms text by their
 * curve's own words, and read back with the same words.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, statedWall, type FloorPlan, type Wall } from '../../types/floorplan'
import { validatePlan } from '../../geometry/validate'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const HEAD = 'walls outside 0.3 inside 0.1 height 3\n'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const wallOf = (plan: FloorPlan, id: string): Wall => plan.walls.find((w) => w.id === id)!

/** The walls and rooms as the file states them, to set two writings side by side. */
const stated = (plan: FloorPlan) => ({ walls: plan.walls.map(statedWall), rooms: plan.rooms })

const OVAL_WORDS = `${HEAD}wall oval ellipse centre 0,0 radii 8 5 from 0 to 360\nraw room {"id": "hall", "name": "Hall", "use": "living", "boundary": ["oval"]}\n`
const OVAL_JSON = `${HEAD}raw wall {"id": "oval", "start": [8, 0], "end": [8, 0], "thickness": 0.3, "height": 3, "kind": "exterior", "ellipse": {"centre": [0, 0], "radii": [8, 5], "from": 0, "to": 360}}\nraw room {"id": "hall", "name": "Hall", "use": "living", "boundary": ["oval"]}\n`

const POD = `${HEAD}wall pod spline 20,0 24,1 25,5 22,8 18,7 16,3 20,0 0.2 interior height 2.7\nraw room {"id": "studio", "name": "Studio", "use": "office", "boundary": ["pod"]}\n`

const BAY = `${HEAD}raw wall {"id": "s", "start": [0, 0], "end": [8, 0], "thickness": 0.2, "height": 3, "kind": "exterior"}
raw wall {"id": "e", "start": [8, 0], "end": [8, 5], "thickness": 0.2, "height": 3, "kind": "exterior"}
wall n polyline 8,5 5,5 bulge 1 3,5 0,5 0.2
raw wall {"id": "w", "start": [0, 5], "end": [0, 0], "thickness": 0.2, "height": 3, "kind": "exterior"}
raw room {"id": "room", "name": "Room", "use": "living", "boundary": ["s", "e", "n", "w"]}
`

describe('a free-curve wall written in rooms text', () => {
  it('writes an ellipse by its centre, radii and angles, the same wall as its JSON', () => {
    const plan = written(OVAL_WORDS)
    expect(stated(plan)).toEqual(stated(written(OVAL_JSON)))
    expect(wallOf(plan, 'oval').ellipse).toEqual({ centre: [0, 0], radii: [8, 5], from: 0, to: 360 })
    // The floor's outside walls give its thickness and the walls line its height.
    expect(wallOf(plan, 'oval').thickness).toBe(0.3)
    expect(wallOf(plan, 'oval').height).toBe(3)
    expect(validatePlan(plan).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('works an open ellipse out from its angles, turned', () => {
    const plan = written(`${HEAD}wall arc ellipse centre 10,10 radii 4 2 turn 90 from 0 to 180 0.2\n`)
    const w = wallOf(plan, 'arc')
    expect(w.start[0]).toBeCloseTo(10, 6)
    expect(w.start[1]).toBeCloseTo(14, 6)
    expect(w.end[0]).toBeCloseTo(10, 6)
    expect(w.end[1]).toBeCloseTo(6, 6)
    expect(w.ellipse).toEqual({ centre: [10, 10], radii: [4, 2], turn: 90, from: 0, to: 180 })
  })

  it('writes a smooth curve by its points, closed when it ends where it starts', () => {
    const plan = written(POD)
    const w = wallOf(plan, 'pod')
    expect(w.start).toEqual([20, 0])
    expect(w.end).toEqual([20, 0])
    expect(w.spline).toEqual({ through: [[24, 1], [25, 5], [22, 8], [18, 7], [16, 3]] })
    expect([w.thickness, w.kind, w.height]).toEqual([0.2, 'interior', 2.7])
  })

  it('writes a polyline by its points, a bulge after a point for the piece it starts', () => {
    const w = wallOf(written(BAY), 'n')
    expect(w.start).toEqual([8, 5])
    expect(w.end).toEqual([0, 5])
    expect(w.polyline).toEqual({ through: [[5, 5], [3, 5]], bulges: [0, 1, 0] })
  })

  it('is refused with how it is written when a figure is missing or a word is not its own', () => {
    for (const [line, form] of [
      ['wall oval ellipse centre 0,0 radii 8 5 from 0', 'ellipse centre'],
      ['wall oval ellipse centre 0,0 from 0 to 360', 'ellipse centre'],
      ['wall oval ellipse centre 0,0 radii 8 5 from 0 to 360 wobbly', 'ellipse centre'],
      ['wall pod spline 0,0 4,0', 'spline'],
      ['wall bay polyline 0,0 bulge 1', 'polyline'],
      ['wall bay polyline 0,0 4,0 bulge 1', 'polyline'],
      ['wall bay polyline 0,0 bulge x 4,0', 'polyline'],
    ] as const) {
      const result = compileRoomsText(`${HEAD}${line}\n`)
      expect(result.plan, line).toBeNull()
      expect(result.problems[0]!.code, line).toBe('rooms/syntax')
      expect(result.problems[0]!.line, line).toBe(2)
      expect(result.problems[0]!.message, line).toContain(`wall ${line.split(' ')[1]} ${form}`)
    }
  })
})

describe('a free-curve wall read back', () => {
  it('is written with its words, and the text written again gives the same plan', () => {
    for (const text of [OVAL_WORDS, POD, BAY]) {
      const plan = written(text)
      const reading = readRoomsText({ ...plan, written: undefined })
      expect(reading.text).not.toMatch(/"ellipse"|"spline"|"polyline"/)
      expect(reading.text).toMatch(/^wall \S+ (ellipse|spline|polyline) /m)
      expect(reading.leftOut).toEqual([])
      expect(reading.notHeld).toEqual([])
      expect(stated(written(reading.text))).toEqual(stated(plan))
    }
  })

  it('keeps a closed ellipse, which the reading once left out as a wall of no length', () => {
    const reading = readRoomsText({ ...written(OVAL_JSON), written: undefined })
    expect(reading.leftOut).toEqual([])
    expect(reading.text).toContain('wall oval ellipse centre 0,0 radii 8 5 from 0 to 360 0.3')
  })

  it('says why its floor is written as the plan file holds it', () => {
    const reading = readRoomsText({ ...written(BAY), written: undefined })
    expect(reading.rawFloors).toHaveLength(1)
    expect(reading.rawFloors[0]!.why).toContain('"n"')
    expect(reading.rawFloors[0]!.why).toContain('wall line of its own')
  })

  it('keeps its JSON when it holds a field the words do not say', () => {
    const plan = written(OVAL_WORDS)
    const faced = { ...plan, written: undefined, walls: plan.walls.map((w) => ({ ...w, phase: 'new' as const })) }
    const reading = readRoomsText(faced)
    expect(reading.text).toContain('raw wall {"id":"oval"')
  })
})
