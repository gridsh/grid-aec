/**
 * SHT-48: what a section knows of the doors and windows it cuts: which side is outside, whether
 * the line runs along the wall, and the openings seen in a face beyond the cut.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { planSection } from '../section'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.6 })
const house = () =>
  parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0 }],
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'hall' }],
    openings: [
      { id: 'win', wall: 's', type: 'window', offset: 3.5, width: 1, sill: 0.9, height: 1.2 },
      { id: 'door', wall: 'n', type: 'door', offset: 2.3, width: 0.9, sill: 0, height: 2.1 },
      { id: 'east-door', wall: 'e', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1 },
      { id: 'east-win', wall: 'e', type: 'window', offset: 3.5, width: 1.2, sill: 0.9, height: 1.2 }
    ]
  })

describe('the openings of a section', () => {
  it('names the outside of a window the line cuts across its wall', () => {
    // Looking along +x from the south wall's side: the street is to the line's left of the cut.
    const section = planSection(house(), { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'left' })
    const win = section.openings.find((o) => o.id === 'win')!
    expect(win.outside).toBeDefined()
    expect(win.along).toBeUndefined()
    expect(section.openings.find((o) => o.id === 'door')).toBeUndefined()
  })

  it('says the other way for the wall on the other side of the room', () => {
    const section = planSection(house(), { from: { x: 5.2, y: -2 }, to: { x: 5.2, y: 8 }, toward: 'left' })
    const door = section.openings.find((o) => o.id === 'door')!
    const south = planSection(house(), { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'left' }).openings.find((o) => o.id === 'win')!
    expect(door.outside).toBeDefined()
    expect(door.outside).not.toBe(south.outside)
  })

  it('marks an opening the line runs along', () => {
    const section = planSection(house(), { from: { x: -1, y: 0 }, to: { x: 9, y: 0 }, toward: 'left' })
    const win = section.openings.find((o) => o.id === 'win')!
    expect(win.along).toBe(true)
    expect([win.from, win.to]).toEqual([4.5, 5.5])
  })

  it('lists the doors and windows open in a face beyond the cut', () => {
    // Cut at x = 1 looking toward the east wall, whose inner face holds a door and a window.
    const section = planSection(house(), { from: { x: 1, y: -2 }, to: { x: 1, y: 8 }, toward: 'right' })
    const seen = section.beyond.flatMap((f) => f.openings ?? [])
    expect(seen.map((o) => o.id).sort()).toEqual(['east-door', 'east-win'])
    const win = seen.find((o) => o.id === 'east-win')!
    expect(win.type).toBe('window')
    expect([win.sill, win.head]).toEqual([0.9, 2.1])
  })
})
