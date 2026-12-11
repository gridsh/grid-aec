import { readFileSync } from 'fs'
import { resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/** VEW-111: the 3D picture takes a side to look from, a tilt and a distance. */

const sample = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as unknown
let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': sample })
})
afterAll(() => b.close())

const view = (args: Record<string, unknown>) => b.call('grid_view', { plan: 'house.json', kind: '3d', ...args })
const cameraOf = (reply: { data: Record<string, unknown> | undefined }) => reply.data!['camera'] as { cut: string | null; position: number[] }

describe('a 3D view: the camera options', () => {
  it('draws a different picture for each option', async () => {
    const runs: Record<string, unknown>[] = [{}, { from: 'above' }, { from: 'west' }, { tilt: 60 }, { distance: 40 }]
    const seen = new Set<string>()
    for (const args of runs) {
      const reply = await view(args)
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.image).toBe(true)
      seen.add(JSON.stringify(cameraOf(reply)))
    }
    expect(seen.size).toBe(runs.length)
  })

  it('takes the floor cut away with a camera', async () => {
    const reply = await view({ from: 'above', floor: 'ground' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.image).toBe(true)
    expect(cameraOf(reply).cut).toBe('ground')
    expect(reply.text).toContain('floor "ground" cut away')
  })

  it('refuses a side that is not one, naming the sides', async () => {
    const reply = await view({ from: 'sideways' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('from takes one of north')
    expect(reply.text).toContain('above')
  })

  it('refuses a tilt that is not a number and a distance of 0 or less', async () => {
    expect((await view({ tilt: 'steep' })).text).toContain('tilt takes a number')
    expect((await view({ distance: 0 })).text).toContain('it takes a length from 0.1 to 100000 m')
  })

  it('refuses a tilt past what a camera may', async () => {
    const reply = await view({ tilt: 120 })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('tilt takes a number from -89 to 89')
  })
})
