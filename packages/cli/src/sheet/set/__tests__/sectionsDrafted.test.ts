/**
 * SHT-76: the construction set's sections drawn as a drafter draws them: the cut in the heaviest
 * pen, each part paper hatched by what it is made of, at 1:50 in its layers as the types sheet
 * draws them, at 1:100 as one poche; never the flat mid grey the cut was filled with before.
 * Read back from the pages' nodes, in plan metres inside each drawing.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { planSection, validatePlan } from '@ongrid/floorplan/geometry'
import { PEN_WIDTHS } from '@ongrid/floorplan/geometry/drafting'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { sheetMeasure } from '../../drawingFiles'
import { sheetSectionLines } from '../../sideDrawings'
import { constructionSet } from '../build'
import { layerHatches } from '../types'

/** The flat mid grey every cut wall, slab and roof was filled with: the technical look's wall tone, and the set's one grey. */
const OLD_FLAT_GREY = '#8c8c8c'

const date = new Date('2026-12-11T00:00:00Z')
const measure = await sheetMeasure()

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
const all = (nodes: readonly SvgChild[]): SvgNode[] => nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
const parts = (nodes: readonly SvgChild[], name: string): SvgNode[] => all(nodes).filter((node) => node.attrs['data-part'] === name)
const numbers = (d: string): number[] => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))

/** Each section drawing of the set, by its view (`section:A`), with the scale of its page. */
async function sectionsOf(plan: FloorPlan, words: unknown = null): Promise<{ view: string; scale: number; nodes: SvgNode[] }[]> {
  const set = await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'House', words: words as never, firm: null, language: 'en', date, measure })
  return set.pages
    .filter((page) => page.family === 'sections')
    .flatMap((page) => parts(page.nodes, 'side-drawing').map((drawing) => ({ view: String(drawing.attrs['data-view']), scale: page.ratio ?? 0, nodes: drawing.children.filter(isNode) })))
}

/** A path of lines `M x,y L x,y` as its segments, y up. */
function segments(d: string): [number, number, number, number][] {
  return [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), -Number(m[2]), Number(m[3]), -Number(m[4])])
}

/** A hatch's families of lines: each angle, in degrees counter-clockwise from x folded to [0, 180), and how far apart its lines are. */
function families(d: string): { angle: number; spacing: number }[] {
  const byAngle = new Map<number, number[]>()
  for (const [x0, y0, x1, y1] of segments(d)) {
    const angle = Math.round((((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI) % 180) + 180) % 180
    const normal = ((angle + 90) * Math.PI) / 180
    byAngle.set(angle, [...(byAngle.get(angle) ?? []), x0 * Math.cos(normal) + y0 * Math.sin(normal)])
  }
  return [...byAngle].map(([angle, offsets]) => {
    const sorted = [...new Set(offsets.map((o) => Math.round(o * 1e5) / 1e5))].sort((a, b) => a - b)
    const gaps = sorted.slice(1).map((o, i) => o - sorted[i]!)
    return { angle, spacing: Math.min(...gaps) }
  })
}

describe("the sample house's sections in the set", async () => {
  const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))
  // SHT-101: on A3, where its plans print at 1:100; with no paper stated they print at 1:50 on A2.
  const drawn = await sectionsOf(house, { version: '1', sheets: { paper: 'A3' } })

  it('fill no cut part, nor anything else, with the old flat grey', () => {
    expect(drawn.length).toBe(3)
    for (const { nodes } of drawn) {
      expect(all(nodes).filter((node) => node.attrs['fill'] === OLD_FLAT_GREY)).toEqual([])
      expect(all(nodes).filter((node) => node.attrs['fill-opacity'] !== undefined)).toEqual([])
      expect(parts(nodes, 'section-cut')[0]!.attrs['fill']).toBe('#ffffff')
    }
  })

  it("outline every cut wall in the heaviest pen, and hatch it by what it is made of", () => {
    for (const { view, scale, nodes } of drawn) {
      // SHT-88: at the plans' 1:100, the cut pen is 0.5 mm, written twice as wide with its inner half under the paper: 0.1 m.
      expect(scale).toBe(100)
      const outline = parts(nodes, 'section-cut-outline')
      expect(outline).toHaveLength(1)
      expect(Number(outline[0]!.attrs['stroke-width'])).toBeCloseTo((2 * PEN_WIDTHS[100].cut * 100) / 1000, 6)
      const xs = new Set(numbers(String(outline[0]!.attrs['d'])).filter((_, i) => i % 2 === 0).map((x) => x.toFixed(3)))
      const cut = sheetSectionLines(house).find((c) => `section:${c.label}` === view)!
      const walls = planSection(house, cut.line).parts.filter((part) => part.kind === 'wall')
      expect(walls.length).toBeGreaterThan(0)
      const hatched = parts(nodes, 'section-cut-part').filter((node) => node.attrs['data-kind'] === 'wall')
      for (const wall of walls) {
        // Each wall's two faces are on the heavy outline: an outside wall's outer face, an inside wall's both.
        const faces = wall.rings.flatMap((ring) => ring.map((p) => p.x))
        expect(xs.has(Math.min(...faces).toFixed(3)) || xs.has(Math.max(...faces).toFixed(3))).toBe(true)
        const own = hatched.filter((node) => node.attrs['data-id'] === wall.id)
        expect(own).toHaveLength(1)
        // The sample house names no material: its walls are masonry, hatched diagonally.
        expect(own[0]!.attrs['data-material']).toBe('masonry')
        expect(parts(own, 'section-hatch').length).toBe(1)
      }
    }
  })
})

/**
 * A house 6.00 x 4.00 m to its outside faces: outside walls of a stated build-up of 102 mm brick,
 * 50 mm cavity, 100 mm insulation, 100 mm block and 13 mm plaster (365 mm), a stud partition, and
 * its sections asked for at `scale`.
 */
function builtHouse(scale: number): FloorPlan {
  const t = 0.365
  const h = t / 2
  const wall = (id: string, start: [number, number], end: [number, number], wallType: string, thickness: number) => ({ id, start, end, thickness, height: 2.7, wallType })
  const ext = (id: string, start: [number, number], end: [number, number]) => wall(id, start, end, 'ext', t)
  return parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, slabBuildUp: 'slab' }],
    types: { walls: [{ id: 'ext', name: 'External wall', buildUp: 'cavity' }, { id: 'stud', name: 'Partition', buildUp: 'stud' }] },
    buildUps: [
      { id: 'stud', name: 'Stud wall', layers: [{ material: 'Board', thickness: 0.0125 }, { material: 'Timber stud', thickness: 0.09 }, { material: 'Board', thickness: 0.0125 }] },
      { id: 'cavity', name: 'Brick cavity wall', layers: [{ material: 'Brick', thickness: 0.102 }, { material: 'Air', thickness: 0.05, kind: 'cavity' }, { material: 'Insulation board', thickness: 0.1, kind: 'insulation' }, { material: 'Block', thickness: 0.1 }, { material: 'Plaster', thickness: 0.013 }] },
      { id: 'slab', name: 'Concrete slab', layers: [{ material: 'Screed', thickness: 0.05, kind: 'screed' }, { material: 'Insulation board', thickness: 0.05, kind: 'insulation' }, { material: 'Damp-proof membrane', thickness: 0, kind: 'membrane' }, { material: 'Concrete', thickness: 0.15 }] },
    ],
    walls: [
      ext('s1', [h, h], [3, h]), ext('s2', [3, h], [6 - h, h]), ext('e', [6 - h, h], [6 - h, 4 - h]),
      ext('n2', [6 - h, 4 - h], [3, 4 - h]), ext('n1', [3, 4 - h], [h, 4 - h]), ext('w', [h, 4 - h], [h, h]),
      wall('p', [3, h], [3, 4 - h], 'stud', 0.115),
    ],
    rooms: [
      { id: 'living', name: 'Living', use: 'living', boundary: ['s1', 'p', 'n1', 'w'] },
      { id: 'bed', name: 'Bedroom', use: 'bedroom', boundary: ['s2', 'e', 'n2', 'p'] },
    ],
    sections: [{ name: 'A', from: [-1, 2], to: [7, 2] }],
    sheets: { scales: { section: scale } },
  })
}

/** Each piece's width across, in metres: from its ring's least x to its greatest. */
const widthOf = (node: SvgNode): number => {
  const xs = numbers(String(node.children.filter(isNode)[0]!.attrs['d'])).filter((_, i) => i % 2 === 0)
  return Math.max(...xs) - Math.min(...xs)
}

describe('a wall with a stated build-up, cut', () => {
  it('at 1:50: five layers from the outside face in, each its own width, the insulation hatched as the types sheet hatches it', async () => {
    const [section] = await sectionsOf(builtHouse(50))
    expect(section!.scale).toBe(50)
    // The east wall's outside is at its greatest x: the brick is the right-most layer.
    const layers = parts(section!.nodes, 'section-layer').filter((node) => node.attrs['data-id'] === 'e')
    expect(layers.map((node) => node.attrs['data-material'])).toEqual(['Brick', 'Air', 'Insulation board', 'Block', 'Plaster'])
    expect(layers.map((node) => node.attrs['data-kind'])).toEqual(['solid', 'cavity', 'insulation', 'solid', 'solid'])
    const widths = [0.102, 0.05, 0.1, 0.1, 0.013]
    layers.forEach((node, i) => expect(Math.abs(widthOf(node) - widths[i]!)).toBeLessThanOrEqual(0.0005))
    const lefts = layers.map((node) => Math.min(...numbers(String(node.children.filter(isNode)[0]!.attrs['d'])).filter((_, i) => i % 2 === 0)))
    expect([...lefts].sort((a, b) => b - a)).toEqual(lefts)
    // No part of the wall is hatched again as one poche under its layers.
    expect(parts(section!.nodes, 'section-cut-part').filter((node) => node.attrs['data-id'] === 'e')).toEqual([])
    // Insulation: lines at 135 degrees, 1 mm apart on paper, as the types sheet draws it: 0.05 m at 1:50.
    const insulation = families(String(parts([layers[2]!], 'section-hatch')[0]!.attrs['d']))
    expect(insulation).toHaveLength(1)
    expect(insulation[0]!.angle).toBe(135)
    expect(insulation[0]!.spacing).toBeCloseTo(0.05, 4)
    // The cavity is open; the brick takes the hatch the types sheet draws brick with, 1.5 mm apart at its spacing 1.
    expect(parts([layers[1]!], 'section-hatch')).toEqual([])
    const brick = layerHatches(builtHouse(50))('Brick')!
    const drawnBrick = families(String(parts([layers[0]!], 'section-hatch')[0]!.attrs['d']))
    expect(drawnBrick.map((f) => f.angle).sort()).toEqual(brick.angles.map((a) => ((a % 180) + 180) % 180).sort())
    for (const f of drawnBrick) expect(f.spacing).toBeCloseTo((1.5 * brick.spacing * 50) / 1000, 3)
  })

  it('at 1:100: one outlined element 0.365 m wide, its layers merged', async () => {
    const [section] = await sectionsOf(builtHouse(100))
    expect(section!.scale).toBe(100)
    expect(parts(section!.nodes, 'section-layer')).toEqual([])
    const wall = parts(section!.nodes, 'section-cut-part').filter((node) => node.attrs['data-id'] === 'e')
    expect(wall).toHaveLength(1)
    expect(widthOf(wall[0]!)).toBeCloseTo(0.365, 4)
    // Its chief material is brick, so it is hatched as masonry, diagonally.
    expect(wall[0]!.attrs['data-material']).toBe('masonry')
    expect(families(String(parts(wall, 'section-hatch')[0]!.attrs['d'])).map((f) => f.angle)).toEqual([45])
  })
})

/** The sign of dx * dy of a path's first line as drawn on paper (y down): +1 slants down to the right, -1 up to the right. */
const paperSlant = (d: string): number => {
  const [a, b, c, e] = numbers(d).slice(0, 4) as [number, number, number, number]
  return Math.sign((c - a) * (e - b))
}

describe('one build-up reads the same on every sheet that draws it (FIX-7)', () => {
  it("slants an insulation's and a brick's hatch the same on the types sheet, the details sheet and the section", async () => {
    const plan = builtHouse(50)
    const set = await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'House', words: null, firm: null, language: 'en', date, measure })
    const sheetsOf = (family: string) => set.pages.filter((page) => page.family === family)
    const slants = (nodes: readonly SvgChild[], kind: string, material: string): number[] =>
      parts(nodes, 'layer')
        .filter((g) => g.attrs['data-kind'] === kind && g.attrs['data-material'] === material)
        .flatMap((g) => parts(g.children, 'layer-hatch').map((h) => paperSlant(String(h.attrs['d']))))
    const [section] = await sectionsOf(plan)
    const own = parts(section!.nodes, 'section-layer').filter((node) => node.attrs['data-id'] === 'e')
    const inSection = (material: string): number[] => own.filter((l) => l.attrs['data-material'] === material).flatMap((l) => parts(l.children, 'section-hatch').map((h) => paperSlant(String(h.attrs['d']))))
    // Insulation at 135 degrees (counter-clockwise, y up) leans up to the left: on paper dx * dy is positive.
    const types = sheetsOf('wall-types').flatMap((page) => slants(page.nodes, 'insulation', 'Insulation board'))
    const details = sheetsOf('details').flatMap((page) => slants(page.nodes, 'insulation', 'Insulation board'))
    expect(types.length).toBeGreaterThan(0)
    expect(details.length).toBeGreaterThan(0)
    expect(inSection('Insulation board')).toEqual([1])
    expect(new Set(types)).toEqual(new Set([1]))
    expect(new Set(details)).toEqual(new Set([1]))
    // Brick at 45 degrees leans up to the right: on paper dx * dy is negative.
    const brickTypes = sheetsOf('wall-types').flatMap((page) => slants(page.nodes, 'solid', 'Brick'))
    const brickDetails = sheetsOf('details').flatMap((page) => slants(page.nodes, 'solid', 'Brick'))
    expect(brickTypes.length).toBeGreaterThan(0)
    expect(brickDetails.length).toBeGreaterThan(0)
    expect(inSection('Brick')).toEqual([-1])
    expect(new Set(brickTypes)).toEqual(new Set([-1]))
    expect(new Set(brickDetails)).toEqual(new Set([-1]))
  })
})
