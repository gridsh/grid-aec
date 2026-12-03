import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

/** VEW-139 (C38): the plan keeps a field's colours, and every picture coloured by the field uses them. */

const sample = resolve(__dirname, '../../../fixtures/two-bed-flat.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'grid-palette-'))
  made.push(dir)
  const plan = JSON.parse(readFileSync(sample, 'utf8'))
  const rooms = plan.rooms as { properties?: Record<string, unknown> }[]
  rooms.forEach((room, i) => {
    room.properties = { availability: ['available', 'Reserved', 'sold'][i % 3] }
  })
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  return { dir, context: { project: openProject(dir, dir) } }
}

const tool = (name: string) => GRID_TOOLS.find((t) => t.name === name)!
const call = async (name: string, context: unknown, args: Record<string, unknown>) =>
  (await tool(name).run(readArgs(tool(name), args), context as never)) as { text: string }
const filed = (dir: string) => JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as Record<string, unknown>

describe('grid_set_colours', () => {
  it('keeps the colours in the plan, and a picture coloured by the field uses them with no colours on the call', async () => {
    const { dir, context } = project()
    const set = await call('grid_set_colours', context, { field: 'Availability', colours: { available: 'green', reserved: 'amber', Sold: '#d00' } })
    expect(set.text).toContain('The plan keeps these colours for "availability"')
    expect(filed(dir)['palettes']).toEqual([{ field: 'availability', colours: { available: '#2e9e4f', reserved: '#f2a900', Sold: '#dd0000' } }])
    const view = await call('grid_view', context, { kind: 'plan', format: 'svg', colour: 'availability' })
    expect(view.text).toContain('#2e9e4f')
    expect(view.text).toContain('#f2a900')
    expect(view.text).toContain('#dd0000')
    expect(view.text).toContain('The plan\'s own colours for "availability" were used')
  })

  it('gives way to colours on the call, and says which values the plan does not colour', async () => {
    const { context } = project()
    await call('grid_set_colours', context, { field: 'availability', colours: { available: 'teal' } })
    const own = await call('grid_view', context, { kind: 'plan', format: 'svg', colour: 'availability', colours: { available: 'purple' } })
    expect(own.text).toContain('#8a4fc7')
    expect(own.text).not.toContain('#1f9d9a')
    expect(own.text).toContain('Your colours were used')
    const kept = await call('grid_view', context, { kind: 'plan', format: 'svg', colour: 'availability' })
    expect(kept.text).toContain('#1f9d9a')
    expect(kept.text).toContain('as the plan\'s colours do not name them')
  })

  it('replaces a field\'s colours, and remove takes them out', async () => {
    const { dir, context } = project()
    await call('grid_set_colours', context, { field: 'availability', colours: { sold: 'red' } })
    await call('grid_set_colours', context, { field: 'availability', colours: { sold: 'blue' } })
    expect(filed(dir)['palettes']).toEqual([{ field: 'availability', colours: { sold: '#2f6fd6' } }])
    const removed = await call('grid_set_colours', context, { field: 'availability', remove: true })
    expect(removed.text).toContain('Took out the plan\'s colours')
    expect(filed(dir)['palettes']).toBeUndefined()
    const view = await call('grid_view', context, { kind: 'plan', format: 'svg', colour: 'availability' })
    expect(view.text).not.toContain('The plan\'s own colours')
  })

  it('refuses a field the plan has not, a colour it does not know, and colours with remove', async () => {
    const { context } = project()
    await expect(call('grid_set_colours', context, { field: 'availabilty', colours: { sold: 'red' } })).rejects.toThrow(/nearest is "availability"/)
    await expect(call('grid_set_colours', context, { field: 'availability', colours: { sold: 'mauve-ish' } })).rejects.toThrow(/not a colour Grid knows/)
    await expect(call('grid_set_colours', context, { field: 'availability', colours: { sold: 'red' }, remove: true })).rejects.toThrow(/not both/)
    await expect(call('grid_set_colours', context, { field: 'availability', remove: true })).rejects.toThrow(/keeps no colours/)
  })
})
