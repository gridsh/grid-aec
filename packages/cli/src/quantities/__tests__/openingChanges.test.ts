/**
 * CMD-78: the openings existing against proposed, paired by where they stand, with their hole
 * area before and after, the change and the status, and the totals by face, room and in all.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { refurbishment } from '@ongrid/floorplan/test-support/phases'
import { openingChangesBetween, openingChangesByPhase, openingChangesCsv, type OpeningChanges } from '../openingChanges'

const statusOf = (changes: OpeningChanges, id: string): string | undefined => changes.rows.find((r) => r.id === id)?.status

/** A one-room survey: a door south, two windows north, the east one blocked up. */
const SURVEY = {
  version: '1',
  north: 0,
  walls: [
    { id: 's', start: [0, 0], end: [6, 0], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 'e', start: [6, 0], end: [6, 4], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 'n', start: [6, 4], end: [0, 4], thickness: 0.3, height: 3, kind: 'exterior' },
    { id: 'w', start: [0, 4], end: [0, 0], thickness: 0.3, height: 3, kind: 'exterior' },
  ],
  rooms: [{ id: 'hall', name: 'Hall', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [
    { id: 'door', wall: 's', type: 'door', offset: 2, width: 1, height: 2 },
    { id: 'west-window', wall: 'n', type: 'window', offset: 4, width: 1, height: 1.5, sill: 0.9 },
    { id: 'east-window', wall: 'n', type: 'window', offset: 1, width: 1, height: 1.5, sill: 0.9, properties: { blocked: true } },
  ],
}

/** The proposal, written afresh under other ids: the door widened, the east window open, the west one blocked, a new window east. */
const PROPOSAL = {
  ...SURVEY,
  openings: [
    { id: 'D1', wall: 's', type: 'door', offset: 1.9, width: 1.2, height: 2 },
    { id: 'W1', wall: 'n', type: 'window', offset: 4, width: 1, height: 1.5, sill: 0.9, properties: { blocked: true } },
    { id: 'W2', wall: 'n', type: 'window', offset: 1, width: 1, height: 1.5, sill: 0.9 },
    { id: 'W3', wall: 'e', type: 'window', offset: 1.5, width: 1, height: 1, sill: 1 },
  ],
}

const plan = (raw: unknown): FloorPlan => parseFloorPlan(raw)

describe('the openings existing against proposed (CMD-78)', () => {
  it('reads a refurbishment by phase: widened, blocked, new and removed', () => {
    const changes = openingChangesByPhase(refurbishment())
    expect(statusOf(changes, 'd-bath')).toBe('widened')
    const bath = changes.rows.find((r) => r.id === 'd-bath')!
    expect(bath.existing?.width).toBe(0.7)
    expect(bath.proposed?.width).toBe(0.9)
    expect(bath.change).toBeCloseTo(0.42, 6)
    // The south window is filled in a wall that stays; the kitchen door went with its wall.
    expect(statusOf(changes, 'win-south-old')).toBe('blocked')
    expect(statusOf(changes, 'd-kitchen')).toBe('removed')
    expect(statusOf(changes, 'win-living')).toBe('new')
    expect(statusOf(changes, 'd-study')).toBe('new')
    expect(statusOf(changes, 'd-front')).toBe('kept')
    expect(changes.rows.find((r) => r.id === 'win-south-old')!.face).toBe('south')
    expect(changes.rows.find((r) => r.id === 'd-living')!.face).toBe('inside')
  })

  it('pairs two plans by place, whatever their ids, and reads blocked: true as a filled hole', () => {
    const changes = openingChangesBetween(plan(SURVEY), plan(PROPOSAL))
    expect(changes.rows.map((r) => [r.id, r.status])).toEqual([
      ['D1', 'widened'],
      ['W1', 'blocked'],
      ['W2', 'reopened'],
      ['W3', 'new'],
    ])
    const reopened = changes.rows.find((r) => r.id === 'W2')!
    expect(reopened.existing).toMatchObject({ id: 'east-window', blocked: true, area: 0 })
    expect(reopened.proposed).toMatchObject({ blocked: false, area: 1.5 })
    expect(reopened.change).toBe(1.5)
  })

  it('adds the totals up by face, by room and in all', () => {
    const changes = openingChangesBetween(plan(SURVEY), plan(PROPOSAL))
    expect(changes.faces.map((f) => [f.key, f.before, f.after, f.change])).toEqual([
      ['north', 1.5, 1.5, 0],
      ['east', 0, 1, 1],
      ['south', 2, 2.4, 0.4],
    ])
    expect(changes.rooms).toEqual([{ key: 'hall', name: 'Hall', openings: 4, before: 3.5, after: 4.9, change: 1.4 }])
    expect(changes.total).toMatchObject({ openings: 4, before: 3.5, after: 4.9, change: 1.4 })
    const sum = changes.faces.reduce((n, f) => n + f.change, 0)
    expect(sum).toBeCloseTo(changes.total.change, 6)
    expect(changes.counts).toMatchObject({ widened: 1, blocked: 1, reopened: 1, new: 1, kept: 0 })
  })

  it('keeps an opening of the same size and says a narrowed one', () => {
    const narrower = { ...SURVEY, openings: [{ ...SURVEY.openings[0]!, width: 0.8 }, SURVEY.openings[1]!, SURVEY.openings[2]!] }
    const changes = openingChangesBetween(plan(SURVEY), plan(narrower))
    expect(statusOf(changes, 'door')).toBe('narrowed')
    expect(statusOf(changes, 'west-window')).toBe('kept')
    expect(statusOf(changes, 'east-window')).toBe('kept')
  })

  it('narrows the rows to a floor', () => {
    expect(openingChangesBetween(plan(SURVEY), plan(PROPOSAL), ['no-such-floor']).rows).toEqual([])
  })

  it('writes the rows and then the totals as CSV', () => {
    const text = openingChangesCsv(openingChangesBetween(plan(SURVEY), plan(PROPOSAL)))
    const lines = text.trim().split('\n')
    expect(lines[0]).toBe('row,number,mark,id,type,floor,face,side 1,side 2,width m before,height m before,sill m before,width m after,height m after,sill m after,area m2 before,area m2 after,area m2 change,status')
    expect(lines[1]).toMatch(/^opening,1,D1,D1,door,.*,south,.*,1,2,0,1\.2,2,0,2,2\.4,0\.4,widened$/)
    expect(lines.some((l) => l.startsWith('face,1,,,,,east,'))).toBe(true)
    expect(lines.some((l) => l.startsWith('room,4,,hall,,,,Hall,'))).toBe(true)
    expect(lines.some((l) => /^all,4,.*,3\.5,4\.9,1\.4,$/.test(l))).toBe(true)
  })
})
