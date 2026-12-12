/**
 * CMD-154: the guide, the guide resource and the tool server's instructions hand the pen to the
 * model: it designs and composes, Grid draws, checks and records. None of them steers it to a
 * layout generator.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INSTRUCTIONS, INSTRUCTIONS_SHOWN } from '../../mcp/protocol'
import { agentGuide } from '../guide'
import { COMPOSE_AND_PRINT } from '../paragraphs'
import { GUIDE_URI } from '../guide'
import { guideResources } from '../resources'

const served = async (): Promise<string> => (await guideResources().find((resource) => resource.definition.uri === GUIDE_URI)!.read() as { text: string }).text
const page = readFileSync(resolve(__dirname, '../../../../../docs/agent-guide.md'), 'utf8')

describe('the guide hands the model the pen', () => {
  it('names grid_sheet, grid ci and the set\'s words, and the page is the one the resource serves', async () => {
    for (const word of ['grid_sheet', 'grid ci', '`idea`', '`assumed`', '`toDecide`', '`notes`', '`sheets.list`', '<plan>.sheet.json', 'viewport', 'Indicative site, to be replaced by a survey']) expect(page).toContain(word)
    expect(page).toBe(agentGuide())
    expect(await served()).toBe(page)
  })

  it('gives the order of work: brief, design, rooms, sheet list, parts, look, compose, ci composed, retell, then the quick set', () => {
    const order = page.slice(page.indexOf('## The order of work'), page.indexOf('## Start here: one script'))
    // SHT-85: the set in your own layout is the way; Grid's own set, with its words and viewports, the quick one.
    const steps = ['grid_write_brief', 'Design it yourself', 'Write the rooms text', 'List the sheets', '`grid_part`', 'Render each page', '`grid_compose`', '`grid ci --composed`', 'Retell', 'sheet.json', 'viewports', '`grid_sheet`', '`grid ci`']
    let at = 0
    for (const step of steps) {
      const found = order.indexOf(step, at)
      expect(found, step).toBeGreaterThanOrEqual(at)
      at = found
    }
  })

  it('the server\'s instructions carry the same in short, inside what a host shows, and name grid_sheet and grid_ci', () => {
    expect(INSTRUCTIONS).toContain(COMPOSE_AND_PRINT)
    expect(INSTRUCTIONS.slice(0, INSTRUCTIONS_SHOWN)).toContain(COMPOSE_AND_PRINT)
    expect(COMPOSE_AND_PRINT).toContain('grid_ci')
    // SHT-85: grid_sheet once, as the quick set; the set in your own layout from grid_part, grid_compose and grid_ci composed=.
    expect(COMPOSE_AND_PRINT.match(/grid_sheet/g)).toHaveLength(1)
    for (const word of ['grid_part', 'grid_compose', 'composed', 'grid_schedule', 'grid_areas', 'picks no layout for you']) expect(INSTRUCTIONS.slice(0, INSTRUCTIONS_SHOWN), word).toContain(word)
    expect(COMPOSE_AND_PRINT.indexOf('Settle the design in the plan')).toBeLessThan(COMPOSE_AND_PRINT.indexOf('grid_part'))
    expect(COMPOSE_AND_PRINT.indexOf('grid_compose')).toBeLessThan(COMPOSE_AND_PRINT.indexOf('grid_ci composed='))
  })

  it('no sentence of the guide, the resource or the instructions steers to a layout generator', async () => {
    for (const text of [page, await served(), INSTRUCTIONS]) {
      for (const word of ['layout=tidy', 'options', 'arrangements', 'grid_start_homes']) expect(text, word).not.toContain(word)
    }
  })
})
