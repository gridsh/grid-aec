import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/** SHT-14: the name on a rooms text's `plan` line stays in the plan and reaches the sheet, the IFC and the read-back. */

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

async function written(): Promise<Bench> {
  const b = bench({})
  made.push(b)
  expect((await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FLAT })).isError).toBe(false)
  return b
}

describe('the plan keeps its name', () => {
  it('stores the name of the plan line, and reads it back', async () => {
    const b = await written()
    expect((JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { name?: string }).name).toBe('Two-bedroom flat')
    const back = await b.call('grid_describe', { plan: 'plan.json', as: 'rooms' })
    expect(back.text).toContain('plan "Two-bedroom flat"')
  })

  it('keeps the name when a later rooms text has no plan line', async () => {
    const b = await written()
    const again = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FLAT.replace(/^plan .*\n/m, ''), replace: true })
    expect(again.isError, again.text).toBe(false)
    expect((JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { name?: string }).name).toBe('Two-bedroom flat')
  })

  it('names the IFC project file with it, not with the file name', async () => {
    const b = await written()
    const exported = await b.call('grid_export', { plan: 'plan.json', format: 'ifc' })
    expect(exported.isError, exported.text).toBe(false)
    const ifc = readFileSync(join(b.folder, 'exports', 'plan.ifc'), 'utf8')
    expect(ifc).toContain("FILE_NAME('Two-bedroom flat'")
  })
})
