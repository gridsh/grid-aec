import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { el } from '@ongrid/viewer/src/picture/svgNode'
import { loadCanvas } from '../../draw/canvas'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS, serverTool } from '../../mcp/serveTools'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { printedPage, type InkMeasure } from '../../sheet/set/printed'
import { withTolerances } from '@ongrid/floorplan/geometry'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { ciSetInMemory } from '../read'
import { runCi } from '../run'
import { writtenScales } from '../checks/pagesParts'
import { composedSetOf, pageOverPaper, readMarkSheet, readScale, readSheetNumber, textsNear } from '../checks/pagesRead'
import { WHOLE_SET_CODES } from '../checks/pagesWhole'

/**
 * SHT-83: `grid ci --composed` and `grid_ci` with `composed`: a set of pages composed with the
 * sample house's parts (`grid part`), made into one PDF with `grid compose`, read back from its
 * parts file and checked against the plan. Each test changes one thing and counts what it finds.
 *
 * The set: three A3 pages (420 by 297 mm), each numbered in its bottom-right corner:
 * A-101, the ground floor at 1:50; A-102, the first floor at 1:50; A-103, the ground floor at
 * 1:100. Each part is placed at 1:1 from (20, 20), with its scale written 8 mm under its box.
 * The ground floor at 1:50 is 202.73 by 213.83 mm, so its box ends at y 233.83.
 */
const house = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')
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

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-pages-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'house.json'), house)
  return dir
}

/** A part drawn with `grid part`, as it goes on a page: its svg with its width and height in the page's millimetres. */
async function part(dir: string, out: string, floor: string, scale: number, layers: object = {}): Promise<string> {
  const run = await grid(dir, 'part', 'house.json', '--kind', 'plan', '--floor', floor, '--scale', String(scale), '--layers', JSON.stringify(layers), '--out', `${out}.svg`)
  expect(run.status).toBe(0)
  return readFileSync(join(dir, 'exports', `${out}.svg`), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words}</text>`

/** An A3 page: its part at (20, 20), its scale under it, its number and title in the bottom-right corner, and anything more. */
const page = (placed: string, caption: string, number: string, title: string, more = ''): string =>
  `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297"><g transform="translate(20 20)">${placed}</g>${caption === '' ? '' : text(20, 250, 3.5, caption)}${text(300, 275, 5, title)}${text(390, 287, 5, number)}${more}</svg>`

interface Parts { readonly ground50: string; readonly first50: string; readonly ground100: string }

async function setParts(dir: string, sections: Readonly<Record<string, string>> = { A: 'A-103' }): Promise<Parts> {
  return {
    ground50: await part(dir, 'ground50', 'ground', 50, { sections }),
    first50: await part(dir, 'first50', 'first', 50),
    ground100: await part(dir, 'ground100', 'ground', 100),
  }
}

/** The three pages, each changed as asked. */
function pages(parts: Parts, change: { readonly caption1?: string; readonly more1?: string; readonly more2?: string; readonly first?: string } = {}): Record<string, string> {
  return {
    '01-ground.svg': page(change.first ?? parts.ground50, change.caption1 ?? 'Scale 1:50', 'A-101', 'Ground floor plan', change.more1),
    '02-first.svg': page(parts.first50, 'Scale 1:50', 'A-102', 'First floor plan', change.more2),
    '03-ground.svg': page(parts.ground100, '1:100', 'A-103', 'Ground floor at 1:100'),
  }
}

async function compose(dir: string, files: Record<string, string>): Promise<void> {
  rmSync(join(dir, 'pages'), { recursive: true, force: true })
  mkdirSync(join(dir, 'pages'))
  for (const [file, svg] of Object.entries(files)) writeFileSync(join(dir, 'pages', file), svg)
  const run = await grid(dir, 'compose', 'pages', '--out', 'exports/set.pdf')
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
}

interface Finding { readonly code: string; readonly line: string; readonly found: string; readonly where: readonly string[] }

// The sets here are made to show one check each and are never whole: what a whole set holds is pagesWhole.test's.
const ownCode = (f: Finding): boolean => f.code.startsWith('pages/') && !WHOLE_SET_CODES.has(f.code)

async function checked(dir: string): Promise<{ data: Record<string, unknown>; pages: Finding[] }> {
  const run = await grid(dir, 'ci', 'house.json', '--composed', 'exports/set.pdf', '--json')
  expect(run.err).toBe('')
  const data = JSON.parse(run.out) as Record<string, unknown>
  return { data, pages: (data['findings'] as Finding[]).filter(ownCode) }
}

/** The place a finding names, in page millimetres. */
function placeOf(f: Finding): { x: number; y: number } {
  const at = /\((-?[\d.]+), (-?[\d.]+)\) mm/.exec(f.found)!
  return { x: Number(at[1]), y: Number(at[2]) }
}

describe('grid ci --composed on a set composed of the sample house (SHT-83)', () => {
  let dir: string
  let parts: Parts
  beforeAll(async () => {
    dir = project()
    parts = await setParts(dir)
  }, 120_000)

  it('finds nothing on the set as composed, and reads each page\'s number and title', async () => {
    await compose(dir, pages(parts))
    const { data, pages: found } = await checked(dir)
    expect(found).toEqual([])
    expect(data['composed']).toEqual({
      pdf: 'exports/set.pdf',
      parts: 'exports/set.parts.json',
      pages: [
        { page: 1, file: '01-ground.svg', number: 'A-101', title: 'Ground floor plan' },
        { page: 2, file: '02-first.svg', number: 'A-102', title: 'First floor plan' },
        { page: 3, file: '03-ground.svg', number: 'A-103', title: 'Ground floor at 1:100' },
      ],
    })
    // SHT-84 runs two more composed checks after these three, SHT-91 one after SHT-84's first, SHT-89 two more after those, SHT-90 two more after those, SHT-94 one more after those, and SHT-99 one after the third of these.
    expect((data['checks'] as string[]).slice(-12, -9)).toEqual([
      'the composed set\'s parts drawn from the plan now, at the scale written',
      'the composed set\'s marks naming its own sheets',
      'the composed set\'s text clear of its lines and large enough to read',
    ])
  }, 120_000)

  it('fails one part-stale for each part of the ground floor when a ground floor wall moves 0.10 m, and nothing else', async () => {
    const moved = project()
    const own = await setParts(moved)
    await compose(moved, pages(own))
    // The version the parts were drawn from, kept as Grid keeps it before a change.
    const mark = await serverTool(GRID_TOOLS.find((t) => t.name === 'grid_mark_start')!, { project: openProject(moved, moved, 'project') }).call({ plan: 'house.json' })
    expect(mark.isError).toBeUndefined()
    const plan = JSON.parse(house) as { walls: { id: string; start: number[]; end: number[] }[] }
    const wall = plan.walls.find((w) => w.id === 'ground-w-kitchen-living')!
    wall.start = [0, 4.9]
    wall.end = [4.4, 4.9]
    writeFileSync(join(moved, 'house.json'), `${JSON.stringify(plan, null, 2)}\n`)
    const { pages: found } = await checked(moved)
    expect(found.map((f) => [f.code, f.where])).toEqual([
      ['pages/part-stale', ['page:1', 'plan:ground']],
      ['pages/part-stale', ['page:3', 'plan:ground']],
    ])
    expect(found[0]!.line).toMatch(/^fail pages\/part-stale Page 1 \(A-101\) "01-ground\.svg": "plan:ground" at \(121\.4, 126\.9\) mm drawn from the plan at revision [0-9a-f]{12}, and its floor draws differently in the plan now, at [0-9a-f]{12}; "plan:ground" drawn again from the plan now: grid part house\.json --kind plan --floor ground --scale 50 --out <file\.svg>$/)
  }, 120_000)

  it('fails every part as stale when the version they were drawn from is not kept', async () => {
    const edited = project()
    const own = await setParts(edited)
    await compose(edited, pages(own))
    writeFileSync(join(edited, 'house.json'), house.replace('"Living room"', '"Lounge"'))
    const { pages: found } = await checked(edited)
    expect(found.map((f) => f.where.join(' '))).toEqual(['page:1 plan:ground', 'page:2 plan:first', 'page:3 plan:ground'])
    expect(found[1]!.found).toMatch(/a version Grid does not keep, so it cannot tell what changed/)
  }, 120_000)

  it('knows an elevation part (SHT-80), and when the plan changes says it cannot compare it and gives the command that draws its side again', async () => {
    const side = project()
    const run = await grid(side, 'part', 'house.json', '--kind', 'elevation', '--side', 's', '--scale', '100', '--layers', '{"levels":"both"}', '--out', 'south.svg')
    expect(run.err).toBe('')
    expect(run.status).toBe(0)
    const south = readFileSync(join(side, 'exports', 'south.svg'), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
    await compose(side, { '01-south.svg': page(south, '', 'A-201', 'South elevation') })
    expect((await checked(side)).pages.filter((f) => f.code.startsWith('pages/part-'))).toEqual([])
    writeFileSync(join(side, 'house.json'), house.replace('"Living room"', '"Lounge"'))
    const { pages: found } = await checked(side)
    const stale = found.filter((f) => f.code === 'pages/part-stale')
    expect(stale.map((f) => f.where.join(' '))).toEqual(['page:1 elevation:south'])
    expect(stale[0]!.found).toMatch(/Grid compares only a floor's plan with the plan now/)
    expect(stale[0]!.line).toMatch(/grid part house\.json --kind elevation --side south --scale 100 --out <file\.svg>$/)
  }, 120_000)

  it('knows a window type and a setting-out part (SHT-81), and gives the command that draws the type again by its mark', async () => {
    const types = project()
    for (const [kind, what, out] of [['opening-type', ['--type', 'WT1'], 'wt1.svg'], ['setting-out', [], 'setout.svg']] as const) {
      const run = await grid(types, 'part', 'house.json', '--kind', kind, ...what, '--scale', kind === 'opening-type' ? '20' : '200', '--out', out)
      expect(run.err).toBe('')
      expect(run.status).toBe(0)
    }
    const read = (file: string): string => readFileSync(join(types, 'exports', file), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
    await compose(types, { '01-wt1.svg': page(read('wt1.svg'), '', 'A-501', 'Window type WT1'), '02-setout.svg': page(read('setout.svg'), '', 'A-001', 'Setting out') })
    expect((await checked(types)).pages.filter((f) => f.code.startsWith('pages/part-'))).toEqual([])
    writeFileSync(join(types, 'house.json'), house.replace('"Living room"', '"Lounge"'))
    const stale = (await checked(types)).pages.filter((f) => f.code === 'pages/part-stale')
    expect(stale.map((f) => f.where.join(' '))).toEqual(['page:1 opening-type:WT1', 'page:2 setting-out:ground'])
    expect(stale[0]!.line).toMatch(/grid part house\.json --kind opening-type --type WT1 --scale 20 --out <file\.svg>$/)
    expect(stale[1]!.line).toMatch(/grid part house\.json --kind setting-out --floor ground --scale 200 --out <file\.svg>$/)
  }, 120_000)

  it('fails 1:100 written under a part placed at 1:50, with 1:50 to write', async () => {
    await compose(dir, pages(parts, { caption1: '1:100' }))
    const { pages: found } = await checked(dir)
    expect(found.map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/scale-written Page 1 \(A-101\) "01-ground\.svg": "1:100" at \([\d.]+, 2[45]\d\.\d\) mm, by "plan:ground", reads as 1:100; it prints at 1:50; "1:50" written$/),
    ])
  }, 120_000)

  it('takes the paper a scale is written for: under 1:50 on A3, 1:25 at A1 passes and 1:100 at A1 does not', async () => {
    // A3 is 420 mm long, A1 841: the A3 page printed on A1 is 841 / 420 as large, so 1:50 prints at 1:50 × 420 / 841 = 1:24.97.
    await compose(dir, pages(parts, { caption1: 'Scale 1:25 at A1' }))
    expect((await checked(dir)).pages).toEqual([])
    await compose(dir, pages(parts, { caption1: 'Scale 1:100 at A1' }))
    expect((await checked(dir)).pages.map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/scale-written Page 1 \(A-101\) "01-ground\.svg": "Scale 1:100 at A1" at \([\d.]+, [\d.]+\) mm, by "plan:ground", reads as 1:100 at A1; it prints at 1:24\.97 at A1; "1:24\.97 at A1" written$/),
    ])
  }, 120_000)

  it('passes a page in A1 with its part at 1:50 written 1:100 at A3, the way a set is printed at half size', async () => {
    // A1 is 841 mm long: 1:50 × 841 / 420 = 1:100.12 on A3, within half a percent of 1:100.
    const big = (placed: string): string => `<svg ${NS} width="841mm" height="594mm" viewBox="0 0 841 594"><g transform="translate(20 20)">${placed}</g>${text(20, 250, 3.5, '1:100 at A3')}${text(800, 580, 5, 'A-101')}</svg>`
    await compose(dir, { '01.svg': big(parts.ground50) })
    const found = (await checked(dir)).pages
    expect(found.filter((f) => f.code === 'pages/scale-written')).toEqual([])
  }, 120_000)

  it('fails one sheet-missing for a section mark naming A-301 in a set of A-101 to A-103', async () => {
    const own = await part(dir, 'ground50-301', 'ground', 50, { sections: { A: 'A-301' } })
    await compose(dir, pages(parts, { first: own }))
    const { pages: found } = await checked(dir)
    expect(found.map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/sheet-missing Page 1 \(A-101\) "01-ground\.svg": the sheet "A-301" at \([\d.]+, [\d.]+\) mm, in "plan:ground", is no page of the set; a sheet of the set: "A-101", "A-102" or "A-103"$/),
    ])
  }, 120_000)

  it('warns of a 1.8 mm note with no firm standard, and not with the firm\'s 1.6 mm; with the firm\'s 2.2 mm, by the firm\'s figure', async () => {
    const small = text(300, 60, 1.8, 'Note')
    await compose(dir, pages(parts, { more2: small }))
    expect((await checked(dir)).pages.map((f) => f.line)).toEqual([
      'warn pages/text-small Page 2 (A-102) "02-first.svg": "Note" at (301.8, 59.4) mm: 1.8 mm, 2.0 mm needed; text 2.0 mm high or more',
    ])
    writeFileSync(join(dir, 'firm-standards.json'), JSON.stringify({ version: '1', sheets: { smallestText: 1.6 } }))
    expect((await checked(dir)).pages).toEqual([])
    writeFileSync(join(dir, 'firm-standards.json'), JSON.stringify({ version: '1', sheets: { smallestText: 2.2 } }))
    expect((await checked(dir)).pages.map((f) => f.line)).toEqual([
      'warn pages/text-small Page 2 (A-102) "02-first.svg": "Note" at (301.8, 59.4) mm: 1.8 mm, 2.2 mm needed; text 2.2 mm high or more, the smallest "firm-standards.json" states',
    ])
    rmSync(join(dir, 'firm-standards.json'))
  }, 120_000)
})

/** The note and the wall's line of `sheet/text-over-line`'s own test: a line 100 mm long along y 100, a 2.5 mm note set on it at (90, 100.5). */
const WALL_LINE = '<line x1="50" y1="100" x2="150" y2="100" stroke="#000000" stroke-width="0.5"/>'
const noteAt = (y: number): string => text(90, y, 2.5, 'Note')

describe('pages/text-over-line (SHT-83)', () => {
  it('warns of a note laid across a wall\'s line, as many times as sheet/text-over-line does for the same geometry, and clears it by the move it gives', async () => {
    const dir = project()
    const plain = `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${WALL_LINE}${noteAt(100.5)}${text(390, 287, 5, 'A-101')}</svg>`
    await compose(dir, { '01.svg': plain })
    const found = (await checked(dir)).pages
    expect(found.map((f) => f.code)).toEqual(['pages/text-over-line'])
    const move = /move it ([\d.]+) mm (up|down|left|right), clear of every line and text$/.exec(found[0]!.line)!
    expect(found[0]!.line).toMatch(/^warn pages\/text-over-line Page 1 \(A-101\) "01\.svg": the text "Note" at \(92\.\d, 99\.\d\) mm is over a line; move it/)
    // The same geometry as Grid's own sheet: one finding there too.
    const ink: InkMeasure = (words) => ({ width: 0.6 * words.length, left: 0, right: 0.6 * words.length, ascent: 0.7, descent: 0.2 })
    const sheet = printedPage([
      el('line', { 'data-part': 'wall-outline', x1: 50, y1: 100, x2: 150, y2: 100, stroke: '#000000', 'stroke-width': 0.5 }),
      el('text', { x: 90, y: 100.5, 'font-size': 2.5, fill: '#000000' }, ['Note']),
    ], ink)
    const own = runCi({ ...ciSetInMemory(flat()), construction: { sheets: [{ number: 'A-03', title: 'Ground floor plan', family: 'plans', printed: sheet }], plan: flat(), given: [] } })
    expect(own.findings.filter((f) => f.code === 'sheet/text-over-line')).toHaveLength(found.length)
    // Moved by what the line gives, it is clear; a tenth less, it is not.
    expect(move[2]).toBe('up')
    const by = Number(move[1])
    await compose(dir, { '01.svg': plain.replace(noteAt(100.5), noteAt(100.5 - by)) })
    expect((await checked(dir)).pages).toEqual([])
    await compose(dir, { '01.svg': plain.replace(noteAt(100.5), noteAt(100.5 - by + 0.1)) })
    expect((await checked(dir)).pages.map((f) => f.code)).toEqual(['pages/text-over-line'])
  }, 120_000)
})

describe('a composed set grid ci cannot read (SHT-83)', () => {
  it('warns of an element marked as a part with no plan or scale', async () => {
    const dir = project()
    await compose(dir, { '01.svg': `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297"><g transform="translate(30 40)"><g data-grid-part="plan:ground"><rect x="0" y="0" width="100" height="50" fill="none" stroke="#000" stroke-width="0.5"/></g></g>${text(390, 287, 5, 'A-101')}</svg>` })
    expect((await checked(dir)).pages.map((f) => f.line)).toEqual([
      'warn pages/part-unknown Page 1 (A-101) "01.svg": the part "plan:ground" at (80.0, 65.0) mm: it names no plan it was drawn from (data-grid-plan); a part as grid part draws it, placed whole, or no data-grid-part on it',
    ])
  }, 120_000)

  it('refuses a set with no parts file beside it, saying it was not made with grid compose', async () => {
    const dir = project()
    mkdirSync(join(dir, 'exports'))
    writeFileSync(join(dir, 'exports', 'set.pdf'), '%PDF-1.4\n')
    const run = await grid(dir, 'ci', 'house.json', '--composed', 'exports/set.pdf')
    expect(run.status).not.toBe(0)
    expect(run.err).toMatch(/No "exports\/set\.parts\.json" beside "exports\/set\.pdf": the set was not made with grid compose/)
    const tool = await serverTool(GRID_TOOLS.find((t) => t.name === 'grid_ci')!, { project: openProject(dir, dir, 'project') }).call({ plan: 'house.json', composed: 'exports/set.pdf' })
    expect(tool.isError).toBe(true)
    expect(tool.text).toMatch(/the set was not made with grid compose/)
  }, 120_000)

  it('gives grid_ci with composed the answer grid ci --composed gives', async () => {
    const dir = project()
    const own = await setParts(dir)
    await compose(dir, pages(own, { caption1: '1:100' }))
    const command = await checked(dir)
    const tool = await serverTool(GRID_TOOLS.find((t) => t.name === 'grid_ci')!, { project: openProject(dir, dir, 'project') }).call({ plan: 'house.json', composed: 'exports/set.pdf', whole: true })
    expect(tool.isError).toBeUndefined()
    expect((tool.data!['findings'] as Finding[]).filter(ownCode)).toEqual(command.pages)
  }, 120_000)
})

describe('reading a composed page (SHT-83)', () => {
  it('reads a scale as written, metric or imperial, with the paper it names', () => {
    expect(readScale('1:50')).toEqual({ scale: 50, paper: null })
    expect(readScale('Scale 1 : 100 at A3')).toEqual({ scale: 100, paper: 'A3' })
    expect(readScale('1:200 @ a1')).toEqual({ scale: 200, paper: 'A1' })
    expect(readScale('SCALE 1/4" = 1\'-0"')).toEqual({ scale: 48, paper: null })
    expect(readScale('1" = 20\' at ARCH D')).toEqual({ scale: 240, paper: 'ARCH D' })
    expect(readScale('Ground floor plan')).toBeNull()
    expect(readScale('10:30')).toBeNull()
  })

  it('reads a page\'s number and a mark\'s sheet, and never a tag as one', () => {
    expect(readSheetNumber('A-101')).toBe('A-101')
    expect(readSheetNumber('Sheet no. A101')).toBe('A101')
    expect(readSheetNumber('Ground floor plan')).toBeNull()
    expect(readMarkSheet('A-301')).toBe('A-301')
    expect(readMarkSheet('3/A-501')).toBe('A-501')
    expect(readMarkSheet('A3.01')).toBe('A3.01')
    for (const tag of ['D1', 'W01a', 'W2', '3', 'A']) expect(readMarkSheet(tag)).toBeNull()
  })

  it('gives a page the paper it is written for by their long sides: A3 on A1 is 420 / 841', () => {
    expect(pageOverPaper({ width: 420, height: 297 }, 'A1')).toBeCloseTo(420 / 841, 6)
  })

  it('gives each text to the part it is in or the nearest part above it, within 25 mm', () => {
    const at = (x: number, y: number, words: string): { text: string; box: readonly [number, number, number, number]; size: number } => ({ text: words, box: [x, y - 3, x + 20, y], size: 3.5 })
    const set = composedSetOf({ pages: [{
      page: 1, file: '1.svg', width: 420, height: 297, lines: [],
      parts: [
        { part: 'plan:ground', plan: 'abc', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, 20, 20], box: [20, 20, 200, 120] },
        { part: 'plan:first', plan: 'abc', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, 20, 150], box: [20, 150, 200, 250] },
      ],
      // Under the ground floor by 10 mm; under it by 26 mm, past the reach; inside the first floor's box; under the first by 5.
      texts: [at(30, 133, 'a'), at(250, 133, 'b'), at(30, 200, 'c'), at(30, 258, 'd')],
    }] })
    const [p] = set.pages
    expect(textsNear(p!, p!.parts[0]!).map((t) => t.text)).toEqual(['a'])
    expect(textsNear(p!, p!.parts[1]!).map((t) => t.text)).toEqual(['c', 'd'])
  })

  it('reads the caption reach from the tolerance table: a text 28 mm under a part is its caption at 30 mm and not at 25', () => {
    const set = composedSetOf({ pages: [{
      page: 1, file: '1.svg', width: 420, height: 297, lines: [],
      parts: [{ part: 'plan:ground', plan: 'abc', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, 20, 20], box: [20, 20, 200, 120] }],
      texts: [{ text: 'a', box: [30, 148, 50, 151], size: 3.5 }],
    }] })
    const [p] = set.pages
    expect(textsNear(p!, p!.parts[0]!)).toEqual([])
    expect(withTolerances({ pagesCaptionReach: 30 }, () => textsNear(p!, p!.parts[0]!).map((t) => t.text))).toEqual(['a'])
  })

  it('reads how far a written scale may stray from the table: 1:51 under a part at 1:50 is a finding, and none at 0.02', () => {
    const set = composedSetOf({ pages: [{
      page: 1, file: '1.svg', width: 420, height: 297, lines: [],
      parts: [{ part: 'plan:ground', plan: 'abc', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, 20, 20], box: [20, 20, 200, 120] }],
      texts: [{ text: '1:51', box: [30, 125, 50, 128], size: 3.5 }],
    }] })
    const [p] = set.pages
    expect(writtenScales(p!).map((f) => f.code)).toEqual(['pages/scale-written'])
    expect(withTolerances({ pagesScaleSame: 0.02 }, () => writtenScales(p!))).toEqual([])
  })
})

describe('the findings by picture (SHT-83)', () => {
  it('rings each finding of a page with a misplaced note and a wrong scale inside the text it names', async () => {
    const dir = project()
    const ground = await part(dir, 'ground50', 'ground', 50, { sections: { A: 'A-101' } })
    const svg = page(ground, '1:100', 'A-101', 'Ground floor plan', `${WALL_LINE.replace(/x1="50" y1="100" x2="150" y2="100"/, 'x1="240" y1="100" x2="400" y2="100"')}${text(300, 100.5, 2.5, 'Note')}`)
    await compose(dir, { '01.svg': svg })
    const found = (await checked(dir)).pages
    expect(found.map((f) => f.code).sort()).toEqual(['pages/scale-written', 'pages/text-over-line'])
    const sidecar = JSON.parse(readFileSync(join(dir, 'exports', 'set.parts.json'), 'utf8')) as { pages: { texts: { text: string; box: number[] }[] }[] }
    const boxOf = (words: string): number[] => sidecar.pages[0]!.texts.find((t) => t.text === words)!.box
    for (const [f, words] of [[found.find((x) => x.code === 'pages/scale-written')!, '1:100'], [found.find((x) => x.code === 'pages/text-over-line')!, 'Note']] as const) {
      const ring = placeOf(f)
      const [x0, y0, x1, y1] = boxOf(words)
      expect(ring.x).toBeGreaterThanOrEqual(x0!)
      expect(ring.x).toBeLessThanOrEqual(x1!)
      expect(ring.y).toBeGreaterThanOrEqual(y0!)
      expect(ring.y).toBeLessThanOrEqual(y1!)
    }
    const out = process.env['GRID_COMPOSE_PICTURES']
    if (out !== undefined && out !== '') {
      const canvas = await loadCanvas()
      const [first] = await readComposedPages([{ name: '01.svg', svg }])
      const K = 4
      const picture = canvas.createCanvas(420 * K, 297 * K)
      const ctx = picture.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 420 * K, 297 * K)
      ctx.scale(K, K)
      drawComposedPage(ctx, canvas, first!)
      ctx.strokeStyle = '#d0021b'
      ctx.lineWidth = 0.6
      for (const f of found) {
        const ring = placeOf(f)
        ctx.beginPath()
        ctx.arc(ring.x, ring.y, 6, 0, 2 * Math.PI)
        ctx.stroke()
      }
      mkdirSync(out, { recursive: true })
      writeFileSync(join(out, 'SHT-83.findings.png'), await picture.encode('png'))
    }
  }, 120_000)
})
