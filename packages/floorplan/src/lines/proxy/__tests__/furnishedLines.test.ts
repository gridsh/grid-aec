/**
 * A furnished building drawn by the line crate, from its WebAssembly file: no level adds a doubled
 * line, a coarser level never has more lines than the full shape, and each object costs a dozen lines at
 * most. The line counts against the empty building are printed for tuning.
 *
 * Like the loader's test, this loads only the file GRID_LINES_WASM names (CI builds it; without
 * the name these tests skip, and GRID_REQUIRE_LINES_WASM=1 makes a missing file a failure).
 * GRID_LINES_COUNTS=1 prints the line counts of every view and level.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Camera, LineAsk, LineScene, Lines } from '../../../picture/contracts/scene'
import { loadLines } from '../../load'
import { lineSceneAt, type Drawing } from '../drawing'
import { fixture, furnished } from './furnished'

const ROOT = resolve(__dirname, '../../../../../..')
const NAMED = process.env['GRID_LINES_WASM'] ?? ''
const FILE = NAMED === '' ? undefined : resolve(ROOT, NAMED)
const REQUIRED = process.env['GRID_REQUIRE_LINES_WASM'] === '1'
const COUNTS = process.env['GRID_LINES_COUNTS'] === '1'
const BYTES = FILE !== undefined && existsSync(FILE) ? new Uint8Array(readFileSync(FILE)) : undefined

const camera = (position: readonly [number, number, number], direction: readonly [number, number, number], up: readonly [number, number, number]): Camera => ({
  id: 'view',
  kind: 'parallel',
  position,
  direction,
  up,
  focalLength: 50,
  shift: [0, 0],
  projection: { kind: 'perspective' },
  verticals: 1,
  span: 100,
  focus: 50,
  aperture: 0,
  near: 0.1,
  width: 4000,
  height: 3000,
  exposure: null,
  showing: null,
  cutFloor: null,
})

/** The views a furnished building is checked in: a plan cut at 1.2 m, a front elevation and a section across the middle. */
function views(scene: LineScene): { name: string; ask: LineAsk }[] {
  const points = scene.faces.flatMap((face) => face.rings.flat())
  const middle = (axis: 0 | 1 | 2): number => (Math.min(...points.map((p) => p[axis])) + Math.max(...points.map((p) => p[axis]))) / 2e6
  const [cx, cy, cz] = [middle(0), middle(1), middle(2)]
  const base = { figures: null, lift: {}, sun: null } as const
  return [
    { name: 'plan', ask: { ...base, kind: 'plan', camera: camera([cx, cy, 200], [0, 0, -1], [0, 1, 0]), cut: { point: [0, 0, 1.2], toward: [0, 0, -1] } } },
    { name: 'elevation', ask: { ...base, kind: 'elevation', camera: camera([cx, -200, cz], [0, 1, 0], [0, 0, 1]), cut: null } },
    { name: 'section', ask: { ...base, kind: 'section', camera: camera([cx, -200, cz], [0, 1, 0], [0, 0, 1]), cut: { point: [0, cy, 0], toward: [0, 1, 0] } } },
  ]
}

/** How many pairs of lines lie on one another over more than a hundredth of a millimetre (lines are model millimetres). */
export function doubled(answer: Lines): number {
  const segments = answer.lines
    .filter((line) => line.arc === null && line.points.length >= 2)
    .flatMap((line) =>
      line.points.slice(1).map((q, i) => {
        const p = line.points[i]!
        const length = Math.hypot(q[0] - p[0], q[1] - p[1])
        let [dx, dy] = [(q[0] - p[0]) / length, (q[1] - p[1]) / length]
        if (dx < 0 || (dx === 0 && dy < 0)) [dx, dy] = [-dx, -dy]
        const [a, b] = [p[0] * dx + p[1] * dy, q[0] * dx + q[1] * dy].sort((m, n) => m - n) as [number, number]
        return { dx, dy, across: dx * p[1] - dy * p[0], from: a, to: b, length }
      })
    )
    .filter((s) => s.length > 0)
  let pairs = 0
  segments.sort((a, b) => a.dx - b.dx || a.across - b.across)
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const [a, b] = [segments[i]!, segments[j]!]
      if (b.dx - a.dx > 1e-7) break
      if (Math.abs(b.dy - a.dy) > 1e-7 || Math.abs(b.across - a.across) > 2e-3) continue
      if (Math.min(a.to, b.to) - Math.max(a.from, b.from) > 1e-2) pairs++
    }
  }
  return pairs
}

describe.skipIf(BYTES === undefined && !REQUIRED)('a furnished building drawn by the line crate', () => {
  it('has the line crate to draw with', () => {
    expect(BYTES, 'GRID_LINES_WASM names the built file').toBeDefined()
  })
  if (BYTES === undefined) return

  const buildings = ['glass-office', 'gable-house', 'terrace-row'].map((name) => ({ name, empty: fixture(name), full: furnished(fixture(name)) }))
  const drawer = loadLines(BYTES)
  const at = (scale: number, kind: Drawing['kind'], ask: LineAsk): Drawing => ({ kind, scale, cut: ask.cut })

  for (const { name, empty, full } of buildings) {
    describe(name, () => {
      const draw = async (plan: typeof empty, scale: number, view: { name: string; ask: LineAsk }, scene = lineSceneAt(plan, at(scale, view.ask.kind, view.ask))): Promise<Lines> => (await drawer).lines(scene, view.ask)

      it('adds no doubled line at any level, and each level has no more lines than the finer one', async () => {
        const scene = lineSceneAt(full, { kind: 'elevation', scale: 100 })
        const things = new Set(scene.faces.filter((face) => ['item', 'tree'].includes(face.part.split('/')[1]!)).map((face) => face.part)).size
        for (const view of views(scene)) {
          const alone = await draw(empty, 100, view)
          const own = doubled(alone)
          const counts: number[] = []
          for (const scale of [20, 50, 100]) {
            const answer = await draw(full, scale, view)
            counts.push(answer.lines.length)
            expect(doubled(answer), `${name} ${view.name} at 1:${scale}`).toBeLessThanOrEqual(own)
          }
          // A coarser form never draws more lines than the full shape it stands for.
          expect(counts[1]!, `${name} ${view.name}: medium against fine`).toBeLessThanOrEqual(counts[0]!)
          expect(counts[2]!, `${name} ${view.name}: coarse against fine`).toBeLessThanOrEqual(counts[0]!)
          // What each object costs on the drawing: a dozen lines at most (a tree's crown in a plan is a ring of them), whatever else the building has.
          expect((counts[2]! - alone.lines.length) / things, `${name} ${view.name}: lines for each of ${things} objects`).toBeLessThanOrEqual(12)
          // The lines of the furnished building against the empty one at 1:100, printed for tuning.
          if (COUNTS) console.log(`${name} ${view.name}: empty ${alone.lines.length} lines; furnished with ${things} objects: 1:20 ${counts[0]}, 1:50 ${counts[1]}, 1:100 ${counts[2]} (${(counts[2]! / alone.lines.length).toFixed(2)} times the empty one)`)
        }
      }, 120_000)
    })
  }
})
