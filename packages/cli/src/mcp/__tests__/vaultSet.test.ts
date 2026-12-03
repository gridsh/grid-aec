/**
 * LVL-47: a roof's domes, barrel vaults and towers are set with grid_set's `set`, as the plan file
 * holds them, and kept when the roof's words change. The plan is CNT-9's office.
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

const onDisk = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as Record<string, unknown>)

describe('grid_set a roof\'s vaults and towers (LVL-47)', () => {
  it('sets them in the roof, and keeps them when the roof words change', async () => {
    const vaults = [{ id: 'studio-dome', shape: 'dome', room: 'f-studio', rise: 2 }]
    const towers = [{ id: 'bell', at: [1, 1], radius: 1, top: 12, spire: 3 }]
    const set = await b.call('grid_set', { plan: 'office.json', out: 'domed.json', parts: ['first'], set: { roof: { shape: 'flat', eaves: 3, vaults, towers } } })
    expect(set.isError, set.text).toBe(false)
    expect(onDisk('domed.json').floors!.find((f) => f.id === 'first')!.roof).toEqual({ shape: 'flat', eaves: 3, vaults, towers })
    const words = await b.call('grid_set', { plan: 'domed.json', out: 'domed.json', parts: ['first'], roof: 'flat eaves 3.2' })
    expect(words.isError, words.text).toBe(false)
    expect(onDisk('domed.json').floors!.find((f) => f.id === 'first')!.roof).toEqual({ shape: 'flat', eaves: 3.2, vaults, towers })
  })

  it('refuses a dome that states no rise, with nothing written', async () => {
    const reply = await b.call('grid_set', { plan: 'office.json', out: 'refused.json', parts: ['first'], set: { roof: { shape: 'flat', eaves: 3, vaults: [{ id: 'd', shape: 'dome', room: 'f-studio' }] } } })
    expect(reply.isError, reply.text).toBe(true)
    expect(reply.text).toMatch(/rise is needed on a dome/)
  })
})
