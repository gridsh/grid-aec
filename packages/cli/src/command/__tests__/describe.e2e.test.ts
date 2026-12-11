import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * VEW-5: `grid_describe`, called the way an agent's host calls it, on a project folder made for the
 * test. What each length says is tested on the library in `describe/__tests__`.
 */

const cli = resolve(__dirname, '../../..')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(cli, 'fixtures', name), 'utf8')) as Record<string, unknown>
}

function project(): Bench {
  const b = bench({ 'two-bed-flat.json': fixture('two-bed-flat.json'), 'front-door-into-bedroom.json': fixture('front-door-into-bedroom.json') })
  made.push(b)
  return b
}

describe('grid_describe', () => {
  it("answers a person's rooms card when asked nothing else", async () => {
    const run = await project().call('grid_describe', { plan: 'two-bed-flat.json', for: 'person' })
    expect(run.isError, run.text).toBe(false)
    // COD-9: no label; the card is the first line.
    expect(run.text).not.toContain('General guidance')
    expect(run.text.split('\n')[0]).toBe('A plan of one floor with 5 rooms (none says what it is for), 68.8 m² inside; from outside, a door leads into Living room.')
    expect(run.text).toContain('\nBedroom 2: 3.83 × 3.58, 13.7 m², at 0.13, 0.13.')
    expect(run.text).not.toContain('bed2')
    expect(run.text.trimEnd().endsWith('This describes the plan and checks nothing: grid check runs the checks.')).toBe(true)
  })

  it('answers in three lengths, for a person and for an agent', async () => {
    const b = project()
    const sizes: Record<string, number> = {}
    for (const length of ['line', 'rooms', 'walls']) {
      for (const audience of ['person', 'agent']) {
        const run = await b.call('grid_describe', { plan: 'two-bed-flat.json', length, for: audience })
        expect(run.isError, run.text).toBe(false)
        sizes[`${length} ${audience}`] = Buffer.byteLength(run.text)
        // COD-9: no label at any length, for either reader.
        expect(run.text, `${length} ${audience}`).not.toContain('General guidance')
        // The one line (MSG-3).
        if (length === 'line') expect(run.text.trimEnd().split('\n')).toEqual([expect.any(String)])
        if (audience === 'agent') expect(run.text).toContain(length === 'line' ? 'into lounge' : 'bed2')
      }
    }
    expect(sizes['line person']).toBeLessThan(sizes['rooms person']!)
    expect(sizes['rooms person']).toBeLessThan(sizes['walls person']!)
    expect(sizes['rooms agent']).toBeLessThan(sizes['walls agent']!)
  })

  it('shows the front door that opens into a bedroom on the first line', async () => {
    const run = await project().call('grid_describe', { plan: 'front-door-into-bedroom.json', length: 'line', for: 'person' })
    expect(run.text.trimEnd()).toBe('A plan of one floor with 6 rooms (2 bedrooms, 1 bathroom), 62.6 m² inside; from outside, a door leads into Bedroom 2.')
  })

  it('reads the plan.json of a project grid init made when no plan is named', async () => {
    const b = bench({}, false)
    made.push(b)
    expect((await runGrid(['init'], { stdout: () => undefined, stderr: () => undefined, stdoutIsTerminal: false, cwd: b.folder }))).toBe(0)
    const run = await b.call('grid_describe', { length: 'line', for: 'person' })
    expect(run.isError, run.text).toBe(false)
    expect(run.text.trimEnd().split('\n')).toHaveLength(1)
    expect(run.text.startsWith('A plan of one floor with 2 rooms')).toBe(true)
  })

  it('says where it looked when the folder holds no plan.json (CMD-18)', async () => {
    const b = bench({})
    made.push(b)
    const run = await b.call('grid_describe', {})
    expect(run.isError).toBe(true)
    expect(run.text).toContain('holds no plan.json')
  })

  it('refuses a plan outside the project and a file that is not there', async () => {
    const b = project()
    expect((await b.call('grid_describe', { plan: '../elsewhere.json' })).isError).toBe(true)
    const missing = await b.call('grid_describe', { plan: 'missing.json' })
    expect(missing.isError).toBe(true)
    expect(missing.text).toContain('There is no file missing.json.')
  })
})
