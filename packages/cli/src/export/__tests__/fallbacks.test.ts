/**
 * A 3D export says which sizes of its parts are Grid's own because the plan states none, one
 * sentence for each, once, and the preview's model says the same.
 */
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { liveModel } from '@ongrid/floorplan/geometry/export/live'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { exportsIntoProject, fallbackText } from '../../command/export'
import { openProject, type Project } from '../../fs/projectFiles'

type Raw = Record<string, unknown>

const run = (id: string, at: number[], extra: Raw = {}): Raw => ({ id, kind: 'kitchen-run', at, size: [2, 0.6], height: 0.9, run: { units: [{ width: 1 }, { width: 1 }] }, ...extra })

function kitchen(items: Raw[]): Raw {
  const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.6 })
  return {
    floors: [{ id: 'ground', name: 'Ground', level: 0 }],
    walls: [wall('s', [0, 0], [6, 0]), wall('e', [6, 0], [6, 6]), wall('n', [6, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'kitchen' }],
    openings: [],
    items
  }
}

let root: string
let project: Project
beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'grid-fallbacks-')))
  project = openProject(root, root)
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('the sizes Grid chose', () => {
  it('says a worktop thickness of 40 mm once for two runs that state none, in the GLB\'s note', () => {
    writeFileSync(join(root, 'k.json'), JSON.stringify(kitchen([run('a', [2, 0.3]), run('b', [2, 3])])))
    const { done } = exportsIntoProject(project, 'k.json', 'glb', {})
    const note = done[0]!.note!
    expect(note.split("Worktop thickness is not in the plan, so it is drawn at Grid's fallback of 40 mm.").length - 1).toBe(1)
    expect(note).toContain("Plinth height is not in the plan, so it is drawn at Grid's fallback of 100 mm.")
    expect(note).toContain("How far the plinth stands back is not in the plan, so it is drawn at Grid's fallback of 50 mm.")
  })

  it('says nothing in an OBJ, which draws no fittings, or when the run states its sizes', () => {
    writeFileSync(join(root, 'k.json'), JSON.stringify(kitchen([run('a', [2, 0.3])])))
    expect(exportsIntoProject(project, 'k.json', 'obj', {}).done[0]!.note).toBeUndefined()
    expect(fallbackText(undefined)).toBeNull()
    expect(fallbackText([])).toBeNull()
  })

  it('gives the preview\'s model the same sizes, each once', () => {
    const plan = parseFloorPlan(kitchen([run('a', [2, 0.3]), run('b', [2, 3])]))
    const model = liveModel(plan)
    expect(fallbackText(model.fallbacks)!.split(' fallback of ').length - 1).toBe(model.fallbacks!.length)
    expect(model.fallbacks!.find((use) => use.name === 'worktopThickness')!.metres).toBe(0.04)
  })
})
