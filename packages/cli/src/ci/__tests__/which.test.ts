import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { drawingSheetPng } from '../../sheet/drawingFiles'
import { readConstructionSet } from '../../sheet/sheetFile'
import { buildOnce, repeatFindingsOf } from '../repeat'

/**
 * SHT-86: which set `grid ci` checks. The sample house with a composed set of one A3 page (the
 * ground floor at 1:50, its scale written under it, its number and title in the bottom-right
 * corner), which has no `pages/*` finding but the kinds of drawing a page of one set leaves out
 * (SHT-89), which the plan accepts in `accepted`: they are reported as accepted and fail nothing.
 *
 * The sample house's own set has 13 `sheet/text-small`, 33 `sheet/text-over-line` and 2 `sheet/sparse`
 * warnings, all warnings: 48 findings, none failing (fewer since SHT-87 prints interior elevations only
 * when listed, and since SHT-88 prints the plans at 1:100 and the least text height is 2 mm; the two
 * plan sheets are the sparse ones; SHT-91 keeps the wall tags clear of the openings' marks). Checked alone, each set gives the findings it gives here.
 */
const sample = JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')) as Record<string, unknown>
/** SHT-89: what the one page leaves out of a whole set, accepted, so the set passes as it did. */
const LEFT_OUT = ['first', 'sections', 'stair', 'north', 'east', 'south', 'west', 'site', 'list']
const house = JSON.stringify({ ...sample, accepted: LEFT_OUT.map((where) => ({ code: 'pages/kind-missing', where, reason: 'One page shows which set grid ci checks' })) }, null, 2)
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/** The checks of Grid's own construction set, by name. */
const OWN_CHECKS = [
  'the construction set made',
  'the sheets\' tags in their schedules',
  'one unit on each sheet',
  'no software trace on a sheet',
  'the sheets\' text clear of the drawing and large enough to read',
  'the drawing sheets full, on no larger a paper than their drawings need',
]
// SHT-101: the house's own set on A2 at 1:50: fewer texts over lines than at 1:100 on A3, and no near empty sheet.
const OWN_SMALL = 0
const OWN_OVER = 16
const OWN_SPARSE = 0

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

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words}</text>`

interface Finding { readonly code: string; readonly line: string; readonly severity: string }
interface Answer {
  readonly pass: boolean
  readonly fails: number
  readonly warns: number
  readonly set: string
  readonly checks: string[]
  readonly findings: Finding[]
  readonly composed: { readonly pdf: string } | null
}

const count = (answer: Answer, prefix: string): number => answer.findings.filter((f) => f.code.startsWith(prefix)).length
/** The findings but those the plan accepts. */
const unaccepted = (answer: Answer): Finding[] => answer.findings.filter((f) => f.severity !== 'accepted')
const codes = (answer: Answer, code: string): number => answer.findings.filter((f) => f.code === code).length

async function ci(dir: string, ...args: string[]): Promise<{ status: number; answer: Answer; text: string }> {
  const json = await grid(dir, 'ci', 'house.json', ...args, '--json')
  expect(json.err).toBe('')
  const plain = await grid(dir, 'ci', 'house.json', ...args)
  return { status: json.status, answer: JSON.parse(json.out) as Answer, text: plain.out }
}

describe('grid ci checks the set that ships (SHT-86)', () => {
  let dir: string
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'grid-which-'))
    made.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'house.json'), house)
    const run = await grid(dir, 'part', 'house.json', '--kind', 'plan', '--floor', 'ground', '--scale', '50', '--layers', '{}', '--out', 'ground50.svg')
    expect(run.status).toBe(0)
    const part = readFileSync(join(dir, 'exports', 'ground50.svg'), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
    const page = `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297"><g transform="translate(20 20)">${part}</g>${text(20, 250, 3.5, 'Scale 1:50')}${text(300, 275, 5, 'Ground floor plan')}${text(390, 287, 5, 'A-101')}</svg>`
    mkdirSync(join(dir, 'pages'))
    writeFileSync(join(dir, 'pages', '01-ground.svg'), page)
    const composed = await grid(dir, 'compose', 'pages', '--out', 'exports/set.pdf')
    expect(composed.err).toBe('')
    expect(composed.status).toBe(0)
  }, 180_000)

  it('checks Grid\'s own set with sheet/* when no composed set is named, as before', async () => {
    const { status, answer, text } = await ci(dir)
    expect(status).toBe(0)
    expect(answer.set).toBe('own')
    expect(answer.composed).toBeNull()
    expect(codes(answer, 'sheet/text-small')).toBe(OWN_SMALL)
    expect(codes(answer, 'sheet/text-over-line')).toBe(OWN_OVER)
    expect(codes(answer, 'sheet/sparse')).toBe(OWN_SPARSE)
    expect(answer.findings).toHaveLength(OWN_SMALL + OWN_OVER + OWN_SPARSE)
    expect(count(answer, 'pages/')).toBe(0)
    for (const check of OWN_CHECKS) expect(answer.checks).toContain(check)
    // One line says which set: the first of the answer.
    expect(text.split('\n')[0]).toBe('Set checked: Grid\'s own construction set, built from the plan (sheet/*). To check a composed set instead, give composed, or name it with composed in the plan\'s sheet file.')
    expect(text.trimEnd().split('\n').at(-1)).toBe('ci: pass')
  }, 180_000)

  it('checks the composed set with pages/* and builds none of Grid\'s own with --composed, with no sheet/* finding', async () => {
    const { status, answer, text } = await ci(dir, '--composed', 'exports/set.pdf')
    expect(status).toBe(0)
    expect(answer.set).toBe('composed')
    expect(answer.composed?.pdf).toBe('exports/set.pdf')
    expect(count(answer, 'sheet/')).toBe(0)
    expect(unaccepted(answer)).toEqual([])
    expect(answer.findings.map((f) => f.code)).toEqual(LEFT_OUT.map(() => 'pages/kind-missing'))
    expect(answer.pass).toBe(true)
    // No check of Grid's own sheets ran: every check listed after the plan's own is a composed set's.
    expect(answer.checks.some((name) => name.startsWith('the composed set'))).toBe(true)
    for (const check of OWN_CHECKS) expect(answer.checks).not.toContain(check)
    expect(text.split('\n')[0]).toBe('Set checked: the composed set "exports/set.pdf", named in the call (pages/*); Grid\'s own construction set is not checked.')
  }, 180_000)

  it('does the same with "composed": "exports/set.pdf" in house.sheet.json, and says it was named there', async () => {
    const flag = await ci(dir, '--composed', 'exports/set.pdf')
    writeFileSync(join(dir, 'house.sheet.json'), '{"version":"1","composed":"exports/set.pdf"}\n')
    try {
      const named = await ci(dir)
      expect(named.status).toBe(flag.status)
      expect(named.answer).toEqual(flag.answer)
      expect(named.text.split('\n')[0]).toBe('Set checked: the composed set "exports/set.pdf", named by composed in "house.sheet.json" (pages/*); Grid\'s own construction set is not checked.')
      expect(named.text.split('\n').slice(1)).toEqual(flag.text.split('\n').slice(1))
      // --sheets own checks Grid's own set though the file names a composed one.
      const own = await ci(dir, '--sheets', 'own')
      expect(own.answer.set).toBe('own')
      expect(own.answer.findings).toHaveLength(OWN_SMALL + OWN_OVER + OWN_SPARSE)
    } finally {
      rmSync(join(dir, 'house.sheet.json'))
    }
  }, 180_000)

  it('names the file that names a composed set it cannot read', async () => {
    writeFileSync(join(dir, 'house.sheet.json'), '{"version":"1","composed":"exports/none.pdf"}\n')
    try {
      const run = await grid(dir, 'ci', 'house.json')
      expect(run.status).not.toBe(0)
      expect(run.err).toMatch(/"house\.sheet\.json" names the composed set "exports\/none\.pdf": No "exports\/none\.parts\.json" beside "exports\/none\.pdf"/)
    } finally {
      rmSync(join(dir, 'house.sheet.json'))
    }
  })

  it('checks both with --sheets both, each family as many findings as when checked alone', async () => {
    const own = await ci(dir)
    const composed = await ci(dir, '--composed', 'exports/set.pdf')
    const both = await ci(dir, '--composed', 'exports/set.pdf', '--sheets', 'both')
    expect(both.status).toBe(0)
    expect(both.answer.set).toBe('both')
    expect(codes(both.answer, 'sheet/text-small')).toBe(OWN_SMALL)
    expect(codes(both.answer, 'sheet/text-over-line')).toBe(OWN_OVER)
    expect(count(both.answer, 'pages/')).toBe(count(composed.answer, 'pages/'))
    expect(both.answer.findings.map((f) => f.line).sort()).toEqual([...own.answer.findings, ...composed.answer.findings].map((f) => f.line).sort())
    expect(both.text.split('\n')[0]).toBe('Sets checked: Grid\'s own construction set (sheet/*) and the composed set "exports/set.pdf", named in the call (pages/*).')
  }, 180_000)

  it('refuses --sheets both with no composed set named, and --sheets own with one', async () => {
    const none = await grid(dir, 'ci', 'house.json', '--sheets', 'both')
    expect(none.status).not.toBe(0)
    expect(none.err).toMatch(/--sheets both checks Grid's set and a composed one, and no composed set is named: name one with composed, or by composed in "house\.sheet\.json"/)
    const clash = await grid(dir, 'ci', 'house.json', '--sheets', 'own', '--composed', 'exports/set.pdf')
    expect(clash.status).not.toBe(0)
    expect(clash.err).toMatch(/--sheets own checks Grid's own construction set only/)
  })

  it('builds the same bytes in each mode with --repeat, and builds Grid\'s own PDF only when it is checked', async () => {
    for (const args of [[], ['--composed', 'exports/set.pdf'], ['--composed', 'exports/set.pdf', '--sheets', 'both']]) {
      const run = await ci(dir, ...args, '--repeat')
      expect(run.status).toBe(0)
      expect(run.answer.checks).toContain('the same plan builds the same bytes')
      expect(codes(run.answer, 'sheet/bytes-differ')).toBe(0)
      expect(run.text.split('\n')[0]).toMatch(/^Sets? checked: /)
      expect(run.text.trimEnd().split('\n').at(-1)).toBe('ci: pass')
    }
    const project = openProject(dir, dir)
    const date = '2026-01-01T00:00:00.000Z'
    const svgOnly = await buildOnce(project, 'house.json', date, ['svg'])
    expect(svgOnly.pdf).toBeNull()
    expect(svgOnly.svg).toBeInstanceOf(Uint8Array)
    expect(repeatFindingsOf(svgOnly, await buildOnce(project, 'house.json', date, ['svg']))).toEqual([])
  }, 300_000)

  it('leaves the construction set\'s pictures as they were: a ground floor plan page has the same bytes with the key in the sheet file and after a check', async () => {
    const project = openProject(dir, dir)
    const date = '2026-01-01T00:00:00.000Z'
    const pageOf = async (): Promise<Uint8Array> => {
      const { set } = await readConstructionSet(project, 'house.json', null, undefined, date, {})
      const plans = set.pages.find((one) => one.family === 'plans')
      expect(plans).toBeDefined()
      return drawingSheetPng(plans!, 800)
    }
    const before = await pageOf()
    writeFileSync(join(dir, 'house.sheet.json'), '{"version":"1","composed":"exports/set.pdf"}\n')
    try {
      await ci(dir, '--sheets', 'both')
      const after = await pageOf()
      expect(Buffer.from(after).equals(Buffer.from(before))).toBe(true)
    } finally {
      rmSync(join(dir, 'house.sheet.json'))
    }
  }, 300_000)
})
