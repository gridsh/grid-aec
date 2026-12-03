/**
 * SHT-35: an elevation draws each wall face in its material, as the plan hatches it: the brick
 * face with its courses, toned on the screen and in ink alone on paper, and a key under it naming
 * each material drawn. A plan whose walls name no material draws neither.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture, facadeToSvg } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground', ...extra })

const house = (types: Record<string, unknown> | null): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [8, 0], { wallType: 'brick' }), wall('e', [8, 0], [8, 6], { wallType: 'render' }), wall('n', [8, 6], [0, 6], { wallType: 'brick' }), wall('w', [0, 6], [0, 0], { wallType: 'brick' })],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'front', wall: 's', type: 'door', offset: 3.5, width: 1, height: 2.1 }],
    ...(types === null ? {} : { types }),
  })

const BRICK = { walls: [{ id: 'brick', name: 'Facing brick', material: 'Red facing brick' }, { id: 'render', name: 'Render', material: 'Lime render' }] }

const tags = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const faceOf = (svg: string, id: string): string => new RegExp(`<g data-part="facade-face"[^>]*data-wall="${id}"[^>]*>.*?</g>`, 's').exec(svg)![0]

describe('wall materials on an elevation (SHT-35)', () => {
  it('draws the brick face with its courses, under its openings, and keys the material', () => {
    const svg = facadeToSvg(house(BRICK), { side: 'south', look: 'technical' })
    const patterns = tags(svg, 'facade-material')
    expect(patterns).toHaveLength(1)
    expect(patterns[0]).toContain('data-material="Red facing brick"')
    expect(patterns[0]).toContain('data-family="brick"')
    // The pattern is the face's, drawn after its fill and before its door.
    const face = faceOf(svg, 's')
    expect(face.indexOf('data-part="facade-material"')).toBeLessThan(face.indexOf('data-part="facade-opening"'))
    // The key names it, in the plan key's words, with its pattern as the swatch.
    expect(svg).toContain('Wall: Red facing brick')
    expect(svg).not.toContain('Wall: Lime render')
    expect(tags(svg, 'key-swatch').length).toBeGreaterThanOrEqual(1)
  })

  it('tones a face of a material on the screen, and keeps paper black on white', () => {
    const plan = house(BRICK)
    const screen = facadeToSvg(plan, { side: 'east', look: 'working' })
    expect(tags(screen, 'facade-material')[0]).toContain('data-family="render"')
    expect(faceOf(screen, 'e')).toContain('fill="#f5f2ea"')
    expect(screen).toContain('Wall: Lime render')
    const paper = facadeToSvg(plan, { side: 'east', look: 'technical' })
    expect(faceOf(paper, 'e')).not.toContain('#f5f2ea')
  })

  it('draws no pattern and adds no key when the walls name no material', () => {
    const picture = facadePicture(house(null), { side: 'south', look: 'technical' })
    expect(picture.key).toBeNull()
    expect(tags(facadeToSvg(house(null), { side: 'south', look: 'technical' }), 'facade-material')).toEqual([])
  })

  it('puts the key under the title band of an elevation drawn at a scale', () => {
    const plain = facadePicture(house(null), { side: 'south', look: 'technical', paperScale: 100, heading: { scale: 100 } })
    const keyed = facadePicture(house(BRICK), { side: 'south', look: 'technical', paperScale: 100, heading: { scale: 100 } })
    expect(keyed.key!.height).toBeGreaterThan(plain.key!.height)
  })
})
