/**
 * SHP-7a, from RE-12.1's "Done": every recipe reads, and passes its checks at each input's least,
 * start and most, before it is accepted. A mistake is refused with `recipe/refused`, naming the
 * step and the nearest valid word; a check that fails is `recipe/check-failed`.
 */
import { describe, expect, it } from 'vitest'
import { readRecipe, type ReadOptions } from '../read'
import { RECIPE_EXAMPLES, LOUVRES, CHAIR, SHELF_BAY, SHELF_RUN } from '../examples'
import { RECIPE_LIMITS } from '../limits'
import { sliders } from '../index'
import type { Recipe } from '../types'

const withBay: ReadOptions = { recipes: (id) => (id === SHELF_BAY.recipe ? SHELF_BAY : undefined) }

/** A copy of a recipe, as plain JSON, with some fields changed. */
function changed(recipe: Recipe, change: (r: Record<string, unknown> & { steps: Record<string, unknown>[] }) => void): unknown {
  const copy = JSON.parse(JSON.stringify(recipe)) as Record<string, unknown> & { steps: Record<string, unknown>[] }
  change(copy)
  return copy
}

function refusals(json: unknown, options: ReadOptions = withBay) {
  const read = readRecipe(json, options)
  if (read.ok) throw new Error('accepted')
  return read.problems
}

describe('reading a recipe', () => {
  it('accepts every worked example, at each input\'s least, start and most', () => {
    for (const recipe of RECIPE_EXAMPLES) {
      const read = readRecipe(recipe, withBay)
      expect(read.ok ? [] : read.problems, recipe.recipe).toEqual([])
    }
  })

  it('reads the JSON text form too', () => {
    expect(readRecipe(JSON.stringify(LOUVRES)).ok).toBe(true)
    expect(refusals('{ "recipe": ')).toMatchObject([{ code: 'recipe/refused', why: 'not-json' }])
  })

  it('names what it tried: every case it worked the recipe out at', () => {
    const read = readRecipe(LOUVRES)
    expect(read.ok).toBe(true)
    if (!read.ok) return
    const cases = read.recipe.cases
    // Everything at its start; each in turn at its least and most; and every corner of the five.
    expect(cases.length).toBe(1 + 2 * 5 + 2 ** 5)
    expect(cases[0]).toMatchObject({ gap: 0.15, tilt: 45, 'host.width': 1.2, 'host.height': 1.5, 'sun.altitude': 45 })
    expect(cases).toContainEqual(expect.objectContaining({ gap: 0.05, 'host.height': 1.5 }))
    expect(cases).toContainEqual(expect.objectContaining({ gap: 0.5, tilt: 80, 'host.width': 12 }))
  })

  it('refuses a step kind it does not know, with the nearest', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[1]!['op'] = 'bxo')))
    expect(problems).toContainEqual(expect.objectContaining({ code: 'recipe/refused', recipe: 'louvres', step: 'post', why: 'unknown-word', word: 'bxo', nearest: 'box', field: 'steps[1].op' }))
  })

  it('refuses a part not in the kit, with the nearest part', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[6]!['part'] = 'rial')))
    expect(problems).toContainEqual(expect.objectContaining({ step: 'cap', why: 'unknown-part', word: 'rial', nearest: 'rail' }))
  })

  it('takes the kit\'s words from its caller, with each part\'s own anchors', () => {
    const parts = [{ name: 'rail', anchors: ['top', 'bottom', 'front', 'back', 'left', 'right', 'end'] }]
    expect(readRecipe(LOUVRES, { parts }).ok).toBe(true)
    expect(refusals(CHAIR, { parts })).toContainEqual(expect.objectContaining({ why: 'unknown-part', word: 'leg' }))
  })

  it('refuses a field a step does not have, with the nearest, and a step that holds other steps', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[1]!['sise'] = [1, 1, 1])))).toContainEqual(
      expect.objectContaining({ step: 'post', why: 'unknown-field', word: 'sise', nearest: 'size' })
    )
    expect(refusals(changed(LOUVRES, (r) => (r.steps[5]!['steps'] = [])))).toContainEqual(expect.objectContaining({ why: 'unknown-field', word: 'steps' }))
    expect(refusals(changed(LOUVRES, (r) => (r['stpes'] = [])))).toContainEqual(expect.objectContaining({ why: 'unknown-field', word: 'stpes', nearest: 'steps' }))
  })

  it('refuses a missing field and a field of the wrong kind', () => {
    expect(refusals(changed(LOUVRES, (r) => delete r.steps[1]!['at']))).toContainEqual(expect.objectContaining({ step: 'post', why: 'missing-field', word: 'at' }))
    expect(refusals(changed(LOUVRES, (r) => (r.steps[1]!['size'] = [1, 1])))).toContainEqual(expect.objectContaining({ step: 'post', why: 'wrong-type', field: 'steps[1].size', expected: 'three-numbers' }))
    expect(refusals(changed(LOUVRES, (r) => delete r['out']))).toContainEqual(expect.objectContaining({ why: 'missing-field', word: 'out' }))
    expect(refusals([])).toContainEqual(expect.objectContaining({ why: 'wrong-type', expected: 'object' }))
  })

  it('refuses a name in an expression it does not know, with the nearest', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[0]!['be'] = 'floor(host.height / gpa)')))
    expect(problems).toContainEqual(expect.objectContaining({ step: 'n', why: 'unknown-name', word: 'gpa', nearest: 'gap', field: 'steps[0].be', column: 21 }))
  })

  it('refuses a shape named before it is made, and one never made', () => {
    const early = changed(LOUVRES, (r) => (r.steps[2]!['of'] = 'blade'))
    expect(refusals(early)).toContainEqual(expect.objectContaining({ step: 'post-far', why: 'not-made-yet', word: 'blade' }))
    const never = changed(LOUVRES, (r) => (r.steps[7]!['with'] = ['post-*', 'blades-*', 'cap']))
    expect(refusals(never)).toContainEqual(expect.objectContaining({ step: 'screen', why: 'unknown-shape', word: 'blades-*' }))
    expect(refusals(changed(LOUVRES, (r) => (r['out'] = 'scren')))).toContainEqual(expect.objectContaining({ why: 'unknown-shape', word: 'scren', nearest: 'screen' }))
  })

  it('refuses a counter in a name the step does not repeat by', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[5]!['name'] = 'blade-${j}')))).toContainEqual(expect.objectContaining({ why: 'unknown-name', word: 'j', nearest: 'i' }))
  })

  it('refuses an anchor a part does not have, and a slot the recipe does not fill', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[6]!['place'] = { from: 'post.tpo', to: 'post-far.top' })))).toContainEqual(
      expect.objectContaining({ step: 'cap', why: 'unknown-anchor', word: 'tpo', nearest: 'top' })
    )
    expect(refusals(changed(LOUVRES, (r) => (r.steps[6]!['slot'] = 'fram')))).toContainEqual(expect.objectContaining({ step: 'cap', why: 'unknown-slot', word: 'fram', nearest: 'frame' }))
  })

  it('refuses a placing that says two places, or none', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[6]!['place'] = { on: 'post.top', under: 'post-far.top' })))).toContainEqual(expect.objectContaining({ step: 'cap', why: 'one-placing' }))
    expect(refusals(changed(LOUVRES, (r) => (r.steps[6]!['place'] = { gap: [0, 0, 0] })))).toContainEqual(expect.objectContaining({ step: 'cap', why: 'one-placing' }))
  })

  it('refuses a kit part placed by a free x, y, z: one way to place', () => {
    const free = changed(LOUVRES, (r) => (r.steps[6] = { op: 'part', name: 'cap', part: 'rail', size: [1, 0.14, 0.04], values: {}, at: [0, 0, 1], turn: [0, 0, 0] }))
    expect(refusals(free)).toContainEqual(expect.objectContaining({ why: 'part-placed-freely', step: 'cap' }))
  })

  it('refuses a repeat with two counters', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[5]!['repeat'] = { i: [0, 'n'], j: [0, 2] })))).toContainEqual(expect.objectContaining({ step: 'blade-${i}', why: 'one-counter' }))
  })

  it('refuses a shape made from nothing where only kit parts are allowed', () => {
    expect(refusals(LOUVRES, { rawSteps: false })).toContainEqual(expect.objectContaining({ step: 'post', why: 'raw-step', word: 'box' }))
  })

  it('refuses a name an object keeps for itself, and more dials than the limit', () => {
    const own = changed(LOUVRES, (r) => Object.defineProperty(r['inputs'], '__proto__', { value: { start: 1, unit: 'm' }, enumerable: true }))
    expect(refusals(own)).toEqual(
      expect.arrayContaining([expect.objectContaining({ why: 'name-form', word: '__proto__' })])
    )
    const many = changed(LOUVRES, (r) => {
      const inputs = r['inputs'] as Record<string, unknown>
      for (let k = 0; k < RECIPE_LIMITS.dials; k++) inputs[`extra${k}`] = { start: 1, least: 0, most: 2, unit: 'm' }
      r.steps.splice(0, 0, { let: 'sum', be: Array.from({ length: RECIPE_LIMITS.dials }, (_, k) => `extra${k}`).join(' + ') })
    })
    expect(refusals(many)).toContainEqual(expect.objectContaining({ why: 'too-many-dials', range: [0, RECIPE_LIMITS.dials] }))
  })

  it('gives a slider for each input and design draw, with its range, options and unit', () => {
    const read = readRecipe(CHAIR)
    expect(read.ok && sliders(read.recipe)).toEqual([
      { name: 'seat', from: 'design', least: 0.42, most: 0.48, unit: 'm', whole: false },
      { name: 'splay', from: 'design', least: 0, most: 4, unit: 'deg', whole: false },
      { name: 'back', from: 'design', options: ['slats', 'cane'], whole: false },
    ])
    const louvre = readRecipe(LOUVRES)
    expect(louvre.ok && sliders(louvre.recipe).map((s) => [s.name, s.unit])).toEqual([['gap', 'm'], ['tilt', 'deg']])
  })

  it('refuses more steps than the limit', () => {
    const many = changed(LOUVRES, (r) => {
      for (let k = 0; k < RECIPE_LIMITS.steps; k++) r.steps.splice(1, 0, { let: `x${k}`, be: k })
    })
    expect(refusals(many)).toContainEqual(expect.objectContaining({ why: 'too-many-steps', value: RECIPE_LIMITS.steps + 8, range: [0, RECIPE_LIMITS.steps] }))
  })

  it('refuses an input whose start lies outside its range, or whose range is upside down', () => {
    expect(refusals(changed(LOUVRES, (r) => ((r['inputs'] as Record<string, Record<string, unknown>>)['gap']!['start'] = 0.6)))).toContainEqual(
      expect.objectContaining({ why: 'out-of-range', word: 'gap', value: 0.6, range: [0.05, 0.5] })
    )
    expect(refusals(changed(LOUVRES, (r) => ((r['inputs'] as Record<string, Record<string, unknown>>)['gap']!['most'] = 0.01)))).toContainEqual(expect.objectContaining({ why: 'bad-range', word: 'gap' }))
  })

  it('refuses a design draw that cannot be drawn', () => {
    expect(refusals(changed(CHAIR, (r) => ((r['design'] as Record<string, unknown>)['splay'] = { logUniform: [0, 4] })))).toContainEqual(expect.objectContaining({ why: 'bad-draw', word: 'splay' }))
    expect(refusals(changed(CHAIR, (r) => ((r['design'] as Record<string, unknown>)['back'] = { pick: [] })))).toContainEqual(expect.objectContaining({ why: 'bad-draw', word: 'back' }))
    expect(refusals(changed(CHAIR, (r) => ((r['design'] as Record<string, unknown>)['splay'] = { unifrom: [0, 4] })))).toContainEqual(
      expect.objectContaining({ why: 'unknown-word', word: 'unifrom', nearest: 'uniform' })
    )
  })

  it('refuses another recipe it cannot find, values it does not take, and a recipe that uses itself', () => {
    expect(refusals(SHELF_RUN, {})).toContainEqual(expect.objectContaining({ why: 'unknown-recipe', word: 'storage/shelf-bay' }))
    expect(refusals(changed(SHELF_RUN, (r) => ((r.steps[2]!['values'] as Record<string, unknown>)['widht'] = 1)))).toContainEqual(
      expect.objectContaining({ why: 'unknown-name', word: 'widht', nearest: 'width' })
    )
    const itself = changed(SHELF_RUN, (r) => (r.steps[2]!['use'] = 'storage/shelf-run'))
    expect(refusals(itself, { recipes: (id) => (id === 'storage/shelf-run' ? (itself as Recipe) : undefined) })).toContainEqual(expect.objectContaining({ why: 'uses-itself' }))
  })
})

describe('working a recipe out at each input\'s least, start and most', () => {
  it('refuses a division by zero at the case that makes it, naming the case', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[0]!['be'] = 'floor(host.height / (gap - 0.05))')))
    expect(problems).toContainEqual(expect.objectContaining({ code: 'recipe/refused', step: 'n', why: 'not-finite', case: expect.objectContaining({ gap: 0.05 }) }))
  })

  it('refuses a size that is not positive at some case', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[4]!['size'] = ['host.width - 0.5', 0.12, 0.02])))
    expect(problems).toContainEqual(expect.objectContaining({ step: 'blade', why: 'not-positive', field: 'steps[4].size[0]', case: expect.objectContaining({ 'host.width': 0.3 }) }))
  })

  it('refuses a shape named where a condition left it unmade', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[7]!['with'] = ['post-mid', 'blade-*', 'cap'])))
    expect(problems).toContainEqual(expect.objectContaining({ step: 'screen', why: 'not-made', word: 'post-mid', case: expect.objectContaining({ 'host.width': 1.2 }) }))
  })

  it('refuses a repeat bound that is not whole, and more repeats than the limit', () => {
    expect(refusals(changed(LOUVRES, (r) => (r.steps[0]!['be'] = 'host.height / gap')))).toContainEqual(expect.objectContaining({ step: 'blade-${i}', why: 'not-whole' }))
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[0]!['be'] = 'floor(host.height / gap * 100)')))
    expect(problems).toContainEqual(expect.objectContaining({ why: 'too-many-repeats', range: [0, RECIPE_LIMITS.repeats] }))
  })

  it('refuses one name made twice in one case', () => {
    const twice = changed(CHAIR, (r) => (r.steps[5]!['when'] = "back != 'cane'"))
    expect(refusals(twice)).toContainEqual(expect.objectContaining({ step: 'backrest', why: 'made-twice', case: expect.objectContaining({ back: 'slats' }) }))
  })

  it('gives another recipe only values inside its ranges', () => {
    const wide = changed(SHELF_RUN, (r) => (r.steps[1]!['be'] = 'host.length / bays'))
    expect(refusals(wide)).toContainEqual(expect.objectContaining({ step: 'bay-${b}', why: 'out-of-range', word: 'width', range: [0.6, 1.2] }))
  })

  it('fails a check that does not hold, with recipe/check-failed and the case', () => {
    const problems = refusals(changed(CHAIR, (r) => (r['checks'] = [['seat', 0.43, 0.48]])))
    expect(problems).toEqual([expect.objectContaining({ code: 'recipe/check-failed', why: 'check-failed', field: 'checks[0]', value: 0.42, range: [0.43, 0.48], case: expect.objectContaining({ seat: 0.42 }) })])
  })

  it('says one mistake once, at the first case that shows it', () => {
    const problems = refusals(changed(LOUVRES, (r) => (r.steps[4]!['size'] = ['host.width - 20', 0.12, 0.02])))
    expect(problems.filter((p) => p.field === 'steps[4].size[0]')).toHaveLength(1)
  })
})
