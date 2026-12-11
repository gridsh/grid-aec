/**
 * WRT-113: a shop's first layout from a Spanish brief through grid_write_rooms: its footprint kept,
 * no hall added when every room opens off the sales floor, what Grid adds named in Spanish and the
 * plan's language recorded, the accessible toilet at least the brief's turning circle wide and ids
 * with no broken accents.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from '../../mcp/__tests__/replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const wish = (name: string, use: string, area: number, more: Record<string, unknown> = {}): Record<string, unknown> => ({ name, use, area, level: 'must', source: 'assumed', ...more })
const SHOP = [wish('Sala de ventas', 'retail', 85), wish('Almacén', 'storage', 14), wish('Aseo accesible', 'toilet', 4.5), wish('Oficina', 'office', 7)]

type Plan = { walls: Array<{ start: number[]; end: number[]; thickness: number }>; rooms: Array<{ id: string; name: string; use?: string }>; display?: { language?: string } }
const planOf = (folder: string): Plan => JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8')) as Plan

describe('a shop laid out round its sales floor', () => {
  it('keeps a 12 x 10 m footprint with no hall, clean ids, a wide enough toilet and the plan in Spanish', async () => {
    b = bench({})
    const brief = await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: SHOP, footprint: { width: 12, depth: 10, level: 'must', source: 'assumed' } } })
    expect(brief.isError, brief.text).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy' })
    expect(done.isError, done.text).toBe(false)
    const plan = planOf(b.folder)
    const xs = plan.walls.flatMap((w) => [w.start[0]!, w.end[0]!])
    const ys = plan.walls.flatMap((w) => [w.start[1]!, w.end[1]!])
    expect(Math.max(...xs) - Math.min(...xs) + 0.3).toBeCloseTo(12, 4)
    expect(Math.max(...ys) - Math.min(...ys) + 0.3).toBeCloseTo(10, 4)
    expect(plan.rooms.some((r) => r.use === 'corridor')).toBe(false)
    expect(plan.rooms.map((r) => r.id)).toContain('almacen')
    expect(plan.display?.language).toBe('es')
    const rooms = (done.data?.['layout'] as { rooms: string }).rooms
    const toilet = /^room aseo-accesible "Aseo accesible" toilet (\S+) x (\S+) /m.exec(rooms)!
    expect(Math.min(Number(toilet[1]), Number(toilet[2]))).toBeGreaterThanOrEqual(1.5 - 1e-6)
  })

  it('keeps a room at least the turning circle the brief asks of it, and names the hall it adds in the plan language', async () => {
    b = bench({})
    const flat = [wish('Salón', 'living', 20), wish('Cocina', 'kitchen', 9), wish('Dormitorio', 'bedroom', 12), wish('Baño', 'bathroom', 4, { diameter: 1.8 })]
    expect((await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: flat } })).isError).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy' })
    expect(done.isError, done.text).toBe(false)
    const rooms = (done.data?.['layout'] as { rooms: string }).rooms
    expect(rooms).toMatch(/^room pasillo "Pasillo" corridor /m)
    const bath = /^room bano "Baño" bathroom (\S+) x (\S+)/m.exec(rooms)!
    expect(Math.min(Number(bath[1]), Number(bath[2]))).toBeGreaterThanOrEqual(1.8 - 1e-6)
  })
})
