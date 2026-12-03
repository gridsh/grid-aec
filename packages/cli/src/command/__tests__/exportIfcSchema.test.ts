import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'
import { checkExportRequest } from '../export'

/**
 * VEW-121: `grid export --format ifc --schema IFC4` writes IFC4, in the plan's display length
 * unit, its shapes on the layers of the project's DXF profile.
 */

const FLAT = resolve(__dirname, '../../../fixtures/two-bed-flat.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

async function grid(dir: string, ...args: string[]): Promise<{ status: number; out: string; err: string }> {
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

function folder(display?: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-ifc-schema-'))
  made.push(dir)
  if (display === undefined) copyFileSync(FLAT, join(dir, 'flat.json'))
  else writeFileSync(join(dir, 'flat.json'), JSON.stringify({ ...JSON.parse(readFileSync(FLAT, 'utf8')), display }))
  return dir
}

describe('grid export --schema (VEW-121)', () => {
  it('is for IFC only, and one of IFC2X3 and IFC4 in any case', () => {
    expect(() => checkExportRequest({ format: 'dxf', schema: 'IFC4' })).toThrow('--schema applies to IFC only: leave it out for this format.')
    expect(() => checkExportRequest({ format: 'ifc', schema: 'IFC5' })).toThrow('--schema "IFC5" is not one Grid writes: use one of IFC2X3, IFC4.')
    expect(checkExportRequest({ format: 'ifc', schema: 'ifc4' })).toBe('ifc')
  })

  it('writes IFC4 in the plan display unit, with the profile layers', async () => {
    const dir = folder({ length: 'mm' })
    writeFileSync(join(dir, 'dxf-layers.json'), JSON.stringify({ layers: { doors: { layer: 'A-DOOR' } } }))
    const run = await grid(dir, 'export', 'flat.json', '--format', 'ifc', '--schema', 'IFC4', '--date', '2026-01-31')
    expect(run.status).toBe(0)
    const text = readFileSync(join(dir, 'exports', 'flat.ifc'), 'utf8')
    expect(text).toContain("FILE_SCHEMA(('IFC4'));")
    expect(text).toContain('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)')
    expect(text).toContain("IFCPRESENTATIONLAYERASSIGNMENT('A-DOOR',")
  })

  it('writes IFC2X3 in metres with Grid own layers when nothing is asked', async () => {
    const dir = folder()
    const run = await grid(dir, 'export', 'flat.json', '--format', 'ifc', '--date', '2026-01-31')
    expect(run.status).toBe(0)
    const text = readFileSync(join(dir, 'exports', 'flat.ifc'), 'utf8')
    expect(text).toContain("FILE_SCHEMA(('IFC2X3'));")
    expect(text).toContain('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)')
    expect(text).toContain("IFCPRESENTATIONLAYERASSIGNMENT('GRID-DOORS',")
  })
})
