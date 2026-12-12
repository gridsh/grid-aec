import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRooms } from '../../api'
import { loadCanvas } from '../../draw/canvas'
import { runGrid } from '../../command/main'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { coveredArea, drawingArea } from '../checks/pagesFill'
import { drawingLists, numberPattern } from '../checks/pagesList'
import { composedSetOf, type ComposedText } from '../checks/pagesRead'

/**
 * SHT-89: `grid ci --composed` holds a composed set to being whole: every kind of drawing its plan
 * needs (`pages/kind-missing`), a drawing list that is the set (`pages/list-differs`), a mark for
 * each section and a section for each mark (`pages/mark-missing`); and warns of a page its
 * drawings leave empty (`pages/sparse`), a drawing alone at a smaller scale than its page allows
 * (`pages/scale-small`) and floors' plans that do not register (`pages/floors-apart`).
 *
 * Two sets are composed in the test with `grid part` and `grid compose`, every page A3 landscape
 * (420 by 297 mm) with a frame 10 mm in and a strip 50 mm wide down its right side, its edge a
 * line at x = 360: the drawing area is 350 by 277 mm (420 − 2 × 10 − 50 by 297 − 2 × 10).
 *
 * - The sample house, two floors, a stair joining them, a plot, and three section cuts stated:
 *   A along x = 2.25 m and B along y = 6.5 m, neither through the stair (5.85 to 7.85 by 0.15 to
 *   3.55 m), and C along x = 6.85 m, through it. A-01 the cover: the site plan at 1:100 and the
 *   drawing list; A-11 and A-12 the two floors at 1:50, from (20, 20), with their tags and the
 *   section marks, each 202.7 by 211.2 mm; A-21 the four elevations and the three sections at
 *   1:100; A-61 the door and window schedule from grid_schedule.
 * - A lab building 9.0 by 14.0 m on four floors with a stair core through all of them: its floors
 *   at 1:50 turned a quarter on A-11 to A-14, its elevations and sections at 1:100 on A-21 to A-23.
 */
const sample = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')

/** The sample house with its three cuts stated (C49). */
function house(): string {
  const plan = JSON.parse(sample) as Record<string, unknown>
  plan['sections'] = [
    { name: 'A', from: [2.25, -1], to: [2.25, 9.4] },
    { name: 'B', from: [-1, 6.5], to: [9, 6.5] },
    { name: 'C', from: [6.85, -1], to: [6.85, 9.4] },
  ]
  return `${JSON.stringify(plan, null, 2)}\n`
}

const LAB_FLOORS = [['ground', 'Ground floor'], ['first', 'First floor'], ['second', 'Second floor'], ['third', 'Third floor']] as const

/** A lab building 9.0 by 14.0 m outside, on four floors: a stair core, a WC and a store down its west side, the lab east of them. */
function lab(): string {
  let text = 'plan "Lab building"\nwalls outside 0.3 inside 0.1 height 3.2\nwindows sill 0.9 height 1.5\n'
  LAB_FLOORS.forEach(([floor, label], i) => {
    const p = i === 0 ? '' : `${floor}-`
    text += `\nfloor ${floor} "${label}" level ${i}\n`
    if (i === 0) text += 'room stair "Stair" stair 2.4 x 5.0 at 0.3,0.3 through third\n'
    text += `room ${p}lab "Lab ${i}" office 5.9 x 13.4 east of stair\n`
    text += `room ${p}wc "WC" wc 2.4 x 2.0 north of stair\n`
    text += `room ${p}store "Store" storage 2.4 x * north of ${p}wc until ${p}lab\n`
    text += `opening ${p}o-stair between ${p}lab and stair, 0.5 from south, 1.0 wide\n`
    text += `door ${p}d-wc between ${p}lab and ${p}wc, centred, 0.8 wide, opens into ${p}wc, hinged south\n`
    text += `door ${p}d-store between ${p}lab and ${p}store, centred, 0.8 wide, opens into ${p}store, hinged south\n`
    if (i === 0) text += 'door front in lab south, centred, 1.0 wide, opens in, hinged west\n'
    text += `window ${p}w-e1 in ${p}lab east, 2.0 from south, 1.8 wide\n`
    text += `window ${p}w-e2 in ${p}lab east, 8.0 from south, 1.8 wide\n`
    text += `window ${p}w-n in ${p}lab north, centred, 1.8 wide\n`
  })
  const written = compileRooms(text)
  if (!written.ok) throw new Error(`compileRooms refused: ${JSON.stringify(written)}`)
  const plan = { ...written.file, sections: [
    { name: 'A', from: [5.5, -1], to: [5.5, 15] },
    { name: 'B', from: [-1, 10], to: [10, 10] },
    { name: 'C', from: [-1, 2.5], to: [10, 2.5] },
  ] }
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

function project(file: string, text: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-whole-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, file), text)
  return dir
}

interface Drawn { readonly svg: string; readonly width: number; readonly height: number }

/** A part drawn with `grid part`, its SVG as it goes on a page (sized in the page's units, millimetres). */
async function part(dir: string, plan: string, out: string, args: readonly string[], layers: object = {}): Promise<Drawn> {
  const run = await grid(dir, 'part', plan, ...args, '--layers', JSON.stringify(layers), '--out', `${out}.svg`)
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
  const raw = readFileSync(join(dir, 'exports', `${out}.svg`), 'utf8')
  const size = /^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/.exec(raw)!
  return { svg: raw.replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"'), width: Number(size[1]), height: Number(size[2]) }
}

/** A part's SVG with one section's mark taken out, as if never drawn on it. */
function withoutMark(svg: string, label: string): string {
  const start = svg.indexOf(`<g data-part="section-mark" data-label="${label}"`)
  if (start < 0) throw new Error(`no mark ${label}`)
  let depth = 0
  let at = start
  for (;;) {
    const open = svg.indexOf('<g', at)
    const close = svg.indexOf('</g>', at)
    if (open >= 0 && open < close) {
      depth++
      at = open + 2
    } else {
      depth--
      at = close + 4
      if (depth === 0) break
    }
  }
  return svg.slice(0, start) + svg.slice(at)
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
const at = (x: number, y: number, drawn: Drawn): string => `<g transform="translate(${x} ${y})">${drawn.svg}</g>`

/** A page with a frame 10 mm in and a strip `strip` mm wide down its right side, its edge a line, holding the project, the title and the number. */
function page(width: number, height: number, body: string, number: string, title: string, strip = 50): string {
  const edge = width - 10 - strip
  return `<svg ${NS} width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">` +
    `<rect x="10" y="10" width="${width - 20}" height="${height - 20}" fill="none" stroke="#000000" stroke-width="0.35"/>` +
    `<line x1="${edge}" y1="10" x2="${edge}" y2="${height - 10}" stroke="#000000" stroke-width="0.35"/>` +
    `${body}${text(edge + 4, 30, 2.5, 'Project')}${text(edge + 4, height - 40, 3.5, title)}${text(edge + 4, height - 20, 4, number)}</svg>`
}
const a3 = (body: string, number: string, title: string): string => page(420, 297, body, number, title)

/** A table of rows from (x, y), its columns at the offsets given, 6 mm a row, 3 mm text. */
function table(x: number, y: number, columns: readonly number[], rows: readonly (readonly string[])[]): string {
  return rows.map((cells, i) => cells.map((cell, j) => text(x + columns[j]!, y + i * 6, 3, cell)).join('')).join('')
}

/** A drawing list: a header and a row for each page, number, title and scale. */
const drawingList = (rows: readonly (readonly string[])[]): string => table(170, 30, [0, 22, 70], [['No.', 'Title', 'Scale'], ...rows])

async function compose(dir: string, files: Record<string, string>): Promise<void> {
  rmSync(join(dir, 'pages'), { recursive: true, force: true })
  mkdirSync(join(dir, 'pages'))
  for (const [file, svg] of Object.entries(files)) writeFileSync(join(dir, 'pages', file), svg)
  const run = await grid(dir, 'compose', 'pages', '--out', 'exports/set.pdf')
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
}

interface Finding { readonly code: string; readonly severity: string; readonly line: string; readonly found: string; readonly fits: string; readonly where: readonly string[] }

const MINE = ['pages/kind-missing', 'pages/list-differs', 'pages/mark-missing', 'pages/sparse', 'pages/scale-small', 'pages/floors-apart']

/** The findings of a whole set's six codes. */
async function checked(dir: string, plan: string): Promise<Finding[]> {
  const run = await grid(dir, 'ci', plan, '--composed', 'exports/set.pdf', '--json')
  expect(run.err).toBe('')
  const data = JSON.parse(run.out) as Record<string, unknown>
  return (data['findings'] as Finding[]).filter((f) => MINE.includes(f.code))
}

const of = (found: readonly Finding[], code: string): Finding[] => found.filter((f) => f.code === code)

/** The place a finding names, in page millimetres. */
function placeOf(f: Finding): { x: number; y: number } {
  const place = /\((-?[\d.]+), (-?[\d.]+)\) mm/.exec(f.found)!
  return { x: Number(place[1]), y: Number(place[2]) }
}

interface HouseParts {
  readonly ground: Drawn
  readonly first: Drawn
  readonly first100: Drawn
  readonly elevations: Readonly<Record<'north' | 'east' | 'south' | 'west', Drawn>>
  readonly sections: Readonly<Record<'A' | 'B' | 'C', Drawn>>
  readonly site: Drawn
  readonly openings: readonly { readonly mark: string; readonly type: string }[]
}

async function schedule(dir: string, plan: string): Promise<{ mark: string; type: string }[]> {
  const run = await grid(dir, 'schedule', plan, '--of', 'openings', '--json')
  expect(run.status).toBe(0)
  return (JSON.parse(run.out) as { rows: { mark: string; type: string }[] }).rows
}

async function houseParts(dir: string): Promise<HouseParts> {
  const layers = { openingTags: true, sections: true }
  const side = (s: string): Promise<Drawn> => part(dir, 'house.json', `e-${s}`, ['--kind', 'elevation', '--side', s, '--scale', '100'])
  const cut = (s: string): Promise<Drawn> => part(dir, 'house.json', `s-${s}`, ['--kind', 'section', '--section', s, '--scale', '100'])
  return {
    ground: await part(dir, 'house.json', 'ground', ['--kind', 'plan', '--floor', 'ground', '--scale', '50'], layers),
    first: await part(dir, 'house.json', 'first', ['--kind', 'plan', '--floor', 'first', '--scale', '50'], layers),
    first100: await part(dir, 'house.json', 'first100', ['--kind', 'plan', '--floor', 'first', '--scale', '100'], layers),
    elevations: { north: await side('north'), east: await side('east'), south: await side('south'), west: await side('west') },
    sections: { A: await cut('A'), B: await cut('B'), C: await cut('C') },
    site: await part(dir, 'house.json', 'site', ['--kind', 'site', '--scale', '100']),
    openings: await schedule(dir, 'house.json'),
  }
}

interface HouseChange {
  readonly withoutFirst?: true
  readonly withoutSection?: 'A' | 'B' | 'C'
  readonly withoutElevation?: 'north' | 'east' | 'south' | 'west'
  readonly unmarked?: 'A' | 'B' | 'C'
  readonly firstAt100?: true
  readonly firstRight?: number
  readonly extraRow?: readonly string[]
  readonly extraPage?: true
}

function housePages(parts: HouseParts, change: HouseChange = {}): Record<string, string> {
  const plan = (drawn: Drawn): Drawn => (change.unmarked === undefined ? drawn : { ...drawn, svg: withoutMark(drawn.svg, change.unmarked) })
  const rows: string[][] = [
    ['A-01', 'Cover', '1:100'],
    ['A-11', 'Ground floor plan', '1:50'],
    ...(change.withoutFirst === true ? [] : [['A-12', 'First floor plan', '1:50']]),
    ['A-21', 'Elevations and sections', '1:100'],
    ['A-61', 'Schedules', '—'],
    ...(change.extraRow === undefined ? [] : [[...change.extraRow]]),
  ]
  // Four elevations along the top, three sections under them, 1 mm apart, from (12, 15).
  let x = 12
  let sides = ''
  for (const s of ['north', 'east', 'south', 'west'] as const) {
    if (s !== change.withoutElevation) sides += at(x, 15, parts.elevations[s])
    x += parts.elevations[s].width + 1
  }
  x = 12
  for (const s of ['A', 'B', 'C'] as const) {
    if (s !== change.withoutSection) sides += at(x, 80, parts.sections[s])
    x += parts.sections[s].width + 2
  }
  const files: Record<string, string> = {
    '01-cover.svg': a3(`${at(15, 15, parts.site)}${drawingList(rows)}`, 'A-01', 'Cover'),
    '02-ground.svg': a3(at(20, 20, plan(parts.ground)), 'A-11', 'Ground floor plan'),
  }
  if (change.withoutFirst !== true) files['03-first.svg'] = a3(at(20 + (change.firstRight ?? 0), 20, plan(change.firstAt100 === true ? parts.first100 : parts.first)), 'A-12', 'First floor plan')
  files['04-sides.svg'] = a3(sides, 'A-21', 'Elevations and sections')
  if (change.extraPage === true) files['05-details.svg'] = a3('', 'A-05', 'Details')
  files['06-schedules.svg'] = a3(table(20, 30, [0, 30], [['Mark', 'Type'], ...parts.openings.map((row) => [row.mark, row.type])]), 'A-61', 'Schedules')
  return files
}

describe('grid ci --composed holds the sample house\'s set to being whole (SHT-89)', () => {
  let dir: string
  let parts: HouseParts
  beforeAll(async () => {
    dir = project('house.json', house())
    parts = await houseParts(dir)
  }, 300_000)

  it('finds none of the six on the whole set: each floor, three sections, four elevations, the site, the schedule and the list', async () => {
    // The parts as drawn: the plans 202.7 by 211.2 mm at 1:50, the site 140.0 by 188.6 mm at 1:100.
    expect([parts.ground.width, parts.ground.height]).toEqual([202.7264, 211.153536])
    expect(parts.first.width).toBe(parts.ground.width)
    await compose(dir, housePages(parts))
    expect(await checked(dir, 'house.json')).toEqual([])
  }, 300_000)

  it('fails one kind-missing naming the first floor when its plan\'s page is left out', async () => {
    await compose(dir, housePages(parts, { withoutFirst: true }))
    const found = of(await checked(dir, 'house.json'), 'pages/kind-missing')
    expect(found.map((f) => [f.where, f.line])).toEqual([[['first'], expect.stringMatching(/^fail pages\/kind-missing The composed set "exports\/set\.pdf": no plan of Floor "First floor"; the part drawn and placed on a page of the set: grid part house\.json --kind plan --floor first --scale 50 --out <file\.svg>$/)]])
  }, 300_000)

  it('fails one kind-missing naming the stair when the only section through it, C, is left out, and the other two stay', async () => {
    await compose(dir, housePages(parts, { withoutSection: 'C' }))
    const found = of(await checked(dir, 'house.json'), 'pages/kind-missing')
    expect(found.map((f) => [f.where, f.found, f.fits])).toEqual([[['stair', 'first-stair'], 'no section crosses the stair "Stair"', 'section "C", which crosses it, drawn and placed: grid part house.json --kind section --section C --scale 100 --out <file.svg>']])
  }, 300_000)

  it('fails one kind-missing naming the west side when three of the four elevations are placed', async () => {
    await compose(dir, housePages(parts, { withoutElevation: 'west' }))
    const found = of(await checked(dir, 'house.json'), 'pages/kind-missing')
    expect(found.map((f) => [f.where, f.found])).toEqual([[['west'], 'no elevation of the west side']])
  }, 300_000)

  it('accepts the west elevation left out on purpose, listed in accepted', async () => {
    await compose(dir, housePages(parts, { withoutElevation: 'west' }))
    const plan = JSON.parse(house()) as Record<string, unknown>
    plan['accepted'] = [{ code: 'pages/kind-missing', where: 'west', reason: 'The west side is the party wall' }]
    writeFileSync(join(dir, 'accepted.json'), JSON.stringify(plan))
    const found = of(await checked(dir, 'accepted.json'), 'pages/kind-missing')
    expect(found.map((f) => [f.severity, f.where])).toEqual([['accepted', ['west']]])
  }, 300_000)

  it('fails one list-differs for A-12 at 1:50 where its plan prints at 1:100, one for a row A-31, and one for a page A-05 on no row', async () => {
    await compose(dir, housePages(parts, { firstAt100: true }))
    expect(of(await checked(dir, 'house.json'), 'pages/list-differs').map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/list-differs Page 1 \(A-01\) "01-cover\.svg": the row "A-12" at \([\d.]+, [\d.]+\) mm gives 1:50; the page's drawings print at 1:100; 1:100 written$/),
    ])
    await compose(dir, housePages(parts, { firstAt100: true, extraRow: ['A-31', 'Details', '1:5'], extraPage: true }))
    const found = of(await checked(dir, 'house.json'), 'pages/list-differs')
    expect(found.map((f) => f.where)).toEqual([['page:1', 'A-12'], ['page:1', 'A-31'], ['page:1', 'A-05']])
    expect(found[1]!.found).toMatch(/^the row "A-31" at \([\d.]+, [\d.]+\) mm names no page of the set$/)
    expect(found[2]!.found).toBe('Page 5 (A-05) "05-details.svg" is on no row of the drawing list')
  }, 300_000)

  it('fails one mark-missing for section C marked on no plan, and one for the mark B on the plans with no section B in the set', async () => {
    await compose(dir, housePages(parts, { unmarked: 'C' }))
    const unmarked = of(await checked(dir, 'house.json'), 'pages/mark-missing')
    expect(unmarked.map((f) => [f.where, f.found.replace(/\([\d., ]+\) mm/, '(x, y) mm')])).toEqual([[['page:4', 'section:C'], '"section:C" at (x, y) mm: the cut "C" is marked on no plan of the set']])
    await compose(dir, housePages(parts, { withoutSection: 'B' }))
    const undrawn = of(await checked(dir, 'house.json'), 'pages/mark-missing')
    expect(undrawn.map((f) => f.where)).toEqual([['page:2', 'plan:ground', 'section:B']])
    expect(undrawn[0]!.fits).toBe('section "B" drawn and placed on a page of the set: grid part house.json --kind section --section B --scale 100 --out <file.svg>')
  }, 300_000)

  it('warns one floors-apart when the first floor stands 12 mm right of the ground floor, and none at the same point', async () => {
    await compose(dir, housePages(parts, { firstRight: 12 }))
    const found = of(await checked(dir, 'house.json'), 'pages/floors-apart')
    expect(found.map((f) => [f.severity, f.where])).toEqual([['warn', ['page:3', 'plan:first']]])
    expect(found[0]!.found).toMatch(/^"plan:first" at \([\d.]+, [\d.]+\) mm, at 1:50, falls 12\.0 mm from where "plan:ground" stands on Page 2 \(A-11\) "02-ground\.svg"$/)
    expect(found[0]!.fits).toBe('"plan:first" moved 12.0 mm left, so the floors register')
  }, 300_000)
})

describe('a page too empty for its drawing, on A1 and on A3 (SHT-89)', () => {
  it('warns one sparse for the sample house\'s ground floor alone at 1:50 on A1 landscape, and none on A3', async () => {
    const dir = project('house.json', house())
    const ground = await part(dir, 'house.json', 'ground', ['--kind', 'plan', '--floor', 'ground', '--scale', '50'], { sections: true })
    // A1 landscape, 841 by 594 mm: a drawing area of 841 − 20 − 50 = 771 by 594 − 20 = 574 mm,
    // 442 554 mm²; the plan's 202.7264 by 211.1535 mm is 42 806 mm² of it, 0.0967. On A3 the
    // same plan is 42 806 of 96 950 mm², 0.4415: A3 is the paper to name.
    const files = { '01-a1.svg': page(841, 594, at(20, 20, ground), 'A-11', 'Ground floor plan') }
    await compose(dir, files)
    const found = of(await checked(dir, 'house.json'), 'pages/sparse')
    expect(found.map((f) => f.line)).toEqual([
      expect.stringMatching(/^warn pages\/sparse Page 1 \(A-11\) "01-a1\.svg": its drawings cover 0\.09 of its drawing area of 771 by 574 mm \(the page less its margins and a strip 50 mm wide\), round \(121\.4, 125\.6\) mm; 0\.35 needed; the page on A3, where the same drawings cover 0\.44; or the drawings at a larger scale, or more of them on the page$/),
    ])
    const sidecar = JSON.parse(readFileSync(join(dir, 'exports', 'set.parts.json'), 'utf8')) as { pages: { parts: { box: number[] }[] }[] }
    const [x0, y0, x1, y1] = sidecar.pages[0]!.parts[0]!.box
    const ring = placeOf(found[0]!)
    expect(ring.x > x0! && ring.x < x1! && ring.y > y0! && ring.y < y1!).toBe(true)
    await pictureOf(files['01-a1.svg'], found, 'SHT-89.sparse.png', 841, 594)
    await compose(dir, { '01-a3.svg': a3(at(20, 20, ground), 'A-11', 'Ground floor plan') })
    expect(of(await checked(dir, 'house.json'), 'pages/sparse')).toEqual([])
  }, 300_000)
})

/** The page drawn at 4 px a millimetre, each finding's place ringed, into the folder `GRID_COMPOSE_PICTURES` names. */
async function pictureOf(svg: string, found: readonly Finding[], file: string, width: number, height: number): Promise<void> {
  const out = process.env['GRID_COMPOSE_PICTURES']
  if (out === undefined || out === '') return
  const canvas = await loadCanvas()
  const [first] = await readComposedPages([{ name: file.replace(/\.png$/, '.svg'), svg }])
  const K = 4
  const picture = canvas.createCanvas(width * K, height * K)
  const ctx = picture.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width * K, height * K)
  ctx.scale(K, K)
  drawComposedPage(ctx, canvas, first!)
  ctx.strokeStyle = '#d0021b'
  ctx.lineWidth = 0.8
  for (const f of found) {
    const ring = placeOf(f)
    ctx.beginPath()
    ctx.arc(ring.x, ring.y, 10, 0, 2 * Math.PI)
    ctx.stroke()
  }
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, file), await picture.encode('png'))
}

describe('grid ci --composed on a lab building of four floors with a stair core (SHT-89)', () => {
  let dir: string
  beforeAll(() => {
    dir = project('lab.json', lab())
  })

  it('finds none of the six on its whole set: four floors at 1:50 turned, registered, four elevations and three sections at 1:100', async () => {
    const layers = { openingTags: true, sections: true }
    const floors = await Promise.all(LAB_FLOORS.map(([floor]) => part(dir, 'lab.json', `plan-${floor}`, ['--kind', 'plan', '--floor', floor, '--scale', '50', '--turn', '90'], layers)))
    // 9.0 by 14.0 m and the section marks a metre past it, at 1:50 turned: 323.3 by 223.5 mm, in 350 by 277.
    expect([floors[0]!.width, floors[0]!.height]).toEqual([323.344384, 223.489792])
    const side = (s: string): Promise<Drawn> => part(dir, 'lab.json', `e-${s}`, ['--kind', 'elevation', '--side', s, '--scale', '100'])
    const cut = (s: string): Promise<Drawn> => part(dir, 'lab.json', `s-${s}`, ['--kind', 'section', '--section', s, '--scale', '100'])
    const [north, east, south, west] = [await side('north'), await side('east'), await side('south'), await side('west')]
    const [A, B, C] = [await cut('A'), await cut('B'), await cut('C')]
    const openings = await schedule(dir, 'lab.json')
    const row = (...drawn: Drawn[]): string => {
      let x = 12
      return drawn.map((one) => {
        const placed = at(x, 15, one)
        x += one.width + 2
        return placed
      }).join('')
    }
    const titles = ['Ground floor plan', 'First floor plan', 'Second floor plan', 'Third floor plan']
    const files: Record<string, string> = {
      '01-cover.svg': a3(drawingList([
        ['A-01', 'Cover', '—'],
        ...titles.map((title, i) => [`A-1${i + 1}`, title, '1:50']),
        ['A-21', 'Elevations', '1:100'],
        ['A-22', 'Elevation and section', '1:100'],
        ['A-23', 'Sections', '1:100'],
        ['A-61', 'Schedules', '—'],
      ]), 'A-01', 'Cover'),
    }
    floors.forEach((floor, i) => (files[`1${i + 1}-plan.svg`] = a3(at(15, 15, floor), `A-1${i + 1}`, titles[i]!)))
    files['21-elevations.svg'] = a3(row(north, south, east), 'A-21', 'Elevations')
    files['22-side.svg'] = a3(row(west, C), 'A-22', 'Elevation and section')
    files['23-sections.svg'] = a3(row(A, B), 'A-23', 'Sections')
    files['61-schedules.svg'] = a3(table(20, 30, [0, 30], [['Mark', 'Type'], ...openings.map((one) => [one.mark, one.type])]), 'A-61', 'Schedules')
    await compose(dir, files)
    expect(await checked(dir, 'lab.json')).toEqual([])
  }, 300_000)

  it('warns one scale-small for its ground floor alone at 1:100 on A3, naming 1:50 turned, which fits', async () => {
    // At 1:100 the floor alone (frame building) is 91 by 141 mm. At 1:50 it is 182 by 282 mm,
    // taller than the drawing area's 277 mm; turned, 282 by 182 mm, inside its 350 by 277 mm.
    const ground = await part(dir, 'lab.json', 'ground100', ['--kind', 'plan', '--floor', 'ground', '--scale', '100', '--frame', 'building'])
    expect([ground.width, ground.height]).toEqual([91, 141])
    const files = { '01-ground.svg': a3(at(20, 20, ground), 'A-11', 'Ground floor plan') }
    await compose(dir, files)
    const found = of(await checked(dir, 'lab.json'), 'pages/scale-small')
    expect(found.map((f) => f.line)).toEqual([
      'warn pages/scale-small Page 1 (A-11) "01-ground.svg": "plan:ground" at (65.5, 90.5) mm prints at 1:100, 91 by 141 mm, alone in a drawing area of 350 by 277 mm; at 1:50, turned a quarter, it is 282 by 182 mm and fits: drawn again at 1:50, turned',
    ])
    const ring = placeOf(found[0]!)
    expect(ring.x > 20 && ring.x < 111 && ring.y > 20 && ring.y < 161).toBe(true)
    await pictureOf(files['01-ground.svg'], found, 'SHT-89.scale-small.png', 420, 297)
  }, 300_000)
})

describe('reading a composed page\'s drawing area and its drawing list (SHT-89)', () => {
  const cell = (x: number, y: number, words: string, size = 3): Omit<ComposedText, 'index'> => ({ text: words, box: [x, y - 0.7 * size, x + 0.5 * size * words.length, y + 0.2 * size], size })
  const placed = (box: [number, number, number, number]) => ({ part: 'plan:ground', plan: 'abc', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, box[0], box[1]] as const, box })

  it('takes the margin and the strip off an A3 page: 350 by 277 mm with a strip at its line, 400 by 277 with none', () => {
    const texts = [cell(365, 270, 'A-11', 4), cell(365, 250, 'Ground floor plan', 3.5)]
    const lines = [[360, 10, 360, 287] as const]
    const with_ = composedSetOf({ pages: [{ page: 1, file: '1.svg', width: 420, height: 297, parts: [placed([20, 20, 220, 230])], texts, lines }] }).pages[0]!
    expect(drawingArea(with_)).toEqual({ box: [10, 10, 360, 287], strip: { side: 'right', width: 50 } })
    // No line: the strip starts where its first text does, 45 mm from the margin, still a strip.
    const unlined = composedSetOf({ pages: [{ page: 1, file: '1.svg', width: 420, height: 297, parts: [placed([20, 20, 220, 230])], texts, lines: [] }] }).pages[0]!
    expect(drawingArea(unlined)).toEqual({ box: [10, 10, 365, 287], strip: { side: 'right', width: 45 } })
    // Text 30 mm from the margin is no strip.
    const narrow = composedSetOf({ pages: [{ page: 1, file: '1.svg', width: 420, height: 297, parts: [placed([20, 20, 220, 230])], texts: [cell(380, 270, 'A-11', 4)], lines: [] }] }).pages[0]!
    expect(drawingArea(narrow)).toEqual({ box: [10, 10, 410, 287], strip: null })
  })

  it('counts the area two overlapping boxes cover once: 100 by 100 and 100 by 100 mm, 50 mm over each other, cover 15 000 mm²', () => {
    expect(coveredArea([[0, 0, 100, 100], [50, 0, 150, 100]], [0, 0, 400, 400])).toBe(15000)
    // Clipped to the area: half of the second box is outside it.
    expect(coveredArea([[0, 0, 100, 100], [50, 0, 150, 100]], [0, 0, 100, 100])).toBe(10000)
  })

  it('reads a drawing list as a table two or more of whose rows start with a number of the set\'s pattern, and a schedule as none', () => {
    expect(numberPattern('A-101')).toBe('A-')
    expect(numberPattern('A101')).toBe('A')
    expect(numberPattern('D1')).toBe('D')
    const texts = [
      cell(20, 30, 'No.'), cell(42, 30, 'Title'), cell(90, 30, 'Scale'),
      cell(20, 36, 'A-01'), cell(42, 36, 'Cover'), cell(90, 36, '—'),
      cell(20, 42, 'A-11'), cell(42, 42, 'Ground floor plan'), cell(90, 42, '1:50, 1:20'),
      cell(200, 30, 'Mark'), cell(230, 30, 'Type'),
      cell(200, 36, 'D1'), cell(230, 36, 'door'),
      cell(200, 42, 'D2'), cell(230, 42, 'door'),
      cell(365, 280, 'A-01', 4),
    ]
    const set = composedSetOf({ pages: [{ page: 1, file: '1.svg', width: 420, height: 297, parts: [], texts, lines: [] }] })
    const lists = drawingLists(set)
    expect(lists.map((list) => list.rows.map((row) => [row.number, row.title.map((t) => t.text).join(' '), row.scales.map((s) => s.scale), row.none]))).toEqual([
      [['A-01', 'Cover', [], true], ['A-11', 'Ground floor plan', [50, 20], false]],
    ])
  })
})
