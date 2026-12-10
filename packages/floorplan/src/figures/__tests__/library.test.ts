/**
 * LIN-3: the twelve base figure recipes are read and checked by the recipe reader, every
 * expression worked out at each input's least, start and most; they take proportions, words and
 * counts only, never points; and every word they draw is one the figure builder knows.
 */
import { describe, expect, it } from 'vitest'
import { readRecipe, type Recipe } from '../../recipes'
import { FIGURE_RECIPE_IDS, FIGURE_RECIPES, figureReadOptions, figureRecipe, readFigureRecipe } from '../library'
import { CLOTHING, THINGS } from '../body'
import { FIGURE_ACTS } from '../parts'
import { FIGURE_SIZES } from '../sizes'

const BASE = [
  'figure/standing',
  'figure/walking',
  'figure/seated',
  'figure/leaning',
  'figure/talking-pair',
  'figure/adult-with-child',
  'figure/child',
  'figure/older-with-stick',
  'figure/wheelchair-user',
  'figure/with-pram',
  'figure/cyclist',
  'figure/audience',
]

describe('the base figure recipes', () => {
  it('are the twelve: standing, walking, seated, leaning, a talking pair, an adult with a child, a child, an older person with a stick, a wheelchair user, a person with a pram, a cyclist and an audience in rows', () => {
    expect([...FIGURE_RECIPE_IDS].sort()).toEqual([...BASE].sort())
  })

  it.each(BASE)('%s reads and passes its checks at every input\'s least, start and most', (id) => {
    const reading = readRecipe(FIGURE_RECIPES[id], figureReadOptions())
    if (!reading.ok) expect(reading.problems).toEqual([])
    expect(reading.ok).toBe(true)
    expect(figureRecipe(id).recipe.recipe).toBe(id)
  })

  it('hold no list of points and no step that makes a shape from nothing', () => {
    for (const id of BASE) {
      const text = JSON.stringify(FIGURE_RECIPES[id])
      expect(text, id).not.toMatch(/"(ring|points|profile|profiles|path)"/)
      for (const step of FIGURE_RECIPES[id]!.steps) {
        if ('op' in step) expect(step.op, id).toBe('join')
      }
    }
  })

  it('draw only the poses, clothes and things the builder knows', () => {
    const words = new Set<string>([...FIGURE_ACTS, ...CLOTHING, ...THINGS])
    for (const id of BASE) {
      for (const [name, draw] of Object.entries(FIGURE_RECIPES[id]!.design ?? {})) {
        if (!('pick' in draw)) continue
        for (const [option] of draw.pick) if (typeof option === 'string') expect(words.has(option), `${id} ${name} ${option}`).toBe(true)
      }
    }
  })

  it('draw adults inside the range of the national averages, and children by the growth charts', () => {
    for (const id of BASE) {
      const stature = FIGURE_RECIPES[id]!.design?.['stature']
      if (!stature) continue
      if (id === 'figure/child') {
        expect('uniform' in stature && stature.uniform[0]).toBeGreaterThanOrEqual(0.95)
        expect('uniform' in stature && stature.uniform[1]).toBeLessThanOrEqual(1.45)
        continue
      }
      expect('normal' in stature).toBe(true)
      if (!('normal' in stature)) continue
      expect(stature.low, id).toBeGreaterThanOrEqual(FIGURE_SIZES.adult.least)
      expect(stature.high, id).toBeLessThanOrEqual(FIGURE_SIZES.adult.most)
    }
  })

  it('refuses a figure recipe that writes a raw shape or a part a figure has not, naming the nearest', () => {
    const raw: Recipe = { ...FIGURE_RECIPES['figure/leaning']!, recipe: 'mine/boxy', steps: [{ op: 'box', name: 'figure', size: [0.4, 0.3, 1.7], at: [0, 0, 0] }] }
    const boxed = readFigureRecipe(raw)
    expect(boxed.ok).toBe(false)
    if (!boxed.ok) expect(boxed.problems[0]!.why).toBe('raw-step')
    const misspelt = readFigureRecipe({ ...FIGURE_RECIPES['figure/leaning']!, recipe: 'mine/odd', steps: [{ part: 'skeletn', name: 'figure' }] })
    expect(misspelt.ok).toBe(false)
    if (!misspelt.ok) {
      expect(misspelt.problems[0]!.why).toBe('unknown-part')
      expect(misspelt.problems[0]!.nearest).toBe('skeleton')
    }
  })
})
