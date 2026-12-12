/**
 * SHT-67: each wall segment's tag on the floor plans. The picture is read back as text, so what is
 * tested is what a person sees: each tag's box, against the walls the core builds and the
 * dimension lines the picture draws.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { buildFloorPlan, planForFloor, type Dimension, type Vec2 } from '@ongrid/floorplan/geometry'
import { wallTagsOn, type WallTag } from '@ongrid/floorplan/geometry/wallTags'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'
import { boxTouchesOutline, figureBox, layoutWallTags, wallTagBox } from '../wallTagMarks'
import type { Box } from '../../canvas2d/labelPlacement'

const house: FloorPlan = FloorPlanSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))

const attr = (tag: string, name: string): number => Number(new RegExp(` ${name}="([^"]+)"`).exec(tag)![1])

/** Each tag drawn, with its box in plan metres (the picture's y is the plan's turned over). */
function drawnTags(svg: string): { tag: string; clear: boolean; box: Box }[] {
  return [...svg.matchAll(/<g data-part="wall-tag" data-tag="([^"]+)" data-wall="[^"]+"( data-clear="false")?>(<rect [^>]*>)/g)].map((m) => {
    const rect = m[3]!
    const x = attr(rect, 'x')
    const y = attr(rect, 'y')
    return { tag: m[1]!, clear: m[2] === undefined, box: { minX: x, maxX: x + attr(rect, 'width'), minY: -(y + attr(rect, 'height')), maxY: -y } }
  })
}

/** Every dimension line drawn, in plan metres. */
const dimensionLines = (svg: string): [Vec2, Vec2][] =>
  [...svg.matchAll(/<line [^>]*data-part="dimension-line"[^>]*>/g)].map((m) => [
    { x: attr(m[0], 'x1'), y: -attr(m[0], 'y1') },
    { x: attr(m[0], 'x2'), y: -attr(m[0], 'y2') },
  ])

const overlap = (a: Box, b: Box): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

describe('wall tags on the plans', () => {
  for (const floor of ['ground', 'first']) {
    it(`prints each segment's tag once on the ${floor} floor's plan, on no wall, no dimension line and no other tag`, () => {
      const svg = planToSvg(house, { floor, look: 'technical' })
      const tags = wallTagsOn(house, floor)
      const drawn = drawnTags(svg)
      expect(drawn.map((t) => t.tag).sort()).toEqual(tags.map((t) => t.tag).sort())
      expect(drawn.filter((t) => !t.clear)).toEqual([])
      const walls = buildFloorPlan(planForFloor(house, floor)).walls.flatMap((wall) => wall.slices)
      const lines = dimensionLines(svg)
      expect(lines.length).toBeGreaterThan(0)
      for (const { tag, box } of drawn) {
        expect(walls.filter((outline) => boxTouchesOutline(box, outline)), tag).toEqual([])
        expect(lines.filter(([a, b]) => boxTouchesOutline(box, [a, b])), tag).toEqual([])
        expect(drawn.filter((other) => other.tag !== tag && overlap(box, other.box)).map((o) => o.tag), tag).toEqual([])
      }
    })
  }

  it('puts an outside wall\'s tag outside it, by its middle', () => {
    const svg = planToSvg(house, { floor: 'ground', look: 'technical' })
    const north = wallTagsOn(house, 'ground').find((t) => t.tag === 'WT01b')!
    const box = drawnTags(svg).find((t) => t.tag === 'WT01b')!.box
    // The north wall's outside face is at y 8.55: the box stands above it, over the segment.
    expect(box.minY).toBeGreaterThan(north.middle.y + north.thickness / 2)
    expect((box.minX + box.maxX) / 2).toBeGreaterThan(Math.min(north.start.x, north.end.x))
    expect((box.minX + box.maxX) / 2).toBeLessThan(Math.max(north.start.x, north.end.x))
  })

  it('draws the tags on a drawing to build from, and on another look only when asked', () => {
    expect(planToSvg(house, { floor: 'ground' })).not.toContain('data-part="wall-tag"')
    expect(planToSvg(house, { floor: 'ground', show: { wallTags: true } })).toContain('data-tag="WT01a"')
    expect(planToSvg(house, { floor: 'ground', look: 'technical', show: { wallTags: false } })).not.toContain('data-part="wall-tag"')
  })
})

describe('laying the tags out', () => {
  const tag = (over: Partial<WallTag> = {}): WallTag => ({
    tag: 'W01',
    number: 1,
    letter: '',
    wall: 'n',
    floor: 'ground',
    outside: true,
    from: 0,
    to: 4,
    length: 4,
    start: { x: 0, y: 0 },
    end: { x: 4, y: 0 },
    middle: { x: 2, y: 0 },
    thickness: 0.2,
    outward: { x: 0, y: 1 },
    face: [{ x: 0, y: 0.1 }, { x: 4, y: 0.1 }],
    ...over,
  })
  const mpp = 0.01

  it('stands just past the outside face at the middle when nothing is there: 4 pixels past the pen', () => {
    const [placed] = layoutWallTags([tag()], { outlines: [], boxes: [] }, mpp)
    expect(placed!.clear).toBe(true)
    expect(placed!.at.x).toBeCloseTo(2, 9)
    expect(placed!.box.minY).toBeCloseTo(0.1 + 4 * mpp, 9)
    // The wall drawn in a pen 0.02 m wide, 0.01 past its face.
    const face = [{ x: 0, y: -0.1 }, { x: 4, y: -0.1 }, { x: 4, y: 0.1 }, { x: 0, y: 0.1 }]
    const [inked] = layoutWallTags([tag()], { outlines: [{ outline: face, ink: 0.01 }], boxes: [] }, mpp)
    expect(inked!.clear).toBe(true)
    expect(inked!.box.minY).toBeCloseTo(0.1 + 0.01 + 4 * mpp, 9)
  })

  it('slides along the segment off a box in the way, and never to the inside of an outside wall', () => {
    const first = wallTagBox('W01', { x: 2, y: 0.4 }, mpp)
    const [placed] = layoutWallTags([tag()], { outlines: [], boxes: [first] }, mpp)
    expect(placed!.clear).toBe(true)
    expect(overlap(placed!.box, first)).toBe(false)
    expect(placed!.box.minY).toBeGreaterThan(0.1)
  })

  it('tries both sides of an inside wall, and keeps two tags apart', () => {
    const inner = tag({ outside: false, outward: null, face: null })
    const blocked = { minX: -1, maxX: 5, minY: -1, maxY: -0.05 }
    const [a, b] = layoutWallTags([inner, { ...inner, tag: 'W02' }], { outlines: [], boxes: [blocked] }, mpp)
    expect(a!.clear && b!.clear).toBe(true)
    expect(a!.box.minY).toBeGreaterThan(0)
    expect(overlap(a!.box, b!.box)).toBe(false)
  })

  it('keeps off a figure turned up a vertical line as the picture turns it', () => {
    const dim = { kind: 'overall', value: 4.3, from: { x: 5, y: 0 }, to: { x: 5, y: 4.3 }, normal: { x: 1, y: 0 }, offset: 0.5 } as unknown as Dimension
    const flat = figureBox({ x: 5.5, y: 2 }, dim, mpp, false)
    const turned = figureBox({ x: 5.5, y: 2 }, dim, mpp, true)
    // Turned a quarter: as tall as the flat box is wide, and to the left of the line, above which the flat one stands.
    expect(turned.maxY - turned.minY).toBeCloseTo(flat.maxX - flat.minX, 9)
    expect(turned.maxX - turned.minX).toBeCloseTo(flat.maxY - flat.minY, 9)
    expect(turned.maxX).toBeLessThan(5.5)
    expect(flat.minY).toBeGreaterThan(2)
  })

  it('draws a tag with no clear place where it was first tried, and says so', () => {
    const everywhere = { minX: -10, maxX: 10, minY: -10, maxY: 10 }
    const [placed] = layoutWallTags([tag()], { outlines: [], boxes: [everywhere] }, mpp)
    expect(placed!.clear).toBe(false)
    expect(placed!.at.x).toBeCloseTo(2, 9)
  })
})
