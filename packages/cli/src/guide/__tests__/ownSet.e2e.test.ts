/**
 * SHT-85: the script of the guide's "Your own set" runs as written. The test copies it and its two
 * commands out of `docs/agent-guide.md`, points its import at the built library, runs it on the
 * sample house in an empty folder, composes the page and checks the set against the plan: one A3
 * page, its parts file beside the PDF, and no `pages/*` finding. By picture, the drawings' ink
 * fills at least half of the page's drawing area (the page less the strip and a 10 mm margin).
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCanvas } from '../../draw/canvas'
import { drawComposedPage, readComposedPages } from '../../sheet/compose/composeSet'
import { WHOLE_SET_CODES } from '../../ci/checks/pagesWhole'

const cli = resolve(__dirname, '../../..')
const library = join(cli, 'dist', 'index.mjs')
const command = join(cli, 'dist', 'grid.mjs')
const repo = resolve(cli, '../..')
const guide = readFileSync(join(repo, 'docs', 'agent-guide.md'), 'utf8')
const section = guide.slice(guide.indexOf('## Your own set'))

const made: string[] = []
beforeAll(() => {
  if (!existsSync(library)) throw new Error('dist/index.mjs is missing: run npm run build first (npm test does it)')
})
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/** The drawing area of the A3 page the script lays out, in mm: inside a 10 mm margin, left of the 50 mm strip. */
const AREA = { left: 10, top: 10, right: 350, bottom: 287 }
const PX_PER_MM = 4

describe('the guide\'s own set (SHT-85)', () => {
  let folder = ''

  it('runs on the sample house as written: one A3 page composed into a PDF with its parts file, and grid ci --composed finds nothing on its pages', () => {
    const script = /```js\n([\s\S]*?)\n```/.exec(section)![1]!.replace("'grid-aec'", `'${pathToFileURL(library).href}'`)
    const commands = /```sh\n([\s\S]*?)\n```/.exec(section)![1]!.split('\n')
    expect(commands).toHaveLength(2)
    folder = mkdtempSync(join(tmpdir(), 'grid-own-set-'))
    made.push(folder)
    copyFileSync(join(repo, 'docs', 'samples', 'house.json'), join(folder, 'house.json'))
    writeFileSync(join(folder, 'sheet.mjs'), script)
    const run = spawnSync(process.execPath, ['sheet.mjs'], { cwd: folder, encoding: 'utf8', timeout: 120_000 })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    const page = readFileSync(join(folder, 'sheets', '01-plans.svg'), 'utf8')
    expect(page.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297">')).toBe(true)

    // The check is run as the guide gives it, with --json to read every finding.
    const [compose, ci] = commands.map((line, i) => {
      const [first, ...rest] = line.split(' ')
      expect(first).toBe('grid')
      return spawnSync(process.execPath, [command, ...rest, ...(i === 1 ? ['--json'] : [])], { cwd: folder, encoding: 'utf8', timeout: 180_000 })
    })
    expect(compose!.stderr).toBe('')
    expect(compose!.status).toBe(0)
    const pdf = readFileSync(join(folder, 'exports', 'set.pdf'))
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length).toBe(1)

    const parts = JSON.parse(readFileSync(join(folder, 'exports', 'set.parts.json'), 'utf8')) as {
      pdf: string
      pages: { width: number; height: number; parts: { part: string; scale: number; placedScale: number }[] }[]
    }
    expect(parts.pdf).toBe('set.pdf')
    expect(parts.pages).toHaveLength(1)
    expect([parts.pages[0]!.width, parts.pages[0]!.height]).toEqual([420, 297])
    // Each part prints at the scale it was drawn at: it is placed at its own size in millimetres.
    expect(parts.pages[0]!.parts.map((part) => [part.part, part.scale, part.placedScale])).toEqual([
      ['plan:ground', 50, 50],
      ['plan:first', 50, 50],
      ['elevation:south', 100, 100],
    ])

    expect(ci!.stderr).toBe('')
    const checked = JSON.parse(ci!.stdout) as { composed: { pdf: string; pages: { number: string | null }[] }; checks: string[]; findings: { code: string }[] }
    expect(checked.composed.pdf).toBe('exports/set.pdf')
    expect(checked.composed.pages.map((one) => one.number)).toEqual(['A-101'])
    expect(checked.checks.filter((check) => check.startsWith('the composed set')).length).toBeGreaterThanOrEqual(5)
    // The guide's page is one page of a set, not a whole set: what the set leaves out is told apart from what the page gets wrong.
    expect(checked.findings.filter((finding) => finding.code.startsWith('pages/') && !WHOLE_SET_CODES.has(finding.code))).toEqual([])
  }, 400_000)

  it('by picture: the drawings fill at least half of the drawing area, the box of their ink against 340 x 277 mm', async () => {
    expect(folder).not.toBe('')
    const svg = readFileSync(join(folder, 'sheets', '01-plans.svg'), 'utf8')
    const canvas = await loadCanvas()
    const [page] = await readComposedPages([{ name: '01-plans.svg', svg }])
    const w = 420 * PX_PER_MM
    const h = 297 * PX_PER_MM
    const picture = canvas.createCanvas(w, h)
    const ctx = picture.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.scale(PX_PER_MM, PX_PER_MM)
    drawComposedPage(ctx, canvas, page!)
    const data = ctx.getImageData(0, 0, w, h).data
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    for (let y = AREA.top * PX_PER_MM; y < AREA.bottom * PX_PER_MM; y++) {
      for (let x = AREA.left * PX_PER_MM; x < AREA.right * PX_PER_MM; x++) {
        const i = (y * w + x) * 4
        if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < 128) {
          left = Math.min(left, x)
          right = Math.max(right, x + 1)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y + 1)
        }
      }
    }
    const area = (AREA.right - AREA.left) * (AREA.bottom - AREA.top) * PX_PER_MM * PX_PER_MM
    const fill = ((right - left) * (bottom - top)) / area
    const pictures = process.env['GRID_COMPOSE_PICTURES']
    if (pictures !== undefined && pictures !== '') {
      mkdirSync(pictures, { recursive: true })
      writeFileSync(join(pictures, 'SHT-85.own-set.png'), await picture.encode('png'))
      writeFileSync(join(pictures, 'SHT-85.own-set.txt'), `ink box ${((right - left) / PX_PER_MM).toFixed(1)} x ${((bottom - top) / PX_PER_MM).toFixed(1)} mm of 340 x 277 mm: ${(fill * 100).toFixed(1)} %\n`)
    }
    expect(fill).toBeGreaterThanOrEqual(0.5)
  }, 120_000)
})
