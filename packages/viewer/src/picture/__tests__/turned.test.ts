import { describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg, planPicture } from '../planSvg'
import { turnDegrees, turnedPicture, turnedSize } from '../turned'
import type { SvgChild, SvgNode } from '../svgNode'

/** VEW-122: a floor picture turned on the page, its text upright and its north arrow in the corner. */

const texts = (nodes: readonly SvgChild[]): SvgNode[] =>
  nodes.flatMap((node) => (typeof node === 'string' ? [] : node.tag === 'text' ? [node] : texts(node.children)))

const withNorth = (): FloorPlan => ({ ...flat(), north: 30 })

describe('a picture turned on the page', () => {
  it('reads a turn of any size as degrees from 0 up to 360', () => {
    expect(turnDegrees(90)).toBe(90)
    expect(turnDegrees(-90)).toBe(270)
    expect(turnDegrees(720)).toBe(0)
    expect(turnedSize(4, 2, 90)).toEqual({ width: 2, height: 4 })
  })

  it('is the picture itself at no turn', () => {
    const picture = planPicture(flat(), {})
    expect(turnedPicture(picture, 0)).toBe(picture)
    expect(turnedPicture(picture, 360)).toBe(picture)
  })

  it('swaps the view\'s sides on a quarter turn, at the same scale', () => {
    const picture = planPicture(flat(), {})
    const turned = turnedPicture(picture, 90)
    const scale = picture.width / picture.view.width
    expect(turned.width / turned.view.width).toBeCloseTo(scale, 3)
    expect(turned.view.width).toBeCloseTo(picture.view.height, 1)
    expect(turned.view.height).toBeCloseTo(picture.view.width, 1)
    // The same middle.
    expect(turned.view.x + turned.view.width / 2).toBeCloseTo(picture.view.x + picture.view.width / 2, 4)
    expect(turned.view.y + turned.view.height / 2).toBeCloseTo(picture.view.y + picture.view.height / 2, 4)
    expect(turned.nodes[0]!.attrs['transform']).toMatch(/^rotate\(-90 /)
  })

  it('keeps the width the key was laid out for when asked', () => {
    const picture = planPicture(flat(), {})
    const turned = turnedPicture(picture, 90, { keepWidth: true })
    expect(turned.width).toBeGreaterThanOrEqual(picture.width)
    expect(turned.width / turned.view.width).toBeCloseTo(picture.width / picture.view.width, 3)
  })

  it('turns every text back about its own anchor, so it keeps its angle on the page', () => {
    const picture = planPicture(flat(), {})
    const before = texts(picture.nodes)
    const after = texts(turnedPicture(picture, 180).nodes)
    expect(after.length).toBe(before.length)
    expect(before.length).toBeGreaterThan(0)
    for (const text of after) expect(String(text.attrs['transform'])).toMatch(/rotate\(180 [-\d.e]+ [-\d.e]+\)$/)
  })

  it('keeps the north arrow in the top right corner, turned with the drawing', () => {
    const picture = planPicture(withNorth(), {})
    expect(picture.nodes.some((node) => node.attrs['data-part'] === 'north-arrow')).toBe(true)
    const turned = turnedPicture(picture, 90)
    const arrow = turned.nodes.find((node) => node.attrs['data-part'] === 'north-arrow-turned')!
    expect(arrow).toBeDefined()
    expect(String(arrow.attrs['transform'])).toMatch(/rotate\(-90 /)
    // Not inside the turned drawing.
    expect(JSON.stringify(turned.nodes[0])).not.toContain('"north-arrow"')
    const svg = pictureToSvg(turned)
    expect(svg).toContain(`viewBox="${turned.view.x} ${turned.view.y} ${turned.view.width} ${turned.view.height}"`)
  })
})
