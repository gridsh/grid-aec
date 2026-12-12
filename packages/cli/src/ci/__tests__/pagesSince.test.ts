import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRooms } from '../../api'
import { loadCanvas } from '../../draw/canvas'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { serverTool } from '../../mcp/serveTools'
import { ciTool } from '../../mcp/ciTool'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { composedSetOf, type ComposedPage } from '../checks/pagesRead'
import { pageRevision, readRevisions } from '../checks/pagesSince'
import { compareSets, type SheetSeen } from '../checks/sinceCompare'

/**
 * SHT-98: a composed set against the same set before a change. The set is the sample house's,
 * nine A3 pages (420 by 297 mm), each numbered in its bottom-right corner and writing its revision
 * in its strip (`Rev A`):
 *
 *   A-001 the cover; A-101 the ground floor and A-102 the first floor at 1:50; A-201 the north and
 *   south elevations and A-202 the east and west ones at 1:50; A-301 sections A, B and C at 1:100;
 *   A-401 the living room's south and west walls and A-402 the kitchen's north wall at 1:25; A-601
 *   the schedules.
 *
 * The change makes the house 1.2 m longer: the kitchen and the bedroom over it 4.6 m deep for 3.4,
 * so every drawing of it is drawn again from the plan after. Each test composes the set after in
 * one way and counts what `grid ci --composed <after> --since-set <before>` finds.
 */
const rooms = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.rooms'), 'utf8')
const SECTIONS = [
  { name: 'A', from: [2.25, -1], to: [2.25, 10.6] },
  { name: 'B', from: [-1, 2.5], to: [9, 2.5] },
  { name: 'C', from: [6.85, -1], to: [6.85, 10.6] },
]

function plan(longer: boolean): string {
  const text = longer ? rooms.replace('kitchen  4.2 x 3.4', 'kitchen  4.2 x 4.6').replace('bedroom  4.2 x 3.4', 'bedroom  4.2 x 4.6') : rooms
  expect(text === rooms).toBe(!longer)
  const out = compileRooms(text)
  if (!out.ok) throw new Error(JSON.stringify(out))
  return `${JSON.stringify({ ...out.file, sections: SECTIONS }, null, 2)}\n`
}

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

interface Drawn { readonly svg: string; readonly width: number; readonly height: number }

async function part(dir: string, out: string, args: readonly string[]): Promise<Drawn> {
  const run = await grid(dir, 'part', 'house.json', ...args, '--out', `${out}.svg`)
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
  const svg = readFileSync(join(dir, 'exports', `${out}.svg`), 'utf8')
  const size = /^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/.exec(svg)!
  return { svg: svg.replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"'), width: Number(size[1]), height: Number(size[2]) }
}

/** The house's drawings at their scales: the plans and elevations at `big`, the sections at 1:100, the walls at `wall`. */
interface House {
  readonly ground: Drawn
  readonly first: Drawn
  readonly north: Drawn
  readonly south: Drawn
  readonly east: Drawn
  readonly west: Drawn
  readonly A: Drawn
  readonly B: Drawn
  readonly C: Drawn
  readonly livingS: Drawn
  readonly livingW: Drawn
  readonly kitchenN: Drawn
}

async function drawings(dir: string, tag: string, big: number, wall: number): Promise<House> {
  const p = (kind: string, ...args: string[]): readonly string[] => ['--kind', kind, ...args]
  const side = (s: string): Promise<Drawn> => part(dir, `${tag}-e-${s}`, p('elevation', '--side', s, '--scale', String(big)))
  const cut = (s: string): Promise<Drawn> => part(dir, `${tag}-s-${s}`, p('section', '--section', s, '--scale', '100'))
  const inside = (room: string, way: string): Promise<Drawn> => part(dir, `${tag}-i-${room}-${way}`, p('interior', '--room', room, '--wall', way, '--scale', String(wall)))
  return {
    ground: await part(dir, `${tag}-ground`, p('plan', '--floor', 'ground', '--scale', String(big))),
    first: await part(dir, `${tag}-first`, p('plan', '--floor', 'first', '--scale', String(big))),
    north: await side('n'),
    south: await side('s'),
    east: await side('e'),
    west: await side('w'),
    A: await cut('A'),
    B: await cut('B'),
    C: await cut('C'),
    livingS: await inside('living', 'south'),
    livingW: await inside('living', 'west'),
    kitchenN: await inside('kitchen', 'north'),
  }
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words}</text>`

/** Drawings in a row from (15, 15), 4 mm apart. */
function row(...drawn: Drawn[]): string {
  let x = 15
  return drawn.map((one) => {
    const placed = `<g transform="translate(${x} 15)">${one.svg}</g>`
    x += one.width + 4
    return placed
  }).join('')
}

/** An A3 page: its drawings, its title, revision and number in the bottom-right corner, and anything more. */
const page = (body: string, number: string, title: string, revision: string, more = ''): string =>
  `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${body}${text(300, 268, 5, title)}${text(300, 287, 3, revision)}${text(390, 287, 5, number)}${more}</svg>`

interface Layout {
  /** The revision each page writes, by its number before the change. */
  readonly revision?: (number: string) => string
  /** The sections, on one page or each on its own, and the pages after them renumbered. */
  readonly sectionsSplit?: boolean
  /** The interior walls on one page. */
  readonly interiorsMerged?: boolean
  /** More on a page, by its number before the change. */
  readonly more?: (number: string) => string
}

/** The set's pages, laid out as asked. */
function pages(h: House, layout: Layout = {}): Record<string, string> {
  const rev = layout.revision ?? (() => 'Rev A')
  const more = layout.more ?? (() => '')
  const files: Record<string, string> = {}
  const add = (file: string, body: string, number: string, title: string, was = number): void => {
    files[file] = page(body, number, title, rev(was), more(was))
  }
  add('01-cover.svg', text(20, 40, 8, 'Two-storey house'), 'A-001', 'Cover')
  add('11-ground.svg', row(h.ground), 'A-101', 'Ground floor plan')
  add('12-first.svg', row(h.first), 'A-102', 'First floor plan')
  add('21-north-south.svg', row(h.north, h.south), 'A-201', 'North and south elevations')
  add('22-east-west.svg', row(h.east, h.west), 'A-202', 'East and west elevations')
  let after = 0
  if (layout.sectionsSplit === true) {
    add('31-sections.svg', row(h.A), 'A-301', 'Sections', 'A-301')
    add('32-sections.svg', row(h.B), 'A-302', 'Section B', 'A-301')
    add('33-sections.svg', row(h.C), 'A-303', 'Section C', 'A-301')
    after = 2
  } else add('31-sections.svg', row(h.A, h.B, h.C), 'A-301', 'Sections')
  const later = (n: number): string => `A-${n + after}`
  if (layout.interiorsMerged === true) add('41-interiors.svg', row(h.livingS, h.livingW, h.kitchenN), later(401), 'Interior elevations', 'A-401')
  else {
    add('41-interiors.svg', row(h.livingS, h.livingW), later(401), 'Living room walls', 'A-401')
    add('42-interiors.svg', row(h.kitchenN), later(402), 'Kitchen walls', 'A-402')
  }
  add('61-schedules.svg', text(20, 40, 5, 'Door schedule'), later(601), 'Schedules', 'A-601')
  return files
}

/** The pages last composed into each PDF, by its name. */
const composedPages = new Map<string, Record<string, string>>()

async function compose(dir: string, files: Record<string, string>, out: string): Promise<void> {
  composedPages.set(out, files)
  rmSync(join(dir, 'pages'), { recursive: true, force: true })
  mkdirSync(join(dir, 'pages'))
  for (const [file, svg] of Object.entries(files)) writeFileSync(join(dir, 'pages', file), svg)
  const run = await grid(dir, 'compose', 'pages', '--out', out)
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
}

interface Finding { readonly code: string; readonly line: string; readonly found: string; readonly where: readonly string[]; readonly severity: string }

const SINCE_CODES = new Set(['pages/renumbered', 'pages/rescaled', 'pages/revision-missing'])

async function since(dir: string, before = 'exports/before.pdf'): Promise<{ data: Record<string, unknown>; text: string; found: Finding[] }> {
  const run = await grid(dir, 'ci', 'house.json', '--composed', 'exports/set.pdf', '--since-set', before, '--json')
  expect(run.err).toBe('')
  const data = JSON.parse(run.out) as Record<string, unknown>
  const plain = await grid(dir, 'ci', 'house.json', '--composed', 'exports/set.pdf', '--since-set', before, '--detail')
  return { data, text: plain.out, found: (data['findings'] as Finding[]).filter((f) => SINCE_CODES.has(f.code)) }
}

const codes = (found: readonly Finding[]): string[] => found.map((f) => f.code)
const B = (): string => 'Rev B'

describe('grid ci --composed --since-set: the sample house 1.2 m longer (SHT-98)', () => {
  let dir: string
  let before: House
  let after: House
  let after60: House
  let after50Walls: House
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'grid-since-'))
    made.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'house.json'), plan(false))
    before = await drawings(dir, 'before', 50, 25)
    await compose(dir, pages(before), 'exports/before.pdf')
    writeFileSync(join(dir, 'house.json'), plan(true))
    after = await drawings(dir, 'after', 50, 25)
    after60 = await drawings(dir, 'after60', 60, 25)
    after50Walls = await drawings(dir, 'after50', 50, 50)
  }, 600_000)

  it('finds none of the three on the same pages, every page that changed moved from Rev A to Rev B, and counts them', async () => {
    // The cover and the schedules hold no part and write as before: they keep Rev A and did not change.
    const changed = (number: string): boolean => number !== 'A-001' && number !== 'A-601'
    await compose(dir, pages(after, { revision: (n) => (changed(n) ? 'Rev B' : 'Rev A') }), 'exports/set.pdf')
    const { data, text: plain, found } = await since(dir)
    expect(found).toEqual([])
    expect(data['since']).toEqual({ composed: { pdf: 'exports/before.pdf', parts: 'exports/before.parts.json', changed: 7, came: 0, went: 0 } })
    expect(plain.split('\n')[0]).toMatch(/^Set checked: the composed set .*\(pages\/\*\); Grid's own construction set is not checked\. Against the set before, "exports\/before\.pdf": 7 pages changed, 0 came and 0 went\.$/)
    expect(data['checks']).toContain('the composed set\'s pages kept through the change, at their scales, each page that changed carrying its revision')
  }, 300_000)

  it('gives one pages/renumbered for the sections split from one page onto three, naming them and the three pages after them moved', async () => {
    await compose(dir, pages(after, { sectionsSplit: true, revision: B }), 'exports/set.pdf')
    const { data, found } = await since(dir)
    expect(codes(found)).toEqual(['pages/renumbered'])
    const [one] = found
    expect(one!.line).toBe(
      'warn pages/renumbered Page 6 (A-301) "31-sections.svg": the drawings of "A-301" are on "A-301", "A-302" and "A-303" now, and no drawing came or went that needs it; '
      + 'renumbered after it, 3 in all: "A-401" → "A-403", "A-402" → "A-404" and "A-601" → "A-603"; every drawing on the page, number and title it had, at its scale, or the change said on the cover'
    )
    // The after set's pages 6 to 8 hold the sections, 9 to 11 moved; the set before's page 6 held them.
    expect(one!.where).toEqual(['page:6', 'page:7', 'page:8', 'before:page:6', 'page:9', 'page:10', 'page:11'])
    // Nine pages before, eleven after: two came, and the six that moved or hold the sections changed with the parts drawn again.
    expect((data['since'] as { composed: object }).composed).toMatchObject({ came: 2, went: 0 })
    await contactSheet(found, 'SHT-98.sections-split.png')
  }, 300_000)

  it('gives one pages/renumbered for two interior pages at 1:25 now one at 1:50, and one pages/rescaled for each of its three parts', async () => {
    await compose(dir, pages(after50Walls, { interiorsMerged: true, revision: B }), 'exports/set.pdf')
    const { found } = await since(dir)
    expect(codes(found)).toEqual(['pages/renumbered', 'pages/rescaled', 'pages/rescaled', 'pages/rescaled'])
    expect(found[0]!.found).toBe('the drawings of "A-401" and "A-402" are on "A-401" now, and no drawing came or went that needs it')
    expect(found.slice(1).map((f) => f.found)).toEqual([
      '"interior:living:south" prints at 1:50; at 1:25 on "A-401"',
      '"interior:living:west" prints at 1:50; at 1:25 on "A-401"',
      '"interior:kitchen:north" prints at 1:50; at 1:25 on "A-402"',
    ])
    expect(found.slice(1).every((f) => f.where[0] === 'page:7')).toBe(true)
  }, 300_000)

  it('gives one pages/rescaled for each of the six plan and elevation parts at 1:60 for 1:50, and nothing else', async () => {
    await compose(dir, pages(after60, { revision: B }), 'exports/set.pdf')
    const { found } = await since(dir)
    expect(codes(found)).toEqual(Array(6).fill('pages/rescaled'))
    expect(found.map((f) => f.where[2])).toEqual(['plan:ground', 'plan:first', 'elevation:north', 'elevation:south', 'elevation:east', 'elevation:west'])
    expect(found.every((f) => f.found.includes('prints at 1:60; at 1:50 on'))).toBe(true)
  }, 300_000)

  it('gives one pages/revision-missing for the ground floor drawn again whose strip still says Rev A', async () => {
    await compose(dir, pages(after, { revision: (n) => (n === 'A-101' || n === 'A-001' || n === 'A-601' ? 'Rev A' : 'Rev B') }), 'exports/set.pdf')
    const { found } = await since(dir)
    expect(found.map((f) => f.line)).toEqual([
      'warn pages/revision-missing Page 2 (A-101) "11-ground.svg": its parts "plan:ground" drawn again, and its revision reads "Rev A", as before; its revision moved on where the page writes it (Rev B, and the day), and the letter by what changed',
    ])
  }, 300_000)

  it('gives one pages/revision-missing for the one changed page with no mark by what changed, where the others mark theirs', async () => {
    // Each changed page but the first floor's marks B in a triangle inside its first part's box, at (40, 40).
    const changed = (n: string): boolean => n !== 'A-001' && n !== 'A-601'
    await compose(dir, pages(after, { revision: (n) => (changed(n) ? 'Rev B' : 'Rev A'), more: (n) => (changed(n) && n !== 'A-102' ? text(40, 40, 3, '△B') : '') }), 'exports/set.pdf')
    const { found } = await since(dir)
    expect(found).toHaveLength(1)
    expect(found[0]!.where[0]).toBe('page:3')
    expect(found[0]!.found).toBe('its parts "plan:first" drawn again, and no mark "B" stands by what changed, as on "A-101", "A-201", "A-202", "A-301", "A-401" and "A-402"')
  }, 300_000)

  it('refuses since_set with no composed set, and since alone with only a composed set', async () => {
    const tool = serverTool(ciTool, { project: openProject(dir, dir) })
    const alone = await tool.call({ plan: 'house.json', since_set: 'exports/before.pdf', sheets: 'own' })
    expect(alone.isError).toBe(true)
    expect(alone.text).toContain('since_set compares a composed set with the set before the change, and no composed set is checked: name it with composed.')
    const own = await tool.call({ plan: 'house.json', composed: 'exports/set.pdf', since: 'first' })
    expect(own.isError).toBe(true)
    expect(own.text).toContain('since without lock compares Grid\'s own construction set with the set of that version, and only a composed set is checked')
    const missing = await tool.call({ plan: 'house.json', composed: 'exports/set.pdf', since_set: 'exports/none.pdf' })
    expect(missing.isError).toBe(true)
  }, 120_000)
})

/** The before and after sets side by side, a row each, at 0.5 px a millimetre, every page a finding names ringed, into `GRID_COMPOSE_PICTURES`. */
async function contactSheet(found: readonly Finding[], file: string): Promise<void> {
  const ringed = new Set(found.flatMap((f) => f.where.filter((w) => /^(?:before:)?page:\d+$/.test(w))))
  // Every page ringed is one the finding names: the sections' pages and those after them, after; the sections' page, before.
  expect([...ringed].sort()).toEqual(['before:page:6', 'page:10', 'page:11', 'page:6', 'page:7', 'page:8', 'page:9'])
  const out = process.env['GRID_COMPOSE_PICTURES']
  if (out === undefined || out === '') return
  const canvas = await loadCanvas()
  const of = (pdf: string): Promise<Awaited<ReturnType<typeof readComposedPages>>> =>
    readComposedPages(Object.entries(composedPages.get(pdf)!).map(([name, svg]) => ({ name, svg })))
  const sets = { before: await of('exports/before.pdf'), after: await of('exports/set.pdf') }
  const K = 0.5
  const W = 420 * K
  const H = 297 * K
  const columns = Math.max(sets.before.length, sets.after.length)
  const picture = canvas.createCanvas(columns * (W + 10) + 10, 2 * (H + 10) + 10)
  const ctx = picture.getContext('2d')
  ctx.fillStyle = '#e8e8e8'
  ctx.fillRect(0, 0, picture.width, picture.height)
  for (const [r, key] of (['before', 'after'] as const).entries()) {
    sets[key].forEach((one, i) => {
      const [x, y] = [10 + i * (W + 10), 10 + r * (H + 10)]
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(K, K)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 420, 297)
      drawComposedPage(ctx, canvas, one)
      ctx.restore()
      if (!ringed.has(`${key === 'before' ? 'before:' : ''}page:${i + 1}`)) return
      ctx.strokeStyle = '#d0021b'
      ctx.lineWidth = 3
      ctx.strokeRect(x - 3, y - 3, W + 6, H + 6)
    })
  }
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, file), await picture.encode('png'))
}

// ---------------------------------------------------------------------------------------------
// In memory: the comparison itself, and how a page's revision is read.

const sheet = (at: number, number: string | null, title: string, ...drawings: [string, number][]): SheetSeen => ({ at, number, title, drawings: drawings.map(([id, scale]) => ({ id, scale })) })

describe('two sets compared (SHT-98)', () => {
  it('pairs a drawing on as many sheets in order, and reads a scale changed in place', () => {
    const before = [sheet(1, 'A-101', 'Ground', ['plan:ground', 50]), sheet(2, 'A-102', 'Ground small', ['plan:ground', 100])]
    const after = [sheet(1, 'A-101', 'Ground', ['plan:ground', 60]), sheet(2, 'A-102', 'Ground small', ['plan:ground', 100])]
    const compared = compareSets(before, after)
    expect(compared.events).toEqual([])
    expect(compared.pairs.map((p) => [p.before.sheet.at, p.after.sheet.at])).toEqual([[1, 1], [2, 2]])
  })

  it('needs a sheet for a section that came: names it only where the sheets after it moved, with the section as the reason', () => {
    const before = [sheet(1, 'A-301', 'Sections', ['section:A', 100]), sheet(2, 'A-401', 'Walls', ['interior:x', 25])]
    const atEnd = compareSets(before, [...before, sheet(3, 'A-302', 'Section B', ['section:B', 100])])
    expect(atEnd.events.map((e) => [e.kind, e.needs, e.named])).toEqual([['came', ['section:B'], false]])
    const between = compareSets(before, [before[0]!, sheet(2, 'A-302', 'Section B', ['section:B', 100]), sheet(3, 'A-402', 'Walls', ['interior:x', 25])])
    expect(between.events.map((e) => [e.kind, e.needs, e.named, e.moved.map((m) => `${m.before.number}→${m.after.number}`)])).toEqual([['came', ['section:B'], true, ['A-401→A-402']]])
  })

  it('pairs sheets with no drawing by their title, else their number, and names a page that went', () => {
    const before = [sheet(1, 'A-001', 'Cover'), sheet(2, 'A-002', 'Notes'), sheet(3, 'A-101', 'Ground', ['plan:ground', 50])]
    const after = [sheet(1, 'A-001', 'Cover'), sheet(2, 'A-101', 'Ground', ['plan:ground', 50])]
    const compared = compareSets(before, after)
    expect(compared.events.map((e) => [e.kind, e.group.before.map((s) => s.number), e.named, e.moved.length])).toEqual([['went', ['A-002'], true, 0]])
    expect([compared.sheetsCame, compared.sheetsWent]).toEqual([0, 1])
  })

  it('reads a page\'s revision after its word and every date, and its letter, the last written after its word', () => {
    expect(readRevisions('Rev B')).toEqual({ revisions: ['B'], dates: [] })
    expect(readRevisions('Revision: C  12 Dec 2026')).toEqual({ revisions: ['C'], dates: ['12 dec 2026'] })
    expect(readRevisions('REV P2 2026-12-12')).toEqual({ revisions: ['P2'], dates: ['2026-12-12'] })
    expect(readRevisions('Revisions')).toEqual({ revisions: [], dates: [] })
    expect(readRevisions('Revision table')).toEqual({ revisions: [], dates: [] })
    const set = composedSetOf({
      pages: [{
        page: 1,
        file: 'p.svg',
        width: 420,
        height: 297,
        parts: [],
        lines: [],
        texts: [
          { text: 'Rev A 2026-12-01', box: [300, 280, 340, 284], size: 3 },
          { text: 'Rev B 12.12.2026', box: [300, 285, 340, 289], size: 3 },
          { text: 'A-101', box: [390, 282, 410, 287], size: 5 },
        ],
      }],
    })
    const revision = pageRevision(set.pages[0] as ComposedPage)
    expect(revision.letter).toBe('B')
    expect(revision.written).toEqual(['rev A', '2026-12-01', 'rev B', '12.12.2026'])
  })
})
