import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../../mcp/serveTools'
import { ToolRefusal } from '../../mcp/toolkit'
import { runGrid } from '../main'

const composeTool = GRID_TOOLS.find((tool) => tool.name === 'grid_compose')!

/**
 * SHT-82: `grid compose <folder>` and `grid_compose` make one PDF of a folder's SVG pages and
 * write `<set>.parts.json` beside it. Run in this process through `runGrid`.
 */

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const A3 = (body: string): string => `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${body}</svg>`
const PART = '<g transform="translate(20 10) scale(0.5)"><svg width="180" height="280" viewBox="0 0 180 280"><g data-grid-part="plan:ground" data-grid-plan="3f9c2a1b7d4e" data-grid-scale="50"><rect x="0" y="0" width="180" height="280" fill="none" stroke="#000" stroke-width="4"/></g></svg></g>'

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-compose-'))
  made.push(dir)
  mkdirSync(join(dir, 'sheets'))
  writeFileSync(join(dir, 'sheets', '01-plan.svg'), A3(`${PART}<text x="335" y="20" font-size="6" font-family="Helvetica">GARDEN STUDIO</text>`))
  writeFileSync(join(dir, 'sheets', '02-notes.svg'), A3('<text x="20" y="30" font-size="5">General notes</text>'))
  writeFileSync(join(dir, 'sheets', 'readme.txt'), 'not a page')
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

describe('grid compose (SHT-82)', () => {
  it('writes the PDF and its parts file, and says the pages, the parts on each and where the parts file is', async () => {
    const run = await grid('compose', 'sheets', '--out', 'exports/set.pdf')
    expect(run.err).toBe('')
    expect(run.status).toBe(0)
    expect(run.out).toBe([
      'Composed 2 pages into "exports/set.pdf".',
      '  1. 01-plan.svg, 420 by 297 mm: plan:ground at 1:100, drawn by Grid at 1:50',
      '  2. 02-notes.svg, 420 by 297 mm: no Grid parts',
      'Wrote "exports/set.pdf" and "exports/set.parts.json".',
      "Drawn in Grid's sans, as Grid does not carry them: Helvetica.",
      '',
    ].join('\n'))
    expect(readFileSync(join(dir, 'exports', 'set.pdf')).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const parts = JSON.parse(readFileSync(join(dir, 'exports', 'set.parts.json'), 'utf8')) as { pdf: string; units: string; pages: { file: string; parts: { box: number[]; placedScale: number }[] }[] }
    expect(parts.pdf).toBe('set.pdf')
    expect(parts.units).toBe('mm')
    expect(parts.pages.map((page) => page.file)).toEqual(['01-plan.svg', '02-notes.svg'])
    // 180 by 280 at half size from (20, 10).
    expect(parts.pages[0]!.parts[0]).toMatchObject({ box: [20, 10, 110, 150], placedScale: 100 })
  })

  it('writes <folder>.pdf beside the folder when --out is left out, and answers in JSON', async () => {
    const run = await grid('compose', 'sheets', '--json')
    expect(run.status).toBe(0)
    expect(existsSync(join(dir, 'sheets.pdf'))).toBe(true)
    expect(existsSync(join(dir, 'sheets.parts.json'))).toBe(true)
    const data = JSON.parse(run.out) as Record<string, unknown>
    expect(data).toMatchObject({ pdf: 'sheets.pdf', parts: 'sheets.parts.json', notCarried: ['Helvetica'] })
    expect((data['pages'] as unknown[]).length).toBe(2)
  })

  it('refuses a page Grid does not draw, naming it, and writes nothing', async () => {
    writeFileSync(join(dir, 'sheets', '03-bad.svg'), A3('<foreignObject width="10" height="10"/>'))
    const run = await grid('compose', 'sheets', '--out', 'set.pdf')
    expect(run.status).toBe(1)
    expect(run.err).toMatch(/^grid: "03-bad\.svg" holds a <foreignObject> element \(line 1\)/)
    expect(existsSync(join(dir, 'set.pdf'))).toBe(false)
    expect(existsSync(join(dir, 'set.parts.json'))).toBe(false)
  })

  it('refuses a folder with no pages, and an out that is not a PDF', async () => {
    mkdirSync(join(dir, 'empty'))
    expect((await grid('compose', 'empty')).err).toMatch(/There are no SVG pages in "empty"/)
    expect((await grid('compose', 'sheets', '--out', 'set.png')).err).toMatch(/give out a file ending \.pdf, not "set\.png"/)
    expect((await grid('compose')).status).toBe(2)
  })
})

describe('grid_compose (SHT-82)', () => {
  it('answers the pages, their parts and the parts file, as grid compose does', async () => {
    const answer = await composeTool.run({ folder: 'sheets', out: 'set.pdf' }, { project: openProject(dir, dir) })
    expect(answer.text).toMatch(/^Composed 2 pages into "set\.pdf"\.\n {2}1\. 01-plan\.svg, 420 by 297 mm: plan:ground at 1:100, drawn by Grid at 1:50\n/)
    expect(answer.data).toMatchObject({
      pdf: 'set.pdf',
      parts: 'set.parts.json',
      pages: [
        { page: 1, file: '01-plan.svg', width: 420, height: 297, parts: [{ part: 'plan:ground', scale: 50, placedScale: 100, box: [20, 10, 110, 150] }], texts: 1 },
        { page: 2, file: '02-notes.svg', parts: [], texts: 1 },
      ],
    })
    expect(existsSync(join(dir, 'set.parts.json'))).toBe(true)
  })

  it('refuses a page Grid does not draw as a tool refusal', async () => {
    writeFileSync(join(dir, 'sheets', '03-bad.svg'), A3('<image width="10" height="10"/>'))
    await expect(Promise.resolve(composeTool.run({ folder: 'sheets' }, { project: openProject(dir, dir) }))).rejects.toBeInstanceOf(ToolRefusal)
  })
})
