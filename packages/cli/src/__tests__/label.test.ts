/**
 * QAR-10, then COD-9: the wording test. The release step runs this file as a gate of its own
 * (`scripts/release/gates.mjs`), so a release stops by name when an answer carries a fixed label
 * again or a line reads as approval. Every way Grid reports on a plan is here: the result record,
 * the rules report, `grid check` as a person runs it, the `grid_check` tool, and the text the
 * package and the plugin carry. The tools' own answers, in every language, are in
 * `mcp/__tests__/tools.test.ts`. The checks on single wordings stay with their own code; this
 * file holds the promise across all of them.
 */
import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkLocalRules, inspectPlan } from '@ongrid/rules'
import { FloorPlanSchema } from '@ongrid/floorplan/types/floorplan'
import { packageReadme, pluginFiles } from '../distribution/listing'
import { openProject } from '../fs/projectFiles'
import { GRID_TOOLS } from '../mcp/serveTools'
import { drawPlan } from '../draw/drawPlan'
import { readLabelMetadata } from '../draw/stamp'
import { INSTRUCTIONS } from '../mcp/protocol'
import { NO_VERDICT } from '../guide/paragraphs'

/** The words that would say a plan meets a code or has been passed by someone. */
const APPROVAL = /\b(complies|comply|compliant|compliance|approved|approves|passes|passed|certified|meets the code|meets the rules)\b/i

/** The fixed label every answer once carried, in each language Grid ships: no answer holds one now. */
const OLD_LABELS = [
  'General guidance, not your local rules',
  'Orientación general, no sus normas locales',
  'Orientation générale, pas vos règles locales',
  'Allgemeine Orientierung, nicht Ihre örtlichen Vorschriften',
  '一般的な目安であり、地域の規定ではありません',
  '一般性指引，并非您当地的规定',
]
const noLabel = (text: string, where: string): void => {
  for (const label of OLD_LABELS) expect(text, `${where}: ${label}`).not.toContain(label)
  expect(text, where).not.toMatch(/General guidance/i)
}

const cli = resolve(__dirname, '../..')
const bundle = join(cli, 'dist', 'grid.mjs')
const fixtures = resolve(cli, '../floorplan/fixtures')
const plans = readdirSync(fixtures).filter((name) => name.endsWith('.json')).sort()

let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-label-'))
  for (const name of plans) writeFileSync(join(dir, name), readFileSync(join(fixtures, name)))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function read(name: string): unknown {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as unknown
}

describe.each(plans)('the result record for %s', (name) => {
  it.each([undefined, 'ES', 'US'])('carries no label, and no line reads as approval (country %s)', (country) => {
    const raw = read(name) as Record<string, unknown>
    const result = inspectPlan(country === undefined ? raw : { ...raw, site: { ...((raw['site'] as object | undefined) ?? {}), country } })
    expect(result).not.toHaveProperty('label')
    noLabel(JSON.stringify(result), name)
    for (const line of result.lines) {
      for (const text of [line.message, line.found, line.needed, line.fix]) expect(text, `${line.code}: ${text}`).not.toMatch(APPROVAL)
    }
  })

  it('the rules report carries no label', () => {
    const plan = FloorPlanSchema.parse(read(name))
    expect(checkLocalRules(plan)).not.toHaveProperty('label')
  })
})

it('a refused plan carries no label either', () => {
  for (const raw of ['not json', '[]', { walls: 'none' }]) {
    const result = inspectPlan(raw)
    expect(result.read).toBe(false)
    expect(result).not.toHaveProperty('label')
  }
})

describe('grid check, as a person runs it', () => {
  beforeAll(() => {
    if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
  })

  it.each(plans)('prints no label for %s, nor in its JSON', (name) => {
    const text = spawnSync(process.execPath, [bundle, 'check', name], { cwd: dir, encoding: 'utf8' })
    noLabel(text.stdout, name)
    expect(text.stdout).not.toMatch(APPROVAL)
    const json = spawnSync(process.execPath, [bundle, 'check', name, '--json'], { cwd: dir, encoding: 'utf8' })
    noLabel(json.stdout, `${name} --json`)
    const parsed = JSON.parse(json.stdout) as Record<string, unknown>
    expect(parsed).not.toHaveProperty('label')
    expect(parsed['result']).not.toHaveProperty('label')
  })
})

it('grid_check carries no label, in its text or its data', async () => {
  const tool = GRID_TOOLS.find((t) => t.name === 'grid_check')
  expect(tool).toBeDefined()
  const project = openProject(dir, dir)
  for (const name of plans) {
    const answer = await tool!.run({ plan: name }, { project })
    noLabel(answer.text, name)
    noLabel(JSON.stringify(answer.data), name)
    expect(answer.data).not.toHaveProperty('label')
    expect(answer.text).not.toMatch(APPROVAL)
  }
})

describe('no drawing carries a label (SHT-66)', () => {
  it.each(plans)('grid draw writes none in the SVG of %s', (name) => {
    const svg = spawnSync(process.execPath, [bundle, 'draw', name], { cwd: dir, encoding: 'utf8' })
    expect(svg.stdout, svg.stderr).toMatch(/<\/svg>\n$/)
    expect(svg.stdout).not.toContain('guidance-label')
    noLabel(svg.stdout, name)
    expect(svg.stdout).not.toMatch(APPROVAL)
  })

  it('the PNG carries no label: no caption band under it and none in its metadata', async () => {
    const plan = FloorPlanSchema.parse(read(plans[0]!))
    expect(readLabelMetadata(await drawPlan(plan, { format: 'png', width: 600 }))).toBeNull()
  })
})

it('every agent is told never to give a verdict, and not to keep a label (COD-9)', () => {
  for (const text of [INSTRUCTIONS, pluginFiles('0.0.0')['skills/grid/SKILL.md']!]) {
    expect(text).toContain(NO_VERDICT)
    noLabel(text, 'the instructions')
  }
  expect(NO_VERDICT).toContain('never give a verdict on the plan')
})

it('the package README and every plugin skill carry no label', () => {
  noLabel(packageReadme(), 'README')
  for (const [file, text] of Object.entries(pluginFiles('0.0.0'))) noLabel(text, file)
})
