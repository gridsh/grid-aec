import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-3: the tools that change a plan, on the flat the edit lab uses: what a rename says about the
 * checks it moves, a side moved to a size with its output in another file, and a merge that cannot
 * be made, which writes nothing.
 */

const flat = JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/edits/flat-v00.json'), 'utf8')) as Record<string, unknown>
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

function project(): Bench {
  const b = bench({ 'plan.json': flat })
  made.push(b)
  return b
}

describe('the edit tools', () => {
  it('renames a room of the project\'s plan and says which checks now apply differently', async () => {
    const b = project()
    const ran = await b.call('grid_rename_room', { plan: 'plan.json', room: 'bed2', name: 'Study', use: 'other' })
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text.split('\n').slice(0, 2)).toEqual(['Renamed "Bedroom 2" to "Study".', '"Study" is used as other now, not bedroom.'])
    expect(ran.text).not.toContain(b.folder)
    const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { rooms: Array<{ id: string; name: string; use: string }> }
    expect(plan.rooms.find((r) => r.id === 'bed2')).toMatchObject({ name: 'Study', use: 'other' })
  })

  it('takes a number option as metres, and writes to out', async () => {
    const b = project()
    const ran = await b.call('grid_move_room_side', { plan: 'plan.json', room: 'kitchen', side: 'south', to: 4, out: 'deeper.json' })
    expect(ran.isError, ran.text).toBe(false)
    const data = ran.data as { written: string; couldNotKeep: string[] }
    expect(data.written).toBe('deeper.json')
    expect(data.couldNotKeep).toHaveLength(1)
  })

  it('refuses a change it cannot make in one line, and writes nothing', async () => {
    const b = project()
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const ran = await b.call('grid_merge_rooms', { plan: 'plan.json', room: 'living', with: 'bath' })
    expect(ran.isError).toBe(true)
    expect(ran.text).toMatch(/do not share a wall/)
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
  })
})
