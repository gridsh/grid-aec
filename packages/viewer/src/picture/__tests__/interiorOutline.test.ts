/**
 * SHT-93: an interior elevation drawn to the room's real ceiling: under a steep roof no ink of a
 * face stands above the roof's underside over it; a glazed gable is glass over its whole outline;
 * a face under a flat ceiling is drawn as before.
 */
import { describe, expect, it } from 'vitest'
import { faceTopAt } from '@ongrid/floorplan/geometry/interiorElevation'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg } from '../planSvg'
import { interiorElevationPicture } from '../interiorElevation'
import { TEXT_PX } from '../look'
import type { SvgNode } from '../svgNode'

const outside = (id: string, start: number[], end: number[], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.2, height: 2.4, kind: 'exterior', ...extra })

/**
 * A cabin 8.2 m by 4.2 m on its walls' centre lines under a 50 degree gable, eaves at 2.40 m on
 * the south and north lines, so the underside over a point y metres north of the south line is
 * 2.40 + tan 50° × min(y, 4.2 - y). Its kitchen, the west half, has the glazed west gable, a
 * partition 2.60 m high on the east, a window in the south wall whose head (2.70 m) is over the
 * roof at the wall's inner face (2.40 + 0.10 × tan 50° = 2.52 m), and a tall cupboard (2.80 m)
 * against the west gable in its south corner, where the gable is 2.52 m high.
 */
const cabin = parseFloorPlan({
  floors: [{ id: 'ground', name: 'Ground floor', roof: { shape: 'gable', eaves: 2.4, pitch: 50 } }],
  types: { walls: [{ id: 'glass', name: 'Glazed gable', glazed: true, mullionSpacing: 1, transomSpacing: 1.2 }] },
  walls: [
    outside('s', [0, 0], [8.2, 0]), outside('e', [8.2, 0], [8.2, 4.2]), outside('n', [8.2, 4.2], [0, 4.2]), outside('w', [0, 4.2], [0, 0], { wallType: 'glass' }),
    { id: 'p', start: [4.1, 0], end: [4.1, 4.2], thickness: 0.1, height: 2.6, kind: 'interior' },
  ],
  rooms: [
    { id: 'kitchen', name: 'Kitchen', boundary: ['s', 'p', 'n', 'w'], finishes: { walls: 'White paint', bands: [{ finish: 'Tile', wall: 'n', from: 0.9, height: 0.6 }, { finish: 'Tile', wall: 'w', from: 0.9, height: 0.6 }] } },
    { id: 'bath', name: 'Bath', boundary: ['s', 'e', 'n', 'p'] },
  ],
  openings: [
    { id: 'w1', wall: 's', type: 'window', offset: 1.2, width: 1.2, height: 1.8, sill: 0.9 },
    { id: 'd1', wall: 'p', type: 'door', offset: 2.8, width: 0.8, height: 2.1 },
  ],
  items: [
    { id: 'run', kind: 'kitchen-run', at: [2.0, 3.8], size: [2.4, 0.6], height: 0.9 },
    { id: 'tall', kind: 'storage', at: [0.4, 0.5], size: [0.6, 0.6], height: 2.8 },
  ],
})

/** The drawing writes its lengths to four figures: half a millimetre on a face a few metres high. */
const ROUNDING = 0.0005
const TAN = Math.tan((50 * Math.PI) / 180)
const underside = (y: number): number => 2.4 + TAN * Math.min(y, 4.2 - y)
/** Where a point `u` along each face of the kitchen stands, north of the south line. */
const northOf: Record<string, (u: number) => number> = { west: (u) => 0.1 + u, north: () => 4.1, east: (u) => 4.1 - u, south: () => 0.1 }

/** Every point of ink of the face, in its terms (u, height): the dimension chains and the title are not the face's. */
function inkOf(nodes: readonly SvgNode[], mpp: number): { u: number; z: number; part: string }[] {
  const found: { u: number; z: number; part: string }[] = []
  const walk = (node: SvgNode, part: string): void => {
    const own = typeof node.attrs['data-part'] === 'string' ? (node.attrs['data-part'] as string) : part
    if (own === 'interior-dimensions' || own === 'interior-title') return
    const a = (name: string): number => Number(node.attrs[name])
    if (node.tag === 'rect') {
      for (const [u, y] of [[a('x'), a('y')], [a('x') + a('width'), a('y') + a('height')]] as const) found.push({ u, z: -y, part: own })
    } else if (node.tag === 'line') {
      found.push({ u: a('x1'), z: -a('y1'), part: own }, { u: a('x2'), z: -a('y2'), part: own })
    } else if (node.tag === 'path') {
      const numbers = String(node.attrs.d).match(/-?\d+(\.\d+)?(e-?\d+)?/g)!.map(Number)
      for (let i = 0; i + 1 < numbers.length; i += 2) found.push({ u: numbers[i]!, z: -numbers[i + 1]!, part: own })
    } else if (node.tag === 'g' && typeof node.attrs.transform === 'string') {
      // Words: their middle at the point, half a line above and below it.
      const [u, y] = node.attrs.transform.match(/translate\(([-\d.e]+) ([-\d.e]+)\)/)!.slice(1).map(Number) as [number, number]
      found.push({ u, z: -y + (TEXT_PX.dimension / 2) * mpp, part: own })
      return
    }
    for (const child of node.children) if (typeof child !== 'string') walk(child, own)
  }
  for (const node of nodes) walk(node, '')
  return found
}

describe('an interior elevation under a steep roof (SHT-93)', () => {
  it('puts no ink of any face of the kitchen above the roof\'s underside over it', () => {
    for (const way of ['north', 'east', 'south', 'west']) {
      const picture = interiorElevationPicture(cabin, 'kitchen', way, { look: 'technical' })
      const mpp = picture.view.width / picture.width
      const ink = inkOf(picture.nodes, mpp)
      expect(ink.length).toBeGreaterThan(4)
      // The drawing writes four figures: within half a millimetre.
      for (const p of ink) {
        expect(p.z, `${way} ${p.part} at u ${p.u}`).toBeLessThanOrEqual(underside(northOf[way]!(p.u)) + ROUNDING)
        expect(p.z, `${way} ${p.part} at u ${p.u}`).toBeLessThanOrEqual(faceTopAt(picture.elevation.topLine, p.u) + ROUNDING)
      }
    }
  })

  it('cuts the window whose head is over the eaves to the face, and the tall cupboard to the gable', () => {
    const south = pictureToSvg(interiorElevationPicture(cabin, 'kitchen', 'south', { look: 'technical' }))
    expect(south).toMatch(/<rect data-part="interior-opening" data-id="w1" data-type="window" x="[\d.]+" y="-2\.519" width="1\.2" height="1\.619"/)
    const west = interiorElevationPicture(cabin, 'kitchen', 'west', { look: 'technical' })
    const tall = west.elevation.items.find((i) => i.id === 'tall')!
    expect(tall.top).toBeCloseTo(2.8, 9)
    expect(pictureToSvg(west)).toMatch(/data-part="interior-item" data-id="tall"[^>]*><path d="M /)
  })

  it('draws the glazed west gable as glass over its whole outline, its members over it, and no band on it', () => {
    const picture = interiorElevationPicture(cabin, 'kitchen', 'west', { look: 'technical' })
    const svg = pictureToSvg(picture)
    // The gable: 4.00 m between the eaves walls' inner faces, 2.52 m at its ends, 2.40 + 2.10 × tan 50° = 4.90 m at the apex.
    const outline = picture.elevation.outline.map((p) => [Number(p.x.toFixed(3)), Number(p.y.toFixed(3))])
    expect(outline).toEqual([[0, 0], [4, 0], [4, 2.519], [2, 4.903], [0, 2.519]])
    expect(picture.elevation.glass.map((g) => g.outline.map((p) => [Number(p.x.toFixed(3)), Number(p.y.toFixed(3))]))).toEqual([outline])
    expect(svg).toContain('data-part="interior-glass"')
    expect(svg.match(/data-part="interior-mullion"/g)).toHaveLength(3)
    expect(svg.match(/data-part="interior-transom"/g)).toHaveLength(4)
    expect(svg).not.toContain('data-part="interior-band"')
    expect(svg).toMatch(/<path data-part="interior-outline" d="M 0 0 L 4 0 L 4 -2\.519 L 2 -4\.903 L 0 -2\.519 Z"/)
  })

  it('stands the gable\'s height chain at its low end and the peak\'s beside the apex', () => {
    const picture = interiorElevationPicture(cabin, 'kitchen', 'west', { look: 'technical' })
    const svg = pictureToSvg(picture)
    expect(svg.match(/data-chain="height"/g)).toHaveLength(1)
    expect(svg.match(/data-chain="peak"/g)).toHaveLength(1)
    expect(svg).toContain('2.52')
    expect(svg).toContain('4.90')
  })

  it('draws the same plan to the same bytes twice', () => {
    for (const way of ['north', 'east', 'south', 'west']) {
      expect(pictureToSvg(interiorElevationPicture(cabin, 'kitchen', way, { look: 'technical' }))).toBe(pictureToSvg(interiorElevationPicture(cabin, 'kitchen', way, { look: 'technical' })))
    }
  })
})

describe('an interior elevation under a flat ceiling (SHT-93)', () => {
  const kitchen = parseFloorPlan({
    walls: [outside('s', [0, 0], [4, 0], { height: 2.7 }), outside('e', [4, 0], [4, 3], { height: 2.7 }), outside('n', [4, 3], [0, 3], { height: 2.7 }), outside('w', [0, 3], [0, 0], { height: 2.7 })],
    rooms: [{ id: 'kitchen', name: 'Kitchen', boundary: ['s', 'e', 'n', 'w'], height: 2.5 }],
    openings: [{ id: 'w1', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.1, sill: 1.0 }],
  })

  it('is drawn in rectangles, its face, its outline and its window, with no glass and no peak chain', () => {
    const svg = pictureToSvg(interiorElevationPicture(kitchen, 'kitchen', 'east', { look: 'technical' }))
    expect(svg).toMatch(/<rect data-part="interior-face" data-room="kitchen" x="0" y="-2\.5" width="2\.8" height="2\.5"/)
    expect(svg).toMatch(/<rect data-part="interior-outline" x="0" y="-2\.5" width="2\.8" height="2\.5"/)
    expect(svg).toMatch(/<rect data-part="interior-opening" data-id="w1"/)
    expect(svg).not.toContain('<path data-part="interior-')
    expect(svg).not.toContain('interior-glass')
    expect(svg).not.toContain('data-chain="peak"')
  })
})
