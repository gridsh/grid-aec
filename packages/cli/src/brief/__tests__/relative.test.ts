/**
 * CMD-119: where a room is (its order and side from the way in) and how big it is beside the
 * others, as wishes the drawing has to show, not met by the room being there.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { briefJson, changeBrief, parseBrief, parseBriefLines } from '../brief'
import type { BriefLine } from '../lines'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.1, height: 2.5 })
const door = (id: string, onWall: string, offset: number) => ({ id, wall: onWall, type: 'door', offset, width: 0.9, height: 2.1, sill: 0 })

/**
 * A flat along a hall running north from its front door in the south wall (x 0 to 2). West of the
 * hall (on the left as you come in): "Kitchen" (5 x 6) at the front, "Bedroom A" (5 x 4) at the end.
 * East (on the right): "Living" (4 x 6) at the front, "Bedroom B" (4 x 4) at the end.
 */
function flat(options: { readonly front?: boolean; readonly yDown?: boolean; readonly flats?: boolean } = {}) {
  const walls = [
    wall('w1', [-5, 0], [0, 0]), wall('w2', [0, 0], [2, 0]), wall('w3', [2, 0], [6, 0]), wall('w4', [6, 0], [6, 6]),
    wall('w5', [6, 6], [6, 10]), wall('w6', [6, 10], [2, 10]), wall('w7', [2, 10], [0, 10]), wall('w8', [0, 10], [-5, 10]),
    wall('w9', [-5, 10], [-5, 6]), wall('w10', [-5, 6], [-5, 0]), wall('w11', [0, 0], [0, 6]), wall('w12', [0, 6], [0, 10]),
    wall('w13', [2, 0], [2, 6]), wall('w14', [2, 6], [2, 10]), wall('w15', [-5, 6], [0, 6]), wall('w16', [2, 6], [6, 6]),
  ]
  const rooms = [
    { id: 'hall', name: 'Hall', use: 'corridor', boundary: ['w2', 'w13', 'w14', 'w7', 'w12', 'w11'] },
    { id: 'kitchen', name: 'Kitchen', use: 'kitchen', boundary: ['w1', 'w11', 'w15', 'w10'] },
    { id: 'bed-a', name: 'Bedroom A', use: 'bedroom', boundary: ['w15', 'w12', 'w8', 'w9'] },
    { id: 'living', name: 'Living', use: 'living', boundary: ['w3', 'w4', 'w16', 'w13'] },
    { id: 'bed-b', name: 'Bedroom B', use: 'bedroom', boundary: ['w16', 'w5', 'w6', 'w14'] },
  ]
  const openings = [
    ...(options.front === false ? [] : [door('front', 'w2', 0.55)]),
    door('d-kitchen', 'w11', 2), door('d-bed-a', 'w12', 1), door('d-living', 'w13', 2), door('d-bed-b', 'w14', 1),
  ]
  return {
    version: '1',
    units: 'm',
    ...(options.yDown === true ? { yAxis: 'down' } : {}),
    walls,
    rooms,
    openings,
    ...(options.flats === true ? { flats: [{ id: 'f1', name: 'Flat 1', rooms: rooms.map((r) => r.id) }] } : {}),
  }
}

async function linesOf(plan: unknown, brief: Record<string, unknown>, wish?: string): Promise<BriefLine[]> {
  b = bench({ 'flat.json': plan })
  const reply = await b.call('grid_write_brief', { plan: 'flat.json', brief })
  expect(reply.isError, reply.text).toBe(false)
  const lines = (reply.data as { lines: BriefLine[] }).lines
  return wish === undefined ? lines : lines.filter((l) => l.wish === wish)
}

const END_LEFT = { room: 'Bedroom A', order: 'last', side: 'left', level: 'must', source: 'given', quote: 'the small bedroom at the very end on the left' }

describe('CMD-119: a room\'s place from the way in', () => {
  it('meets "at the very end on the left" only for the room drawn there', async () => {
    const [line] = await linesOf(flat(), { place: [END_LEFT] }, 'place')
    expect(line!.state, line!.text).toBe('met')
    expect(line!.where).toBe('place[0]')
    expect(line!.text).toMatch(/^met \(must\): "Bedroom A" asked at the end, the farthest walk from the way in, on the left as you come in, drawn 4 of 4 by the walk from "Hall", [\d.]+ m \(the farthest is "Bedroom A", [\d.]+ m\); 3\.\d\d m left of the line in through "front"\.$/)
    expect(line!.parts.map((p) => p.id)).toEqual(['bed-a', 'hall'])
  })

  it('misses it for a room on the right, or nearer the way in, saying where it is', async () => {
    const [right] = await linesOf(flat(), { place: [{ ...END_LEFT, room: 'Bedroom B' }] }, 'place')
    expect(right!.state).toBe('missed')
    expect(right!.text).toContain('3 of 4 by the walk from "Hall"')
    expect(right!.text).toContain('(the farthest is "Bedroom A"')
    expect(right!.text).toContain('m right of the line in through "front"')
    const [near] = await linesOf(flat(), { place: [{ ...END_LEFT, room: 'Kitchen' }] }, 'place')
    expect(near!.state).toBe('missed')
    expect(near!.text).toContain('2 of 4 by the walk')
  })

  it('reads the front and back halves, first from the way in, and avoid', async () => {
    const lines = await linesOf(flat(), {
      place: [
        { room: 'Kitchen', side: ['left', 'front'], level: 'must', source: 'assumed' },
        { room: 'Living', side: 'back', level: 'should', source: 'assumed' },
        { room: 'Living', order: 'first', level: 'must', source: 'assumed' },
        { room: 'Bedroom A', order: 'last', level: 'avoid', source: 'assumed' },
      ],
    }, 'place')
    expect(lines.map((l) => l.state)).toEqual(['met', 'missed', 'met', 'missed'])
    expect(lines[0]!.text).toContain('m in from the way in, of the home\'s 9.95 m: the front half')
    expect(lines[1]!.text).toContain(': the front half')
  })

  it('takes a flat\'s own way in, and a plan whose y runs down swaps left and right', async () => {
    const [inFlat] = await linesOf(flat({ flats: true }), { place: [END_LEFT] }, 'place')
    expect(inFlat!.state, inFlat!.text).toBe('met')
    const [mirrored] = await linesOf(flat({ yDown: true }), { place: [END_LEFT] }, 'place')
    expect(mirrored!.state).toBe('missed')
    expect(mirrored!.text).toContain('m right of the line in')
  })

  it('is open for a name meaning several rooms or a plan with no way in, and missed for a room not drawn', async () => {
    const [many] = await linesOf(flat(), { place: [{ ...END_LEFT, room: 'Bedroom' }] }, 'place')
    expect(many!.state).toBe('open')
    expect(many!.text).toContain('the name means 2 rooms ("Bedroom A", "Bedroom B")')
    const [noWay] = await linesOf(flat({ front: false }), { place: [END_LEFT] }, 'place')
    expect(noWay!.state).toBe('open')
    expect(noWay!.text).toContain('Grid finds no way into its home')
    const [missing] = await linesOf(flat(), { place: [{ ...END_LEFT, room: 'Study' }] }, 'place')
    expect(missing!.state).toBe('missed')
    expect(missing!.text).toContain('"Study" asked')
  })
})

describe('CMD-119: a room\'s size beside the others', () => {
  it('meets largest and smallest of the home by net area, corridors left out', async () => {
    const lines = await linesOf(flat(), {
      size_order: [
        { room: 'Kitchen', largest: true, level: 'must', source: 'given', quote: 'the kitchen was the biggest room' },
        { room: 'Living', largest: true, level: 'must', source: 'assumed' },
        { room: 'Bedroom B', smallest: true, level: 'must', source: 'assumed' },
        { room: 'Bedroom A', smallest: true, among: 'bedroom', level: 'must', source: 'assumed' },
      ],
    }, 'size_order')
    expect(lines.map((l) => l.state)).toEqual(['met', 'missed', 'met', 'missed'])
    expect(lines[0]!.text).toMatch(/^met \(must\): "Kitchen" asked the largest of the rooms of its home, corridors and stairs left out, drawn [\d.]+ m², 1 of 4 from the largest; the next is "Living", [\d.]+ m²\.$/)
    expect(lines[1]!.text).toContain('2 of 4 from the largest; the largest is "Kitchen"')
    expect(lines[3]!.text).toContain('2 of 2 from the smallest; the smallest is "Bedroom B"')
    expect(lines[0]!.unit).toBe('m²')
  })

  it('sets a room larger or smaller than another', async () => {
    const lines = await linesOf(flat(), {
      size_order: [
        { room: 'Living', larger_than: 'Bedroom A', level: 'must', source: 'assumed' },
        { room: 'Bedroom A', smaller_than: 'Bedroom B', level: 'must', source: 'assumed' },
        { room: 'Bedroom A', smaller_than: 'Den', level: 'must', source: 'assumed' },
      ],
    }, 'size_order')
    expect(lines.map((l) => l.state)).toEqual(['met', 'missed', 'missed'])
    expect(lines[1]!.text).toMatch(/drawn [\d.]+ m² against "Bedroom B" [\d.]+ m²\.$/)
    expect(lines[2]!.text).toContain('but "Den" is not drawn')
  })
})

describe('CMD-119: the wishes in the brief', () => {
  it('are read, written, added and removed by their place', () => {
    const SIZE = { room: 'Living', largest: true, level: 'should', source: 'assumed' }
    const brief = parseBrief({ version: '1', place: [END_LEFT], size_order: [SIZE] })
    expect(brief.place).toEqual([{ room: 'Bedroom A', order: 'last', side: ['left'], level: 'must', source: 'given', quote: END_LEFT.quote }])
    expect(briefJson(brief)['place']).toEqual([END_LEFT])
    expect(briefJson(brief)['size_order']).toEqual([SIZE])
    const added = changeBrief(brief, { add: { place: [{ room: 'Kitchen', side: ['front', 'left'], level: 'must', source: 'assumed' }] } })
    expect(added.brief.place?.length).toBe(2)
    expect(briefJson(added.brief)['place']).toContainEqual({ room: 'Kitchen', side: ['front', 'left'], level: 'must', source: 'assumed' })
    const removed = changeBrief(added.brief, { remove: ['place[0]', 'size_order[0]'] })
    expect(removed.brief.place?.map((w) => w.room)).toEqual(['Kitchen'])
    expect(removed.brief.sizeOrder).toBeUndefined()
    expect(parseBrief({ version: '1', touch: [{ rooms: ['A', 'B'], level: 'must', source: 'assumed' }] }).place).toBeUndefined()
  })

  it('refuses a wish with nothing to place, both sides of one kind, or two sizes, naming each fault', () => {
    const read = parseBriefLines({
      place: [
        { room: 'A', level: 'must', source: 'assumed' },
        { room: 'A', side: ['left', 'right'], level: 'must', source: 'assumed' },
        { room: 'A', order: 'middle', level: 'must', source: 'assumed' },
      ],
      size_order: [
        { room: 'A', largest: true, smaller_than: 'B', level: 'must', source: 'assumed' },
        { room: 'A', larger_than: 'B', among: 'bedroom', level: 'must', source: 'assumed' },
      ],
      open: [{ quote: 'x' }],
    }, { versionNeeded: false })
    expect(read.refused.map((r) => r.where)).toEqual(['place[0]', 'place[1]', 'place[2]', 'size_order[0]', 'size_order[1]'])
    expect(read.refused[0]!.problem).toBe('place[0] needs order or side')
    expect(read.refused[1]!.problem).toContain('may name one of left and right')
    expect(read.refused[3]!.problem).toContain('exactly one of largest, smallest, larger_than and smaller_than')
    expect(read.refused[4]!.problem).toContain('among goes only with largest or smallest')
  })

  it('says a room wish\'s words of place are not measured until a place wish covers them', async () => {
    const room = { name: 'Bedroom A', level: 'must', source: 'given', quote: 'the small bedroom at the very end on the left' }
    const lines = await linesOf(flat(), { rooms: [room] })
    const open = lines.find((l) => l.state === 'open' && l.where === 'rooms[0]')
    expect(open?.text).toBe('open: "Bedroom A": the person\'s words say where it is or how big it is beside the others ("at the very end"), which the room being there does not show: write them as a place or size_order wish to measure them.')
    const covered = await linesOf(flat(), { rooms: [room], place: [END_LEFT] })
    expect(covered.filter((l) => l.state === 'open')).toEqual([])
  })
})
