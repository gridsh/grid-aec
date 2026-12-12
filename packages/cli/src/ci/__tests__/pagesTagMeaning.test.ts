import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { planStandingIn } from '@ongrid/floorplan/geometry'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { bedroomRenovation } from '@ongrid/floorplan/test-support/phases'
import { runGrid } from '../../command/main'

/**
 * SHT-91: `grid ci --composed` holds each wall tag of a composed set to one wall, and its letters
 * clear of the marks its tables hold.
 *
 * - A renovation set: page 1 the existing plan drawn from a plan file of the building before the
 *   work alone, as a set was drawn before Grid tagged the work as a whole; page 2 the new plan drawn
 *   from the plan with the work in it. The existing file numbers the partition `p` W05, the plan
 *   with the work numbers the kept wall `b` W05: one W05 for two walls.
 * - The flat, whose windows are W1 and W2, so its walls are tagged WT: a plan part's tags and the
 *   schedule's marks clash in nothing; three tags written on the page by hand in the old letters
 *   (W01, W03a and W04) clash with the windows' W.
 */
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

function project(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-tag-meaning-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  for (const [file, plan] of Object.entries(files)) writeFileSync(join(dir, file), `${JSON.stringify(plan, null, 2)}\n`)
  return dir
}

/** A plan part drawn with `grid part` at 1:50, its wall tags on, as it goes on a page; and its anchors. */
async function part(dir: string, plan: string, out: string, floor = 'ground'): Promise<{ svg: string; anchors: { transform: number[] } }> {
  const run = await grid(dir, 'part', plan, '--kind', 'plan', '--floor', floor, '--scale', '50', '--layers', JSON.stringify({ wallTags: true, openingTags: true }), '--out', `${out}.svg`)
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
  const svg = readFileSync(join(dir, 'exports', `${out}.svg`), 'utf8').replace(/^<svg xmlns="[^"]*" width="([\d.]+)mm" height="([\d.]+)mm"/, '<svg width="$1" height="$2"')
  return { svg, anchors: JSON.parse(readFileSync(join(dir, 'exports', `${out}.part.json`), 'utf8')) as { transform: number[] } }
}

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const text = (x: number, y: number, size: number, words: string): string => `<text x="${x}" y="${y}" font-size="${size}">${words}</text>`
const a3 = (body: string, number: string, title: string): string => `<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297">${body}${text(300, 275, 5, title)}${text(390, 287, 5, number)}</svg>`
/** A table of rows from (x, y), a row each 6 mm. */
const table = (x: number, y: number, rows: readonly (readonly string[])[]): string => rows.map((cells, i) => cells.map((cell, j) => text(x + j * 30, y + i * 6, 3, cell)).join('')).join('')

async function compose(dir: string, files: Record<string, string>): Promise<void> {
  rmSync(join(dir, 'pages'), { recursive: true, force: true })
  mkdirSync(join(dir, 'pages'))
  for (const [file, svg] of Object.entries(files)) writeFileSync(join(dir, 'pages', file), svg)
  const run = await grid(dir, 'compose', 'pages', '--out', 'exports/set.pdf')
  expect(run.err).toBe('')
  expect(run.status).toBe(0)
}

interface Finding { readonly code: string; readonly line: string; readonly where: readonly string[] }

async function checked(dir: string, plan: string): Promise<Finding[]> {
  const run = await grid(dir, 'ci', plan, '--composed', 'exports/set.pdf', '--json')
  expect(run.err).toBe('')
  return ((JSON.parse(run.out) as { findings: Finding[] }).findings).filter((f) => f.code === 'pages/tag-reused' || f.code === 'pages/tag-stem-clash')
}

describe('pages/tag-reused (SHT-91)', () => {
  it('fails one tag-reused for W05, the partition on the existing plan and the kept wall on the new one', async () => {
    const plan = bedroomRenovation()
    const dir = project({ 'plan.json': plan, 'existing.json': planStandingIn(plan, 'before') })
    const existing = await part(dir, 'existing.json', 'existing')
    const proposed = await part(dir, 'plan.json', 'proposed')
    await compose(dir, {
      '01-existing.svg': a3(`<g transform="translate(20 20)">${existing.svg}</g>`, 'A-101', 'Existing plan'),
      '02-proposed.svg': a3(`<g transform="translate(20 20)">${proposed.svg}</g>`, 'A-102', 'Proposed plan'),
    })
    const found = await checked(dir, 'plan.json')
    expect(found.map((f) => [f.code, f.where])).toEqual([['pages/tag-reused', ['page:1', 'page:2', 'p', 'b']]])
    expect(found[0]!.line).toMatch(/^fail pages\/tag-reused Tag "W05": stands for Wall "p" at \([\d.]+, [\d.]+\) mm on page 1, and for Wall "b" at \([\d.]+, [\d.]+\) mm on page 2; one wall for each tag on every page, the tag grid part draws for it$/)
  }, 180_000)

  it('passes the same set with both plans drawn from the plan with the work in it', async () => {
    const dir = project({ 'plan.json': bedroomRenovation() })
    const proposed = await part(dir, 'plan.json', 'proposed')
    await compose(dir, {
      '01-existing.svg': a3(`<g transform="translate(20 20)">${proposed.svg}</g>`, 'A-101', 'Existing plan'),
      '02-proposed.svg': a3(`<g transform="translate(20 20)">${proposed.svg}</g>`, 'A-102', 'Proposed plan'),
    })
    expect(await checked(dir, 'plan.json')).toEqual([])
  }, 180_000)
})

describe('pages/tag-stem-clash (SHT-91)', () => {
  it('passes the flat\'s part beside its schedule, and warns once for the tags written on the page in the windows\' letters', async () => {
    const dir = project({ 'plan.json': flat() })
    const ground = await part(dir, 'plan.json', 'ground')
    const schedule = table(250, 40, [['Mark', 'Type'], ['D1', 'Door'], ['D2', 'Door'], ['D3', 'Door'], ['D4', 'Door'], ['W1', 'Window'], ['W2', 'Window']])
    await compose(dir, { '01-ground.svg': a3(`<g transform="translate(20 20)">${ground.svg}</g>${schedule}`, 'A-101', 'Ground floor plan') })
    expect(await checked(dir, 'plan.json')).toEqual([])
    // The same page with three tags of its own in the part's box, in the old letters.
    const [a, , , d, e, f] = ground.anchors.transform as [number, number, number, number, number, number]
    const at = (x: number, y: number): [number, number] => [20 + a * x + e, 20 + d * y + f]
    const own = [['W01', 1, 7], ['W03a', 4.6, 0.8], ['W04', 8.5, 4.6]].map(([words, x, y]) => text(...at(x as number, y as number), 2.5, words as string)).join('')
    await compose(dir, { '01-ground.svg': a3(`<g transform="translate(20 20)">${ground.svg}</g>${own}${schedule}`, 'A-101', 'Ground floor plan') })
    const found = await checked(dir, 'plan.json')
    expect(found.map((f) => f.code)).toEqual(['pages/tag-stem-clash'])
    expect(found[0]!.line).toMatch(/^warn pages\/tag-stem-clash Page 1 \(A-101\) "01-ground\.svg": the wall tag "W01" at \([\d.]+, [\d.]+\) mm, in "plan:ground", begins with "W", the letters of the mark "W1" in a table, and 2 more wall tags of the page do the same; wall tags in letters no door, window, opening or type mark begins with$/)
  }, 180_000)
})
