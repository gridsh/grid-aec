/**
 * SHT-75: the cover's words read from the files beside the sample house (the words file and the
 * brief), as `grid sheet`, `grid_sheet` and `grid ci` read them: the set's report, the check of
 * software traces, and the same bytes twice.
 */
import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../../command/main'
import { loadPlan } from '../../../command/plan'
import { constructionOf } from '../../../ci/construction'
import { buildOnce, firstDifference } from '../../../ci/repeat'
import { runCi } from '../../../ci/run'
import type { CiConstruction } from '../../../ci/context'
import { ciSetInMemory } from '../../../ci/read'
import { openProject } from '../../../fs/projectFiles'
import { bench, type Bench } from '../../../mcp/__tests__/replay/harness'
import { AUTHOR_WORDS } from '../coverWords'

const root = resolve(__dirname, '../../../../../..')
const house = JSON.parse(readFileSync(join(root, 'docs', 'samples', 'house.json'), 'utf8')) as unknown

/** An idea long enough to wrap, with words a sentence of Grid's own would never hold: a room's id and Grid's name. */
const words = {
  version: '1',
  idea: [
    'A narrow house set out on a 3.6 m Grid of its own, that turns its back to the lane and opens to the garden, with a wc under the stair so that the hall stays clear from the front door to the garden door.',
    'Every room upstairs is reached from one landing.',
  ],
  assumed: ['The bathroom about 4.5 m², to confirm with the family'],
  toDecide: ['Whether the study needs a door to the landing'],
  notes: ['All sizes in metres.'],
  // SHT-101: on A3, where the idea's first paragraph wraps; the set would choose A2 for the house.
  sheets: { paper: 'A3' },
}
const brief = { version: '1', rooms: [{ name: 'Bathroom', area: 4.5, level: 'should', source: 'assumed' }, { name: 'Study', level: 'should', source: 'assumed' }] }

describe('the cover\'s words in a project (SHT-75)', () => {
  let b: Bench
  beforeAll(() => {
    b = bench({ 'house.json': house, 'bare.json': house })
    b.write('house.sheet.json', words)
    b.write('house.brief.json', brief)
  })
  afterAll(() => b.close())

  it('says in grid_sheet\'s note which fields would hold the idea and the assumptions, only for a set whose cover has none', async () => {
    const bare = await b.call('grid_sheet', { plan: 'bare.json', date: '2026-12-11' })
    expect(bare.isError, bare.text).toBe(false)
    expect(String(bare.data?.['note'])).toContain('The cover carries no design idea and no assumptions: write them in the sheet file beside the plan as idea, assumed and toDecide.')
    const worded = await b.call('grid_sheet', { plan: 'house.json', date: '2026-12-11' })
    expect(worded.isError, worded.text).toBe(false)
    expect(String(worded.data?.['note'] ?? '')).not.toContain('The cover carries')
  }, 240_000)

  it('prints the families the words file lists, the cover first, and says one it lists with nothing to draw', async () => {
    b.write('listed.json', house)
    b.write('listed.sheet.json', { version: '1', idea: ['A house.'], sheets: { list: ['sections', 'plans', 'structure'] } })
    const listed = await b.call('grid_sheet', { plan: 'listed.json', date: '2026-12-11' })
    expect(listed.isError, listed.text).toBe(false)
    const kinds = (listed.data?.['pages'] as { kind: string }[]).map((page) => page.kind)
    expect([...new Set(kinds)]).toEqual(['cover', 'sections', 'plans'])
    expect(String(listed.data?.['note'])).toContain('The sheet list names structure, which has nothing to draw for this plan: no sheet of it is printed.')
  }, 240_000)

  describe('grid ci', () => {
    let built: Extract<CiConstruction, { sheets: unknown }>
    beforeAll(async () => {
      const project = openProject(b.folder, b.folder, 'project')
      const made = await constructionOf(project, 'house.json', loadPlan(project, 'house.json'))
      if ('problem' in made) throw new Error(made.problem)
      built = made
    }, 240_000)

    it('finds no software trace on the cover: the author\'s words, wrapped over lines, are theirs', () => {
      const traces = (sheets: typeof built.sheets) => runCi({ ...ciSetInMemory(built.plan), construction: { ...built, sheets } }).findings.filter((f) => f.code === 'sheet/software-trace')
      const cover = built.sheets.find((sheet) => sheet.family === 'cover')!
      // The idea's long paragraph is printed over more than one line, each marked as the author's.
      const authored = cover.printed.texts.filter((text) => text.parts.includes(AUTHOR_WORDS)).map((text) => text.text)
      expect(authored.some((line) => line.includes('Grid'))).toBe(true)
      expect(authored.some((line) => /\bwc\b/.test(line))).toBe(true)
      expect(authored).not.toContain(words.idea[0])
      expect(authored.join(' ')).toContain(words.idea[0])
      expect(traces(built.sheets)).toEqual([])
      // The control: the same lines, not marked as the author's, are read as Grid's and fail.
      const unmarked = built.sheets.map((sheet) => (sheet !== cover ? sheet : { ...sheet, printed: { ...sheet.printed, texts: sheet.printed.texts.map((text) => ({ ...text, parts: text.parts.filter((part) => part !== AUTHOR_WORDS) })) } }))
      expect(traces(unmarked)).toHaveLength(1)
    })

    it('builds the sample house with the cover\'s words the same, byte for byte, twice (--repeat)', async () => {
      let out = ''
      const status = await runGrid(['ci', 'house.json', '--repeat', '--json'], { stdout: (text) => (out += text), stderr: () => undefined, stdoutIsTerminal: false, cwd: b.folder })
      const data = JSON.parse(out) as { checks: string[]; findings: { code: string }[] }
      expect(data.checks).toContain('the same plan builds the same bytes')
      expect(data.findings.filter((f) => f.code === 'sheet/bytes-differ')).toEqual([])
      expect(data.findings.filter((f) => f.code === 'sheet/software-trace')).toEqual([])
      expect(typeof status).toBe('number')
      // The set itself was made both times, and its bytes are the same.
      const project = openProject(b.folder, b.folder, 'project')
      const [first, second] = [await buildOnce(project, 'house.json', '2026-12-11'), await buildOnce(project, 'house.json', '2026-12-11')]
      expect(first.pdf).not.toBeNull()
      expect(firstDifference(first.pdf!, second.pdf!)).toBeNull()
    }, 300_000)
  })
})
