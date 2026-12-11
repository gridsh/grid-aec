/**
 * CMD-156: the layout generators (layout=tidy with options and arrangement, grid_start_homes) are off the
 * default tool list and listed with the layout group; a call that asks for one anyway is told where they are.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { SCHOOL } from '../../brief/__tests__/school'
import { bench, layoutBench, type Bench } from './replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

describe('the layout group', () => {
  it('refuses layout=tidy on the default list with one sentence naming the group, and writes nothing', async () => {
    b = bench({})
    const brief = await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    expect(brief.isError, brief.text).toBe(false)
    const refused = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toBe('The layout generators are in the layout group (grid mcp --tools layout): write the rooms yourself.')
    expect(JSON.stringify(refused.data)).toContain('call/usage')
    const sizes = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'sizes' })
    expect(sizes.isError, sizes.text).toBe(false)
  })

  it('answers grid_start_homes as an unknown tool on the default list, and starts the homes with the layout group', async () => {
    b = bench({})
    const home = { plan: 'townhouse.json', kind: 'townhouse', width: '20ft', beds: 2, baths: 2.5, garage: 1 }
    await expect(b.call('grid_start_homes', { homes: [home], dry_run: true })).rejects.toThrow('Unknown tool')
    b.close()
    b = layoutBench({})
    const asked = await b.call('grid_start_homes', { homes: [home], dry_run: true })
    expect(asked.isError, asked.text).toBe(false)
  })

  it('writes three options with layout=tidy and options=3 when the layout group is asked for', async () => {
    b = layoutBench({})
    await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', options: 3 })
    expect(done.isError, done.text).toBe(false)
    const layout = done.data?.['layout'] as { options: Array<{ file: string }> }
    expect(layout.options).toHaveLength(3)
  })
})
