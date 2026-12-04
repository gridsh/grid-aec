import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

/** CMD-108: floor (or floors) goes with every describe length, grid_check and grid_areas. */

const house = resolve(__dirname, '../../../fixtures/two-floor-house.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function context() {
  const dir = mkdtempSync(join(tmpdir(), 'grid-describe-floors-'))
  made.push(dir)
  writeFileSync(join(dir, 'plan.json'), readFileSync(house))
  return { project: openProject(dir, dir) }
}

const tool = (name: string) => GRID_TOOLS.find((t) => t.name === name)!
const call = async (name: string, raw: Record<string, unknown>) => {
  const t = tool(name)
  return t.run(readArgs(t, { plan: 'plan.json', ...raw }), context())
}

describe('describe on some floors', () => {
  it.each(['line', 'rooms', 'walls'])('takes floor with length=%s and says which floors it describes', async (length) => {
    const whole = await call('grid_describe', { length })
    const one = await call('grid_describe', { length, floor: 'first' })
    expect(one.text).toContain('Floors described: first, of the plan\'s 2.')
    expect(whole.text).not.toContain('Floors described')
    expect(one.text).not.toBe(whole.text)
  })

  it('leaves the rooms of the other floor out, and counts only what is described', async () => {
    const whole = await call('grid_describe', { length: 'rooms', for: 'agent' })
    const ground = await call('grid_describe', { length: 'rooms', for: 'agent', floor: 'ground' })
    const first = await call('grid_describe', { length: 'rooms', for: 'agent', floor: 'first' })
    const roomLines = (text: string) => text.split('\n').filter((l) => /^\s*\S+ .*\d/.test(l)).length
    expect(roomLines(ground.text)).toBeLessThan(roomLines(whole.text))
    expect(roomLines(first.text)).toBeLessThan(roomLines(whole.text))
    expect(ground.text).toContain('PLAN 1 floor')
    expect(whole.text).toContain('PLAN 2 floors')
  })

  it('takes a list of floors, in the plan\'s order, and refuses floor with floors', async () => {
    const both = await call('grid_describe', { length: 'rooms', floors: ['first', 'ground'] })
    expect(both.text).toContain('Floors described: ground and first, of the plan\'s 2.')
    await expect(call('grid_describe', { length: 'rooms', floor: 'first', floors: ['ground'] })).rejects.toThrow('floor or floors')
  })

  it('still refuses pictures with a length of words, and floors with as=rooms', async () => {
    await expect(call('grid_describe', { length: 'rooms', pictures: true })).rejects.toThrow('pictures goes with length=walk only')
    await expect(call('grid_describe', { as: 'rooms', floors: ['ground'] })).rejects.toThrow('as=rooms')
  })
})

describe('check and areas on some floors', () => {
  it('grid_check takes one floor', async () => {
    const one = await call('grid_check', { floor: 'first' })
    expect(one.text).toContain('first')
  })

  it('grid_areas takes floor and a list of floors', async () => {
    const whole = await call('grid_areas', {})
    const one = await call('grid_areas', { floor: 'first' })
    const list = await call('grid_areas', { floors: ['first'] })
    const both = await call('grid_areas', { floors: ['ground', 'first'] })
    const nets = (r: Awaited<ReturnType<typeof call>>) => (r.data['floors'] as { floor: string }[]).map((f) => f.floor)
    expect(nets(one)).toEqual(['first'])
    expect(nets(list)).toEqual(['first'])
    expect(nets(both)).toEqual(nets(whole))
  })
})
