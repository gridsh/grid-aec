/**
 * WRT-102: grid_rename_id changes a part's id and every place the plan names it, answers as every
 * change does, and is undone as every change is. The plan is CNT-9's office.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { factsOffice } from '@ongrid/floorplan/test-support/facts'
import { bench, type Bench } from './replay/harness'

let b: Bench
beforeAll(() => {
  b = bench({ 'office.json': factsOffice() })
})
afterAll(() => b.close())

const onDisk = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))

describe('grid_rename_id (WRT-102)', () => {
  it('renames a wall and the rooms and openings that name it, and says how many', async () => {
    const before = onDisk('office.json')
    const named = before.rooms.filter((r) => r.boundary.includes('gs')).length + before.openings.filter((o) => o.wall === 'gs').length
    const reply = await b.call('grid_rename_id', { plan: 'office.json', out: 'renamed.json', id: 'gs', to: 'g-south' })
    expect(reply.isError, reply.text).toBe(false)
    const after = onDisk('renamed.json')
    expect(after.walls.some((w) => w.id === 'gs')).toBe(false)
    expect(after.walls.find((w) => w.id === 'g-south')).toMatchObject({ start: before.walls.find((w) => w.id === 'gs')!.start })
    expect(after.rooms.filter((r) => r.boundary.includes('g-south')).length + after.openings.filter((o) => o.wall === 'g-south').length).toBe(named)
    expect(JSON.stringify(after)).not.toMatch(/"gs"/)
    expect(reply.data!['renamed']).toEqual({ kind: 'wall', from: 'gs', to: 'g-south', moved: named })
    expect(reply.text).toContain('Renamed the wall "gs" to "g-south"')
    expect(reply.text).toContain('Wrote "renamed.json".')
  })

  it('renames a room, an opening and leaves the rest of the plan as it was', async () => {
    const room = await b.call('grid_rename_id', { plan: 'office.json', out: 'room.json', id: 'g-reception', to: 'reception' })
    expect(room.isError, room.text).toBe(false)
    const open = await b.call('grid_rename_id', { plan: 'room.json', out: 'both.json', id: 'd-entry', to: 'door-front' })
    expect(open.isError, open.text).toBe(false)
    const before = onDisk('office.json')
    const after = onDisk('both.json')
    expect(after.rooms.map((r) => r.id)).toEqual(before.rooms.map((r) => (r.id === 'g-reception' ? 'reception' : r.id)))
    expect(after.openings.map((o) => o.id)).toEqual(before.openings.map((o) => (o.id === 'd-entry' ? 'door-front' : o.id)))
    expect(after.walls).toEqual(before.walls)
    expect(after.rooms.find((r) => r.id === 'reception')).toMatchObject({ name: 'Reception', number: 'G.01' })
  })

  it('refuses with nothing written an id that is taken, one nothing has, or a missing kind', async () => {
    const taken = await b.call('grid_rename_id', { plan: 'office.json', out: 'refused.json', id: 'gs', to: 'gn' })
    expect(taken.isError).toBe(true)
    expect(taken.text).toMatch(/already another wall's.*Nothing was written/s)
    const none = await b.call('grid_rename_id', { plan: 'office.json', out: 'refused.json', id: 'gz', to: 'x' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('No room, wall, opening or item')
    const wrong = await b.call('grid_rename_id', { plan: 'office.json', out: 'refused.json', id: 'gs', to: 'x', kind: 'room' })
    expect(wrong.isError).toBe(true)
    expect(() => readFileSync(join(b.folder, 'refused.json'))).toThrow()
  })

  it('is undone by grid_undo', async () => {
    const plan = 'undo.json'
    b.write(plan, factsOffice())
    const done = await b.call('grid_rename_id', { plan, id: 'gn', to: 'g-north' })
    expect(done.isError, done.text).toBe(false)
    expect(onDisk(plan).walls.some((w) => w.id === 'g-north')).toBe(true)
    const undone = await b.call('grid_undo', { plan })
    expect(undone.isError, undone.text).toBe(false)
    expect(onDisk(plan).walls.some((w) => w.id === 'gn')).toBe(true)
  })

  it('is told by grid_set when it is asked to set an id', async () => {
    const reply = await b.call('grid_set', { plan: 'office.json', out: 'refused.json', parts: ['gs'], set: { id: 'south' } })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('grid_rename_id')
  })

  it('keeps a plan written rooms first rooms first: the stamp follows a room, and the read-back names it', async () => {
    const rooms = ['room hall "Hall" corridor 2.4 x 5 at 0,0', 'room living "Living" living 5 x 5 east of hall', 'door d0 between hall and living, centred, 0.8 wide', 'door front in hall south, centred, 0.9 wide, opens in'].join('\n')
    const written = await b.call('grid_write_rooms', { plan: 'written.json', rooms })
    expect(written.isError, written.text).toBe(false)
    const reply = await b.call('grid_rename_id', { plan: 'written.json', id: 'living', to: 'lounge' })
    expect(reply.isError, reply.text).toBe(false)
    const file = JSON.parse(readFileSync(join(b.folder, 'written.json'), 'utf8')) as { written: { boundaries: Record<string, string> } }
    expect(Object.keys(file.written.boundaries).sort()).toEqual(['hall', 'lounge'])
    const check = await b.call('grid_check', { plan: 'written.json' })
    expect(check.text).not.toContain('derived-edited')
    const back = await b.call('grid_describe', { plan: 'written.json', as: 'rooms' })
    expect(back.isError, back.text).toBe(false)
    expect(back.text).toContain('room lounge')
    expect(back.text).not.toContain('room living')
  })
})
