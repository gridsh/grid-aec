/**
 * WRT-98: squaring can turn a tilted scan onto the page or a given angle, and the answer says
 * which it did. Without either it keeps the plan's own main directions, as before.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/** A 6 × 4 m room turned `degrees` on the page about its corner, its walls a little noisy. */
const tilted = (degrees: number): Record<string, unknown> => {
  const a = (degrees * Math.PI) / 180
  const at = (x: number, y: number): [number, number] => [Math.round((x * Math.cos(a) - y * Math.sin(a)) * 1e4) / 1e4, Math.round((x * Math.sin(a) + y * Math.cos(a)) * 1e4) / 1e4]
  return {
    version: '1',
    units: 'm',
    walls: [
      { id: 's', start: at(0, 0), end: at(6, 0.03), thickness: 0.2, kind: 'exterior' },
      { id: 'e', start: at(6, 0.03), end: at(6.02, 4), thickness: 0.2, kind: 'exterior' },
      { id: 'n', start: at(6.02, 4), end: at(0, 4.02), thickness: 0.2, kind: 'exterior' },
      { id: 'w', start: at(0, 4.02), end: at(0, 0), thickness: 0.2, kind: 'exterior' },
    ],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'd', wall: 's', type: 'door', offset: 2, width: 0.9, height: 2.1 }],
    marks: ['s', 'e', 'n', 'w'].map((id) => ({ part: 'wall', id, source: 'scanned', tolerance: 0.02 })),
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'tilt.json': tilted(2.9) })
})
afterAll(() => b.close())

type Wall = { id: string; start: number[]; end: number[] }
const walls = (name: string): Wall[] => JSON.parse(readFileSync(join(b.folder, name), 'utf8')).walls
/** Degrees a wall lies from the page's x axis, folded to (-45, 45]. */
const bearing = (w: Wall): number => {
  const d = (Math.atan2(w.end[1]! - w.start[1]!, w.end[0]! - w.start[0]!) * 180) / Math.PI
  return ((((d + 45) % 90) + 90) % 90) - 45
}

describe('squaring onto the page (WRT-98)', () => {
  it('keeps the plan\'s own directions when not asked: it stays off the page', async () => {
    const reply = await b.call('grid_square_scan', { plan: 'tilt.json', out: 'own.json' })
    expect(reply.isError, reply.text).toBe(false)
    for (const w of walls('own.json')) expect(bearing(w)).toBeGreaterThan(2.5)
    expect(reply.text).toMatch(/onto the plan's main directions/)
  })

  it('turns the whole plan onto the page and says so', async () => {
    const reply = await b.call('grid_square_scan', { plan: 'tilt.json', to_page: true, out: 'page.json' })
    expect(reply.isError, reply.text).toBe(false)
    for (const w of walls('page.json')) expect(Math.abs(bearing(w))).toBeLessThan(0.01)
    expect(reply.text).toMatch(/onto the page, the plan turned 2\.\d\d° clockwise as a whole/)
    const check = await b.call('grid_check', { plan: 'page.json' })
    expect(check.text).not.toMatch(/wall\/short|wall\/gap|room\/unclosed/)
    // The room keeps its size: about 6 by 4 m.
    const [s, e] = [walls('page.json').find((w) => w.id === 's')!, walls('page.json').find((w) => w.id === 'e')!]
    expect(Math.hypot(s.end[0]! - s.start[0]!, s.end[1]! - s.start[1]!)).toBeCloseTo(6, 1)
    expect(Math.hypot(e.end[0]! - e.start[0]!, e.end[1]! - e.start[1]!)).toBeCloseTo(4, 1)
  })

  it('turns onto a given angle, taken to a quarter turn', async () => {
    const reply = await b.call('grid_square_scan', { plan: 'tilt.json', to_angle: 100, out: 'ten.json' })
    expect(reply.isError, reply.text).toBe(false)
    for (const w of walls('ten.json')) expect(Math.abs(bearing(w) - 10)).toBeLessThan(0.01)
    expect(reply.text).toMatch(/onto 100° from the page's x axis/)
  })

  it('refuses both to_page and to_angle', async () => {
    const reply = await b.call('grid_square_scan', { plan: 'tilt.json', to_page: true, to_angle: 5, out: 'x.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toMatch(/to_page or to_angle, not both/)
  })
})
