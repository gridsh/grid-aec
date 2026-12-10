/**
 * MSG-51: a plan read in Japanese, end to end: `--lang ja` is taken with no line saying Grid
 * lacks the language, the check starts with the Japanese label, the drawing's key is in Japanese,
 * a room's Japanese use word is read as its use, and the one floor is named in Japanese.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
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

let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-ja-'))
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  writeFileSync(join(dir, 'ja.json'), JSON.stringify({ ...plan, display: { language: 'ja-JP' } }))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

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
    const { out, err } = await grid('draw', 'ja.json')
    expectTaken(err)
    expect(out).toContain('aria-label="2 室の平面図と、確認すべき箇所の凡例"')
  })

  it('reads the Japanese use words and names the one floor in Japanese', async () => {
    const { out } = await grid('describe', 'plan.json', '--lang', 'ja', '--for', 'agent')
    expect(out).toContain('"1階"')
    expect(out).toContain('2 rooms')
    expect(out).toMatch(/daidokoro "台所" (?:kitchen|キッチン)/)
    expect(out).toMatch(/yoshitsu "洋室" (?:bedroom|寝室)/)
  })
})
