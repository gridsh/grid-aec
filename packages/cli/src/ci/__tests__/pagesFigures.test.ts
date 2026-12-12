import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCanvas } from '../../draw/canvas'
import { runGrid } from '../../command/main'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { figureAgrees, readFigure, readFigures, rewritten } from '../checks/pagesFigureText'
import { composedSetOf, type ComposedText } from '../checks/pagesRead'
import { pageRows, pageTables } from '../checks/pagesTables'
import { cellMarks } from '../checks/pagesTags'
import { WHOLE_SET_CODES } from '../checks/pagesWhole'
import { OWN_WORDS_CODES } from '../checks/pagesKeyFigures'

/**
 * SHT-84: `grid ci --composed` holds the figures a composed set writes to the plan: the tags its
 * parts draw against the tables on its pages, both ways; the areas written by the rooms; the
 * levels written by the level lines; and the counts in a type table's rows.
 *
 * The set, composed in the test of the sample house, six of whose windows (in the living room,
 * the kitchen, both bedrooms and the study) take one named type, WT2, 1.00 by 1.30 m:
 *
 * - A-101: the ground floor at 1:50 from (20, 20), its opening tags on, each room's area written
 *   on the page 5.5 mm under its label point; the south elevation at 1:100 from (235, 30), its
 *   levels off, the page's own level written right of the drawing over the first floor's line.
 * - A-102: the first floor at 1:50 from (20, 20), its tags on, its areas written the same way.
 * - A-601: the door and window schedule, a row for each of grid_schedule's 20 openings
 *   (mark, type, count), and the window type table (type, name, count).
 *
 * The figures the known answers hold, from the plan: the kitchen and dining room measures
 * 4.20 by 3.40 m, 14.28 m² (153.7 sq ft); the first floor stands at +2.850; six windows are WT2.
 */
const sample = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')
const TYPED = ['w-living', 'w-living2', 'w-kitchen', 'w-bed1', 'w-bed2', 'w-study']

function typedHouse(display?: object): string {
  const plan = JSON.parse(sample) as { openings: Record<string, unknown>[] } & Record<string, unknown>
  plan['types'] = { windows: [{ id: 'WT2', name: 'Casement', width: 1, height: 1.3 }] }
  for (const opening of plan.openings) {
    if (!TYPED.includes(String(opening['id']))) continue
    delete opening['width']
    delete opening['height']
    opening['windowType'] = 'WT2'
  }
  if (display !== undefined) plan['display'] = display
  return `${JSON.stringify(plan, null, 2)}\n`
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

function project(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-figures-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'house.json'), text)
  return dir
}

interface Drawn { readonly svg: string; readonly anchors: { readonly anchors: Record<string, unknown>; readonly transform: number[] } }

/** A part drawn with `grid part`, as it goes on a page, and its anchors. */
async function part(dir: string, out: string, args: readonly string[], layers: object = {}): Promise<Drawn> {
  const run = await grid(dir, 'part', 'house.json', ...args, '--layers', JSON.stringify(layers), '--out', `${out}.svg`)
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
  const svg = readFileSync(join(dir, 'exports', `${out}.svg`), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
  return { svg, anchors: JSON.parse(readFileSync(join(dir, 'exports', `${out}.part.json`), 'utf8')) as Drawn['anchors'] }
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
const a3 = (body: string, number: string, title: string): string =>
  `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${body}${text(300, 275, 5, title)}${text(390, 287, 5, number)}</svg>`

interface Parts { readonly ground: Drawn; readonly first: Drawn; readonly south: Drawn; readonly openings: readonly { readonly mark: string; readonly type: string }[] }

/** The parts, and the openings' rows as grid_schedule gives them. */
async function setParts(dir: string): Promise<Parts> {
  const schedule = await grid(dir, 'schedule', 'house.json', '--of', 'openings', '--json')
  expect(schedule.status).toBe(0)
  return {
    ground: await part(dir, 'ground', ['--kind', 'plan', '--floor', 'ground', '--scale', '50'], { openingTags: true }),
    first: await part(dir, 'first', ['--kind', 'plan', '--floor', 'first', '--scale', '50'], { openingTags: true }),
    south: await part(dir, 'south', ['--kind', 'elevation', '--side', 's', '--scale', '100']),
    openings: (JSON.parse(schedule.out) as { rows: { mark: string; type: string }[] }).rows,
  }
}

interface Room { readonly id: string; readonly label: { readonly x: number; readonly y: number }; readonly area: number }

/** Each room's area under its label point, placed from (20, 20): two places, or as `write` gives it. */
function areasWritten(drawn: Drawn, write: (room: Room) => string = (room) => `${room.area.toFixed(1)} m²`): string {
  return (drawn.anchors.anchors['rooms'] as Room[]).map((room) => text(20 + room.label.x - 6, 20 + room.label.y + 5.5, 3, write(room))).join('')
}

/** The south elevation at (235, 30), and a level written right of its drawing, 1 mm over the first floor's line. */
function elevation(drawn: Drawn, level: string): string {
  const [, , , d, , f] = drawn.anchors.transform as [number, number, number, number, number, number]
  const box = drawn.anchors.anchors['drawing'] as { x: number; width: number }
  const firstFloor = 30 + d * 2.85 + f
  return `<g transform="translate(235 30)">${drawn.svg}</g>${level === '' ? '' : text(235 + box.x + box.width + 3, firstFloor - 1, 3, level)}`
}

interface Change {
  readonly kitchen?: string
  readonly level?: string
  readonly drop?: string
  readonly extra?: readonly string[]
  readonly typeCount?: string
}

/** The schedules page: the door and window schedule from grid_schedule, and the window type table. */
function schedules(parts: Parts, change: Change): string {
  const rows = parts.openings.filter((row) => row.mark !== change.drop).map((row) => [row.mark, row.type, '1'])
  if (change.extra !== undefined) rows.push([...change.extra])
  const table = [['Mark', 'Type', 'Count'], ...rows].map((cells, i) => cells.map((cell, j) => text(20 + j * 30, 30 + i * 6, 3, cell)).join('')).join('')
  const types = [['Type', 'Name', 'Count'], ['WT2', 'Casement', change.typeCount ?? '6']].map((cells, i) => cells.map((cell, j) => text(220 + j * 30, 30 + i * 6, 3, cell)).join('')).join('')
  return a3(table + types, 'A-601', 'Schedules')
}

function pages(parts: Parts, change: Change = {}): Record<string, string> {
  const kitchen = (room: Room): string => (room.id === 'kitchen' && change.kitchen !== undefined ? change.kitchen : `${room.area.toFixed(1)} m²`)
  return {
    '01-ground.svg': a3(`<g transform="translate(20 20)">${parts.ground.svg}</g>${areasWritten(parts.ground, kitchen)}${elevation(parts.south, change.level ?? '+2.850')}`, 'A-101', 'Ground floor plan'),
    '02-first.svg': a3(`<g transform="translate(20 20)">${parts.first.svg}</g>${areasWritten(parts.first)}`, 'A-102', 'First floor plan'),
    '03-schedules.svg': schedules(parts, change),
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

async function checked(dir: string): Promise<Finding[]> {
  const run = await grid(dir, 'ci', 'house.json', '--composed', 'exports/set.pdf', '--json')
  expect(run.err).toBe('')
  const data = JSON.parse(run.out) as Record<string, unknown>
  // The sets here show the figures and are never whole: what a whole set holds is pagesWhole.test's.
  // SHT-90: nor are they held to their own words (the plan in feet and inches writes its other rooms in m²): pagesKeyFigures.test's.
  return (data['findings'] as Finding[]).filter((f) => f.code.startsWith('pages/') && !WHOLE_SET_CODES.has(f.code) && !OWN_WORDS_CODES.has(f.code))
}

/** The place a finding names, in page millimetres. */
function placeOf(f: Finding): { x: number; y: number } {
  const at = /\((-?[\d.]+), (-?[\d.]+)\) mm/.exec(f.found)!
  return { x: Number(at[1]), y: Number(at[2]) }
}

describe('grid ci --composed holds the set\'s tags, areas, levels and counts to the plan (SHT-84)', () => {
  let dir: string
  let plan: string
  let parts: Parts
  beforeAll(async () => {
    plan = typedHouse()
    dir = project(plan)
    parts = await setParts(dir)
  }, 120_000)

  it('finds nothing on a set whose tables are written from grid_schedule and whose areas from grid_areas', async () => {
    await compose(dir, pages(parts))
    expect(await checked(dir)).toEqual([])
  }, 120_000)

  it('fails one area-differs for the kitchen written 14.0 m², where grid_areas gives 14.28 m², and none for 14.3 m²', async () => {
    await compose(dir, pages(parts, { kitchen: '14.0 m²' }))
    expect((await checked(dir)).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/area-differs Page 1 \(A-101\) "01-ground\.svg": "14\.0 m²" at \([\d.]+, [\d.]+\) mm, by "Kitchen and dining" in "plan:ground", reads as 14\.0 m²; Grid measures 14\.28 m²; "14\.3 m²" written$/),
    ])
    await compose(dir, pages(parts, { kitchen: '14.3 m²' }))
    expect(await checked(dir)).toEqual([])
    await compose(dir, pages(parts, { kitchen: '14.28 m2' }))
    expect(await checked(dir)).toEqual([])
  }, 120_000)

  it('fails one tag-unscheduled when the row of door D2 is taken out of the schedule, and one tag-undrawn for an extra W99', async () => {
    await compose(dir, pages(parts, { drop: 'D2' }))
    const dropped = await checked(dir)
    expect(dropped.map((f) => [f.code, f.where])).toEqual([['pages/tag-unscheduled', ['page:1', 'plan:ground', 'd-kitchen']]])
    expect(dropped[0]!.line).toMatch(/^fail pages\/tag-unscheduled Page 1 \(A-101\) "01-ground\.svg": the tag "D2" at \([\d.]+, [\d.]+\) mm, in "plan:ground", is in no table of the set; a row for "D2" in a schedule on a page of the set$/)
    await compose(dir, pages(parts, { extra: ['W99', 'window', '1'] }))
    const extra = await checked(dir)
    expect(extra.map((f) => [f.code, f.where])).toEqual([['pages/tag-undrawn', ['page:3']]])
    // The row of W99 is the 22nd of the table: its mark's middle is near (20 + its half width, 30 + 21 × 6 − 1).
    expect(extra[0]!.line).toMatch(/^fail pages\/tag-undrawn Page 3 \(A-601\) "03-schedules\.svg": the mark "W99" at \(2\d\.\d, 15\d\.\d\) mm, in a table, names no door, window or opening of the plan, and no part of the set draws it; a mark of the plan's, as grid_schedule gives them \("D1", "D2", "D3" or "D4"\), or the row taken out$/)
  }, 120_000)

  it('fails one level-differs for +2.900 written by the first floor\'s line, where the plan has it at +2.850, and none for +2.850 or FFL 2.85', async () => {
    await compose(dir, pages(parts, { level: '+2.900' }))
    expect((await checked(dir)).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/level-differs Page 1 \(A-101\) "01-ground\.svg": "\+2\.900" at \([\d.]+, [\d.]+\) mm, by the level "\+2\.850 First floor" in "elevation:south", reads as \+2\.900 m; the plan has it at \+2\.850 m; "\+2\.850" written$/),
    ])
    await compose(dir, pages(parts, { level: 'FFL 2.85' }))
    expect(await checked(dir)).toEqual([])
  }, 120_000)

  it('fails one count-differs for a type table counting 7 windows of type WT2, where grid_schedule counts 6', async () => {
    await compose(dir, pages(parts, { typeCount: '7' }))
    expect((await checked(dir)).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/count-differs Page 3 \(A-601\) "03-schedules\.svg": "7" at \(28\d\.\d, 3[45]\.\d\) mm, in the row of "WT2", counts 7; grid_schedule counts 6; "6" written$/),
    ])
  }, 120_000)

  it('rings each finding of the page with a wrong area and a wrong level inside the text it names', async () => {
    const files = pages(parts, { kitchen: '14.0 m²', level: '+2.900' })
    await compose(dir, files)
    const found = await checked(dir)
    expect(found.map((f) => f.code).sort()).toEqual(['pages/area-differs', 'pages/level-differs'])
    const sidecar = JSON.parse(readFileSync(join(dir, 'exports', 'set.parts.json'), 'utf8')) as { pages: { texts: { text: string; box: number[] }[] }[] }
    const boxOf = (words: string): number[] => sidecar.pages[0]!.texts.find((t) => t.text === words)!.box
    for (const [code, words] of [['pages/area-differs', '14.0 m²'], ['pages/level-differs', '+2.900']] as const) {
      const ring = placeOf(found.find((f) => f.code === code)!)
      const [x0, y0, x1, y1] = boxOf(words)
      expect(ring.x).toBeGreaterThanOrEqual(x0!)
      expect(ring.x).toBeLessThanOrEqual(x1!)
      expect(ring.y).toBeGreaterThanOrEqual(y0!)
      expect(ring.y).toBeLessThanOrEqual(y1!)
    }
    const out = process.env['GRID_COMPOSE_PICTURES']
    if (out !== undefined && out !== '') {
      const canvas = await loadCanvas()
      const [first] = await readComposedPages([{ name: '01-ground.svg', svg: files['01-ground.svg']! }])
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
      writeFileSync(join(out, 'SHT-84.findings.png'), await picture.encode('png'))
    }
  }, 120_000)
})

describe('a composed set of a plan shown in feet and inches (SHT-84)', () => {
  it('passes 154 sq ft by the kitchen of 14.28 m² (153.7 sq ft) and +9\'-4 1/4" by the first floor, and fails 152 sq ft', async () => {
    const plan = typedHouse({ length: 'ft-in' })
    const dir = project(plan)
    const parts = await setParts(dir)
    await compose(dir, pages(parts, { kitchen: '154 sq ft', level: '+9\'-4 1/4"' }))
    expect(await checked(dir)).toEqual([])
    await compose(dir, pages(parts, { kitchen: '152 sq ft', level: '+9\'-4 1/4"' }))
    expect((await checked(dir)).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/area-differs .*"152 sq ft" at .*reads as 152 sq ft; Grid measures 153\.7 sq ft; "154 sq ft" written$/),
    ])
  }, 120_000)
})

describe('reading the figures a page writes (SHT-84)', () => {
  it('reads areas in square metres and square feet, to the places written', () => {
    const area = (words: string): [number, number] | null => {
      const figure = readFigure(words, 'area')
      return figure === null ? null : [Math.round(figure.value * 1e4) / 1e4, Math.round(figure.half * 1e6) / 1e6]
    }
    expect(area('12.4 m²')).toEqual([12.4, 0.05])
    expect(area('12.4 m2')).toEqual([12.4, 0.05])
    expect(area('Kitchen 12,43 m²')).toEqual([12.43, 0.005])
    // 133 sq ft is 133 × 0.09290304 = 12.3561 m², to half a square foot, 0.046452 m².
    expect(area('133 sq ft')).toEqual([12.3561, 0.046452])
    expect(area('1,250 SF')).toEqual([116.1288, 0.046452])
    expect(area('Ground floor plan')).toBeNull()
    expect(area('1:50')).toBeNull()
    expect(figureAgrees(readFigure('12.4 m²', 'area')!, 12.43)).toBe(true)
    expect(figureAgrees(readFigure('12.0 m²', 'area')!, 12.43)).toBe(false)
    // 12.36 m² is 133.04 sq ft.
    expect(figureAgrees(readFigure('133 sq ft', 'area')!, 12.36)).toBe(true)
  })

  it('reads levels with a sign or a level\'s word, in metres and in feet and inches, and nothing else', () => {
    const level = (words: string): [number, number] | null => {
      const figure = readFigure(words, 'level')
      return figure === null ? null : [Math.round(figure.value * 1e6) / 1e6, Math.round(figure.half * 1e7) / 1e7]
    }
    expect(level('+2.700')).toEqual([2.7, 0.0005])
    expect(level('FFL 2.70')).toEqual([2.7, 0.005])
    expect(level('−0.150 Ground')).toEqual([-0.15, 0.0005])
    expect(level('±0.000')).toEqual([0, 0.0005])
    expect(level('EL. 2,85 m')).toEqual([2.85, 0.005])
    // 9'-4 1/4" is 112.25 inches, 2.85115 m, to half a quarter inch, 0.003175 m.
    expect(level('+9\'-4 1/4"')).toEqual([2.85115, 0.003175])
    expect(level('2.70')).toBeNull()
    expect(level('0.90 × 2.10')).toBeNull()
    expect(level('A-101')).toBeNull()
  })

  it('reads a count as a whole cell, and writes a figure back the way it was written', () => {
    expect(readFigure('6', 'count')?.value).toBe(6)
    expect(readFigure('6 no.', 'count')?.value).toBe(6)
    expect(readFigure('× 6', 'count')?.value).toBe(6)
    expect(readFigure('0.90', 'count')).toBeNull()
    expect(readFigure('W2', 'count')).toBeNull()
    const kitchen = readFigure('Kitchen 14.0 m²', 'area')!
    expect(rewritten('Kitchen 14.0 m²', kitchen, 14.28)).toBe('Kitchen 14.3 m²')
    expect(rewritten('12,0 m²', readFigure('12,0 m²', 'area')!, 12.43)).toBe('12,4 m²')
    expect(rewritten('+2.900 First floor', readFigure('+2.900 First floor', 'level')!, 2.85)).toBe('+2.850 First floor')
    expect(rewritten('FFL 2.90', readFigure('FFL 2.90', 'level')!, 2.85)).toBe('FFL 2.85')
    expect(rewritten('−0.200', readFigure('−0.200', 'level')!, 0)).toBe('±0.000')
    expect(rewritten('+9\'-6"', readFigure('+9\'-6"', 'level')!, 2.85)).toBe('+9\'-4"')
    expect(readFigures('12.4 m² and 3.0 m²', 'area').map((f) => f.value)).toEqual([12.4, 3])
  })

  it('opens a range of marks and reads each word of a cell that is a tag', () => {
    expect(cellMarks('D1')).toEqual(['D1'])
    expect(cellMarks('D1, D3; W2/W5')).toEqual(['D1', 'D3', 'W2', 'W5'])
    expect(cellMarks('W2–W5')).toEqual(['W2', 'W3', 'W4', 'W5'])
    expect(cellMarks('Casement')).toEqual([])
    expect(cellMarks('A-101')).toEqual([])
  })
})

describe('reading a composed page\'s tables (SHT-84)', () => {
  const at = (x: number, y: number, words: string, size = 3): Omit<ComposedText, 'index'> => ({ text: words, box: [x, y - 0.7 * size, x + 0.5 * size * words.length, y + 0.2 * size], size })
  const set = (texts: Omit<ComposedText, 'index'>[]) => composedSetOf({ pages: [{ page: 1, file: '1.svg', width: 420, height: 297, lines: [], parts: [], texts }] }).pages[0]!

  it('reads rows of texts on one line, split where they stand more than 60 mm apart, and tables of rows stacked in one column', () => {
    const page = set([
      at(20, 30, 'Mark'), at(50, 30, 'Count'),
      // Its count 0.4 mm lower, within half its 3 mm size: one line.
      at(20, 36, 'D1'), at(50, 36.4, '1'),
      at(20, 42, 'D2'), at(50, 42, '1'),
      // 142.5 mm on from the end of "Count", past 60 mm: another table's row, beside it.
      at(200, 30, 'Type'), at(230, 30, 'Count'),
      at(200, 36, 'WT2'), at(230, 36, '6'),
      // 10 mm under the last row, past three times its size: no row of the table.
      at(20, 52, 'Note'), at(50, 52, 'one'),
    ])
    // By the middles of their lines, top to bottom: the row of D1 stands 0.2 mm under the row of WT2.
    expect(pageRows(page).map((row) => row.cells.map((cell) => cell.text).join(' '))).toEqual(['Mark Count', 'Type Count', 'WT2 6', 'D1 1', 'D2 1', 'Note one'])
    expect(pageTables(page).map((table) => table.rows.map((row) => row.cells[0]!.text))).toEqual([['Mark', 'D1', 'D2'], ['Type', 'WT2']])
  })
})
