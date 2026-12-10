/**
 * WRT-123: a design choice is made and warned, never refused; what cannot exist is refused with
 * its code, and both name the figure that would fit, in metres. Each answer here is worked out by
 * hand from the plan below: walls 0.30 m outside and 0.10 m inside, 2.28 m high; a living room
 * 6.00 by 4.00 m inside, and a store 1.00 by 2.00 m inside to its east.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { en, english, said } from '@ongrid/floorplan/messages'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { REFUSAL_CODES } from '../../refusal/record'

const ROOMS = ['walls outside 0.3 inside 0.1 height 2.28', 'room living "Living room" living 6 x 4 at 0,0', 'room store "Store" storage 1 x 2 east of living'].join('\n')
const compiled = compileRoomsText(`${ROOMS}\n`)
if (compiled.plan === null) throw new Error('the plan of these tests does not compile')

interface Look {
  readonly code: string
  readonly id: string
  readonly message: string
}

let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': compiled.plan as unknown as Record<string, unknown> })
})
afterAll(() => b.close())

const written = (file: string): { openings: { id: string; height: number; width: number }[]; rooms: { id: string }[] } => JSON.parse(readFileSync(join(b.folder, file), 'utf8'))
const looks = (data: Record<string, unknown> | undefined): Look[] => (data?.['worthALook'] ?? []) as Look[]

describe('what cannot exist is refused, naming what fits', () => {
  it('refuses a 1.20 m window in a 1.00 m stretch of wall between junctions, saying 1.00 m fits', async () => {
    // The store's north side runs 1.00 m between the inside faces of its east and west walls.
    const reply = await b.call('grid_add_opening', { plan: 'house.json', type: 'window', room: 'store', side: 'north', width: 1.2, out: 'window-store.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('1.00 m fits')
    expect((reply.data?.['error'] as { code: string }).code).toBe('edit/opening-fit')
  })

  it('gives every code of what cannot exist a sentence naming a figure in metres, and a fix', () => {
    const codes = Object.entries(REFUSAL_CODES).filter(([code]) => code.startsWith('edit/') && code !== 'edit/refused')
    expect(codes.length).toBeGreaterThanOrEqual(9)
    for (const [code, entry] of codes) {
      const says = (entry as { says?: keyof typeof en }).says
      expect(says, code).toBeDefined()
      expect(en[says!], code).toMatch(/\{\w+\} m\b/)
      expect(english(said(entry.fix)).length, code).toBeGreaterThan(0)
    }
  })
})

describe('a design choice is made, and worth a look', () => {
  it('places a window 1.20 m tall on a 1.20 m sill in a 2.28 m room 1.08 m tall, and says so', async () => {
    // 1.20 + 1.20 = 2.40 m reaches 0.12 m above the 2.28 m wall: 2.28 - 1.20 = 1.08 m fits.
    const reply = await b.call('grid_add_opening', { plan: 'house.json', type: 'window', room: 'living', side: 'south', width: 1.2, sill: 1.2, height: 1.2, out: 'sill.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/opening-above-wall')
    expect(look?.message).toContain('1.08 m tall')
    expect(look?.message).toContain('list it in accepted')
    expect(reply.text).toContain('Worth a look: ')
    expect(written('sill.json').openings.find((o) => o.id === look!.id)?.height).toBe(1.08)
  })

  it('places a 2.40 m window in a 2.28 m-high room as tall as the wall, and says so', async () => {
    const reply = await b.call('grid_add_opening', { plan: 'house.json', type: 'window', room: 'living', side: 'south', width: 2, sill: 0, height: 2.4, out: 'tall.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/opening-above-wall')
    expect(look?.message).toContain('2.28 m tall')
    expect(written('tall.json').openings.find((o) => o.id === look!.id)?.height).toBe(2.28)
  })

  it('adds a room 0.42 m wide inside and warns edit/room-narrow, naming 0.50 m', async () => {
    // 0.72 m to the walls' centre lines, less half of each 0.30 m side wall: 0.72 - 0.30 = 0.42 m.
    const reply = await b.call('grid_add_room', { plan: 'house.json', room: 'nook', name: 'Nook', against: 'living', side: 'south', width: 0.72, depth: 2, size: 'centre', out: 'nook.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/room-narrow')
    expect(look?.id).toBe('nook')
    expect(look?.message).toContain('0.42 by 1.70 m inside')
    expect(look?.message).toContain('0.50 m')
    expect(written('nook.json').rooms.map((r) => r.id)).toContain('nook')
  })

  it('takes a room 0.42 m wide inside through the tool\'s own sizes, and warns edit/room-narrow', async () => {
    // Inside sizes, as asked: 0.42 by 1.70 m, under the 0.50 m that warns; the schema takes any width above 0.
    const reply = await b.call('grid_add_room', { plan: 'house.json', room: 'nook', name: 'Nook', against: 'living', side: 'south', width: 0.42, depth: 1.7, out: 'nook-inside.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/room-narrow')
    expect(look?.message).toContain('0.42 by 1.70 m inside')
    expect(written('nook-inside.json').rooms.map((r) => r.id)).toContain('nook')
  })

  it('moves a room side to leave the room 0.40 m across, a change once refused for the room\'s size, and warns', async () => {
    // The store is 1.00 m across east to west: its east side 0.60 m back leaves 0.40 m.
    const reply = await b.call('grid_move_room_side', { plan: 'house.json', room: 'store', side: 'east', by: -0.6, out: 'narrow.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/room-narrow')
    expect(look?.message).toContain('0.40 m inside')
    expect(look?.message).toContain('0.50 m')
  })

  it('makes a door wider than the new room as wide as fits between its side walls', async () => {
    const reply = await b.call('grid_add_room', { plan: 'house.json', room: 'porch', name: 'Porch', against: 'living', side: 'south', width: 1, depth: 2, door_width: 1.2, out: 'porch.json' })
    expect(reply.isError, reply.text).toBe(false)
    const [look] = looks(reply.data)
    expect(look?.code).toBe('edit/door-wider-than-room')
    expect(look?.message).toContain('1.00 m wide')
    expect(written('porch.json').openings.find((o) => o.id === look!.id)?.width).toBe(1)
  })
})

describe('rooms text: an opening above its walls', () => {
  it('is made as tall as fits at its sill, a warning naming the height', () => {
    const result = compileRoomsText(`${ROOMS}\nwindow w1 in living south, centred, 1.2 wide, sill 1.2, height 1.2\n`)
    expect(result.problems).toEqual([])
    const warning = result.warnings.find((w) => w.code === 'rooms/opening-too-high')
    expect(warning?.message).toContain('so it is made 1.08 m tall')
    expect(result.plan?.openings.find((o) => o.id === 'w1')?.height).toBe(1.08)
  })

  it('is refused when its sill leaves it no height', () => {
    const result = compileRoomsText(`${ROOMS}\nwindow w1 in living south, centred, 1.2 wide, sill 2.3, height 0.5\n`)
    expect(result.problems.map((p) => p.code)).toEqual(['rooms/opening-too-high'])
    expect(result.problems[0]!.message).toContain('give a sill under 2.28 m')
  })
})
