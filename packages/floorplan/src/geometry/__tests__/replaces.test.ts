/**
 * CMD-139 (C40): a new wall that names the wall it replaces. The pair it states is read before the
 * pairing by place; one off its line is a wall replaced, not rebuilt; one that cannot hold is said.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { phaseReading, planInState } from '../phases'
import { wallRebuilds } from '../rebuilds'
import { replacesProblems, wallReplacements } from '../replaces'
import { validatePlan } from '../validate'

type Raw = Record<string, unknown>

const wall = (id: string, start: [number, number], end: [number, number], thickness: number, extra: Raw = {}): Raw => ({ id, start, end, thickness, height: 2, kind: 'exterior', ...extra })

/** A garden wall on its own, and what the work does to it. */
const plan = (...walls: Raw[]): FloorPlan => parseFloorPlan({ version: '1', units: 'm', walls, rooms: [], openings: [] })

const problems = (p: FloorPlan): [string, string, string][] => replacesProblems(p.walls, phaseReading(p).wall).map((x) => [x.wall, x.code, x.severity])

describe('a new wall that names the wall it replaces (CMD-139)', () => {
  it('pairs the wall it names before the pairing by place', () => {
    // Both demolished walls stand inside the new one; by place alone the first would pair.
    const p = plan(
      wall('g-old', [0, 0], [6, 0], 0.2, { phase: 'demolished' }),
      wall('g-older', [0, 0.05], [6, 0.05], 0.1, { phase: 'demolished' }),
      wall('g', [0, 0], [6, 0], 0.3, { phase: 'new', replaces: 'g-older' }),
    )
    expect(wallRebuilds(p.walls, phaseReading(p).wall)).toEqual([{ old: 'g-older', wall: 'g', reversed: false }])
    const byPlace = plan(...p.walls.map((w) => (w.id === 'g' ? { ...w, replaces: undefined } : w)) as unknown as Raw[])
    expect(wallRebuilds(byPlace.walls, phaseReading(byPlace).wall)).toEqual([{ old: 'g-old', wall: 'g', reversed: false }])
    expect(problems(p)).toEqual([])
  })

  it('reads a pair off its line as a wall replaced, not rebuilt, and pairs neither by place', () => {
    const p = plan(
      wall('g-old', [0, 0], [6, 0], 0.2, { phase: 'demolished' }),
      wall('g', [0, 2], [6, 2], 0.25, { phase: 'new', replaces: 'g-old' }),
      wall('h', [0, 0], [6, 0], 0.3, { phase: 'new' }),
    )
    expect(wallReplacements(p.walls, phaseReading(p).wall)).toEqual([{ old: 'g-old', wall: 'g', inPlace: false, reversed: false }])
    expect(wallRebuilds(p.walls, phaseReading(p).wall)).toEqual([])
    expect(validatePlan(p).issues.filter((i) => i.code.startsWith('wall/replaces'))).toEqual([])
  })

  it('says nothing of it in the plan after the work alone, where the wall it names is gone', () => {
    const p = plan(wall('g-old', [0, 0], [6, 0], 0.2, { phase: 'demolished' }), wall('g', [0, 2], [6, 2], 0.25, { phase: 'new', replaces: 'g-old' }))
    const after = planInState(p, 'after')
    expect(after.walls.map((w) => [w.id, w.replaces])).toEqual([['g', undefined]])
    expect(validatePlan(after).issues.filter((i) => i.code.startsWith('wall/replaces'))).toEqual([])
    expect(planInState(p, 'before').walls.map((w) => w.id)).toEqual(['g-old'])
  })

  it('says a replaces that cannot hold, once, and one naming a wall that stays as a warning', () => {
    const p = plan(
      wall('a', [0, 0], [6, 0], 0.2, { phase: 'demolished' }),
      wall('b', [0, 1], [6, 1], 0.2, { phase: 'new', replaces: 'nowhere' }),
      wall('c', [0, 2], [6, 2], 0.2, { phase: 'new', replaces: 'c' }),
      wall('d', [0, 3], [6, 3], 0.2, { phase: 'new', replaces: 'b' }),
      wall('e', [0, 4], [6, 4], 0.2, { phase: 'existing', replaces: 'a' }),
      wall('f', [0, 5], [6, 5], 0.2, { phase: 'new', replaces: 'a' }),
      wall('g', [0, 6], [6, 6], 0.2, { phase: 'new', replaces: 'a' }),
      wall('h', [0, 7], [6, 7], 0.2, { phase: 'existing' }),
      wall('i', [0, 8], [6, 8], 0.2, { phase: 'new', replaces: 'h' }),
    )
    expect(problems(p)).toEqual([
      ['b', 'wall/replaces', 'error'],
      ['c', 'wall/replaces', 'error'],
      ['d', 'wall/replaces', 'error'],
      ['e', 'wall/replaces', 'error'],
      ['g', 'wall/replaces', 'error'],
      ['i', 'wall/replaces-standing', 'warning'],
    ])
    const lines = validatePlan(p).issues.filter((i) => i.code.startsWith('wall/replaces'))
    expect(lines.map((i) => i.id)).toEqual(['b', 'c', 'd', 'e', 'g', 'i'])
    expect(lines.map((i) => i.message)).toEqual([
      'Wall "b" replaces wall "nowhere", but the plan has no wall "nowhere"',
      'Wall "c" names itself as the wall it replaces',
      'Wall "d" replaces wall "b", but "b" is new too: the wall it replaces stands before the work',
      'Wall "e" replaces wall "a", but is existing itself: only a new wall replaces another',
      'Wall "g" replaces wall "a", which wall "f" replaces already',
      'Wall "i" replaces wall "h", but "h" is existing, so it still stands after the work',
    ])
    // Only the first wall to name it pairs.
    expect(wallReplacements(p.walls, phaseReading(p).wall).map((x) => [x.old, x.wall])).toEqual([['a', 'f']])
  })

  it('refuses a replaces on a plan with no phases, whose walls all stay', () => {
    const p = plan(wall('a', [0, 0], [6, 0], 0.2), wall('b', [0, 1], [6, 1], 0.2, { replaces: 'a' }))
    expect(validatePlan(p).issues.filter((i) => i.code === 'wall/replaces').map((i) => i.id)).toEqual(['b'])
  })
})
