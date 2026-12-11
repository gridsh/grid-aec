import { readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-44: a plan an older writer wrote with a wall of no length (its two ends one point) is
 * written over with rooms text, and read back and written again, without Grid saying something
 * went wrong inside it.
 */

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

interface PlanFile {
  walls: Array<{ id: string; start: [number, number]; end: [number, number]; thickness: number; kind: string }>
  rooms: Array<{ id: string; boundary: string[] }>
  openings: Array<Record<string, unknown>>
}

/** The flat written from rooms text, then given a wall of no length in its first room's outline, with a door in it. */
async function older(): Promise<Bench> {
  const b = bench({})
  made.push(b)
  expect((await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FLAT })).isError).toBe(false)
  const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as PlanFile
  const at = plan.walls[0]!.start
  plan.walls.push({ id: 'z', start: [at[0], at[1]], end: [at[0], at[1]], thickness: 0.1, kind: 'interior' })
  plan.rooms[0]!.boundary.push('z')
  plan.openings.push({ id: 'dz', wall: 'z', type: 'door', offset: 0, width: 0.8, sill: 0, height: 2.1 })
  writeFileSync(join(b.folder, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
  return b
}

describe('a plan holding a wall with no length (WRT-44)', () => {
  it('is written over with replace=true, and nothing goes wrong inside Grid', async () => {
    const b = await older()
    const ran = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FLAT, replace: true })
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).not.toMatch(/inside Grid/i)
    const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as PlanFile
    expect(plan.walls.some((w) => w.id === 'z')).toBe(false)
  })

  it('reads back as rooms text naming the wall it leaves out, and that text is written', async () => {
    const b = await older()
    const back = await b.call('grid_describe', { plan: 'plan.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text).toContain('# Left out: wall "z" has no length')
    const ran = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: back.text })
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).not.toMatch(/inside Grid/i)
  })
})
