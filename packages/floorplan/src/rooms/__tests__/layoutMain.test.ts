/**
 * WRT-113: a first layout that keeps the stated footprint, adds no hall when every room opens off
 * the main space, names what it adds in the plan's language, keeps a room that must hold a
 * turning circle at least that wide and makes clean ids from accented names.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { layOut, slug, type LayoutRoom } from '../layout'
import { hallNameIn, mainSpace, namedAccessible, narrowestOf, spareNameIn, widened } from '../layoutMain'
import { layOutInOutline, outlineLayoutLines, type OutlineAsked, type OutlineRequest } from '../outlineLayout'
import { loadLanguage, said } from '../../messages/say'

const room = (name: string, area: number, use: string | null = null, narrowest: number | null = null): LayoutRoom => ({ name, use, inside: null, area, narrowest })
const outline = (width: number | null, depth: number | null, extra: Partial<OutlineAsked> = {}): OutlineAsked => ({ width, depth, area: null, measure: 'outside', at: null, ...extra })
const ask = (rooms: LayoutRoom[], at: OutlineAsked, more: Partial<OutlineRequest> = {}): OutlineRequest => ({ rooms, hall: null, touch: [], shape: 'tidy', outline: at, module: null, ...more })

/** A small shop: its sales floor, a store, an accessible toilet and an office. */
const SHOP: LayoutRoom[] = [
  room('Sala de ventas', 85, 'retail'),
  room('Almacén', 14, 'storage'),
  room('Aseo accesible', 4.5, 'toilet', narrowestOf('Aseo accesible', null)),
  room('Oficina', 7, 'office'),
]

function outsideBox(text: string): [number, number] {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  const walls = result.plan!.walls
  const xs = walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = walls.flatMap((w) => [w.start[1], w.end[1]])
  const t = Math.max(...walls.map((w) => w.thickness))
  return [Math.max(...xs) - Math.min(...xs) + t, Math.max(...ys) - Math.min(...ys) + t]
}

beforeAll(async () => {
  await loadLanguage('es')
})

describe('a first layout round a main space', () => {
  it('lays a 12 x 10 m shop out in its footprint, the long side east-west, with no hall: every room opens off the sales floor', () => {
    const layout = layOutInOutline(ask(SHOP, outline(12, 10), { language: 'es' }))
    expect(layout.arrangement).toBe('off-main')
    expect(layout.added).toBeNull()
    expect(layout.main?.name).toBe('Sala de ventas')
    expect(layout.rooms.some((p) => p.row === 'hall')).toBe(false)
    const [w, d] = outsideBox(layout.text)
    expect(w).toBeCloseTo(12, 4)
    expect(d).toBeCloseTo(10, 4)
    // The sales floor runs the whole length; every other room shares a wall with it.
    const sales = layout.rooms.find((p) => p.name === 'Sala de ventas')!
    expect(Math.max(sales.width, sales.depth)).toBeCloseTo(layout.runs === 'east-west' ? 11.4 : 9.4, 3)
    // The accessible toilet is at least the turning circle wide either way.
    const toilet = layout.rooms.find((p) => p.name === 'Aseo accesible')!
    expect(Math.min(toilet.width, toilet.depth)).toBeGreaterThanOrEqual(1.5 - 1e-6)
    // Clean ids from accented names.
    expect(layout.rooms.map((p) => p.id)).toContain('almacen')
    const lines = outlineLayoutLines(layout, said('rooms.outlineLayout.fromAsked', { file: { name: 'plan.brief.json' } }))
    expect(lines.join('\n')).toContain('No hall is added')
  })

  it('names the hall it adds in the plan language, and a spare room', () => {
    expect(hallNameIn('es')).toBe('Pasillo')
    expect(hallNameIn('de')).toBe('Flur')
    expect(hallNameIn(null)).toBe('Hall')
    expect(spareNameIn('es', 2)).toBe('Libre 2')
    const flat = [room('Salón', 22, 'living'), room('Cocina', 9, 'kitchen'), room('Dormitorio', 12, 'bedroom'), room('Baño', 4.5, 'bathroom')]
    const layout = layOutInOutline(ask(flat, outline(8, 7), { language: 'es' }))
    if (layout.added !== null) expect(layout.added.name).toBe('Pasillo')
    const brf6 = layOut({ rooms: flat, hall: null, touch: [], shape: 'tidy', language: 'es' })
    expect(brf6.added?.name).toBe('Pasillo')
    expect(brf6.text).toContain('room pasillo "Pasillo" corridor')
  })

  it('keeps the side and the area of a footprint given by one side and its area, and takes the other side from the rooms when given one alone', () => {
    const byArea = layOutInOutline(ask(SHOP, outline(12, null, { area: 120 })))
    expect(byArea.outside[0]).toBeCloseTo(12, 4)
    expect(byArea.outside[1]).toBeCloseTo(10, 4)
    const alone = layOutInOutline(ask(SHOP, outline(null, 10)))
    expect(alone.outside[1]).toBeCloseTo(10, 4)
    expect(alone.outside[0]).toBeGreaterThan(9)
  })

  it('lays a main space out with no hall in a first layout with no footprint too', () => {
    const layout = layOut({ rooms: SHOP, hall: null, touch: [], shape: 'tidy' })
    expect(layout.added).toBeNull()
    expect(layout.main?.name).toBe('Sala de ventas')
    expect(layout.text).not.toContain('corridor')
    const result = compileRoomsText(layout.text)
    expect(result.problems).toEqual([])
    const toilet = layout.rooms.find((p) => p.name === 'Aseo accesible')!
    expect(Math.min(toilet.width, toilet.depth)).toBeGreaterThanOrEqual(1.5 - 1e-6)
    // Every room shares a wall with the sales floor.
    const sales = result.rooms.find((r) => r.name === 'Sala de ventas')!
    for (const other of result.rooms.filter((r) => r.id !== sales.id)) {
      const shared = result.plan!.walls.some((w) => {
        const rooms = result.plan!.rooms
        const a = rooms.find((r) => r.id === sales.id)!
        const b = rooms.find((r) => r.id === other.id)!
        return a.boundary.includes(w.id) && b.boundary.includes(w.id)
      })
      expect(shared).toBe(true)
    }
  })
})

describe('the figures a layout reads off its rooms', () => {
  it('finds the main space only when one room is at least the others together and no corridor is asked', () => {
    expect(mainSpace(SHOP, null)).toBe(0)
    expect(mainSpace(SHOP, room('Pasillo', 8, 'corridor'))).toBeNull()
    expect(mainSpace([room('A', 10), room('B', 9), room('C', 8)], null)).toBeNull()
    expect(mainSpace([room('A', 30), room('B', 9)], null)).toBeNull()
  })

  it('reads an accessible room from its name in several languages', () => {
    expect(namedAccessible('Aseo accesible')).toBe(true)
    expect(namedAccessible('Accessible WC')).toBe(true)
    expect(namedAccessible('Baño adaptado')).toBe(true)
    expect(namedAccessible('Toilettes PMR')).toBe(true)
    expect(namedAccessible('Aseo')).toBe(false)
    expect(narrowestOf('Aseo', 1.8)).toBe(1.8)
    expect(narrowestOf('Aseo', null)).toBeNull()
    expect(narrowestOf('Aseo accesible', null)).toBe(1.5)
  })

  it('widens a narrow room in a row, the others giving way in proportion', () => {
    const out = widened([6, 1, 3], [0, 1.5, 0])
    expect(out[1]).toBeCloseTo(1.5, 6)
    expect(out.reduce((s, v) => s + v, 0)).toBeCloseTo(10, 6)
    expect(widened([1, 1], [1.5, 1.5])).toEqual([1, 1])
  })

  it('drops accents from ids', () => {
    const used = new Set<string>()
    expect(slug('Almacén', used)).toBe('almacen')
    expect(slug('Baño', used)).toBe('bano')
    expect(slug('Almacen', used)).toBe('almacen-2')
  })
})
