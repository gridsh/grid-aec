/**
 * CMD-123: a room's wall sides, their openings, solid stretches and what lies behind, and its
 * beds' heads. A bedroom 3.8 m square inside, a bathroom across its north wall, a hall across its
 * west wall (with the door), a window in its east (outside) wall; one bed's head on the bathroom
 * wall, another's on the window.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { roomSideData, roomSideLines, roomSides, type RoomSide } from '../roomSides'
import { surveyPlan } from '../survey'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })

const flat = {
  version: '1',
  units: 'm',
  walls: [
    wall('s', [0, 0], [7, 0], 'exterior'),
    wall('e', [7, 0], [7, 6], 'exterior'),
    wall('n', [7, 6], [0, 6], 'exterior'),
    wall('w', [0, 6], [0, 0], 'exterior'),
    wall('mid-a', [3, 0], [3, 4], 'interior'),
    wall('mid-b', [3, 4], [3, 6], 'interior'),
    wall('y4', [3, 4], [7, 4], 'interior'),
  ],
  rooms: [
    { id: 'hall', name: 'Hall', boundary: ['s', 'mid-a', 'mid-b', 'n', 'w'], use: 'corridor' },
    { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'y4', 'mid-a'], use: 'bedroom' },
    { id: 'bath', name: 'Bathroom', boundary: ['y4', 'e', 'n', 'mid-b'], use: 'bathroom' },
  ],
  openings: [
    { id: 'bed-door', wall: 'mid-a', type: 'door', offset: 2.5, width: 0.9, height: 2.1, sill: 0 },
    { id: 'bed-win', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.2, sill: 0.9 },
  ],
  items: [
    // Head on the bathroom wall: its front (foot) looks south.
    { id: 'bed-1', kind: 'bed', at: [4, 2.9], size: [1.6, 2], turn: 180, height: 0.5 },
    // Head on the east wall, over the window: its foot looks west, at the door.
    { id: 'bed-2', kind: 'bed', at: [5.9, 2.4], size: [0.9, 2], turn: 90, height: 0.5 },
  ],
}

const survey = surveyPlan(parseFloorPlan(flat))
const of = (room: string) => roomSides(survey, survey.byId.get(room)!)
const facing = (sides: readonly RoomSide[], way: string): RoomSide => sides.find((s) => s.way === way)!

describe('a room\'s wall sides (CMD-123)', () => {
  const found = of('bed')

  it('gives four sides, each with its length, wall and way', () => {
    expect(found.sides).toHaveLength(4)
    expect(found.sides.map((s) => s.way).sort()).toEqual(['east', 'north', 'south', 'west'])
    for (const s of found.sides) expect(s.length).toBeCloseTo(3.8, 6)
    expect(facing(found.sides, 'north').walls).toEqual(['y4'])
    expect(found.northStated).toBe(false)
  })

  it('places each opening along its side and cuts the solid stretches round it', () => {
    const east = facing(found.sides, 'east')
    expect(east.openings.map((o) => [o.id, o.type, o.other])).toEqual([['bed-win', 'window', 'outside']])
    expect(east.openings[0]!.from).toBeCloseTo(0.9, 6)
    expect(east.openings[0]!.to).toBeCloseTo(2.1, 6)
    expect(east.solid.map((s) => [s.from, s.to])).toEqual([[0, 0.9], [2.1, 3.8]].map(([a, b]) => [expect.closeTo(a!, 6), expect.closeTo(b!, 6)]))
    const west = facing(found.sides, 'west')
    expect(west.openings.map((o) => [o.id, o.other])).toEqual([['bed-door', 'hall']])
    expect(facing(found.sides, 'north').solid).toEqual([{ from: 0, to: 3.8 }])
    expect(found.sides.every((s) => s.open.length === 0)).toBe(true)
  })

  it('says what lies behind each side: the bathroom, the hall or the outside', () => {
    expect(facing(found.sides, 'north').behind.map((b) => b.room)).toEqual(['bath'])
    expect(facing(found.sides, 'west').behind.map((b) => b.room)).toEqual(['hall'])
    expect(facing(found.sides, 'east').behind.map((b) => b.room)).toEqual([null])
    expect(facing(found.sides, 'south').behind.map((b) => b.room)).toEqual([null])
  })

  it('joins a side on two walls in a line into one, and the end of the wall between two rooms is no outside', () => {
    const east = facing(of('hall').sides, 'east')
    expect(east.walls).toContain('mid-a')
    expect(east.length).toBeCloseTo(5.8, 6)
    expect(east.behind.map((b) => b.room).sort()).toEqual(['bath', 'bed'])
  })

  it('says whether each bed\'s head is on a solid stretch, what is behind it and the doors its foot faces', () => {
    const [one, two] = found.beds
    expect(one!.id).toBe('bed-1')
    expect(one!.head.side).toBe(facing(found.sides, 'north').number)
    expect(one!.head.gap).toBe(0)
    expect(one!.head.solid).toBe(true)
    expect(one!.head.behind).toEqual([{ room: 'bath', length: 1.6 }])
    expect(one!.facing).toEqual([])
    expect(two!.head.side).toBe(facing(found.sides, 'east').number)
    expect(two!.head.solid).toBe(false)
    expect(two!.head.breaks).toEqual([{ kind: 'opening', id: 'bed-win' }])
    expect(two!.head.behind.map((b) => b.room)).toEqual([null])
    expect(two!.facing.map((f) => f.id)).toEqual(['bed-door'])
    expect(two!.facing[0]!.distance).toBeCloseTo(1.9, 6)
  })

  it('a bed standing off every wall stands free', () => {
    const moved = { ...flat, items: [{ id: 'bed-3', kind: 'bed', at: [5, 2], size: [1.6, 2], turn: 0, height: 0.5 }] }
    const s = surveyPlan(parseFloorPlan(moved))
    const bed = roomSides(s, s.byId.get('bed')!).beds[0]!
    expect(bed.head.side).toBeNull()
    expect(bed.head.solid).toBe(false)
  })

  it('words it in lines and gives it as data', () => {
    const lines = roomSideLines(survey, found, (m) => `${m.toFixed(2)} m`)
    const text = lines.join('\n')
    expect(lines[0]).toContain('Bedroom')
    expect(text).toContain('"Bathroom" (bathroom)')
    expect(text).toContain('wholly on a solid stretch')
    expect(text).toContain('not on one solid stretch (opening "bed-win")')
    expect(text).toContain('its foot faces "bed-door" (door) 1.90 m away')
    const data = roomSideData(found) as { sides: { start: [number, number] }[]; beds: unknown[] }
    expect(data.sides).toHaveLength(4)
    expect(data.beds).toHaveLength(2)
  })
})
