/**
 * SHT-66: grid_write_brief takes renders, as the brief file does: false keeps the 3D still and
 * views off every sheet; true is the same as leaving it out.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { bench, type Bench } from './replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const ROOMS = [{ name: 'Kitchen', area: 12, level: 'should', source: 'assumed' }]

function kept(folder: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(folder, 'house.brief.json'), 'utf8')) as Record<string, unknown>
}

describe('grid_write_brief and renders', () => {
  it('writes renders: false into the brief beside the plan', async () => {
    b = bench({ 'house.json': twoFloorHouse() as unknown as Record<string, unknown> })
    const reply = await b.call('grid_write_brief', { plan: 'house.json', brief: { rooms: ROOMS, renders: false } })
    expect(reply.isError, reply.text).toBe(false)
    expect(kept(b.folder)['renders']).toBe(false)
  })

  it('keeps renders: true out of the file, the same as leaving it out', async () => {
    b = bench({ 'house.json': twoFloorHouse() as unknown as Record<string, unknown> })
    const reply = await b.call('grid_write_brief', { plan: 'house.json', brief: { rooms: ROOMS, renders: true } })
    expect(reply.isError, reply.text).toBe(false)
    expect(kept(b.folder)['renders']).toBeUndefined()
  })

  it('refuses renders that is not a boolean as one line, and writes the rest', async () => {
    b = bench({ 'house.json': twoFloorHouse() as unknown as Record<string, unknown> })
    const reply = await b.call('grid_write_brief', { plan: 'house.json', brief: { rooms: ROOMS, renders: 'no' } })
    expect(reply.isError, reply.text).toBe(false)
    const refused = (reply.data as { refused: { where: string }[] }).refused
    expect(refused.map((r) => r.where)).toEqual(['renders'])
    expect(kept(b.folder)['renders']).toBeUndefined()
    expect((kept(b.folder)['rooms'] as unknown[]).length).toBe(1)
  })

  it('adds renders: false to the brief kept', async () => {
    b = bench({ 'house.json': twoFloorHouse() as unknown as Record<string, unknown> })
    await b.call('grid_write_brief', { plan: 'house.json', brief: { rooms: ROOMS } })
    const reply = await b.call('grid_write_brief', { plan: 'house.json', add: { renders: false } })
    expect(reply.isError, reply.text).toBe(false)
    expect(kept(b.folder)['renders']).toBe(false)
  })
})
