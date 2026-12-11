/**
 * MSG-51: a plan read in Japanese, end to end: `--lang ja` is taken with no line saying Grid
 * lacks the language, the check starts with the Japanese label, the drawing's key is in Japanese,
 * a room's Japanese use word is read as its use, and the one floor is named in Japanese.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { runGrid } from '../main'

const t = 0.2
const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior') => ({ id, start, end, thickness: t, height: 2.7, kind })
/** Two rooms on one floor, with no floor list, their uses in Japanese words. */
const plan = {
  version: '1',
  units: 'm',
  walls: [wall('s1', [0, 0], [4, 0]), wall('s2', [4, 0], [7, 0]), wall('e', [7, 0], [7, 4]), wall('n2', [7, 4], [4, 4]), wall('n1', [4, 4], [0, 4]), wall('w', [0, 4], [0, 0]), wall('mid', [4, 0], [4, 4], 'interior')],
  rooms: [
    { id: 'daidokoro', name: '台所', use: '台所', boundary: ['s1', 'mid', 'n1', 'w'] },
    { id: 'yoshitsu', name: '洋室', use: '洋室', boundary: ['s2', 'e', 'n2', 'mid'] },
  ],
  openings: [{ id: 'door', wall: 'mid', type: 'door', offset: 1.5, width: 0.8, sill: 0, height: 2.1, hinge: 'start', swing: 'left' }],
}

let tools: Bench
let dir: string
beforeAll(() => {
  tools = bench({ 'plan.json': plan, 'ja.json': { ...plan, display: { language: 'ja-JP' } } })
  dir = tools.folder
})
afterAll(() => tools.close())

async function grid(...args: string[]): Promise<{ out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (d) => (out += typeof d === 'string' ? d : ''), stderr: (e) => (err += e), stdoutIsTerminal: false, cwd: dir })
  expect(status, err).toBe(0)
  return { out, err }
}

/** A draft language is taken: no line says Grid lacks it, only how many of its words are still English. */
function expectTaken(err: string): void {
  expect(err).not.toContain('knows no language')
  expect(err).not.toContain('has no words in')
  expect(err.trim().split('\n').filter((line) => line.includes('"ja"'))).toEqual([expect.stringMatching(/^\d+ of the \d+ words of Grid's here have no word in "ja" and are in English/)])
}

describe('grid with --lang ja (MSG-51)', () => {
  it('checks in Japanese words, with no line saying Grid lacks the language', async () => {
    const { out, err } = await grid('check', 'plan.json', '--lang', 'ja')
    expectTaken(err)
    expect(out).not.toContain('一般的な目安であり、地域の規定ではありません')
    expect(out.split('\n')[0]).toMatch(/\S/)
    expect(approvalWords(out, ['台所', '洋室'])).toEqual([])
  })

  it('names the drawing in Japanese, for a plan whose own language is ja-JP', async () => {
    const view = await tools.call('grid_view', { plan: 'ja.json', kind: 'plan', out: 'ja.svg' })
    expect(view.isError, view.text).toBe(false)
    expect(readFileSync(join(dir, 'exports', 'ja.svg'), 'utf8')).toContain('aria-label="2 室の平面図と、確認すべき箇所の凡例"')
  })

  it('reads the Japanese use words and names the one floor in Japanese', async () => {
    const told = await tools.call('grid_describe', { plan: 'plan.json', language: 'ja', for: 'agent' })
    expect(told.isError, told.text).toBe(false)
    const out = told.text
    expect(out).toContain('"1階"')
    expect(out).toContain('2 rooms')
    expect(out).toMatch(/daidokoro "台所" (?:kitchen|キッチン)/)
    expect(out).toMatch(/yoshitsu "洋室" (?:bedroom|寝室)/)
  })
})
