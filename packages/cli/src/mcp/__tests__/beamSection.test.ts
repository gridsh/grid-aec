/**
 * SHT-42: grid_view kind=section names the downstand beams it cuts and each room's clear height
 * under its lowest soffit, in words and in its data.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/** A deck 30 m by 20 m, walls 2.6 m high, with 0.5 m beams on the grid's x lines. */
function deck(beams: boolean): string {
  const corners: [number, number][] = [[0, 0], [30, 0], [30, 20], [0, 20]]
  const walls = corners.map((start, i) => ({ id: `w${i + 1}`, start, end: corners[(i + 1) % 4], thickness: 0.2, height: 2.6 }))
  return JSON.stringify({
    walls,
    rooms: [{ id: 'r1', name: 'Parking', use: 'parking', boundary: ['w1', 'w2', 'w3', 'w4'] }],
    openings: [],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [7.5, 7.5, 7.5, 7.5], ...(beams ? { beam: { depth: 0.5 } } : {}) }, y: { spacing: [10, 10] } }],
  })
}

function context(beams: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'grid-beam-section-'))
  made.push(dir)
  writeFileSync(join(dir, 'plan.json'), deck(beams))
  return { project: openProject(dir, dir) }
}

const view = GRID_TOOLS.find((t) => t.name === 'grid_view')!
const call = async (beams: boolean) => view.run(readArgs(view, { plan: 'plan.json', kind: 'section', cut: { from: [-1, 5], to: [31, 5] } }), context(beams))

describe('SHT-42: a section through downstand beams', () => {
  it('names the beams it cuts and the clear height under them', async () => {
    const answer = await call(true)
    expect(answer.text).toContain('It cuts 2 walls, 5 beams and 1 room')
    expect(answer.text).toContain('"Parking" 2.60 m (not stated), clear 2.10 m under beam "g:1@ground"')
    const data = answer.data as { section: { cut: { kind: string; id: string }[]; rooms: { soffit?: { kind: string; level: number }; clearHeight?: number }[] } }
    expect(data.section.cut.filter((c) => c.kind === 'beam').map((c) => c.id)).toEqual(['g:1@ground', 'g:2@ground', 'g:3@ground', 'g:4@ground', 'g:5@ground'])
    expect(data.section.rooms[0]!.soffit).toMatchObject({ kind: 'beam' })
    expect(data.section.rooms[0]!.clearHeight).toBeCloseTo(2.1, 6)
  })

  it('says nothing of beams where the grid carries none', async () => {
    const answer = await call(false)
    // SHT-62's build-up line counts the footings and ground beams drawn under the slab: foundations, not the grid's beams.
    expect(answer.text.replace('footings and ground beams', 'footings')).not.toContain('beam')
    expect((answer.data as { section: { rooms: { soffit?: unknown }[] } }).section.rooms[0]!.soffit).toBeUndefined()
  })
})
