/**
 * The line scene of a plan, for the line crate: every fixture building's scene holds to the
 * contract, in whole micrometres near zero, its parts named by floor, kind and id, its glass as
 * glass, and the same plan always gives the same bytes.
 *
 * GRID_WRITE_GOLDEN=1 writes each building's scene to the line crate's fixtures
 * (`engine/crates/grid-lines/tests/fixtures/drawings`), where its tests draw them in plans,
 * elevations, sections and axonometric views and check every line against the building.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { writeLineScene } from '../../picture/contracts/scene'
import { parseFloorPlan } from '../../types/floorplan'
import { planFloors } from '../../geometry'
import { lineScene } from '../scene'

const ROOT = resolve(__dirname, '../../../../..')
const PLANS = join(ROOT, 'packages/viewer/fixtures/drawings')
const OUT = join(ROOT, 'engine/crates/grid-lines/tests/fixtures/drawings')
const WRITE = process.env['GRID_WRITE_GOLDEN'] === '1'

const plans = readdirSync(PLANS)
  .filter((name) => name.endsWith('.plan.json'))
  .sort()
  .map((name) => ({ name: name.replace(/\.plan\.json$/, ''), plan: parseFloorPlan(JSON.parse(readFileSync(join(PLANS, name), 'utf8'))) }))

describe('the line scene of a plan', () => {
  it('has the ten fixture buildings to draw', () => {
    expect(plans.map((p) => p.name)).toHaveLength(10)
  })

  for (const { name, plan } of plans) {
    it(`${name}: holds to the contract, in whole micrometres near zero, its parts named by floor`, () => {
      const scene = lineScene(plan)
      expect(scene.faces.length).toBeGreaterThan(0)
      const floors = new Set(planFloors(plan).map((floor) => floor.id))
      for (const face of scene.faces) {
        expect(floors.has(face.part.split('/')[0]!)).toBe(true)
        for (const ring of face.rings) {
          for (const p of ring) {
            for (const v of p) {
              expect(Number.isInteger(v)).toBe(true)
              expect(Math.abs(v)).toBeLessThan(2 ** 36)
            }
          }
        }
      }
      // Glass is its own kind; a window's glass is a part of its own.
      for (const face of scene.faces.filter((f) => f.part.split('/')[1] === 'glass')) expect(face.kind).toBe('glass')
      const text = writeLineScene(scene)
      expect(writeLineScene(lineScene(plan))).toBe(text)
      // The line crate's tests draw the scene as it was written: it must still be this one.
      if (WRITE) {
        mkdirSync(OUT, { recursive: true })
        writeFileSync(join(OUT, `${name}.json`), `${text}\n`)
      } else {
        expect(readFileSync(join(OUT, `${name}.json`), 'utf8')).toBe(`${text}\n`)
      }
    })
  }

  it('joins a wall face with a window in it into one face with a hole', () => {
    const { plan } = plans.find((p) => p.name === 'gable-house')!
    const scene = lineScene(plan)
    expect(scene.faces.some((face) => face.kind === 'wall' && face.rings.length > 1)).toBe(true)
  })

  it('stands figures as cards when asked', () => {
    const { plan } = plans.find((p) => p.name === 'glass-office')!
    const without = lineScene(plan)
    const withFigures = lineScene(plan, { figures: { look: [0.6, 0.48, -0.64], figures: { treatment: 'white', seed: 7, density: 1 }, scale: 100 } })
    expect(withFigures.faces.length).toBeGreaterThanOrEqual(without.faces.length)
    expect(withFigures.faces.filter((face) => face.kind === 'figure').every((face) => face.part.length > 0)).toBe(true)
  })
})
