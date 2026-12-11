/**
 * Plans outlined from the building's model: with the line crate given, each cut wall's heavy
 * outline is the model's cut through it, lying on the wall's own outline, with no line where two
 * walls meet; without it, the plan is as it was, byte for byte.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { linesFromFile } from '@ongrid/floorplan/lines/views/drawer'
import { pictureToSvg, planPicture } from '../planSvg'
import { clippedRuns } from '../modelLines'
import type { SvgChild, SvgNode } from '../svgNode'

const FILE = process.env['GRID_LINES_WASM']
const WASM = FILE !== undefined && existsSync(FILE) ? new Uint8Array(readFileSync(FILE)) : undefined
const DRAWER = WASM === undefined ? null : linesFromFile(WASM)
const FIXTURES = resolve(__dirname, '../../../fixtures/drawings')
const plan = (id: string) => parseFloorPlan(JSON.parse(readFileSync(resolve(FIXTURES, `${id}.plan.json`), 'utf8')))

const allNodes = (nodes: readonly SvgChild[]): SvgNode[] => nodes.flatMap((node) => (typeof node === 'string' ? [] : [node, ...allNodes(node.children)]))
const outlines = (nodes: readonly SvgChild[]) => allNodes(nodes).filter((n) => n.attrs['data-part'] === 'wall-outline')
const pointsOf = (d: string) => [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const)

/** How far a point lies from a closed path's sides. */
function fromSides(p: readonly [number, number], ring: readonly (readonly [number, number])[]): number {
  let best = Infinity
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
  }
  return best
}

/**
 * Whether a point is under one of an outline's strokes, as SVG draws them: within half the
 * stroke's width of a segment, and past its ends only by half the width where its ends are square.
 */
function covered(nodes: readonly SvgNode[], p: readonly [number, number]): boolean {
  return nodes.some((node) => {
    const half = Number(node.attrs['stroke-width']) / 2
    const square = node.attrs['stroke-linecap'] === 'square'
    return String(node.attrs['d'])
      .split('M')
      .filter((run) => run.length > 0)
      .map(pointsOf)
      .some((run) =>
        run.slice(1).some((b, i) => {
          const a = run[i]!
          const length = Math.hypot(b[0] - a[0], b[1] - a[1])
          if (length === 0) return false
          const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
          const along = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy
          const across = Math.abs(-(p[0] - a[0]) * uy + (p[1] - a[1]) * ux)
          const past = square ? half : 0
          return across <= half && along >= -past && along <= length + past
        })
      )
  })
}

describe('plans outlined from the model', () => {
  it.skipIf(DRAWER === null)('fills each outer corner of the heavy outline, where two walls’ lines meet', () => {
    for (const id of ['gable-house', 'terrace-row', 'glass-office']) {
      const house = plan(id)
      const after = outlines(planPicture(house, { look: 'technical', paperScale: 50, lines: DRAWER }).nodes).filter((n) => n.attrs['data-model'] === 'true')
      const before = outlines(planPicture(house, { look: 'technical', paperScale: 50 }).nodes)
      // The outline's outer corners: its points farthest out on the diagonals.
      const all = before.flatMap((n) => pointsOf(String(n.attrs['d'])))
      const half = Number(after[0]!.attrs['stroke-width']) / 2
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const corner = all.reduce((best, p) => (sx * p[0] + sy * p[1] > sx * best[0] + sy * best[1] ? p : best))
        // Just outside the corner on its diagonal: the wall's own closed ring reaches it with its
        // join; the model's open runs only with their ends drawn square.
        const outside: [number, number] = [corner[0] + (sx * half) / 2, corner[1] + (sy * half) / 2]
        expect(covered(after, outside), `${id} corner ${corner.join(',')} with the model's lines`).toBe(true)
      }
    }
  })

  it('draws the plan as before without the crate', () => {
    const house = plan('gable-house')
    expect(pictureToSvg(planPicture(house, { look: 'technical', paperScale: 100, lines: null }))).toBe(pictureToSvg(planPicture(house, { look: 'technical', paperScale: 100 })))
  })

  it.skipIf(DRAWER === null)('outlines each cut wall with the model’s cut through it, on the wall’s own outline', () => {
    for (const id of ['gable-house', 'terrace-row', 'glass-office']) {
      const house = plan(id)
      const before = outlines(planPicture(house, { look: 'technical', paperScale: 100 }).nodes)
      const after = outlines(planPicture(house, { look: 'technical', paperScale: 100, lines: DRAWER }).nodes)
      // One outline a wall where the model draws it, in place of one a slice.
      expect(new Set(after.map((n) => n.attrs['data-wall'])), id).toEqual(new Set(before.map((n) => n.attrs['data-wall'])))
      const modelled = after.filter((n) => n.attrs['data-model'] === 'true')
      // Most walls are cut by the plan's cut and outlined from the model.
      expect(modelled.length, id).toBeGreaterThan(new Set(before.map((n) => n.attrs['data-wall'])).size / 2)
      for (const node of modelled) {
        const own = before.filter((n) => n.attrs['data-wall'] === node.attrs['data-wall']).map((n) => pointsOf(String(n.attrs['d'])))
        // Every point of the model's outline lies on the wall's own outline, within a millimetre.
        for (const p of pointsOf(String(node.attrs['d']))) expect(Math.min(...own.map((ring) => fromSides(p, ring))), `${id} ${String(node.attrs['data-wall'])}`).toBeLessThanOrEqual(0.001)
      }
      // Where walls meet, the joint is not outlined: the model's lines are shorter in all than the walls' own rings.
      const length = (nodes: readonly SvgNode[]) =>
        nodes.reduce((sum, n) => {
          const runs = String(n.attrs['d']).split('M').filter((r) => r.length > 0).map(pointsOf)
          return sum + runs.reduce((s, run) => s + run.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - run[i]![0], p[1] - run[i]![1]), 0), 0)
        }, 0)
      expect(length(modelled), id).toBeLessThan(length(before.filter((n) => modelled.some((m) => m.attrs['data-wall'] === n.attrs['data-wall']))))
    }
  })

  it.skipIf(DRAWER === null)('draws the slabs’ edges the model sees below the cut, inside the floor’s own walls: none across the dimension chains or off the page', () => {
    for (const [id, floor] of [['gable-house', 'ground'], ['terrace-row', 'ground'], ['split-level-house', 'lower']] as const) {
      const house = plan(id)
      const nodes = allNodes(planPicture(house, { look: 'technical', paperScale: 100, lines: DRAWER, floor }).nodes)
      const group = nodes.find((n) => n.attrs['data-part'] === 'plan-model-below')
      expect(group, id).toBeDefined()
      // Under the walls' outlines, over the floors.
      const order = nodes.map((n) => n.attrs['data-part'])
      expect(order.indexOf('plan-model-below'), id).toBeLessThan(order.indexOf('wall-outlines'))
      // Every point within the box of this floor's walls as the plan draws them itself, without
      // the crate, to the millimetre. split-level-house's half level runs east of the garage.
      const own = outlines(planPicture(house, { look: 'technical', paperScale: 100, floor }).nodes).flatMap((n) => pointsOf(String(n.attrs['d'])))
      const [x0, x1] = [Math.min(...own.map((p) => p[0])) - 0.001, Math.max(...own.map((p) => p[0])) + 0.001]
      const [y0, y1] = [Math.min(...own.map((p) => p[1])) - 0.001, Math.max(...own.map((p) => p[1])) + 0.001]
      const drawn = allNodes(group!.children).flatMap((n) => (n.attrs['d'] === undefined ? [] : pointsOf(String(n.attrs['d']))))
      expect(drawn.length, id).toBeGreaterThan(0)
      for (const p of drawn) expect(p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1, `${id} ${p.join(',')}`).toBe(true)
    }
  })

  it('cuts a line to a box: a crossing kept inside, a touch at a corner dropped', () => {
    const box = { minX: 0, minY: 0, maxX: 6, maxY: 6 }
    expect(clippedRuns([[-2, 3], [8, 3]], box)).toEqual([[[0, 3], [6, 3]]])
    expect(clippedRuns([[6, 6], [12, 6]], box)).toEqual([])
    expect(clippedRuns([[1, 1], [5, 1], [5, 9], [9, 9], [9, 2], [3, 2]], box)).toEqual([[[1, 1], [5, 1], [5, 6]], [[6, 2], [3, 2]]])
  })
})
