import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { changesOutsideLock } from '../diff/scope'
import { edit, opening, plan, room, wall } from './diff-fixtures'

/**
 * QAR-25: a lock, everything outside the parts named held where it was and at its size.
 *
 * Three bedrooms in a row, 9 × 4 m on the wall lines: outside walls 0.2 m thick, the two walls
 * between the rooms 0.1 m, at x = 3 and x = 6. Bed 3, east, is inside from x = 6.05 to 8.90 and
 * y = 0.10 to 3.90: 2.85 × 3.80 m, 10.83 m². The front door is in the south wall, in Bed 1.
 */
function wing(): FloorPlan {
  return plan({
    walls: [
      wall('s', [0, 0], [9, 0], { kind: 'exterior' }),
      wall('e', [9, 0], [9, 4], { kind: 'exterior' }),
      wall('n', [9, 4], [0, 4], { kind: 'exterior' }),
      wall('w', [0, 4], [0, 0], { kind: 'exterior' }),
      wall('b12', [3, 0], [3, 4], { thickness: 0.1 }),
      wall('b23', [6, 0], [6, 4], { thickness: 0.1 })
    ],
    rooms: [
      room('bed1', 'Bed 1', ['s', 'b12', 'n', 'w']),
      room('bed2', 'Bed 2', ['s', 'b23', 'n', 'b12']),
      room('bed3', 'Bed 3', ['s', 'e', 'n', 'b23'])
    ],
    openings: [
      opening('front', 's', 'door', 1, 0.9),
      opening('d12', 'b12', 'door', 1.5, 0.8),
      opening('d23', 'b23', 'door', 1.5, 0.8),
      opening('w3', 'e', 'window', 1.4, 1.2)
    ]
  })
}

/** Bed 2 widened by 0.20 m: the wall it shares with Bed 3 moved 0.20 m east, its door with it. */
function widerBed2(source: FloorPlan): FloorPlan {
  return edit(source, (copy) => {
    const shared = copy.walls.find((w) => w.id === 'b23')!
    shared.start = [6.2, 0]
    shared.end = [6.2, 4]
  })
}

/** The front door slid 0.30 m east along the south wall. */
function doorSlid(source: FloorPlan): FloorPlan {
  return edit(source, (copy) => {
    copy.openings.find((o) => o.id === 'front')!.offset = 1.3
  })
}

describe('a lock on the parts named (QAR-25)', () => {
  it('passes an empty change with nothing to say', () => {
    expect(changesOutsideLock(wing(), wing(), ['bed2'])).toEqual({ unknown: [], shift: null, breaks: [] })
  })

  it('names Bed 3 resized by 0.20 m when Bed 2 widens into it, locked on Bed 2 only', () => {
    const found = changesOutsideLock(wing(), widerBed2(wing()), ['bed2'])
    // Bed 3 was 8.90 - 6.05 = 2.85 m across and is 8.90 - 6.25 = 2.65 m: 0.20 m less.
    // Its area 2.85 × 3.80 = 10.83 m² is 2.65 × 3.80 = 10.07 m².
    expect(found.breaks).toHaveLength(1)
    const [bed3] = found.breaks
    expect(bed3!.kind).toBe('resized')
    expect(bed3!.entity).toEqual({ type: 'room', id: 'bed3' })
    expect(bed3!.by).toBeCloseTo(0.2, 6)
    expect(bed3!.sizes.map((s) => s.figure)).toEqual(['width', 'area'])
    expect(bed3!.sizes[0]!.before).toBeCloseTo(2.85, 6)
    expect(bed3!.sizes[0]!.after).toBeCloseTo(2.65, 6)
    expect(bed3!.sizes[1]!.before).toBeCloseTo(10.83, 6)
    expect(bed3!.sizes[1]!.after).toBeCloseTo(10.07, 6)
  })

  it('passes the same change locked on both bedrooms it touches', () => {
    expect(changesOutsideLock(wing(), widerBed2(wing()), ['bed2', 'bed3']).breaks).toEqual([])
  })

  it('names the front door moved 0.30 m east when it slid along a wall held by the lock', () => {
    const found = changesOutsideLock(wing(), doorSlid(widerBed2(wing())), ['bed2', 'bed3'])
    expect(found.breaks).toHaveLength(1)
    const [door] = found.breaks
    expect(door!.kind).toBe('moved')
    expect(door!.entity).toEqual({ type: 'opening', id: 'front' })
    expect(door!.by).toBeCloseTo(0.3, 6)
    expect(door!.move!.east).toBeCloseTo(0.3, 6)
    expect(door!.move!.north).toBeCloseTo(0, 6)
  })

  it('frees a door that opens into a room named, though its wall is held', () => {
    expect(changesOutsideLock(wing(), doorSlid(wing()), ['bed1']).breaks).toEqual([])
  })

  it('names a room taken out, and a door widened by 0.10 m', () => {
    const changed = edit(wing(), (copy) => {
      copy.rooms = copy.rooms.filter((r) => r.id !== 'bed1')
      copy.openings.find((o) => o.id === 'w3')!.width = 1.3
    })
    const found = changesOutsideLock(wing(), changed, ['bed2'])
    // Walls first, then openings, then rooms, each by id.
    expect(found.breaks.map((b) => [b.kind, b.entity.type, b.entity.id])).toEqual([
      ['resized', 'opening', 'w3'],
      ['removed', 'room', 'bed1']
    ])
    const window = found.breaks[0]!
    expect(window.by).toBeCloseTo(0.1, 6)
    expect(window.sizes).toEqual([{ figure: 'width', before: 1.2, after: 1.3 }])
    expect(found.breaks[1]!.by).toBeNull()
  })

  it('says a whole drawing moved once, as its shift, and nothing else', () => {
    const moved = edit(wing(), (copy) => {
      for (const w of copy.walls) {
        w.start = [w.start[0] + 1, w.start[1]]
        w.end = [w.end[0] + 1, w.end[1]]
      }
    })
    const found = changesOutsideLock(wing(), moved, ['bed2'])
    expect(found.shift).toEqual([1, 0])
    expect(found.breaks).toEqual([])
  })

  it('names the ids neither version has, and compares nothing', () => {
    expect(changesOutsideLock(wing(), widerBed2(wing()), ['bed2', 'kitchn'])).toEqual({ unknown: ['kitchn'], shift: null, breaks: [] })
  })
})
