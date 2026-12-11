import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from '../../mcp/__tests__/replay/harness'

/**
 * The words grid_export refuses a GLB's pieces, doors and origin with (VEW-73, VEW-82, VEW-97).
 * What a whole building, a materials file and the other options write is read in
 * mcp/__tests__/exportTool.test.ts.
 */

const house = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as Record<string, unknown>

describe('grid_export refuses what a GLB cannot be written with', () => {
  const b = bench({ 'house.json': house })
  afterAll(() => b.close())

  it('a count of pieces it does not write (VEW-73)', async () => {
    const fraction = await b.call('grid_export', { plan: 'house.json', format: 'glb', arcSegments: 12.5 })
    expect(fraction).toMatchObject({
      isError: true,
      text: 'arcSegments "12.5" is not a number of pieces Grid writes: give a whole number from 3 to 1000, such as 32.',
    })
    for (const bad of [2, 1001, 'many']) {
      const run = await b.call('grid_export', { plan: 'house.json', format: 'glb', arcSegments: bad })
      expect(run).toMatchObject({ isError: true, text: 'arcSegments takes a number from 3 to 1000.' })
    }
  })

  it('a word for the doors it does not write (VEW-82)', async () => {
    const bad = await b.call('grid_export', { plan: 'house.json', format: 'glb', doors: 'ajar' })
    expect(bad).toMatchObject({ isError: true, text: 'doors takes one of closed, open, gaps, markers.' })
  })

  it('an origin and a model scale it cannot read, and writes the ones it can on the root node (VEW-97)', async () => {
    const bad = await b.call('grid_export', { plan: 'house.json', format: 'glb', origin: 'middle' })
    expect(bad.isError).toBe(true)
    expect(bad.text).toContain('use plan, centre, corner, door')
    const far = await b.call('grid_export', { plan: 'house.json', format: 'glb', modelScale: '1:5000' })
    expect(far.isError).toBe(true)
    expect(far.text).toContain('is not a scale Grid writes a model at')
    const run = await b.call('grid_export', { plan: 'house.json', format: 'glb', origin: 'centre', modelScale: '1:50' })
    expect(run.isError).toBe(false)
    const glb = readFileSync(join(b.folder, 'exports', 'house.glb'))
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { nodes: { name: string; scale?: number[]; extras?: { gridExport?: { scale: { as: string } } } }[] }
    const root = json.nodes.find((node) => node.name === 'building')!
    expect(root.scale).toEqual([0.02, 0.02, 0.02])
    expect(root.extras?.gridExport?.scale.as).toBe('1:50')
  })
})
