import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from './replay/harness'

/** WRT-110: `grid_start_homes`, typical homes started from their kind and size, several in one call. */

describe('homes started from their kind and size through the tool server', () => {
  let b: Bench
  beforeAll(() => {
    b = bench({})
  })
  afterAll(() => b.close())

  it('writes several plans in one call, each with its rooms text beside it', async () => {
    const done = await b.call('grid_start_homes', {
      homes: [
        { plan: 'type-a.json', kind: 'townhouse', storeys: 2, width: '20ft', beds: 2, baths: 2.5, garage: 1, garage_at: 'front' },
        { plan: 'type-b.json', kind: 'detached', beds: 4, baths: 3, garage: 2, width: '13' },
        { plan: 'type-c.json', kind: 'flat', beds: 1 },
      ],
    })
    expect(done.isError, done.text).toBe(false)
    expect(done.data!['homes']).toEqual([
      expect.objectContaining({ plan: 'type-a.json', roomsFile: 'type-a.rooms', kind: 'townhouse', storeys: 2, assumed: [], written: true }),
      expect.objectContaining({ plan: 'type-b.json', roomsFile: 'type-b.rooms', kind: 'detached', storeys: 2, assumed: ['2 storeys, as none were asked for.'] }),
      expect.objectContaining({ plan: 'type-c.json', kind: 'flat', storeys: 1 }),
    ])
    const text = readFileSync(join(b.folder, 'type-a.rooms'), 'utf8')
    expect(text).toContain('room garage "Garage" garage 11ft4in x 20ft at 0,0')
    const plan = JSON.parse(readFileSync(join(b.folder, 'type-a.json'), 'utf8')) as { rooms: { id: string }[]; written: { text: string } }
    expect(plan.rooms.map((r) => r.id)).toEqual(expect.arrayContaining(['garage', 'living', 'kitchen', 'wc', 'bed1', 'bed2', 'ensuite', 'bath']))
    // The rooms text written beside the plan writes it again, unchanged.
    const again = await b.call('grid_write_rooms', { plan: 'type-a.json', roomsFile: 'type-a.rooms' })
    expect(again.isError, again.text).toBe(false)
    expect(again.data!['verdict']).toContain('is the same building as the plan before')
  })

  it('refuses a file already there, and a home too narrow, writing nothing', async () => {
    const there = await b.call('grid_start_homes', { homes: [{ plan: 'type-a.json', kind: 'townhouse' }] })
    expect(there.isError).toBe(true)
    expect(there.text).toContain('there already')
    const narrow = await b.call('grid_start_homes', { homes: [{ plan: 'new-1.json', kind: 'bungalow' }, { plan: 'new-2.json', kind: 'townhouse', width: '14ft', garage: 1 }] })
    expect(narrow.isError).toBe(true)
    expect(narrow.text).toContain('home 2 of homes (new-2.json): A townhouse 14ft wide is too narrow')
    expect(() => readFileSync(join(b.folder, 'new-1.json'), 'utf8')).toThrow()
  })

  it('answers with the rooms text and writes nothing on a dry run', async () => {
    const dry = await b.call('grid_start_homes', { homes: [{ plan: 'dry.json', kind: 'bungalow', beds: 2, baths: 1 }], dry_run: true })
    expect(dry.isError, dry.text).toBe(false)
    expect((dry.data!['texts'] as string[])[0]).toContain('floor ground "Ground floor" level 0')
    expect(() => readFileSync(join(b.folder, 'dry.json'), 'utf8')).toThrow()
  })
})
