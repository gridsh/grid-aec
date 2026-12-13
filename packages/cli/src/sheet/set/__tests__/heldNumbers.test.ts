import { spawnSync } from 'child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import type { SvgChild } from '@ongrid/viewer/src/picture/svgNode'
import { compileRooms } from '../../../api'
import { openProject } from '../../../fs/projectFiles'
import { callIn } from '../../../versions/__tests__/inFolder'
import { readConstructionSet, type SheetMaking } from '../../sheetFile'
import { pageDrawingIds } from '../held'
import type { SetPage } from '../page'

/**
 * SHT-100: once a set is issued its sheet numbers hold. The sample house (`docs/samples/house.rooms`)
 * with sections A and B, its set on A4 so that both sections fill one sheet at 1:200, is
 * committed with its sheet file and tagged `rev-A`:
 *
 *   A-00, A-01 the cover and index; A-02 and A-03 the ground and first floor plans at 1:200; A-04
 *   the elevations at 1:200; A-05 sections A and B at 1:200; A-06 to A-11 the interior elevations,
 *   when the sheet list names them, then the schedules.
 *
 * Each test changes the plan or its sheet file in the working tree, and reads the set again.
 */
const rooms = readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.rooms'), 'utf8')
const SECTIONS = [
  { name: 'A', from: [2.25, -1], to: [2.25, 10.6] },
  { name: 'B', from: [-1, 2.5], to: [9, 2.5] },
]
const SECTION_C = { name: 'C', from: [6.85, -1], to: [6.85, 10.6] }
const LIST = ['cover', 'plans', 'elevations', 'sections', 'schedules']
const words = (list: readonly string[] = LIST): string => `${JSON.stringify({ version: '1', sheets: { paper: 'A4', list } })}\n`

function plan(text: string = rooms, sections: readonly object[] = SECTIONS): string {
  const out = compileRooms(text)
  if (!out.ok) throw new Error(JSON.stringify(out))
  return `${JSON.stringify({ ...out.file, sections }, null, 2)}\n`
}

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

function git(dir: string, ...args: string[]): string {
  const run = spawnSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') } })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr}`)
  return run.stdout.trim()
}

/** A folder with the house and its sheet file, committed and tagged rev-A. */
function house(sheet: string = words()): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-held-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), plan())
  writeFileSync(join(dir, 'plan.sheet.json'), sheet)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.name', 'Grid test')
  git(dir, 'config', 'user.email', 'test@example.invalid')
  git(dir, 'add', 'plan.json', 'plan.sheet.json', 'grid.json')
  git(dir, 'commit', '-q', '-m', 'For comment')
  git(dir, 'tag', '-a', 'rev-A', '-m', 'Issued for comment')
  return dir
}

interface Sheet {
  readonly number: string
  readonly title: string
  readonly scale: string | null
  readonly drawings: readonly string[]
}

async function setOf(dir: string, making: SheetMaking = {}): Promise<{ sheets: Sheet[]; pages: readonly SetPage[]; notes: readonly string[] }> {
  const { set } = await readConstructionSet(openProject(dir, dir, 'project'), 'plan.json', null, 'en', '2026-12-01', making)
  return { sheets: set.pages.map((page) => ({ number: page.number, title: page.title, scale: page.scale, drawings: pageDrawingIds(page) })), pages: set.pages, notes: set.notes }
}

/** The texts under a node, each string once, in order. */
function texts(nodes: readonly SvgChild[]): string[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [node] : texts(node.children)))
}

/** The drawing index's texts, over every cover page. */
function indexTexts(pages: readonly SetPage[]): string[] {
  const out: string[] = []
  const walk = (nodes: readonly SvgChild[]): void => {
    for (const node of nodes) {
      if (typeof node === 'string') continue
      if (node.attrs['data-part'] === 'drawing-index') out.push(...texts(node.children))
      else walk(node.children)
    }
  }
  for (const page of pages.filter((one) => one.family === 'cover')) walk(page.nodes)
  return out
}

async function renumbered(dir: string): Promise<string[]> {
  const answer = await callIn(dir, 'grid_ci', { since: 'git', whole: true })
  expect(answer.isError, answer.text).toBe(false)
  return (answer.data!['findings'] as { code: string; line: string }[]).filter((f) => f.code === 'sheet/renumbered' || f.code === 'sheet/rescaled').map((f) => f.line)
}

const brief = (sheets: readonly Sheet[]): string[] => sheets.map((s) => `${s.number} ${s.title} ${s.scale ?? 'NTS'}`)

describe('the construction set keeps its sheet numbers after an issue (SHT-100)', () => {
  it('keeps every number, title and scale where one window moved, and grid ci finds no sheet renumbered', async () => {
    const dir = house()
    const before = await setOf(dir)
    expect(brief(before.sheets)).toEqual([
      'A-00 Cover and drawing index NTS',
      'A-01 Cover and drawing index NTS',
      'A-02 Ground floor plan, floor level ±0.000 1:200',
      'A-03 First floor plan, floor level +2.850 1:200',
      'A-04 Elevations 1:200',
      'A-05 Sections 1:200',
      'A-06 Door and window schedule NTS',
      'A-07 Door and window schedule NTS',
      'A-08 Room schedule NTS',
    ])
    expect(before.sheets[5]!.drawings).toEqual(['section:A', 'section:B'])
    // The kitchen's north window 2.0 m from the west instead of 1.3 m.
    writeFileSync(join(dir, 'plan.json'), plan(rooms.replace('w-kitchen in kitchen north, 1.3 from west', 'w-kitchen in kitchen north, 2.0 from west')))
    const after = await setOf(dir)
    expect(brief(after.sheets)).toEqual(brief(before.sheets))
    expect(await renumbered(dir)).toEqual([])
  }, 600_000)

  it('puts a section added on A-05a, after the sections it joins, and every other sheet keeps its number', async () => {
    const dir = house()
    const before = await setOf(dir)
    writeFileSync(join(dir, 'plan.json'), plan(rooms, [...SECTIONS, SECTION_C]))
    const after = await setOf(dir)
    const added = after.sheets.find((sheet) => sheet.drawings.includes('section:C'))!
    expect(added).toMatchObject({ number: 'A-05a', title: 'Sections', scale: '1:200', drawings: ['section:C'] })
    expect(brief(after.sheets.filter((sheet) => sheet !== added))).toEqual(brief(before.sheets))
    expect(await renumbered(dir)).toEqual([])
  }, 600_000)

  it('keeps the sections at 1:200 when the house is 1.2 m longer: section B goes on A-05a and nothing after it is renumbered', async () => {
    const dir = house()
    const before = await setOf(dir)
    // The kitchen and the bedroom over it 4.6 m deep for 3.4: sections A and B no longer fit one A4 sheet at 1:200.
    writeFileSync(join(dir, 'plan.json'), plan(rooms.replace('kitchen  4.2 x 3.4', 'kitchen  4.2 x 4.6').replace('bedroom  4.2 x 3.4', 'bedroom  4.2 x 4.6')))
    const after = await setOf(dir)
    const sections = after.sheets.filter((sheet) => sheet.title === 'Sections')
    expect(sections.map((sheet) => [sheet.number, sheet.scale, sheet.drawings])).toEqual([
      ['A-05', '1:200', ['section:A']],
      ['A-05a', '1:200', ['section:B']],
    ])
    expect(brief(after.sheets.filter((sheet) => sheet.number !== 'A-05a'))).toEqual(brief(before.sheets))
    expect(await renumbered(dir)).toEqual([])
    // Laid out afresh, the two sections drop to 1:250 to share one sheet, as Grid numbers a set with no issue.
    const fresh = await setOf(dir, { renumber: true })
    expect(fresh.sheets.filter((sheet) => sheet.title === 'Sections').map((sheet) => [sheet.number, sheet.scale])).toEqual([['A-05', '1:250']])
  }, 600_000)

  it('keeps the plans at 1:200 when the house is 56.6 m longer, each floor going on over inserted pages; the elevations, too long for a sheet at 1:200, fall to 1:500 and say so', async () => {
    const dir = house()
    // The kitchen and the bedroom over it 60 m deep: each floor about 66 m long, 330 mm at 1:200, more than an A4 sheet holds.
    writeFileSync(join(dir, 'plan.json'), plan(rooms.replace('kitchen  4.2 x 3.4', 'kitchen  4.2 x 60').replace('bedroom  4.2 x 3.4', 'bedroom  4.2 x 60')))
    const after = await setOf(dir)
    expect(brief(after.sheets.filter((sheet) => /plan,/.test(sheet.title) || sheet.title === 'Elevations'))).toEqual([
      'A-02 Ground floor plan, floor level ±0.000 1:200',
      'A-02a Ground floor plan, floor level ±0.000 1:200',
      'A-02b Ground floor plan, floor level ±0.000 1:200',
      'A-02c Ground floor plan, floor level ±0.000 1:200',
      'A-03 First floor plan, floor level +2.850 1:200',
      'A-03a First floor plan, floor level +2.850 1:200',
      'A-03b First floor plan, floor level +2.850 1:200',
      'A-03c First floor plan, floor level +2.850 1:200',
      'A-04 Elevations 1:500',
      'A-04a Elevations 1:500',
    ])
    expect(after.notes).toContain('Elevations: they do not fit A4 at 1:200, so they are printed at 1:500.')
    expect(after.sheets.map((sheet) => sheet.number).filter((number) => !/[a-z]$/.test(number))).toEqual(['A-00', 'A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08'])
  }, 600_000)

  it('leaves the interior elevations\' numbers unused when the sheet list drops them, each "Withdrawn" in the drawing index', async () => {
    const dir = house(words(['cover', 'plans', 'elevations', 'sections', 'interior-elevations', 'schedules']))
    const before = await setOf(dir)
    const interiors = before.sheets.filter((sheet) => sheet.title.startsWith('Interior elevations'))
    // Twelve sheets of interior elevations on A4, A-06 to A-17, at 1:50.
    expect(interiors.map((sheet) => sheet.number)).toEqual(['A-06', 'A-07', 'A-08', 'A-09', 'A-10', 'A-11', 'A-12', 'A-13', 'A-14', 'A-15', 'A-16', 'A-17'])
    writeFileSync(join(dir, 'plan.sheet.json'), words())
    const after = await setOf(dir)
    expect(after.sheets.some((sheet) => sheet.title.startsWith('Interior elevations'))).toBe(false)
    // Every other sheet keeps its number: the schedules stay on A-18 to A-20.
    expect(brief(after.sheets)).toEqual(brief(before.sheets.filter((sheet) => !interiors.includes(sheet))))
    const index = indexTexts(after.pages)
    expect(index.filter((text) => text === 'Withdrawn')).toHaveLength(12)
    for (const sheet of interiors) expect(index.slice(index.indexOf(sheet.number), index.indexOf(sheet.number) + 4).join(' | ')).toMatch(new RegExp(`^${sheet.number} \\| Interior elevations: .* \\| Withdrawn \\| B$`))
    expect(after.notes).toContain(`Withdrawn since issue A, their numbers kept unused: ${interiors.map((sheet) => `${sheet.number} (${sheet.title})`).join(', ')}.`)
  }, 600_000)

  it('numbers the set afresh with renumber, as a set with no issue, and says so on the cover', async () => {
    const dir = house()
    const longer = plan(rooms.replace('kitchen  4.2 x 3.4', 'kitchen  4.2 x 4.6').replace('bedroom  4.2 x 3.4', 'bedroom  4.2 x 4.6'), [...SECTIONS, SECTION_C])
    writeFileSync(join(dir, 'plan.json'), longer)
    const fresh = await setOf(dir, { renumber: true })
    // As Grid numbers a set with no issue: in turn, the three sections sharing one sheet at 1:250.
    expect(brief(fresh.sheets)).toEqual([
      'A-00 Cover and drawing index NTS',
      'A-01 Cover and drawing index NTS',
      'A-02 Ground floor plan, floor level ±0.000 1:200',
      'A-03 First floor plan, floor level +2.850 1:200',
      'A-04 Elevations 1:200',
      'A-05 Sections 1:250',
      'A-06 Door and window schedule NTS',
      'A-07 Door and window schedule NTS',
      'A-08 Room schedule NTS',
    ])
    const note = 'The sheets are numbered afresh, not as at issue A (rev-A): a drawing may stand under another number than it had then.'
    expect(fresh.notes).toContain(note)
    expect(texts(fresh.pages[0]!.nodes).join(' ')).toContain('The sheets are numbered afresh')
    // Held, the same change keeps A-05 and inserts after it.
    expect((await setOf(dir)).sheets.filter((sheet) => sheet.title === 'Sections').map((sheet) => sheet.number)).toEqual(['A-05', 'A-05a', 'A-05b'])
  }, 600_000)
})
