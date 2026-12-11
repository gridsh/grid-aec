/**
 * Elevations and sections drawn with the edges of the building's model: the faces keep their
 * fills and lose their own edges, the model's lines are drawn over them, a window's head and sill
 * and an eaves' gutter keep their own drawing over those lines, and every check of the reference
 * set holds as it did. Figures are placed after the words and touch none. Without the line crate
 * given, the pictures are as they were.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { linesFromFile } from '@ongrid/floorplan/lines/views/drawer'
import type { Box, FigureSettings } from '@ongrid/floorplan/figures/types'
import { linesOutside, modelLinesFor, withoutEdges, wordBoxes, type ModelLines } from '../modelLines'
import { facadePicture } from '../facade'
import { sectionPicture } from '../section'
import { pictureToSvg } from '../planSvg'
import { REFERENCE_SET, drawReference } from '../reference/set'
import { checkDrawing } from '../reference/checks'
import { el, type SvgChild, type SvgNode } from '../svgNode'

const FILE = process.env['GRID_LINES_WASM']
const WASM = FILE !== undefined && existsSync(FILE) ? new Uint8Array(readFileSync(FILE)) : undefined
const DRAWER = WASM === undefined ? null : linesFromFile(WASM)
const FIXTURES = resolve(__dirname, '../../../fixtures/drawings')
const plan = (id: string) => parseFloorPlan(JSON.parse(readFileSync(resolve(FIXTURES, `${id}.plan.json`), 'utf8')))

/** Every node under the nodes, each once. */
function allNodes(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [node, ...allNodes(node.children)]))
}

/** The boxes of a picture's figures, in its metres with y up. */
function figureBoxes(nodes: readonly SvgChild[]): Box[] {
  return allNodes(nodes)
    .filter((node) => node.attrs['data-part'] === 'figure')
    .map((node) => {
      const numbers = [...String(node.attrs['d']).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), -Number(m[2])] as const)
      const xs = numbers.map((p) => p[0])
      const ys = numbers.map((p) => p[1])
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Box
    })
}

const touching = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

const FIGURES: FigureSettings = { treatment: 'white', seed: 7, density: 1 }

describe('the model lines in a picture', () => {
  it('takes the edges off the nodes it names and keeps their fills, and leaves out what it drops', () => {
    const nodes = [el('g', { 'data-part': 'faces' }, [el('path', { d: 'M0,0', fill: '#eee', stroke: '#000' }), el('rect', { 'data-part': 'mark', stroke: '#000' })]), el('path', { 'data-part': 'outline', stroke: '#000' })]
    const out = withoutEdges(nodes, (node, parent) => parent?.attrs['data-part'] === 'faces' && node.attrs['data-part'] === undefined, (node) => node.attrs['data-part'] === 'outline')
    expect(out).toEqual([el('g', { 'data-part': 'faces' }, [el('path', { d: 'M0,0', fill: '#eee', stroke: 'none' }), el('rect', { 'data-part': 'mark', stroke: '#000' })])])
  })

  it('draws as built only, and with no crate given draws the faces own edges', () => {
    expect(modelLinesFor(undefined, undefined)).toBeNull()
    expect(modelLinesFor(null, undefined)).toBeNull()
    expect(modelLinesFor({} as NonNullable<ModelLines>, 'before')).toBeNull()
    const svg = pictureToSvg(facadePicture(plan('gable-house'), { side: 'south', look: 'technical', paperScale: 100 }))
    expect(svg).not.toContain('facade-lines')
  })

  it('finds the box of words through the groups they stand in, turned or not', () => {
    const text = (attrs: Record<string, string | number>): SvgNode => el('text', { 'font-size': 10, ...attrs }, ['ABCD'])
    const [plain, turned] = wordBoxes([
      el('g', { transform: 'translate(5 -2) scale(0.01)' }, [text({ 'text-anchor': 'middle' })]),
      el('g', { transform: 'translate(1 0) rotate(-90) scale(0.01)' }, [text({})]),
    ])
    // Four letters at 10 px are about 24 px wide, 0.24 m at 0.01 m a pixel; the baseline 2 m up.
    expect(plain![0]).toBeCloseTo(4.88, 2)
    expect(plain![2]).toBeCloseTo(5.12, 2)
    expect(plain![1]).toBeLessThan(2)
    expect(plain![3]).toBeGreaterThan(2)
    // Turned a quarter, it stands up: taller than wide.
    expect(turned![3] - turned![1]).toBeGreaterThan(turned![2] - turned![0])
  })

  it.skipIf(DRAWER === null)('draws the model edges over the fills of an elevation and a section', () => {
    const house = plan('gable-house')
    const facade = pictureToSvg(facadePicture(house, { side: 'south', look: 'technical', paperScale: 100, lines: DRAWER }))
    expect(facade).toContain('data-part="facade-lines"')
    const section = sectionPicture(house, { from: { x: -2, y: 2.85 }, to: { x: 10.3, y: 2.85 }, toward: 'left' }, { look: 'technical', paperScale: 100, lines: DRAWER })
    expect(pictureToSvg(section)).toContain('data-part="section-lines"')
  })

  it.skipIf(DRAWER === null)("keeps a window's head and sill and the gutter drawn, edge and all, over the model's lines", () => {
    const house = plan('gable-house')
    const before = facadePicture(house, { side: 'south', look: 'technical', paperScale: 100 })
    const after = facadePicture(house, { side: 'south', look: 'technical', paperScale: 100, lines: DRAWER })
    for (const part of ['facade-window-head', 'facade-window-sill', 'facade-gutter']) {
      const was = allNodes(before.nodes).filter((node) => node.attrs['data-part'] === part)
      const is = allNodes(after.nodes).filter((node) => node.attrs['data-part'] === part)
      expect(was.length, part).toBeGreaterThan(0)
      // The same parts, each drawn as it was: fill and edge.
      expect(is.map((node) => node.attrs).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual(was.map((node) => node.attrs).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))
    }
    // In front of the model's lines: none runs inside a sill.
    const sills = allNodes(after.nodes).filter((node) => node.attrs['data-part'] === 'facade-window-sill')
    const drawn = allNodes(after.nodes).filter((node) => String(node.attrs['data-part']).startsWith('facade-lines-'))
    const points = drawn.flatMap((node) => [...String(node.attrs['d']).matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const))
    expect(points.length).toBeGreaterThan(0)
    for (const sill of sills) {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(sill.attrs[k])) as [number, number, number, number]
      expect(points.some(([px, py]) => px > x + 1e-4 && px < x + w - 1e-4 && py > y + 1e-4 && py < y + h - 1e-4)).toBe(false)
    }
  })

  it('takes out the parts of lines inside a box, and keeps a line along its side', () => {
    const line = { path: 'p', part: 'wall', kind: 'outline', depth: 0, qi: 0, hiddenBy: [], behindGlass: false, role: 'near', tier: 0, pen: 'fine' } as unknown as Parameters<typeof linesOutside>[0][number]
    const across = linesOutside([{ ...line, points: [[0, 1], [10, 1], [10, 5]] }], [[2, 0, 4, 2]])
    expect(across.map((l) => l.points)).toEqual([[[0, 1], [2, 1]], [[4, 1], [10, 1], [10, 5]]])
    const along = linesOutside([{ ...line, points: [[0, 2], [10, 2]] }], [[2, 0, 4, 2]])
    expect(along.map((l) => l.points)).toEqual([[[0, 2], [10, 2]]])
  })

  for (const lines of [null, 'crate'] as const) {
    it.skipIf(lines === 'crate' && DRAWER === null)(`places no figure on a word, in each section and elevation of the set${lines === null ? '' : ', with the model lines'}`, () => {
      let figures = 0
      for (const building of REFERENCE_SET) {
        const p = plan(building.id)
        for (const drawing of building.drawings) {
          const options = { look: 'technical', paperScale: 100, figures: FIGURES, ...(lines === null ? {} : { lines: DRAWER }) } as const
          const picture = drawing.kind === 'section' ? sectionPicture(p, drawing.line, options) : facadePicture(p, { ...options, side: drawing.side })
          const placed = figureBoxes(picture.nodes)
          const words = wordBoxes(picture.nodes)
          figures += placed.length
          for (const figure of placed) for (const word of words) expect(touching(figure, word), `${building.id} ${drawing.id}`).toBe(false)
        }
      }
      expect(figures).toBeGreaterThan(0)
    })
  }

  it.skipIf(DRAWER === null)('keeps every check of the reference set as it was', () => {
    for (const building of REFERENCE_SET) {
      const p = plan(building.id)
      for (const drawing of building.drawings) {
        const before = drawReference(p, drawing)
        const after = drawReference(p, drawing, DRAWER)
        expect(checkDrawing(after.svg, after.facts), `${building.id} ${drawing.id}`).toEqual(checkDrawing(before.svg, before.facts))
      }
    }
  })
})
