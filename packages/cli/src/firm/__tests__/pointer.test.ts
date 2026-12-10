/** MSG-50: the brief with a figure the person gave points to firm-standards.json; the check says nothing of a place (COD-9). */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openProject, type Project } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../../mcp/serveTools'
import { runGrid } from '../../command/main'
import { firmBriefLine } from '../pointer'
import { briefText } from '../../brief/lines'

const LOFT = readFileSync(resolve(__dirname, '../../../fixtures/tiny-loft.json'), 'utf8')
const withPlace = (country: string): string => JSON.stringify({ ...(JSON.parse(LOFT) as object), site: { country } })

let dir: string
let project: Project
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-firm-pointer-'))
  writeFileSync(join(dir, 'loft.json'), LOFT)
  writeFileSync(join(dir, 'placed.json'), withPlace('US'))
  project = openProject(dir, dir)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function grid(args: string[]): Promise<string> {
  let out = ''
  await runGrid(args, { stdout: (data) => { out += String(data) }, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
  return out
}

describe('the check', () => {
  it('has no line about a place and no pointer to firm-standards.json, whether a place is stated or not', async () => {
    for (const file of ['loft.json', 'placed.json']) {
      const out = await grid(['check', file])
      expect(out).not.toContain('firm-standards.json')
      expect(out).not.toMatch(/No place is stated/)
      const tool = GRID_TOOLS.find((t) => t.name === 'grid_check')!
      const answer = await tool.run({ plan: file }, { project })
      expect(answer.text).not.toContain('firm-standards.json')
      expect(answer.text).not.toMatch(/No place is stated/)
    }
  })
})

describe('the brief with a figure the person gave', () => {
  const line = (over: object) => ({ source: null, asked: null, wish: 'room', ...over })
  it('points to the file for a given figure, and not for a size read from a name', () => {
    expect(firmBriefLine([line({ source: 'given', asked: '9' })], () => false)).toContain('firm-standards.json')
    expect(firmBriefLine([line({ wish: 'door_width' })], (w) => w === 'door_width')).toContain('firm-standards.json')
    expect(firmBriefLine([line({ asked: '9' })], () => false)).toBeNull()
  })

  it('briefText carries the line once, before the note on met lines', () => {
    const lines = [{ state: 'met', wish: 'room', level: 'must', source: 'given', quote: null, asked: '9', drawn: '10.00', unit: 'm²', parts: [], text: 'Office area asked 9', where: 'rooms[0]' }] as never
    const text = briefText(lines, 'brief.json')
    expect(text.filter((l) => l.includes('firm-standards.json'))).toHaveLength(1)
    expect(text.at(-1)).toContain('A line met says')
    expect(briefText(lines, null).join('\n')).not.toContain('firm-standards.json')
  })
})
