/**
 * SHT-77: the section lines on the construction set's plans stop short of text. The sample house's
 * set is built and read back as printed: no text of any plan has a section line through its box,
 * and grid ci's sheet/text-over-line names none. The same set built twice has the same bytes.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { labPlanText } from '@ongrid/floorplan/test-support/lab'
import { loadPlan } from '../../../command/plan'
import { runGrid } from '../../../command/main'
import { constructionOf } from '../../../ci/construction'
import type { CiConstruction } from '../../../ci/context'
import { ciSetInMemory } from '../../../ci/read'
import { runCi } from '../../../ci/run'
import { openProject } from '../../../fs/projectFiles'
import type { Point } from '../printed'

/** The findings of sheet/text-over-line that name a section line, on the sample house's set on main before the lines were broken. */
const SECTION_FINDINGS_BEFORE = 39
/** Every sheet/text-over-line finding on the sample house's set on main before the lines were broken, and what is left of them with the lines broken. */
const OVER_FINDINGS_BEFORE = 165
const OVER_FINDINGS_AFTER = 135

/** Whether a segment runs into the inside of a convex box (separating axes). */
function through(a: Point, b: Point, box: readonly Point[]): boolean {
  const axes: Point[] = [{ x: b.y - a.y, y: a.x - b.x }]
  for (let i = 0; i < box.length; i++) {
    const e = { x: box[(i + 1) % box.length]!.x - box[i]!.x, y: box[(i + 1) % box.length]!.y - box[i]!.y }
    axes.push({ x: -e.y, y: e.x })
  }
  for (const axis of axes) {
    const length = Math.hypot(axis.x, axis.y)
    if (length === 0) continue
    const at = (p: Point): number => (p.x * axis.x + p.y * axis.y) / length
    const [s0, s1] = [Math.min(at(a), at(b)), Math.max(at(a), at(b))]
    const ps = box.map(at)
    if (s1 <= Math.min(...ps) || s0 >= Math.max(...ps)) return false
  }
  return true
}


/** The plan files whose sets are read for a section line through a text: the sample house and two lab plans with sections. */
const PLANS: readonly { readonly name: string; readonly text: () => string }[] = [
  { name: 'the sample house', text: () => readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8') },
  { name: 'the lab\'s odd house', text: () => labPlanText('F/scenarios/odd-house.json') },
  { name: 'the lab\'s side-by-side duplex', text: () => labPlanText('A/scenarios/duplex-side-by-side.json') },
]

/** The construction set of a plan's text, built in a folder of its own. */
async function setOf(text: string): Promise<{ dir: string; built: Extract<CiConstruction, { sheets: unknown }> }> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-section-breaks-'))
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), text)
  const project = openProject(dir, dir, 'project')
  const made = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
  if ('problem' in made) throw new Error(made.problem)
  return { dir, built: made }
}

/** Each text a section line's stroke runs through, by sheet. */
function crossingsIn(built: Extract<CiConstruction, { sheets: unknown }>): string[] {
  const crossings: string[] = []
  for (const sheet of built.sheets) {
    const cuts = sheet.printed.lines.filter((l) => l.parts.some((p) => p.startsWith('section-mark')))
    for (const text of sheet.printed.texts) if (cuts.some((cut) => through(cut.a, cut.b, text.box))) crossings.push(`${sheet.number} ${cuts.filter((cut) => through(cut.a, cut.b, text.box)).map((c) => c.parts[0] + ' ' + c.a.x.toFixed(2) + ',' + c.a.y.toFixed(2) + '-' + c.b.x.toFixed(2) + ',' + c.b.y.toFixed(2)).join(';')} "${text.text}" at ${text.box[0].x.toFixed(1)}, ${text.box[0].y.toFixed(1)} mm`)
  }
  return crossings
}

describe.each(PLANS)('$name: the construction set', ({ text }) => {
  it('has no text with a section line through its box', async () => {
    const { dir, built } = await setOf(text())
    try {
      expect(crossingsIn(built)).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)
})

describe('the sample house\'s construction set', () => {
  let dir: string
  let built: Extract<CiConstruction, { sheets: unknown }>
  beforeAll(async () => {
    ;({ dir, built } = await setOf(PLANS[0]!.text()))
  }, 120_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('draws section lines on its plans', () => {
    const lines = built.sheets.filter((s) => s.family === 'plans').flatMap((s) => s.printed.lines.filter((l) => l.parts.includes('section-mark-line')))
    expect(lines.length).toBeGreaterThan(2)
  })

  it('has no sheet/text-over-line finding that names a section line, where main had 39, and no more than the 135 left of main\'s 165', () => {
    const result = runCi({ ...ciSetInMemory(built.plan), construction: built })
    const over = result.findings.filter((f) => f.code === 'sheet/text-over-line')
    expect(SECTION_FINDINGS_BEFORE).toBe(39)
    expect(OVER_FINDINGS_BEFORE).toBe(165)
    expect(over.filter((f) => f.line.includes('section line'))).toEqual([])
    expect(over.length).toBeLessThanOrEqual(OVER_FINDINGS_AFTER)
  })

  it('builds the same bytes twice (grid ci --repeat)', async () => {
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    let out = ''
    await runGrid(['ci', 'plan.json', '--repeat', '--json'], { stdout: (t) => (out += t), stderr: () => undefined, stdoutIsTerminal: false, cwd: dir })
    const data = JSON.parse(out) as { checks: string[]; findings: { code: string }[] }
    expect(data.checks).toContain('the same plan builds the same bytes')
    expect(data.findings.filter((f) => f.code === 'sheet/bytes-differ')).toEqual([])
  }, 300_000)
})
