/**
 * COD-9: no country switches a check. `--country` and `country` are refused as options and
 * arguments Grid does not have, and a plan's `site.country` is a plain fact: the same plan with
 * any country, or none, gets the same record from `grid check` and `grid_check`.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { runGrid } from '../main'

const FLAT = JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/two-bed-flat.json'), 'utf8')) as {
  openings: { id: string; width: number }[]
  site?: Record<string, unknown>
}

/** The flat with its bathroom door 0.70 m wide, and a country stated or not. */
const flatIn = (country: string | null): unknown => ({
  ...FLAT,
  openings: FLAT.openings.map((o) => (o.id === 'door-bath' ? { ...o, width: 0.7 } : o)),
  ...(country === null ? {} : { site: { ...(FLAT.site ?? {}), country } }),
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-place-'))
  writeFileSync(join(dir, 'flat.json'), JSON.stringify(flatIn(null)))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function grid(args: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const code = await runGrid(args, { stdout: (data) => { out += String(data) }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: dir })
  return { code, out, err }
}

describe('no option or argument takes a country (COD-9)', () => {
  it('grid check --country US is refused as an option Grid does not have, naming the options it has', async () => {
    const run = await grid(['check', 'flat.json', '--country', 'US'])
    expect(run.code).not.toBe(0)
    expect(run.out).toBe('')
    expect(run.err).toContain('has no option "--country"')
    // The options of grid check are named, and none of them is a country.
    expect(run.err).toContain('--floor')
    expect(run.err).toContain('--full')
    expect(run.err.match(/--country/g)).toHaveLength(1)
  })

  it('grid check --country=ES is refused the same way', async () => {
    const run = await grid(['check', 'flat.json', '--country=ES'])
    expect(run.code).not.toBe(0)
    expect(run.err).toContain('has no option "--country"')
  })

  it('grid_check with a country argument is refused as an argument it does not take, naming the ones it takes', async () => {
    const b = bench({ 'flat.json': flatIn(null) })
    try {
      const reply = await b.call('grid_check', { plan: 'flat.json', country: 'US' })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain('grid_check takes ')
      expect(reply.text).toContain('"country"')
      expect(reply.text).toContain('plan')
      expect(reply.text).toContain('full')
    } finally {
      b.close()
    }
  })

  it.each(['grid_mark_seen', 'grid_areas'])('%s with a country argument is refused the same way', async (name) => {
    const b = bench({ 'flat.json': flatIn(null) })
    try {
      const reply = await b.call(name, { plan: 'flat.json', country: 'US' })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain(`${name} takes `)
      expect(reply.text).toContain('"country"')
    } finally {
      b.close()
    }
  })
})

describe('the same plan with any country, or none, gets one record (COD-9)', () => {
  let b: Bench
  beforeEach(() => {
    b = bench({})
  })
  afterEach(() => b.close())

  /** `grid_check` on the flat with a 0.70 m door, with the country stated or not. */
  async function check(country: string | null): Promise<Record<string, unknown>> {
    b.write('flat.json', flatIn(country))
    const reply = await b.call('grid_check', { plan: 'flat.json', full: true })
    expect(reply.isError, reply.text).toBe(false)
    // The plan's revision is a hash of the plan's text, which holds the country: the one place fact left.
    const record = { ...reply.data! }
    delete record['planRevision']
    return record
  }

  it('gives US, FR and no country the same grid_check record', async () => {
    const none = await check(null)
    expect(await check('US')).toEqual(none)
    expect(await check('FR')).toEqual(none)
    // The record has no place of its own to differ by, and the checks it holds are the drawing's.
    expect(none).not.toHaveProperty('place')
    expect(none).not.toHaveProperty('withoutPlace')
    const codes = (none['lines'] as { code: string }[]).map((l) => l.code)
    expect(codes).not.toContain('room/too-small')
  })

  it('gives the same text, and the command line the same output', async () => {
    const text = async (country: string | null): Promise<string> => {
      b.write('flat.json', flatIn(country))
      return (await b.call('grid_check', { plan: 'flat.json' })).text
    }
    const none = await text(null)
    expect(await text('US')).toBe(none)
    expect(await text('FR')).toBe(none)
    const outs: string[] = []
    for (const country of [null, 'US', 'FR']) {
      writeFileSync(join(dir, 'flat.json'), JSON.stringify(flatIn(country)))
      outs.push((await grid(['check', 'flat.json'])).out)
    }
    expect(outs[1]).toBe(outs[0])
    expect(outs[2]).toBe(outs[0])
  })

  it('keeps site.country as a fact: the plan still reads it, and the area tool gives both gross areas whichever it is', async () => {
    const answers: unknown[] = []
    for (const country of [null, 'US', 'GB']) {
      b.write('flat.json', flatIn(country))
      const reply = await b.call('grid_areas', { plan: 'flat.json' })
      expect(reply.isError, reply.text).toBe(false)
      answers.push(reply.text)
    }
    expect(answers[1]).toEqual(answers[0])
    expect(answers[2]).toEqual(answers[0])
  })
})
