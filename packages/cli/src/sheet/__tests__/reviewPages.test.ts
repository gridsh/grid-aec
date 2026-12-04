/**
 * SHT-64: a sheet asked for its record prints a revision block from the start markers, the
 * brief's lines and the notes set aside as seen; a sheet not asked prints none of them.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openProject, type Project } from '../../fs/projectFiles'
import { checkPlan } from '../../command/check'
import { loadPlan } from '../../command/plan'
import { UsageError } from '../../command/options'
import { markSeen } from '../../seen/marks'
import { setMarker } from '../../versions/markers'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { sheetDate, sheetPages } from '../pages'
import { includeOption } from '../sheetFile'
import { readReview, revisionLetter, REVIEW_PARTS, reviewPartsOf, type ReviewPart } from '../reviewPages'

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/two-bed-flat.json'), 'utf8')
const date = new Date('2026-11-21T12:00:00Z')

let dir: string
let project: Project
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-sheet-review-'))
  writeFileSync(join(dir, 'plan.json'), FLAT)
  project = openProject(dir, dir)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function sheetWith(parts: readonly ReviewPart[] = REVIEW_PARTS, layout: 'client' | 'check' = 'check') {
  const loaded = loadPlan(project, 'plan.json')
  return sheetPages(loaded, null, layout, { name: 'plan', date, review: readReview(project, 'plan.json', loaded, parts) })
}

describe('the revision block', () => {
  it('letters the markers oldest first, with the day, who set each and its note, else its name', () => {
    setMarker(project, 'plan.json', 'start', FLAT, '2026-11-02T09:00:00.000Z', { by: 'A. Architect', note: 'First layout for the client' })
    setMarker(project, 'plan.json', 'after-review', FLAT, '2026-11-09T09:00:00.000Z')
    const page = sheetWith(['revisions']).pages.find((p) => p.title === 'Revisions')!
    expect(page.table!.rows).toEqual([
      { name: 'A', detail: `${sheetDate(new Date('2026-11-02T09:00:00Z'))}, by A. Architect: First layout for the client`, area: '' },
      { name: 'B', detail: `${sheetDate(new Date('2026-11-09T09:00:00Z'))}: after-review`, area: '' },
    ])
    expect(page.topLine).toContain('/ Revisions')
  })

  it('says there is none to list when no marker is kept', () => {
    const page = sheetWith(['revisions']).pages.find((p) => p.title === 'Revisions')!
    expect(page.table!.rows).toEqual([])
    expect(page.notes.join(' ')).toContain('No start marker is kept beside the plan')
  })

  it('says in one line why a markers file that cannot be read was not, and is made all the same', () => {
    writeFileSync(join(dir, 'plan.markers.json'), 'not json')
    const page = sheetWith(['revisions']).pages.find((p) => p.title === 'Revisions')!
    expect(page.notes).toEqual(['Not read: plan.markers.json is not JSON. Remove it, or set the markers again.'])
  })

  it('runs A to Z, then AA', () => {
    expect([0, 1, 25, 26, 27].map(revisionLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AB'])
  })
})

describe('the brief page', () => {
  it('lists each line met or missed, with the counts, never a score', () => {
    writeFileSync(join(dir, 'plan.brief.json'), JSON.stringify({
      version: '1',
      rooms: [
        { use: 'bedroom', count: 2, level: 'must', source: 'given', quote: 'two bedrooms' },
        { use: 'bedroom', count: 4, level: 'should', source: 'given', quote: 'four bedrooms would be better' },
      ],
    }))
    const page = sheetWith(['brief']).pages.find((p) => p.title === 'Brief')!
    const states = page.table!.rows.map((row) => row.name)
    expect(states).toContain('Met')
    expect(states).toContain('Missed')
    expect(page.table!.total!.detail).toMatch(/^1 met, 1 missed, 0 open, 0 differing$/)
    expect(page.table!.note).toContain('nothing about any rule')
    expect(page.notes).toEqual([])
  })

  it('says when there is no brief', () => {
    const page = sheetWith(['brief']).pages.find((p) => p.title === 'Brief')!
    expect(page.notes.join(' ')).toMatch(/No brief is kept beside the plan/)
  })
})

describe('the seen page', () => {
  it('lists each note set aside as seen with who set it aside, the day and the reason', () => {
    writeFileSync(join(dir, 'plan.json'), readFileSync(resolve(__dirname, '../../../fixtures/front-door-into-bedroom.json'), 'utf8'))
    const loaded = loadPlan(project, 'plan.json')
    const lines = checkPlan(loaded, {}).result.lines
    expect(lines.length).toBeGreaterThan(0)
    markSeen(project, 'plan.json', loaded, lines[0]!, { reason: 'Kept small on purpose', by: 'B. Reviewer', at: '2026-11-20T10:00:00.000Z' }, lines)
    const page = sheetWith(['seen']).pages.find((p) => p.title === 'Notes seen')!
    expect(page.table!.rows).toEqual([{ name: `1. ${lines[0]!.message}`, detail: `by B. Reviewer on ${sheetDate(new Date('2026-11-20T10:00:00Z'))}: Kept small on purpose`, area: '' }])
  })

  it('says when no note is set aside', () => {
    const page = sheetWith(['seen']).pages.find((p) => p.title === 'Notes seen')!
    expect(page.notes).toContain('No note of the check is set aside as seen.')
  })
})

describe('asking for it', () => {
  it('adds the pages last, in their order, on a client or a check sheet', () => {
    for (const layout of ['client', 'check'] as const) {
      const titles = sheetWith(REVIEW_PARTS, layout).pages.map((p) => p.title)
      expect(titles.slice(-3)).toEqual(['Revisions', 'Brief', 'Notes seen'])
    }
  })

  it('adds the pages last on a works sheet too (CMD-143)', () => {
    writeFileSync(join(dir, 'refurbishment.json'), readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/refurbishment.json'), 'utf8'))
    const loaded = loadPlan(project, 'refurbishment.json')
    const sheet = sheetPages(loaded, null, 'works', { name: 'refurbishment', date, review: readReview(project, 'refurbishment.json', loaded, REVIEW_PARTS) })
    expect(sheet.pages[0]!.title).toBe('Works')
    expect(sheet.pages.map((p) => p.title).slice(-3)).toEqual(['Revisions', 'Brief', 'Notes seen'])
    expect(includeOption('revisions,seen', 'works')).toEqual(['revisions', 'seen'])
  })

  it('prints none of it on a sheet not asked', () => {
    setMarker(project, 'plan.json', 'start', FLAT, '2026-11-02T09:00:00.000Z', { by: 'A. Architect' })
    const loaded = loadPlan(project, 'plan.json')
    const sheet = sheetPages(loaded, null, 'check', { name: 'plan', date })
    const text = JSON.stringify(sheet)
    expect(text).not.toContain('A. Architect')
    expect(sheet.pages.map((p) => p.title)).not.toContain('Revisions')
  })

  it('reads the words of --include, and refuses one it does not know or a drawing', () => {
    expect(includeOption('seen, revisions', 'check')).toEqual(['revisions', 'seen'])
    expect(includeOption(undefined, 'client')).toEqual([])
    expect(() => includeOption('revisions,notes', 'client')).toThrow(UsageError)
    expect(() => includeOption('', 'client')).toThrow(/--include takes revisions, brief or seen/)
    expect(() => includeOption('brief', 'drawing')).toThrow(/not a drawing/)
    expect(reviewPartsOf(['brief', 'x']).unknown).toBe('x')
  })

  it('writes the pages in the sheet\'s language', async () => {
    await loadLanguage('es')
    setMarker(project, 'plan.json', 'start', FLAT, '2026-11-02T09:00:00.000Z', { by: 'A. Architect', note: 'Primera' })
    const loaded = loadPlan(project, 'plan.json')
    const sheet = sheetPages(loaded, null, 'check', { name: 'plan', date, language: 'es', review: readReview(project, 'plan.json', loaded, REVIEW_PARTS, 'es') })
    expect(sheet.pages.map((p) => p.title).slice(-3)).toEqual(['Revisiones', 'Encargo', 'Notas vistas'])
    expect(sheet.pages.at(-3)!.table!.rows[0]!.detail).toContain('por A. Architect: Primera')
  })
})
