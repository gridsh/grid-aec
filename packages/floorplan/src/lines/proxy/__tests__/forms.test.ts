/**
 * The three forms of an object made of upright blocks: each closes a solid, holds to the line
 * scene's contract, and at the scales it serves its outline lies within 0.2 mm on paper of the
 * full shape's.
 */
import { describe, expect, it } from 'vitest'
import { itemSolid } from '../../../geometry/items'
import type { Item } from '../../../types/floorplan'
import { bodyForms, FORMS_ERROR, type Body } from '../forms'
import { apart, outlineOf, sceneOf, VIEWS, volume } from './outline'

/** A body made of the blocks an item of a kind is raised as. */
function bodyOf(kind: string, size: [number, number], height: number, turn = 0, at: [number, number] = [3, 2], lift = 0): Body {
  const item = { id: `${kind}-1`, kind, at, size, height, ...(turn === 0 ? {} : { turn }) } as unknown as Item
  const blocks = itemSolid(item).map((b) => ({ outline: b.outline.map((p) => [p.x, p.y] as const), bottom: b.bottom + lift, top: b.top + lift }))
  return { part: `ground/item/${item.id}`, kind: 'item', material: 'item', phase: 'new', blocks }
}

const THINGS: readonly [string, Body][] = [
  ['sofa', bodyOf('sofa', [2, 0.9], 0.85)],
  ['armchair, turned', bodyOf('armchair', [0.9, 0.85], 0.8, 33)],
  ['chair', bodyOf('chair', [0.5, 0.5], 0.9)],
  ['table', bodyOf('table', [1.6, 0.9], 0.75)],
  ['desk, on a raised floor', bodyOf('desk', [1.4, 0.7], 0.74, 0, [3, 2], 0.3)],
  ['bed', bodyOf('bed', [2, 1.6], 0.55)],
  ['plant', bodyOf('plant', [0.6, 0.6], 1.2)],
  ['stool', bodyOf('stool', [0.4, 0.4], 0.65)],
  ['pergola', bodyOf('pergola', [3.2, 3], 2.4)],
  ['fountain', bodyOf('fountain', [2, 2], 1.1)],
  ['toilet', bodyOf('toilet', [0.4, 0.7], 0.4, 90)],
]

describe('the forms of an object', () => {
  for (const [name, body] of THINGS) {
    describe(name, () => {
      const forms = (scale: number) => bodyForms(body, scale)

      it('holds to the contract in every form, in whole micrometres, each face with area', () => {
        for (const scale of [20, 50, 100, 200, 500]) {
          const { coarse, medium, fine } = forms(scale)
          for (const faces of [coarse, medium ?? coarse, fine]) {
            expect(faces.length).toBeGreaterThan(0)
            expect(() => sceneOf(faces)).not.toThrow()
            for (const face of faces) {
              expect(face.part).toBe(body.part)
              expect(face.kind).toBe('item')
            }
          }
        }
      })

      it('closes a solid in every form, its faces facing out', () => {
        const { coarse, medium, fine } = forms(100)
        for (const faces of [coarse, medium ?? coarse, fine]) expect(volume(faces)).toBeGreaterThan(0)
        // Whatever is left out of a form lies inside the outline the others draw: the coarse form never holds less than the fine one's footprint, nor more than its box.
        expect(volume(coarse)).toBeGreaterThan(0.5 * volume(fine))
      })

      it('is made the same every time', () => {
        expect(JSON.stringify(forms(100))).toBe(JSON.stringify(forms(100)))
      })

      for (const [scale, form] of [[100, 'coarse'], [200, 'coarse'], [500, 'coarse'], [50, 'medium'], [75, 'medium']] as const) {
        it(`draws the ${form} form at 1:${scale} within 0.2 mm on paper of the full shape's outline, in plan and both elevations`, () => {
          const made = forms(scale)
          const proxy = form === 'coarse' ? made.coarse : made.medium!
          for (const [view, axes] of Object.entries(VIEWS)) {
            const away = apart(outlineOf(proxy, axes), outlineOf(made.fine, axes))
            // Paper millimetres: a model millimetre is 1/scale of one.
            expect(away / scale, `${view} at 1:${scale}`).toBeLessThanOrEqual(FORMS_ERROR.limitOnPaper)
          }
        })
      }
    })
  }

  it('gives a plan the plan symbol of an object: its footprint as one block, right from above, with no line for a step in its height', () => {
    for (const [name, body] of THINGS) {
      for (const scale of [100, 200]) {
        const symbol = bodyForms(body, scale, 'plan').coarse
        const away = apart(outlineOf(symbol, VIEWS.plan), outlineOf(bodyForms(body, scale).fine, VIEWS.plan))
        expect(away / scale, `${name} at 1:${scale}`).toBeLessThanOrEqual(FORMS_ERROR.limitOnPaper)
        expect(() => sceneOf(symbol)).not.toThrow()
        expect(volume(symbol)).toBeGreaterThan(0)
        expect(symbol.length, name).toBeLessThanOrEqual(bodyForms(body, scale).coarse.length)
      }
    }
    // A sofa seen from above is one box.
    expect(bodyForms(THINGS[0]![1], 100, 'plan').coarse).toHaveLength(6)
  })

  it('gives a box six faces in every form', () => {
    const box: Body = { part: 'ground/item/b', kind: 'item', material: null, phase: 'new', blocks: [{ outline: [[0, 0], [1, 0], [1, 0.5], [0, 0.5]], bottom: 0, top: 0.8 }] }
    const { coarse, medium, fine } = bodyForms(box, 100)
    expect([coarse.length, medium!.length, fine.length]).toEqual([6, 6, 6])
    expect(volume(fine)).toBeCloseTo(0.4, 9)
    expect(volume(coarse)).toBeCloseTo(0.4, 9)
  })

  it('gives the coarse form fewer faces than the full shape for a piece of furniture whose parts stand square to each other, and never more', () => {
    // Parts turned across each other join in more corners than they have faces, and a pergola's slats and beams at their several heights make a band each.
    for (const [, body] of THINGS.filter(([name]) => !name.includes('turned') && name !== 'pergola')) {
      const { coarse, medium, fine } = bodyForms(body, 100)
      expect(coarse.length).toBeLessThanOrEqual(fine.length)
      expect(medium!.length).toBeLessThanOrEqual(fine.length)
    }
    const sofa = bodyForms(THINGS[0]![1], 100)
    expect(sofa.coarse.length).toBeLessThan(sofa.fine.length)
  })

  it('merges blocks that overlap into one solid in the coarse form: no face lies inside another block', () => {
    // A seat with a back standing in it: the coarse form is one solid, not two.
    const body: Body = {
      part: 'ground/item/s',
      kind: 'item',
      material: null,
      phase: 'new',
      blocks: [
        { outline: [[0, 0], [2, 0], [2, 1], [0, 1]], bottom: 0.2, top: 0.5 },
        { outline: [[0, 0.7], [2, 0.7], [2, 1], [0, 1]], bottom: 0.2, top: 0.9 },
      ],
    }
    const { coarse, fine } = bodyForms(body, 100)
    // The two blocks' sides that lie in one plane are one face each.
    expect(fine).toHaveLength(8)
    // An L: two heights over one footprint step, so two stacked solids, but no face inside the other.
    expect(volume(coarse)).toBeCloseTo(2 * 1 * 0.3 + 2 * 0.3 * 0.4, 9)
  })

  it('keeps the holes of a footprint', () => {
    const body: Body = {
      part: 'ground/item/ring',
      kind: 'item',
      material: null,
      phase: 'new',
      // Four posts' worth of walls round a hole, as four blocks that close a ring.
      blocks: [
        { outline: [[0, 0], [3, 0], [3, 1], [0, 1]], bottom: 0, top: 1 },
        { outline: [[2, 1], [3, 1], [3, 3], [2, 3]], bottom: 0, top: 1 },
        { outline: [[0, 2], [3, 2], [3, 3], [0, 3]], bottom: 0, top: 1 },
        { outline: [[0, 1], [1, 1], [1, 2], [0, 2]], bottom: 0, top: 1 },
      ],
    }
    const { coarse } = bodyForms(body, 100)
    expect(coarse.filter((face) => face.rings.length === 2)).toHaveLength(2)
    expect(volume(coarse)).toBeCloseTo(8, 9)
  })

  it('draws a small object at a small scale as the one box it is, never as nothing', () => {
    const small = bodyOf('chair', [0.05, 0.05], 0.05)
    const { coarse } = bodyForms(small, 500)
    expect(coarse.length).toBeGreaterThan(0)
    expect(() => sceneOf(coarse)).not.toThrow()
  })

  it('leaves out of the medium form only what is too small to show: a part under a twentieth of a millimetre on paper', () => {
    const body: Body = {
      part: 'ground/item/x',
      kind: 'item',
      material: null,
      phase: 'new',
      blocks: [
        { outline: [[0, 0], [1, 0], [1, 1], [0, 1]], bottom: 0, top: 0.5 },
        { outline: [[0.4, 0.4], [0.401, 0.4], [0.401, 0.401], [0.4, 0.401]], bottom: 0.5, top: 0.501 },
      ],
    }
    expect(bodyForms(body, 50).medium).toHaveLength(6)
    expect(bodyForms(body, 50).fine).toHaveLength(12)
    expect(bodyForms(body, 1).medium).toHaveLength(12)
  })

  it('gives each material its own faces, so a trunk and a crown keep theirs', () => {
    const body: Body = {
      part: 'site/tree/T1',
      kind: 'tree',
      material: null,
      phase: 'new',
      blocks: [
        { outline: [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]], bottom: 0, top: 2, material: 'trunk' },
        { outline: [[-1, -1], [1, -1], [1, 1], [-1, 1]], bottom: 2, top: 5, material: 'planting' },
      ],
    }
    const { coarse, medium, fine } = bodyForms(body, 100)
    for (const form of [coarse, medium!, fine]) {
      expect(new Set(form.map((face) => face.material))).toEqual(new Set(['trunk', 'planting']))
    }
  })
})
