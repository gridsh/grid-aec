/**
 * CMD-138 (C39): where a plan's stages are read from: its own `stages` first, the stage file an
 * older Grid kept beside it only when it has none.
 */
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { writeStages } from '../file'
import { keptStages, planStages, stagesOf } from '../read'

const folder = mkdtempSync(join(tmpdir(), 'grid-stages-read-'))
const project = openProject(folder, folder, 'project')
afterAll(() => rmSync(folder, { recursive: true, force: true }))

describe("a plan's stages (CMD-138)", () => {
  it('are its own, each with its lists, when it states them', () => {
    expect(planStages({ stages: [{ id: 'one', name: 'One', start: '2027-03-01', builds: ['w1'] }] })).toEqual([{ id: 'one', name: 'One', start: '2027-03-01', builds: ['w1'], removes: [] }])
    expect(planStages({})).toBeNull()
    expect(planStages({ stages: [] })).toBeNull()
  })

  it('are read from the stage file beside it only when it states none', () => {
    writeStages(project, 'plan.json', [{ id: 'old', name: 'Old', builds: [], removes: ['w2'] }])
    expect(keptStages(project, 'plan.json', {})).toMatchObject({ kept: 'beside', stages: [{ id: 'old' }] })
    expect(keptStages(project, 'plan.json', { stages: [{ id: 'new', name: 'New' }] })).toMatchObject({ kept: 'plan', stages: [{ id: 'new', builds: [], removes: [] }] })
    expect(keptStages(project, 'other.json', {})).toBeNull()
    expect(() => stagesOf(project, 'other.json', {})).toThrow(/no stages of work/)
  })
})
