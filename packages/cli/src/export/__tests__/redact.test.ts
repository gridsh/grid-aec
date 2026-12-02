/**
 * VEW-123: a copy safe to publish. Each word leaves out what it says; the plan as read is never
 * changed; and every file written with names and facts left out holds none of the plan's names,
 * ids, facts or address.
 */
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { exportFile, exportsIntoProject, GRID_EXPORT_FORMATS } from '../../command/export'
import { runGrid } from '../../command/main'
import { loadPlan } from '../../command/plan'
import { UsageError } from '../../command/options'
import { openProject, type Project } from '../../fs/projectFiles'
import { readRedact, redactedFileName, redactPlan } from '../redact'

const PLAN = 'two-bed-flat.json'
const sample = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures', PLAN), 'utf8')) as FloorPlan

/** Invented words no export of Grid's would hold by chance. */
const SECRET = { room: 'Quillfeather Vault', note: 'Guard post Zanzibarine', address: '12 Imaginary Lane, Nowhereton', fact: 'Marrowbrook keypad', type: 'Thornvale panel' }

/** The flat with sensitive names, ids, facts, a note, an address and a place. */
function secure(): FloorPlan {
  return {
    ...sample,
    name: 'Holloway Secure Wing',
    site: { address: SECRET.address, name: 'Holloway site', latitude: 51.5, longitude: -0.1 },
    rooms: sample.rooms.map((room) => (room.id === 'bed1' ? { ...room, id: 'armoury', name: SECRET.room, number: 'S-17', properties: { access: SECRET.fact } } : room)),
    openings: sample.openings.map((opening) => (opening.id === 'bed1-door' ? { ...opening, id: 'armoury-door', properties: { lock: SECRET.fact } } : opening)),
    annotations: [{ id: 'note-guard', kind: 'note', text: SECRET.note, at: [1, 1] }],
    types: { walls: [{ id: 'blast', name: SECRET.type }] },
    walls: sample.walls.map((wall, at) => (at === 0 ? { ...wall, wallType: 'blast' } : wall)),
  } as unknown as FloorPlan
}

let root: string
let project: Project

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'grid-redact-')))
  project = openProject(root, root)
  writeFileSync(join(root, 'holloway-secure-wing.json'), JSON.stringify(secure(), null, 2))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('the words', () => {
  it('reads each word once, in order, and gives back the first it does not know', () => {
    expect(readRedact(['facts', 'names', 'facts'])).toEqual(['names', 'facts'])
    expect(readRedact(['names', 'people'])).toEqual({ unknown: 'people' })
  })

  it('names the copy apart from the whole export, never after the plan file once names are left out', () => {
    expect(redactedFileName('holloway.dxf', ['facts'], null)).toBe('holloway-redacted.dxf')
    expect(redactedFileName('holloway.dxf', ['names'], null)).toBe('redacted.dxf')
    expect(redactedFileName('holloway-first.dxf', ['names'], 2)).toBe('redacted-floor-2.dxf')
    expect(redactedFileName('holloway-data.json', ['names'], null)).toBe('redacted-data.json')
  })
})

describe('the plan redacted', () => {
  it('leaves out each kind of opening asked for, and nothing else', () => {
    const plan = secure()
    const doors = redactPlan(plan, ['doors'])
    expect(doors.plan.openings.every((opening) => opening.type !== 'door')).toBe(true)
    expect(doors.plan.openings.some((opening) => opening.type === 'window')).toBe(true)
    expect(doors.counts.openings).toBe(plan.openings.filter((opening) => opening.type === 'door').length)
    expect(redactPlan(plan, ['openings']).plan.openings).toEqual([])
    expect(doors.plan.rooms).toBe(plan.rooms)
  })

  it('leaves out every fact and room number with facts, and keeps the names', () => {
    const made = redactPlan(secure(), ['facts'])
    expect(JSON.stringify(made.plan)).not.toContain(SECRET.fact)
    expect(JSON.stringify(made.plan)).not.toContain('S-17')
    expect(made.counts.facts).toBe(3)
    expect(made.plan.rooms.find((room) => room.id === 'armoury')!.name).toBe(SECRET.room)
  })

  it('renames every part and its id with names, wherever the plan gives the id, and changes no frozen plan', () => {
    const plan = deepFreeze(secure())
    const made = redactPlan(plan, ['names'])
    const text = JSON.stringify(made.plan)
    for (const secret of ['armoury', 'Holloway', SECRET.room, SECRET.note, SECRET.address, SECRET.type, 'blast', '51.5']) expect(text).not.toContain(secret)
    expect(made.plan.rooms.map((room) => room.name)).toEqual(plan.rooms.map((_, at) => `Room ${at + 1}`))
    const vault = made.plan.rooms[plan.rooms.findIndex((room) => room.id === 'armoury')]!
    const door = made.plan.openings.find((opening) => opening.id === made.ids.get('armoury-door'))!
    expect(door.type).toBe('door')
    // The wall the door is in, and the type of the first wall, are the copy's new ids too.
    expect(made.plan.walls.some((wall) => wall.id === door.wall)).toBe(true)
    expect(made.plan.walls[0]!.wallType).toBe(made.ids.get('blast'))
    expect(made.plan.types!.walls![0]!.name).toBe('Wall type 1')
    expect(vault.id).toMatch(/^room-\d+$/)
    // A room's use is Grid's own word, kept.
    expect(made.plan.rooms.map((room) => room.use)).toEqual(plan.rooms.map((room) => room.use))
    expect(plan.rooms.find((room) => room.id === 'armoury')!.name).toBe(SECRET.room)
  })
})

describe('the files', () => {
  const FILE = 'holloway-secure-wing.json'

  it.each(GRID_EXPORT_FORMATS)('%s with names and facts left out holds no name, id, fact or address of the plan', (format) => {
    const { done } = exportsIntoProject(project, FILE, format, { redact: ['names', 'facts'] })
    const one = done[0]!
    expect(one.written).toContain('redacted')
    expect(one.written).not.toContain('holloway')
    expect(one.redacted).toMatch(/^A copy to share: it leaves out the names .* and the facts of your own and the room numbers \(3\)\. The plan file is unchanged\.$/)
    const bytes = readFileSync(one.written)
    for (const text of [bytes.toString('utf8'), bytes.toString('latin1')]) {
      for (const secret of [...Object.values(SECRET), 'armoury', 'Holloway', 'holloway', 'S-17', 'bed2', 'kitchen-window']) expect(text).not.toContain(secret)
    }
    // The plan file is as it was.
    expect(readFileSync(join(root, FILE), 'utf8')).toContain(SECRET.room)
  })

  it('writes a DXF with no dimension and no room area when dimensions are left out', () => {
    const loaded = loadPlan(project, FILE)
    const whole = exportFile(project, loaded, FILE, 'dxf', {}).data as string
    const copy = exportFile(project, loaded, FILE, 'dxf', { redact: ['dimensions'] })
    expect(whole).toContain('\r\nDIMENSION\r\n')
    expect(whole).toMatch(/ m²/)
    expect(copy.data as string).not.toContain('\r\nDIMENSION\r\n')
    expect(copy.data as string).not.toMatch(/ m²/)
    expect(copy.name.fileName).toBe('holloway-secure-wing-redacted.dxf')
    // The names are kept when they are not asked to be left out.
    expect(copy.data as string).toContain(SECRET.room)
  })

  it('refuses dimensions for a format that writes no dimension lines, and a word it does not know', () => {
    const loaded = loadPlan(project, FILE)
    expect(() => exportFile(project, loaded, FILE, 'glb', { redact: ['dimensions'] })).toThrow(UsageError)
    expect(() => exportFile(project, loaded, FILE, 'dxf', { redact: ['people'] })).toThrow(/is not one Grid leaves out/)
  })

  it('grid export --redact writes the copy and says what it leaves out', async () => {
    const out: string[] = []
    const err: string[] = []
    const code = await runGrid(['export', FILE, '--format', 'dxf', '--redact', 'names,doors', '--project', root], { cwd: root, stdoutIsTerminal: false, stdout: (text) => out.push(String(text)), stderr: (text) => err.push(text) })
    expect(code).toBe(0)
    expect(out.join('')).toContain('redacted.dxf')
    expect(err.join('')).toContain('A copy to share: it leaves out the names')
    expect(err.join('')).toContain('the doors (4)')
  })
})
