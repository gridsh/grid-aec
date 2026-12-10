/**
 * SHP-7a: a read recipe worked out for one placing. TypeScript works out repeats, conditions,
 * expressions and draws, and hands on plain steps; anchors and shapes are the shape kit's.
 */
import { describe, expect, it } from 'vitest'
import { readRecipe, type ReadRecipe } from '../read'
import { workOut, type Situation } from '../workOut'
import { LOUVRES, CHAIR, SHELF_BAY } from '../examples'
import type { Recipe } from '../types'

function read(recipe: Recipe): ReadRecipe {
  const reading = readRecipe(recipe)
  if (!reading.ok) throw new Error(JSON.stringify(reading.problems))
  return reading.recipe
}

function worked(recipe: Recipe, situation: Situation) {
  const result = workOut(read(recipe), situation)
  if (!result.ok) throw new Error(JSON.stringify(result.problems))
  return result
}

function refused(recipe: Recipe, situation: Situation) {
  const result = workOut(read(recipe), situation)
  if (result.ok) throw new Error('worked out')
  return result.problems
}

const window = { 'host.width': 2, 'host.height': 1.5, 'sun.altitude': 30 }

describe('working out a recipe for one placing', () => {
  it('makes a louvre of ten blades for a window 1.5 m high, each tilted to the sun', () => {
    const louvre = worked(LOUVRES, { facts: window })
    const blades = louvre.steps.filter((s) => 'name' in s && /^blade-\d+$/.test(s.name))
    expect(blades).toHaveLength(10)
    expect(blades[0]).toEqual({ op: 'place', name: 'blade-0', of: 'blade', at: [0, 0, 0.075], turn: [-30, 0, 0], scale: [1, 1, 1] })
    expect(louvre.values).toMatchObject({ gap: 0.15, tilt: 30, n: 10 })
    expect(louvre.made).not.toContain('post-mid')
  })

  it('adds the middle post when the window grows past 2.4 m, and follows a taller window', () => {
    const wide = worked(LOUVRES, { facts: { ...window, 'host.width': 3, 'host.height': 2.1 } })
    expect(wide.made).toContain('post-mid')
    expect(wide.steps.filter((s) => 'name' in s && /^blade-\d+$/.test(s.name))).toHaveLength(14)
  })

  it('hands on plain steps: numbers for expressions, every name a pattern stands for', () => {
    const louvre = worked(LOUVRES, { facts: window, values: { gap: 0.5 } })
    expect(louvre.steps.find((s) => 'name' in s && s.name === 'cap')).toEqual({ part: 'rail', name: 'cap', size: [2, 0.14, 0.04], values: {}, place: { from: 'post.top', to: 'post-far.top' }, slot: 'frame' })
    expect(louvre.steps.at(-1)).toEqual({ op: 'join', name: 'screen', of: 'post', with: ['post-far', 'blade-0', 'blade-1', 'blade-2', 'cap'] })
  })

  it('refuses a value outside its input\'s range, with the range, and a fact it needs but was not given', () => {
    expect(refused(LOUVRES, { facts: window, values: { gap: 0.6 } })).toContainEqual(expect.objectContaining({ code: 'recipe/refused', why: 'out-of-range', word: 'gap', value: 0.6, range: [0.05, 0.5] }))
    expect(refused(LOUVRES, { facts: { 'host.width': 2 } })).toContainEqual(expect.objectContaining({ why: 'missing-fact', word: 'host.height' }))
    expect(refused(LOUVRES, { facts: window, values: { gpa: 0.2 } })).toContainEqual(expect.objectContaining({ why: 'unknown-name', word: 'gpa', nearest: 'gap' }))
    expect(refused(SHELF_BAY, { values: { shelves: 2.5 } })).toContainEqual(expect.objectContaining({ why: 'not-whole', word: 'shelves' }))
  })

  it('takes the plan\'s exact size, refused outside the recipe\'s range', () => {
    const size = { width: 0.45, depth: 0.5, height: 0.85 }
    expect(worked(CHAIR, { size }).values).toMatchObject({ 'size.width': 0.45 })
    expect(refused(CHAIR, { size: { ...size, width: 0.8 } })).toContainEqual(expect.objectContaining({ why: 'out-of-range', word: 'size.width', value: 0.8, range: [0.4, 0.6] }))
  })

  it('draws one design from the design seed: the same chair every time, another for another seed', () => {
    const size = { width: 0.45, depth: 0.5, height: 0.85 }
    const one = worked(CHAIR, { size, design: 3 })
    expect(worked(CHAIR, { size, design: 3 })).toEqual(one)
    const seat = one.values['seat'] as number
    expect(seat).toBeGreaterThanOrEqual(0.42)
    expect(seat).toBeLessThanOrEqual(0.48)
    const designs = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((design) => worked(CHAIR, { size, design }).values['seat']))
    expect(designs.size).toBeGreaterThan(4)
  })

  it('lets a slider set a design value, inside its range or among its options', () => {
    const size = { width: 0.45, depth: 0.5, height: 0.85 }
    expect(worked(CHAIR, { size, values: { seat: 0.44, back: 'cane' } }).values).toMatchObject({ seat: 0.44, back: 'cane' })
    expect(refused(CHAIR, { size, values: { back: 'wicker' } })).toContainEqual(expect.objectContaining({ why: 'not-an-option', word: 'back', value: 'wicker', known: ['slats', 'cane'] }))
    expect(refused(CHAIR, { size, values: { seat: 0.5 } })).toContainEqual(expect.objectContaining({ why: 'out-of-range', word: 'seat', range: [0.42, 0.48] }))
  })

  it('varies each placing a little from its own seed, and not at all without one', () => {
    const size = { width: 0.45, depth: 0.5, height: 0.85 }
    const a = worked(CHAIR, { size, design: 3, instance: 'ground/item/chair-1' })
    const b = worked(CHAIR, { size, design: 3, instance: 'ground/item/chair-2' })
    expect(a.values['seat']).toBe(b.values['seat'])
    expect(a.values['squash']).not.toBe(b.values['squash'])
    expect(worked(CHAIR, { size, design: 3 }).values['squash']).toBe(0)
  })

  it('names the anchors others stand on, by the shapes made', () => {
    const chair = worked(CHAIR, { size: { width: 0.45, depth: 0.5, height: 0.85 }, values: { back: 'cane' } })
    expect(chair.anchors).toEqual({ sit: ['seat.top'], lean: ['backrest.front'] })
    expect(chair.steps.find((s) => 'part' in s && s.name === 'backrest')).toMatchObject({ part: 'cane', slot: 'seat' })
  })

  it('refuses a design seed or an instance id it cannot key a draw with', () => {
    const size = { width: 0.45, depth: 0.5, height: 0.85 }
    expect(refused(CHAIR, { size, design: -1 })).toContainEqual(expect.objectContaining({ why: 'bad-seed' }))
    expect(refused(CHAIR, { size, design: 2 ** 53 })).toContainEqual(expect.objectContaining({ why: 'bad-seed' }))
    expect(refused(CHAIR, { size, instance: 'a|b' })).toContainEqual(expect.objectContaining({ why: 'bad-seed' }))
  })
})
