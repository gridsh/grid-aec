import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { revisionChanges } from '../../api'
import { runGrid } from '../../command/main'
import { loadPlanText } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { setMarker } from '../../versions/markers'
import { readConstructionSet } from '../sheetFile'
import { drawnChanges } from '../set/revisions'
import type { SetPage } from '../set/page'
import { pdfPageCount, readPdf } from './readPdf'

/**
 * SHT-74: every sheet of the construction set carries the plan's revisions, read from git: an
 * issue is a tag on a commit that holds the plan, lettered A, B, C in the order of history. The
 * title block holds the revision table, each sheet its own letter (the latest issue that changed
 * what it draws), and clouds mark what changed since the last issue, each with its letter.
 */

const HOUSE = readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')

/** The two-floor house with its ground-floor bedroom named Bed 2: 0 to 5 m by 4 to 8 m, the bathroom east of it past the wall at x = 5 m. */
function house(): { walls: { id: string; start: number[]; end: number[] }[]; rooms: { id: string; name: string }[]; openings: { id: string; width: number }[] } {
  const plan = JSON.parse(HOUSE)
  plan.rooms.find((room: { id: string }) => room.id === 'bedroom').name = 'Bed 2'
  return plan
}

/** Bed 2 widened by 0.30 m: the wall between it and the bathroom moved from x = 5.00 to 5.30 m, the walls it meets cut there. */
function widened(): ReturnType<typeof house> {
  const plan = house()
  const wall = (id: string) => plan.walls.find((w) => w.id === id)!
  wall('bb').start = [5.3, 4]
  wall('bb').end = [5.3, 8]
  wall('kb1').end = [5.3, 4]
  wall('kb2').start = [5.3, 4]
  wall('n1').end = [5.3, 8]
  wall('n2').start = [5.3, 8]
  return plan
}

const gitThere = spawnSync('git', ['--version']).status === 0

function git(dir: string, at: string, ...args: string[]): void {
  const env = { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') }
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, env })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.toString()}`)
}

function texts(nodes: readonly SvgChild[]): string[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [node] : texts(node.children)))
}

function parts(nodes: readonly SvgChild[], part: string): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(node.attrs['data-part'] === part ? [node] : []), ...parts(node.children, part)]))
}

/** Where a plan point lands on the paper, by the floor drawing's place and view. */
function onPaper(page: SetPage, x: number, y: number): { x: number; y: number } {
  const svg = parts(page.nodes, 'floor-drawing')[0]!
  const [bx, by, bw, bh] = String(svg.attrs['viewBox']).split(' ').map(Number) as [number, number, number, number]
  const [left, top, width, height] = ['x', 'y', 'width', 'height'].map((name) => Number(svg.attrs[name])) as [number, number, number, number]
  const s = Math.min(width / bw, height / bh)
  return { x: left + (width - bw * s) / 2 + (x - bx) * s, y: top + (height - bh * s) / 2 + (-y - by) * s }
}

/** The box round a cloud's outline, from the points of its path. */
function cloudBox(cloud: SvgNode): { minX: number; minY: number; maxX: number; maxY: number } {
  const values = String(cloud.attrs['d']).match(/-?\d+(?:\.\d+)?/g)!.map(Number)
  const xs = values.filter((_, i) => i % 2 === 0)
  const ys = values.filter((_, i) => i % 2 === 1)
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

const inside = (box: ReturnType<typeof cloudBox>, p: { x: number; y: number }): boolean => p.x > box.minX && p.x < box.maxX && p.y > box.minY && p.y < box.maxY

const plansOf = (pages: readonly SetPage[], floor: string): SetPage[] => pages.filter((page) => page.family === 'plans' && page.floor === floor)
const revisionCell = (page: SetPage): string => texts(parts(page.nodes, 'sheet-revision')).join('')
const tableRows = (page: SetPage): { letter: string; texts: string[] }[] => parts(page.nodes, 'revision-row').map((row) => ({ letter: String(row.attrs['data-letter']), texts: texts([row]) }))

describe.skipIf(!gitThere)('revisions read from git tags (SHT-74)', () => {
  let dir: string
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-set-revisions-'))
    git(dir, '2026-10-01T09:00:00+01:00', 'init', '-q', '-b', 'main')
    // A tag on a commit that does not hold the plan is no issue.
    writeFileSync(join(dir, 'notes.txt'), 'brief\n')
    git(dir, '2026-10-01T09:00:00+01:00', 'add', 'notes.txt')
    git(dir, '2026-10-01T09:00:00+01:00', 'commit', '-q', '-m', 'Notes')
    git(dir, '2026-10-01T09:00:00+01:00', 'tag', 'v0')
    writeFileSync(join(dir, 'house.json'), JSON.stringify(house(), null, 2))
    git(dir, '2026-11-02T10:00:00+01:00', 'add', 'house.json')
    git(dir, '2026-11-02T10:00:00+01:00', 'commit', '-q', '-m', 'First layout')
    git(dir, '2026-11-02T10:00:00+01:00', 'tag', '-a', 'rev-A', '-m', 'Issued for comment')
    writeFileSync(join(dir, 'house.json'), JSON.stringify(widened(), null, 2))
    // Late in the evening five hours behind UTC: the issue's own day is the 20th.
    git(dir, '2026-11-20T23:30:00-05:00', 'commit', '-q', '-am', 'Bed 2 widened by 300 mm')
    git(dir, '2026-11-20T23:30:00-05:00', 'tag', 'rev-B')
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const setAt = async (since?: string) => (await readConstructionSet(openProject(dir, dir), 'house.json', null, undefined, '2026-12-01', since === undefined ? {} : { since })).set.pages

  it('puts the revision table, rows A and B with their days, descriptions and who issued them, in the title block of every sheet', async () => {
    const pages = await setAt()
    expect(pages.length).toBeGreaterThan(5)
    for (const page of pages) {
      expect(tableRows(page)).toEqual([
        // An annotated tag's message is the description; a lightweight tag's is its commit's first line.
        { letter: 'A', texts: ['A', '2 NOV 2026', 'Issued for comment', 'Grid test'] },
        { letter: 'B', texts: ['B', '20 NOV 2026', 'Bed 2 widened by 300 mm', 'Grid test'] },
      ])
    }
  }, 240_000)

  it('letters the ground floor plan B, with one cloud lettered B round the wall Bed 2 was widened by; the first floor, unchanged, stays at A with no cloud', async () => {
    const pages = await setAt()
    const [ground] = plansOf(pages, 'ground')
    const [first] = plansOf(pages, 'first')
    expect(ground!.revision).toBe('B')
    expect(revisionCell(ground!)).toBe('B')
    const clouds = parts(ground!.nodes, 'revision-cloud')
    expect(clouds.map((cloud) => cloud.attrs['data-letter'])).toEqual(['B'])
    expect(texts(parts(ground!.nodes, 'revision-triangle'))).toEqual(['B'])
    const box = cloudBox(clouds[0]!)
    // Round the wall where it stood (x = 5.00 m) and where it stands (x = 5.30 m), from y = 4 to 8 m.
    for (const [x, y] of [[5, 4.5], [5.3, 4.5], [5, 7.5], [5.3, 7.5]] as const) expect(inside(box, onPaper(ground!, x, y))).toBe(true)
    // Not round the hall, the kitchen or the rest of Bed 2.
    for (const [x, y] of [[2, 2], [7.5, 2], [2.5, 6], [8, 6]] as const) expect(inside(box, onPaper(ground!, x, y))).toBe(false)
    expect(first!.revision).toBe('A')
    expect(revisionCell(first!)).toBe('A')
    expect(parts(first!.nodes, 'revision-cloud')).toEqual([])
  }, 240_000)

  it('marks the room schedule\'s two changed rows with B, and the cover indexes each sheet by its own letter', async () => {
    const pages = await setAt()
    const rooms = pages.find((page) => page.title === 'Room schedule')!
    expect(rooms.revision).toBe('B')
    // The table's cells are its text at 2.5 mm; the title block's are smaller and larger.
    const cells = rooms.nodes.filter((node) => node.tag === 'text' && node.attrs['font-size'] === '2.5').flatMap((node) => texts([node]))
    expect(cells.filter((text) => text === 'B')).toHaveLength(2)
    expect(cells).toContain('Rev.')
    const openings = pages.find((page) => page.title === 'Door and window schedule')!
    // The door moved with its wall, but every row reads the same.
    expect(openings.revision).toBe('A')
    const cover = pages[0]!
    expect(cover.revision).toBe('B')
    const index = texts(parts(cover.nodes, 'drawing-index')).filter((text) => /^[A-Z]$/.test(text))
    expect(index).toEqual(pages.slice(1).map((page) => page.revision))
  }, 240_000)

  it('draws the clouds against the issue --since names, by its name or its letter, and refuses one it does not know', async () => {
    const ground = async (since?: string) => parts(plansOf(await setAt(since), 'ground')[0]!.nodes, 'revision-cloud').map((cloud) => cloud.attrs['d'])
    const byDefault = await ground()
    expect(await ground('rev-A')).toEqual(byDefault)
    expect(await ground('A')).toEqual(byDefault)
    expect(await ground('rev-B')).toEqual([])
    await expect(setAt('permit')).rejects.toThrow('There is no issue "permit" to draw the clouds against: give one of rev-A (A), rev-B (B), by its name or its letter.')
    // The command passes --since on: a name that is no issue is refused there too, and nothing is written.
    let err = ''
    const status = await runGrid(['sheet', 'house.json', '--since', 'permit', '--date', '2026-12-01', '--out', 'since.pdf'], { stdout: () => {}, stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
    expect(status).not.toBe(0)
    expect(err).toContain('give one of rev-A (A), rev-B (B)')
    expect(existsSync(join(dir, 'since.pdf'))).toBe(false)
    const fine = await runGrid(['sheet', 'house.json', '--since', 'A', '--date', '2026-12-01', '--out', 'since.pdf'], { stdout: () => {}, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
    expect(fine).toBe(0)
  }, 240_000)

  it('reads the tags packed and the objects in a pack the same', async () => {
    const copy = mkdtempSync(join(tmpdir(), 'grid-set-revisions-packed-'))
    try {
      spawnSync('cp', ['-R', `${dir}/.`, copy])
      git(copy, '2026-11-21T09:00:00Z', 'gc', '-q')
      git(copy, '2026-11-21T09:00:00Z', 'pack-refs', '--all')
      const pages = (await readConstructionSet(openProject(copy, copy), 'house.json', null, undefined, '2026-12-01')).set.pages
      expect(tableRows(pages[0]!).map((row) => row.texts[2])).toEqual(['Issued for comment', 'Bed 2 widened by 300 mm'])
      expect(plansOf(pages, 'ground')[0]!.revision).toBe('B')
    } finally {
      rmSync(copy, { recursive: true, force: true })
    }
  }, 240_000)

  it('gives the same bytes for the same repository and date', async () => {
    const run = async (out: string) => {
      const status = await runGrid(['sheet', 'house.json', '--date', '2026-12-01', '--out', out], { stdout: () => {}, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
      expect(status).toBe(0)
      return new Uint8Array(readFileSync(join(dir, out)))
    }
    const one = await run('one.pdf')
    const two = await run('two.pdf')
    expect(Buffer.from(one).equals(Buffer.from(two))).toBe(true)
    const words = Array.from({ length: pdfPageCount(one) }, (_, i) => readPdf(one, i).texts.map((t) => t.text).join(' ')).join(' ')
    expect(words).toContain('Issued for comment')
    expect(words).toContain('Bed 2 widened by 300 mm')
  }, 240_000)

  it('clouds a change made since the last issue with the next letter, against that issue, and keeps the table to the issues', async () => {
    const copy = mkdtempSync(join(tmpdir(), 'grid-set-revisions-after-'))
    try {
      spawnSync('cp', ['-R', `${dir}/.`, copy])
      // The kitchen window on the south wall, 1.20 m wide, made 1.50 m: not committed, not tagged.
      const plan = widened()
      plan.openings.find((o) => o.id === 'win_k')!.width = 1.5
      writeFileSync(join(copy, 'house.json'), JSON.stringify(plan, null, 2))
      const pages = (await readConstructionSet(openProject(copy, copy), 'house.json', null, undefined, '2026-12-01')).set.pages
      expect(tableRows(pages[0]!).map((row) => row.letter)).toEqual(['A', 'B'])
      const ground = plansOf(pages, 'ground')[0]!
      expect(ground.revision).toBe('B')
      const clouds = parts(ground.nodes, 'revision-cloud')
      expect(clouds.map((cloud) => cloud.attrs['data-letter'])).toEqual(['C'])
      // Round the window, 2.00 m from the wall's start at x = 4: from x = 6.00 to 7.50 m on y = 0.
      const box = cloudBox(clouds[0]!)
      expect(inside(box, onPaper(ground, 6.75, 0))).toBe(true)
      expect(inside(box, onPaper(ground, 5.15, 6))).toBe(false)
      const elevations = pages.find((page) => page.family === 'elevations')!
      expect(parts(elevations.nodes, 'revision-cloud').map((cloud) => cloud.attrs['data-letter'])).toEqual(['C'])
    } finally {
      rmSync(copy, { recursive: true, force: true })
    }
  }, 240_000)
})

describe('revisions from start markers, with no git (SHT-74)', () => {
  let dir: string
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-set-markers-'))
    const project = openProject(dir, dir)
    writeFileSync(join(dir, 'house.json'), JSON.stringify(house(), null, 2))
    setMarker(project, 'house.json', 'start', JSON.stringify(house(), null, 2), '2026-11-02T09:00:00.000Z', { by: 'A. Architect', note: 'First layout for the client' })
    setMarker(project, 'house.json', 'after-review', JSON.stringify(widened(), null, 2), '2026-11-09T09:00:00.000Z')
    writeFileSync(join(dir, 'house.json'), JSON.stringify(widened(), null, 2))
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('letters two markers A and B, as the revision block does, and says nothing of git', async () => {
    const pages = (await readConstructionSet(openProject(dir, dir), 'house.json', null, undefined, '2026-12-01')).set.pages
    expect(tableRows(pages[0]!)).toEqual([
      { letter: 'A', texts: ['A', '2 NOV 2026', 'First layout for the client', 'A. Architect'] },
      { letter: 'B', texts: ['B', '9 NOV 2026', 'after-review'] },
    ])
    expect(plansOf(pages, 'ground')[0]!.revision).toBe('B')
    expect(plansOf(pages, 'first')[0]!.revision).toBe('A')
    expect(parts(plansOf(pages, 'ground')[0]!.nodes, 'revision-cloud').map((cloud) => cloud.attrs['data-letter'])).toEqual(['B'])
    for (const page of pages) expect(texts(page.nodes).join(' ')).not.toMatch(/\bgit\b|\bcommit/i)
  }, 240_000)
})

describe('what changed, drawing by drawing (SHT-74)', () => {
  const read = (plan: unknown) => loadPlanText(null, 'house.json', JSON.stringify(plan), 'house.json').plan

  it('finds the moved wall and its door on the ground floor plan only, as boxes where they stood and stand', () => {
    const changes = drawnChanges(read(house()), read(widened()))
    // The wall 0.10 m thick on x = 5.00 and 5.30 m, from y = 4 to 8 m (to its ends' faces), and its door 1.00 m along it.
    expect(changes.plans['ground']).toEqual([
      { minX: 4.95, minY: 3.95, maxX: 5.05, maxY: 8.05 },
      { minX: 4.95, minY: 4.95, maxX: 5.05, maxY: 5.95 },
      { minX: 5.25, minY: 3.95, maxX: 5.35, maxY: 8.05 },
      { minX: 5.25, minY: 4.95, maxX: 5.35, maxY: 5.95 },
    ].map((box) => expect.objectContaining(Object.fromEntries(Object.entries(box).map(([k, v]) => [k, expect.closeTo(v, 6)])))))
    expect(changes.plans['first']).toEqual([])
    // The walls cut where the moved wall meets them read as the same runs: no elevation changed.
    expect(Object.values(changes.elevations).flat()).toEqual([])
    // Bed 2 and the bathroom grew and shrank: their rows of the room schedule changed.
    expect(changes.schedules.rooms).toHaveLength(2)
    expect(changes.schedules.openings).toEqual([])
  })

  it('finds a window widened from 1.20 to 1.50 m on the north elevation alone, and its row of the schedule', () => {
    const wider = house()
    wider.openings.find((o) => o.id === 'win_b')!.width = 1.5
    const changes = drawnChanges(read(house()), read(wider))
    expect(changes.elevations['north']!.map((box) => Math.round((box.maxX - box.minX) * 100) / 100)).toEqual([1.2, 1.5])
    for (const side of ['east', 'south', 'west']) expect(changes.elevations[side]).toEqual([])
    expect(changes.schedules.openings).toEqual(['W1'])
  })

  it('is the library\'s revisionChanges, which reads two plans in memory and refuses one it cannot read', () => {
    const answer = revisionChanges(house(), widened())
    expect(answer.ok).toBe(true)
    if (answer.ok) {
      expect(answer.changes.plans['ground']).toHaveLength(4)
      expect(answer.changes.plans['first']).toEqual([])
    }
    expect(revisionChanges('not a plan', widened()).ok).toBe(false)
  })
})
