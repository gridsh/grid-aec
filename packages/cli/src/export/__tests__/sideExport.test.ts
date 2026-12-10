import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { bench } from '../../mcp/__tests__/replay/harness'

/**
 * SHT-29: `grid export --side` and `--section`, and `grid_export` with side and cut: an elevation
 * or a section as a layered DXF, a PDF or an SVG at a true scale.
 */

const sample = resolve(__dirname, '../../../fixtures/two-floor-house.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-side-export-'))
  made.push(dir)
  writeFileSync(join(dir, 'house.json'), readFileSync(sample))
})

async function grid(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, {
    stdout: (data) => (out += typeof data === 'string' ? data : Buffer.from(data).toString('utf8')),
    stderr: (text) => (err += text),
    stdoutIsTerminal: false,
    cwd: dir,
  })
  return { status, out, err }
}

describe('grid export --side and --section (SHT-29)', () => {
  it('writes an elevation as a layered DXF named after the plan and the side', async () => {
    const run = await grid('export', 'house.json', '--side', 'south', '--format', 'dxf')
    expect(run.status, run.err).toBe(0)
    const file = join(dir, 'exports', 'house-south-elevation.dxf')
    expect(run.out).toContain('house-south-elevation.dxf')
    const dxf = readFileSync(file, 'utf8')
    for (const layer of ['GRID-SEEN', 'GRID-GROUND', 'GRID-SIDE-TEXT', 'GRID-DIMENSIONS']) expect(dxf).toContain(`\r\n8\r\n${layer}\r\n`)
    expect(run.err).toMatch(/^Elevation of the drawing's south side: a DXF in layers \(.*\) with an A3 sheet at 1:\d+\.$/m)
  })

  it('writes a section as a PDF and an SVG at a true scale, with its title block', async () => {
    const pdf = await grid('export', 'house.json', '--section', '-1,2:11,2', '--format', 'pdf')
    expect(pdf.status, pdf.err).toBe(0)
    const bytes = readFileSync(join(dir, 'exports', 'house-section.pdf'))
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(pdf.err).toMatch(/Section A–A: one page at 1:100 on A\d, with its title block and scale bar\./)
    const svg = await grid('export', 'house.json', '--section', '-1,2:11,2', '--toward', 'right', '--format', 'svg', '--scale', '1:50', '--out', 'drawings/cut.svg')
    expect(svg.status, svg.err).toBe(0)
    const text = readFileSync(join(dir, 'drawings', 'cut.svg'), 'utf8')
    expect(text).toMatch(/^<svg[^>]* width="\d+(\.\d+)?mm"/)
    expect(text).toContain('Section A–A')
    expect(text).toContain('1:50 on A')
    // SHT-66: no label in the title block.
    expect(text).not.toContain('General guidance, not your local rules')
    expect(text).toContain('data-part="scale-bar"')
  })

  it('refuses a PDF of the plan, both a side and a section, a floor beside a side and an unknown side', async () => {
    const plain = await grid('export', 'house.json', '--format', 'pdf')
    expect(plain.status).toBe(2)
    expect(plain.err).toContain('--format pdf writes a side or a section: add --side or --section. For the plan as a PDF, use grid sheet.')
    const both = await grid('export', 'house.json', '--side', 'south', '--section', '0,2:10,2', '--format', 'dxf')
    expect(both.status).toBe(2)
    expect(both.err).toContain('give one of them')
    const floor = await grid('export', 'house.json', '--side', 'south', '--floor', 'ground', '--format', 'dxf')
    expect(floor.status).toBe(2)
    expect(floor.err).toContain('--floor is for the plan\'s own export')
    const side = await grid('export', 'house.json', '--side', 'up', '--format', 'svg')
    expect(side.status).toBe(2)
    expect(side.err).toContain('is not a side Grid draws')
    const ifc = await grid('export', 'house.json', '--side', 'south', '--format', 'ifc')
    expect(ifc.status).toBe(2)
    expect(existsSync(join(dir, 'exports'))).toBe(false)
  })

  it('refuses a section that misses the building, and writes nothing', async () => {
    const run = await grid('export', 'house.json', '--section', '20,20:30,20', '--format', 'dxf')
    expect(run.status).toBe(1)
    expect(run.err).toContain('cuts no part of the building')
    expect(existsSync(join(dir, 'exports', 'house-section.dxf'))).toBe(false)
  })
})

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

  it('refuses pdf with neither side nor cut, and side beside floor', async () => {
    const plain = await b.call('grid_export', { plan: 'plan.json', format: 'pdf' })
    expect(plain).toMatchObject({ isError: true })
    expect(plain.text).toContain('pass side or cut')
    const floor = await b.call('grid_export', { plan: 'plan.json', format: 'dxf', side: 'south', floor: 'ground' })
    expect(floor).toMatchObject({ isError: true })
    expect(floor.text).toContain('floor is for the plan\'s own export')
  })
})
