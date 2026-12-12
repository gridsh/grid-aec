/**
 * CMD-145, CMD-154: the script the guide for agents opens with runs as written. The test copies it out of
 * `docs/agent-guide.md`, points its one import at the built library, runs it in an empty folder
 * and holds what it wrote: the plan, the set's words, the set's PDF, and a `grid ci` that passes.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkPlan, planAreas } from '../../api'
import { readPdf } from '../../sheet/__tests__/readPdf'

const cli = resolve(__dirname, '../../..')
const library = join(cli, 'dist', 'index.mjs')
const guide = readFileSync(resolve(cli, '../../docs/agent-guide.md'), 'utf8')

const made: string[] = []
beforeAll(() => {
  if (!existsSync(library)) throw new Error('dist/index.mjs is missing: run npm run build first (npm test does it)')
})
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

describe('the script the guide for agents opens with', () => {
  it('is the guide\'s first block of JavaScript, and its only import of Grid is grid-aec', () => {
    const scripts = [...guide.matchAll(/```js\n([\s\S]*?)\n```/g)]
    // SHT-85: the second is the script of "Your own set" (ownSet.e2e.test.ts).
    expect(scripts).toHaveLength(2)
    expect((scripts[0]![1]!.match(/from 'grid-aec'/g) ?? []).length).toBe(1)
    expect(scripts[0]![1]!.split('\n').length).toBeLessThanOrEqual(45)
  })

  it('runs as written: it leaves plan.json, plan.sheet.json and the set\'s PDF, prints a passing check, and the cover holds its idea', () => {
    const script = /```js\n([\s\S]*?)\n```/.exec(guide)![1]!.replace("'grid-aec'", `'${pathToFileURL(library).href}'`)
    const folder = mkdtempSync(join(tmpdir(), 'grid-guide-script-'))
    made.push(folder)
    writeFileSync(join(folder, 'plan.mjs'), script)
    const run = spawnSync(process.execPath, ['plan.mjs'], { cwd: folder, encoding: 'utf8', timeout: 120_000 })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('ci: pass')

    const plan = JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8')) as { rooms: { id: string }[]; openings: { id: string }[]; site: { things: { id: string }[] } }
    expect(plan.rooms.map((room) => room.id)).toEqual(['living', 'kitchen'])
    expect(plan.openings).toHaveLength(4)
    expect(plan.site.things.map((thing) => thing.id)).toEqual(['approach', 'lake'])
    const areas = planAreas(plan)
    if (!areas.ok) throw new Error(areas.error.message)
    expect(areas.areas.net).toBeCloseTo(22.75, 9)
    // The site's path and lake are drawn only: the one line is that note, no problem.
    const found = checkPlan(plan)
    expect(found.problems).toBe(0)
    expect(found.lines.map((line) => line.code)).toEqual(['plan/site-things-drawn-only'])

    const words = JSON.parse(readFileSync(join(folder, 'plan.sheet.json'), 'utf8')) as { idea: string[]; assumed: string[]; sheets: { list: string[] } }
    expect(words.sheets.list).toEqual(['cover', 'site', 'plans'])
    expect(words.assumed[0]).toBe('Indicative site, to be replaced by a survey.')

    const pdf = readFileSync(join(folder, 'exports', 'plan-construction.pdf'))
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const cover = readPdf(pdf, 0).texts.map((text) => text.text).join(' ').replace(/\s+/g, ' ')
    expect(cover).toContain(words.idea[0]!.split(' ').slice(0, 6).join(' '))

    const ci = spawnSync(process.execPath, [join(cli, 'dist', 'grid.mjs'), 'ci', 'plan.json'], { cwd: folder, encoding: 'utf8', timeout: 120_000 })
    expect(ci.status).toBe(0)
  }, 240_000)
})
