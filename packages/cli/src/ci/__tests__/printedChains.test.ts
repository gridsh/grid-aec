import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { planFacade, planFloors, type FacadeSide } from '@ongrid/floorplan/geometry'
import { said } from '@ongrid/floorplan/messages'
import { COMPASS_SIDES, parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES, readLength, type Display } from '@ongrid/floorplan/types/units'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { facadePicture, pictureFrame } from '@ongrid/viewer/src/picture'
import { facadeFraming } from '@ongrid/viewer/src/picture/facade'
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { ciPlan } from '../../api'
import { floorPicture } from '../../sheet/drawingSheet'
import { drawnPixels } from '../../sheet/sideDrawings'
import { chainFinding, printedClosures } from '../checks/chains'

/**
 * FIX-3: the figures a drawing prints on a chain add up to the overall it prints, on the plans
 * and the elevations of the sample house at 1:100, and grid ci adds the printed figures up too.
 */

const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))

/** The printed figures added up, in metres, to the micrometre. */
const add = (texts: readonly string[]): number => Math.round(texts.reduce((sum, text) => sum + Number(text), 0) * 1e6) / 1e6

interface Drawn {
  readonly id: string
  readonly text: string | null
}

/** Each dimension under `nodes`, with its figure, by the group it is drawn in (`data-chain` and `data-axis` of an elevation's chain). */
function drawnIn(nodes: readonly SvgNode[], group = ''): (Drawn & { readonly group: string })[] {
  return nodes.flatMap((node) => {
    const own = node.attrs['data-part'] === 'facade-chain' ? `${String(node.attrs['data-axis'])}|${String(node.attrs['data-chain'])}` : group
    if (node.attrs['data-part'] !== 'dimension') return drawnIn(node.children.filter((c): c is SvgNode => typeof c !== 'string'), own)
    const texts: string[] = []
    const walk = (n: SvgNode): void => n.children.forEach((c) => typeof c !== 'string' && (c.attrs['data-part'] === 'dimension-text' && texts.push(String(c.children[0])), walk(c)))
    walk(node)
    return [{ id: String(node.attrs['data-id']), text: texts[0] ?? null, group: own }]
  })
}

describe('the sample house at 1:100', () => {
  it('prints every part of every chain on each floor plan, adding up to the printed overall on every side', () => {
    const overall = { bottom: 'overall-width', left: 'overall-height', top: 'overall-width-top', right: 'overall-height-right' }
    for (const floor of planFloors(house)) {
      const drawn = drawnIn(floorPicture(house, { floor: floor.id, look: 'technical' }, pictureFrame(house, { floor: floor.id }), 100).nodes)
      let chains = 0
      for (const [side, id] of Object.entries(overall)) {
        const total = drawn.find((d) => d.id === id)
        expect(total?.text, `${floor.id} ${side}`).toMatch(/^\d+\.\d+$/)
        for (const kind of ['wall', 'opening']) {
          const parts = drawn.filter((d) => new RegExp(`^${kind}-${side}-\\d+$`).test(d.id))
          if (parts.length === 0) continue
          chains++
          expect(parts.filter((d) => d.text === null), `${floor.id} ${kind} ${side}`).toEqual([])
          expect(add(parts.map((d) => d.text!)), `${floor.id} ${kind} ${side}`).toBe(Number(total!.text))
        }
      }
      // Each floor has a walls chain on all four sides, and an openings chain on three or four.
      expect(chains).toBeGreaterThanOrEqual(7)
    }
  })

  it('prints every part of every chain on each elevation, adding up to its printed height and width', () => {
    for (const side of COMPASS_SIDES as readonly FacadeSide[]) {
      const { width, height } = drawnPixels(facadeFraming(planFacade(house, side)), 1 + 2 * FRAME_MARGIN, 100)
      const drawn = drawnIn(facadePicture(house, { side, width, height, look: 'technical', paperScale: 100, dimensions: { openings: true } }).nodes)
      for (const [axis, overall] of [['vertical', 'height'], ['horizontal', 'width']] as const) {
        const total = drawn.filter((d) => d.group === `${axis}|${overall}`)
        expect(total, `${side} ${overall}`).toHaveLength(1)
        for (const kind of ['openings', 'levels']) {
          const parts = drawn.filter((d) => d.group === `${axis}|${kind}`)
          if (parts.length === 0) continue
          expect(parts.filter((d) => d.text === null), `${side} ${axis} ${kind}`).toEqual([])
          expect(add(parts.map((d) => d.text!)), `${side} ${axis} ${kind}`).toBe(Number(total[0]!.text))
        }
      }
    }
  })

  it('passes grid ci with no chain left open, printed or as built', () => {
    const result = ciPlan(house)
    if (!result.ok) throw new Error('ciPlan refused the sample house')
    expect(result.findings.filter((f) => f['code'] === 'dimension/chain-not-closed')).toEqual([])
  })
})

describe('the printed figures grid ci adds up', () => {
  it('close for a 3.275 m part beside another, printed 3.275 each against 6.550', () => {
    // Each printed alone, 3.28 + 3.28 = 6.56 against 6.55: the drawing now prints them so they agree.
    expect(printedClosures([[3.275, 3.275]], 6.55, METRES)).toEqual([{ parts: 6.55, overall: 6.55, closes: true }])
  })

  it('fail where no inch split to a thirty-second makes the parts add up', () => {
    const inch = readLength('1"')
    const feet: Display = { length: 'ft-in', area: 'ft2', decimal: 'point' }
    // Three parts of 0.1671", 0.5013" in all: whole inches print 0" three times against 1",
    // and every finer split up to 1/32" rounds the three parts away from their sum.
    const [closure] = printedClosures([[0.1671 * inch, 0.1671 * inch, 0.1671 * inch]], 0.5013 * inch, feet)
    expect(closure).toEqual({ parts: 0, overall: inch, closes: false })
    const finding = chainFinding(feet, said('ci.thing.building'), [], closure!, 'printed')
    expect(finding.line).toBe(`fail dimension/chain-not-closed The building: printed parts adding up to 0'-0", printed overall 0'-1"; parts adding up to 0'-1"`)
  })
})
