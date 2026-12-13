import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry/tolerances'
import { labPlanText } from '@ongrid/floorplan/test-support/lab'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { constructionOf } from '../construction'
import { ciSetInMemory } from '../read'
import { runCi } from '../run'

/**
 * FIX-10: Grid's own sets pass Grid's own least text on the title block. The block's field
 * labels are the smallest text it prints; on the sample house, the townhouse and the odd house
 * none is under `sheetTextLeast`, and `grid ci` finds no `sheet/text-small` on them.
 */
const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

const LABELS = ['PROJECT', 'TITLE', 'SCALE', 'DATE', 'REVISION', 'STATUS', 'DRAWN BY', 'CHECKED BY', 'SHEET', 'CLIENT', 'ARCHITECT']

const plans: readonly (readonly [string, () => string])[] = [
  ['the sample house', () => readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')],
  ['the townhouse', () => labPlanText('A/scenarios/townhouse.json')],
  ['the odd house', () => labPlanText('F/scenarios/odd-house.json')],
]

describe('the title block of Grid\'s own sets', () => {
  for (const [name, text] of plans) {
    it(`prints no label under ${limit('sheetTextLeast')} mm and raises no sheet/text-small on ${name}`, async () => {
      const dir = mkdtempSync(join(tmpdir(), 'grid-ci-block-'))
      made.push(dir)
      writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
      writeFileSync(join(dir, 'plan.json'), text())
      const project = openProject(dir, dir, 'project')
      const set = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
      if ('problem' in set) throw new Error(set.problem)
      const labels = set.sheets.flatMap((sheet) => sheet.printed.texts.filter((t) => LABELS.includes(t.text)))
      expect(labels.length).toBeGreaterThan(set.sheets.length)
      expect(labels.filter((t) => t.height < limit('sheetTextLeast') - 0.005).map((t) => t.text)).toEqual([])
      const result = runCi({ ...ciSetInMemory(set.plan), construction: set })
      expect(result.findings.filter((f) => f.code === 'sheet/text-small' && LABELS.some((l) => f.line.includes(`"${l}"`))).map((f) => f.line)).toEqual([])
    }, 240_000)
  }
})
