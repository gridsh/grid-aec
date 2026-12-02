import { describe, expect, it } from 'vitest'
import { hatchesToldApart, MATERIAL_HATCHES } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { LOOK_NAMES, LOOKS, TECHNICAL_LOOK } from '../look'
import { planToSvg } from '../planSvg'

/**
 * VEW-120: a detailed drawing's wall materials told apart on thin walls, and its key listing only
 * what is drawn: no fill a hatched wall is not drawn in, no material only a low wall has.
 */

/**
 * Two rooms, 6 by 4: block outside walls and a 100 mm stud partition between them, both 100 mm
 * thin, and a low garden-height wall of brick outside.
 */
function plan(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    types: {
      walls: [
        { id: 'block', name: 'Block wall', material: 'Block' },
        { id: 'stud', name: 'Stud partition', material: 'Plasterboard' },
        { id: 'brick', name: 'Brick wall', material: 'Brick' }
      ]
    },
    walls: [
      { id: 'w1', start: [0, 0], end: [6, 0], thickness: 0.1, height: 2.7, kind: 'exterior', wallType: 'block' },
      { id: 'w2', start: [6, 0], end: [6, 4], thickness: 0.1, height: 2.7, kind: 'exterior', wallType: 'block' },
      { id: 'w3', start: [6, 4], end: [0, 4], thickness: 0.1, height: 2.7, kind: 'exterior', wallType: 'block' },
      { id: 'w4', start: [0, 4], end: [0, 0], thickness: 0.1, height: 2.7, kind: 'exterior', wallType: 'block' },
      { id: 'w5', start: [3, 0], end: [3, 4], thickness: 0.1, height: 2.7, kind: 'partition', wallType: 'stud' },
      { id: 'w6', start: [-2, -2], end: [8, -2], thickness: 0.2, height: 0.6, kind: 'interior', wallType: 'brick' }
    ],
    rooms: [
      { id: 'r1', name: 'Living', boundary: ['w1', 'w5', 'w3', 'w4'] },
      { id: 'r2', name: 'Bedroom', boundary: ['w1', 'w2', 'w3', 'w5'] }
    ],
    openings: []
  })
}

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]
const keyWords = (svg: string): string[] => [...svg.matchAll(/<g data-part="key-entry"[^>]*>.*?<text[^>]*>([^<]*)<\/text><\/g>/g)].map((m) => m[1]!)

/** The directions of a path's lines, in whole degrees from 0 to 179, each once. */
function directions(d: string): number[] {
  const out = new Set<number>()
  for (const m of d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)) {
    const [x1, y1, x2, y2] = m.slice(1).map(Number) as [number, number, number, number]
    out.add(((Math.round((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI) % 180) + 180) % 180)
  }
  return [...out].sort((a, b) => a - b)
}

describe('wall materials told apart (VEW-120)', () => {
  it('gives every look with detail hatches that each read apart on a thin wall', () => {
    for (const name of LOOK_NAMES) {
      const hatches = LOOKS[name].detail?.hatches ?? []
      for (const [i, a] of hatches.entries()) for (const b of hatches.slice(i + 1)) expect(hatchesToldApart(a, b), name).toBe(true)
    }
    expect(TECHNICAL_LOOK.detail?.hatches).toBe(MATERIAL_HATCHES)
  })

  it('hatches two materials on 100 mm walls one way and crossed, never as mirror images', () => {
    const svg = planToSvg(plan(), { look: 'technical', paperScale: 50, show: { key: false } })
    const hatch = (wall: string): string => attr(tagsOf(svg, 'wall-hatch').find((tag) => attr(tag, 'data-wall') === wall)!, 'd')!
    // Block one family of diagonals; plasterboard both.
    expect(directions(hatch('w1'))).toEqual([135])
    expect(directions(hatch('w5'))).toEqual([45, 135])
    // The low brick wall is drawn as a line, never hatched.
    expect(tagsOf(svg, 'wall-hatch').map((tag) => attr(tag, 'data-wall'))).not.toContain('w6')
  })
})

describe('the key of a hatched drawing (VEW-120)', () => {
  it('lists each hatched material, and no fill of a kind whose walls are all drawn hatched', () => {
    const words = keyWords(planToSvg(plan(), { look: 'technical', paperScale: 50 }))
    expect(words).toEqual(expect.arrayContaining(['Wall: Block', 'Wall: Plasterboard']))
    expect(words).not.toContain('Outside wall')
    expect(words).not.toContain('Partition')
  })

  it('lists no material that only a low wall has, and no fill for the low wall', () => {
    const words = keyWords(planToSvg(plan(), { look: 'technical', paperScale: 50 }))
    expect(words).not.toContain('Wall: Brick')
    expect(words).not.toContain('Inside wall')
  })

  it('keys the kinds by their fills when the drawing is not hatched', () => {
    const words = keyWords(planToSvg(plan(), { look: 'technical', paperScale: 100, show: { key: true } }))
    expect(words).toEqual(expect.arrayContaining(['Outside wall', 'Partition']))
    expect(words.some((word) => word.startsWith('Wall: '))).toBe(false)
  })

  it('draws a close or a wide hatch\'s swatch at its own spacing', () => {
    const swatch = (hatches: typeof MATERIAL_HATCHES): number => {
      const look = { ...TECHNICAL_LOOK, detail: { ...TECHNICAL_LOOK.detail!, hatches } }
      const svg = planToSvg(plan(), { look, paperScale: 50 })
      const entry = svg.match(/<g data-part="key-entry"[^>]*>(?:(?!<\/g><\/g>).)*?Wall: Block/)![0]
      return (entry.match(/stroke-width="0.75"[^>]*d="([^"]*)"|d="([^"]*)"[^>]*stroke-width="0.75"/)?.slice(1).find(Boolean) ?? '').split('M').length - 1
    }
    expect(swatch([{ angles: [45], spacing: 0.5 }])).toBeGreaterThan(swatch([{ angles: [45], spacing: 1 }]))
  })
})
