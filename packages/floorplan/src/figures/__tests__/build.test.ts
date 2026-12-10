/**
 * LIN-3: a figure from its recipe. Every base recipe, seen from every side and from above, makes
 * closed outlines on the micrometre grid, its feet on its floor, its people inside the size
 * tables, the same numbers every time and other numbers for another slot.
 */
import { describe, expect, it } from 'vitest'
import { across, buildFigure, figurePeople, fromAbove } from '../build'
import { FIGURE_RECIPE_IDS } from '../library'
import { ringArea2 } from '../outline'
import { FIGURE_SIZES } from '../sizes'
import { viewOf } from '../place'
import { FIGURE_LIMITS } from '../limits'

const TURNS = [0, 45, 90, 135, 180, -45, -90, -135]

describe('a figure built from its recipe', () => {
  it.each(FIGURE_RECIPE_IDS)('%s gives closed outlines on the micrometre grid from every side, its feet on the floor', (id) => {
    for (const turn of TURNS) {
      const f = buildFigure({ recipe: id, seed: 11, slot: `test/${id}`, projection: across(turn), scale: 50 })
      expect(f.rings.length).toBeGreaterThan(0)
      // The first ring of each figure is an outer ring, counter-clockwise.
      expect(ringArea2(f.rings[0]!)).toBeGreaterThan(0)
      for (const ring of f.rings) {
        expect(ring.length).toBeGreaterThanOrEqual(3)
        for (const [x, y] of ring) {
          expect(Math.abs(x * 1e6 - Math.round(x * 1e6))).toBeLessThan(1e-6)
          expect(Math.abs(y * 1e6 - Math.round(y * 1e6))).toBeLessThan(1e-6)
        }
      }
      // Feet, or tyres, on the floor: nothing reaches below it.
      expect(Math.abs(f.box[1]), `${id} ${turn}`).toBeLessThanOrEqual((FIGURE_LIMITS.feetOnLine * 50) / 1000)
    }
    const top = buildFigure({ recipe: id, seed: 11, slot: `test/${id}`, projection: fromAbove([0, 1]), scale: 50 })
    expect(top.rings.length).toBeGreaterThan(0)
  })

  it('stands a standing person as tall as its stature, and a seated one with its head and eyes at a seated height', () => {
    for (let n = 0; n < 20; n++) {
      const slot = `test/stand-${n}`
      const standing = buildFigure({ recipe: 'figure/standing', seed: 3, slot, values: { act: 'stand', carry: 'none', headwear: 'hair' }, projection: across(90), scale: 50 })
      const stature = standing.people[0]!.stature
      expect(standing.box[3] / stature, slot).toBeGreaterThan(0.97)
      expect(standing.box[3] / stature, slot).toBeLessThan(1.04)
      const seated = buildFigure({ recipe: 'figure/seated', seed: 3, slot, values: { seat: 0.44, headwear: 'hair' }, projection: across(90), scale: 50 })
      expect(seated.box[3], slot).toBeGreaterThan(FIGURE_SIZES.seatedHead[0] - 0.12)
      expect(seated.box[3], slot).toBeLessThan(FIGURE_SIZES.seatedHead[1] + 0.12)
    }
  })

  it('covers about 0.46 by 0.61 m on plan standing, and about 0.70 by 1.20 m in a wheelchair', () => {
    const standing = buildFigure({ recipe: 'figure/standing', seed: 3, slot: 'test/plan', values: { act: 'stand', carry: 'none', upper: 'none', lower: 'trousers' }, projection: fromAbove([0, 1]), scale: 50 })
    expect(standing.box[2] - standing.box[0]).toBeGreaterThan(0.4)
    expect(standing.box[2] - standing.box[0]).toBeLessThan(0.7)
    const chair = buildFigure({ recipe: 'figure/wheelchair-user', seed: 3, slot: 'test/plan', projection: fromAbove([0, 1]), scale: 50 })
    expect(chair.box[2] - chair.box[0]).toBeCloseTo(FIGURE_SIZES.wheelchair.width, 1)
    expect(chair.box[3] - chair.box[1]).toBeGreaterThan(FIGURE_SIZES.wheelchair.length - 0.1)
    expect(chair.box[3] - chair.box[1]).toBeLessThan(FIGURE_SIZES.wheelchair.length + 0.1)
  })

  it('draws adults from 1.50 to 1.92 m with a mean of about 1.70 m, and children from about 1.0 to 1.4 m', () => {
    const adults: number[] = []
    for (let n = 0; n < 400; n++) adults.push(figurePeople('figure/standing', 5, `test/adult-${n}`)[0]!.stature)
    const mean = adults.reduce((a, b) => a + b, 0) / adults.length
    expect(Math.abs(mean - FIGURE_SIZES.adult.mean)).toBeLessThan(0.02)
    expect(Math.min(...adults)).toBeGreaterThanOrEqual(FIGURE_SIZES.adult.least)
    expect(Math.max(...adults)).toBeLessThanOrEqual(FIGURE_SIZES.adult.most)
    for (let n = 0; n < 50; n++) {
      const child = figurePeople('figure/child', 5, `test/child-${n}`)[0]!.stature
      expect(child).toBeGreaterThanOrEqual(0.95)
      expect(child).toBeLessThanOrEqual(1.45)
    }
  })

  it('makes two people of a pair and of an adult with a child, each drawn from its own slot', () => {
    const pair = figurePeople('figure/talking-pair', 5, 'room/foyer#middle')
    expect(pair).toHaveLength(2)
    expect(pair.map((p) => p.act)).toEqual(['talk', 'talk'])
    expect(pair[0]!.stature).not.toBe(pair[1]!.stature)
    const family = figurePeople('figure/adult-with-child', 5, 'room/foyer#middle')
    expect(family[1]!.stature).toBeLessThan(1.45)
  })

  it('is the same every time for one slot and seed, and another for another slot or seed', () => {
    const ask = { recipe: 'figure/walking', seed: 9, slot: 'room/kitchen#middle', projection: across(90), scale: 100 }
    expect(JSON.stringify(buildFigure(ask))).toBe(JSON.stringify(buildFigure(ask)))
    expect(JSON.stringify(buildFigure({ ...ask, slot: 'room/hall#middle' }))).not.toBe(JSON.stringify(buildFigure(ask)))
    expect(JSON.stringify(buildFigure({ ...ask, seed: 10 }))).not.toBe(JSON.stringify(buildFigure(ask)))
  })

  it('carries no open umbrella indoors', () => {
    for (let n = 0; n < 60; n++) {
      const outside = buildFigure({ recipe: 'figure/standing', seed: 1, slot: `test/u-${n}`, values: { carry: 'umbrella' }, projection: across(0), scale: 50 })
      const inside = buildFigure({ recipe: 'figure/standing', seed: 1, slot: `test/u-${n}`, values: { carry: 'umbrella' }, projection: across(0), scale: 50, indoors: true })
      expect(inside.box[2] - inside.box[0]).toBeLessThan(outside.box[2] - outside.box[0])
    }
  })

  it('keeps what a figure carries at or above its soles: a stick\'s tip, a pram\'s or a suitcase\'s wheels; a wheelchair or a bicycle stands on its tyres', () => {
    const onLine = (FIGURE_LIMITS.feetOnLine * 50) / 1000
    const asks = [
      ...FIGURE_RECIPE_IDS.filter((recipe) => recipe !== 'figure/audience').map((recipe) => ({ recipe, values: {} })),
      { recipe: 'figure/standing', values: { carry: 'suitcase' } },
      { recipe: 'figure/walking', values: { carry: 'suitcase' } },
    ]
    for (const a of asks) {
      for (let seed = 0; seed < 6; seed++) {
        for (const turn of [0, 90, 180]) {
          const f = buildFigure({ recipe: a.recipe, seed, slot: `test/feet-${seed}`, values: a.values, projection: across(turn), scale: 50 })
          const down = f.people.flatMap((p) => (p.soles === null ? [] : [p.soles]))
          const label = `${a.recipe} ${JSON.stringify(a.values)} ${seed} ${turn}`
          if (down.length === 0) expect(Math.abs(f.box[1]), label).toBeLessThanOrEqual(onLine)
          else expect(Math.min(...down) - f.box[1], label).toBeLessThanOrEqual(onLine)
        }
      }
    }
  })

  it('names the view a turn gives: front, three-quarter, side, back three-quarter and back', () => {
    expect([0, 45, 90, 135, 180, -45, -90, -135, 359].map(viewOf)).toEqual(['front', 'three-quarter', 'side', 'back-three-quarter', 'back', 'three-quarter', 'side', 'back-three-quarter', 'front'])
  })
})
