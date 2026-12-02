/**
 * WRT-102: a part's id changed, in the part and in every place the plan names it. The plan here
 * names one part of each kind in every place a plan can, each by an id found nowhere else, so any
 * of the old id left in the plan after the change is a place the change missed.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { applyPatch } from '../edits'
import { renameIdIn } from '../idRefs'
import { baseTouched } from '../phases'
import { renameId } from '../renameId'

const plan = (): Record<string, unknown> => ({
  version: '1',
  units: 'm',
  floors: [{ id: 'ground', name: 'Ground', roof: { shape: 'flat', eaves: 3, over: { rooms: ['rm-zz'] } } }],
  walls: [
    { id: 'wl-zz', start: [0, 0], end: [6, 0], thickness: 0.2, kind: 'exterior' },
    { id: 'wl-b', start: [6, 0], end: [6, 4], thickness: 0.2, kind: 'exterior' },
    { id: 'wl-c', start: [6, 4], end: [0, 4], thickness: 0.2, kind: 'exterior' },
    { id: 'wl-d', start: [0, 4], end: [0, 0], thickness: 0.2, kind: 'exterior' },
  ],
  rooms: [
    { id: 'rm-zz', name: 'Hall', use: 'hall', boundary: ['wl-zz', 'wl-b', 'wl-c', 'wl-d'], finishes: { faces: [{ wall: 'wl-zz', finish: 'Oak' }], bands: [{ finish: 'Tile', height: 1, wall: 'wl-zz' }, { finish: 'Tile', height: 1, behind: 'it-zz' }] } },
    { id: 'rm-zone', name: 'Zone', partOf: 'rm-zz', boundary: ['wl-zz', 'wl-b', 'wl-c', 'wl-d'] },
  ],
  openings: [
    { id: 'op-zz', wall: 'wl-zz', type: 'door', offset: 1, width: 0.9, height: 2.1, anchor: { from: 'north', room: 'rm-zz' } },
    { id: 'op-b', wall: 'wl-b', type: 'window', offset: 1, width: 1, height: 1.2, sill: 0.9 },
  ],
  items: [{ id: 'it-zz', kind: 'counter', at: [3, 1], size: [1, 0.6], height: 0.9, pass: 'op-b' }],
  front: { wall: 'wl-zz' },
  annotations: [{ id: 'n1', kind: 'tag', text: 'Hall', room: 'rm-zz' }],
  views: [],
  taped: [{ room: 'rm-zz', wall: 'wl-zz', length: 6 }, { room: 'rm-zz', from: ['wl-zz', 'wl-b'], to: ['wl-c', 'wl-d'], length: 7 }],
  accessible: { rooms: ['rm-zz'], routes: [{ from: 'rm-zz', to: 'rm-zone' }] },
  flats: [{ id: 'f1', rooms: ['rm-zz', 'rm-zone'] }],
  floorTypes: [{ id: 'ft', floors: ['ground'], rooms: ['rm-zz'], own: ['wl-zz', 'it-zz', 'op-zz'] }],
  unitTypes: [{ id: 'ut', placements: [{ id: 'p1', rooms: ['rm-zz'] }], own: ['rm-zz'] }],
  marks: [{ part: 'wall', id: 'wl-zz', value: 'start', source: 'measured' }, { part: 'room', id: 'rm-zz', value: 'use', source: 'given' }],
  written: { from: 'rooms', revision: '0123456789abcdef', boundaries: { 'rm-zz': 'aaaaaaaa', 'rm-zone': 'bbbbbbbb' } },
})

/** The strings of a plan, each with the path it is at. */
function strings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]]
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`))
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([k, v]) => [...(k.endsWith('-zz') ? [[`${path}.${k} (key)`, k] as [string, string]] : []), ...strings(v, `${path}.${k}`)])
  return []
}

describe('renameIdIn (WRT-102)', () => {
  it.each([
    ['wall', 'wl-zz', 10],
    ['room', 'rm-zz', 13],
    ['opening', 'op-zz', 1],
    ['item', 'it-zz', 2],
  ] as const)('leaves no place naming the old %s id', (kind, from, moved) => {
    const raw = plan()
    const before = JSON.stringify(raw)
    const { plan: next, moved: count } = renameIdIn(raw, { kind, from, to: 'new-id' })
    expect(JSON.stringify(raw)).toBe(before)
    expect(strings(next).filter(([, value]) => value === from)).toEqual([])
    expect(strings(next).filter(([, value]) => value === 'new-id').length).toBeGreaterThan(count)
    expect(count).toBe(moved)
    expect(parseFloorPlan(next).walls).toHaveLength(4)
  })

  it('moves a room\'s stamp key and keeps the print', () => {
    const { plan: next } = renameIdIn(plan(), { kind: 'room', from: 'rm-zz', to: 'hall' })
    expect((next['written'] as { boundaries: Record<string, string> }).boundaries).toEqual({ hall: 'aaaaaaaa', 'rm-zone': 'bbbbbbbb' })
  })

  it('names only the kind asked: a wall and a room with one id are two parts', () => {
    const both: Record<string, unknown> = { ...plan(), rooms: [{ id: 'wl-zz', name: 'Odd', boundary: ['wl-zz', 'wl-b', 'wl-c', 'wl-d'] }] }
    const { plan: next } = renameIdIn(both, { kind: 'room', from: 'wl-zz', to: 'odd' })
    expect((next['rooms'] as { id: string; boundary: string[] }[])[0]).toMatchObject({ id: 'odd', boundary: ['wl-zz', 'wl-b', 'wl-c', 'wl-d'] })
    expect((next['walls'] as { id: string }[])[0]!.id).toBe('wl-zz')
  })
})

describe('renameId (WRT-102)', () => {
  const read = parseFloorPlan(plan())

  it('makes a patch that applies the rename after the rest', () => {
    const patch = renameId(read, { id: 'wl-zz', to: 'wl-south' })
    expect(patch.said[0]).toContain('"wl-south"')
    expect(patch.said[0]).toContain('10 other places')
    const next = applyPatch(plan(), patch)
    expect((next['walls'] as { id: string }[])[0]!.id).toBe('wl-south')
    expect(parseFloorPlan(next).rooms[0]!.boundary[0]).toBe('wl-south')
  })

  it('refuses an id nothing has, with the nearest', () => {
    expect(() => renameId(read, { id: 'wl-z', to: 'x' })).toThrow(/No room, wall, opening or item .* "wl-zz"/s)
  })

  it('refuses an id another part of the kind has, and the same id', () => {
    expect(() => renameId(read, { id: 'wl-zz', to: 'wl-b' })).toThrow(/already another wall's/)
    expect(() => renameId(read, { id: 'wl-zz', to: 'wl-zz' })).toThrow(/nothing to change/)
  })

  it('allows an id another kind has, and asks which kind when an id is two', () => {
    expect(renameId(read, { id: 'wl-zz', to: 'rm-zone' }).renamed).toEqual({ kind: 'wall', from: 'wl-zz', to: 'rm-zone' })
    const two = parseFloorPlan({ ...plan(), rooms: [{ id: 'wl-zz', name: 'Odd', boundary: ['wl-zz', 'wl-b', 'wl-c', 'wl-d'] }] })
    expect(() => renameId(two, { id: 'wl-zz', to: 'x' })).toThrow(/pass kind/)
    expect(renameId(two, { id: 'wl-zz', to: 'x', kind: 'room' }).renamed?.kind).toBe('room')
    expect(() => renameId(read, { id: 'wl-zz', to: 'x', kind: 'room' })).toThrow(/is not room's/)
  })

  it('is a change to the base when it renames a part of a fit-out\'s shell', () => {
    const base = { walls: new Set(['wl-b']), openings: new Set(['op-b']), items: new Set<string>() }
    expect(baseTouched(renameId(read, { id: 'wl-b', to: 'x' }), base)).toEqual(['wl-b'])
    expect(baseTouched(renameId(read, { id: 'op-b', to: 'x' }), base)).toEqual(['op-b'])
    expect(baseTouched(renameId(read, { id: 'wl-zz', to: 'x' }), base)).toEqual([])
  })
})
