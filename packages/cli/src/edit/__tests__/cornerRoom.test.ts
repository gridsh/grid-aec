/**
 * WRT-101: grid_split_room with `corner` cuts a room out of one corner of another room.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { factsOffice } from '@ongrid/floorplan/test-support/facts'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())

async function cut(args: Record<string, unknown>): Promise<{ plan: FloorPlan; text: string; isError: boolean }> {
  b?.close()
  b = bench({ 'p.json': factsOffice() })
  const reply = await b.call('grid_split_room', { plan: 'p.json', room: 'g-reception', new_room: 'g-store', new_name: 'Store', ...args })
  return { plan: parseFloorPlan(JSON.parse(readFileSync(join(b.folder, 'p.json'), 'utf8'))), text: reply.text, isError: reply.isError }
}

describe('a room cut out of a corner (WRT-101)', () => {
  for (const corner of ['ne', 'nw', 'se', 'sw']) {
    it(`takes the ${corner} corner and leaves the rest an L`, async () => {
      const { plan, text, isError } = await cut({ corner, size: 1.2, depth: 1.5 })
      expect(isError, text).toBe(false)
      const store = plan.rooms.find((r) => r.id === 'g-store')!
      const rest = plan.rooms.find((r) => r.id === 'g-reception')!
      expect(store.boundary.length).toBeGreaterThanOrEqual(4)
      expect(rest.boundary.length).toBeGreaterThanOrEqual(6)
      expect(text).toMatch(/1\.20 m east-west by 1\.50 m north-south/)
      expect(text).toMatch(/1\.80 m²/)
      expect(plan.walls.filter((w) => w.id.startsWith('g-store-'))).toHaveLength(2)
      expect(plan.openings.some((o) => o.id.startsWith('door-g-store'))).toBe(true)
    })
  }

  it('says no door or window moved when none falls in the corner room, and adds none with door_width 0', async () => {
    const { plan, text, isError } = await cut({ corner: 'ne', size: 1.2, depth: 1.5, door_width: 0 })
    expect(isError, text).toBe(false)
    expect(plan.openings.some((o) => o.id.startsWith('door-g-store'))).toBe(false)
    expect(text).toMatch(/now belongs to|falls in/)
  })

  it('names the doors and windows that now belong to the corner room', async () => {
    const lines: string[] = []
    for (const corner of ['ne', 'nw', 'se', 'sw']) {
      const { text, isError } = await cut({ corner, size: 3, depth: 3, door_width: 0 })
      if (!isError) lines.push(...text.split('\n').filter((l) => /now belongs to/.test(l)))
    }
    expect(lines.length).toBeGreaterThan(0)
  })

  it('keeps the areas adding up: the rest, the corner room and the walls between', async () => {
    const { text } = await cut({ corner: 'nw', size: 1.2, depth: 1.5, door_width: 0 })
    const m = /: ([\d.]+) → ([\d.]+) m²; new room "Store": ([\d.]+) m²/.exec(text)
    expect(m, text).not.toBeNull()
    const lost = Number(m![1]) - Number(m![2]) - Number(m![3])
    expect(lost).toBeGreaterThan(0)
    expect(lost).toBeLessThan(0.5)
  })

  it('refuses both a side and a corner, or neither', async () => {
    expect((await cut({ side: 'north', corner: 'ne', size: 1, depth: 1 })).isError).toBe(true)
    expect((await cut({ size: 1 })).isError).toBe(true)
  })

  it('refuses a corner with no depth, a side with a depth and a door placed by side', async () => {
    expect((await cut({ corner: 'ne', size: 1 })).isError).toBe(true)
    expect((await cut({ side: 'north', size: 1, depth: 1 })).isError).toBe(true)
    expect((await cut({ corner: 'ne', size: 1, depth: 1, door_from: 'south' })).isError).toBe(true)
  })

  it('refuses a corner that leaves the rest too small', async () => {
    const { text, isError } = await cut({ corner: 'sw', size: 50, depth: 1 })
    expect(isError).toBe(true)
    expect(text).toMatch(/Each part needs more than/)
  })
})
