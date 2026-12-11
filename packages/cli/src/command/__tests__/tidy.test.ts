import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * `grid_tidy` (MSG-12) on the sample flat: the faults where walls meet, and the fixes made with
 * apply.
 */

const sample = resolve(__dirname, '../../../fixtures/two-bed-flat.json')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

/**
 * The sample flat, with the east wall 1.5 m short of its north-east corner (MS-2). (Its north
 * wall short instead gets no fix: its windows would leave the wall when its start moves.)
 */
function shortEast(): Record<string, unknown> {
  const plan = JSON.parse(readFileSync(sample, 'utf8')) as { walls: { id: string; end: number[] }[] } & Record<string, unknown>
  const east = plan.walls.find((w) => w.id === 'east')!
  east.end = [10, 6]
  return { ...plan, note: 'a key Grid does not know, kept as it is' }
}

function folder(plan: unknown): Bench {
  const b = bench({ 'plan.json': plan })
  made.push(b)
  return b
}

describe('grid_tidy', () => {
  it('finds nothing on the sound sample flat', async () => {
    const b = folder(JSON.parse(readFileSync(sample, 'utf8')))
    const run = await b.call('grid_tidy', { plan: 'plan.json' })
    expect(run.isError, run.text).toBe(false)
    expect(run.text).toBe('Wall faults: none found where walls meet.\n')
  })

  it('names the east wall that stops 1.5 m short, with the gap and the fix', async () => {
    const b = folder(shortEast())
    const run = await b.call('grid_tidy', { plan: 'plan.json' })
    const list = run.data as unknown as { faults: { id: string; walls: string[]; message: string; fix: string | null }[] }
    expect(list).not.toHaveProperty('label')
    const fault = list.faults.find((f) => f.walls[0] === 'east')!
    expect(fault.message).toMatch(/1\.5/)
    expect(fault.fix).not.toBeNull()
    expect(run.text).toContain(`- ${JSON.stringify(fault.id)}: ${fault.message}`)
    expect(run.text).toContain(`apply ["${fault.id}"]`)
  })

  it('makes the fix with apply, keeps every other key, and the fault is gone', async () => {
    const b = folder(shortEast())
    const { faults } = (await b.call('grid_tidy', { plan: 'plan.json' })).data as unknown as { faults: { id: string }[] }
    const run = await b.call('grid_tidy', { plan: 'plan.json', apply: faults.map((f) => f.id) })
    expect(run.isError, run.text).toBe(false)
    expect(run.text).toContain('Applied (')
    expect(run.text).toContain('Wall faults left: none.')
    expect(run.text).toMatch(/Wrote plan\.json\n$/)
    const written = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { note: string; walls: { id: string; end: number[] }[] }
    expect(written.note).toBe('a key Grid does not know, kept as it is')
    expect(written.walls.find((w) => w.id === 'east')!.end).toEqual([10, 7.5])
    expect((await b.call('grid_tidy', { plan: 'plan.json' })).text).toContain('Wall faults: none found')
  })

  it('writes to out and leaves the plan as it is', async () => {
    const b = folder(shortEast())
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const run = await b.call('grid_tidy', { plan: 'plan.json', all: true, out: 'tidied.json' })
    expect(run.text).toMatch(/Wrote tidied\.json\n$/)
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
    expect((await b.call('grid_tidy', { plan: 'tidied.json' })).text).toContain('Wall faults: none found')
  })

  it('says why a fault asked for was skipped, and writes nothing when no fix was made', async () => {
    const b = folder(shortEast())
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const run = await b.call('grid_tidy', { plan: 'plan.json', apply: ['short:nothing:end'] })
    expect(run.isError, run.text).toBe(false)
    expect(run.text).toContain('- "short:nothing:end": not found in this plan')
    expect(run.text).toContain('No fix was made, so nothing was written.')
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
  })
})
