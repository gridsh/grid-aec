/**
 * CMD-145: the script the guide for agents opens with runs as written. The test copies it out of
 * `docs/agent-guide.md`, points its one import at the built library, runs it in an empty folder
 * and holds what it wrote to figures worked out by hand.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkPlan, planAreas } from '../../api'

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
  it('is the guide\'s one block of JavaScript, and its only import of Grid is grid-aec', () => {
    const scripts = [...guide.matchAll(/```js\n([\s\S]*?)\n```/g)]
    expect(scripts).toHaveLength(1)
    expect((scripts[0]![1]!.match(/from 'grid-aec'/g) ?? []).length).toBe(1)
    expect(scripts[0]![1]!.split('\n').length).toBeLessThanOrEqual(26)
  })

  it('runs as written: it writes a plan whose rooms add up to 4.0 x 3.5 + 2.5 x 3.5 = 22.75 m2 and whose check has 0 problems', () => {
    const script = /```js\n([\s\S]*?)\n```/.exec(guide)![1]!.replace("'grid-aec'", `'${pathToFileURL(library).href}'`)
    const folder = mkdtempSync(join(tmpdir(), 'grid-guide-script-'))
    made.push(folder)
    writeFileSync(join(folder, 'plan.mjs'), script)
    const run = spawnSync(process.execPath, ['plan.mjs'], { cwd: folder, encoding: 'utf8', timeout: 60_000 })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    expect(run.stdout).toBe('General guidance, not your local rules\n0 to look at; 22.75 m2 net\n')

    const plan = JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8')) as { rooms: { id: string }[]; openings: { id: string }[] }
    expect(plan.rooms.map((room) => room.id)).toEqual(['living', 'kitchen'])
    expect(plan.openings).toHaveLength(4)
    const areas = planAreas(plan)
    if (!areas.ok) throw new Error(areas.error.message)
    expect(areas.areas.floors[0]!.rooms.map((room) => room.net)).toEqual([14, 8.75])
    expect(areas.areas.net).toBeCloseTo(22.75, 9)
    expect(checkPlan(plan).count).toBe(0)
    expect(readFileSync(join(folder, 'plan.svg'), 'utf8').startsWith('<svg')).toBe(true)
  }, 90_000)
})
