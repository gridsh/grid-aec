import { describe, expect, it } from 'vitest'
import { el } from '@ongrid/viewer/src/picture/svgNode'
import { heldRuns, heldScale, pageKeys, type HeldSet } from '../held'
import { baseNumber, insertedLetters, keptNumbers, type KeptSheet } from '../numbering'

/**
 * SHT-100: the numbers a set holds after an issue, worked out by hand. The issue's US set: the
 * cover A-000, the ground floor's plan A-101, sections A and B on A-301, the kitchen's interior
 * elevations on A-401 and the room schedule on A-601.
 */
const COVER = { prefix: 'A', series: 0, first: 0 } as const
const PLANS = { prefix: 'A', series: 1 } as const
const SECTIONS = { prefix: 'A', series: 3 } as const
const INTERIORS = { prefix: 'A', series: 4 } as const
const SCHEDULES = { prefix: 'A', series: 6 } as const

const US: HeldSet = {
  template: 'us',
  sheets: [
    { number: 'A-000', family: 'cover', title: 'Cover', keys: ['cover'], ratio: null },
    { number: 'A-101', family: 'plans', title: 'Ground floor', keys: ['plans:ground'], ratio: 100 },
    { number: 'A-301', family: 'sections', title: 'Sections', keys: ['section:A', 'section:B'], ratio: 100 },
    { number: 'A-401', family: 'interior-elevations', title: 'Kitchen', keys: ['interior-elevations:1 Kitchen, north'], ratio: 50 },
    { number: 'A-601', family: 'schedules', title: 'Room schedule', keys: ['schedules|Room schedule'], ratio: null },
  ],
}

const numbersOf = (sheets: readonly KeptSheet[], held: HeldSet = US) => keptNumbers(sheets, held, held.template)

describe('the sheet numbers held after an issue (SHT-100)', () => {
  it('keeps every number where the same drawings are on the same sheets', () => {
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: PLANS, keys: ['plans:ground'] },
      { slot: SECTIONS, keys: ['section:A', 'section:B'] },
      { slot: INTERIORS, keys: ['interior-elevations:1 Kitchen, north'] },
      { slot: SCHEDULES, keys: ['schedules|Room schedule'] },
    ]
    expect(numbersOf(now)).toEqual({ numbers: ['A-000', 'A-101', 'A-301', 'A-401', 'A-601'], withdrawn: [] })
  })

  it('gives two new sections A-301a and A-301b after the sheet they follow, and moves nothing after them', () => {
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: PLANS, keys: ['plans:ground'] },
      { slot: SECTIONS, keys: ['section:A', 'section:B'] },
      { slot: SECTIONS, keys: ['section:C'] },
      { slot: SECTIONS, keys: ['section:D'] },
      { slot: INTERIORS, keys: ['interior-elevations:1 Kitchen, north'] },
      { slot: SCHEDULES, keys: ['schedules|Room schedule'] },
    ]
    expect(numbersOf(now).numbers).toEqual(['A-000', 'A-101', 'A-301', 'A-301a', 'A-301b', 'A-401', 'A-601'])
  })

  it('puts section B on A-301a when A and B no longer share a sheet, A keeping A-301', () => {
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: PLANS, keys: ['plans:ground'] },
      { slot: SECTIONS, keys: ['section:A'] },
      { slot: SECTIONS, keys: ['section:B'] },
      { slot: SCHEDULES, keys: ['schedules|Room schedule'] },
    ]
    const { numbers, withdrawn } = numbersOf(now)
    expect(numbers).toEqual(['A-000', 'A-101', 'A-301', 'A-301a', 'A-601'])
    // The interior elevations left the list: A-401 is kept unused, after A-301 in the index.
    expect(withdrawn).toEqual([{ number: 'A-401', title: 'Kitchen', after: 'A-301' }])
  })

  it('puts a floor\'s second page on an inserted number, and skips a letter the issue already holds', () => {
    const held: HeldSet = { template: 'us', sheets: [...US.sheets.slice(0, 3), { number: 'A-301a', family: 'sections', title: 'Sections', keys: ['section:C'], ratio: 100 }] }
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: PLANS, keys: ['plans:ground'] },
      { slot: PLANS, keys: ['plans:ground#2'] },
      { slot: SECTIONS, keys: ['section:A', 'section:B'] },
      { slot: SECTIONS, keys: ['section:E'] },
      { slot: SECTIONS, keys: ['section:C'] },
    ]
    // A new section E between A-301 and A-301a takes A-301b, the first letter after A-301's no sheet holds.
    expect(numbersOf(now, held).numbers).toEqual(['A-000', 'A-101', 'A-101a', 'A-301', 'A-301b', 'A-301a'])
  })

  it('counts a series the issue had no sheet in from its first number', () => {
    const held: HeldSet = { template: 'us', sheets: US.sheets.filter((sheet) => sheet.family !== 'interior-elevations') }
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: SECTIONS, keys: ['section:A', 'section:B'] },
      { slot: INTERIORS, keys: ['interior-elevations:1 Kitchen, north'] },
      { slot: INTERIORS, keys: ['interior-elevations:5 WC, east'] },
      { slot: SCHEDULES, keys: ['schedules|Room schedule'] },
    ]
    const { numbers, withdrawn } = numbersOf(now, held)
    expect(numbers).toEqual(['A-000', 'A-301', 'A-401', 'A-401a', 'A-601'])
    expect(withdrawn).toEqual([{ number: 'A-101', title: 'Ground floor', after: 'A-000' }])
  })

  it('inserts after the sheet before it on the ISO template, every A sheet one series: A-05a', () => {
    const held: HeldSet = {
      template: 'iso',
      sheets: [
        { number: 'A-00', family: 'cover', title: 'Cover', keys: ['cover'], ratio: null },
        { number: 'A-01', family: 'plans', title: 'Ground floor', keys: ['plans:ground'], ratio: 100 },
        { number: 'A-02', family: 'sections', title: 'Sections', keys: ['section:A'], ratio: 100 },
        { number: 'A-03', family: 'schedules', title: 'Room schedule', keys: ['schedules|Room schedule'], ratio: null },
      ],
    }
    const now: KeptSheet[] = [
      { slot: COVER, keys: ['cover'] },
      { slot: PLANS, keys: ['plans:ground'] },
      { slot: SECTIONS, keys: ['section:A'] },
      { slot: INTERIORS, keys: ['interior-elevations:1 Kitchen, north'] },
      { slot: SCHEDULES, keys: ['schedules|Room schedule'] },
    ]
    expect(numbersOf(now, held).numbers).toEqual(['A-00', 'A-01', 'A-02', 'A-02a', 'A-03'])
  })

  it('writes the inserted letters a to z, then aa, and takes them off a number', () => {
    expect([0, 1, 25, 26, 27].map(insertedLetters)).toEqual(['a', 'b', 'z', 'aa', 'ab'])
    expect(baseNumber('A-301b')).toBe('A-301')
    expect(baseNumber('S-101')).toBe('S-101')
  })

  it('keys a page by its drawings, a drawing met again with #2, and a sheet with none by its family and title', () => {
    const page = (family: string, title: string, floor?: string, views: readonly string[] = []) => ({
      family, title, ...(floor === undefined ? {} : { floor }),
      nodes: [el('g', {}, views.map((view) => el('svg', { 'data-part': 'side-drawing', 'data-view': view }, [])))],
    })
    expect(pageKeys([
      page('cover', ''),
      page('plans', 'Ground floor', 'ground'),
      page('plans', 'Ground floor', 'ground'),
      page('sections', 'Sections', undefined, ['section:A', 'section:B']),
      page('schedules', 'Room schedule'),
      page('schedules', 'Room schedule'),
    ], new Set(['cover']))).toEqual([['cover'], ['plans:ground'], ['plans:ground#2'], ['section:A', 'section:B'], ['schedules|Room schedule'], ['schedules|Room schedule#2']])
  })

  it('reads the scale a family was held at, and runs of drawings by the sheet that held them', () => {
    expect(heldScale(US, 'sections')).toBe(100)
    expect(heldScale(US, 'elevations')).toBeUndefined()
    // Sections A and B were on A-301; C and D are new, and run together after them.
    expect(heldRuns(US, ['section:A', 'section:B', 'section:C', 'section:D'])).toEqual([[0, 1], [2, 3]])
    expect(heldRuns(US, ['section:X'])).toBeNull()
    expect(heldRuns(null, ['section:A'])).toBeNull()
  })
})
