/**
 * SHP-7a: a recipe from a stranger cannot make the reader work without end. Patterns are matched
 * in time that grows with their length, never by backtracking; the work of trying every case has
 * a budget; and a recipe within every limit reads in a few seconds at most.
 */
import { describe, expect, it } from 'vitest'
import { globMatches, starGlob, templateGlob } from '../glob'
import { readRecipe } from '../read'
import { workOut } from '../workOut'
import { RECIPE_LIMITS } from '../limits'
import type { Recipe, RecipeStep } from '../types'

describe('matching names against patterns', () => {
  it('gives the known answers', () => {
    expect(globMatches(starGlob('blade-*'), 'blade-12')).toBe(true)
    expect(globMatches(starGlob('blade-*'), 'blade-')).toBe(true)
    expect(globMatches(starGlob('blade-*'), 'blade')).toBe(false)
    expect(globMatches(starGlob('*-mid'), 'post-mid')).toBe(true)
    expect(globMatches(starGlob('p*t-*'), 'post-far')).toBe(true)
    expect(globMatches(starGlob('*'), '')).toBe(true)
    expect(globMatches(starGlob('a*b'), 'ab')).toBe(true)
    expect(globMatches(starGlob('a*b'), 'abc')).toBe(false)
    expect(globMatches(templateGlob('blade-${i}'), 'blade-3')).toBe(true)
    expect(globMatches(templateGlob('blade-${i}'), 'blade-')).toBe(false)
    expect(globMatches(templateGlob('${i}x${j}'), '1x2')).toBe(true)
    expect(globMatches(templateGlob('${i}x${j}'), 'x2')).toBe(false)
  })

  it('answers a pattern of many stars at once, matched or not', () => {
    const name = 'a'.repeat(40)
    const pattern = '*a'.repeat(31) + '*b'
    const started = performance.now()
    expect(globMatches(starGlob(pattern), name)).toBe(false)
    expect(globMatches(starGlob('*a'.repeat(31) + '*'), name)).toBe(true)
    expect(globMatches(templateGlob('${i}'.repeat(12) + 'z'), name)).toBe(false)
    expect(performance.now() - started).toBeLessThan(100)
  })
})

const box = (name: string): RecipeStep => ({ op: 'box', name, size: [1, 1, 1], at: [0, 0, 0] })
const recipe = (steps: readonly RecipeStep[], more: Partial<Recipe> = {}): Recipe => ({ recipe: 'test', version: 1, name: 'Test', steps, out: steps.at(-1)!['name' as keyof RecipeStep] as string, ...more })

describe('a hostile recipe', () => {
  it('reads a join on a pattern of 31 stars in well under a second', () => {
    const started = performance.now()
    const read = readRecipe(recipe([box('a'.repeat(40)), { op: 'join', name: 'j', of: 'a'.repeat(40), with: ['*a'.repeat(31) + '*b'] }]))
    expect(read.ok ? [] : read.problems.map((p) => p.why)).toEqual(['unknown-shape'])
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('reads names of twelve and more `${…}` parts in well under a second', () => {
    const name = '${i}'.repeat(15) + 'z'
    const started = performance.now()
    const read = readRecipe(
      recipe([
        box('a'.repeat(40)),
        { op: 'place', name, of: 'a'.repeat(40), at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { i: [0, 3] } },
        { op: 'join', name: 'j', of: 'a'.repeat(40), with: ['a'.repeat(39) + 'b', '*z'] },
      ])
    )
    expect(read.ok ? [] : read.problems.map((p) => p.why)).toEqual(['unknown-shape'])
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('refuses a recipe that lists more names than the limit, at once', () => {
    const steps: RecipeStep[] = [
      box('b'),
      { op: 'place', name: 'p-${i}', of: 'b', at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { i: [0, 9990] } },
      ...Array.from({ length: 400 }, (_, k): RecipeStep => ({ op: 'join', name: `j${k}`, of: 'b', with: ['p-*'] })),
    ]
    const started = performance.now()
    const read = readRecipe(recipe(steps))
    expect(read.ok ? [] : read.problems).toContainEqual(expect.objectContaining({ why: 'too-many-names', range: [0, RECIPE_LIMITS.names] }))
    expect(performance.now() - started).toBeLessThan(5000)
  })

  it('counts every name a pattern tests, so a pattern that changes on each repeat is refused at once', () => {
    const steps: RecipeStep[] = [
      box('c'),
      { op: 'place', name: 'a'.repeat(54) + '${i}', of: 'c', at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { i: [0, 4999] } },
      { op: 'join', name: 'j-${j}', of: 'c', with: ['c', '*a'.repeat(29) + '*${j}'], repeat: { j: [0, 4999] } },
    ]
    const started = performance.now()
    const read = readRecipe(recipe(steps, { out: 'c' }))
    expect(read.ok ? [] : read.problems).toEqual([
      expect.objectContaining({ step: 'j-${j}', field: 'steps[2].with', why: 'too-much-matching', range: [0, RECIPE_LIMITS.matching] }),
    ])
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it('reads a join for each row of 99 shapes, 10,000 repeats in all, as its fixed start rules most names out at once', () => {
    const steps: RecipeStep[] = [
      box('c'),
      { op: 'place', name: 'row-${floor(k / 99)}-${k}', of: 'c', at: ['k', 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { k: [0, 9900] } },
      { op: 'join', name: 'row-${r}', of: 'c', with: ['row-${r}-*'], repeat: { r: [0, 100] } },
      { op: 'join', name: 'all', of: 'c', with: ['row-0', 'row-99'] },
    ]
    const started = performance.now()
    const read = readRecipe(recipe(steps))
    expect(read.ok ? [] : read.problems).toEqual([])
    if (!read.ok) return
    const worked = workOut(read.recipe, {})
    const row = worked.ok ? worked.steps.find((s) => 'name' in s && s.name === 'row-3') : undefined
    expect(row && 'with' in row ? row.with.length : 0).toBe(99)
    expect(performance.now() - started).toBeLessThan(3000)
  })

  it('reads a recipe within every limit in a few seconds, leaving corners once its budget is spent', () => {
    const inputs = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`x${k}`, { start: 1, least: 0.5, most: 2, unit: 'm' as const }]))
    const steps: RecipeStep[] = [
      { let: 'sum', be: Array.from({ length: 8 }, (_, k) => `x${k}`).join(' + ') },
      box('b'),
      { op: 'place', name: 'p-${i}', of: 'b', at: ['i * sum', 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { i: [0, 9990] } },
      { op: 'join', name: 'all', of: 'b', with: ['p-*'] },
    ]
    const started = performance.now()
    const read = readRecipe(recipe(steps, { inputs }))
    const took = performance.now() - started
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.recipe.everyCorner).toBe(false)
    // The start and each input at both ends are always tried.
    expect(read.recipe.cases.length).toBeGreaterThanOrEqual(1 + 2 * 8)
    expect(took).toBeLessThan(15_000)
  })
})

describe('what a recipe must say', () => {
  it('refuses a join that has nothing to join, at the case that shows it', () => {
    const steps: RecipeStep[] = [
      box('b'),
      { op: 'place', name: 'p-${i}', of: 'b', at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { i: [0, 'n'] } },
      { op: 'join', name: 'all', of: 'b', with: ['p-*'] },
    ]
    const read = readRecipe(recipe(steps, { inputs: { n: { start: 2, least: 0, most: 4, unit: 'count' } } }))
    expect(read.ok ? [] : read.problems).toEqual([expect.objectContaining({ step: 'all', why: 'makes-nothing', field: 'steps[2].with', case: expect.objectContaining({ n: 0 }) })])
    const guarded = readRecipe(recipe(steps, { inputs: { n: { start: 2, least: 1, most: 4, unit: 'count' } } }))
    expect(guarded.ok).toBe(true)
    if (guarded.ok) expect(workOut(guarded.recipe, {})).toMatchObject({ ok: true })
  })

  it('refuses an input with no range, but a share, which is 0 to 1', () => {
    const steps: RecipeStep[] = [{ op: 'box', name: 'b', size: ['w', 1, 1], at: [0, 0, 0] }]
    expect(readRecipe(recipe(steps, { inputs: { w: { start: 1, unit: 'm' } } }))).toMatchObject({
      ok: false,
      problems: [expect.objectContaining({ why: 'missing-field', word: 'least' }), expect.objectContaining({ why: 'missing-field', word: 'most' })],
    })
    const share = readRecipe(recipe([{ op: 'box', name: 'b', size: ['w + 1', 1, 1], at: [0, 0, 0] }], { inputs: { w: { start: 0.5, unit: 'share' } } }))
    expect(share.ok && share.recipe.cases.map((c) => c['w'])).toEqual(expect.arrayContaining([0, 0.5, 1]))
  })

  it('refuses a normal draw whose middle lies outside its range', () => {
    const steps: RecipeStep[] = [{ op: 'box', name: 'b', size: ['h', 1, 1], at: [0, 0, 0] }]
    expect(readRecipe(recipe(steps, { design: { h: { normal: [0.9, 0.1], low: 0.4, high: 0.6 } } }))).toMatchObject({ ok: false, problems: [expect.objectContaining({ why: 'bad-draw', word: 'h' })] })
  })
})
