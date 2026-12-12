import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { readLength, type Display } from '@ongrid/floorplan/types/units'
import { lineFigures, spanChainLines } from '../chainFigures'
import { TEXT_PX } from '../look'
import { planPicture } from '../planSvg'
import type { SvgNode } from '../svgNode'

/**
 * FIX-3: a chain's printed figures add up to its printed overall. Its parts and the overall of
 * their line are printed together with the fewest digits at which they add up, and a figure with
 * no room between its ticks is led out beside the chain, never left off.
 */

const add = (texts: readonly string[]): number => Math.round(texts.reduce((sum, text) => sum + Number(text), 0) * 1e6) / 1e6

describe('the figures of a chain', () => {
  it('print a 3.275 m part beside another to the millimetre, so they add up to the overall', () => {
    // Each alone prints 3.28: 6.56 against an overall of 6.55.
    const shown = lineFigures([[3.275, 3.275]], 6.55, null)
    expect(shown).toEqual({ parts: [['3.275', '3.275']], overall: '6.550', adds: true })
    expect(add(shown.parts[0]!)).toBe(Number(shown.overall))
  })

  it('keep two decimals where the parts add up at two', () => {
    expect(lineFigures([[1.2, 0.9, 2.4, 0.9, 1.2]], 6.6, null)).toEqual({ parts: [['1.20', '0.90', '2.40', '0.90', '1.20']], overall: '6.60', adds: true })
  })

  it('print every chain of a line with the digits the one that needs most takes', () => {
    const shown = lineFigures([[3.275, 3.275], [1, 5.55]], 6.55, null)
    expect(shown.parts).toEqual([['3.275', '3.275'], ['1.000', '5.550']])
    expect(shown.overall).toBe('6.550')
  })

  it('split the inch finer in feet and inches: two 6 1/2" parts against 1\'-1"', () => {
    const inch = readLength('1"')
    const feet: Display = { length: 'ft-in', area: 'ft2', decimal: 'point' }
    // To the whole inch each prints 7", 14" against 13".
    expect(lineFigures([[6.5 * inch, 6.5 * inch]], 13 * inch, feet)).toEqual({ parts: [[`0'-6 1/2"`, `0'-6 1/2"`]], overall: `1'-1"`, adds: true })
  })

  it('write the decimal comma of a display that asks for it', () => {
    const comma: Display = { length: 'm', area: 'm2', decimal: 'comma' }
    expect(lineFigures([[3.275, 3.275]], 6.55, comma)).toEqual({ parts: [['3,275', '3,275']], overall: '6,550', adds: true })
  })

  it('pair the chains of a section that span the same stretch, with no overall drawn', () => {
    const dim = (from: number, to: number) => ({ id: '', kind: 'length' as const, from: { x: 0, y: from }, to: { x: 0, y: to }, value: to - from, normal: { x: -1, y: 0 }, offset: 0, labelAt: { x: 0, y: (from + to) / 2 }, measuredTo: ['face', 'face'] as const })
    const detail = { axis: 'vertical' as const, dimensions: [dim(0, 0.9), dim(0.9, 2.1), dim(2.1, 2.85), dim(2.85, 5.7)] }
    const levels = { axis: 'vertical' as const, dimensions: [dim(0, 2.85), dim(2.85, 5.7)] }
    const overall = { axis: 'vertical' as const, dimensions: [dim(-0.15, 5.7)] }
    const lines = spanChainLines([detail, levels, overall])
    expect(lines).toHaveLength(1)
    expect(lines[0]!.chains).toEqual([detail, levels])
    expect(lines[0]!.overall).toBeNull()
    expect(lines[0]!.span).toBeCloseTo(5.7, 9)
  })
})

/**
 * A house 6.79 m across its outer faces, its outside walls 0.12 m thick and a thin inside wall
 * (0.10 m) halfway: the walls chain below it is 0.12, 3.225, 0.10, 3.225 and 0.12 m (SHT-92:
 * the inside wall at both its faces; before, at its centre line, 0.12, 3.275, 3.275 and 0.12).
 */
function house(): FloorPlan {
  const outside = { thickness: 0.12, height: 2.7, kind: 'exterior' as const }
  return {
    version: '1',
    units: 'm',
    walls: [
      { id: 'w1', start: [0, 0], end: [6.67, 0], ...outside },
      { id: 'w2', start: [6.67, 0], end: [6.67, 4], ...outside },
      { id: 'w3', start: [6.67, 4], end: [0, 4], ...outside },
      { id: 'w4', start: [0, 4], end: [0, 0], ...outside },
      { id: 'w5', start: [3.335, 0], end: [3.335, 4], thickness: 0.1, height: 2.7, kind: 'interior' }
    ],
    rooms: [
      { id: 'r1', name: 'Living', boundary: ['w1', 'w5', 'w3', 'w4'] },
      { id: 'r2', name: 'Kitchen', boundary: ['w1', 'w2', 'w3', 'w5'] }
    ],
    openings: [{ id: 'o2', wall: 'w5', type: 'door', offset: 1.5, width: 0.8, height: 2.1, sill: 0 }]
  }
}

/** Metres a pixel of a drawing on paper at 1:100: 2.5 mm of paper to a figure's 11 pixels. */
const AT_100 = ((2.5 / TEXT_PX.dimension) * 100) / 1000

/** The plan drawn in the technical look at 1:100, its pixels as many as its frame at that scale takes. */
function at100(plan: FloorPlan) {
  const first = planPicture(plan, { look: 'technical', paperScale: 100 })
  const width = Math.round(first.view.width / AT_100)
  return planPicture(plan, { look: 'technical', paperScale: 100, width })
}

/** Each dimension drawn: its id, its figure and whether it is led out. */
function dimensions(nodes: readonly SvgNode[]): { id: string; text: string | null; led: boolean }[] {
  return nodes.flatMap((node) => {
    if (node.attrs['data-part'] !== 'dimension') return dimensions(node.children.filter((c): c is SvgNode => typeof c !== 'string'))
    const parts: SvgNode[] = []
    const walk = (n: SvgNode): void => n.children.forEach((c) => typeof c !== 'string' && (parts.push(c), walk(c)))
    walk(node)
    const text = parts.find((p) => p.attrs['data-part'] === 'dimension-text')
    return [{ id: String(node.attrs['data-id']), text: text === undefined ? null : String(text.children[0]), led: parts.some((p) => p.attrs['data-part'] === 'dimension-leader') }]
  })
}

describe('a chain drawn at 1:100', () => {
  const picture = at100(house())
  const drawn = dimensions(picture.nodes)
  const bottom = drawn.filter((d) => /^wall-bottom-\d+$/.test(d.id))

  it('is drawn at 1:100', () => {
    expect(picture.view.width / picture.width).toBeCloseTo(AT_100, 3)
  })

  it('gives a 0.12 m wall its figure, led out beside the chain', () => {
    expect(bottom.map((d) => d.text)).toEqual(['0.120', '3.225', '0.100', '3.225', '0.120'])
    expect(bottom[0]!.led).toBe(true)
    expect(bottom[2]!.led).toBe(true)
    expect(bottom[4]!.led).toBe(true)
    expect(bottom[1]!.led).toBe(false)
  })

  it('prints parts that add up to the printed overall on every side', () => {
    const overall = { bottom: 'overall-width', left: 'overall-height', top: 'overall-width-top', right: 'overall-height-right' }
    for (const [side, id] of Object.entries(overall)) {
      const total = drawn.find((d) => d.id === id)
      if (total === undefined) continue
      for (const kind of ['wall', 'opening']) {
        const parts = drawn.filter((d) => new RegExp(`^${kind}-${side}-\\d+$`).test(d.id))
        if (parts.length === 0) continue
        expect(parts.every((d) => d.text !== null)).toBe(true)
        expect(add(parts.map((d) => d.text!))).toBe(Number(total.text))
      }
    }
    expect(drawn.find((d) => d.id === 'overall-width')!.text).toBe('6.790')
  })
})
