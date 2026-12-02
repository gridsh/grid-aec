/**
 * CMD-133: the marks file beside the plan and what a mark touches, on the two-bed flat: living
 * x 0 to 4.6, y 0 to 4.4; kitchen above it to y 7.6; bedroom 1 x 4.6 to 9.2, y 0 to 3.3; the hall
 * x 4.6 to 6; the bathroom and bedroom 2 east of the hall, either side of y 5.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { openProject, type Project } from '../../fs/projectFiles'
import { twoBedFlat } from '../../mcp/__tests__/replay/plans'
import { answeredMarks, drawMark, markLine, withoutMarks } from '../change'
import { MarkRefused, MARK_TEXT_MAX, marksFileOf, readMarks, writeMarks } from '../record'
import { markTouches } from '../touches'

const plan = twoBedFlat() as unknown as FloorPlan
let folder: string
let project: Project

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grid-marks-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  project = openProject(folder, folder, 'project')
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const draw = (shape: string, points: number[][], text?: string): void => {
  const read = readMarks(project, 'plan.json')
  const made = drawMark(read, plan, 'ground', { shape, points, text })
  writeMarks(project, 'plan.json', read, made.marks, made.next)
}

describe('the marks file (CMD-133)', () => {
  it('is kept beside the plan, by its name', () => {
    expect(marksFileOf('plan.json')).toBe('plan.marks.json')
    expect(marksFileOf(join('options', 'option-b.json'))).toBe(join('options', 'option-b.marks.json'))
  })

  it('reads an absent file as no marks, and a file that is not JSON as none, saying so', () => {
    expect(readMarks(project, 'plan.json')).toMatchObject({ record: { marks: [], next: 1, revision: 0 }, problem: null })
    writeFileSync(join(folder, 'plan.marks.json'), '{ not json')
    expect(readMarks(project, 'plan.json')).toMatchObject({ record: { marks: [] }, problem: 'plan.marks.json is not JSON' })
  })

  it('writes each mark with an id never given again, one revision higher each time', () => {
    draw('note', [[2, 6]], 'door here?')
    draw('line', [[1, 1], [3, 1]])
    let read = readMarks(project, 'plan.json')
    expect(read.record.marks.map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(read.record.revision).toBe(2)
    writeMarks(project, 'plan.json', read, withoutMarks(read, ['all']))
    draw('note', [[2, 6]], 'and here')
    read = readMarks(project, 'plan.json')
    expect(read.record.marks.map((m) => m.id)).toEqual(['m3'])
    const file = JSON.parse(readFileSync(join(folder, 'plan.marks.json'), 'utf8')) as Record<string, unknown>
    expect(file).toMatchObject({ version: '1', revision: 4, next: 4 })
  })

  it('keeps the words without control characters and cut to their length', () => {
    draw('note', [[2, 6]], `  bigger\nhere‮ ${'x'.repeat(400)}`)
    const mark = readMarks(project, 'plan.json').record.marks[0]!
    expect(mark.text!.startsWith('bigger here x')).toBe(true)
    expect(mark.text).toHaveLength(MARK_TEXT_MAX)
  })

  it('refuses a shape it does not know, too few points, and a note with no words', () => {
    const read = readMarks(project, 'plan.json')
    expect(() => drawMark(read, plan, 'ground', { shape: 'circle', points: [[1, 1]] })).toThrow(MarkRefused)
    expect(() => drawMark(read, plan, 'ground', { shape: 'area', points: [[1, 1], [2, 2], [2, 2]] })).toThrow(/at least 3 different points/)
    expect(() => drawMark(read, plan, 'ground', { shape: 'line', points: [[1, 1], [Number.NaN, 2]] })).toThrow(/Each point/)
    expect(() => drawMark(read, plan, 'ground', { shape: 'note', points: [[1, 1]], text: '  ' })).toThrow(/A note takes a few words/)
  })

  it('answers a mark and refuses an id it has not, naming the ones it has', () => {
    draw('note', [[2, 6]], 'door here?')
    const read = readMarks(project, 'plan.json')
    expect(answeredMarks(read, 'm1', 'Added a door on the west.')[0]!.answer).toBe('Added a door on the west.')
    expect(() => answeredMarks(read, 'm9', 'Done.')).toThrow('There is no mark "m9"; the marks are "m1".')
    expect(() => withoutMarks(read, ['m1', 'm7'])).toThrow('There is no mark "m7"')
  })
})

describe('what a mark touches (CMD-133)', () => {
  it('a note: the room it lies in, and the parts within reach', () => {
    expect(markTouches(plan, 'ground', 'note', [[2, 6]])).toEqual({ room: 'kitchen', rooms: ['kitchen'], parts: [], more: 0 })
    const byWall = markTouches(plan, 'ground', 'note', [[2, 7.25]])
    expect(byWall.room).toBe('kitchen')
    expect(byWall.parts[0]).toEqual({ id: 'ext-north', kind: 'wall' })
  })

  it('an arrow: the room its head is in, the rooms it crosses, and the walls it crosses or passes near', () => {
    const touched = markTouches(plan, 'ground', 'arrow', [[2, 2], [4.4, 6]])
    expect(touched.room).toBe('kitchen')
    expect(touched.rooms).toEqual(['kitchen', 'living'])
    const ids = touched.parts.map((p) => p.id)
    expect(ids).toContain('living-north')
    expect(ids).toContain('spine')
    expect(ids).not.toContain('ext-east')
  })

  it('an area: the rooms and parts it overlaps, its room the one at its middle', () => {
    const touched = markTouches(plan, 'ground', 'area', [[7, 4], [8.5, 4], [8.5, 6.5], [7, 6.5]])
    expect(touched.room).toBe('bed2')
    expect([...touched.rooms].sort()).toEqual(['bath', 'bed2'])
    expect(touched.parts.map((p) => p.id)).toContain('bath-north')
    expect(touched.parts.map((p) => p.id)).not.toContain('ext-east')
  })

  it('a line along a wall: the wall, in no room', () => {
    const touched = markTouches(plan, 'ground', 'line', [[4.6, 1], [4.6, 2]])
    expect(touched.room).toBeNull()
    expect(touched.parts[0]).toEqual({ id: 'spine', kind: 'wall' })
  })

  it('says a mark in words for the agent, with a part the plan no longer has said gone', () => {
    draw('arrow', [[2, 2], [4.4, 6]], 'open this up')
    const mark = readMarks(project, 'plan.json').record.marks[0]!
    expect(markLine(plan, mark)).toMatch(/^m1: an arrow on floor "ground" from \(2\.00, 2\.00\) to \(4\.40, 6\.00\), about room "kitchen" \("Kitchen"\): "open this up"\. Touches room "living" \("Living room"\), wall "/)
    const without = { ...plan, walls: plan.walls.filter((w) => w.id !== 'spine') } as FloorPlan
    expect(markLine(without, mark)).toContain('wall "spine" (gone from the plan)')
  })
})
