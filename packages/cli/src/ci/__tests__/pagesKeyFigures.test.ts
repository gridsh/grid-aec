import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { eaveCabin } from '@ongrid/floorplan/test-support/plans'
import { loadCanvas } from '../../draw/canvas'
import { runGrid } from '../../command/main'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { OWN_WORDS_CODES } from '../checks/pagesKeyFigures'

/**
 * SHT-90: `grid ci --composed` holds the figures a composed set writes in its own words to the
 * plan's key figures (`grid_figures`), the sizes it writes for a mark to the schedule, and its
 * units and words to the sheet rules (`pages/figure-differs`, `pages/opening-differs`,
 * `pages/unit-mixed`, `pages/software-trace`).
 *
 * Two plans, each composed in the test:
 *
 * - The sample house with a deck of 9.80 by 3.00 m in front of it. The ground stands at −0.15 and
 *   the first floor's roof is flat at 5.70 m over the ground floor, so the top of the roof is
 *   5.85 m above the ground. The schedule gives D4 as 0.70 by 2.10 m and W3 as 1.20 by 1.30 m with
 *   its sill at 0.90 m. Its set: a cover (A-001), the ground floor plan at 1:50 (A-101) and a page
 *   of notes (A-002).
 * - The lab's cabin, 6 by 4 m on its walls' lines, with a duo-pitch roof at 50° whose eaves stand
 *   at 2.50 m: its ridge stands 2.50 + 2.00 × tan 50° = 4.88 m over the floor, and the top of the
 *   roof, the ridge's slab of 0.25 m over it, 5.13 m above the ground. Its set is its cover.
 */

const sample = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')
function deckHouse(): string {
  const plan = JSON.parse(sample) as Record<string, unknown>
  plan['items'] = [{ id: 'deck', kind: 'deck', floor: 'ground', at: [4, -2.75], size: [9.8, 3], height: 0.3 }]
  return `${JSON.stringify(plan, null, 2)}\n`
}
const cabin = `${JSON.stringify(eaveCabin({ eaves: 2.5, pitch: 50, overhang: 0.6 }, []), null, 2)}\n`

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
  const dir = mkdtempSync(join(tmpdir(), 'grid-key-figures-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, file), text)
  return dir
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
const a3 = (body: string, number: string, title: string): string =>
  `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${body}${text(300, 275, 5, title)}${text(390, 287, 5, number)}</svg>`
/** Lines down the page from (20, 30), 8 mm apart: each a label and, 100 mm right of it, its value, or one text. */
const lines = (rows: readonly (readonly [string, string] | string)[], top = 30): string =>
  rows.map((row, i) => (typeof row === 'string' ? text(20, top + i * 8, 3, row) : text(20, top + i * 8, 3, row[0]) + text(120, top + i * 8, 3, row[1]))).join('')

interface Figure { readonly key: string; readonly name: string; readonly text: string }

async function figuresOf(dir: string, plan: string): Promise<Figure[]> {
  const run = await grid(dir, 'figures', plan, '--json')
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
  return (JSON.parse(run.out) as { figures: Figure[] }).figures
}

async function compose(dir: string, files: Record<string, string>): Promise<void> {
  rmSync(join(dir, 'pages'), { recursive: true, force: true })
  mkdirSync(join(dir, 'pages'))
  for (const [file, svg] of Object.entries(files)) writeFileSync(join(dir, 'pages', file), svg)
  const run = await grid(dir, 'compose', 'pages', '--out', 'exports/set.pdf')
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
}

interface Finding { readonly code: string; readonly line: string; readonly found: string; readonly fits: string; readonly where: readonly string[] }

async function checked(dir: string, plan: string): Promise<Finding[]> {
  const run = await grid(dir, 'ci', plan, '--composed', 'exports/set.pdf', '--json')
  expect(run.err).toBe('')
  const data = JSON.parse(run.out) as Record<string, unknown>
  return (data['findings'] as Finding[]).filter((f) => OWN_WORDS_CODES.has(f.code))
}

/** The place a finding names, in page millimetres. */
function placeOf(f: Finding): { x: number; y: number } {
  const at = /\((-?[\d.]+), (-?[\d.]+)\) mm/.exec(f.found)!
  return { x: Number(at[1]), y: Number(at[2]) }
}

describe('grid ci --composed holds the sample house\'s cover and notes to its key figures and schedule (SHT-90)', () => {
  let dir: string
  let figures: Figure[]
  let plan: string
  beforeAll(async () => {
    dir = project('house.json', deckHouse())
    figures = await figuresOf(dir, 'house.json')
    const part = await grid(dir, 'part', 'house.json', '--kind', 'plan', '--floor', 'ground', '--scale', '50', '--out', 'ground.svg')
    expect(part.status).toBe(0)
    plan = readFileSync(join(dir, 'exports', 'ground.svg'), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
  }, 120_000)

  const set = (cover: readonly (readonly [string, string] | string)[], notes: readonly string[] = []): Record<string, string> => ({
    '01-cover.svg': a3(text(20, 18, 6, 'House by the lane') + lines(cover), 'A-001', 'Cover'),
    '02-notes.svg': a3(lines(notes), 'A-002', 'Notes'),
    '03-ground.svg': a3(`<g transform="translate(20 20)">${plan}</g>`, 'A-101', 'Ground floor plan'),
  })

  it('gives the figures a cover prints, as Grid\'s own cover prints them', () => {
    const of = (key: string): string => figures.find((f) => f.key === key)!.text
    expect([of('footprint.length'), of('footprint.width'), of('gross'), of('net'), of('storeys'), of('top.ground'), of('count.bedrooms')]).toEqual(['8.70 m', '8.30 m', '124.7 m²', '113.1 m²', '2', '5.85 m', '2'])
    expect([of('deck:deck.length'), of('deck:deck.width'), of('deck:deck.area')]).toEqual(['9.80 m', '3.00 m', '29.4 m²'])
    expect([of('count.doors'), of('count.windows'), of('plot.area')]).toEqual(['10', '8', '257.6 m²'])
  })

  it('finds none of the four on a cover written from grid_figures, every figure by its name, and on one a person writes', async () => {
    await compose(dir, set(figures.map((f) => [f.name, f.text] as const)))
    expect(await checked(dir, 'house.json')).toEqual([])
    await compose(dir, set([
      'Footprint 8.70 × 8.30 m', ['Gross internal area', '124.7 m²'], ['Net internal area', '113.1 m²'], '2 storeys above ground',
      ['Height above ground', '5.85 m'], '2 bedrooms, 10 doors and 8 windows', 'Deck 9.80 × 3.00 m (29.4 m²)', 'Plot 18.40 × 14.00 m',
      'Both bedrooms face the garden.',
    ], ['W3 1.20 × 1.30 m, sill 0.90']))
    expect(await checked(dir, 'house.json')).toEqual([])
  }, 120_000)

  it('fails one figure-differs for the height above the ground written 1 m too high, and none for it to its rounding', async () => {
    await compose(dir, set([['Height above ground', '6.85 m']]))
    const found = await checked(dir, 'house.json')
    expect(found.map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/figure-differs Page 1 \(A-001\) "01-cover\.svg": "6\.85 m" at \(1\d\d\.\d, [23]\d\.\d\) mm writes 6\.85 m for Top of the roof above the ground; Grid gives 5\.85 m; "5\.85 m" written$/),
    ])
    // 5,85 m with a decimal comma; 5850 mm would be another unit on a set in metres (pages/unit-mixed).
    for (const written of ['5.85 m', '5.9 m', '5,85 m']) {
      await compose(dir, set([['Height above ground', written]]))
      expect(await checked(dir, 'house.json'), written).toEqual([])
    }
  }, 120_000)

  it('fails one figure-differs for the deck written 7.2 × 3.0 m, where the plan has 9.8 × 3.0', async () => {
    await compose(dir, set(['Deck 7.2 × 3.0 m']))
    expect((await checked(dir, 'house.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/figure-differs Page 1 \(A-001\) "01-cover\.svg": "Deck 7\.2 × 3\.0 m" at \([\d.]+, [23]\d\.\d\) mm writes 7\.2 × 3\.0 m for Deck, its length by its width; Grid gives 9\.80 m × 3\.00 m; "Deck 9\.8 × 3\.0 m" written$/),
    ])
    await compose(dir, set(['Deck 3.0 × 9.8 m']))
    expect(await checked(dir, 'house.json')).toEqual([])
  }, 120_000)

  it('fails one opening-differs for D4 written 0.80 m wide where the schedule has 0.70, and none for W3 written as scheduled', async () => {
    await compose(dir, set([], ['D4 0.80 m wide, to the store', 'W3 1.20 × 1.30 m, sill 0.90']))
    expect((await checked(dir, 'house.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/opening-differs Page 2 \(A-002\) "02-notes\.svg": "D4 0\.80 m wide, to the store" at \([\d.]+, [23]\d\.\d\) mm gives "D4" as 0\.80 m wide; the schedule has 0\.70 m wide; "D4 0\.70 m wide, to the store" written$/),
    ])
    await compose(dir, set([], ['D4 0.70 × 2.10 m', 'W3 1.20 × 1.30 m, sill 900']))
    expect(await checked(dir, 'house.json')).toEqual([])
  }, 120_000)

  it('fails one software-trace for a note saying Grid worked out the areas, and one unit-mixed for feet and inches on the metric set', async () => {
    await compose(dir, set([], ['Areas worked out by Grid.']))
    expect((await checked(dir, 'house.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/software-trace Page 2 \(A-002\) "02-notes\.svg": prints Grid's name in "Areas worked out by Grid\."; the first at \([\d.]+, [23]\d\.\d\) mm; the plan's names and the firm's words, with no id or software name$/),
    ])
    await compose(dir, set([], ['Ceilings 8\'-0" throughout.']))
    expect((await checked(dir, 'house.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/unit-mixed Page 2 \(A-002\) "02-notes\.svg": figures in feet and inches \("Ceilings 8'-0\\" throughout\."\); the first at \([\d.]+, [23]\d\.\d\) mm; every length in m and every area in m², the plan's units$/),
    ])
    // A sentence that is no figure, the plan's names and the schedule's marks are no trace.
    await compose(dir, set([], ['Kitchen and dining faces the garden.', 'D4 and W3 as scheduled.']))
    expect(await checked(dir, 'house.json')).toEqual([])
  }, 120_000)
})

describe('grid ci --composed holds the cabin\'s cover to its roof (SHT-90)', () => {
  let dir: string
  beforeAll(() => {
    dir = project('cabin.json', cabin)
  })
  const cover = (rows: readonly (readonly [string, string] | string)[]): Record<string, string> => ({ '01-cover.svg': a3(text(20, 18, 6, 'Cabin') + lines(rows), 'A-001', 'Cover') })

  it('gives the cabin\'s roof: its pitch, its ridge and eaves over the floor and the top of the roof', async () => {
    const figures = await figuresOf(dir, 'cabin.json')
    const of = (key: string): string => figures.find((f) => f.key === key)!.text
    expect([of('pitch:g'), of('ridge.floor:g'), of('eaves.floor:g'), of('top.ground')]).toEqual(['50°', '4.88 m', '2.50 m', '5.13 m'])
  }, 120_000)

  it('fails one figure-differs for a building height of 3.05 m, where the top of the roof is 5.13 m', async () => {
    await compose(dir, cover([['Building height', '3.05 m']]))
    expect((await checked(dir, 'cabin.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/figure-differs .*"3\.05 m" .*writes 3\.05 m for Top of the roof above the ground; Grid gives 5\.13 m; "5\.13 m" written$/),
    ])
  }, 120_000)

  it('fails one figure-differs for a pitch of 45° on the 50° roof, and none for 50°', async () => {
    await compose(dir, cover([['Roof pitch', '45°']]))
    expect((await checked(dir, 'cabin.json')).map((f) => f.line)).toEqual([
      expect.stringMatching(/^fail pages\/figure-differs .*"45°" .*writes 45° for Pitch of the roof over Ground floor; Grid gives 50°; "50°" written$/),
    ])
    for (const written of ['50°', '50 degrees', 'Ridge 4.88 m, eaves 2.50 m above the floor, pitched at 50°']) {
      await compose(dir, cover([written.startsWith('Ridge') ? written : ['Roof pitch', written]]))
      expect(await checked(dir, 'cabin.json'), written).toEqual([])
    }
  }, 120_000)

  it('rings each finding of the cover with the wrong height and the wrong pitch inside the text it names', async () => {
    const files = cover([['Height above ground', '6.13 m'], ['Roof pitch', '45°'], 'Both rooms look south.'])
    await compose(dir, files)
    const found = await checked(dir, 'cabin.json')
    expect(found.map((f) => f.code)).toEqual(['pages/figure-differs', 'pages/figure-differs'])
    const sidecar = JSON.parse(readFileSync(join(dir, 'exports', 'set.parts.json'), 'utf8')) as { pages: { texts: { text: string; box: number[] }[] }[] }
    const boxOf = (words: string): number[] => sidecar.pages[0]!.texts.find((t) => t.text === words)!.box
    for (const [f, words] of [[found[0]!, '6.13 m'], [found[1]!, '45°']] as const) {
      expect(f.found).toContain(`"${words}"`)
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
      const [first] = await readComposedPages([{ name: '01-cover.svg', svg: files['01-cover.svg']! }])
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
      writeFileSync(join(out, 'SHT-90.findings.png'), await picture.encode('png'))
    }
  }, 120_000)
})
