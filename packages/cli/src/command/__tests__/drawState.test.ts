import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { refurbishmentRaw } from '@ongrid/floorplan/test-support/phases'
import { runGrid } from '../main'

/** SHT-40: `grid draw --facade` and `--section` take `--state before|after` on a plan with phases. */

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-draw-state-'))
  made.push(dir)
  writeFileSync(join(dir, 'refurb.json'), JSON.stringify(refurbishmentRaw()))
})

async function grid(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (text) => (out += text), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

describe('grid draw --state', () => {
  it('draws the south elevation before the work, its window to be demolished dashed', async () => {
    const run = await grid('draw', 'refurb.json', '--facade', 'south', '--state', 'before', '--out', 'south.svg')
    expect(run.err).toBe('')
    expect(run.status).toBe(0)
    const svg = readFileSync(join(dir, 'south.svg'), 'utf8')
    expect(svg).toMatch(/data-id="win-south-old"[^>]*data-phase="demolished"/)
    expect(svg).not.toContain('win-living')
    expect(svg).toContain('Existing, before the work')
  })

  it('draws a section after the work by default, its new wall in its phase', async () => {
    const run = await grid('draw', 'refurb.json', '--section', '-1,3.6:11,0.9')
    expect(run.status).toBe(0)
    expect(run.out).toMatch(/data-part="section-phase" data-phase="new" data-id="wst"/)
    expect(run.out).toContain('Proposed, after the work')
  })

  it('refuses --state on a floor plan, and a state it does not know', async () => {
    const plan = await grid('draw', 'refurb.json', '--state', 'before')
    expect(plan.status).not.toBe(0)
    expect(plan.err).toContain('--state draws an elevation or a section')
    const word = await grid('draw', 'refurb.json', '--facade', 'south', '--state', 'during')
    expect(word.status).not.toBe(0)
    expect(word.err).toContain('--state takes before or after')
  })
})
