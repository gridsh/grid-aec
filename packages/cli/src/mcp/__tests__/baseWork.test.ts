/**
 * CMD-85: a fit-out that changes its base's walls, doors and rooms as its own work, reads the
 * base's rooms it does not replace, and stands on a base that has a base of its own. The base
 * files are only ever read.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'

/** Phase 1: a shell of two rooms, a door between them and one in. */
const PHASE_1 = {
  version: '1',
  walls: [
    { id: 's1', start: [0, 0], end: [8, 0], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's2', start: [8, 0], end: [8, 5], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's3', start: [8, 5], end: [0, 5], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 's4', start: [0, 5], end: [0, 0], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 'mid', start: [4, 0], end: [4, 5], thickness: 0.1, height: 3, kind: 'partition' },
  ],
  rooms: [
    { id: 'west', name: 'West', use: 'office', boundary: ['s1', 'mid', 's3', 's4'] },
    { id: 'east', name: 'East', use: 'office', boundary: ['s1', 's2', 's3', 'mid'] },
  ],
  openings: [
    { id: 'entrance', wall: 's1', type: 'door', offset: 1, width: 1, height: 2.1 },
    { id: 'between', wall: 'mid', type: 'door', offset: 2, width: 0.8, height: 2.1 },
  ],
}

/** Phase 2 on phase 1: a store cut off the east room, its own wall and door. */
const PHASE_2 = {
  version: '1',
  base: 'phase1.json',
  walls: [{ id: 'p2', start: [6, 0], end: [6, 5], thickness: 0.1, height: 3, kind: 'partition' }],
  rooms: [
    { id: 'east', name: 'East', use: 'office', boundary: ['s1', 'p2', 's3', 'mid'] },
    { id: 'store', name: 'Store', use: 'storage', boundary: ['s1', 's2', 's3', 'p2'] },
  ],
  openings: [{ id: 'store-door', wall: 'p2', type: 'door', offset: 2, width: 0.8, height: 2.1 }],
}

/** Phase 3 on phase 2: states nothing yet. */
const PHASE_3 = { version: '1', base: 'phase2.json', walls: [], rooms: [], openings: [] }

let b: Bench
const files: Record<string, string> = {}
beforeAll(() => {
  b = bench({ 'phase1.json': PHASE_1, 'phase2.json': PHASE_2, 'phase3.json': PHASE_3, 'fit.json': { ...PHASE_3, base: 'phase1.json' } })
  for (const file of ['phase1.json', 'phase2.json']) files[file] = readFileSync(join(b.folder, file), 'utf8')
})
afterAll(() => b.close())

/** Neither base file has changed. */
const basesUntouched = (): void => {
  for (const [file, text] of Object.entries(files)) expect(readFileSync(join(b.folder, file), 'utf8')).toBe(text)
}

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

const onDisk = (file: string): { walls: Record<string, unknown>[]; openings: Record<string, unknown>[]; rooms: Record<string, unknown>[] } => JSON.parse(readFileSync(join(b.folder, file), 'utf8'))
const loaded = (file: string): ReturnType<typeof loadPlan> => loadPlan(openProject(b.folder, b.folder, 'project'), file)

describe('a base with a base of its own (CMD-85)', () => {
  it('reads phase 1 and phase 2 as they stand after their own work, as existing', () => {
    const plan = loaded('phase3.json')
    expect(plan.issues.filter((issue) => issue.severity === 'error')).toEqual([])
    const walls = new Map(plan.plan.walls.map((w) => [w.id, w.phase]))
    expect(Object.fromEntries(walls)).toEqual({ p2: 'existing', s1: 'existing', s2: 'existing', s3: 'existing', s4: 'existing', mid: 'existing' })
    expect(plan.plan.rooms.map((r) => [r.id, r.phase]).sort()).toEqual([['east', 'existing'], ['store', 'existing'], ['west', 'existing']])
    expect([...plan.base!.walls].sort()).toEqual(['mid', 'p2', 's1', 's2', 's3', 's4'])
  })

  it('checks and measures the fit-out of a fit-out', async () => {
    const areas = await ok('grid_areas', { plan: 'phase3.json' })
    const ids = (areas.data!['floors'] as { rooms: { id: string }[] }[]).flatMap((f) => f.rooms.map((r) => r.id)).sort()
    expect(ids).toEqual(['east', 'store', 'west'])
    await ok('grid_check', { plan: 'phase3.json' })
    basesUntouched()
  })

  it('refuses a chain that comes back round, naming it, and writes nothing', async () => {
    b.write('loop-a.json', { ...PHASE_3, base: 'loop-b.json' })
    b.write('loop-b.json', { ...PHASE_3, base: 'loop-a.json' })
    const reply = await b.call('grid_check', { plan: 'loop-a.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('comes back to "loop-a.json"')
    b.write('self.json', { ...PHASE_3, base: 'self.json' })
    const self = await b.call('grid_check', { plan: 'self.json' })
    expect(self.isError).toBe(true)
    expect(self.text).toContain('comes back to "self.json"')
  })
})

describe('a fit-out changing its base as its own work (CMD-85)', () => {
  it('widens a base door: the old one kept as demolished, the new one in its place, in the fit-out only', async () => {
    const reply = await ok('grid_change_opening', { plan: 'fit.json', opening: 'entrance', width: 1.2 })
    expect(reply.text).toContain('is not changed')
    const file = onDisk('fit.json')
    const doors = Object.fromEntries(file.openings.map((o) => [o['id'], [o['phase'], o['width']]]))
    expect(doors).toEqual({ entrance: ['new', 1.2], 'entrance-before': ['demolished', 1] })
    const plan = loaded('fit.json').plan
    expect(plan.openings.filter((o) => o.id === 'entrance')).toHaveLength(1)
    basesUntouched()
  })

  it('takes out a base door as demolished', async () => {
    await ok('grid_change_opening', { plan: 'fit.json', opening: 'between', remove: true })
    const between = onDisk('fit.json').openings.find((o) => o['id'] === 'between')
    expect(between?.['phase']).toBe('demolished')
    basesUntouched()
  })

  it('knocks two base rooms into one: the base wall demolished, the rooms as they stood kept', async () => {
    b.write('knock.json', { ...PHASE_3, base: 'phase1.json' })
    await ok('grid_merge_rooms', { plan: 'knock.json', room: 'west', with: 'east' })
    const file = onDisk('knock.json')
    expect(file.walls.find((w) => w['id'] === 'mid')?.['phase']).toBe('demolished')
    const plan = loaded('knock.json')
    expect(plan.issues.filter((issue) => issue.severity === 'error')).toEqual([])
    const after = plan.plan.rooms.filter((r) => r.phase !== 'demolished').map((r) => r.id)
    expect(after).toEqual(['west'])
    basesUntouched()
  })

  it('still refuses a correction that would reach the base, naming it', async () => {
    const before = readFileSync(join(b.folder, 'phase3.json'), 'utf8')
    const reply = await b.call('grid_change_opening', { plan: 'phase3.json', opening: 'store-door', width: 1, correction: true })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('"store-door"')
    expect(readFileSync(join(b.folder, 'phase3.json'), 'utf8')).toBe(before)
    basesUntouched()
  })
})
