/**
 * CMD-131: a DXF and an IFC Grid exported, changed as a drafter changes them, read back into the
 * plan by grid_read_back: each change comes back as Grid's edit, nothing else changes, and what
 * Grid does not read back is listed.
 */
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from '../../mcp/__tests__/replay/harness'
import { readDxfParts } from '../dxfParts'

type Part = Record<string, unknown>
type Plan = Record<string, unknown>

/**
 * A house 8 by 5: a partition `p` at x = 4 between the living room and a bedroom, a wall `q` off it
 * splitting the bedroom from a study, a door in each, a window, a bed and a column.
 */
function house(): Plan {
  const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior', thickness = 0.2) => ({ id, start, end, thickness, height: 2.7, kind })
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 5]), wall('n', [8, 5], [0, 5]), wall('w', [0, 5], [0, 0]),
      wall('p', [4, 0], [4, 5], 'interior', 0.1), wall('q', [4, 2.5], [8, 2.5], 'interior', 0.1),
    ],
    rooms: [
      { id: 'living', name: 'Living', use: 'living', boundary: ['s', 'p', 'n', 'w'] },
      { id: 'bed', name: 'Bedroom', use: 'bedroom', boundary: ['s', 'e', 'q', 'p'] },
      { id: 'study', name: 'Study', use: 'office', boundary: ['q', 'e', 'n', 'p'] },
    ],
    openings: [
      { id: 'd1', wall: 'p', type: 'door', offset: 0.5, width: 0.9, sill: 0, height: 2.1 },
      { id: 'd2', wall: 'q', type: 'door', offset: 1, width: 0.8, sill: 0, height: 2.1 },
      { id: 'win', wall: 's', type: 'window', offset: 1, width: 1.2, sill: 0.9, height: 1.2 },
    ],
    items: [{ id: 'bed1', kind: 'bed', at: [6, 1.2], size: [1.4, 2], height: 0.5 }],
    columns: [{ id: 'c1', shape: 'square', width: 0.3, at: [2, 2.5] }],
  }
}

let b: Bench
const file = (name: string): Plan => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Plan
const byId = (plan: Plan, key: string, id: string): Part => ((plan[key] as Part[] | undefined) ?? []).find((p) => p['id'] === id)!
const text = (name: string): string => readFileSync(join(b.folder, name), 'utf8')
async function call(name: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeEach(() => {
  b = bench({ 'plan.json': house() })
})
afterEach(() => b.close())

// --- A DXF edited as a CAD program edits it: its pairs, entity by entity ---------------------------

interface Entity {
  readonly type: string
  readonly pairs: [string, string][]
}

function entities(dxf: string): { head: string[]; list: Entity[]; tail: string[] } {
  const lines = dxf.split('\r\n')
  const pairs: [string, string][] = []
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i]!, lines[i + 1]!])
  const start = pairs.findIndex((p, i) => p[0].trim() === '2' && p[1] === 'ENTITIES' && pairs[i - 1]![1] === 'SECTION') + 1
  const end = pairs.findIndex((p, i) => i > start && p[0].trim() === '0' && p[1] === 'ENDSEC')
  const list: Entity[] = []
  for (const pair of pairs.slice(start, end)) {
    if (pair[0].trim() === '0') list.push({ type: pair[1], pairs: [pair] })
    else list[list.length - 1]!.pairs.push(pair)
  }
  const flat = (ps: [string, string][]): string[] => ps.flatMap(([c, v]) => [c, v])
  return { head: flat(pairs.slice(0, start)), list, tail: flat(pairs.slice(end)) }
}

function joinDxf(parts: ReturnType<typeof entities>): string {
  return [...parts.head, ...parts.list.flatMap((e) => e.pairs.flatMap(([c, v]) => [c, v])), ...parts.tail, ''].join('\r\n')
}

/** The ids an entity's GRID data names, after its kind. */
function named(entity: Entity): { kind: string; ids: string[] } | null {
  const at = entity.pairs.findIndex(([c, v]) => c.trim() === '1001' && v === 'GRID')
  if (at < 0) return null
  const words = entity.pairs.slice(at + 1).filter(([c]) => c.trim() === '1000').map(([, v]) => v)
  return { kind: words[0]!, ids: words.slice(1) }
}

const isOf = (entity: Entity, type: string, kind: string, ids: readonly string[]): boolean => {
  const n = named(entity)
  return entity.type === type && n !== null && n.kind === kind && JSON.stringify([...n.ids].sort()) === JSON.stringify([...ids].sort())
}

/** Every point of the entity moved where `move` says. */
function movePoints(entity: Entity, move: (x: number, y: number) => [number, number]): void {
  const ps = entity.pairs
  for (let i = 0; i < ps.length; i++) {
    const code = Number(ps[i]![0].trim())
    if (code !== 10 && code !== 11) continue
    const j = ps.findIndex((p, k) => k > i && Number(p[0].trim()) === code + 10)
    const [x, y] = move(Number(ps[i]![1]), Number(ps[j]![1]))
    ps[i] = [ps[i]![0], x.toFixed(6)]
    ps[j] = [ps[j]![0], y.toFixed(6)]
  }
}

function setPair(entity: Entity, code: number, value: string): void {
  const at = entity.pairs.findIndex(([c]) => Number(c.trim()) === code)
  if (at >= 0) entity.pairs[at] = [entity.pairs[at]![0], value]
  else entity.pairs.splice(entity.pairs.findIndex(([c]) => c.trim() === '1001'), 0, [String(code), value])
}

/** An insert's attribute, by its tag: the ATTRIB entities after the insert. */
function setAttribute(list: Entity[], insert: Entity, tag: string, value: string): void {
  for (let i = list.indexOf(insert) + 1; i < list.length && list[i]!.type === 'ATTRIB'; i++) {
    const attrib = list[i]!
    if (attrib.pairs.some(([c, v]) => c.trim() === '2' && v === tag)) setPair(attrib, 1, value)
  }
}

/** The entity and, for an insert, its attributes and SEQEND, taken out. */
function remove(list: Entity[], entity: Entity): void {
  const at = list.indexOf(entity)
  let n = 1
  while (at + n < list.length && (list[at + n]!.type === 'ATTRIB' || list[at + n]!.type === 'SEQEND')) n++
  list.splice(at, n)
}

async function exportDxf(): Promise<ReturnType<typeof entities>> {
  await call('grid_export', { plan: 'plan.json', format: 'dxf', out: 'drafter.dxf' })
  return entities(text('drafter.dxf'))
}

describe('grid_read_back from a DXF', () => {
  it('reads an unchanged export as no change, and writes nothing', async () => {
    await exportDxf()
    const reply = await b.call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toMatch(/Nothing in .*drafter\.dxf.* differs from the plan/)
    expect(file('plan.json')).toEqual(house())
  })

  it('moves a partition the drafter moved, with the walls that end on it, and its door with it', async () => {
    const dxf = await exportDxf()
    // p's door cuts it in two: its south piece is an outline of its own, its north piece one outline
    // with q on the inside walls' layer. The drafter drags p's two faces 0.5 m east in both.
    const outlines = dxf.list.filter((e) => e.type === 'LWPOLYLINE' && named(e)?.kind === 'wall' && named(e)!.ids.includes('p'))
    expect(outlines.map((e) => named(e)!.ids.sort().join(',')).sort()).toEqual(['p', 'p,q'])
    for (const outline of outlines) movePoints(outline, (x, y) => [Math.abs(x - 3.95) < 1e-6 || Math.abs(x - 4.05) < 1e-6 ? x + 0.5 : x, y])
    // The door in it is moved with it.
    movePoints(dxf.list.find((e) => isOf(e, 'INSERT', 'door', ['d1']))!, (x, y) => [x + 0.5, y])
    writeFileSync(join(b.folder, 'drafter.dxf'), joinDxf(dxf))
    const reply = await call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    expect(reply.text).toMatch(/Read .*drafter\.dxf.* back into the plan/)
    const plan = file('plan.json')
    expect(byId(plan, 'walls', 'p')['start']).toEqual([4.5, 0])
    expect(byId(plan, 'walls', 'p')['end']).toEqual([4.5, 5])
    // q ends on p: it follows, shorter by the move.
    expect(byId(plan, 'walls', 'q')['start']).toEqual([4.5, 2.5])
    expect(byId(plan, 'walls', 'q')['end']).toEqual([8, 2.5])
    expect(byId(plan, 'openings', 'd1')['offset']).toBe(0.5)
    // Nothing else moved.
    expect(byId(plan, 'walls', 's')).toEqual(byId(house(), 'walls', 's'))
    expect(byId(plan, 'items', 'bed1')).toEqual(byId(house(), 'items', 'bed1'))
    // q's door keeps its place in the building: q now starts 0.5 m further east.
    expect(byId(plan, 'openings', 'd2')['offset']).toBe(0.5)
  })

  it('slides a door, resizes a window, moves and turns an item, moves a column, renames a room and takes out a deleted door', async () => {
    const dxf = await exportDxf()
    movePoints(dxf.list.find((e) => isOf(e, 'INSERT', 'door', ['d2']))!, (x, y) => [x + 1, y])
    setAttribute(dxf.list, dxf.list.find((e) => isOf(e, 'INSERT', 'window', ['win']))!, 'WIDTH', '1.50')
    const bed = dxf.list.find((e) => isOf(e, 'INSERT', 'item', ['bed1']))!
    movePoints(bed, (x, y) => [x + 0.25, y + 0.5])
    setPair(bed, 50, '90.000000')
    for (const e of dxf.list.filter((x) => isOf(x, 'LWPOLYLINE', 'column', ['c1']))) movePoints(e, (x, y) => [x - 0.5, y])
    setAttribute(dxf.list, dxf.list.find((e) => isOf(e, 'INSERT', 'room', ['study']))!, 'NAME', 'Office')
    remove(dxf.list, dxf.list.find((e) => isOf(e, 'INSERT', 'door', ['d1']))!)
    // A line the drafter drew, with no Grid id.
    dxf.list.push({ type: 'LINE', pairs: [['  0', 'LINE'], ['  8', 'A-SKETCH'], [' 10', '1'], [' 20', '1'], [' 30', '0'], [' 11', '2'], [' 21', '2'], [' 31', '0']] })
    writeFileSync(join(b.folder, 'drafter.dxf'), joinDxf(dxf))
    const reply = await call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    const plan = file('plan.json')
    expect(byId(plan, 'openings', 'd2')['offset']).toBe(2)
    expect(byId(plan, 'openings', 'win')['width']).toBe(1.5)
    expect(byId(plan, 'items', 'bed1')['at']).toEqual([6.25, 1.7])
    expect(byId(plan, 'items', 'bed1')['turn']).toBe(90)
    expect(byId(plan, 'columns', 'c1')['at']).toEqual([1.5, 2.5])
    expect(byId(plan, 'rooms', 'study')['name']).toBe('Office')
    expect(byId(plan, 'openings', 'd1')).toBeUndefined()
    expect(reply.text).toContain('Not read: 1 things on layer "A-SKETCH" carry no Grid id')
    const data = reply.data!['readBack'] as { notRead: string[] }
    expect(data.notRead).toEqual([])
    // The walls are as they were.
    expect(plan['walls']).toEqual(house()['walls'])
  })

  it('lists what it does not read, and refuses a DXF that names none of Grid\'s parts', async () => {
    const dxf = await exportDxf()
    // A window turned on its wall is not read; a wall's outline stretched along itself is not either.
    setPair(dxf.list.find((e) => isOf(e, 'INSERT', 'window', ['win']))!, 50, '45.000000')
    movePoints(dxf.list.find((e) => isOf(e, 'INSERT', 'door', ['d2']))!, (x, y) => [x + 1, y])
    writeFileSync(join(b.folder, 'drafter.dxf'), joinDxf(dxf))
    const reply = await call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    expect(reply.text).toContain('Not read: the file turns window "win"')
    expect(byId(file('plan.json'), 'openings', 'win')).toEqual(byId(house(), 'openings', 'win'))

    writeFileSync(join(b.folder, 'other.dxf'), '  0\r\nSECTION\r\n  2\r\nENTITIES\r\n  0\r\nLINE\r\n  8\r\n0\r\n 10\r\n0\r\n 20\r\n0\r\n 11\r\n1\r\n 21\r\n1\r\n  0\r\nENDSEC\r\n  0\r\nEOF\r\n')
    const refused = await b.call('grid_read_back', { plan: 'plan.json', from: 'other.dxf' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('names none of Grid\'s parts')
  })

  it('undoes the whole read with grid_undo', async () => {
    const dxf = await exportDxf()
    movePoints(dxf.list.find((e) => isOf(e, 'INSERT', 'door', ['d2']))!, (x, y) => [x + 1, y])
    setAttribute(dxf.list, dxf.list.find((e) => isOf(e, 'INSERT', 'room', ['study']))!, 'NAME', 'Office')
    writeFileSync(join(b.folder, 'drafter.dxf'), joinDxf(dxf))
    await call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    await call('grid_undo', { plan: 'plan.json' })
    expect(file('plan.json')).toEqual(house())
  })

  it('reads each floor of a file of several floors on the plan\'s own axes', async () => {
    const two = house()
    const upper = (id: string): string => `${id}-1`
    const walls = (two['walls'] as Part[]).map((w) => ({ ...w, id: upper(w['id'] as string), floor: 'first' }))
    two['floors'] = [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'first', name: 'First', level: 3 }]
    two['walls'] = [...(two['walls'] as Part[]), ...walls]
    two['rooms'] = [...(two['rooms'] as Part[]), { id: 'upper', name: 'Upper', use: 'living', floor: 'first', boundary: ['s-1', 'e-1', 'n-1', 'w-1'] }]
    two['walls'] = (two['walls'] as Part[]).filter((w) => w['id'] !== 'p-1' && w['id'] !== 'q-1')
    two['items'] = [...(two['items'] as Part[]), { id: 'sofa', kind: 'sofa', at: [3, 3], size: [2, 0.9], height: 0.8, floor: 'first' }]
    b.write('plan.json', two)
    const dxf = await exportDxf()
    movePoints(dxf.list.find((e) => isOf(e, 'INSERT', 'item', ['sofa']))!, (x, y) => [x + 1, y])
    writeFileSync(join(b.folder, 'drafter.dxf'), joinDxf(dxf))
    await call('grid_read_back', { plan: 'plan.json', from: 'drafter.dxf' })
    expect(byId(file('plan.json'), 'items', 'sofa')['at']).toEqual([4, 3])
  })
})

describe('grid_read_back from an IFC', () => {
  /** The IFC with one element's own placement point moved by (dx, dy). */
  function moveElement(ifc: string, type: string, name: string, dx: number, dy: number): string {
    const records = new Map(ifc.split('\n').flatMap((line) => {
      const m = /^#(\d+)=([A-Z0-9]+)\((.*)\);\s*$/.exec(line)
      return m === null ? [] : [[Number(m[1]), { type: m[2]!, args: m[3]! }] as const]
    }))
    const element = [...records].find(([, r]) => r.type === type && r.args.split(',')[2] === `'${name}'`)!
    const placementRef = Number(/#(\d+)/.exec(element[1].args.split(',')[5]!)![1])
    const axisRef = Number(/#(\d+)\)?$/.exec(records.get(placementRef)!.args.split(',')[1]!)![1])
    const pointRef = Number(/^#(\d+)/.exec(records.get(axisRef)!.args)![1])
    const point = records.get(pointRef)!
    const [x, y, z] = /\((.*)\)/.exec(point.args)![1]!.split(',').map(Number)
    const moved = `#${pointRef}=IFCCARTESIANPOINT((${(x! + dx).toFixed(6)},${(y! + dy).toFixed(6)}${z === undefined ? '' : `,${z.toFixed(6)}`}));`
    // A placement point may be shared: give the element's axis a point of its own.
    const fresh = Math.max(...records.keys()) + 1
    return ifc
      .replace(new RegExp(`^#${axisRef}=IFCAXIS2PLACEMENT3D\\(#${pointRef}`, 'm'), `#${axisRef}=IFCAXIS2PLACEMENT3D(#${fresh}`)
      .replace(/^ENDSEC;\s*\nEND-ISO/m, `${moved.replace(`#${pointRef}=`, `#${fresh}=`)}\nENDSEC;\nEND-ISO`)
  }

  it('moves a wall, slides a door and renames a space, each matched by its GlobalId', async () => {
    await call('grid_export', { plan: 'plan.json', format: 'ifc', out: 'model.ifc' })
    let ifc = text('model.ifc').replace(/\r\n/g, '\n')
    ifc = moveElement(ifc, 'IFCWALLSTANDARDCASE', 'q', 0, 0.5)
    // A door is placed in its void, whose X runs along the wall: slid 1 m along wall p.
    ifc = moveElement(ifc, 'IFCDOOR', 'd1', 1, 0)
    ifc = ifc.replace(/(IFCSPACE\('[^']+',#\d+,'[^']*',\$,'[^']*',#\d+,#\d+,)'Bedroom'/, "$1'Guest room'")
    writeFileSync(join(b.folder, 'model.ifc'), ifc)
    const reply = await call('grid_read_back', { plan: 'plan.json', from: 'model.ifc' })
    const plan = file('plan.json')
    expect(byId(plan, 'walls', 'q')['start']).toEqual([4, 3])
    expect(byId(plan, 'walls', 'q')['end']).toEqual([8, 3])
    expect(byId(plan, 'openings', 'd1')['offset']).toBe(1.5)
    expect(byId(plan, 'rooms', 'bed')['name']).toBe('Guest room')
    expect(reply.text).toMatch(/Read .*model\.ifc.* back into the plan/)
  })

  it('refuses an IFC whose GlobalIds are none of the plan\'s', async () => {
    await call('grid_export', { plan: 'plan.json', format: 'ifc', out: 'model.ifc' })
    writeFileSync(join(b.folder, 'model.ifc'), text('model.ifc').replace(/IFC(\w+)\('([0-9A-Za-z_$]{22})'/g, (_m, t: string, g: string) => `IFC${t}('${g.split('').reverse().join('')}'`))
    const reply = await b.call('grid_read_back', { plan: 'plan.json', from: 'model.ifc' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('names none of the plan\'s parts by its GlobalIds')
  })
})

describe('the plan file refusal and the DXF reader', () => {
  it('names a DXF Grid exported as Grid\'s own and points at the read-back', async () => {
    await exportDxf()
    const reply = await b.call('grid_check', { plan: 'drafter.dxf' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('is a DXF Grid exported, not a plan')
    expect(reply.text).toContain('grid_read_back')
  })

  it('reads a DXF in millimetres in metres', async () => {
    await exportDxf()
    const metres = readDxfParts(text('drafter.dxf'))
    const mm = readDxfParts(text('drafter.dxf').replace(/\$INSUNITS\r\n70\r\n6\r\n/, '$$INSUNITS\r\n70\r\n4\r\n'))
    expect(mm.metres).toBe(0.001)
    expect(metres.metres).toBe(1)
    const key = [...metres.parts.keys()][0]!
    expect(mm.parts.get(key)!.things[0]!.points[0]![0]).toBeCloseTo(metres.parts.get(key)!.things[0]!.points[0]![0] / 1000, 9)
  })
})
