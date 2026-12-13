import { describe, expect, it } from 'vitest'
import { el } from '@ongrid/viewer/src/picture/svgNode'
import { parseBrief } from '../../brief/brief'
import { FirmRefused, parseFirmStandards, parseFirmSheets } from '../../firm/standards'
import { SET_FAMILIES } from '../set/families'
import { monochrome, setColour, SET_GREY, SET_INK, SET_PAPER } from '../set/look'
import { setNumbers } from '../set/numbering'
import { setSettings, SetSettingsRefused } from '../set/settings'

/** SHT-66: the parts of the construction set, each against answers worked by hand. */

const slot = (prefix: 'A' | 'S', series: number, first?: number): { prefix: 'A' | 'S'; series: number; first?: number } => (first === undefined ? { prefix, series } : { prefix, series, first })

describe('sheet numbers', () => {
  it('ISO numbers each discipline on from its cover: A-00, A-01, A-02; S-01', () => {
    expect(setNumbers([slot('A', 0, 0), slot('A', 1), slot('A', 1), slot('A', 2), slot('S', 1), slot('A', 6)], 'iso')).toEqual(['A-00', 'A-01', 'A-02', 'A-03', 'S-01', 'A-04'])
  })

  it('US numbers by series: A-000, A-101, A-102, A-201, S-101, A-601', () => {
    expect(setNumbers([slot('A', 0, 0), slot('A', 1), slot('A', 1), slot('A', 2), slot('S', 1), slot('A', 6)], 'us')).toEqual(['A-000', 'A-101', 'A-102', 'A-201', 'S-101', 'A-601'])
  })

  it('the families registry names every slot once, in the set\'s order, with the cover first', () => {
    const names = SET_FAMILIES.map((one) => one.name)
    expect(names).toEqual(['cover', 'site', 'setting-out', 'plans', 'roof', 'services', 'elevations', 'sections', 'interior-elevations', 'wall-types', 'details', 'structure', 'schedules', 'take-off'])
    // SHT-68: the take-off filled. SHT-70: the wall types and the details.
    expect(SET_FAMILIES.filter((one) => one.family !== null).map((one) => one.name)).toEqual(['cover', 'site', 'setting-out', 'plans', 'roof', 'services', 'elevations', 'sections', 'interior-elevations', 'wall-types', 'details', 'structure', 'schedules', 'take-off'])
  })
})

describe('the set\'s settings', () => {
  it('takes each field from the plan, then the file beside it, then the firm, then the template', () => {
    const settings = setSettings(
      { sheets: { status: 'For permit', scales: { plan: 50 } } },
      { status: 'Beside', drawnBy: 'AB', scales: { section: 20, plan: 200 } },
      { template: 'us', status: 'Firm', drawnBy: 'Firm', checkedBy: 'CD', list: ['cover', 'plans'] },
      'en',
    )
    expect(settings).toMatchObject({ template: 'us', paper: 'ANSI B', status: 'For permit', drawnBy: 'AB', checkedBy: 'CD', scales: { plan: 50, section: 20 }, list: ['cover', 'plans'] })
  })

  it('is ISO on A3 with every schedule, north and both dimension chains when nothing says', () => {
    expect(setSettings({}, undefined, null, 'en')).toEqual({
      template: 'iso', paper: 'A3', paperStated: false, scales: {}, north: true, dimensions: { overall: true, rooms: true },
      schedules: ['doors-windows', 'rooms'], status: null, drawnBy: null, checkedBy: null, list: null,
    })
  })

  it('reads a paper by its name however it is written, and refuses one it does not know', () => {
    expect(setSettings({ sheets: { paper: 'ansi d' } }, undefined, null, 'en').paper).toBe('ANSI D')
    expect(() => setSettings({ sheets: { paper: 'B9' } }, undefined, null, 'en')).toThrow(SetSettingsRefused)
  })
})

describe('the firm\'s sheets', () => {
  it('reads the sheet settings, list and language, and a file that keeps only sheets', () => {
    expect(parseFirmSheets({ template: 'us', list: ['cover', 'plans'], language: 'es' })).toEqual({ template: 'us', list: ['cover', 'plans'], language: 'es' })
    expect(parseFirmStandards({ version: '1', sheets: { template: 'iso' } })).toEqual([])
  })

  it('refuses a family it does not know, one named twice and a field it does not take', () => {
    expect(() => parseFirmSheets({ list: ['cover', 'kitchens'] })).toThrow(FirmRefused)
    expect(() => parseFirmSheets({ list: ['cover', 'cover'] })).toThrow(/twice/)
    expect(() => parseFirmSheets({ colour: 'red' })).toThrow(FirmRefused)
  })
})

describe('black, white and one grey', () => {
  it('reads each colour as it shows on white paper', () => {
    expect(setColour('#e4e4e4')).toBe(SET_PAPER)
    expect(setColour('#333333')).toBe(SET_INK)
    expect(setColour('#8c8c8c')).toBe(SET_GREY)
    expect(setColour('#2a6fdb')).toBe(SET_GREY)
    // Black at half strength over white is the grey; at a tenth, white.
    expect(setColour('#000000', 0.5)).toBe(SET_GREY)
    expect(setColour('#000000', 0.1)).toBe(SET_PAPER)
    expect(setColour('none')).toBe('none')
  })

  it('leaves no see-through paint, and colours a shape by what it inherits', () => {
    const [group] = monochrome([el('g', { fill: '#c00000', opacity: 0.5 }, [el('rect', { width: 1, height: 1 }), el('text', { fill: '#ffffff' }, ['x'])])])
    const [rect, text] = group!.children as typeof group[]
    expect(group!.attrs['opacity']).toBeUndefined()
    // Dark red at half strength reads as the grey; white stays white.
    expect(rect!.attrs['fill']).toBe(SET_GREY)
    expect(text!.attrs['fill']).toBe(SET_PAPER)
  })
})

describe('a brief with no renders', () => {
  it('keeps renders: false and refuses any other value', () => {
    expect(parseBrief({ version: '1', rooms: [], renders: false }).renders).toBe(false)
    expect(parseBrief({ version: '1', rooms: [], renders: false, footprint: null }).renders).toBe(false)
    expect(() => parseBrief({ version: '1', rooms: [], renders: 'no' })).toThrow(/renders/)
  })
})
