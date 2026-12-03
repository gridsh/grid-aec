/**
 * SHT-40: grid_view draws an elevation and a section of the demolition plan (before the work, the
 * parts to be demolished dashed) and of the proposed plan (after it, the new parts toned), each
 * with a key naming its state.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { refurbishmentRaw } from '@ongrid/floorplan/test-support/phases'
import { bench, type Bench, type Reply } from './replay/harness'

let b: Bench
beforeAll(() => {
  b = bench({ 'refurb.json': refurbishmentRaw() })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

const svgOf = (file: string): string => readFileSync(join(b.folder, 'exports', file), 'utf8')
const CUT = { from: [-1, 3.6], to: [11, 0.9] }

describe('grid_view: elevations and sections before and after the work (SHT-40)', () => {
  it('draws the demolition elevation with its window to be demolished dashed', async () => {
    const reply = await ok('grid_view', { plan: 'refurb.json', kind: 'facade', side: 'south', state: 'demolition', out: 'south-before.svg' })
    expect(reply.text.split('\n')[0]).toContain('Demolition plan')
    expect(reply.data!['ids']).toContain('win-south-old')
    expect(reply.data!['ids']).not.toContain('win-living')
    const svg = svgOf('south-before.svg')
    expect(svg).toMatch(/data-id="win-south-old"[^>]*data-phase="demolished"/)
    expect(svg).toContain('Existing, before the work')
    expect(svg).toContain('To be demolished')
  })

  it('draws the proposed elevation with its new window toned, as the elevation left to its own state does', async () => {
    const reply = await ok('grid_view', { plan: 'refurb.json', kind: 'facade', side: 'south', state: 'proposed', out: 'south-after.svg' })
    expect(reply.data!['ids']).toContain('win-living')
    const svg = svgOf('south-after.svg')
    expect(svg).toMatch(/data-id="win-living"[^>]*data-phase="new"/)
    expect(svg).toContain('Proposed, after the work')
    await ok('grid_view', { plan: 'refurb.json', kind: 'facade', side: 'south', out: 'south.svg' })
    expect(svgOf('south.svg')).toContain('Proposed, after the work')
    // before alone draws that building with no phase marked.
    await ok('grid_view', { plan: 'refurb.json', kind: 'facade', side: 'south', state: 'before', out: 'south-plain.svg' })
    expect(svgOf('south-plain.svg')).not.toContain('data-phase')
    expect(svgOf('south-plain.svg')).toContain('win-south-old')
  })

  it('draws the demolition and proposed sections, each cut wall in its phase', async () => {
    await ok('grid_view', { plan: 'refurb.json', kind: 'section', cut: CUT, state: 'demolition', out: 'cut-before.svg' })
    const before = svgOf('cut-before.svg')
    expect(before).toMatch(/data-part="section-phase" data-phase="demolished" data-id="wk"/)
    expect(before).not.toContain('data-id="wst"')
    await ok('grid_view', { plan: 'refurb.json', kind: 'section', cut: CUT, state: 'proposed', out: 'cut-after.svg' })
    const after = svgOf('cut-after.svg')
    expect(after).toMatch(/data-part="section-phase" data-phase="new" data-id="wst"/)
    expect(after).toContain('New work')
  })
})
