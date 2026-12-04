/**
 * SHT-33: an elevation's dimension chains drawn: up its left side past the level marks there,
 * under the ground line with the caption under them, inside the picture, and only when asked.
 */
import { describe, expect, it } from 'vitest'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { pictureToSvg } from '../planSvg'
import { facadePicture } from '../facade'
import type { SvgNode } from '../svgNode'

function all(nodes: readonly SvgNode[], part: string): SvgNode[] {
  return nodes.flatMap((node) => [...(node.attrs['data-part'] === part ? [node] : []), ...all(node.children.filter((c): c is SvgNode => typeof c !== 'string'), part)])
}

const lineOf = (c: SvgNode) => all([c], 'dimension-line')[0]!.attrs
const captionY = (nodes: readonly SvgNode[]): number => Number(String(all(nodes, 'facade-caption')[0]!.attrs['transform']).match(/translate\([-\d.]+ ([-\d.]+)/)![1])

describe.each(['working', 'technical'] as const)('the chains of an elevation in the %s look', (look) => {
  const picture = facadePicture(twoFloorHouse(), { side: 'south', look, dimensions: {} })
  const chains = all(picture.nodes, 'facade-chain')

  it('draws each chain the facade has, a dimension per figure', () => {
    expect(chains.map((c) => `${c.attrs['data-axis']} ${c.attrs['data-chain']}`)).toEqual(['vertical levels', 'vertical height', 'horizontal width'])
    chains.forEach((c, i) => expect(all([c], 'dimension')).toHaveLength(picture.chains[i]!.dimensions.length))
  })

  it('stands the vertical chains left of the building, nearest first, and the width under the ground, all inside the picture', () => {
    const { view, facade } = picture
    const xs = chains.slice(0, 2).map((c) => Number(lineOf(c)['x1']))
    expect(xs[0]!).toBeLessThan(facade.extent!.u0)
    expect(xs[1]!).toBeLessThan(xs[0]!)
    expect(xs[1]!).toBeGreaterThan(view.x)
    const under = -Number(lineOf(chains[2]!)['y1'])
    expect(under).toBeLessThan(facade.ground.level)
    // The caption stands under the chain, and both inside the picture.
    expect(captionY(picture.nodes)).toBeGreaterThan(-under)
    expect(captionY(picture.nodes)).toBeLessThan(view.y + view.height)
  })

  it('writes the figures', () => {
    const svg = pictureToSvg(picture)
    for (const figure of ['5.90', '2.95']) expect(svg).toContain(`>${figure}</text>`)
  })
})

it('draws no chain unless asked, and frames the facade closer without them', () => {
  const on = facadePicture(twoFloorHouse(), { side: 'south', look: 'technical', dimensions: {} })
  const off = facadePicture(twoFloorHouse(), { side: 'south', look: 'technical' })
  expect(off.chains).toEqual([])
  expect(all(off.nodes, 'facade-chain')).toEqual([])
  expect(all(off.nodes, 'dimension')).toEqual([])
  expect(off.view.width).toBeLessThan(on.view.width)
})

it('adds the doors\' and windows\' chains nearest the building when asked', () => {
  const picture = facadePicture(twoFloorHouse(), { side: 'south', look: 'technical', dimensions: { openings: true } })
  const kinds = all(picture.nodes, 'facade-chain').map((c) => `${c.attrs['data-axis']} ${c.attrs['data-chain']}`)
  expect(kinds).toEqual(['vertical openings', 'vertical levels', 'vertical height', 'horizontal openings', 'horizontal width'])
})
