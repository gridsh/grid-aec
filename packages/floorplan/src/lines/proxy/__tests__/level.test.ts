/**
 * The level rule: how finely a drawing draws an object, from the drawing's scale and kind, the
 * object's size on paper, and for a perspective how far from the eye it stands.
 */
import { describe, expect, it } from 'vitest'
import { detailLevel, formAt, type DetailLevel, type Forms } from '../level'

const at = (scale: number, size = 2, kind: Parameters<typeof detailLevel>[0]['kind'] = 'elevation'): DetailLevel => detailLevel({ kind, scale, size })

describe('the level of a drawing at a scale', () => {
  it('is coarse at 1:100 and smaller, medium at 1:50, and fine closer', () => {
    expect(at(500)).toBe('coarse')
    expect(at(200)).toBe('coarse')
    expect(at(100)).toBe('coarse')
    expect(at(75)).toBe('medium')
    expect(at(50)).toBe('medium')
    expect(at(25)).toBe('fine')
    expect(at(20)).toBe('fine')
    expect(at(5)).toBe('fine')
    expect(at(1)).toBe('fine')
  })

  it('is the same in every kind of drawing that has a scale', () => {
    for (const kind of ['plan', 'elevation', 'section', 'axonometric', 'plan-oblique', 'elevation-oblique', 'exploded'] as const) {
      expect([at(100, 2, kind), at(50, 2, kind), at(20, 2, kind)]).toEqual(['coarse', 'medium', 'fine'])
    }
  })

  it('keeps a huge object at a small scale coarse: a grand piano at 1:200', () => {
    expect(at(200, 2.7)).toBe('coarse')
    expect(at(200, 12)).toBe('coarse')
  })

  it('draws an object too small to see its parts on paper coarse at any scale', () => {
    // 60 mm across at 1:20 is 3 mm on paper.
    expect(at(20, 0.05)).toBe('coarse')
    expect(at(20, 0.5)).toBe('fine')
    expect(at(50, 0.1)).toBe('coarse')
  })

  it('is fine where it has no scale to judge by, so nothing is left out', () => {
    expect(detailLevel({ kind: 'elevation', scale: null, size: 2 })).toBe('fine')
  })
})

describe('the level of a cut object', () => {
  it('is fine whatever the scale, so the cut is the full outline and its poché is true', () => {
    expect(detailLevel({ kind: 'section', scale: 200, size: 2, cut: true })).toBe('fine')
    expect(detailLevel({ kind: 'plan', scale: 100, size: 0.4, cut: true })).toBe('fine')
    expect(detailLevel({ kind: 'section', scale: 100, size: 2, cut: false })).toBe('coarse')
  })
})

describe('the level of a perspective', () => {
  const ask = (distance: number): DetailLevel => detailLevel({ kind: 'perspective', scale: null, size: 0.9, distance })

  it('is fine only within the nearest few metres, medium beyond, coarse far off', () => {
    expect(ask(1)).toBe('fine')
    expect(ask(4)).toBe('fine')
    expect(ask(4.5)).toBe('medium')
    expect(ask(20)).toBe('medium')
    expect(ask(30)).toBe('coarse')
  })

  it('gives a hundred chairs in a row fine only within the nearest few metres', () => {
    const levels = Array.from({ length: 100 }, (_, i) => ask(1 + i * 0.6))
    expect(levels.filter((level) => level === 'fine').length).toBeLessThan(8)
    expect(levels.filter((level) => level === 'fine').length).toBeGreaterThan(0)
    // The nearer, the finer: never a finer level farther off.
    const rank = { coarse: 0, medium: 1, fine: 2 } as const
    for (let i = 1; i < levels.length; i++) expect(rank[levels[i]!]).toBeLessThanOrEqual(rank[levels[i - 1]!])
  })

  it('applies to a section-perspective, and gives a cut object its fine form', () => {
    expect(detailLevel({ kind: 'section-perspective', scale: null, size: 0.9, distance: 30 })).toBe('coarse')
    expect(detailLevel({ kind: 'section-perspective', scale: null, size: 0.9, distance: 30, cut: true })).toBe('fine')
  })

  it('is fine when its distance is not known', () => {
    expect(detailLevel({ kind: 'perspective', scale: null, size: 0.9 })).toBe('fine')
  })
})

describe('the form at a level', () => {
  const face = (part: string) => ({ part, kind: 'item', material: null, phase: 'new' as const, rings: [] })
  const coarse = [face('coarse')]
  const fine = [face('fine')]

  it('gives each level its own form', () => {
    const forms: Forms = { coarse, medium: [face('medium')], fine }
    expect(formAt(forms, 'coarse')[0]!.part).toBe('coarse')
    expect(formAt(forms, 'medium')[0]!.part).toBe('medium')
    expect(formAt(forms, 'fine')[0]!.part).toBe('fine')
  })

  it('gives the coarse form where a recipe has no medium form', () => {
    const forms: Forms = { coarse, medium: null, fine }
    expect(formAt(forms, 'medium')[0]!.part).toBe('coarse')
    expect(formAt(forms, 'fine')[0]!.part).toBe('fine')
  })
})
