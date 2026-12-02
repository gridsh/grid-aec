/**
 * CMD-118: review notes beside the plan are numbered, keep who raised and answered them, the parts
 * they are about and the plan version they were raised at, and say what changed since.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openProject, type Project } from '../../fs/projectFiles'
import { loadPlan } from '../../command/plan'
import { setMarker } from '../../versions/markers'
import { revisionOfText } from '../../edit/revision'
import { answerNote, noteStates, raiseNote, readReview, ReviewRefused, type ReviewedPlan } from '../notes'

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/two-bed-flat.json'), 'utf8')

let dir: string
let project: Project
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-review-notes-'))
  writeFileSync(join(dir, 'plan.json'), FLAT)
  project = openProject(dir, dir)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function reviewed(): ReviewedPlan {
  const loaded = loadPlan(project, 'plan.json')
  return { plan: loaded.plan, text: readFileSync(join(dir, 'plan.json'), 'utf8') }
}

describe('raising a note', () => {
  it('numbers notes from 1 and keeps who, the parts and the revision, in a file beside the plan', () => {
    const first = raiseNote(project, 'plan.json', reviewed(), { text: 'The hall is narrow', by: 'reviewer-2', about: ['hall'] })
    const second = raiseNote(project, 'plan.json', reviewed(), { text: 'The plan has no store', by: 'reviewer-3', about: [] })
    expect(first.file).toBe('plan.review.json')
    expect(first.note).toMatchObject({ number: 1, by: 'reviewer-2', status: 'open', about: ['hall'], raisedAt: { revision: revisionOfText(FLAT) } })
    // The room and the walls of its outline.
    expect(first.note.parts[0]).toMatchObject({ kind: 'room', id: 'hall' })
    expect(first.note.parts.some((p) => p.kind === 'wall')).toBe(true)
    expect(second.note.number).toBe(2)
    expect(second.note.parts).toEqual([])
    expect(readReview(project, 'plan.json').review.notes.map((n) => n.by)).toEqual(['reviewer-2', 'reviewer-3'])
    // The plan is never changed.
    expect(readFileSync(join(dir, 'plan.json'), 'utf8')).toBe(FLAT)
  })

  it('records the start marker set at this revision, or the one named, and refuses one that is not there', () => {
    setMarker(project, 'plan.json', 'start', FLAT)
    const found = raiseNote(project, 'plan.json', reviewed(), { text: 'A note', by: 'a', about: [] })
    expect(found.note.raisedAt.marker).toBe('start')
    expect(() => raiseNote(project, 'plan.json', reviewed(), { text: 'A note', by: 'a', about: [], marker: 'nope' })).toThrow(/no marker "nope"/)
  })

  it('never gives a number twice, even after the last note is taken out of the file', () => {
    raiseNote(project, 'plan.json', reviewed(), { text: 'One', by: 'a', about: [] })
    raiseNote(project, 'plan.json', reviewed(), { text: 'Two', by: 'a', about: [] })
    const file = join(dir, 'plan.review.json')
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { notes: unknown[] }
    writeFileSync(file, JSON.stringify({ ...raw, notes: raw.notes.slice(0, 1) }))
    expect(raiseNote(project, 'plan.json', reviewed(), { text: 'Three', by: 'a', about: [] }).note.number).toBe(3)
  })

  it('refuses an empty note or name, and a file it cannot read, which it leaves as it was', () => {
    expect(() => raiseNote(project, 'plan.json', reviewed(), { text: ' ', by: 'a', about: [] })).toThrow(ReviewRefused)
    expect(() => raiseNote(project, 'plan.json', reviewed(), { text: 'A note', by: '', about: [] })).toThrow(ReviewRefused)
    writeFileSync(join(dir, 'plan.review.json'), '{ not json')
    expect(() => raiseNote(project, 'plan.json', reviewed(), { text: 'A note', by: 'a', about: [] })).toThrow(/plan\.review\.json is not JSON/)
    expect(readFileSync(join(dir, 'plan.review.json'), 'utf8')).toBe('{ not json')
  })
})

describe('answering a note', () => {
  it('adds each reply and status to the thread with who gave it, and keeps the note as raised', () => {
    raiseNote(project, 'plan.json', reviewed(), { text: 'The hall is narrow', by: 'reviewer-2', about: ['hall'] })
    answerNote(project, 'plan.json', { number: 1, by: 'lead', text: 'Widened', status: 'answered' })
    const done = answerNote(project, 'plan.json', { number: 1, by: 'reviewer-2', status: 'closed' })
    expect(done.note).toMatchObject({ text: 'The hall is narrow', by: 'reviewer-2', status: 'closed' })
    expect(done.note.thread.map((s) => [s.by, s.text ?? null, s.status ?? null])).toEqual([
      ['lead', 'Widened', 'answered'],
      ['reviewer-2', null, 'closed'],
    ])
  })

  it('refuses a number there is none of, and an answer with neither reply nor status', () => {
    expect(() => answerNote(project, 'plan.json', { number: 4, by: 'a', text: 'x' })).toThrow(/no review notes yet/)
    raiseNote(project, 'plan.json', reviewed(), { text: 'One', by: 'a', about: [] })
    expect(() => answerNote(project, 'plan.json', { number: 4, by: 'a', text: 'x' })).toThrow(/numbered 1 to 1/)
    expect(() => answerNote(project, 'plan.json', { number: 1, by: 'a' })).toThrow(ReviewRefused)
  })
})

describe('a note against the plan now', () => {
  it('says the plan changed and which of its parts changed or are gone', () => {
    raiseNote(project, 'plan.json', reviewed(), { text: 'The hall is narrow', by: 'a', about: ['hall'] })
    raiseNote(project, 'plan.json', reviewed(), { text: 'The bath door', by: 'a', about: ['door-bath'] })
    raiseNote(project, 'plan.json', reviewed(), { text: 'Bed 2', by: 'a', about: ['bed2'] })
    let states = noteStates(reviewed(), readReview(project, 'plan.json').review.notes)
    expect(states.map((s) => s.planChanged)).toEqual([false, false, false])
    const plan = JSON.parse(FLAT) as { rooms: { id: string; name: string }[]; openings: { id: string }[] }
    plan.rooms.find((r) => r.id === 'hall')!.name = 'Entrance hall'
    plan.openings = plan.openings.filter((o) => o.id !== 'door-bath')
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan, null, 2))
    states = noteStates(reviewed(), readReview(project, 'plan.json').review.notes)
    expect(states.map((s) => s.planChanged)).toEqual([true, true, true])
    expect(states[0]!.changed.map((p) => `${p.kind} ${p.id}`)).toEqual(['room hall'])
    expect(states[1]!.gone).toEqual(['door-bath'])
    expect(states[2]!.changed).toEqual([])
  })
})
