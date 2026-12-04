/**
 * CMD-82: the stages of the work on the refurbishment stand-in. Its phases are the first stage
 * (the kitchen and dining room made one); grid_set_stages files the study partition under the
 * second, which also takes the old living room out, and the old south window under the third.
 * CMD-138 (C39): the stages are kept in the plan itself; a stage file an older Grid kept beside it
 * is read until grid_set_stages moves it in.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { refurbishmentRaw } from '@ongrid/floorplan/test-support/phases'
import { bench, type Bench, type Reply } from './replay/harness'

let b: Bench
beforeAll(() => {
  b = bench({ 'refurb.json': refurbishmentRaw() })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

const roomIds = (data: Record<string, unknown>): string[] =>
  (data['floors'] as { rooms: { id: string }[] }[]).flatMap((f) => f.rooms.map((r) => r.id)).sort()

describe('grid_set_stages and grid_stages (CMD-82)', () => {
  it('says the plan has no stages before any are set', async () => {
    const reply = await ok('grid_stages', { plan: 'refurb.json' })
    expect(reply.text).toContain('The plan has no stages of work')
    expect(reply.data!['stages']).toEqual([])
    expect(await refused('grid_areas', { plan: 'refurb.json', stage: '2' })).toContain('no stages of work')
  })

  it('keeps the stages in the plan, as a change of it', async () => {
    await ok('grid_set_stages', {
      plan: 'refurb.json',
      stages: [
        { id: 'kitchen', name: 'Kitchen and dining', start: '2027-03-01', end: '2027-04-30' },
        { id: 'study', name: 'Study', start: '2027-05-01' },
        { id: 'windows', name: 'Windows' },
      ],
    })
    await ok('grid_set_stages', { plan: 'refurb.json', stage: 'study', builds: ['wst', 'living', 'study'], removes: ['living-old'] })
    const reply = await ok('grid_set_stages', { plan: 'refurb.json', stage: '3', removes: ['win-south-old'] })
    expect(reply.text).toContain('Kept 3 stages of the work in the plan.')
    expect(reply.data).toMatchObject({ kept: 'plan', file: 'refurb.json', written: 'refurb.json', moved: null })
    const stated = JSON.parse(readFileSync(join(b.folder, 'refurb.json'), 'utf8')) as { stages: Record<string, unknown>[] }
    expect(stated.stages).toEqual([
      { id: 'kitchen', name: 'Kitchen and dining', start: '2027-03-01', end: '2027-04-30' },
      { id: 'study', name: 'Study', start: '2027-05-01', builds: ['wst', 'living', 'study'], removes: ['living-old'] },
      { id: 'windows', name: 'Windows', removes: ['win-south-old'] },
    ])
    expect(existsSync(join(b.folder, 'refurb.stages.json'))).toBe(false)
    // Each write is a change in the plan's history, as every change is.
    expect(readFileSync(join(b.folder, 'refurb.history.jsonl'), 'utf8').trim().split('\n')).toHaveLength(3)
    expect((await ok('grid_stages', { plan: 'refurb.json' })).data).toMatchObject({ kept: 'plan', file: 'refurb.json' })
  })

  it('lists what each stage builds and takes out, and the area after each', async () => {
    const reply = await ok('grid_stages', { plan: 'refurb.json' })
    const stages = reply.data!['stages'] as { id: string; builds: string[]; removes: string[]; net: number }[]
    expect(stages.map((s) => s.id)).toEqual(['kitchen', 'study', 'windows'])
    expect(stages[0]!.builds).toContain('kitchen-dining')
    expect(stages[0]!.removes).toEqual(expect.arrayContaining(['wk', 'kitchen', 'dining']))
    expect(stages[0]!.removes).not.toContain('living-old')
    expect([...stages[1]!.builds].sort()).toEqual(['d-study', 'living', 'study', 'wst'])
    expect(stages[1]!.removes).toEqual(['living-old'])
    expect(stages[2]!.removes).toEqual(['win-south-old'])
    expect((reply.data!['before'] as { net: number }).net).toBeCloseTo(53.76, 2)
    // The study partition takes floor: the net area falls in stage 2 and not in stage 3.
    expect(stages[1]!.net).toBeLessThan(stages[0]!.net)
    expect(stages[2]!.net).toBeCloseTo(stages[1]!.net, 6)
    expect(reply.text).toContain('1. kitchen "Kitchen and dining" (2027-03-01 to 2027-04-30): builds')
  })

  it('refuses an id the plan does not have, and a part taken out before it is built, writing nothing', async () => {
    const before = readFileSync(join(b.folder, 'refurb.json'), 'utf8')
    expect(await refused('grid_set_stages', { plan: 'refurb.json', stage: 'study', builds: ['nowhere'] })).toContain('has no wall, opening or room "nowhere"')
    expect(await refused('grid_set_stages', { plan: 'refurb.json', stage: 'kitchen', removes: ['wst'] })).toContain('before stage "study" builds it')
    expect(await refused('grid_set_stages', { plan: 'refurb.json', stage: 'garden', builds: ['wst'] })).toContain('There is no stage "garden"')
    expect(readFileSync(join(b.folder, 'refurb.json'), 'utf8')).toBe(before)
  })
})

describe('the readers at a stage (CMD-82)', () => {
  it('grid_areas reads the building as a stage finds it and leaves it', async () => {
    const before = await ok('grid_areas', { plan: 'refurb.json', stage: 'study', state: 'before' })
    expect(roomIds(before.data!)).toEqual(['bath', 'kitchen-dining', 'living-old'])
    expect(before.text.split('\n')).toContain('Stage 2 of 3, "Study" (from 2027-05-01): read as its work finds the building and leaves it; existing stands before and after it, demolished is taken out in it, new is built in it.')
    expect(before.data!['stage']).toMatchObject({ id: 'study', number: 2, of: 3 })
    const after = await ok('grid_areas', { plan: 'refurb.json', stage: '2' })
    expect(roomIds(after.data!)).toEqual(['bath', 'kitchen-dining', 'living', 'study'])
    // The first stage alone: the study is not built yet.
    const first = await ok('grid_areas', { plan: 'refurb.json', stage: 'Kitchen and dining', state: 'after' })
    expect(roomIds(first.data!)).toEqual(['bath', 'kitchen-dining', 'living-old'])
  })

  it('grid_areas state=both gives the area table of one stage\'s work', async () => {
    const reply = await ok('grid_areas', { plan: 'refurb.json', stage: 'study', state: 'both' })
    const rooms = (reply.data!['work'] as { rooms: { id: string; phase: string }[] }).rooms
    expect(rooms.map((r) => [r.id, r.phase]).sort()).toEqual([['bath', 'existing'], ['kitchen-dining', 'existing'], ['living', 'new'], ['living-old', 'demolished'], ['study', 'new']])
  })

  it('grid_describe, grid_find and grid_schedule read the stage too', async () => {
    const described = await ok('grid_describe', { plan: 'refurb.json', stage: 'kitchen', state: 'before' })
    expect(described.text).toContain('Stage 1 of 3')
    const found = await ok('grid_find', { plan: 'refurb.json', stage: 'windows', kind: ['window'], where: ['phase = demolished'] })
    expect(JSON.stringify(found.data)).toContain('win-south-old')
    const schedule = await ok('grid_schedule', { plan: 'refurb.json', stage: 'windows', of: 'openings', format: 'csv' })
    expect(schedule.text.startsWith('Stage')).toBe(false)
    expect(schedule.data!['stage']).toMatchObject({ id: 'windows' })
  })

  it('refuses a stage the plan does not have, naming the ones it has', async () => {
    expect(await refused('grid_areas', { plan: 'refurb.json', stage: '7' })).toContain('The stages, in order: 1 kitchen ("Kitchen and dining"), 2 study ("Study"), 3 windows ("Windows")')
  })
})

describe('grid_diff stage (CMD-82)', () => {
  it('compares one stage\'s work, before it against after it', async () => {
    const reply = await ok('grid_diff', { plan: 'refurb.json', stage: 'study', picture: false })
    const changes = (reply.data!['changes'] as { text: string }[]).map((c) => c.text)
    expect(changes).toContain('Wall "wst" added, 4.00 m, by "Living room" and "Study"')
    // The first stage's work is not this stage's.
    expect(changes.some((c) => c.includes('"wk"'))).toBe(false)
    expect(reply.text).toContain('Stage 2 of 3, "Study"')
    expect(reply.data!['stage']).toMatchObject({ id: 'study' })
  })

  it('refuses stage with since', async () => {
    expect(await refused('grid_diff', { plan: 'refurb.json', stage: 'study', since: 'phase' })).toContain('leave out since, to and against')
  })
})

describe('stages an older Grid kept beside the plan (CMD-138)', () => {
  const older = {
    version: '1',
    stages: [
      { id: 'kitchen', name: 'Kitchen and dining', builds: [], removes: [] },
      { id: 'study', name: 'Study', builds: ['wst', 'living', 'study'], removes: ['living-old'] },
    ],
  }

  it('reads them from the stage file while the plan has none, then moves them into the plan', async () => {
    const b2 = bench({ 'old.json': refurbishmentRaw() })
    try {
      writeFileSync(join(b2.folder, 'old.stages.json'), `${JSON.stringify(older, null, 2)}\n`)
      const listed = await b2.call('grid_stages', { plan: 'old.json' })
      expect(listed.isError, listed.text).toBe(false)
      expect(listed.data).toMatchObject({ kept: 'beside', file: 'old.stages.json' })
      const areas = await b2.call('grid_areas', { plan: 'old.json', stage: 'study' })
      expect(areas.isError, areas.text).toBe(false)
      expect(roomIds(areas.data!)).toEqual(['bath', 'kitchen-dining', 'living', 'study'])

      const set = await b2.call('grid_set_stages', { plan: 'old.json', stages: [{ id: 'kitchen', name: 'Kitchen and dining' }, { id: 'study', name: 'Study', start: '2027-05-01' }] })
      expect(set.isError, set.text).toBe(false)
      expect(set.text).toContain('The stages now live in the plan; old.stages.json beside it is no longer read and is left as it was, for you to delete.')
      expect(set.data).toMatchObject({ kept: 'plan', moved: 'old.stages.json' })
      // The person's file stays as it was; the plan's own stages are read from now on.
      expect(JSON.parse(readFileSync(join(b2.folder, 'old.stages.json'), 'utf8'))).toEqual(older)
      expect((await b2.call('grid_stages', { plan: 'old.json' })).data).toMatchObject({ kept: 'plan', file: 'old.json' })
      const stated = JSON.parse(readFileSync(join(b2.folder, 'old.json'), 'utf8')) as { stages: { id: string; builds?: string[] }[] }
      expect(stated.stages.map((s) => s.id)).toEqual(['kitchen', 'study'])
      expect(stated.stages[1]!.builds).toEqual(['wst', 'living', 'study'])

      // The change is undone as any change is: the plan without its stages.
      const undone = await b2.call('grid_undo', { plan: 'old.json' })
      expect(undone.isError, undone.text).toBe(false)
      expect((JSON.parse(readFileSync(join(b2.folder, 'old.json'), 'utf8')) as Record<string, unknown>)['stages']).toBeUndefined()
    } finally {
      b2.close()
    }
  })

  it('reads the plan\'s own stages over a stage file beside it', async () => {
    const b3 = bench({ 'both.json': { ...refurbishmentRaw(), stages: [{ id: 'only', name: 'The one stage' }] } })
    try {
      writeFileSync(join(b3.folder, 'both.stages.json'), JSON.stringify(older))
      const listed = await b3.call('grid_stages', { plan: 'both.json' })
      expect(listed.isError, listed.text).toBe(false)
      expect((listed.data!['stages'] as { id: string }[]).map((s) => s.id)).toEqual(['only'])
      expect(listed.data).toMatchObject({ kept: 'plan', file: 'both.json' })
    } finally {
      b3.close()
    }
  })
})
