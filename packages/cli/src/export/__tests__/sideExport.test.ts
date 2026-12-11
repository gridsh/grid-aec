import { existsSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from '../../mcp/__tests__/replay/harness'

/**
 * SHT-29: `grid_export` with side and cut: an elevation or a section as a layered DXF, a PDF or
 * an SVG at a true scale.
 */

const sample = resolve(__dirname, '../../../fixtures/two-floor-house.json')

describe('grid_export with side and cut (SHT-29)', () => {
  const b = bench({ 'plan.json': JSON.parse(readFileSync(sample, 'utf8')) as Record<string, unknown> })
  afterAll(() => b.close())

  it('writes a section as a DXF and answers with its drawing, scale and what it took', async () => {
    const reply = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', cut: { from: [-1, 2], to: [11, 2] } })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.data).toMatchObject({ written: 'exports/plan-section.dxf', format: 'dxf', drawing: 'Section A–A', paper: 'A3', leftOut: 0 })
    expect(reply.data!['scale']).toBeTypeOf('number')
    expect(reply.data!['assumed']).toBeInstanceOf(Array)
    expect(existsSync(join(b.folder, 'exports', 'plan-section.dxf'))).toBe(true)
  })

  it('writes an elevation as an SVG page at the scale asked for', async () => {
    const reply = await b.call('grid_export', { plan: 'plan.json', format: 'svg', side: 'east', scale: 200 })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.data).toMatchObject({ written: 'exports/plan-east-elevation.svg', scale: 200 })
    expect(reply.text).toContain('one page at 1:200 on A4')
    // The page's own words name the paper it is on.
    const svg = readFileSync(join(b.folder, 'exports', 'plan-east-elevation.svg'), 'utf8')
    expect(svg).toContain('1:200 on A4')
    expect(svg).not.toContain('on A3')
  })

  it('writes an elevation as a layered DXF named after the plan and the side', async () => {
    const run = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', side: 'south' })
    expect(run.isError, run.text).toBe(false)
    expect(run.data!['written']).toBe('exports/plan-south-elevation.dxf')
    const dxf = readFileSync(join(b.folder, 'exports', 'plan-south-elevation.dxf'), 'utf8')
    for (const layer of ['GRID-SEEN', 'GRID-GROUND', 'GRID-SIDE-TEXT', 'GRID-DIMENSIONS']) expect(dxf).toContain(`\r\n8\r\n${layer}\r\n`)
    expect(run.text).toMatch(/^Elevation of the drawing's south side: a DXF in layers \(.*\) with an A3 sheet at 1:\d+\.$/m)
  })

  it('writes a section as a PDF and an SVG at a true scale, with its title block', async () => {
    const pdf = await b.call('grid_export', { plan: 'plan.json', format: 'pdf', cut: { from: [-1, 2], to: [11, 2] } })
    expect(pdf.isError, pdf.text).toBe(false)
    const bytes = readFileSync(join(b.folder, 'exports', 'plan-section.pdf'))
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(pdf.text).toMatch(/Section A–A: one page at 1:100 on A\d, with its title block and scale bar\./)
    const svg = await b.call('grid_export', { plan: 'plan.json', format: 'svg', cut: { from: [-1, 2], to: [11, 2] }, toward: 'right', scale: 50, out: 'drawings/cut.svg' })
    expect(svg.isError, svg.text).toBe(false)
    const text = readFileSync(join(b.folder, 'drawings', 'cut.svg'), 'utf8')
    expect(text).toMatch(/^<svg[^>]* width="\d+(\.\d+)?mm"/)
    expect(text).toContain('Section A–A')
    expect(text).toContain('1:50 on A')
    // SHT-66: no label in the title block.
    expect(text).not.toContain('General guidance, not your local rules')
    expect(text).toContain('data-part="scale-bar"')
  })

  it('refuses both a side and a cut, an unknown side, an IFC of a side and a section that misses the building, writing nothing', async () => {
    const both = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', side: 'south', cut: { from: [0, 2], to: [10, 2] } })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('give one of them')
    const side = await b.call('grid_export', { plan: 'plan.json', format: 'svg', side: 'up' })
    expect(side.isError).toBe(true)
    const ifc = await b.call('grid_export', { plan: 'plan.json', format: 'ifc', side: 'south' })
    expect(ifc.isError).toBe(true)
    const missed = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', cut: { from: [20, 20], to: [30, 20] }, out: 'missed.dxf' })
    expect(missed.isError).toBe(true)
    expect(missed.text).toContain('cuts no part of the building')
    expect(existsSync(join(b.folder, 'missed.dxf'))).toBe(false)
  })

  it('refuses pdf with neither side nor cut, and side beside floor', async () => {
    const plain = await b.call('grid_export', { plan: 'plan.json', format: 'pdf' })
    expect(plain).toMatchObject({ isError: true })
    expect(plain.text).toContain('pass side or cut')
    const floor = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', side: 'south', floor: 'ground' })
    expect(floor).toMatchObject({ isError: true })
    expect(floor.text).toContain('floor is for the plan\'s own export')
  })
})
