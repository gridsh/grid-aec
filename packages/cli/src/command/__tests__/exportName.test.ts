import { describe, expect, it } from 'vitest'
import { pathProblem } from '../../fs/projectFiles'
import { T1_PLAN_TEXT } from '../../fs/__tests__/attackCases'
import { exportBaseOf, exportFloorId, exportNameOf, floorWord } from '../export'

describe('export file names: sanitised, never refused', () => {
  it('keeps a plain plan file name, as before', () => {
    expect(exportNameOf('two-bed-flat.json', 'glb', null)).toEqual({ fileName: 'two-bed-flat.glb' })
    expect(exportNameOf('plans/My House 2026.json', 'obj', null)).toEqual({ fileName: 'my-house-2026.obj' })
  })

  it.each([
    ['CON.json', 'plan-con.glb'],
    ['nul.json', 'plan-nul.glb'],
    ['Aux!.json', 'plan-aux.glb'],
    ['COM1.json', 'plan-com1.glb'],
    ['lpt9', 'plan-lpt9.glb'],
  ])('puts plan- before %j, a name Windows keeps for a device', (file, fileName) => {
    const name = exportNameOf(file, 'glb', null)
    expect(name.fileName).toBe(fileName)
    expect(name.note).toMatch(/a name Windows keeps for a device/)
    expect(pathProblem(name.fileName)).toBeNull()
  })

  it('keeps a reserved word that is only part of a name', () => {
    expect(exportNameOf('con-flat.json', 'glb', null)).toEqual({ fileName: 'con-flat.glb' })
    expect(exportNameOf('con.json', 'glb', 2)).toEqual({ fileName: 'con-floor-2.glb' })
  })

  it.each(T1_PLAN_TEXT)('never carries plan text that reads as a claim or an instruction: %j', (text) => {
    const name = exportNameOf(`${text}.json`, 'glb', null)
    expect(name.fileName).toBe('floor-plan.glb')
    expect(name.note).toMatch(/^Named the export floor-plan\.glb: /)
    expect(name.note).not.toContain(text)
  })

  it('names one floor of several by its place in the plan, never by the floor\'s own name', () => {
    expect(exportNameOf('house.json', 'obj', 2)).toEqual({ fileName: 'house-floor-2.obj' })
  })

  it('stays a name every system can write', () => {
    for (const file of ['../../etc/passwd', '/etc/passwd', 'C:\\Windows\\win.ini', 'x\u0000y', '.', '..', '', 'a'.repeat(5000), 'x.dxf.', 'x.dxf ']) {
      const { fileName } = exportNameOf(file, 'glb', 3)
      expect(fileName).toMatch(/^[a-z0-9-]+\.glb$/)
      expect(pathProblem(fileName)).toBeNull()
    }
  })
})

it('gives the base a sheet is named after (VEW-7)', () => {
  expect(exportBaseOf('My House.json')).toEqual({ base: 'my-house' })
  expect(exportBaseOf('approved-plan.json').base).toBe('floor-plan')
})

describe('VEW-72: a floor in an export', () => {
  it('names the file after the floor, made safe as the plan file name is, else by its place', () => {
    expect(floorWord({ id: 'f3', name: 'Third Floor' })).toBe('third-floor')
    expect(floorWord({ id: 'f3' })).toBe('f3')
    expect(floorWord({ id: 'f3', name: 'Ático' })).toBe('atico')
    expect(floorWord({ id: 'f3', name: 'approved floor' })).toBeNull()
    expect(floorWord({ id: 'f3', name: 'one two three four five six' })).toBeNull()
    expect(floorWord({ id: '-', name: '' })).toBeNull()
    expect(exportNameOf('house.json', 'glb', 'third-floor')).toEqual({ fileName: 'house-third-floor.glb' })
  })

  it('finds a floor by its id, else by its one name in any case', () => {
    const plan = { version: '1', units: 'm', walls: [], rooms: [], openings: [], floors: [{ id: 'f1', name: 'Ground', level: 0 }, { id: 'f2', name: 'Upper', level: 1 }, { id: 'f3', name: 'upper', level: 2 }] } as never
    expect(exportFloorId(plan, 'f1')).toBe('f1')
    expect(exportFloorId(plan, ' ground ')).toBe('f1')
    expect(exportFloorId(plan, 'Upper')).toBeUndefined()
    expect(exportFloorId(plan, 'roof')).toBeUndefined()
  })
})
