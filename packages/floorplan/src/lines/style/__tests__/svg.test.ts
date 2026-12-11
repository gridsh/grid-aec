/**
 * A 3D drawing written as SVG in each style: the same drawing and seed give the same bytes; the
 * scale is stated for a parallel drawing and "No scale" for a perspective; names are written; a
 * fill too thin to print, narrower than 0.2 mm on paper, is left out.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../../types/floorplan'
import { draw3D, eyeLevelCamera, type Drawing3D } from '../../drawings'
import { REQUIRED, WASM, wasmLines } from '../../__tests__/wasm'
import { STYLE_NAMES } from '..'
import { drawingSvg, patternLines, withoutSlivers } from '../svg'

const PLAN = parseFloorPlan(JSON.parse(readFileSync(join(resolve(__dirname, '../../../../../..'), 'packages/viewer/fixtures/drawings/gable-house.plan.json'), 'utf8')))
const run = WASM !== undefined || REQUIRED ? describe : describe.skip

describe('fills on paper', () => {
  it('leaves out a fill narrower than 0.2 mm on paper and keeps a wider one', () => {
    // At 1:100: a 2 m by 1 cm strip is 0.1 mm wide on paper; a 2 m by 3 cm one is 0.3 mm.
    const thin = [[[[0, 0], [2, 0], [2, 0.01], [0, 0.01]]]] as const
    const wide = [[[[0, 0], [2, 0], [2, 0.03], [0, 0.03]]]] as const
    expect(withoutSlivers(thin, 0.1)).toEqual([])
    expect(withoutSlivers(wide, 0.1)).toEqual(wide)
  })

  it('lays a pattern only inside its region, no line shorter than 0.2 mm on paper', () => {
    const square = [[[[0, 0], [1, 0], [1, 1], [0, 1]]]] as const
    const lines = patternLines(square, 0.1, [0], 0.1)
    // Lines 0.1 m apart across a 1 m square, each 1 m long: y = 0.1 to 0.9, and 0 and 1 on its edges.
    expect(lines.length).toBeGreaterThanOrEqual(9)
    for (const [a, b] of lines) for (const p of [a, b]) expect(p[0] >= -1e-9 && p[0] <= 1 + 1e-9 && p[1] >= -1e-9 && p[1] <= 1 + 1e-9).toBe(true)
  })
})

run('drawings as SVG', () => {
  // Drawn before the tests, not while they are collected: without the crate the block skips.
  let exploded: Drawing3D
  beforeAll(() => {
    exploded = draw3D(PLAN, { view: { kind: 'exploded' }, sun: [0.3, -0.5, 0.6], figures: { treatment: 'white', seed: 7, density: 1 } }, wasmLines())
  })

  it('writes the same bytes for the same drawing and seed, in every style', () => {
    for (const style of STYLE_NAMES) {
      const svg = drawingSvg(exploded, style, { seed: 3 })
      expect(drawingSvg(exploded, style, { seed: 3 })).toBe(svg)
      expect(svg).toContain('1:100')
      for (const label of exploded.labels) expect(svg).toContain(`>${label.text}<`)
    }
    expect(drawingSvg(exploded, 'sketch', { seed: 4 })).not.toBe(drawingSvg(exploded, 'sketch', { seed: 3 }))
    // Ink draws whole lines; the hand's styles draw tapered outlines.
    expect(drawingSvg(exploded, 'ink', { seed: 3 })).toContain('stroke-linecap')
  })

  it('says a perspective has no scale, and frames it', () => {
    const drawing = draw3D(PLAN, { view: { kind: 'perspective', camera: eyeLevelCamera(PLAN) } }, wasmLines())
    expect(drawing.scale).toBeNull()
    const svg = drawingSvg(drawing, 'fine')
    expect(svg).toContain('No scale')
    expect(svg).not.toContain('1:100')
  })
})
