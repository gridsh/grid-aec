import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { labPlanText } from '@ongrid/floorplan/test-support/lab'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

/** SHT-34: grid_view takes a set of sections in one call (cuts), each with its own letter and title. */

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function context() {
  const dir = mkdtempSync(join(tmpdir(), 'grid-section-set-view-'))
  made.push(dir)
  writeFileSync(join(dir, 'plan.json'), labPlanText('A/scenarios/townhouse.json'))
  return { project: openProject(dir, dir) }
}

const view = GRID_TOOLS.find((t) => t.name === 'grid_view')!
const call = async (raw: Record<string, unknown>) => view.run(readArgs(view, { plan: 'plan.json', ...raw }), context())
const ALONG = { from: [0, 2.5], to: [9, 2.5] }
const THROUGH_STAIR = { from: [4.9, -2], to: [4.9, 13] }

describe('grid_view kind=section with cuts', () => {
  it('answers one picture per section, in order, each under its own letter and title', async () => {
    const answer = await call({ kind: 'section', cuts: [{ ...ALONG, title: 'Along the house' }, { ...THROUGH_STAIR, label: 'C', title: 'Through the stair', toward: 'right' }] })
    expect(answer.image?.mimeType).toBe('image/png')
    expect(answer.images).toHaveLength(1)
    expect(answer.text).toContain('2 sections, one picture each, in this order: A, C.')
    expect(answer.text).toContain('Section A–A: Along the house, cut from (0.00, 2.50) to (9.00, 2.50), looking to the left of the line')
    expect(answer.text).toContain('Section C–C: Through the stair, cut from (4.90, -2.00) to (4.90, 13.00), looking to the right of the line')
    const sections = (answer.data as { sections: { label: string; title: string | null; line: { toward: string } }[] }).sections
    expect(sections.map((s) => [s.label, s.title, s.line.toward])).toEqual([['A', 'Along the house', 'left'], ['C', 'Through the stair', 'right']])
  })

  it('draws the title in the band under the section', async () => {
    const answer = await call({ kind: 'section', cuts: [{ ...THROUGH_STAIR, label: 'B', title: 'Through the stair' }], format: 'svg' })
    expect(answer.resource?.text).toContain('Section B–B: Through the stair')
  })

  it('refuses cut beside cuts, toward beside cuts, two sections of one letter, and one file for several sections', async () => {
    await expect(call({ kind: 'section', cut: THROUGH_STAIR, cuts: [ALONG] })).rejects.toThrow('Pass cut for one section or cuts for a set of them, not both.')
    await expect(call({ kind: 'section', toward: 'right', cuts: [ALONG] })).rejects.toThrow('toward is for cut; each of cuts takes its own toward.')
    await expect(call({ kind: 'section', cuts: [{ ...ALONG, label: 'A' }, { ...THROUGH_STAIR, label: 'A' }] })).rejects.toThrow('cuts names section A twice')
    await expect(call({ kind: 'section', cuts: [ALONG, THROUGH_STAIR], out: 'sections.png' })).rejects.toThrow('out and format=svg write one picture')
    await expect(call({ kind: 'section', cuts: [{ ...ALONG, colour: 'red' }] })).rejects.toThrow('section 1 of cuts takes from, to, toward, label and title, not "colour".')
    await expect(call({ kind: 'facade', side: 'south', cuts: [ALONG] })).rejects.toThrow('not cuts')
  })
})

describe('grid_view kind=plan with marks section and cuts', () => {
  it('marks every line with its own letter, and says so', async () => {
    const answer = await call({ kind: 'plan', marks: ['section'], cuts: [ALONG, { ...THROUGH_STAIR, label: 'B' }], format: 'svg' })
    expect(answer.resource?.text).toContain('data-label="A"')
    expect(answer.resource?.text).toContain('data-label="B"')
    expect(answer.text).toContain('A from (0.00, 2.50) to (9.00, 2.50), looking to the left; B from (4.90, -2.00) to (4.90, 13.00), looking to the left')
  })

  it('refuses cuts without marks section', async () => {
    await expect(call({ kind: 'plan', cuts: [ALONG] })).rejects.toThrow('kind=plan takes cuts only with marks section')
  })
})
