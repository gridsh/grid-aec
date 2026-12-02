/**
 * WRT-112: a first layout from the brief inside a stated outline (`layOutInOutline`): a narrow
 * house of a given width, a flat given by its area alone, an outline of fixed outside size filled
 * to its faces on a 910 mm module, and what each refuses.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { LayoutRefused, type LayoutRoom } from '../layout'
import { hallModules, layOutInOutline, outlineLayoutLines, type OutlineAsked, type OutlineRequest } from '../outlineLayout'
import { said } from '../../messages/say'

const room = (name: string, area: number, use: string | null = null): LayoutRoom => ({ name, use, inside: null, area })
const outline = (width: number | null, depth: number | null, extra: Partial<OutlineAsked> = {}): OutlineAsked => ({ width, depth, area: null, measure: 'outside', at: null, ...extra })
const ask = (rooms: LayoutRoom[], at: OutlineAsked, more: Partial<OutlineRequest> = {}): OutlineRequest => ({ rooms, hall: null, touch: [], shape: 'tidy', outline: at, module: null, ...more })

function written(text: string): ReturnType<typeof compileRoomsText> {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result
}

/** The box round the outside faces of the walls the text writes, east-west by north-south. */
function outsideBox(result: ReturnType<typeof compileRoomsText>): [number, number] {
  const xs = result.plan!.walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = result.plan!.walls.flatMap((w) => [w.start[1], w.end[1]])
  const t = Math.max(...result.plan!.walls.map((w) => w.thickness))
  return [Math.max(...xs) - Math.min(...xs) + t, Math.max(...ys) - Math.min(...ys) + t]
}

const FLAT: LayoutRoom[] = [
  room('Living room', 22, 'living'),
  room('Kitchen', 9, 'kitchen'),
  room('Bedroom 1', 12, 'bedroom'),
  room('Bedroom 2', 9, 'bedroom'),
  room('Bathroom', 4.5, 'bathroom'),
]

describe('a first layout in an outline', () => {
  it('lays a 3 m wide townhouse out room behind room through its depth, filling the outline to its outside faces', () => {
    const rooms = [room('Living room', 12, 'living'), room('Kitchen', 7, 'kitchen'), room('Bedroom', 8, 'bedroom'), room('Bathroom', 3.5, 'bathroom')]
    const layout = layOutInOutline(ask(rooms, outline(3, 14)))
    expect(layout.arrangement).toBe('one-row')
    expect(layout.runs).toBe('north-south')
    expect(layout.outline).toEqual([2.4, 13.4])
    const result = written(layout.text)
    const [w, d] = outsideBox(result)
    expect(w).toBeCloseTo(3, 4)
    expect(d).toBeCloseTo(14, 4)
    // Every room is the house's full inside width, and the rooms' areas share the floor as asked.
    for (const placed of layout.rooms) expect(placed.width).toBeCloseTo(2.4, 4)
    const living = layout.areas.find((a) => a.name === 'Living room')!
    const bath = layout.areas.find((a) => a.name === 'Bathroom')!
    expect(living.drawn / bath.drawn).toBeCloseTo(12 / 3.5, 2)
    // What is drawn is what the text writes.
    for (const placed of layout.rooms) {
      const drawn = result.rooms.find((r) => r.id === placed.id)!
      expect(drawn.width).toBeCloseTo(placed.width, 4)
      expect(drawn.depth).toBeCloseTo(placed.depth, 4)
    }
  })

  it('lays a flat given as 70 m² alone out in two rows along a hall, inside 70 m² to the outside faces', () => {
    const layout = layOutInOutline(ask(FLAT, { width: null, depth: null, area: 70, measure: 'outside', at: null }))
    expect(layout.chosen).toBe(true)
    expect(layout.outside[0] * layout.outside[1]).toBeCloseTo(70, 1)
    expect(layout.arrangement).toBe('two-rows')
    expect(layout.added?.name).toBe('Hall')
    const result = written(layout.text)
    const [w, d] = outsideBox(result)
    expect(w * d).toBeLessThanOrEqual(70 + 0.05)
    // No room of a poor shape: no side under 1.2 m, none more than twice as long as wide.
    for (const placed of layout.rooms.filter((r) => r.row !== 'hall')) {
      expect(Math.min(placed.width, placed.depth)).toBeGreaterThanOrEqual(1.2 - 1e-6)
      expect(Math.max(placed.width, placed.depth) / Math.min(placed.width, placed.depth)).toBeLessThanOrEqual(2 + 1e-6)
    }
  })

  it('fills an outline of fixed outside width and depth on a 910 mm module, every wall between rooms on a module line', () => {
    // 10 modules by 8 between the outside walls' centre lines: 9.1 + 0.3 by 7.28 + 0.3 to the outside faces.
    const layout = layOutInOutline(ask(FLAT, outline(9.4, 7.58), { module: 0.91 }))
    expect(layout.onModule).toEqual({ width: true, depth: true })
    expect(layout.text).toMatch(/^module 0\.91 at -0\.15,-0\.15$/m)
    const result = written(layout.text)
    const [w, d] = outsideBox(result)
    expect(w).toBeCloseTo(9.4, 4)
    expect(d).toBeCloseTo(7.58, 4)
    // Every wall's centre line stands on the module's lines from the grid's origin, its ends too.
    for (const wall of result.plan!.walls) {
      const on = (v: number): boolean => Math.abs((v + 0.15) / 0.91 - Math.round((v + 0.15) / 0.91)) * 0.91 < 1e-6
      if (Math.abs(wall.start[0] - wall.end[0]) < 1e-9) expect(on(wall.start[0]), wall.id).toBe(true)
      else expect(on(wall.start[1]), wall.id).toBe(true)
    }
    // WRT-111 counts the modules and finds no room off them.
    expect(result.moduleGrid).toBeDefined()
    expect(result.warnings.filter((p) => p.code === 'rooms/off-module')).toEqual([])
  })

  it('makes the hall the fewest whole modules whose clear width is the hall a first layout adds', () => {
    // One 910 mm module less a 0.1 m wall is 0.81 m clear, under the 1.1 m hall: two modules, 1.72 m clear.
    expect(hallModules(1.1, 0.91, 0.1)).toBe(2)
    expect(hallModules(0.7, 0.91, 0.1)).toBe(1)
    const layout = layOutInOutline(ask(FLAT, outline(9.4, 7.58), { module: 0.91 }))
    expect(layout.arrangement).toBe('two-rows')
    const hall = layout.rooms.find((r) => r.row === 'hall')!
    expect(Math.min(hall.width, hall.depth)).toBeCloseTo(2 * 0.91 - 0.1, 4)
    // A hall the brief names keeps its own width as the least.
    const wide = layOutInOutline(ask(FLAT, outline(9.4, 7.58), { module: 0.91, hall: { name: 'Corridor', use: 'corridor', inside: [9, 1.8], area: null } }))
    const corridor = wide.rooms.find((r) => r.row === 'hall')!
    expect(Math.min(corridor.width, corridor.depth)).toBeCloseTo(3 * 0.91 - 0.1, 4)
  })

  it('says an outline that is not a whole number of modules, and leaves only its last room off the module', () => {
    const layout = layOutInOutline(ask(FLAT, outline(9.6, 7.58), { module: 0.91 }))
    expect(layout.onModule).toEqual({ width: false, depth: true })
    const lines = outlineLayoutLines(layout, said('rooms.outlineLayout.fromAsked', { file: 'plan.brief.json' }))
    expect(lines.join('\n')).toContain('not a whole number of modules east-west')
  })

  it('puts two rooms that must touch side by side in a row', () => {
    const layout = layOutInOutline(ask(FLAT, outline(10, 8), { touch: [{ rooms: ['Kitchen', 'Living room'], level: 'must' }] }))
    expect(layout.touch).toEqual({ wished: 1, held: 1 })
    const result = written(layout.text)
    expect(result.walls.some((w) => w.rooms.includes('kitchen') && w.rooms.includes('living-room'))).toBe(true)
  })

  it('stands the outline where it says, its south-west outside corner at the point given', () => {
    const layout = layOutInOutline(ask(FLAT, outline(10, 8, { at: [5, 3] })))
    expect(layout.at).toEqual([5.3, 3.3])
    const result = written(layout.text)
    const xs = result.plan!.walls.flatMap((w) => [w.start[0], w.end[0]])
    expect(Math.min(...xs) - 0.15).toBeCloseTo(5, 4)
  })

  it('takes an outline measured inside the outside walls', () => {
    const layout = layOutInOutline(ask(FLAT, outline(9, 7, { measure: 'inside' })))
    expect(layout.outline).toEqual([9, 7])
    expect(layout.outside).toEqual([9.6, 7.6])
  })

  it('sizes: each room keeps its area where the row has room, the rest a spare room', () => {
    const rooms = [room('Bedroom', 10, 'bedroom'), room('Study', 6, 'office')]
    const layout = layOutInOutline(ask(rooms, outline(9.6, 4.6), { shape: 'sizes', hall: null }))
    expect(layout.spare.length).toBe(1)
    for (const a of layout.areas.filter((x) => x.asked !== null)) expect(a.kept, a.name).toBe(true)
    written(layout.text)
  })

  it('lists each room asked and drawn, and the total, in its answer', () => {
    const layout = layOutInOutline(ask(FLAT, outline(10, 8)))
    const lines = outlineLayoutLines(layout, said('rooms.outlineLayout.fromBrief', { file: 'plan.brief.json' }))
    expect(lines[0]).toMatch(/^First layout from the brief \(plan\.brief\.json\), in its footprint in an outline of 10\.00 x 8\.00 m/)
    expect(lines.filter((line) => /^ {2}.*asked .* m², drawn/.test(line))).toHaveLength(FLAT.length)
  })

  it('is the same text, byte for byte, for the same request', () => {
    const a = layOutInOutline(ask(FLAT, outline(10, 8), { module: 0.91 }))
    const b = layOutInOutline(ask(FLAT.map((r) => ({ ...r })), outline(10, 8), { module: 0.91 }))
    expect(b.text).toBe(a.text)
  })

  it('refuses an outline with no floor inside its walls, and one the rooms cannot each take a module of', () => {
    expect(() => layOutInOutline(ask(FLAT, outline(0.5, 8)))).toThrow(LayoutRefused)
    expect(() => layOutInOutline(ask(FLAT, outline(2, 2), { module: 0.91 }))).toThrow(/at least one 0\.91 m module/)
  })
})
