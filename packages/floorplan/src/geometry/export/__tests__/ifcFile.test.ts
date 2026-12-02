/**
 * VEW-121: an IFC in IFC4, in the plan's display units, with the DXF profile's layers as
 * presentation layers.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../plan'
import { parseFloorPlan } from '../../../types/floorplan'
import { flat, duplexHouse, stairHouse, ballroomWithStage } from '../../../test-support/plans'
import { exportPlan } from '../../../export/planExport'
import { toIfc, type IfcOptions } from '../ifc'
import { IFC_MEASURES, IFC_NO_MEASURES, ifcUnitsOf } from '../ifcFile'
import { NEUTRAL_DXF_PROFILE, type DxfCategory, type DxfPen } from '../dxfProfile'
import { entity, en, items, num, nums, ofType, only, parseDoc, ref, refs, str, walk, type Doc, type Entity, type Value } from './step-reader'

const FIXTURES = resolve(__dirname, '../../../../fixtures')
const read = (name: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')))
const OPTIONS = { projectId: 'units-project', timestamp: new Date('2026-11-11T12:00:00Z') } as const

/** The flat with a WC, so a fixture is in the file too. */
const withFixture = (): FloorPlan => ({ ...flat(), items: [{ id: 'wc', kind: 'toilet', at: [2, 2], size: [0.4, 0.7], height: 0.8 }] })

const doc = (plan: FloorPlan, options: IfcOptions = {}): Doc => parseDoc(toIfc(plan, { ...OPTIONS, ...options }))

/** Every reference in the file points at an entity in it. */
function expectResolved(d: Doc): void {
  for (const e of d.order) for (const arg of e.args) for (const v of walk(arg)) if (v.t === 'ref') expect(d.entities.has(v.v), `#${e.id} ${e.type} -> #${v.v}`).toBe(true)
}

const pens = (changes: Partial<Record<DxfCategory, Partial<DxfPen>>>): Readonly<Record<DxfCategory, DxfPen>> =>
  Object.fromEntries(Object.entries(NEUTRAL_DXF_PROFILE.pens).map(([category, pen]) => [category, { ...pen, ...changes[category as DxfCategory] }])) as Record<DxfCategory, DxfPen>

/** The number in a typed value, `IFCLENGTHMEASURE(2.4)`. */
const typedNum = (v: Value | undefined): number => (v?.t === 'typed' ? num(v.v) : Number.NaN)

/** The first text of a header line: the schema, the view definition. */
const headerText = (d: Doc, line: string): string => str(items(d.header.get(line)![0])[0])

const layer = (d: Doc, name: string): Entity | undefined => ofType(d, 'IFCPRESENTATIONLAYERASSIGNMENT').find((e) => str(e.args[0]) === name)

/** The shape representations of an element. */
const shapesOf = (d: Doc, element: Entity): number[] => refs(entity(d, ref(element.args[6])).args[2])

describe('the file units (VEW-121)', () => {
  it('are the plan display length IFC has a name for, else metres; square feet with square feet', () => {
    expect(ifcUnitsOf({ length: 'mm', area: 'm2' })).toEqual({ length: 'mm', area: 'm2' })
    expect(ifcUnitsOf({ length: 'cm', area: 'm2' })).toEqual({ length: 'cm', area: 'm2' })
    expect(ifcUnitsOf({ length: 'ft-in', area: 'ft2' })).toEqual({ length: 'ft', area: 'ft2' })
    expect(ifcUnitsOf({ length: 'shaku', area: 'tsubo' })).toEqual({ length: 'm', area: 'm2' })
    expect(ifcUnitsOf({ length: 'm', area: 'jo' })).toEqual({ length: 'm', area: 'm2' })
  })

  it('in millimetres: the unit is MILLI METRE and every length is a thousand times the metre file, areas and volumes as they were', () => {
    const plan = withFixture()
    const metres = doc(plan)
    const mm = doc(plan, { units: { length: 'mm', area: 'm2' } })
    expect(mm.order.map((e) => e.type)).toEqual(metres.order.map((e) => e.type))
    const length = ofType(mm, 'IFCSIUNIT').find((e) => en(e.args[1]) === 'LENGTHUNIT')!
    expect(en(length.args[2])).toBe('MILLI')
    expect(en(length.args[3])).toBe('METRE')
    metres.order.forEach((m, i) => {
      const other = mm.order[i]!
      if (m.type === 'IFCCARTESIANPOINT') nums(other.args[0]).forEach((v, k) => expect(v).toBeCloseTo(nums(m.args[0])[k]! * 1000, 6))
      if (m.type === 'IFCEXTRUDEDAREASOLID') expect(num(other.args[3])).toBeCloseTo(num(m.args[3]) * 1000, 6)
      if (m.type === 'IFCQUANTITYLENGTH') expect(num(other.args[3])).toBeCloseTo(num(m.args[3]) * 1000, 6)
      if (m.type === 'IFCQUANTITYAREA' || m.type === 'IFCQUANTITYVOLUME') expect(num(other.args[3])).toBe(num(m.args[3]))
      if (m.type === 'IFCDOOR' || m.type === 'IFCWINDOW') expect(num(other.args[9])).toBeCloseTo(num(m.args[9]) * 1000, 6)
      if (m.type === 'IFCMATERIALLAYER') expect(num(other.args[1])).toBeCloseTo(num(m.args[1]) * 1000, 6)
    })
    // A room's height as a property is a length too.
    const typed = mm.order.flatMap((e) => e.args).filter((v) => v.t === 'typed' && v.name === 'IFCPOSITIVELENGTHMEASURE')
    const typedMetres = metres.order.flatMap((e) => e.args).filter((v) => v.t === 'typed' && v.name === 'IFCPOSITIVELENGTHMEASURE')
    expect(typed.length).toBe(typedMetres.length)
    typed.forEach((v, i) => expect(typedNum(v)).toBeCloseTo(typedNum(typedMetres[i]) * 1000, 6))
    expectResolved(mm)
  })

  it('in feet: a foot, a square foot and a cubic foot converted from the SI units', () => {
    const plan = flat()
    const metres = doc(plan)
    const feet = doc(plan, { units: { length: 'ft', area: 'ft2' } })
    const converted = ofType(feet, 'IFCCONVERSIONBASEDUNIT')
    expect(converted.map((e) => str(e.args[2]))).toEqual(['FOOT', 'SQUARE FOOT', 'CUBIC FOOT'])
    const foot = entity(feet, ref(converted[0]!.args[3]))
    expect(foot.args[0]).toMatchObject({ t: 'typed', name: 'IFCLENGTHMEASURE' })
    expect(typedNum(foot.args[0])).toBeCloseTo(0.3048, 10)
    expect(entity(feet, ref(foot.args[1])).type).toBe('IFCSIUNIT')
    const assignment = only(feet, 'IFCUNITASSIGNMENT')
    expect(refs(assignment.args[0]).slice(0, 3)).toEqual(converted.map((e) => e.id))
    const areas = (d: Doc): number[] => ofType(d, 'IFCQUANTITYAREA').map((e) => num(e.args[3]))
    areas(feet).forEach((v, i) => expect(v).toBeCloseTo(areas(metres)[i]! / 0.3048 ** 2, 4))
    const depths = (d: Doc): number[] => ofType(d, 'IFCEXTRUDEDAREASOLID').map((e) => num(e.args[3]))
    depths(feet).forEach((v, i) => expect(v).toBeCloseTo(depths(metres)[i]! / 0.3048, 6))
    expectResolved(feet)
  })

  it('every entity the exporter writes is known to hold measures or to hold none', () => {
    const known = new Set([...Object.keys(IFC_MEASURES), ...IFC_NO_MEASURES])
    // What the exporter's source names, and what each fixture's file holds.
    const source = readFileSync(resolve(__dirname, '../ifc.ts'), 'utf8') + readFileSync(resolve(__dirname, '../ifcFile.ts'), 'utf8') + readFileSync(resolve(__dirname, '../../itemKinds.ts'), 'utf8')
    const written = [...source.matchAll(/'(IFC[A-Z0-9]+)'/g)].map((m) => m[1]!)// A typed value (IFCLENGTHMEASURE(…)) is not an entity.
      .filter((type) => !['IFC2X3', 'IFC4'].includes(type) && !type.endsWith('MEASURE'))
    expect(new Set(written).size).toBeGreaterThan(50)
    const plans = [withFixture(), duplexHouse(), stairHouse(), ballroomWithStage(), ...readdirSync(FIXTURES).filter((name) => name.endsWith('.json')).map(read)]
    const types = new Set(written)
    for (const plan of plans) for (const e of doc(plan, { units: { length: 'ft', area: 'ft2' }, layers: NEUTRAL_DXF_PROFILE.pens }).order) types.add(e.type)
    expect([...types].filter((type) => !known.has(type))).toEqual([])
    for (const kind of ['LENGTH', 'AREA', 'VOLUME']) expect(known.has(`IFCQUANTITY${kind}`)).toBe(true)
  })

  it('left out, the file is IFC2X3 in metres with no layers, as before', () => {
    const plan = flat()
    expect(toIfc(plan, OPTIONS)).toBe(toIfc(plan, { ...OPTIONS, schema: 'IFC2X3', units: { length: 'm', area: 'm2' } }))
    expect(ofType(doc(plan), 'IFCPRESENTATIONLAYERASSIGNMENT')).toEqual([])
  })
})

describe('IFC4 (VEW-121)', () => {
  const plan = withFixture()
  const d = doc(plan, { schema: 'IFC4' })

  it('names IFC4 and the Design Transfer View in its header', () => {
    expect(headerText(d, 'FILE_SCHEMA')).toBe('IFC4')
    expect(headerText(d, 'FILE_DESCRIPTION')).toBe('ViewDefinition [DesignTransferView_V1.0]')
  })

  it('writes each entity with the attributes IFC4 gives it', () => {
    const counts = (type: string): number[] => [...new Set(ofType(d, type).map((e) => e.args.length))]
    expect(counts('IFCWALLSTANDARDCASE')).toEqual([9])
    expect(counts('IFCDOOR')).toEqual([13])
    expect(counts('IFCWINDOW')).toEqual([13])
    expect(counts('IFCOPENINGELEMENT')).toEqual([9])
    expect(counts('IFCMATERIAL')).toEqual([3])
    expect(counts('IFCMATERIALLAYER')).toEqual([7])
    expect(counts('IFCMATERIALLAYERSET')).toEqual([3])
    expect(counts('IFCMATERIALLAYERSETUSAGE')).toEqual([5])
    expect(counts('IFCQUANTITYAREA')).toEqual([5])
    expect(counts('IFCSPACE')).toEqual([11])
    expect(counts('IFCSLAB')).toEqual([9])
  })

  it('writes door and window styles as IFC4 types, with their operation', () => {
    const before = doc(plan)
    expect(ofType(d, 'IFCDOORSTYLE')).toEqual([])
    expect(ofType(d, 'IFCWINDOWSTYLE')).toEqual([])
    const doors = ofType(d, 'IFCDOORTYPE')
    const styles = ofType(before, 'IFCDOORSTYLE')
    expect(doors.length).toBe(styles.length)
    doors.forEach((type, i) => {
      expect(type.args.length).toBe(13)
      expect(en(type.args[9])).toBe('DOOR')
      expect(en(type.args[10])).toBe(en(styles[i]!.args[8]))
      expect(str(type.args[7])).toBe(str(styles[i]!.args[7]))
    })
    const windows = ofType(d, 'IFCWINDOWTYPE')
    expect(windows.length).toBe(ofType(before, 'IFCWINDOWSTYLE').length)
    for (const type of windows) {
      expect(type.args.length).toBe(13)
      expect(en(type.args[9])).toBe('WINDOW')
    }
    // Every door is typed by its door type.
    const typed = ofType(d, 'IFCRELDEFINESBYTYPE').filter((rel) => entity(d, ref(rel.args[5])).type === 'IFCDOORTYPE').flatMap((rel) => refs(rel.args[4]))
    expect(typed.sort()).toEqual(ofType(d, 'IFCDOOR').map((e) => e.id).sort())
  })

  it('is the same model: as many entities, every reference resolved', () => {
    expect(d.order.length).toBe(doc(plan).order.length)
    expectResolved(d)
  })
})

describe('presentation layers (VEW-121)', () => {
  it('put each element shapes on the DXF layer of its category', () => {
    const plan = withFixture()
    const d = doc(plan, { layers: NEUTRAL_DXF_PROFILE.pens })
    const layers = ofType(d, 'IFCPRESENTATIONLAYERASSIGNMENT')
    expect(layers.map((e) => str(e.args[0]))).toEqual(['GRID-WALLS-EXTERIOR', 'GRID-WALLS-INTERIOR', 'GRID-ROOMS', 'GRID-DOORS', 'GRID-WINDOWS', 'GRID-OPENINGS', 'GRID-FIXTURES'])
    for (const e of layers) for (const item of refs(e.args[2])) expect(entity(d, item).type).toBe('IFCSHAPEREPRESENTATION')
    const wallNamed = (id: string): Entity => ofType(d, 'IFCWALLSTANDARDCASE').find((e) => str(e.args[2]) === id)!
    expect(refs(layer(d, 'GRID-WALLS-EXTERIOR')!.args[2])).toEqual(expect.arrayContaining(shapesOf(d, wallNamed('s1'))))
    const inside = plan.walls.find((w) => w.kind === 'interior')!
    expect(refs(layer(d, 'GRID-WALLS-INTERIOR')!.args[2])).toEqual(expect.arrayContaining(shapesOf(d, wallNamed(inside.id))))
    const doors = ofType(d, 'IFCDOOR').flatMap((e) => shapesOf(d, e))
    expect(refs(layer(d, 'GRID-DOORS')!.args[2]).sort()).toEqual(doors.sort())
    const spaces = ofType(d, 'IFCSPACE').flatMap((e) => shapesOf(d, e))
    expect(refs(layer(d, 'GRID-ROOMS')!.args[2]).sort()).toEqual(spaces.sort())
    // No representation is on two layers.
    const all = layers.flatMap((e) => refs(e.args[2]))
    expect(new Set(all).size).toBe(all.length)
    expectResolved(d)
  })

  it('take an office profile names, one layer for categories that share one', () => {
    const d = doc(flat(), { layers: pens({ doors: { layer: 'A-DOOR' }, windows: { layer: 'A-GLAZ' }, 'walls-outside': { layer: 'A-WALL' }, 'walls-inside': { layer: 'a-wall' } }) })
    const names = ofType(d, 'IFCPRESENTATIONLAYERASSIGNMENT').map((e) => str(e.args[0]))
    expect(names).toContain('A-DOOR')
    expect(names).toContain('A-GLAZ')
    expect(names.filter((n) => n.toUpperCase() === 'A-WALL')).toEqual(['A-WALL'])
    expect(names).not.toContain('GRID-DOORS')
  })

  it('put a wall with a phase on its phase layer, as the DXF does', () => {
    const plan = read('refurbishment.json')
    const d = doc(plan, { layers: NEUTRAL_DXF_PROFILE.pens })
    const demolished = plan.walls.find((w) => w.phase === 'demolished')!
    const wall = [...ofType(d, 'IFCWALLSTANDARDCASE')].find((e) => str(e.args[2]) === demolished.id)!
    expect(refs(layer(d, 'GRID-WALLS-DEMOLISHED')!.args[2])).toEqual(expect.arrayContaining(shapesOf(d, wall)))
    expect(layer(d, 'GRID-WALLS-EXISTING')).toBeDefined()
  })

  it('are in IFC4 and in millimetres alike', () => {
    const plan = flat()
    const a = doc(plan, { layers: NEUTRAL_DXF_PROFILE.pens })
    const b = doc(plan, { layers: NEUTRAL_DXF_PROFILE.pens, schema: 'IFC4', units: { length: 'mm', area: 'm2' } })
    const shown = (d: Doc): [string, number[]][] => ofType(d, 'IFCPRESENTATIONLAYERASSIGNMENT').map((e) => [str(e.args[0]), refs(e.args[2])])
    expect(shown(b)).toEqual(shown(a))
  })
})

describe('the exported IFC (VEW-121)', () => {
  const now = new Date('2026-11-11T12:00:00Z')

  it('is in the plan display units, with the neutral layers, IFC2X3 unless asked', () => {
    const plan = { ...flat(), display: { length: 'mm' as const } }
    const made = parseDoc(exportPlan(plan, 'ifc', { projectId: 'p', projectName: 'p', now }).data as string)
    const length = ofType(made, 'IFCSIUNIT').find((e) => en(e.args[1]) === 'LENGTHUNIT')!
    expect(en(length.args[2])).toBe('MILLI')
    expect(headerText(made, 'FILE_SCHEMA')).toBe('IFC2X3')
    expect(layer(made, 'GRID-DOORS')).toBeDefined()
  })

  it('is IFC4 when asked, with the office profile layers', () => {
    const profile = { ...NEUTRAL_DXF_PROFILE, pens: pens({ doors: { layer: 'A-DOOR' } }) }
    const made = parseDoc(exportPlan(flat(), 'ifc', { projectId: 'p', projectName: 'p', now, ifcSchema: 'IFC4', dxfProfile: profile }).data as string)
    expect(headerText(made, 'FILE_SCHEMA')).toBe('IFC4')
    expect(layer(made, 'A-DOOR')).toBeDefined()
    const length = ofType(made, 'IFCSIUNIT').find((e) => en(e.args[1]) === 'LENGTHUNIT')!
    expect(length.args[2]).toEqual({ t: 'null' })
  })
})
