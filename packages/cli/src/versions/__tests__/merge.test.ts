import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { english } from '@ongrid/floorplan/messages'
import { runGrid } from '../../command/main'
import { loadPlanText } from '../../command/plan'
import { mergePlanTexts, mergeSequence, type MergeOutcome } from '../merge'
import { bedWidened, changed, doorInW04, fileText, fiveRoomFlat, kitchenWindow, movedWall, studyRemoved, withKitchenWindow, type PlanJson } from './fiveRoomFlat'

/**
 * CMD-152: three versions of a plan merged part by part, as git's merge driver merges them. The
 * known answers are worked out by hand on the five-room flat (`fiveRoomFlat.ts`).
 */

function merge(base: unknown, ours: unknown, theirs: unknown): Extract<MergeOutcome, { kind: 'merged' }> {
  const outcome = mergePlanTexts({ base: base === '' ? '' : fileText(base), ours: fileText(ours), theirs: fileText(theirs) }, 'plan.json')
  if (outcome.kind !== 'merged') throw new Error(`not merged: ${outcome.why}`)
  return outcome
}

const lines = (outcome: Extract<MergeOutcome, { kind: 'merged' }>): string[] => outcome.conflicts.map((conflict) => english(conflict.said))

const errorsOf = (plan: unknown): string[] =>
  loadPlanText(null, 'plan.json', fileText(plan), 'plan.json')
    .issues.filter((issue) => issue.severity === 'error')
    .map((issue) => `${issue.code} ${issue.id}`)

describe('the five-room flat', () => {
  it('and each change the tests make to it read without an error', () => {
    const base = fiveRoomFlat()
    for (const plan of [base, bedWidened(base), withKitchenWindow(base), movedWall(base, 'W07', -0.2, 0), studyRemoved(base), doorInW04(base)]) expect(errorsOf(plan)).toEqual([])
  })
})

describe('merging a plan part by part', () => {
  it('takes in both sides where they changed different parts: Bed 1 widened on one, a kitchen window on the other', () => {
    const base = fiveRoomFlat()
    const outcome = merge(base, bedWidened(base), withKitchenWindow(base))
    expect(outcome.conflicts).toEqual([])
    expect(outcome.taken).toBe(1)
    // Both changes applied by hand: W07 at x 4.3, and the window last in the openings.
    const byHand = changed(base, (copy) => {
      const w07 = copy.walls.find((w) => w['id'] === 'W07')!
      w07['start'] = [4.3, 4]
      w07['end'] = [4.3, 8]
      copy.openings.push(kitchenWindow())
    })
    expect(outcome.plan).toEqual(byHand)
    expect(errorsOf(outcome.plan)).toEqual([])
  })

  it('merges the same way whichever side is ours', () => {
    const base = fiveRoomFlat()
    expect(merge(base, withKitchenWindow(base), bedWidened(base)).plan).toEqual(merge(base, bedWidened(base), withKitchenWindow(base)).plan)
  })

  it('says a wall moved both ways as one conflict naming the wall and both moves, and keeps ours', () => {
    const base = fiveRoomFlat()
    const ours = movedWall(base, 'W07', 0.3, 0)
    const outcome = merge(base, ours, movedWall(base, 'W07', -0.2, 0))
    expect(lines(outcome)).toEqual(['Wall "W07": ours moved 0.30 m east, theirs moved 0.20 m west'])
    expect(outcome.conflicts[0]!.parts).toEqual(['walls["W07"]'])
    expect(outcome.plan).toEqual(ours)
    expect(outcome.asOurs).toBe(true)
  })

  it('says a door added on a wall the other side removed as one conflict naming both', () => {
    const base = fiveRoomFlat()
    const ours = studyRemoved(base)
    const outcome = merge(base, ours, doorInW04(base))
    expect(lines(outcome)).toEqual(['Wall "W04": ours removed it, and theirs added door "D9" on it'])
    // With the wall, the rooms round it that its removal changed: the study, gone, and Bed 2, run on to W02.
    expect(outcome.conflicts[0]!.parts).toEqual(['walls["W04"]', 'openings["D9"]', 'rooms["bed2"]', 'rooms["study"]'])
    expect(outcome.plan).toEqual(ours)
  })

  it('says it from the other side too, when theirs removed the wall', () => {
    const base = fiveRoomFlat()
    const outcome = merge(base, doorInW04(base), studyRemoved(base))
    expect(lines(outcome)).toEqual(['Wall "W04": theirs removed it, and ours added door "D9" on it'])
    expect(outcome.plan).toEqual(doorInW04(base))
  })

  it('keeps a change both sides made the same way once, with no conflict', () => {
    const base = fiveRoomFlat()
    const outcome = merge(base, bedWidened(base), bedWidened(base))
    expect(outcome.conflicts).toEqual([])
    expect(outcome.plan).toEqual(bedWidened(base))
    expect((outcome.plan['walls'] as { id: string }[]).filter((w) => w.id === 'W07')).toHaveLength(1)
  })

  it('reads the same change made in another key order, or a hair apart, as the same', () => {
    const base = fiveRoomFlat()
    const ours = bedWidened(base)
    const theirs = changed(ours, (copy) => {
      const w07 = copy.walls.find((w) => w['id'] === 'W07')!
      copy.walls[copy.walls.indexOf(w07)] = { end: [4.30000001, 8], ...w07, start: [4.30000002, 4] }
    })
    expect(merge(base, ours, theirs).conflicts).toEqual([])
  })

  it('removes a part one side removed and the other left as it was', () => {
    const base = fiveRoomFlat()
    const ours = changed(base, (copy) => (copy.openings = copy.openings.filter((o) => o['id'] !== 'WS')))
    const outcome = merge(base, ours, withKitchenWindow(base))
    expect(outcome.conflicts).toEqual([])
    const ids = (outcome.plan['openings'] as { id: string }[]).map((o) => o.id)
    expect(ids).not.toContain('WS')
    expect(ids).toContain('WK2')
  })

  it('says a part removed on one side and changed on the other', () => {
    const base = fiveRoomFlat()
    const ours = changed(base, (copy) => (copy.openings = copy.openings.filter((o) => o['id'] !== 'WS')))
    const theirs = changed(base, (copy) => (copy.openings.find((o) => o['id'] === 'WS')!['width'] = 1.5))
    expect(lines(merge(base, ours, theirs))).toEqual(['Window "WS": ours removed it, theirs changed width from 1.2 to 1.5'])
  })

  it('says a part added on both sides with different values', () => {
    const base = fiveRoomFlat()
    const add = (offset: number) => changed(base, (copy) => copy.openings.push({ ...kitchenWindow(), offset }))
    expect(lines(merge(base, add(1.4), add(2.0)))).toEqual(['Window "WK2": added on both sides, ours with offset 1.4, theirs with offset 2'])
  })

  it('merges the fields of the plan one by one, and says a field changed both ways', () => {
    const base = fiveRoomFlat()
    const named = (plan: PlanJson, name: string) => changed(plan, (copy) => (copy.name = name))
    const clean = merge(base, named(base, 'Flat A'), withKitchenWindow(base))
    expect(clean.conflicts).toEqual([])
    expect(clean.plan['name']).toBe('Flat A')
    expect(lines(merge(base, named(base, 'Flat A'), named(base, 'Flat B')))).toEqual([`The plan's name: ours changed it from "Five rooms" to "Flat A", theirs changed it from "Five rooms" to "Flat B"`])
  })

  it('merges a field that holds fields one field at a time', () => {
    const base = changed(fiveRoomFlat(), (copy) => (copy['site'] = { latitude: 40.4, longitude: -3.7 }))
    const ours = changed(base, (copy) => ((copy['site'] as Record<string, unknown>)['latitude'] = 40.5))
    const theirs = changed(base, (copy) => ((copy['site'] as Record<string, unknown>)['longitude'] = -3.6))
    const outcome = merge(base, ours, theirs)
    expect(outcome.conflicts).toEqual([])
    expect(outcome.plan['site']).toEqual({ latitude: 40.5, longitude: -3.6 })
  })

  it('says two changes that are each right alone but wrong together, and keeps ours there', () => {
    const base = fiveRoomFlat()
    // Ours slides the hall-kitchen door D3 along W08; theirs adds a door D6 where it now is.
    const ours = changed(base, (copy) => (copy.openings.find((o) => o['id'] === 'D3')!['offset'] = 2.6))
    const theirs = changed(withKitchenWindow(base), (copy) => copy.openings.push({ ...copy.openings.find((o) => o['id'] === 'D3')!, id: 'D6', offset: 2.5 }))
    expect(errorsOf(ours)).toEqual([])
    expect(errorsOf(theirs)).toEqual([])
    const outcome = merge(base, ours, theirs)
    expect(lines(outcome)).toHaveLength(1)
    expect(lines(outcome)[0]).toMatch(/^Both changes together: .*"D3".*/)
    const ids = (outcome.plan['openings'] as { id: string }[]).map((o) => o.id)
    // D6 is left as ours, out; the kitchen window, which has nothing to do with it, is taken in.
    expect(ids).not.toContain('D6')
    expect(ids).toContain('WK2')
    expect(errorsOf(outcome.plan)).toEqual([])
  })

  it('works out a room boundary again when both sides change its walls, never merging it as data', () => {
    const base = fiveRoomFlat()
    // Ours takes the study and W04 out (Bed 2 runs to W02); theirs splits W03 at x 6.5 into W03
    // and W03b, the windows of the two bedrooms moved onto W03b where they are.
    const theirs = changed(base, (copy) => {
      const w03 = copy.walls.find((w) => w['id'] === 'W03')!
      w03['end'] = [6.5, 8]
      copy.walls.push({ ...w03, id: 'W03b', start: [6.5, 8], end: [0, 8] })
      const opening = (id: string) => copy.openings.find((o) => o['id'] === id)!
      Object.assign(opening('WB1'), { wall: 'W03b', offset: 3.5 })
      Object.assign(opening('WB2'), { wall: 'W03b', offset: 0.5 })
      copy.rooms.find((r) => r['id'] === 'bed1')!['boundary'] = ['W06', 'W07', 'W03b', 'W05']
      copy.rooms.find((r) => r['id'] === 'bed2')!['boundary'] = ['W06', 'W04', 'W03', 'W03b', 'W07']
    })
    expect(errorsOf(theirs)).toEqual([])
    const outcome = merge(base, studyRemoved(base), theirs)
    expect(lines(outcome)).toEqual([])
    const bed2 = (outcome.plan['rooms'] as { id: string; boundary: string[] }[]).find((r) => r.id === 'bed2')!
    expect(bed2.boundary).toEqual(['W06', 'W02', 'W03', 'W03b', 'W07'])
    expect(errorsOf(outcome.plan)).toEqual([])
  })

  it('merges with no ancestor, as when both branches added the file', () => {
    const base = fiveRoomFlat()
    expect(merge('', base, base).conflicts).toEqual([])
    expect(lines(merge('', base, bedWidened(base)))).toEqual(['Wall "W07": added on both sides, ours with start 4, 4 and end 4, 8, theirs with start 4.3, 4 and end 4.3, 8'])
  })

  it('keeps ours as it is when theirs changed nothing ours did not', () => {
    const base = fiveRoomFlat()
    const outcome = merge(base, bedWidened(base), base)
    expect(outcome.asOurs).toBe(true)
    expect(outcome.taken).toBe(0)
  })

  it('refuses a side that is no plan, and names it', () => {
    const base = fiveRoomFlat()
    const outcome = mergePlanTexts({ base: fileText(base), ours: fileText(base), theirs: '<<<<<<< ours\n{}\n=======\n{}\n>>>>>>> theirs\n' }, 'plan.json')
    expect(outcome.kind).toBe('unread')
    if (outcome.kind === 'unread') expect(outcome.side).toBe('theirs')
  })
})

describe('merging plans written rooms first', () => {
  const dir = mkdtempSync(join(tmpdir(), 'grid-merge-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const ROOMS = [
    'walls outside 0.3 inside 0.1 height 2.6',
    'room bed1 "Bed 1" bedroom {width} x 3.2',
    'room kitchen "Kitchen" kitchen 4.0 x 3.2 east of bed1',
    'room living "Living room" living 7.1 x 4.0 south of bed1',
    'door d1 between bed1 and living, 0.3 from west, 0.8 wide',
    'door d2 between kitchen and living, 0.3 from west, 0.8 wide',
    'door front in living south, centred, 0.9 wide',
    'window wk in kitchen north, centred, 1.2 wide',
  ]

  /** The plan Grid writes from rooms text, as its file holds it. */
  async function written(name: string, text: readonly string[]): Promise<Record<string, unknown>> {
    writeFileSync(join(dir, `${name}.rooms`), `${text.join('\n')}\n`)
    const code = await runGrid(['write', `${name}.rooms`, '--plan', `${name}.json`], { stdout: () => {}, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
    expect(code).toBe(0)
    return JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as Record<string, unknown>
  }

  it('takes in both sides, rebuilds the record of how it was written, and finds no boundary edited by hand', async () => {
    const roomsText = (width: string) => ROOMS.map((line) => line.replace('{width}', width))
    const base = await written('base', roomsText('3.0'))
    // Ours widens Bed 1, which moves and splits the walls east of it; theirs adds a window in the living room.
    const ours = await written('ours', roomsText('3.3'))
    const theirs = await written('theirs', [...roomsText('3.0'), 'window wl in living west, centred, 1.2 wide'])
    expect(ours['walls']).not.toEqual(base['walls'])
    const outcome = merge(base, ours, theirs)
    expect(lines(outcome)).toEqual([])
    expect(outcome.plan['walls']).toEqual(ours['walls'])
    const openings = (outcome.plan['openings'] as { id: string }[]).map((o) => o.id)
    expect(openings).toEqual([...(ours['openings'] as { id: string }[]).map((o) => o.id), 'wl'])
    const issues = loadPlanText(null, 'plan.json', fileText(outcome.plan), 'plan.json').issues
    expect(issues.filter((issue) => issue.code === 'room/derived-edited')).toEqual([])
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([])
    // Read back as rooms text, the merged plan holds both changes.
    writeFileSync(join(dir, 'merged.json'), fileText(outcome.plan))
    let text = ''
    expect(await runGrid(['describe', 'merged.json', '--as', 'rooms'], { stdout: (data) => (text += String(data)), stderr: () => {}, stdoutIsTerminal: false, cwd: dir })).toBe(0)
    expect(text).toMatch(/room bed1 "Bed 1" bedroom 3\.3 x 3\.2/)
    expect(text).toMatch(/window wl in living west/)
  })
})

describe('a list merged in order', () => {
  it('takes both sides in where they change different stretches', () => {
    expect(mergeSequence(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd'], ['a', 'b', 'c', 'y', 'd'])).toEqual(['a', 'x', 'c', 'y', 'd'])
  })

  it('gives nothing where both sides change the same stretch differently', () => {
    expect(mergeSequence(['a', 'b', 'c'], ['a', 'x', 'c'], ['a', 'y', 'c'])).toBeNull()
  })
})
