/**
 * SHT-68: the take-off by wall through all three doors: `grid_takeoff by=wall`, `grid takeoff --by
 * wall` and the library's `wallTakeoff`, each giving the same segments and totals. The room is
 * 6.00 by 4.00 m outside, its walls 0.30 m and 2.70 m high, with a 0.90 by 2.10 m door and a 1.20
 * by 1.20 m window.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { door, exterior, room, window_ } from '@ongrid/floorplan/test-support/plans'
import { wallTakeoff } from '../../api'
import { runGrid } from '../../command/main'
import { roundedData } from '../figures'
import { bench, type Bench } from './replay/harness'

const thick = { thickness: 0.3, height: 2.7 }
const BOX: FloorPlan = {
  version: '1',
  units: 'm',
  walls: [
    exterior('s', [0.15, 0.15], [5.85, 0.15], thick),
    exterior('e', [5.85, 0.15], [5.85, 3.85], thick),
    exterior('n', [5.85, 3.85], [0.15, 3.85], thick),
    exterior('w', [0.15, 3.85], [0.15, 0.15], thick),
  ],
  rooms: [room('r', 'Room', ['s', 'e', 'n', 'w'])],
  openings: [door('d', 's', 1.0), window_('win', 'n', 2.0)],
}

interface Segment { readonly tag: string; readonly length: number; readonly openings: readonly { readonly mark: string; readonly area: number }[]; readonly faces: readonly { readonly length: number; readonly net: number; readonly outside: boolean }[] }

let b: Bench
let dir: string
beforeAll(() => {
  b = bench({ 'box.json': BOX })
  dir = mkdtempSync(join(tmpdir(), 'grid-takeoff-by-wall-'))
  writeFileSync(join(dir, 'box.json'), JSON.stringify(BOX))
})
afterAll(() => {
  b.close()
  rmSync(dir, { recursive: true, force: true })
})

async function cli(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (text) => (out += text), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

describe('the take-off by wall in all three doors (SHT-68)', () => {
  it('gives each segment by its tag in the tool: 18.80 m of centre line, the door\'s 1.89 m² off each face of its wall', async () => {
    const reply = await b.call('grid_takeoff', { plan: 'box.json', by: 'wall' })
    expect(reply.isError, reply.text).toBe(false)
    const segments = reply.data!['segments'] as Segment[]
    expect(segments).toHaveLength(4)
    expect(segments.reduce((sum, s) => sum + s.length, 0)).toBeCloseTo(18.8, 9)
    const doorWall = segments.find((s) => s.openings.some((o) => o.mark === 'D1'))!
    expect(doorWall.openings[0]!.area).toBeCloseTo(1.89, 9)
    for (const face of doorWall.faces) expect(face.net).toBeCloseTo(face.length * 2.7 - 1.89, 9)
    expect(reply.text).toContain(`${doorWall.tag} (exterior, 0.30 m thick, 2.70 m high): centre line 5.70 m, 4.80 m less openings; gross 15.39 m²; openings off D1 1.89 m². Faces: "Room" 5.40 m, net 12.69 m²; outside 6.00 m, net 14.31 m².`)
    expect(reply.text).toContain('By kind: exterior 18.80 m on the centre line (16.70 m less openings; walls 4, segments 4)')
    // The take-off by room's walls, the same metres.
    const byRoom = await b.call('grid_takeoff', { plan: 'box.json' })
    expect((byRoom.data!['walls'] as { gross: number }[])[0]!.gross).toBeCloseTo((reply.data!['byKind'] as { length: number }[])[0]!.length, 9)
  })

  it('refuses for, rooms and margin with by=wall', async () => {
    for (const more of [{ for: 'estimate' }, { rooms: ['r'] }, { margin: 0.3 }]) {
      const reply = await b.call('grid_takeoff', { plan: 'box.json', by: 'wall', ...more })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain('by=wall is the take-off by wall segment')
    }
  })

  it('prints the same from the command, and a row a segment with --csv', async () => {
    const tool = await b.call('grid_takeoff', { plan: 'box.json', by: 'wall' })
    const json = await cli('takeoff', 'box.json', '--by', 'wall', '--json')
    expect(json.status, json.err).toBe(0)
    expect((JSON.parse(json.out) as { segments: unknown }).segments).toEqual(tool.data!['segments'])
    const csv = await cli('takeoff', 'box.json', '--by', 'wall', '--csv')
    expect(csv.status, csv.err).toBe(0)
    const rows = csv.out.trim().split('\n')
    expect(rows[0]).toBe('row,floor,tag,wall,kind,type,thickness m,height m,length m,netLength m,gross m2,net m2,left rooms,left m,leftNet m2,right rooms,right m,rightNet m2,openings')
    expect(rows.filter((row) => row.startsWith('segment,'))).toHaveLength(4)
    expect(rows.filter((row) => row.startsWith('kind,') && row.includes(',exterior,'))).toHaveLength(1)
  })

  it('gives the same from the library', async () => {
    const tool = await b.call('grid_takeoff', { plan: 'box.json', by: 'wall' })
    const library = wallTakeoff(BOX)
    expect(library.ok).toBe(true)
    if (!library.ok) return
    // The tool's figures rounded at its edge, to the millimetre and the hundredth of a square metre.
    expect(roundedData({ segments: library.takeoff.segments })['segments']).toEqual(tool.data!['segments'])
    expect(library.takeoff.byKind[0]!.length).toBeCloseTo(18.8, 9)
    const refused = wallTakeoff(BOX, { floor: 'attic' })
    expect(refused.ok).toBe(false)
  })
})
