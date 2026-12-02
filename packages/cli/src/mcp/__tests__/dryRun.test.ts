/**
 * WRT-100: dry_run on the tools that change a plan through writeChange. The call is measured as
 * it would be made and answered, and nothing is written: the plan, the folder and the change
 * log stay as they were. The real call after it answers the same.
 */
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GRID_TOOLS } from '../serveTools'
import { allArgs } from '../toolkit'
import { DRY_RUN_TOOLS } from '../dryRun'
import { bench, type Bench } from './replay/harness'

function floor(): unknown {
  const wall = (id: string, start: number[], end: number[], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.8, kind })
  return {
    version: '1',
    walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 3]), wall('n', [4, 3], [0, 3]), wall('w', [0, 3], [0, 0])],
    rooms: [{ id: 'wc', name: 'WC', boundary: ['s', 'e', 'n', 'w'], use: 'wc' }],
    openings: [{ id: 'd1', wall: 's', type: 'door', offset: 1, width: 0.9, height: 2.1 }],
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'plan.json': floor(), 'real.json': floor() })
})
afterAll(() => b.close())

const text = (name: string): string => readFileSync(join(b.folder, name), 'utf8')
const folder = (): string[] => readdirSync(b.folder).sort()

describe('dry_run on a placement and an edit', () => {
  it('measures a placement and writes nothing, as the real call answers', async () => {
    const before = text('plan.json')
    const files = folder()
    const place = { plan: 'plan.json', items: [{ name: 'wc', x: 3, y: 1.5 }, { name: 'basin', x: 1, y: 2.6 }] }
    const tried = await b.call('grid_place_item', { ...place, dry_run: true })
    expect(tried.isError, tried.text).toBe(false)
    expect(tried.text).toContain('Dry run: nothing was written.')
    expect(tried.text).not.toContain('Wrote ')
    expect(tried.data).toMatchObject({ dryRun: true })
    expect(text('plan.json')).toBe(before)
    expect(folder()).toEqual(files)
    const real = await b.call('grid_place_item', { ...place, plan: 'real.json' })
    expect(real.isError, real.text).toBe(false)
    expect(real.data).toMatchObject({ changed: (tried.data as { changed: string[] }).changed, drawingProblems: (tried.data as { drawingProblems: unknown }).drawingProblems })
    expect(text('real.json')).not.toBe(before)
  })

  it('measures an edit and writes neither the plan, a copy nor a history entry', async () => {
    const before = text('plan.json')
    const tried = await b.call('grid_move_room_side', { plan: 'plan.json', room: 'wc', side: 'east', by: 1, out: 'copy.json', dry_run: true })
    expect(tried.isError, tried.text).toBe(false)
    expect(tried.data).toMatchObject({ dryRun: true })
    expect(text('plan.json')).toBe(before)
    expect(folder()).not.toContain('copy.json')
    expect(folder().some((name) => name.startsWith('plan.history') || name.startsWith('plan.checkpoints'))).toBe(false)
  })

  it('refuses what the real call refuses', async () => {
    const before = text('plan.json')
    const reply = await b.call('grid_place_item', { plan: 'plan.json', name: 'no-such-thing', x: 1, y: 1, dry_run: true })
    expect(reply.isError).toBe(true)
    expect(text('plan.json')).toBe(before)
  })

  it('is offered by the listed tools only', () => {
    const names = GRID_TOOLS.map((tool) => tool.name)
    for (const name of DRY_RUN_TOOLS) expect(names, name).toContain(name)
    for (const tool of GRID_TOOLS) {
      if (!DRY_RUN_TOOLS.has(tool.name) && !Object.hasOwn(tool.args, 'dry_run')) expect(Object.hasOwn(allArgs(tool), 'dry_run'), tool.name).toBe(false)
      if (DRY_RUN_TOOLS.has(tool.name)) expect(Object.hasOwn(allArgs(tool), 'dry_run'), tool.name).toBe(true)
    }
  })
})
