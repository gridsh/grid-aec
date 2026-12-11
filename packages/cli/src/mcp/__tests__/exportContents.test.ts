import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from './replay/harness'

/** VEW-102: grid_export says what a GLB holds, as the file itself says it. */

const house = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as Record<string, unknown>

interface Held {
  written: string
  bytes: number
  units: string
  upAxis: string
  bounds: { min: number[]; max: number[]; size: number[] } | null
  nodes: { total: number; byKind: Record<string, number> }
  materials: string[]
  leftOut: { count: number; byKind: Record<string, number> }
}

describe('grid_export says what a glb holds (VEW-102)', () => {
  const b = bench({ 'house.json': house })
  afterAll(() => b.close())

  it('answers with the bytes, unit, up axis, bounds, parts by kind and materials of the file', async () => {
    const reply = await b.call('grid_export', { plan: 'house.json', format: 'glb' })
    expect(reply.isError).toBe(false)
    const [held] = reply.data!['contents'] as Held[]
    const file = readFileSync(join(b.folder, 'exports', 'house.glb'))
    expect(held).toMatchObject({ written: 'exports/house.glb', bytes: file.byteLength, units: 'metres', upAxis: 'Y', leftOut: { count: 0, byKind: {} } })
    expect(held!.nodes.total).toBeGreaterThan(0)
    expect(held!.nodes.byKind['wall']).toBeGreaterThan(0)
    expect(held!.bounds!.size[1]).toBeGreaterThan(4)
    expect(held!.materials.length).toBeGreaterThan(0)
    expect(reply.text).toContain(`The GLB is ${file.byteLength} bytes, in metres, Y up.`)
  })

  it('writes the same record into the file, in asset.extras.gridContents', async () => {
    const reply = await b.call('grid_export', { plan: 'house.json', format: 'glb' })
    const file = readFileSync(join(b.folder, 'exports', 'house.glb'))
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8')) as { asset: { extras: { gridContents: Record<string, unknown> } } }
    const { written, ...answered } = (reply.data!['contents'] as Held[])[0]!
    expect(written).toBe('exports/house.glb')
    expect(json.asset.extras.gridContents).toEqual(answered)
  })

  it('answers no contents for a file that is not a glb', async () => {
    const reply = await b.call('grid_export', { plan: 'house.json', format: 'obj' })
    expect(reply.data!['contents']).toEqual([])
    expect(reply.text).not.toContain('The GLB is')
  })
})
