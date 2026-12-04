/**
 * WRT-122: a plan's stages of the work (C39) and a new wall's `replaces` (C40) written in rooms
 * text, one line each, and given back by the read-back, so a plan written from its own read-back
 * keeps them.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText, stampFor } from '../index'
import { stageOfLine } from '../stages'
import { keptReplaces, replaceOfLine } from '../replaces'
import { parseFloorPlan, statedWall, type FloorPlan } from '../../types/floorplan'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]

/** A house whose bedroom is taken down and built again larger: its walls before and after the work. */
const PHASED = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'phase existing',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living phase demolished',
  'room bed2 "Bedroom" bedroom 4 x 4 east of living phase new',
]

describe('a stage line', () => {
  it('reads the id, the name, the days and the parts built and taken out', () => {
    expect(stageOfLine('stage s1 "Strip out" start 2027-03-01 end 2027-03-12 builds w-new d2 removes Wall-A', 1)).toEqual({
      id: 's1',
      name: 'Strip out',
      start: '2027-03-01',
      end: '2027-03-12',
      builds: ['w-new', 'd2'],
      removes: ['Wall-A'],
    })
  })

  it('names a stage with no name by its id, and needs no day or part', () => {
    expect(stageOfLine('stage fitout')).toEqual({ id: 'fitout', name: 'fitout' })
  })

  it('sets the stages on the plan in the order written, ids that name no part kept as written', () => {
    const plan = written([...HOUSE, 'stage s2 "Build" builds nothing-here', 'stage s1 "Strip out" start 2027-03-01'].join('\n'))
    expect(plan.stages).toEqual([
      { id: 's2', name: 'Build', builds: ['nothing-here'] },
      { id: 's1', name: 'Strip out', start: '2027-03-01' },
    ])
  })

  it('refuses a line it cannot read, a day that is no day, an end before its start and a stage written twice', () => {
    expect(refused([...HOUSE, 'stage'].join('\n'))).toMatch(/Line 5: write stage <id>/)
    expect(refused([...HOUSE, 'stage s1 builds'].join('\n'))).toMatch(/Line 5: write stage <id>/)
    expect(refused([...HOUSE, 'stage s1 "A" w1'].join('\n'))).toMatch(/Line 5: write stage <id>/)
    expect(refused([...HOUSE, 'stage s1 start 2027-02-30'].join('\n'))).toMatch(/Line 5: stage 's1' would not be read: start is not a day/)
    expect(refused([...HOUSE, 'stage s1 start 2027-03-10 end 2027-03-01'].join('\n'))).toMatch(/Line 5: stage 's1' would not be read: end is before the stage's start/)
    expect(refused([...HOUSE, 'stage s1', 'stage s1 "Again"'].join('\n'))).toMatch(/Line 6: stage 's1' is written on line 5 too/)
  })
})

describe('a replace line', () => {
  it('reads the wall taken down and the new wall', () => {
    expect(replaceOfLine('replace w-old with w-new', 1)).toEqual({ old: 'w-old', wall: 'w-new' })
  })

  it('refuses a line it cannot read and a wall the plan does not have, naming the nearest', () => {
    expect(refused([...HOUSE, 'replace a b c'].join('\n'))).toMatch(/Line 5: write replace <old wall> with <new wall>/)
    const plan = written(HOUSE.join('\n'))
    const id = plan.walls[0]!.id
    expect(refused([...HOUSE, `replace ${id}x with ${plan.walls[1]!.id}`].join('\n'))).toMatch(new RegExp(`Line 5: wall '${id}x' is not a wall the plan has; '${id}' is the nearest`))
  })

  it('sets the pair in a phased text, the old wall before the work and the new one after', () => {
    const plan = written(PHASED.join('\n'))
    const old = plan.walls.find((w) => w.phase === 'demolished')!
    const fresh = plan.walls.find((w) => w.phase === 'new')!
    const again = written([...PHASED, `replace ${old.id} with ${fresh.id}`].join('\n'))
    expect(again.walls.filter((w) => w.replaces !== undefined).map((w) => [w.id, w.replaces])).toEqual([[fresh.id, old.id]])
  })

  it('refuses a new wall two lines name', () => {
    const plan = written(PHASED.join('\n'))
    const [a, b] = plan.walls.filter((w) => w.phase === 'demolished')
    const fresh = plan.walls.find((w) => w.phase === 'new')!
    expect(refused([...PHASED, `replace ${a!.id} with ${fresh.id}`, `replace ${b!.id} with ${fresh.id}`].join('\n'))).toMatch(new RegExp(`Line 7: wall '${fresh.id}' is said on line 6 to replace a wall already`))
  })
})

describe('the read-back', () => {
  it('writes the stages and the pairs last, and a plan written from it holds them as they were', () => {
    const plan = written(PHASED.join('\n'))
    const old = plan.walls.find((w) => w.phase === 'demolished')!
    const fresh = plan.walls.find((w) => w.phase === 'new')!
    const file = parseFloorPlan({
      ...plan,
      written: undefined,
      walls: plan.walls.map((w) => (w.id === fresh.id ? { ...w, replaces: old.id } : w)),
      stages: [
        { id: 'strip', name: 'Strip out', start: '2027-03-01', end: '2027-03-12', removes: [old.id] },
        { id: 'build', name: 'Build "B"', builds: [fresh.id, 'bed2'] },
      ],
    })
    const read = readRoomsText(file)
    expect(read.rawFloors).toEqual([])
    expect(read.notHeld).not.toContain('stages')
    const lines = read.text.trimEnd().split('\n')
    expect(lines.slice(-3)).toEqual([`stage strip "Strip out" start 2027-03-01 end 2027-03-12 removes ${old.id}`, `stage build 'Build "B"' builds ${fresh.id} bed2`, `replace ${old.id} with ${fresh.id}`])
    const again = written(read.text)
    expect(again.stages).toEqual(file.stages)
    expect(again.walls.filter((w) => w.replaces !== undefined).map((w) => [w.id, w.replaces])).toEqual([[fresh.id, old.id]])
  })

  it('writes nothing for a plan with neither', () => {
    const read = readRoomsText({ ...written(HOUSE.join('\n')), written: undefined })
    expect(read.text).not.toMatch(/^(stage|replace) /m)
  })

  it('gives a kept text with the stages given since added at its end', () => {
    const text = `${HOUSE.join('\n')}\n`
    const plan = parseFloorPlan(compileRoomsText(text).plan)
    const file = parseFloorPlan(JSON.parse(JSON.stringify({ ...plan, walls: plan.walls.map(statedWall), written: stampFor(plan, text), stages: [{ id: 's1', name: 'Works' }] })))
    const read = readRoomsText(file)
    expect(read.kept).toBe(true)
    expect(read.text.trimEnd().split('\n').at(-1)).toBe('stage s1 "Works"')
  })
})

describe('a text with no replace line written over a file', () => {
  it('keeps each wall\'s replaces by id, and leaves a text that writes one as it is', () => {
    const before = { walls: [{ id: 'a', replaces: 'b' }, { id: 'b' }] } as unknown as FloorPlan
    expect(keptReplaces(before, { walls: [{ id: 'a' }, { id: 'c' }] } as unknown as FloorPlan).walls).toEqual([{ id: 'a', replaces: 'b' }, { id: 'c' }])
    const stated = { walls: [{ id: 'c', replaces: 'a' }] } as unknown as FloorPlan
    expect(keptReplaces(before, stated)).toBe(stated)
  })
})
